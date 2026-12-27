const BASE = "https://es.xhamster.com";
const REF = BASE + "/";
const UA = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const HLS = "application/vnd.apple.mpegurl";

async function get(url) {
  const r = await kino.fetch(url, { headers: {
    "User-Agent": UA,
    "Accept-Language": "es-ES,es;q=0.9",
    "Referer": REF } });
  if (!r.ok) throw kino.error("unavailable", "xHamster respondio " + r.status);
  return r.text();
}

function initials(html) {
  const key = "window.initials=";
  const i = html.indexOf(key);
  if (i < 0) throw kino.error("not_found", "Sin datos de la pagina");
  const e = html.indexOf("</script>", i + key.length);
  if (e < 0) throw kino.error("not_found", "Datos truncados");
  let raw = html.slice(i + key.length, e).trim();
  if (raw.charAt(raw.length - 1) === ";") raw = raw.slice(0, -1);
  return JSON.parse(raw);
}

function unesc(s) {
  return String(s).replace(/&amp;/g, "&").replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}

function secs(d) {
  if (!d) return 0;
  const p = String(d).split(":");
  if (p.some((x) => isNaN(Number(x)))) return 0;
  return p.reduce((a, v) => a * 60 + Number(v), 0);
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function b64(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2];
    out += B64[a >> 2];
    out += B64[((a & 3) << 4) | ((b || 0) >> 4)];
    out += b === undefined ? "=" : B64[((b & 15) << 2) | ((c || 0) >> 6)];
    out += c === undefined ? "=" : B64[c & 63];
  }
  return out;
}

const TBL = "mK5kEwoGMevnTQcqLdYz-jt394J6xy_10hSIPAROBW8lCUrZiHVDp2gNufsbX7aF";
const KEY = 1237489019;
const ORDER = [4, 5, 1, 0, 2, 3];
const M32 = 0xffffffff;
const imul = (a, b) => Math.imul(a, b) >>> 0;
const rotl = (x, n) => {
  n %= 32;
  return (((x << n) | (x >>> (32 - n))) & M32) >>> 0;
};

function generator(id, seed) {
  let s = seed & M32;
  const A = {
    0() {
      s = (s + 0x8164d35d) & M32;
      let e = imul(s ^ (s >>> 15), 0x37c82373);
      e = imul(e ^ (e >>> 13), 0x0a4955d1);
      return (e ^ (e >>> 16)) & 255;
    },
    1() {
      s = (imul(s, 0xc2569a5d) + 0x0299b133) & M32;
      return ((s ^ (s >>> 17)) >>> (((s >>> 28) + 8) % 32)) & 255;
    },
    2() {
      s = (s + 0x697d0bb7) & M32;
      const e = (s ^ (s << 7)) & M32;
      return (imul(e ^ (e >>> 11), 0xfb43a483) >>> 19) & 255;
    },
    3() {
      s = (s + 0xe5939839) & M32;
      const e = ((rotl(s, 11) ^ s) + 0x2965c351) & M32;
      return (imul(e ^ (e >>> 12), 0x0228ce65) >>> 21) & 255;
    },
    4() {
      s = (imul(s, 0xaadad1e9) + 0xec5e86a1) & M32;
      return rotl(s ^ (s >>> 13), 32 - (s >>> 27)) & 255;
    },
    5() {
      s = (s + 0xa645b893) & M32;
      let e = imul(s, 0x6a077c9d);
      e = imul(e ^ (e >>> 16), 0xd6ea4269);
      return (((e ^ (e >>> 12)) + (s >>> 7)) >>> 8) & 255;
    }
  };
  return () => A[id]();
}

function decipher(t) {
  const out = [];
  for (let i = 0; i < t.length; i += 4) {
    let g = t.slice(i, i + 4);
    const len = g.length;
    while (g.length < 4) g += TBL.charAt(0);
    let v = 0;
    for (let k = 0; k < 4; k++) {
      const x = TBL.indexOf(g.charAt(k));
      if (x < 0) throw kino.error("unavailable", "Token invalido");
      v = v * 64 + x;
    }
    const b = [(v >>> 16) & 255, (v >>> 8) & 255, v & 255];
    for (let k = 0; k < len - 1; k++) out.push(b[k]);
  }
  if (out.length <= 4) throw kino.error("unavailable", "Token corto");
  const data = out.slice(0, out.length - 4);
  const tail = out.slice(out.length - 4);
  const seed = ((tail[0] | (tail[1] << 8) | (tail[2] << 16) | (tail[3] << 24)) ^ KEY) >>> 0;
  const id = ORDER[(imul(seed, 0xe8980ba3) >>> 16) % 6];
  const next = generator(id, (seed + KEY) >>> 0);
  let url = "";
  for (let i = 0; i < data.length - 1; i++) {
    url += String.fromCharCode(data[i] ^ next());
  }
  return url;
}

function parseThumbsRaw(html) {
  const items = [];
  const seen = {};
  const parts = html.split('<li class="thumb-list-mobile-item');
  parts.shift();
  for (const b of parts) {
    const href = /href="(?:https?:\/\/[^"\/]+)?(\/(?:videos|shorts)\/[^"]+)"/.exec(b);
    if (!href) continue;
    const path = href[1].slice(1);
    if (seen[path]) continue;
    const vid = /data-video-id="(\d+)"/.exec(b);
    const mid = vid || /-xh([A-Za-z0-9]+)$/.exec(path);
    if (!mid) continue;
    seen[path] = 1;
    const alt = /alt="([^"]*)"/.exec(b);
    const img = /src="(https:\/\/ic-[^"]+)"/.exec(b);
    const dur = /datetime="([\d:]+)"/.exec(b);
    const corto = path.indexOf("shorts/") === 0;
    items.push({
      id: mid[1],
      ref: (corto ? "M|" : "V|") + path,
      title: unesc(alt ? alt[1] : mid[1]),
      kind: "movie",
      poster: img ? unesc(img[1]) : undefined,
      runtimeMinutes: dur ? Math.max(1, Math.round(secs(dur[1]) / 60)) : undefined,
      adult: true
    });
  }
  return items;
}

function parseSeries(html, only) {
  const out = [];
  const seen = {};
  const re = /href="\/((?:pornstars|creators|channels)\/[a-z0-9-]+)"/g;
  let m;
  while ((m = re.exec(html))) {
    const path = m[1];
    if (only && path.split("/")[0] !== only) continue;
    if (seen[path]) continue;
    seen[path] = 1;
    const tail = html.slice(m.index, m.index + 700);
    const logo = /(https:\/\/ic-[^"')\s]+)/.exec(tail);
    out.push({
      id: path.replace(/\//g, "-"),
      ref: "S|" + path,
      title: path.split("/")[1].replace(/-/g, " "),
      kind: "series",
      poster: logo ? logo[1] : undefined,
      adult: true
    });
  }
  return out;
}

function parseCats(html) {
  const out = [];
  const seen = {};
  const re = /<a[^>]+href="\/categories\/([a-z0-9-]+)"[^>]*>([\s\S]{0,300}?)<\/a>/g;
  let m;
  while ((m = re.exec(html))) {
    const slug = m[1];
    if (seen[slug]) continue;
    seen[slug] = 1;
    const txt = m[2].replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    out.push({ id: slug, ref: "L|categories/" + slug, title: txt || slug, kind: "movie", adult: true });
  }
  return out;
}

const store = {};
let seq = 0;

function absolute(base, uri) {
  if (/^https:\/\//i.test(uri)) return uri;
  if (uri.charAt(0) === "/") return "https://" + base.split("/")[2] + uri;
  return base + uri;
}

function rewrite(text, base) {
  return text.split("\n").map((l) => {
    if (!l) return l;
    if (l.charAt(0) === "#") {
      return l.replace(/URI="([^"]+)"/g, (all, u) => 'URI="' + absolute(base, u) + '"');
    }
    return absolute(base, l.trim());
  }).join("\n");
}

function pickBest(master) {
  const lines = master.split("\n");
  let best = null;
  let area = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].indexOf("#EXT-X-STREAM-INF") !== 0) continue;
    const res = /RESOLUTION=(\d+)x(\d+)/.exec(lines[i]);
    const a = res ? Number(res[1]) * Number(res[2]) : 0;
    const uri = lines[i + 1] ? lines[i + 1].trim() : "";
    if (uri && a >= area) {
      area = a;
      best = uri;
    }
  }
  return best;
}

async function resolve(ref) {
  const path = String(ref).split("|")[1];
  if (!path) throw kino.error("not_found", "Referencia invalida");
  const j = initials(await get(BASE + "/" + path));
  const src = (j.xplayerSettings || {}).sources || {};
  const hls = src.hls || {};
  let token = "";
  if (hls.h264 && hls.h264.url) token = hls.h264.url;
  else if (src.standard && src.standard.h264 && src.standard.h264[0]) {
    token = src.standard.h264[0].url;
  }
  if (!token) {
    throw kino.error("not_found", "Sin fuentes", { userMessage: "Este video no tiene fuente reproducible." });
  }
  const master = token.indexOf("http") === 0 ? token : decipher(token);
  const text = await get(master);
  const base = master.slice(0, master.lastIndexOf("/") + 1);
  const best = pickBest(text);
  const final = best ? rewrite(await get(absolute(base, best)), base) : rewrite(text, base);
  const bytes = new Uint8Array(final.length);
  for (let i = 0; i < final.length; i++) bytes[i] = final.charCodeAt(i) & 255;
  const handle = "h" + (seq++).toString(36) + bytes.length.toString(36);
  store[handle] = bytes;
  return {
    url: BASE + "/",
    origin: "plugin",
    handle: handle,
    size: bytes.length,
    mime: HLS,
    headers: { Referer: REF },
    expiresInSeconds: 3000
  };
}

async function read(handle, offset, length) {
  const bytes = store[handle];
  if (!bytes) throw kino.error("not_found", "Handle desconocido");
  const end = Math.min(bytes.length, offset + length);
  return b64(bytes.subarray(offset, end));
}

function parseMoments(html) {
  try {
    const m = (initials(html).layoutPage || {}).firstMomentProps;
    if (!m || !m.pageURL) return [];
    return [{
      id: String(m.id),
      ref: "M|" + m.pageURL.split("/").slice(3).join("/"),
      title: m.title || String(m.id),
      kind: "movie",
      poster: m.posterUrl || undefined,
      runtimeMinutes: m.duration ? Math.max(1, Math.round(m.duration / 60)) : undefined,
      adult: true
    }];
  } catch (e) {
    return [];
  }
}

async function home() {
  const urls = ["/newest", "/shorts", "/categories", "/pornstars", "/channels"];
  const pages = await Promise.all(urls.map((u) => get(BASE + u).catch(() => "")));
  const rows = [];
  const add = (id, title, items, ref) => {
    if (items.length) rows.push({ id, title, items: items.slice(0, 40), ref, genre: "otros" });
  };
  add("nuevos", "Nuevos", parseThumbs(pages[0]), "L|newest|1");
  add("cortos", "Cortos", parseMoments(pages[1]), "L|shorts|1");
  add("cats", "Categorias", parseCats(pages[2]).slice(0, 24), "L|categories|1");
  add("estrellas", "Estrellas", parseSeries(pages[3], "pornstars"), "L|pornstars|1");
  add("canales", "Canales", parseSeries(pages[4], "channels"), "L|channels|1");
  return rows;
}

async function browse(ref, cursor) {
  const p = String(ref).split("|");
  const path = p[1] || "newest";
  const page = Number(cursor || p[2] || 1) || 1;
  const url = BASE + "/" + path + (page > 1 ? "/" + page : "");
  const html = await get(url);
  if (path === "categories") {
    return { items: parseCats(html), next: page < 8 ? "L|categories|" + (page + 1) : undefined };
  }
  if (path.indexOf("shorts/") === 0) return { items: parseMoments(html) };
  if (path === "shorts") return { items: parseMoments(html) };
  if (path === "pornstars" || path === "channels") {
    const items = parseSeries(html, path);
    return { items, next: items.length ? "L|" + path + "|" + (page + 1) : undefined };
  }
  const items = parseThumbs(html);
  return { items, next: items.length ? "L|" + path + "|" + (page + 1) : undefined };
}

async function episodes(ref) {
  const path = String(ref).split("|")[1];
  if (!path) throw kino.error("not_found", "Referencia invalida");
  const out = [];
  let n = 0;
  for (let page = 1; page <= 2; page++) {
    const url = BASE + "/" + path + (page > 1 ? "/" + page : "");
    let html = "";
    try {
      html = await get(url);
    } catch (e) {
      break;
    }
    const items = parseThumbs(html);
    if (!items.length) break;
    for (const it of items) {
      n++;
      out.push({ season: 1, number: n, ref: it.ref, title: it.title, still: it.poster });
    }
  }
  if (!out.length) throw kino.error("not_found", "Este perfil no tiene videos");
  return { episodes: out };
}

async function search(q) {
  const text = String((q && q.q) || "").trim();
  if (!text) return [];
  const page = Number((q && q.cursor) || 1) || 1;
  const html = await get(BASE + "/search/" + encodeURIComponent(text) + "/" + page);
  const items = parseThumbs(html);
  return { items, next: items.length ? String(page + 1) : undefined };
}

export { home, browse, episodes, search, resolve, read };

function parseThumbs(html) {
  const out = [];
  try {
    const j = initials(html);
    const lp = j.layoutPage || {};
    const lists = [
      (lp.videoListProps || {}).videoThumbProps,
      (lp.searchResult || {}).videoThumbProps,
      (j.searchResult || {}).videoThumbProps,
      lp.firstMomentProps ? [lp.firstMomentProps] : null,
      lp.momentProps ? [lp.momentProps] : null
    ];
    for (const list of lists) {
      if (!Array.isArray(list)) continue;
      for (const v of list) {
        if (!v || !v.pageURL) continue;
        let path = String(v.pageURL);
        const k2 = path.indexOf("/", 8);
        if (k2 > 0) path = path.slice(k2 + 1);
        out.push({
          id: String(v.id),
          ref: (path.indexOf("shorts/") === 0 ? "M|" : "V|") + path,
          title: unesc(v.title || String(v.id)),
          kind: "movie",
          poster: v.imageURL || v.thumbURL || v.posterUrl || undefined,
          runtimeMinutes: v.duration ? Math.max(1, Math.round(v.duration / 60)) : undefined,
          adult: true
        });
      }
    }
  } catch (e) {}
  if (out.length) return out;
  return parseThumbsRaw(html);
}