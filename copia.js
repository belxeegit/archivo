// relicario — «copia ligera» del archivo para el móvil (1.5). Parte del PC.
//
// El móvil (relicario escáner) se baja, por consola, una versión pequeña del archivo para ver las fichas y reconocer
// cajas sin el PC y sin internet. Por cada consola se preparan tres archivos en Relicario-datos/movil/:
//   <consola>.json.gz   datos de cada juego (título, año, estudio, género, versiones, créditos, saga…) y dónde está
//                       su arte dentro del .pack
//   <consola>.pack      carátula (360 px) + contraportada y 2 capturas (280 px), en JPEG, una detrás de otra
//   <consola>.huellas   las huellas de sus carátulas (mismo formato que defaults/huellas, ver escaner.js)
// Nada de manuales, música ni vídeos: se quedan en el PC.
// Al rehacer una consola se aprovechan las imágenes que ya estaban en el .pack anterior (solo se baja lo nuevo).
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { creaTiempo } = require('./renderer/tiempo'); // 3.4.4

const COVER_W = 360, ART_W = 280, COVER_Q = 74, ART_Q = 64;
const EST_PER_GAME = 40 * 1024; // estimación para enseñar en el móvil antes de preparar nada
const PARALLEL = 6;

// Clave de saga sacada del título (igual idea que sagaKeyOf en renderer/app.js).
const norm = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const sagaKeyOf = (t) => norm(String(t || '').replace(/\(.*?\)|\[.*?\]/g, ' ').split(/\s*:\s+|\s+[-–]\s+/)[0])
  .replace(/^the\s+/, '').replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+(\d{1,3}|[ivx]{1,5}|ii|zero|advance|ds|3d|64|gb|portable|remix|plus|deluxe|dx|hd)$/g, '')
  .replace(/\s+(\d{1,3}|[ivx]{1,5})$/, '').replace(/\s+(part|no|vol|episode|chapter)$/, '').replace(/\s+/g, ' ').trim();

/**
 * opts:
 *   dataDir()                       carpeta Relicario-datos
 *   source()                        { platforms: [{ id, name, maker, year }], games: [juego crudo con __dir], entities: Map(id → nombre) }
 *   image(dir, src, url)            → Promise<Buffer|null>  (archivo del disco o, si no está, bajado a memoria; no se guarda)
 *   resize(buf, width, quality)     → Buffer jpeg | null
 *   huellas(gameIds: Set)           → Promise<{ keys, ar, body: Buffer }>  (las del escáner, de serie + las de tus carpetas)
 *   describe(buf)                   → { h: Int8Array, ar } | null  (huella de una portada que no tenía)
 *   onChange(), log(...)
 */
function createCopia(opts) {
  const { log = () => {} } = opts;
  const dir = () => path.join(opts.dataDir(), 'movil');
  const file = (p, ext) => path.join(dir(), p + ext);
  const metaFile = () => path.join(dir(), 'copias.json');
  const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
  let meta = null; // { <consola>: { rev, at, count, size: { json, pack, huellas } } }
  const getMeta = () => (meta || (meta = readJSON(metaFile(), {})));
  const queue = [];
  let job = null; // { platform, name, done, total }
  const changed = () => { try { opts.onChange && opts.onChange(); } catch (e) { /* nada */ } };
  const errors = new Map(); // consola → por qué falló la última preparación

  // Juegos por consola (sin repetir id). Se guarda unos segundos: el móvil pregunta a menudo mientras prepara.
  let counted = null;
  function counts() {
    if (counted && Date.now() - counted.at < 15000) return counted;
    const src = opts.source(), ids = new Map();
    for (const g of src.games) if (g && g.id && g.platform) (ids.get(g.platform) || ids.set(g.platform, new Set()).get(g.platform)).add(String(g.id));
    counted = { at: Date.now(), platforms: src.platforms, count: new Map([...ids].map(([k, v]) => [k, v.size])) };
    return counted;
  }

  function list() {
    const m = getMeta(), { platforms, count } = counts();
    return platforms.filter((p) => count.get(p.id)).map((p) => {
      const b = m[p.id] && fs.existsSync(file(p.id, '.pack')) ? m[p.id] : null;
      return { id: p.id, name: p.name || p.id, count: count.get(p.id), estimate: count.get(p.id) * EST_PER_GAME,
        built: b ? { rev: b.rev, at: b.at, count: b.count, size: b.size.json + b.size.pack + b.size.huellas, files: b.size } : null,
        queued: queue.includes(p.id) || !!(job && job.platform === p.id), error: errors.get(p.id) || '' };
    });
  }
  // 3.4.4: avance = porcentaje y tiempo de todas las consolas pedidas, no solo de la que está en marcha.
  let tiempo = null, hechos = 0;
  function avance() {
    if (!job || !tiempo) return '';
    const { count } = counts(), n = hechos + job.done;
    return tiempo.texto(n, n + job.total - job.done + queue.reduce((a, id) => a + (count.get(id) || 0), 0));
  }
  const status = () => ({ job: job ? { ...job } : null, queued: [...queue], avance: avance() });

  function prepare(ids) {
    // Solo consolas que existen en el archivo (y nombres sin rutas raras)
    const known = new Set(counts().platforms.map((p) => String(p.id)));
    for (const id of (ids || []).map(String)) {
      if (!/^[\w.-]+$/.test(id) || id.startsWith('.') || !known.has(id)) continue;
      if (!queue.includes(id) && !(job && job.platform === id)) { errors.delete(id); queue.push(id); }
    }
    if (!job) run();
    changed();
    return status();
  }
  async function run() {
    tiempo = creaTiempo(); hechos = 0;
    while (queue.length) {
      const id = queue.shift();
      try { await build(id); } catch (e) { errors.set(id, e.message || 'error'); log('Copia del móvil:', id, e.message); }
      if (job && job.platform === id) { hechos += job.total; job = null; }
    }
    job = null; changed();
  }

  // Lee el .pack anterior para reutilizar sus imágenes: clave de origen → Buffer.
  function oldImages(id) {
    const out = new Map();
    try {
      const j = JSON.parse(zlib.gunzipSync(fs.readFileSync(file(id, '.json.gz'))).toString('utf8'));
      const pack = fs.readFileSync(file(id, '.pack'));
      for (const g of j.games || []) for (const a of [g.c, ...(g.a || [])]) if (a && a[3]) out.set(a[3], pack.subarray(a[1], a[1] + a[2]));
    } catch (e) { /* no había copia */ }
    return out;
  }

  async function build(id) {
    const t0 = Date.now();
    const src = opts.source();
    const plat = src.platforms.find((p) => p.id === id) || { id, name: id };
    const seen = new Set(), games = [];
    for (const g of src.games) if (g && g.id && g.platform === id && !seen.has(g.id)) { seen.add(g.id); games.push(g); }
    job = { platform: id, name: plat.name || id, done: 0, total: games.length }; changed();
    const old = oldImages(id);
    const parts = [], recs = new Array(games.length);
    let off = 0, fetched = 0, reused = 0, lastPing = 0;
    const put = (key, buf, type) => { const e = [type, off, buf.length, key]; parts.push(buf); off += buf.length; return e; };
    // Una imagen: del .pack anterior, del disco o de internet; reducida a JPEG pequeño.
    // Huellas que ya hay (de serie y de tus carpetas) para saber qué portadas no tienen
    const ids = new Set(games.map((g) => String(g.id)));
    const pre = await opts.huellas(ids);
    const hasHuella = new Set(pre.keys.map((k) => k.split('|')[0]));
    const extra = []; // [clave, { h, ar }]
    async function img(g, s, url, w, q, cover) {
      if (!s && !url) return null;
      // Con el ancho (si cambia el tamaño, se rehace) y, si está en tu disco, su tamaño y fecha (si cambias la imagen, también).
      let stamp = '';
      if (s && !/^[a-z]+:/i.test(s)) { try { const st = fs.statSync(path.isAbsolute(s) ? s : path.join(g.__dir || '', s)); stamp = st.size + ':' + Math.round(st.mtimeMs); } catch (e) { /* no está */ } }
      const key = w + '|' + (s || '') + '|' + (url || '') + '|' + stamp;
      if (old.has(key) && !(cover && opts.describe && !hasHuella.has(g.id))) { reused++; return { key, buf: old.get(key) }; }
      try {
        const raw = await opts.image(g.__dir, s, url);
        if (!raw) return null;
        // Portada sin huella (ni de serie ni de tus carpetas): se calcula aquí, para que el móvil también la reconozca.
        if (cover && opts.describe && !hasHuella.has(g.id)) { const d = opts.describe(raw); if (d) extra.push([String(g.id) + '|', d]); }
        const j = old.get(key) || opts.resize(raw, w, q);
        if (j) { fetched++; return { key, buf: j }; }
      } catch (e) { /* imagen rota */ }
      return null;
    }
    const pickArt = (g) => {
      const all = [...(g.art || []), ...(g.versions || []).flatMap((v) => v.art || [])].filter((a) => a && (a.src || a.url));
      const out = [];
      for (const t of ['box_back', 'screenshot', 'title_screen']) {
        const c = all.filter((a) => a.type === t);
        // primero lo que ya está en tu disco
        const local = c.find((a) => a.src && !/^[a-z]+:/i.test(a.src) && fs.existsSync(path.isAbsolute(a.src) ? a.src : path.join(g.__dir || '', a.src)));
        const a = local || c.find((x) => x.url && /^https:/i.test(x.url));
        if (a) out.push({ type: t, src: local ? a.src : a.src || '', url: a.url || '' });
      }
      if (!out.some((a) => a.type === 'screenshot' || a.type === 'title_screen')) {
        const s = (g.screenshots || []).find((x) => typeof x === 'string' && !/^[a-z]+:/i.test(x) && fs.existsSync(path.isAbsolute(x) ? x : path.join(g.__dir || '', x)));
        if (s) out.push({ type: 'screenshot', src: s, url: '' });
      }
      return out;
    };
    let next = 0;
    async function worker() {
      while (next < games.length) {
        const i = next++, g = games[i];
        const cov = await img(g, g.cover, g.coverUrl, COVER_W, COVER_Q, true);
        const art = [];
        for (const a of pickArt(g)) { const r = await img(g, a.src, a.url, ART_W, ART_Q); if (r) art.push({ type: a.type, ...r }); }
        recs[i] = { g, cov, art };
        job.done++;
        if (Date.now() - lastPing > 700) { lastPing = Date.now(); changed(); }
      }
    }
    await Promise.all(Array.from({ length: PARALLEL }, worker));
    // Datos de cada juego (claves cortas: el móvil los lee todos de golpe).
    const out = [];
    for (const { g, cov, art } of recs) {
      const r = { id: String(g.id), t: g.title || '' };
      if (g.year) r.y = g.year;
      for (const [k, f] of [['dev', 'developer'], ['pub', 'publisher'], ['gen', 'genre'], ['pl', 'players'], ['reg', 'region'], ['fr', 'franchise']]) if (g[f]) r[k] = String(g[f]);
      if (g.description) r.d = String(g.description).slice(0, 2000);
      const sg = sagaKeyOf(g.title); if (sg.length >= 3) r.sg = sg;
      const vs = (g.versions || []).filter((v) => v && (v.name || v.region)).map((v) => [v.id || '', v.name || '', v.region || '']);
      if (vs.length) r.v = vs.slice(0, 30);
      const cr = [];
      for (const c of g.credits || []) { const n = src.entities.get(c.entity) || c.name; if (n && cr.length < 40) cr.push([c.role || '', n]); }
      if (cr.length) r.cr = cr;
      for (const st of g.soundtracks || []) for (const n of st.composers || []) if (n && !cr.some((x) => x[1] === n)) cr.push(['composer', n]);
      if (cr.length && !r.cr) r.cr = cr;
      if (cov) r.c = put(cov.key, cov.buf, 'box_front');
      if (art.length) r.a = art.map((a) => put(a.key, a.buf, a.type));
      out.push(r);
    }
    out.sort((a, b) => a.t.localeCompare(b.t, 'es', { sensitivity: 'base' }));
    // Huellas de sus carátulas (las mismas que usa el escáner en el PC).
    const hu = pre;
    for (const [k, d] of extra) { hu.keys.push(k); hu.ar.push(+d.ar.toFixed(4)); }
    if (extra.length) hu.body = Buffer.concat([hu.body, ...extra.map(([, d]) => Buffer.from(d.h.buffer, d.h.byteOffset, d.h.length))]);
    const head = Buffer.from(JSON.stringify({ v: 1, platform: id, count: hu.keys.length, keys: hu.keys, ar: hu.ar }));
    const n = Buffer.alloc(4); n.writeUInt32LE(head.length);
    const huellas = zlib.gzipSync(Buffer.concat([Buffer.from('RELH1\n'), n, head, hu.body]), { level: 9 });
    const pack = Buffer.concat(parts);
    // La revisión cambia con cualquier dato, imagen o huella (así el móvil sabe que hay algo nuevo)
    const rev = crypto.createHash('sha1').update(JSON.stringify(out)).update(pack).update(huellas).digest('hex').slice(0, 12);
    const json = zlib.gzipSync(Buffer.from(JSON.stringify({ v: 1, rev, at: Date.now(), platform: { id, name: plat.name || id, maker: plat.maker || '', year: plat.year || '' }, games: out })), { level: 9 });
    fs.mkdirSync(dir(), { recursive: true });
    const write = (ext, b) => { const f = file(id, ext); fs.writeFileSync(f + '.tmp', b); fs.renameSync(f + '.tmp', f); };
    write('.pack', pack); write('.huellas', huellas); write('.json.gz', json);
    const m = getMeta();
    m[id] = { rev, at: Date.now(), count: out.length, size: { json: json.length, pack: pack.length, huellas: huellas.length } };
    fs.writeFileSync(metaFile(), JSON.stringify(m, null, 1));
    log(`Copia del móvil: ${plat.name || id}, ${out.length} juegos, ${(pack.length / 1048576).toFixed(1)} MB de arte (${fetched} nuevas, ${reused} de antes), ${hu.keys.length} huellas, en ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }

  // Ruta de un archivo ya preparado (para servirlo al móvil), o '' si no existe.
  function filePath(id, ext) {
    if (!/^[\w.-]+$/.test(id) || !['.json.gz', '.pack', '.huellas'].includes(ext)) return '';
    const f = file(id, ext);
    return fs.existsSync(f) ? f : '';
  }

  return { list, status, prepare, filePath, build };
}

module.exports = { createCopia, sagaKeyOf };
