// relicario 1.18.0 — Noticias: lo que pasa hoy en todo el mundo del videojuego, sacado de los RSS de 15 medios
// en español e inglés (probados el 11-dic-2026; todos traen foto y resumen). Corre en el proceso principal para
// no chocar con CORS: baja los feeds, los entiende (RSS 2.0 y Atom, con su juego de caracteres) y los deja
// en Relicario-datos/cache/noticias.json. La pantalla (renderer/ext/noticias.js) agrupa, clasifica y pinta.
// article(url) baja la página de una noticia para leerla entera; el texto lo saca la pantalla con Readability.
const fs = require('fs');
const path = require('path');

const FEEDS = [
  // En español
  { id: 'vandal', name: 'Vandal', lang: 'es', url: 'https://vandal.elespanol.com/xml.cgi' },
  { id: '3djuegos', name: '3DJuegos', lang: 'es', url: 'https://www.3djuegos.com/feedburner.xml' },
  { id: 'eurogamer-es', name: 'Eurogamer.es', lang: 'es', url: 'https://www.eurogamer.es/feed' },
  { id: 'hobbyconsolas', name: 'Hobby Consolas', lang: 'es', url: 'https://www.hobbyconsolas.com/rss' },
  { id: 'vidaextra', name: 'Vida Extra', lang: 'es', url: 'https://www.vidaextra.com/feedburner.xml' },
  { id: 'psblog-es', name: 'Blog PlayStation', lang: 'es', url: 'https://blog.es.playstation.com/feed/', section: 'playstation' },
  // En inglés
  { id: 'ign', name: 'IGN', lang: 'en', url: 'https://feeds.feedburner.com/ign/all' },
  { id: 'nintendolife', name: 'Nintendo Life', lang: 'en', url: 'https://www.nintendolife.com/feeds/latest', section: 'nintendo' },
  { id: 'pushsquare', name: 'Push Square', lang: 'en', url: 'https://www.pushsquare.com/feeds/latest', section: 'playstation' },
  { id: 'purexbox', name: 'Pure Xbox', lang: 'en', url: 'https://www.purexbox.com/feeds/latest', section: 'xbox' },
  { id: 'timeextension', name: 'Time Extension', lang: 'en', url: 'https://www.timeextension.com/feeds/latest', section: 'retro' },
  { id: 'vgc', name: 'VGC', lang: 'en', url: 'https://www.videogameschronicle.com/feed/' },
  { id: 'gematsu', name: 'Gematsu', lang: 'en', url: 'https://www.gematsu.com/feed' },
  { id: 'gamespot', name: 'GameSpot', lang: 'en', url: 'https://www.gamespot.com/feeds/news/' },
  { id: 'pcgamer', name: 'PC Gamer', lang: 'en', url: 'https://www.pcgamer.com/rss/', section: 'pc' },
];

const FRESH_MS = 20 * 60 * 1000;      // se vuelve a mirar como mucho cada 20 minutos
const KEEP_MS = 4 * 24 * 3600 * 1000; // se guardan las de los últimos 4 días (por si un medio falla un rato)
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Relicario';

// Lo que no es de videojuegos o no interesa: pasatiempos, códigos de juegos móviles, críticas de cine y series…
const JUNK = /\b(wordle|c[oó]digos? (de )?(hoy|free fire)|free fire|connections hint|crossword|horoscop|hor[oó]scopo)\b|^\s*cr[ií]tica de\b|\bpel[ií]culas y series\b|^\s*pel[ií]culas\b|\b(pel[ií]cula|serie de (netflix|hbo|amazon|disney)|movistar plus|box office|taquilla)\b/i;

// Secciones de cine, series y tecnología que algunos medios mezclan en el mismo RSS.
const JUNK_LINK = /\/(tecnologia|cine|series|television|peliculas|entretenimiento|motor|moda|ciencia|movies|tv|deals|ofertas-tecnologia)\//i;

let getter = null; // (url, opts) → { ok, status, headers:{get}, arrayBuffer() }
function setFetch(fn) { getter = fn; }
function doFetch(url, ms) {
  const f = getter || ((u, o) => require('electron').net.fetch(u, o));
  return f(url, { headers: { 'User-Agent': UA, Accept: 'application/rss+xml, application/xml, text/xml, text/html;q=0.9, */*;q=0.8' }, signal: AbortSignal.timeout(ms) });
}

// ---------- Texto ----------
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', mdash: '—', ndash: '–', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
  laquo: '«', raquo: '»', iexcl: '¡', iquest: '¿', copy: '©', reg: '®', trade: '™', euro: '€', middot: '·', deg: '°', bull: '•',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú',
  ntilde: 'ñ', Ntilde: 'Ñ', uuml: 'ü', Uuml: 'Ü', ccedil: 'ç', agrave: 'à', egrave: 'è', ograve: 'ò', auml: 'ä', ouml: 'ö', szlig: 'ß' };
function decodeEntities(s) {
  return String(s || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (m, e) => {
    if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); try { return String.fromCodePoint(n); } catch (_) { return ''; } }
    return NAMED[e] ?? NAMED[e.toLowerCase()] ?? m;
  });
}
const unCdata = (s) => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
const field = (xml, tag) => { const m = xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i')); return m ? unCdata(m[1]) : ''; };
const plain = (html) => { let h = String(html || ''); if (/&lt;\/?[a-z!]/i.test(h)) h = decodeEntities(h);
  return decodeEntities(h.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|figure|figcaption|iframe)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/p>|<\/h\d>|<\/li>/gi, '\n').replace(/<[^>]+>/g, ' '))
    .replace(/[ \t ]+/g, ' ').replace(/ ([,.;:!?)»”])/g, '$1').replace(/([(«“¡¿]) /g, '$1').replace(/\s*\n\s*/g, '\n').trim(); };

function decodeBody(buf, contentType) {
  const head = Buffer.from(buf.slice(0, 400)).toString('latin1');
  const cs = ((contentType || '').match(/charset=["']?([\w-]+)/i) || head.match(/encoding=["']([\w-]+)/i) || head.match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1] || 'utf-8';
  try { return new TextDecoder(cs.toLowerCase()).decode(buf); } catch (e) { return new TextDecoder('utf-8').decode(buf); }
}

// Imagen más grande que la del feed cuando el medio la sirve en varios tamaños.
function bigImage(u) {
  if (!u) return '';
  u = decodeEntities(u).trim();
  if (u.startsWith('//')) u = 'https:' + u;
  if (/^http:\/\//i.test(u)) u = 'https://' + u.slice(7);
  if (!/^https:\/\//i.test(u)) return '';
  if (/images\.(nintendolife|pushsquare|purexbox|timeextension)\.com\//.test(u)) u = u.replace(/\/(small|thumb|med)\.(jpg|png|webp)$/i, '/large.$2');
  if (/gnwcdn\.com\//.test(u)) u = u.replace(/([?&]width=)\d+/, '$11600').replace(/&auto=webp/, '');
  if (/i\.ytimg\.com\/vi\/[^/]+\/hqdefault/.test(u)) u = u.replace('hqdefault', 'maxresdefault');
  return u;
}

function summaryOf(desc, content, title) {
  let t = plain(desc);
  if (t.length < 120) { const c = plain(content); if (c.length > t.length) t = c; }
  t = t.replace(/\bThe post .{0,200} appeared first on .{0,80}\.?$/i, '').replace(/\s*(Leer m[aá]s|Read more|Seguir leyendo|Continue reading|Source|Fuente)\s*[.…»>]*\s*$/i, '')
    .replace(/\n+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  if (title && t.toLowerCase().startsWith(String(title).toLowerCase())) t = t.slice(String(title).length).replace(/^[\s.:–—-]+/, '');
  if (t.length > 900) { const cut = t.slice(0, 900), dot = cut.lastIndexOf('. '); t = (dot > 400 ? cut.slice(0, dot + 1) : cut.replace(/\s+\S*$/, '') + '…'); }
  return t;
}

function parseFeed(xml, feed) {
  const out = [];
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  for (const b of blocks.slice(0, 40)) {
    const title = plain(field(b, 'title')).replace(/\s+/g, ' ');
    if (!title || JUNK.test(title)) continue;
    const linkRaw = plain(field(b, 'link'));
    if (JUNK_LINK.test(linkRaw)) continue;
    let link = plain(field(b, 'link'));
    if (!/^https?:/i.test(link)) { const m = b.match(/<link[^>]+href=["']([^"']+)["']/i); link = m ? decodeEntities(m[1]) : ''; }
    if (!/^https:\/\//i.test(link)) link = link.replace(/^http:\/\//i, 'https://');
    if (!/^https:\/\//i.test(link)) continue;
    const desc = field(b, 'description') || field(b, 'summary');
    const content = field(b, 'content:encoded') || field(b, 'content');
    const raw = decodeEntities(b);
    const im = raw.match(/<(?:enclosure|media:content)[^>]*url=["']([^"']+\.(?:jpe?g|png|webp)[^"']*)["']/i)
      || raw.match(/<(?:enclosure|media:content|media:thumbnail)[^>]*url=["']([^"']+)["']/i)
      || unCdata(raw).match(/<img[^>]+src=["']([^"']+)["']/i);
    const when = Date.parse(plain(field(b, 'pubDate') || field(b, 'published') || field(b, 'updated') || field(b, 'dc:date'))) || 0;
    const cats = (b.match(/<category[^>]*>([\s\S]*?)<\/category>/gi) || []).map((c) => plain(unCdata(c.replace(/<\/?category[^>]*>/gi, '')))).filter(Boolean).slice(0, 8);
    out.push({ id: feed.id + ':' + link.replace(/[?#].*$/, ''), src: feed.id, srcName: feed.name, lang: feed.lang, section: feed.section || '',
      title, link, img: bigImage(im && im[1]), sum: summaryOf(desc, content, title), at: when, cats });
  }
  return out;
}

async function fetchFeed(feed) {
  const res = await doFetch(feed.url, 15000);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const buf = Buffer.from(await res.arrayBuffer());
  return parseFeed(decodeBody(buf, res.headers.get('content-type')), feed);
}

// ---------- Caché ----------
let dir = '';
function init(dataDir) { dir = path.join(dataDir, 'cache'); }
const cacheFile = () => path.join(dir, 'noticias.json');
function readCache() { try { return JSON.parse(fs.readFileSync(cacheFile(), 'utf8')); } catch (e) { return { at: 0, items: [], errors: [] }; } }
function writeCache(c) { try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(cacheFile() + '.tmp', JSON.stringify(c)); fs.renameSync(cacheFile() + '.tmp', cacheFile()); } catch (e) { /* sin disco: da igual */ } }

let running = null;
// force: no mirar la caché. Devuelve { ok, at, items, errors:[nombres de medios que han fallado], feeds }.
async function list(force) {
  const c = readCache();
  const feeds = FEEDS.map(({ id, name, lang }) => ({ id, name, lang }));
  if (!force && c.items.length && Date.now() - c.at < FRESH_MS) return { ok: true, ...c, feeds, cached: true };
  if (!running) running = (async () => {
    const res = await Promise.allSettled(FEEDS.map(fetchFeed));
    const now = Date.now(), fresh = [], errors = [], okIds = new Set();
    res.forEach((r, i) => { if (r.status === 'fulfilled' && r.value.length) { fresh.push(...r.value); okIds.add(FEEDS[i].id); } else errors.push(FEEDS[i].name); });
    if (!fresh.length) return { ok: false, ...c, errors, error: 'Sin conexión: no he podido mirar ningún medio.' };
    const seen = new Set(fresh.map((x) => x.id));
    // De los medios que no han contestado, se quedan las que ya teníamos.
    const kept = (c.items || []).filter((x) => !seen.has(x.id) && !okIds.has(x.src) && now - (x.at || 0) < KEEP_MS);
    const items = [...fresh, ...kept].filter((x) => !x.at || now - x.at < KEEP_MS).sort((a, b) => (b.at || 0) - (a.at || 0));
    const out = { at: now, items, errors };
    writeCache(out);
    return { ok: true, ...out };
  })().finally(() => { running = null; });
  const r = await running;
  return { ...r, feeds };
}

// La página de la noticia, para leerla entera dentro de relicario (el texto lo saca la pantalla).
async function article(url) {
  url = String(url || '');
  if (!/^https:\/\//i.test(url)) return { ok: false, error: 'Dirección no válida' };
  const res = await doFetch(url, 20000);
  if (!res.ok) return { ok: false, error: 'HTTP ' + res.status };
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > 6 * 1024 * 1024) return { ok: false, error: 'Página demasiado grande' };
  return { ok: true, html: decodeBody(buf, res.headers.get('content-type')), url: res.url || url };
}

module.exports = { FEEDS, init, list, article, setFetch, parseFeed, decodeBody };
