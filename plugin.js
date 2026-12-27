const BASE = "https://es.xhamster.com";
const REF = BASE + "/";
const UA = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const HDR = {
  "User-Agent": UA,
  "Accept-Language": "es-ES,es;q=0.9",
  "Referer": REF,
  "Origin": REF
};
const HLS = "application/vnd.apple.mpegurl";

async function get(url) {
  const r = await kino.fetch(url, { headers: HDR });
  if (!r.ok) throw kino.error("unavailable", "xHamster respondio " + r.status);
  return r.text();
}

async function getSoft(url) {
  try { return await get(url); } catch (e) { return ""; }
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

function textB64(t) {
  const u = new Uint8Array(t.length);
  for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i) & 255;
  return b64(u);
}

async function asB64(r) {
  if (typeof r.base64 === "function") return await r.base64();
  if (typeof r.bytes === "function") {
    const u = await r.bytes();
    return u instanceof Uint8Array ? b64(u) : String(u);
  }
  if (typeof r.arrayBuffer === "function") return b64(new Uint8Array(await r.arrayBuffer()));
  return textB64(await r.text());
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
    });
  }
  return items;
}

function parseSeries(html, only) {
  const out = [];
  const seen = {};
  const re = /href="(?:https?:\/\/[^"\/]+)?\/((?:pornstars|creators|channels)\/[a-z0-9-]+)"/g;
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
      poster: logo ? logo[1] : undefined
    });
  }
  return out;
}

function parseCats(html) {
  const out = [];
  const seen = {};
  try {
    const j = initials(html);
    const walk = (o, depth) => {
      if (!o || depth > 6) return;
      if (Array.isArray(o)) {
        for (const x of o) walk(x, depth + 1);
        return;
      }
      if (typeof o !== "object") return;
      const u = o.url || o.link;
      if (typeof u === "string" && u.indexOf("/categories/") > 0 && o.name) {
        const slug = u.split("/categories/")[1].split(/[/?#]/)[0];
        if (slug && !seen[slug]) {
          seen[slug] = 1;
          out.push({
            id: slug,
            ref: "L|categories/" + slug,
            title: unesc(String(o.name)),
            kind: "movie",
            poster: o.thumb || undefined
          });
        }
      }
      for (const k of Object.keys(o)) walk(o[k], depth + 1);
    };
    const lp = j.layoutPage || {};
    walk(lp.searchResults, 0);
    walk(lp.popular, 0);
    walk(lp.body, 0);
  } catch (e) {}
  return out.slice(0, 200);
}

function parseLandings(html) {
  const out = [];
  const seen = {};
  try {
    const j = initials(html);
    const lp = j.layoutPage || {};
    const lists = [
      (lp.videoListProps || {}).videoThumbProps,
      (lp.searchResult || {}).videoThumbProps,
      (lp.trendingVideoListProps || {}).videoThumbProps,
      (lp.newestVideoListProps || {}).videoThumbProps,
      (j.searchResult || {}).videoThumbProps
    ];
    for (const list of lists) {
      if (!Array.isArray(list)) continue;
      for (const v of list) {
        const l = v && v.landing;
        if (!l || !l.link) continue;
        const path = String(l.link).replace(/^https?:\/\/[^/]+/, "").replace(/^\//, "");
        if (!path || seen[path]) continue;
        seen[path] = 1;
        out.push({
          id: path.replace(/\//g, "-"),
          ref: "S|" + path,
          title: unesc(l.name || path.split("/")[1]),
          kind: "series",
          poster: l.logo || undefined
        });
      }
    }
  } catch (e) {}
  return out;
}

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
      (lp.trendingVideoListProps || {}).videoThumbProps,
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
        });
      }
    }
  } catch (e) {}
  if (out.length) return out;
  return parseThumbsRaw(html);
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
    }];
  } catch (e) {
    return [];
  }
}

const files = {};
let seq = 0;

function absolute(base, uri) {
  const host = base.split("/")[2];
  if (uri.slice(0, 2) === "//") return "https://" + host + uri.slice(2).replace(/^[^/]+/, "");
  if (/^https?:\/\//i.test(uri)) return uri.replace(/^https?:\/\/[^/]+/, "https://" + host);
  if (uri.charAt(0) === "/") return "https://" + host + uri;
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

function expiry(url) {
  const m = /[?&](?:expire|expires|exp|e)=(\d{9,13})/.exec(url);
  if (!m) return 3000;
  let v = Number(m[1]);
  if (v < 1e12) v *= 1000;
  const left = Math.floor((v - Date.now()) / 1000);
  return Math.max(300, Math.min(3000, left));
}

const SORTS = {
  nuevos: "newest", newest: "newest",
  mejor: "best", mejores: "best", best: "best",
  largos: "longest", longest: "longest",
  cortos: "shortest", shortest: "shortest",
  vistos: "most-viewed",
  rating: "rating", valorados: "rating",
  aleatorio: "random", random: "random",
  favoritos: "favorites"
};

function encodeQuery(text, sep) {
  return text.split(/\s+/).map(encodeURIComponent).join(sep);
}

function searchUrl(text, page, sort, sep) {
  const q = encodeQuery(text, sep || "+");
  const suf = page > 1 ? "+" + page : "";
  const qs = sort ? "?sort=" + sort : "";
  return BASE + "/search/" + q + suf + qs;
}

async function fetchSearchPage(text, page, sort) {
  const tries = [];
  if (sort) tries.push(searchUrl(text, page, sort));
  tries.push(searchUrl(text, page, ""));
  tries.push(BASE + "/search/" + encodeQuery(text, "+") + "/" + page);
  for (const u of tries) {
    const html = await getSoft(u);
    if (html && html.indexOf("window.initials") >= 0) return html;
  }
  return "";
}

function parseSearch(html) {
  const out = [];
  const seen = {};
  const push = (it) => {
    if (!it || !it.id || seen[it.id]) return;
    seen[it.id] = 1;
    out.push(it);
  };
  for (const s of parseSeries(html, "pornstars").slice(0, 6)) push(s);
  for (const it of parseThumbs(html)) push(it);
  for (const it of parseThumbsRaw(html)) push(it);
  return out;
}

async function search(q, cursor) {
  const raw = q && q.q !== undefined ? q.q : q;
  const text = String(raw || "").replace(/\s+/g, " ").trim();
  if (!text) return [];
  const page = Number((q && q.cursor) || cursor || 1) || 1;
  const sort = SORTS[String((q && q.sort) || "").toLowerCase()] || "";

  let html = await fetchSearchPage(text, page, sort);
  if (!html && text.indexOf(" ") > 0) {
    html = await fetchSearchPage(text.replace(/ /g, "-"), page, sort);
  }
  if (!html) return { items: [], next: undefined };

  const items = parseSearch(html);
  const next = items.length && page < 500 ? String(page + 1) : undefined;
  return { items, next };
}

function progressive(src) {
  const out = [];
  const add = (u) => {
    if (typeof u === "string" && u && out.indexOf(u) < 0) out.push(u);
  };
  const st = src.standard || {};
  for (const k of ["h264", "h265"]) {
    const v = st[k];
    if (Array.isArray(v)) for (const x of v) add(x && x.url);
    else if (v && v.url) add(v.url);
  }
  for (const k of Object.keys(st)) {
    const v = st[k];
    if (Array.isArray(v)) for (const x of v) add(x && x.url);
    else if (v && v.url) add(v.url);
  }
  return out;
}

function streaming(src) {
  const out = [];
  const add = (u) => {
    if (typeof u === "string" && u && out.indexOf(u) < 0) out.push(u);
  };
  const hls = src.hls || {};
  for (const k of ["h264", "h265", "av1"]) {
    const v = hls[k];
    if (Array.isArray(v)) for (const x of v) add(x && x.url);
    else if (v && v.url) add(v.url);
  }
  return out;
}

async function sizeOf(url) {
  try {
    const r = await kino.fetch(url, { headers: Object.assign({ Range: "bytes=0-0" }, HDR) });
    if (r.status !== 206) return 0;
    const h = r.headers;
    const get = (n) => (h && typeof h.get === "function" ? h.get(n) : h && h[n]);
    const m = /\/(\d+)\s*$/.exec(String(get("content-range") || ""));
    if (m) return Number(m[1]);
    return 0;
  } catch (e) {
    return 0;
  }
}

async function resolve(ref) {
  const path = String(ref).split("|")[1];
  if (!path) throw kino.error("not_found", "Referencia invalida");

  const j = initials(await get(BASE + "/" + path));
  const src = (j.xplayerSettings || {}).sources || {};

  for (const t of progressive(src).slice(0, 3)) {
    let url;
    try {
      url = t.indexOf("http") === 0 ? t : decipher(t);
    } catch (e) {
      continue;
    }
    const size = await sizeOf(url);
    if (!size) continue;
    const handle = "v" + (seq++).toString(36);
    files[handle] = { url: url, size: size, token: t };
    return {
      source: "plugin",
      handle: handle,
      size: size,
      mime: "video/mp4",
      label: "xHamster",
      headers: HDR,
      expiresInSeconds: expiry(url)
    };
  }

  for (const t of streaming(src).slice(0, 3)) {
    let master;
    try {
      master = t.indexOf("http") === 0 ? t : decipher(t);
    } catch (e) {
      continue;
    }
    const r = await kino.fetch(master, { headers: HDR });
    if (!r.ok) continue;
    return { url: master, headers: HDR, mime: HLS, expiresInSeconds: expiry(master) };
  }

  throw kino.error("not_found", "Sin fuentes", { userMessage: "Este video no tiene fuente reproducible." });
}

async function read(a, b, c) {
  const req = a && typeof a === "object" ? a : { handle: a, offset: b, length: c };
  const f = files[req.handle];
  if (!f) throw kino.error("not_found", "Handle desconocido");
  const offset = Number(req.offset) || 0;
  const length = Number(req.length) || 0;
  if (!length) return { bytes: "" };
  const end = Math.min(f.size, offset + length) - 1;
  if (end < offset) return { bytes: "" };

  let r = await kino.fetch(f.url, {
    headers: Object.assign({ Range: "bytes=" + offset + "-" + end }, HDR)
  });

  if (!r.ok) {
    try {
      f.url = f.token.indexOf("http") === 0 ? f.token : decipher(f.token);
      r = await kino.fetch(f.url, {
        headers: Object.assign({ Range: "bytes=" + offset + "-" + end }, HDR)
      });
    } catch (e) {}
  }
  if (!r.ok) throw kino.error("unavailable", "CDN " + r.status);

  return { bytes: await asB64(r) };
}

async function home() {
  const urls = ["/newest", "/best", "/most-viewed", "/shorts", "/categories", "/pornstars"];
  const pages = await Promise.all(urls.map((u) => get(BASE + u).catch(() => "")));
  const rows = [];
  const add = (id, title, items, ref) => {
    if (items.length) rows.push({ id, title, items: items.slice(0, 60), ref, genre: "otros" });
  };
  add("nuevos", "Nuevos", parseThumbs(pages[0]), "L|newest|1");
  add("mejor", "Mejor valorados", parseThumbs(pages[1]), "L|best|1");
  add("vistos", "Mas vistos", parseThumbs(pages[2]), "L|most-viewed|1");
  add("cortos", "Cortos", parseMoments(pages[3]), "L|shorts|1");
  add("cats", "Categorias", parseCats(pages[4]).slice(0, 24), "L|categories|1");
  const seen = {};
  const stars = [];
  for (const src of [pages[0], pages[1], pages[2]]) {
    for (const x of parseLandings(src)) {
      if (seen[x.id]) continue;
      seen[x.id] = 1;
      stars.push(x);
    }
  }
  add("estrellas", "Estrellas", stars, "L|pornstars|1");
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

export { home, browse, episodes, search, resolve, read };