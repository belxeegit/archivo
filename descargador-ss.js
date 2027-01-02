// relicario 2.22.0 — Descargar de ScreenScraper sin Skraper (proceso principal).
// Con las claves de desarrollador (Ajustes → Cuentas) relicario pide a ScreenScraper, juego a juego (2.26.0: tantos a la
// vez como hilos le dé ScreenScraper a tu usuario; sin usuario, de uno en uno), el arte y los datos que le FALTAN a cada juego de la biblioteca, también en PS4 y Switch, que
// Skraper no tiene. Va en segundo plano, se puede pausar, sigue donde lo dejó al volver a abrir relicario y para
// solo al llegar al límite de peticiones del día (sigue al día siguiente).
//
// La biblioteca (games.json) NO se toca: lo bajado va a Relicario-datos/screenscraper/ (imágenes en
// <consola>/<tipo>/ y lo de cada juego en <consola>.json) y se añade al cargar (merge), como igdb.json. Lo que ya
// tiene un juego (lo importado de Skraper, lo de libretro, tus manuales) manda: solo se rellenan huecos.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { creaTiempo, porciento, dura, junta } = require('./renderer/tiempo'); // 3.4.4
const orden = require('./orden-descarga'); // 4.14.0
const nombre = require('./nombre-ss'); // 4.14.1
const cajasLB = require('./cajas-lb'); // 5.2.1

const SS = process.env.ALEJANDRIA_SS_URL || 'https://api.screenscraper.fr/api2/';
const SOFT = 'Relicario';
const REGIONS = ['es', 'sp', 'eu', 'wor', 'us', 'uk', 'fr', 'jp', 'ss'];
// Tipo de ScreenScraper → tipo de arte de relicario (por orden de preferencia).
const MEDIA = [['box-2D', 'box_front'], ['box-2D-back', 'box_back'], ['box-2D-side', 'box_spine'], ['box-texture', 'box_full'],
  ['box-3D', 'box_3d'], ['wheel-hd', 'logo'], ['wheel', 'logo'], ['support-2D', 'media'], ['support-texture', 'media_label'],
  ['sstitle', 'title_screen'], ['ss', 'screenshot'], ['fanart', 'fanart'], ['manuel', 'manual'],
  ['video-normalized', 'video'], ['video', 'video'],
  // 2.22.1: lo demás que bajaba Skraper (sin los logos carbono y acero, que Juanjo no quiere)
  ['screenmarquee', 'marquee'], ['screenmarqueesmall', 'marquee'], ['steamgrid', 'steamgrid'], ['maps', 'map'],
  ['mixrbv1', 'mix'], ['mixrbv2', 'mix']];
// «Lo esencial»: la caja por delante y por detrás, el lomo, el logo, el cartucho o disco y el manual.
// 2.26.5: 'cover_hd' = cambiar las portadas pequeñas del catálogo por otra mejor (ver «Portadas pequeñas»); va aparte
// de los demás tipos, por eso no está en MEDIA y se quita al apuntar lo ya pedido.
const HD = 'cover_hd';
const ESSENTIAL = ['box_front', 'box_back', 'box_spine', 'logo', 'media', 'manual', HD];
const EVERYTHING = ['box_front', 'box_back', 'box_spine', 'logo', 'media', 'manual', 'box_full', 'box_3d', 'media_label',
  'title_screen', 'screenshot', 'fanart', 'video', 'marquee', 'steamgrid', 'map', 'mix', HD];
const MODES = ['esencial', 'todo', 'elegir', 'portadas'];
const TODO = 'todo2'; // 2.22.1 (fichas viejas): ya se pidió todo EVERYTHING
const TIMEOUT = 2 * 60e3, TIMEOUT_MEDIA = 10 * 60e3; // 2.26.0: una petición colgada no deja parado un hilo
const DISC = new Set(['ps1', 'ps2', 'ps3', 'ps4', 'gc', 'wii', 'dc', 'x360', 'xbox']);

// ---------- 2.26.5: portadas pequeñas ----------
// Las portadas de los catálogos vienen de libretro, muchas a 512 px o menos, y en la ficha salen borrosas. Si el lado
// mayor no llega a SMALL se busca en ScreenScraper la del MISMO país y se cambia solo si es claramente más grande.
const SMALL = 1000;
// País de la versión (No-Intro) → región de ScreenScraper. Con varios («USA / Europe») vale cualquiera de ellos.
const COUNTRY = { japan: ['jp'], usa: ['us'], europe: ['eu'], world: ['wor'], spain: ['sp', 'es'], france: ['fr'], germany: ['de'],
  italy: ['it'], 'united kingdom': ['uk'], australia: ['au'], korea: ['kr'], taiwan: ['tw'], china: ['cn'], asia: ['asi'],
  netherlands: ['nl'], sweden: ['se'], denmark: ['dk'], norway: ['no'], finland: ['fi'], portugal: ['pt'], greece: ['gr'],
  russia: ['ru'], brazil: ['br'], canada: ['ca'], poland: ['pl'] };
const countryCodes = (region) => [...new Set(String(region || '').split(/\s*[/,]\s*/).flatMap((x) => COUNTRY[x.toLowerCase()] || []))];
// 3.11.1: edición de la caja. Portada, trasera, lomo y caja desplegada tienen que ser de la misma: ScreenScraper daba el lomo
// americano para la portada japonesa. '' = no se sabe o vale para cualquiera.
const FACES = ['box_back', 'box_spine', 'box_full'];
const editionOf = (ss) => (ss === 'jp' ? 'jp' : /^(us|ca)$/.test(ss || '') ? 'us' : /^(kr|tw|cn|asi)$/.test(ss || '') ? 'asia' : /^(wor|ss|)$/.test(ss || '') ? '' : 'eu');
// La de la portada del juego. Una japonesa nunca se mezcla con las demás; entre la europea y la americana se prefiere la suya.
// Las portadas de Skraper no dicen su región (la de su versión es la de la ROM): no se sabe.
function coverEdition(g) {
  const c = g.cover || g.coverUrl || '', v = (g.versions || []).find((x) => x && c && (x.cover || x.coverUrl) === c) || g;
  if (!c || /_sk_/.test(c)) return '';
  const e = [...new Set(countryCodes(v.region).map(editionOf))];
  return e.length === 1 ? e[0] : e.includes('jp') && !e.includes('us') && !e.includes('eu') ? 'jp' : '';
}
const sameBox = (ed, art) => !ed || (ed === 'jp' ? art === 'jp' : art !== 'jp' && art !== 'asia');
// Reediciones con otra caja (Virtual Console, recopilatorios, ediciones limitadas…): ScreenScraper no las distingue, así
// que se quedan como están. Valen los idiomas, las revisiones, los discos y las marcas que no cambian la caja.
const plainEdition = (flags) => (String(flags || '').match(/\(.*?\)/g) || []).every((f) =>
  /^\(([A-Z][a-z](-[A-Za-z]+)?(, ?|\+|$|(?=\))))+\)$|^\((Rev|Disc|v)\b.*\)$|^\((NDSi Enhanced|EDC|Enhancement Chip|SGB Enhanced|GB Compatible|Rumble Version)[^)]*\)$/.test(f));
// ¿La nueva merece el cambio? Bastante más grande y de forma parecida (una vertical no sustituye a una apaisada).
function worthIt(old, now) {
  const big = (d) => Math.max(d.w, d.h);
  if (!now || !now.w || !now.h) return false;
  if (!old.w || !old.h) return big(now) >= 300; // la del catálogo ya no existe
  const shape = (now.w / now.h) / (old.w / old.h);
  return big(now) >= big(old) * 1.2 && now.w * now.h >= old.w * old.h * 1.4 && shape < 1.4 && shape > 1 / 1.4;
}
const urlKey = (u) => crypto.createHash('sha1').update(u).digest('hex').slice(0, 16);

const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/^the /, '').trim();
const query = (s) => String(s || '').replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/["\\:()]/g, ' ').replace(/\s+/g, ' ').trim();
const safe = (s) => String(s).replace(/[^\w.-]/g, '_');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function similar(a, b) {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const bg = (s) => { const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const k = s.slice(i, i + 2); m.set(k, (m.get(k) || 0) + 1); } return m; };
  const A = bg(a), B = bg(b); let inter = 0;
  for (const [k, n] of A) inter += Math.min(n, B.get(k) || 0);
  return (2 * inter) / (a.length - 1 + b.length - 1);
}
// 3.8.2: ¿es el mismo juego? Mismo nombre, sin contar signos ni espacios y con II = 2; o casi igual, pero entonces con los
// mismos números (antes «Dead Space 2» podía quedarse con el arte de «Dead Space 3»). V y X sueltas se dejan como están:
// Mega Man X no es Mega Man 10.
const ROMAN = { ii: 2, iii: 3, iv: 4, vi: 6, vii: 7, viii: 8, ix: 9, xi: 11, xii: 12, xiii: 13, xiv: 14, xv: 15 };
const words = (s) => norm(s).split(' ').filter(Boolean).map((w) => String(Object.hasOwn(ROMAN, w) ? ROMAN[w] : w));
const numbers = (w) => w.filter((x) => /\d/.test(x) || x.length === 1).join(' ');
function sameName(a, b) {
  const A = words(a), B = words(b);
  if (!A.length || !B.length) return 0;
  if (A.join('') === B.join('')) return 2;
  return numbers(A) === numbers(B) && similar(A.join(' '), B.join(' ')) >= 0.9 ? 1 : 0;
}
// 3.8.2: arte de la saga por revisar. Los títulos que solo cambian en el número («Dead Space 2» y «Dead Space 3») podían
// quedarse uno con el arte del otro; los bajados antes se comprueban una vez y, si está mal, se vuelven a pedir.
const SAGA = 'saga';
const sagaKey = (t) => words(t).filter((w) => w.length > 1 && !/\d/.test(w)).join(' ');
const NF = 2; // «no está» buscado como en la 3.8.2; los de antes (nf: 1) se vuelven a buscar
// 4.14.1: PS4 y Switch se buscan de otra manera (nombre-ss.js), así que sus «no está» de antes se piden otra vez.
const nfOf = (p) => (orden.RANKED.has(p) ? 3 : NF);
// 5.2.1: contraportada y lomo de PS4 y Switch que ScreenScraper no tiene: se bajan de LaunchBox (cajas-lb.js). Va aparte de los demás
// tipos, como SAGA, y no gasta peticiones de ScreenScraper. Lo probado se apunta en x.lb: { tipo: 1 bajada, 0 no valía }.
const LB = 'launchbox', LB_FACES = ['box_back', 'box_spine'];
// 5.3.1: ScreenScraper a veces mete en la respuesta un aviso suyo por delante o por detrás, o un salto de línea o una barra sueltos
// dentro de un texto. Se arregla lo que se pueda; null = está cortada de verdad.
function parseSS(text) {
  try { return JSON.parse(text); } catch (e) { /* se prueba arreglada */ }
  const a = text.indexOf('{'), b = text.lastIndexOf('}'); if (a < 0 || b < a) return null;
  const t = text.slice(a, b + 1).replace(/[\u0000-\u001f]+/g, ' ').replace(/\\(u[0-9a-fA-F]{4}|["\\/bfnrt])|\\/g, (m, ok) => (ok ? m : ''));
  try { return JSON.parse(t); } catch (e) { return null; }
}
const IMG_OK = (h) => (h[0] === 0xff && h[1] === 0xd8) || h.toString('latin1', 1, 4) === 'PNG' || h.toString('latin1', 8, 12) === 'WEBP' || h.toString('latin1', 0, 3) === 'GIF';
const PDF_OK = (h) => h.toString('latin1', 0, 4) === '%PDF';
const MP4_OK = (h) => h.toString('latin1', 4, 8) === 'ftyp' || (h[0] === 0x1a && h[1] === 0x45);

function createDescargador({ net, dataDir, creds, rawGames, ssSystems, hasLocal = () => ({}), isGreen = () => false, imageSize = () => null, shrink = (f) => f, store = () => null, fame = () => null, refreshFame = async () => false, log = () => {}, send = () => {} }) {
  const root = () => path.join(dataDir(), 'screenscraper');
  const stateFile = () => path.join(root(), 'estado.json');
  const platFile = (p) => path.join(root(), safe(p) + '.json');
  const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
  const writeJSON = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.tmp', JSON.stringify(v)); fs.renameSync(f + '.tmp', f); };

  // estado.json: { on, platforms: [ids en orden], mode: 'esencial'|'todo', day, today, limit, total }
  let st = readJSON(stateFile(), null) || {};
  st = { on: false, platforms: [], mode: 'esencial', kinds: [...ESSENTIAL], day: today(), today: 0, limit: 100000, total: 0, ...st };
  // 2.22.8: el tope era 20.000 al día, pero con claves de desarrollador ScreenScraper deja 100.000 (lo dice tu ficha de
  // miembro). Si te pasas del tuyo, ScreenScraper responde 430 y se sigue al día siguiente, así que no hace falta más.
  if (st.limit === 20000) st.limit = 100000;
  const saveState = () => { try { writeJSON(stateFile(), st); } catch (e) { log('ScreenScraper (descargas):', e.message); } };
  const plats = new Map(); // consola → { games: { id: { ss, m, nf, got: {tipo: ruta}, d: {datos} } } }
  const platData = (p) => { if (!plats.has(p)) plats.set(p, readJSON(platFile(p), null) || { games: {} }); return plats.get(p); };
  const dirty = new Set();
  const flush = () => { for (const p of dirty) try { writeJSON(platFile(p), platData(p)); } catch (e) { log('ScreenScraper (descargas):', e.message); } dirty.clear(); };

  // ---------- Al cargar la biblioteca: añadir lo bajado (solo huecos) ----------
  let memo = null;
  function merge(g, fileUrl) {
    if (!g || !g.id || !g.platform) return;
    if (!memo) memo = new Map();
    if (!memo.has(g.platform)) memo.set(g.platform, readJSON(platFile(g.platform), null));
    const pd = memo.get(g.platform); const x = pd && pd.games && pd.games[g.id];
    if (!x || (x.nf && !x.lb)) return;
    if (x.ss && !g.ssId) g.ssId = x.ss;
    const d = x.d || {};
    // La descripción de ScreenScraper (en español si la hay) gana a la de IGDB, que va en inglés, como la de Skraper.
    if (d.description && (!g.description || /^IGDB/.test(g.descriptionSource || ''))) { g.description = d.description; g.descriptionSource = 'ScreenScraper'; }
    for (const k of ['developer', 'publisher', 'genre', 'players']) if (!g[k] && d[k]) g[k] = d[k];
    if (!g.year && d.year) g.year = d.year;
    g.art = g.art || [];
    for (const [kind, rel] of Object.entries(x.got || {})) {
      const abs = path.join(root(), rel);
      const url = fileUrl('', abs);
      if (kind === 'manual') { if (!g.manualUrl) { g.manualPath = abs; g.manualUrl = url; } continue; }
      if (kind === 'video') { if (!g.video) g.video = url; continue; }
      // 2.22.1: también en cada versión, porque la pestaña Arte enseña el de la versión elegida (si no, no salía).
      const ed = x.ed && x.ed[kind], item = { type: kind, src: url, label: x.lb && x.lb[kind] ? 'LaunchBox' : 'ScreenScraper', ...(ed ? { ed } : {}) };
      for (const v of g.versions || []) if (v && Array.isArray(v.art) && !v.art.some((a) => a.type === kind)) v.art.push({ ...item });
      if (ed !== 'jp' && g.art.some((a) => a.type === kind)) continue;
      g.art.push(item);
      if (kind === 'box_front' && !g.cover) g.cover = url;
      if (kind === 'logo' && !g.logo) g.logo = url;
    }
  }
  const resetMemo = () => { memo = null; hdMemo = null; };

  // ---------- 2.26.5: portadas pequeñas ----------
  // Lo hecho se apunta por la dirección de la portada del catálogo (lleva el nombre exacto del juego y el país), no por el
  // número del juego: si el catálogo cambia de números, nunca acaba en otro juego. <consola>.json → covers:
  // { clave: { f: ruta, w, h } si se cambió, { n: 1 } si no hacía falta o no hay otra mejor }.
  // Solo cuentan las portadas del catálogo: las de Skraper, las tuyas y las de IGDB no se tocan.
  function catalogCovers(g) {
    const from = new Map();
    for (const o of [g, ...(g.versions || [])]) for (const a of (o && o.art) || [])
      if (a && a.type === 'box_front' && a.src && /\/libretro-thumbnails\/.*\/Named_Boxarts\//.test(a.url || '')) from.set(a.src, a.url);
    return from;
  }
  let hdMemo = null;
  // Al cargar: portada del catálogo → la mejor que se bajó (o null si en esa consola no hay ninguna).
  function betterCovers(g, fileUrl) {
    if (!g || !g.platform) return null;
    if (!hdMemo) hdMemo = new Map();
    if (!hdMemo.has(g.platform)) {
      const pd = readJSON(platFile(g.platform), null), c = (pd && pd.covers) || {}, ok = new Map();
      let there = new Set(); try { there = new Set(fs.readdirSync(path.join(root(), safe(g.platform), HD))); } catch (e) { /* ninguna */ }
      for (const [k, x] of Object.entries(c)) if (x.f && there.has(path.basename(x.f))) ok.set(k, x.f);
      hdMemo.set(g.platform, ok);
    }
    const ok = hdMemo.get(g.platform);
    if (!ok.size) return null;
    const out = new Map();
    for (const [src, url] of catalogCovers(g)) { const f = ok.get(urlKey(url)); if (f) out.set(src, fileUrl('', path.join(root(), f))); }
    return out.size ? out : null;
  }
  // Portadas de este juego que aún no se han mirado: una por versión con portada propia.
  function pendingCovers(g) {
    const done = platData(g.platform).covers || {}, from = catalogCovers(g), out = [], seen = new Set();
    if (!from.size) return out;
    for (const v of (g.versions || []).length ? g.versions : [g]) {
      const url = v && v.cover && from.get(v.cover);
      if (!url || seen.has(url)) continue;
      seen.add(url);
      const codes = countryCodes(v.region);
      if (!codes.length || !plainEdition(v.flags)) continue;
      const key = urlKey(url);
      if (!done[key]) out.push({ key, url, codes, file: path.resolve(g.__dir || '', v.cover), title: v.title || g.title, name: v.name || '' });
    }
    return out;
  }
  const noteCover = (p, key, x) => { const pd = platData(p); (pd.covers = pd.covers || {})[key] = x; dirty.add(p); };
  // Tamaño de la portada actual: del disco o, si aún no se ha bajado, leyendo solo el principio (no gasta cupo de
  // ScreenScraper). { w: 0 } = ya no existe o no es una imagen; null = no se ha podido saber (se deja para otro día).
  // 4.5.1: null es solo para fallos de conexión. Una portada rara daba null siempre y el juego se quedaba «por bajar» sin
  // remedio: Mario Party 4 (el tamaño va detrás de 9 KB de datos de cámara) y Bob Esponja (en libretro hay un texto de error).
  async function coverSize(c) {
    let buf = null; try { buf = fs.readFileSync(c.file); } catch (e) { /* aún no está en el disco */ }
    const local = buf && imageSize(buf); if (local) return local;
    let url = c.url, whole = false; // whole: con el principio no bastó y se pide entera
    for (let hop = 0, tries = 0; hop < 4;) {
      let r;
      try { r = await net.fetch(url, { headers: { 'User-Agent': SOFT, ...(whole ? {} : { Range: 'bytes=0-1023' }) }, signal: AbortSignal.timeout(30e3) }); buf = Buffer.from(await r.arrayBuffer()); }
      catch (e) { r = null; }
      if (r && r.status === 404) return { w: 0, h: 0 };
      if (!r || !r.ok) { if (++tries > 2) return null; await wait(tries * 3000); continue; }
      const d = imageSize(buf); if (d) return d;
      const t = buf.length < 400 ? buf.toString('utf8').trim() : ''; // enlace simbólico de libretro (ver fetchArtBuf)
      if (!t || /[\r\n<>]/.test(t)) { if (whole) return { w: 0, h: 0 }; whole = true; continue; }
      whole = false;
      url = new URL(t.split('/').map(encodeURIComponent).join('/'), url).href; hop++;
    }
    return { w: 0, h: 0 }; // enlaces que no llevan a ninguna imagen
  }
  // De las que quedan por mirar, las que son pequeñas de verdad (las demás se apuntan y no gastan ninguna petición).
  async function smallCovers(g) {
    const list = []; let left = false;
    for (const c of pendingCovers(g)) {
      const d = await coverSize(c);
      if (!d) { left = true; continue; }
      if (Math.max(d.w, d.h) >= SMALL) noteCover(g.platform, c.key, { n: 1 });
      else list.push({ ...c, old: d });
    }
    return { list, left };
  }
  async function improveCovers(g, j, list) {
    const names = (x) => (x.noms || []).map((n) => norm(n.text));
    const byTitle = new Map(), got = new Map(); // título → juego de ScreenScraper; imagen → { f, w, h } o null
    if (j.byRom) byTitle.set(norm(j.byRom), j);
    let n = 0;
    for (const c of list) {
      // Una ficha puede juntar dos juegos con cajas distintas («Bee Movie Game» y «Over the Hedge»): se exige el nombre
      // exacto y, si no está entre los de ese juego, se pregunta por esa versión aparte.
      const t = norm(c.title);
      if (!byTitle.has(t)) byTitle.set(t, names(j).includes(t) ? j : c.name ? await byRomName(g, c.name) : null);
      const jj = byTitle.get(t);
      const cands = ((jj && jj.medias) || []).filter((m) => m && m.url && m.type === 'box-2D' && c.codes.includes(m.region))
        .sort((a, b) => c.codes.indexOf(a.region) - c.codes.indexOf(b.region));
      let res = { n: 1 };
      for (const m of cands.slice(0, 2)) {
        const id = jj.id + '|' + m.region;
        if (!got.has(id)) {
          const ext = /^(png|jpg|jpeg|webp)$/i.test(m.format || '') ? m.format.toLowerCase() : 'png';
          let file = path.join(root(), safe(g.platform), HD, `${safe(jj.id)}-${safe(m.region)}.${ext}`), d = null;
          if (await download(m.url, file, IMG_OK)) {
            if (!isGreen(file)) { file = shrink(file); d = imageSize(fs.readFileSync(file)); }
          }
          got.set(id, { file, d, used: false });
        }
        const x = got.get(id);
        if (!worthIt(c.old, x.d)) continue;
        x.used = true; n++;
        res = { f: path.relative(root(), x.file).split(path.sep).join('/'), w: x.d.w, h: x.d.h };
        break;
      }
      noteCover(g.platform, c.key, res);
    }
    // Lo bajado que no era mejor no se guarda (salvo que ya lo use otra portada).
    const inUse = new Set(Object.values(platData(g.platform).covers || {}).map((x) => x.f && path.resolve(root(), x.f)));
    for (const x of got.values()) if (!x.used && !inUse.has(path.resolve(x.file))) try { fs.unlinkSync(x.file); } catch (e) { /* no estaba */ }
    return n;
  }

  // ---------- Qué le falta a cada juego ----------
  function present(g) {
    const have = new Set((g.art || []).map((a) => a && a.type).filter(Boolean));
    for (const v of g.versions || []) for (const a of v.art || []) if (a && a.type) have.add(a.type);
    if (g.cover || g.coverUrl) have.add('box_front');
    if (g.logo || g.logoUrl) have.add('logo');
    if (g.manual || (g.manualPages && g.manualPages.length)) have.add('manual');
    if (g.video || g.videoUrl) have.add('video');
    const loc = hasLocal(g) || {}; // contraportada, lomo y manual bajados antes desde la ficha
    for (const k of Object.keys(loc)) if (loc[k]) have.add(k);
    return have;
  }
  // 2.22.2: «A mi gusto» = los tipos que marques uno a uno (st.kinds).
  const wanted = () => (st.mode === 'portadas' ? [HD] : st.mode === 'todo' ? EVERYTHING : st.mode === 'elegir' ? EVERYTHING.filter((k) => (st.kinds || []).includes(k)) : ESSENTIAL);
  // Lo que ya se le pidió a ScreenScraper para este juego (si no lo bajó, es que no lo tiene). Las fichas de la 2.22.0/1
  // guardaban solo el modo.
  const askedOf = (x) => new Set(x.asked || (x.m === TODO ? EVERYTHING : x.m === 'todo' ? EVERYTHING.slice(0, 13) : x.m === 'esencial' ? ESSENTIAL : []));
  let sagas = new Map(); // juego → títulos de su consola que se podían confundir con él (se rellena al recontar)
  async function findSagas(games) {
    const by = new Map(), out = new Map();
    for (const g of games) {
      await breathe();
      const k = ssSystems[g.platform] && sagaKey(g.title); if (!k) continue;
      const id = g.platform + '|' + k; if (by.has(id)) by.get(id).push(g); else by.set(id, [g]);
    }
    for (const list of by.values()) for (const g of list.length > 1 ? list : []) {
      await breathe();
      const x = platData(g.platform).games[g.id];
      if (!x || !x.ss || x.sg) continue; // solo los bajados antes y sin revisar
      const near = list.filter((o) => !sameName(o.title, g.title) && similar(norm(o.title), norm(g.title)) >= 0.8).map((o) => o.title);
      if (near.length) out.set(g.platform + '|' + g.id, near);
    }
    sagas = out;
  }
  const doubtful = (g, x) => !!(x && !x.sg && Object.keys(x.got || {}).length && sagas.has(g.platform + '|' + g.id));
  function needs(g) {
    const pd = platData(g.platform), x = pd.games[g.id];
    const have = present(g);
    for (const k of Object.keys((x && x.got) || {})) have.add(k);
    const box = lbFaces(g, x, have).length ? [LB] : [];
    if (x && x.nf === nfOf(g.platform)) return box;
    const asked = x ? askedOf(x) : new Set();
    // 3.11.1: con portada japonesa, el lomo y la trasera que no se sabe de dónde son se vuelven a mirar una vez.
    if (coverEdition(g) === 'jp') for (const k of FACES) if (!(x && x.ed && k in x.ed)) { have.delete(k); asked.delete(k); }
    const list = wanted().filter((k) => (k === HD ? pendingCovers(g).length > 0 : !have.has(k) && !asked.has(k)));
    return [...list, ...(doubtful(g, x) ? [SAGA] : []), ...box];
  }
  // 5.2.1: caras de la caja que le faltan, que se quieren bajar, que tiene LaunchBox y que no se han probado aún.
  function lbFaces(g, x, have) {
    if (!orden.RANKED.has(g.platform)) return [];
    const list = LB_FACES.filter((k) => !have.has(k) && !(x && x.lb && k in x.lb) && wanted().includes(k));
    const c = list.length ? cajasLB.find(g) : null;
    return c ? list.filter((k) => c[k]) : [];
  }
  async function boxFromLB(g) {
    const pd = platData(g.platform), x = pd.games[g.id] = pd.games[g.id] || { got: {} }, have = present(g), c = cajasLB.find(g);
    for (const k of Object.keys(x.got = x.got || {})) have.add(k);
    let n = 0;
    for (const kind of lbFaces(g, x, have)) {
      const rel = path.join(safe(g.platform), kind, safe(g.id) + (path.extname(c[kind].url) || '.jpg')), file = path.join(root(), rel);
      let ok = await download(c[kind].url, file, IMG_OK, true, false);
      if (ok && !cajasLB.fits(g.platform, kind, imageSize(fs.readFileSync(file)))) { fs.unlinkSync(file); ok = false; }
      if (ok) { x.got[kind] = rel.split(path.sep).join('/'); (x.ed = x.ed || {})[kind] = c[kind].ed; n++; }
      (x.lb = x.lb || {})[kind] = ok ? 1 : 0; dirty.add(g.platform);
    }
    return n;
  }

  // ---------- Peticiones ----------
  // 2.26.0: los hilos y el cupo van con tu usuario, así que un rechazo no es para siempre: se vuelve a probar al darle a
  // Empezar y cada media hora (antes, hasta reabrir relicario).
  let badUser = '', badAt = 0;
  const rejected = (c) => badUser === userKey(c) && Date.now() - badAt < 30 * 60e3;
  const userKey = (c) => c.user + '\u0000' + (c.password || '');
  function params(noUser) {
    const c = creds();
    if (!c.devid || !c.devpassword) { const e = new Error('Faltan las claves de desarrollador de ScreenScraper (Ajustes → Cuentas)'); e.fatal = true; throw e; }
    const p = new URLSearchParams({ devid: c.devid.trim(), devpassword: c.devpassword.trim(), softname: SOFT, output: 'json' });
    if (c.user && !noUser && !rejected(c)) { p.set('ssid', c.user.trim()); p.set('sspassword', (c.password || '').trim()); }
    return p;
  }
  // 2.26.0: hilos = peticiones abiertas a la vez. Cada juego va en serie, así que hilos = juegos a la vez. Lo dice
  // ScreenScraper en cada respuesta (maxthreads); hasta saberlo, uno. Si se queja de que son muchos (429) se baja uno y
  // se recupera poco a poco.
  const MAX_THREADS = 8;
  let maxThreads = 1, less = 0, lessAt = 0, perMin = 0;
  const threads = () => {
    if (less && Date.now() - lessAt > 2 * 60e3) { less--; lessAt = Date.now(); }
    return Math.max(1, maxThreads - less);
  };
  function setThreads(n) {
    n = Math.max(1, Math.min(MAX_THREADS, +n || 1));
    if (n === maxThreads) return;
    log('ScreenScraper (descargas): juegos a la vez:', n);
    maxThreads = n; less = 0;
    if (pump) pump();
  }
  // Tope de peticiones por minuto (maxrequestspermin): si se llena, se espera un poco antes de pedir más.
  const lastMin = [];
  async function turn() {
    for (;;) {
      const now = Date.now();
      while (lastMin.length && now - lastMin[0] >= 60e3) lastMin.shift();
      if (!perMin || lastMin.length < perMin) { lastMin.push(now); return; }
      await wait(60e3 - (now - lastMin[0]) + 20);
    }
  }
  // Lo que ScreenScraper responde cuando no puede atender: hay que esperar y repetir, no dar la imagen por inexistente.
  const busyStatus = (n) => n === 401 || n === 423 || n === 429 || n >= 500;
  const offline = (e) => {
    const slow = !!e && /^(Timeout|Abort)Error$/.test(e.name);
    const err = new Error(slow ? 'ScreenScraper tarda demasiado' : 'Sin conexión con ScreenScraper'); err.offline = !slow; return err;
  };
  function failure(status, what) {
    const err = new Error(status === 430 || status === 431 ? 'Límite de hoy alcanzado' : status === 429 ? 'Demasiadas descargas a la vez' : what || 'ScreenScraper está saturado');
    if (status === 430 || status === 431) err.tomorrow = true;
    else if (status === 429) err.busy = true;
    return err;
  }
  const count = () => { if (st.day !== today()) { st.day = today(); st.today = 0; } st.today++; st.total++; speed.req++; };
  // Lo que se apunta en registro.txt o se enseña, sin tus claves.
  function sinClaves(t) {
    const c = creds();
    for (const k of [c.password, c.devpassword, c.user, c.devid].map((x) => (x || '').trim())) if (k) t = t.split(k).join('···').split(encodeURIComponent(k)).join('···');
    return t;
  }
  // Devuelve el JSON, null si ScreenScraper no conoce el juego, o lanza un error (.fatal, .tomorrow, .busy, .offline o nada: repetir más tarde).
  async function ss(endpoint, extra, noUser) {
    const p = params(noUser);
    for (const [k, v] of Object.entries(extra)) p.set(k, v);
    await turn(); count();
    let r, text;
    try { r = await net.fetch(SS + endpoint + '?' + p, { headers: { 'User-Agent': SOFT }, signal: AbortSignal.timeout(TIMEOUT) }); text = await r.text(); }
    catch (e) { throw offline(e); }
    // 5.3.1: el buscador (jeuRecherche, el de PS4 y Switch) manda sus errores como texto suelto y con un 200, como si todo fuera bien.
    // Antes salían como «ha respondido a medias» y no se sabía qué pasaba.
    const aviso = r.ok && !/^\s*[{[]/.test(text) && !parseSS(text) ? text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() : '';
    if ((r.status === 403 || aviso) && p.has('ssid') && /utilisateur/i.test(text)) {
      if (!rejected(creds())) log('ScreenScraper (descargas): no acepta tu usuario o contraseña; sigo sin él, de uno en uno');
      badUser = userKey(creds()); badAt = Date.now(); setThreads(1);
      return ss(endpoint, extra, true);
    }
    if (r.status === 404 || (r.status === 400 && endpoint === 'jeuInfos.php') || (r.ok && /non trouv/i.test(text.slice(0, 200)))) return null;
    if (!r.ok) {
      const why = text.replace(/\s+/g, ' ').trim().slice(0, 160);
      log('ScreenScraper (descargas)', endpoint, r.status, why);
      if (r.status === 403) { const err = new Error('ScreenScraper no acepta las claves de desarrollador'); err.fatal = true; throw err; }
      throw failure(r.status);
    }
    if (aviso) {
      const dice = sinClaves(aviso).slice(0, 120);
      log('ScreenScraper (descargas)', endpoint, r.status, 'aviso:', dice);
      if (/d[ée]velopp/i.test(aviso)) { const err = new Error('ScreenScraper no acepta las claves de desarrollador'); err.fatal = true; throw err; }
      if (/thread/i.test(aviso)) throw failure(429);
      if (/quota/i.test(aviso)) throw failure(430);
      throw new Error('ScreenScraper dice «' + dice + '»');
    }
    let json = null;
    // 2.26.0: una respuesta a medias ya no cuenta como «no está» (se quedaba sin arte para siempre): se repite luego.
    json = parseSS(text);
    if (!json) {
      log('ScreenScraper (descargas)', endpoint, 'respuesta a medias ·', extra.recherche || extra.gameid || extra.romnom || '', '·', text.length, 'letras · acaba en:', sinClaves(text).slice(-80).replace(/\s+/g, ' '));
      const err = new Error('ScreenScraper ha respondido a medias'); err.broken = true; throw err;
    }
    // Con tu usuario, ScreenScraper dice cuántas llevas hoy y cuántas puedes: se usa eso.
    const u = json && json.response && json.response.ssuser;
    if (u) { if (+u.requeststoday) st.today = Math.max(st.today, +u.requeststoday); if (+u.maxrequestsperday) st.ssMax = +u.maxrequestsperday; if (+u.maxrequestspermin) perMin = +u.maxrequestspermin; }
    if (p.has('ssid')) { badUser = ''; if (u && +u.maxthreads) setThreads(u.maxthreads); } else setThreads(1);
    return json;
  }
  const limit = () => Math.min(st.limit, st.ssMax || Infinity);
  // suya: es de ScreenScraper y cuenta para su cupo (5.2.1: las de LaunchBox no).
  async function download(url, file, ok, retry = true, suya = true) {
    if (suya) { await turn(); count(); } else speed.req++;
    let r, buf;
    try { r = await net.fetch(url, { headers: { 'User-Agent': SOFT }, signal: AbortSignal.timeout(TIMEOUT_MEDIA) }); buf = Buffer.from(await r.arrayBuffer()); }
    catch (e) { throw suya ? offline(e) : new Error('LaunchBox no contesta'); }
    if (!suya && (r.status === 429 || r.status >= 500)) throw new Error('LaunchBox está saturado');
    if (!suya && !r.ok) return false;
    // 2.26.0: con varias a la vez es más fácil que alguna imagen se encuentre ScreenScraper ocupado. Antes se daba por
    // inexistente y no se volvía a pedir; ahora se espera y se repite.
    if (r.status === 430 || r.status === 431 || r.status === 403 || busyStatus(r.status)) throw failure(r.status, r.status === 403 && 'ScreenScraper no deja bajar una imagen');
    if (!r.ok) return false;
    if (suya && buf.length < 3000 && !ok(buf) && /quota|satur|threads|ferm[ée]|erreur/i.test(buf.toString('utf8'))) throw failure(0);
    speed.bytes += buf.length;
    if (buf.length < 1000 || !ok(buf)) { // «NOMEDIA», texto de error…
      if (!retry || /^\s*NOMEDIA/.test(buf.toString('latin1', 0, 20))) return false;
      await wait(1000); return download(url, file, ok, false, suya); // ha llegado mal: se prueba otra vez
    }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file + '.tmp', buf); fs.renameSync(file + '.tmp', file);
    return true;
  }

  // Buscar el juego: por el nombre de la ROM (los catálogos usan los nombres No-Intro/Redump, que ScreenScraper conoce)
  // y, si no, por el título. Con la búsqueda solo vale si el nombre coincide de verdad (no se arriesga a mezclar juegos).
  async function byRomName(g, name) {
    const sys = ssSystems[g.platform];
    const r = await ss('jeuInfos.php', { ...(sys ? { systemeid: String(sys) } : {}), romtype: DISC.has(g.platform) ? 'iso' : 'rom', romnom: name + (DISC.has(g.platform) ? '.iso' : '.zip') });
    const j = r && r.response && r.response.jeu;
    return j && j.id ? j : null;
  }
  const titlesOf = (g) => [...new Set([g.title, ...(g.versions || []).filter((v) => v && v.name).map((v) => v.title)].filter((t) => words(t).length))];
  const matches = (j, titles) => Math.max(0, ...(j.noms || []).flatMap((n) => titles.map((t) => sameName(n.text, t))));
  // 3.8.2: ¿lo bajado es de otro de la saga? Solo si ScreenScraper dice que ese juego se llama como el otro y no como este.
  // Entonces se borra lo que se bajó de él (solo lo de esta carpeta) y el juego queda como nuevo.
  async function checkSaga(g) {
    const pd = platData(g.platform), x = pd.games[g.id];
    const r = await ss('jeuInfos.php', { systemeid: String(ssSystems[g.platform]), gameid: x.ss });
    const j = r && r.response && r.response.jeu;
    if (j && !matches(j, titlesOf(g)) && matches(j, sagas.get(g.platform + '|' + g.id) || []) === 2) {
      log('ScreenScraper (descargas): arte de otro juego, lo vuelvo a pedir ·', g.platform, '·', g.title, '← era', textOf(j.noms));
      for (const rel of Object.values(x.got || {})) try { fs.unlinkSync(path.join(root(), rel)); } catch (e) { /* no estaba */ }
      delete pd.games[g.id];
    } else x.sg = 1;
    dirty.add(g.platform);
  }
  // 4.14.1: PS4 y Switch. Muchos juegos comparten búsqueda («Tomb Raider», «Resident Evil»): lo que contesta se recuerda, solo
  // con los nombres. Un fallo no se guarda.
  const asked = new Map();
  function search(sys, q) {
    const k = sys + '|' + q.toLowerCase();
    if (!asked.has(k)) {
      if (asked.size >= 500) asked.delete(asked.keys().next().value);
      const p = ss('jeuRecherche.php', { systemeid: String(sys), recherche: q }).then((r) => ((r && r.response && r.response.jeux) || []).filter((j) => j && j.id)
        .map((j) => ({ id: String(j.id), names: (j.noms || []).map((n) => n && n.text).filter(Boolean) })));
      asked.set(k, p);
      p.catch(() => asked.delete(k));
    }
    return asked.get(k);
  }
  async function findByTitle(g) {
    const sys = ssSystems[g.platform], seen = [], others = new Set();
    const rate = (j) => Math.max(0, ...j.names.map((n) => nombre.match(n, g.title)));
    let edition = null; // si no sale el juego a secas, una edición suya
    for (const q of nombre.queries(g.title, isBest(g) ? 6 : 4)) {
      const list = await search(sys, q);
      seen.push(`«${q}» ${list.length}`);
      let hit = null;
      for (const j of list) { const r = rate(j); if (r === 2) { hit = j; break; } if (r === 1 && !edition) edition = j; if (!r && j.names[0]) others.add(j.names[0]); }
      if (hit || edition) {
        const info = await ss('jeuInfos.php', { systemeid: String(sys), gameid: (hit || edition).id });
        const j = info && info.response && info.response.jeu;
        if (j && j.id) return j;
        if (!hit) edition = null;
      }
    }
    // Queda preguntar por el título como si fuera el archivo. Solo con los tuyos y los conocidos: ScreenScraper tiene un tope
    // diario de «no encontrados» y los raros lo gastarían.
    if (isBest(g)) {
      const j = await byRomName(g, nombre.queries(g.title, 1)[0] || g.title);
      if (j && (j.noms || []).some((n) => n && nombre.match(n.text, g.title))) return j;
      seen.push(`por archivo: ${j ? textOf(j.noms) : 'nada'}`);
    }
    log('ScreenScraper (descargas): no está', g.platform, '·', g.title, '· búsquedas:', seen.join(', ') || 'ninguna', others.size ? '· salían: ' + [...others].slice(0, 6).join(' | ') : '');
    return null;
  }
  async function findGame(g) {
    const sys = ssSystems[g.platform];
    const base = sys ? { systemeid: String(sys) } : {};
    const vs = (g.versions || []).filter((v) => v && v.name);
    if (sys && orden.RANKED.has(g.platform) && !vs.length) return findByTitle(g);
    const v = vs.find((x) => x.preferred) || vs[0];
    if (v) {
      const j = await byRomName(g, v.name);
      if (j) { j.byRom = v.title || g.title; return j; }
    }
    // 3.8.2: en Xbox 360 ScreenScraper conoce pocos nombres de ROM y casi 4 de cada 10 juegos salían como «no están»
    // teniéndolos. Ahora se insiste: por título, por la parte de antes del guion, por el título como si fuera el archivo
    // y por las otras versiones (USA, Japón…). Solo vale si el nombre coincide.
    const isIt = (j) => matches(j, titlesOf(g));
    const seen = [];
    const main = query(String(g.title).split(/ - |: /)[0]);
    for (const q of new Set([query(g.title), query(String(g.title).replace(/[^\p{L}\p{N}]+/gu, ' ')), main])) {
      if (q.replace(/\bthe\b/gi, '').trim().length < 4) continue; // ScreenScraper no busca nombres tan cortos
      const r = await ss('jeuRecherche.php', { ...base, recherche: q });
      const jeux = ((r && r.response && r.response.jeux) || []).filter((j) => j && j.id);
      seen.push(`«${q}» ${jeux.length}`);
      const best = jeux.find((j) => isIt(j) === 2) || jeux.find((j) => isIt(j));
      if (!best) continue;
      if (best.medias && best.medias.length) return best;
      const info = await ss('jeuInfos.php', { ...base, gameid: String(best.id) });
      return (info && info.response && info.response.jeu) || best;
    }
    // Sin nombres de ROM (PS4 y Switch) no se prueba: miles de fallos seguidos agotan el cupo diario de «no encontrados».
    const plain = v ? await byRomName(g, query(g.title)) : null;
    if (plain && isIt(plain)) return plain;
    for (const x of vs.filter((y) => y !== v).slice(0, 4)) {
      const j = await byRomName(g, x.name);
      if (j) { j.byRom = x.title || g.title; return j; }
    }
    log('ScreenScraper (descargas): no está', g.platform, '·', g.title, '· búsquedas:', seen.join(', ') || 'ninguna');
    return null;
  }
  const regionRank = (m) => (REGIONS.indexOf(m.region || '') + 1) || (m.region ? 50 : 40);
  const textOf = (list, prefer = ['es', 'sp', 'en']) => {
    const arr = (Array.isArray(list) ? list : []).filter((x) => x && x.text);
    for (const l of prefer) { const x = arr.find((y) => (y.langue || y.region) === l); if (x) return x.text; }
    return arr[0] ? arr[0].text : '';
  };

  async function doGame(g, wants) {
    if (!wants.includes(LB)) return doGameSS(g, wants);
    const falta = needs(g), rest = wants.filter((k) => k !== LB && falta.includes(k)), r = rest.length ? await doGameSS(g, rest) : { files: 0 };
    const n = await boxFromLB(g); // lo que ScreenScraper no haya dado
    return { ...r, files: (r.files || 0) + n, nf: !!platData(g.platform).games[g.id].nf };
  }
  async function doGameSS(g, wants) {
    if (wants.includes(SAGA)) {
      await checkSaga(g);
      wants = needs(g).filter((k) => k !== LB);
      if (!wants.length) return { files: 0 };
    }
    // 2.26.5: primero se miden las portadas; si ninguna es pequeña y no falta nada más, no se pregunta a ScreenScraper.
    const need = wants.filter((k) => k !== HD);
    const small = wants.includes(HD) ? await smallCovers(g) : { list: [], left: false };
    if (!need.length && !small.list.length) return { files: 0, left: small.left };
    const pd = platData(g.platform);
    const x = pd.games[g.id] || { got: {} };
    const j = await findGame(g);
    // Desde aquí lo que se vaya bajando queda apuntado: si se corta a medias, no se vuelve a bajar.
    if (j && !pd.games[g.id]) pd.games[g.id] = x;
    if (!j) { pd.games[g.id] = { ...x, nf: nfOf(g.platform) }; dirty.add(g.platform); return { nf: true }; }
    x.ss = String(j.id); x.sg = 1;
    // Datos: los que vienen en la misma respuesta (no gastan peticiones).
    const d = x.d || {};
    const syn = textOf(j.synopsis); if (syn) d.description = syn;
    if (j.developpeur && j.developpeur.text) d.developer = j.developpeur.text;
    if (j.editeur && j.editeur.text) d.publisher = j.editeur.text;
    if (j.joueurs && j.joueurs.text) d.players = String(j.joueurs.text).replace(/^1-/, '');
    const genre = (j.genres || []).map((ge) => textOf(ge.noms)).filter(Boolean).slice(0, 2).join(', '); if (genre) d.genre = genre;
    const yr = ((j.dates || []).map((t) => String(t.text || '').slice(0, 4)).filter((t) => /^\d{4}$/.test(t)).sort()[0]);
    if (yr) d.year = +yr;
    x.d = d;
    const medias = (j.medias || []).filter((m) => m && m.url && m.type);
    let n = 0;
    const ed = coverEdition(g);
    for (const kind of need) {
      const face = FACES.includes(kind), again = face && ed === 'jp' && !(x.ed && kind in x.ed) && (x.got[kind] || present(g).has(kind));
      if (x.got[kind] && !again) continue;
      if (face) (x.ed = x.ed || {})[kind] = x.got[kind] ? 'otra' : '';
      const types = MEDIA.filter(([, k]) => k === kind).map(([t]) => t);
      const cands = medias.filter((m) => types.includes(m.type) && (!again || editionOf(m.region) === 'jp'))
        .sort((a, b) => (face && ed ? (editionOf(b.region) === ed) - (editionOf(a.region) === ed) || sameBox(ed, editionOf(b.region)) - sameBox(ed, editionOf(a.region)) : 0) || types.indexOf(a.type) - types.indexOf(b.type) || regionRank(a) - regionRank(b));
      for (const m of cands.slice(0, 2)) { // si la primera es una plantilla verde, se prueba otra región
        const ext = kind === 'manual' ? 'pdf' : kind === 'video' ? 'mp4' : (/^(png|jpg|jpeg|webp|gif)$/i.test(m.format || '') ? m.format.toLowerCase() : 'png');
        const rel = path.join(safe(g.platform), kind, safe(g.id) + '.' + ext);
        const file = path.join(root(), rel);
        if (!(await download(m.url, file, kind === 'manual' ? PDF_OK : kind === 'video' ? MP4_OK : IMG_OK))) continue;
        if (kind !== 'manual' && kind !== 'video' && isGreen(file)) { try { fs.unlinkSync(file); } catch (e) { /* nada */ } continue; }
        x.got[kind] = rel.split(path.sep).join('/'); if (face) x.ed[kind] = editionOf(m.region) || 'wor'; n++; dirty.add(g.platform);
        break;
      }
    }
    x.asked = [...new Set([...askedOf(x), ...need])]; delete x.m; delete x.nf;
    pd.games[g.id] = x; dirty.add(g.platform);
    const better = small.list.length ? await improveCovers(g, j, small.list) : 0;
    return { files: n + better, better, left: small.left };
  }

  // ---------- El bucle ----------
  // 2.22.8: cuánto tarda de verdad (va a registro.txt cada 25 juegos), para saber si lo lento es ScreenScraper.
  const speed = { t: Date.now(), games: 0, req: 0, bytes: 0, wait: 0 };
  function speedLog() {
    const min = (Date.now() - speed.t) / 60e3; if (min <= 0) return;
    log(`ScreenScraper (descargas): ${speed.games} juegos en ${min.toFixed(1)} min (${(speed.games / min).toFixed(1)}/min) · ${speed.req} peticiones (${((Date.now() - speed.t - speed.wait) / 1000 / Math.max(1, speed.req)).toFixed(1)} s de media) · ${(speed.bytes / 1048576).toFixed(0)} MB bajados · ${Math.round(speed.wait / 1000)} s esperando · ${threads()} a la vez`);
    Object.assign(speed, { t: Date.now(), games: 0, req: 0, bytes: 0, wait: 0 });
  }
  let pump = null, hold = null, fails = 0, rounds = 0, lastFlush = 0;
  let again = false, done = 0, running = false, stopAsked = false, sleepUntil = 0, wake = null, lastError = '', current = null, counts = null;
  // 3.4.4: cuánto va de las consolas elegidas y cuánto falta. El porcentaje es de juegos; el tiempo va por lo que hay que
  // pedir (cada cosa que falta de cada juego), con un reloj que se para en las esperas. Si lo que queda no cabe en las
  // peticiones de hoy, se cuentan los días que hacen falta.
  // 4.14.0: PS4 y Switch van por orden de lo buenos y conocidos que son (orden-descarga.js). ranks: juego → { tier, s }.
  let ranks = new Map();
  function rankAll(games) {
    ranks = new Map();
    const mine = orden.mineOf(games, store), fames = new Map();
    for (const g of games) {
      if (!orden.RANKED.has(g.platform)) continue;
      if (!fames.has(g.platform)) fames.set(g.platform, fame(g.platform));
      ranks.set(g.id, orden.rank(g, mine, fames.get(g.platform)));
    }
  }
  const isBest = (g) => { const r = ranks.get(g.id); return !!r && r.tier <= 1; };
  // Las notas de IGDB se renuevan de vez en cuando. Si IGDB no contesta en un minuto se sigue con lo que haya.
  let fameJob = null;
  function freshFame() {
    if (fameJob) return fameJob;
    const plats = [...orden.RANKED].filter((p) => ssSystems[p]);
    const job = Promise.resolve().then(() => refreshFame(plats)).catch((e) => { log('ScreenScraper (descargas): sin las notas de IGDB para ordenar:', e.message); return false; });
    fameJob = Promise.race([job, wait(60e3).then(() => false)]).finally(() => { fameJob = null; });
    return fameJob;
  }
  let tiempo = null, parado = 0, pedido = 0, desde = 0; // pedido: cosas ya miradas en esta marcha; desde: st.total al empezar
  const reloj = () => Date.now() - parado;
  function empiezaTiempo() { parado = 0; pedido = 0; desde = st.total; tiempo = creaTiempo({ ahora: reloj }); }
  function avance() {
    let games = 0, pending = 0, quedan = 0;
    const best = { games: 0, pending: 0, quedan: 0 }; // 4.14.0: los tuyos y los conocidos de PS4 y Switch
    for (const p of st.platforms) {
      const c = counts && counts[p]; if (!c) continue;
      games += c.games; pending += c.pending; for (const k in c.miss) quedan += Math.max(0, c.miss[k]);
      if (c.best) { best.games += c.best.games; best.pending += c.best.pending; best.quedan += Math.max(0, c.best.quedan); }
    }
    if (!games) return null;
    const hechos = games - pending;
    // Las consolas que no van por orden y están antes que PS4 o Switch en la lista se bajan enteras primero: cuentan en lo que
    // falta para tener los buenos.
    const antes = (b) => {
      let n = b.quedan, last = -1;
      st.platforms.forEach((p, i) => { const c = counts[p]; if (c && c.best && c.best.pending) last = i; });
      st.platforms.slice(0, last).forEach((p) => { const c = counts[p]; if (c && !c.best) for (const k in c.miss) n += Math.max(0, c.miss[k]); });
      return n;
    };
    const queda = (n) => { // n: cosas que quedan por pedir
      let ms = tiempo.queda(pedido, pedido + n);
      if (ms !== null) {
        const faltan = ((st.total - desde) / pedido) * n, hoy = Math.max(0, limit() - 30 - st.today);
        if (faltan > hoy) { const otros = faltan - hoy, dias = Math.floor(otros / limit()); ms = msToTomorrow() + dias * 864e5 + ms * ((otros - dias * limit()) / faltan); }
      }
      return ms;
    };
    const ya = running && tiempo && !stopAsked, ms = ya && pending ? queda(quedan) : null;
    return { games, hechos, pct: pending ? Math.min(99, Math.floor((hechos / games) * 100)) : 100, texto: junta(porciento(hechos, games), dura(ms)),
      best: best.games ? { games: best.games, hechos: best.games - best.pending, texto: best.pending ? dura(ya ? queda(antes(best)) : null) : '' } : null };
  }
  function status() {
    if (st.day !== today()) { st.day = today(); st.today = 0; }
    return { on: !!st.on, running, mode: st.mode, kinds: st.kinds || ESSENTIAL, platforms: st.platforms, today: st.today, limit: limit(), total: st.total,
      sleepUntil, error: lastError, current, counts, threads: threads(), avance: avance(), noUser: !creds().user, user: !badUser };
  }
  const push = () => send(status());
  // Una sola espera para todos los hilos: si fallan varios a la vez no se suman.
  function snooze(ms, why) {
    if (hold) return hold;
    const t0 = Date.now(); let timer = null;
    sleepUntil = t0 + ms; lastError = why || '';
    log('ScreenScraper (descargas): espero', Math.round(ms / 1000), 's ·', why || '');
    hold = new Promise((r) => { wake = r; timer = setTimeout(r, ms); }).then(() => {
      clearTimeout(timer); wake = null; hold = null; sleepUntil = 0; speed.wait += Date.now() - t0; parado += Date.now() - t0;
    });
    push();
    return hold;
  }
  function msToTomorrow() { const d = new Date(); d.setHours(24, 5, 0, 0); return d - Date.now(); }
  // Recuento por consola (lo que queda y lo hecho), para la pantalla.
  // 2.22.3: cede el proceso cada pocos ms (con decenas de miles de juegos lo dejaba congelado al abrir relicario).
  let lastBreath = Date.now();
  const breathe = async () => { if (Date.now() - lastBreath > 12) { await new Promise((r) => setImmediate(r)); lastBreath = Date.now(); } };
  async function tally(games) {
    const out = {};
    await findSagas(games);
    rankAll(games);
    for (const g of games) {
      await breathe();
      if (!ssSystems[g.platform]) continue;
      const c = out[g.platform] || (out[g.platform] = { games: 0, pending: 0, done: 0, nf: 0, miss: {},
        better: Object.values(platData(g.platform).covers || {}).filter((x) => x.f).length }); // 2.26.5: portadas cambiadas
      c.games++;
      const best = isBest(g);
      if (orden.RANKED.has(g.platform)) { c.best = c.best || { games: 0, pending: 0, quedan: 0 }; if (best) c.best.games++; }
      const x = platData(g.platform).games[g.id];
      const ns = needs(g);
      if (!ns.length && x && x.nf === nfOf(g.platform)) { c.nf++; continue; }
      if (!ns.length) { c.done++; continue; }
      c.pending++;
      if (best) { c.best.pending++; c.best.quedan += ns.length; }
      for (const k of ns) c.miss[k] = (c.miss[k] || 0) + 1; // 2.22.4: qué falta, para verlo en la pantalla
    }
    return out;
  }
  // 2.26.0: varios juegos a la vez (threads()), cada uno en serie. Si algo falla, el juego vuelve a la cola: no se da
  // por hecho ni por inexistente.
  let okCount = 0;
  const PAUSES = [30e3, 2 * 60e3, 5 * 60e3, 10 * 60e3, 20 * 60e3, 30 * 60e3]; // si sigue fallando, cada vez más
  function runQueue(p, q) {
    return new Promise((resolve) => {
      let active = 0;
      let over = false;
      const finish = () => { over = true; pump = null; resolve(); };
      const next = () => {
        if (over) return;
        if (stopAsked || !q.length) { if (!active) finish(); return; }
        if (hold) { hold.then(next); return; }
        if (st.day !== today()) { st.day = today(); st.today = 0; }
        if (st.today >= limit() - 30) { save(); snooze(msToTomorrow(), 'Límite de hoy alcanzado: sigue mañana').then(next); return; }
        // Tras una espera prueba uno solo; en cuanto va bien, vuelven todos.
        while (active < (rounds ? 1 : threads()) && q.length) {
          active++;
          one(p, q.shift(), q).catch((e) => log('ScreenScraper (descargas):', e.stack || e.message))
            .then(() => wait(60)).then(() => { active--; next(); });
        }
      };
      pump = next;
      next();
    });
  }
  const rotos = new Set(); // juegos distintos con la respuesta a medias desde el último que fue bien
  async function one(p, it, q) {
    const { g, need } = it;
    current = { platform: p, title: g.title };
    push();
    try {
      const r = await doGame(g, need);
      const c = counts && counts[p];
      if (c && r.better) c.better += r.better;
      if (c && !r.left) { c.pending = Math.max(0, c.pending - 1); if (r.nf) c.nf++; else c.done++; for (const k of need) if (c.miss && c.miss[k]) c.miss[k]--; if (c.best && isBest(g)) { c.best.pending = Math.max(0, c.best.pending - 1); c.best.quedan -= need.length; } pedido += need.length; }
      okCount++; fails = 0; rounds = 0; rotos.clear();
      if (!hold) lastError = '';
      if (Date.now() - lastFlush > 15e3) { lastFlush = Date.now(); save(); }
      if (++speed.games >= 25) speedLog();
    } catch (e) {
      save();
      if (e.fatal) { lastError = e.message; st.on = false; stopAsked = true; if (wake) wake(); return; }
      if (e.tomorrow) { q.unshift(it); st.today = Math.max(st.today, limit()); if (!hold) snooze(msToTomorrow(), 'Límite de hoy alcanzado: sigue mañana'); return; }
      if (e.busy) {
        q.unshift(it);
        if (hold) return;
        if (threads() > 1) less++;
        lessAt = Date.now();
        snooze(Math.min(60e3, 10e3 * ++rounds), e.message + ': espero un momento'); return;
      }
      // 5.3.1: hay juegos cuya respuesta llega siempre mal, y el problema es de ellos. Si la consola acababa solo con esos por bajar,
      // la descarga entera se quedaba horas esperando sin pasar a la siguiente. Ahora se prueban dos veces y se sigue; solo se
      // espera si van mal muchos juegos distintos seguidos.
      if (e.broken) {
        rotos.add(g.id);
        if (rotos.size < 8) {
          if (++it.tries >= 2) log('ScreenScraper (descargas): dejo para otro día', g.id, '·', g.title, '·', e.message);
          else q.push(it);
          return;
        }
      }
      // Si otros juegos van bien y este falla una y otra vez, el problema es él: se deja pendiente para otro día.
      if (!e.offline) {
        if (!it.tries++) it.ok = okCount;
        if (it.tries >= 4 && (e.broken || okCount > it.ok)) { log('ScreenScraper (descargas): dejo para otro día', g.id, '·', g.title, '·', e.message); return; }
        q.push(it);
      } else q.unshift(it);
      // Un fallo suelto no para a los demás; tres seguidos sin que nada vaya bien (o sin conexión), sí.
      fails++;
      if (!hold && (e.offline || fails >= 3)) { snooze(PAUSES[Math.min(++rounds, PAUSES.length) - 1], e.message + ': vuelvo a probar en un rato'); }
    }
  }
  async function loop() {
    if (running) return;
    running = true; stopAsked = false; lastError = ''; fails = 0; rounds = 0; rotos.clear();
    try {
      await wait(0);
      const games = await rawGames();
      if (st.platforms.some((p) => orden.RANKED.has(p))) await freshFame();
      counts = await tally(games);
      empiezaTiempo(); push();
      // 4.14.0: tres vueltas. En la primera, cada consola entera, pero de PS4 y Switch solo los tuyos y los conocidos; en la
      // segunda, los de en medio de PS4 y Switch, y en la tercera, los raros. Así los buenos de Switch no esperan a toda la PS4.
      const by = new Map();
      for (const p of st.platforms) if (ssSystems[p]) by.set(p, []);
      for (const g of games) if (by.has(g.platform)) by.get(g.platform).push(g);
      const turnOf = (g) => Math.max(0, (ranks.get(g.id) || { tier: 0 }).tier - 1);
      for (let vuelta = 0; vuelta < 3; vuelta++) for (const [p, list] of by) {
        if (stopAsked) break;
        const q = [];
        for (const g of list) { if (turnOf(g) !== vuelta) continue; await breathe(); const n = needs(g); if (n.length) q.push([g, n]); }
        const byTitle = (a, b) => String(a[0].title).localeCompare(String(b[0].title));
        if (orden.RANKED.has(p)) { const R = (x) => ranks.get(x[0].id); q.sort((a, b) => R(a).tier - R(b).tier || R(b).s - R(a).s || byTitle(a, b)); }
        // En las demás, primero los que tienen menos (más les va a lucir), luego el resto; dentro, por título.
        else q.sort((a, b) => b[1].length - a[1].length || byTitle(a, b));
        await runQueue(p, q.map(([g, need]) => ({ g, need, tries: 0, ok: 0 })));
      }
      if (!stopAsked && !again) { st.on = false; current = null; lastError = ''; }
    } catch (e) { lastError = e.message; log('ScreenScraper (descargas):', e.stack || e.message); }
    finally {
      flush(); saveState(); running = false; current = null; resetMemo(); push();
      // 2.22.7: si le diste a Empezar (u otras consolas) mientras acababa, vuelve a empezar con lo nuevo.
      if (again && st.on) { again = false; setTimeout(resume, 500); }
      again = false;
    }
  }
  function start(opts = {}) {
    if (opts.platforms) st.platforms = opts.platforms.filter((p) => ssSystems[p]);
    if (opts.mode) st.mode = MODES.includes(opts.mode) ? opts.mode : 'esencial';
    if (Array.isArray(opts.kinds)) st.kinds = opts.kinds.filter((k) => EVERYTHING.includes(k));
    if (!st.platforms.length) return status();
    st.on = true; saveState();
    // 2.22.7: antes, Pausar y Empezar enseguida dejaba «En marcha» sin bajar nada (el bucle viejo acababa por la pausa
    // y no arrancaba otro). Ahora la pausa se anula y, si el bucle ya iba, se repasa la lista al acabar.
    stopAsked = false; badUser = '';
    if (!running) loop();
    else { again = true; if (wake) wake(); if (pump) pump(); }
    return status();
  }
  // 5.3.1: en pausa ya no queda puesto el aviso de la última espera («vuelvo a probar en un rato»), que no era verdad.
  function pause() { st.on = false; stopAsked = true; lastError = ''; saveState(); if (wake) wake(); push(); return status(); }
  function configure(opts = {}) {
    if (opts.platforms) st.platforms = opts.platforms.filter((p) => ssSystems[p]);
    if (opts.mode) st.mode = MODES.includes(opts.mode) ? opts.mode : 'esencial';
    if (Array.isArray(opts.kinds)) st.kinds = opts.kinds.filter((k) => EVERYTHING.includes(k));
    if (opts.limit) st.limit = Math.max(100, +opts.limit || 100000);
    saveState();
    if (!running) counts = null;
    return status();
  }
  async function info() {
    if (!counts && !running) {
      const games = await rawGames();
      counts = await tally(games);
      // La primera vez aún no están las notas de IGDB: se piden sin hacer esperar a la pantalla y se recuenta.
      if (ranks.size) freshFame().then(async (changed) => { if (changed && !running) { counts = await tally(games); push(); } }).catch((e) => log('ScreenScraper (descargas):', e.message));
    }
    return status();
  }
  // Al abrir relicario: si estaba en marcha, sigue sola.
  function resume() { if (st.on && st.platforms.length && !running) loop(); }
  // 2.22.7: vigilante: si está en marcha pero el bucle se ha parado por lo que sea, sigue solo (cada minuto).
  const guard = setInterval(() => {
    if (!st.on || running || stopAsked || !st.platforms.length) return;
    log('ScreenScraper (descargas): estaba en marcha pero parada; sigo', lastError ? '(' + lastError + ')' : '');
    loop();
  }, 60e3);
  if (guard.unref) guard.unref();

  const save = () => { flush(); saveState(); }; // al cerrar relicario
  // 2.22.2: «Borrar imágenes verdes»: lo bajado que se ha mandado a la papelera se olvida (se volverá a pedir).
  function forget(files) {
    const set = new Set([...files].map((f) => path.resolve(f)));
    let n = 0;
    let ents = []; try { ents = fs.readdirSync(root()).filter((f) => f.endsWith('.json') && f !== 'estado.json'); } catch (e) { return 0; }
    for (const f of ents) {
      const p = f.slice(0, -5), pd = platData(p);
      for (const x of Object.values(pd.games || {})) for (const [k, rel] of Object.entries(x.got || {})) {
        if (!set.has(path.resolve(root(), rel))) continue;
        delete x.got[k]; x.asked = [...askedOf(x)].filter((a) => a !== k); delete x.m; dirty.add(p); n++;
      }
      // 2.26.5: una portada mejorada que se borra: vuelve la del catálogo (y no se pide otra vez la misma).
      for (const [k, x] of Object.entries(pd.covers || {})) if (x.f && set.has(path.resolve(root(), x.f))) { pd.covers[k] = { n: 1 }; dirty.add(p); n++; }
    }
    flush(); resetMemo(); counts = null;
    return n;
  }
  const dir = () => root();
  return { forget, dir, save, merge, betterCovers, resetMemo, start, pause, configure, info, resume, status, _test: { sameName, findSagas, needs, findGame, doGame, present, pendingCovers, countryCodes, plainEdition, worthIt } };
}

module.exports = { createDescargador, editionOf, coverEdition, sameBox, ESSENTIAL, EVERYTHING };
