// relicario — escáner de carátulas con el móvil (1.1), parte del PC (proceso principal).
//
// El móvil (app «relicario escáner», carpeta android/) se empareja una vez con un QR o un código de 4 cifras y luego
// manda fotos de cajas. Aquí se reconocen comparando su «huella» (huella.js) con las de todas las carátulas del archivo:
//   - las de serie: defaults/huellas/<consola>.huellas (tools/huellas/generar.js, de las portadas de los catálogos);
//   - las de tus carpetas (Skraper, bibliotecas en .zip…): se calculan aquí en segundo plano y se guardan en
//     Relicario-datos/cache/huellas-locales.json.
// Todo va por la red de casa (HTTP en el puerto 47123 o siguientes); no sale nada a internet.
//
// Formato de un .huellas (gzip): "RELH1\n" + uint32 (largo de la cabecera) + cabecera JSON {v, platform, count, keys, ar}
// + count × 384 bytes. Cada clave es «idJuego|idVersión» (idVersión vacío = portada general del juego).
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const zlib = require('zlib');
const { creaTiempo } = require('./renderer/tiempo'); // 3.4.4
const crypto = require('crypto');
const H = require('./huella');

const PORT = 47123;
const MAX_PHOTO = 8 * 1024 * 1024;

function readPack(buf) {
  const b = zlib.gunzipSync(buf);
  if (b.slice(0, 6).toString() !== 'RELH1\n') throw new Error('no es un archivo de huellas');
  const n = b.readUInt32LE(6), head = JSON.parse(b.slice(10, 10 + n).toString('utf8'));
  const body = b.slice(10 + n);
  if (body.length < head.count * H.D) throw new Error('archivo de huellas incompleto');
  return { head, body: new Int8Array(body.buffer, body.byteOffset, head.count * H.D) };
}

// Direcciones de este PC en la red de casa (primero las 192.168.x.x, que son las típicas del router).
function lanAddresses() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    if (/vmware|virtualbox|vbox|hyper-v|vethernet|wsl|docker|loopback|tailscale|zerotier/i.test(name)) continue;
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal && !/^169\.254\./.test(a.address)) out.push(a.address);
  }
  const rank = (ip) => (/^192\.168\./.test(ip) ? 0 : /^10\./.test(ip) ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 2 : 3);
  return [...new Set(out)].sort((a, b) => rank(a) - rank(b));
}

/**
 * opts:
 *   dataDir()            carpeta Relicario-datos
 *   packDirs()           carpetas con .huellas de serie
 *   games()              [{ id, title, platform, platformName, year, versions: [{ id, name, region }], covers: [{ key, file }] }]
 *                        (covers: portadas que están en disco, para calcular sus huellas aquí)
 *   decode(buf|file)     → { width, height, data, bgra } o null
 *   thumb(gameId, verId) → Promise<Buffer jpeg | null>  (miniatura de su portada)
 *   onOpen({ id, version, title })   el móvil pide abrir una ficha
 *   onChange(status)     algo cambió (móvil conectado, índice listo…)
 *   movil                { sincronizar(hechos), carta(id) }: sobres y álbum en el móvil (movil.js)
 *   musica               { prepara(), archivo(id), portada(n) }: tu música en el móvil (musica-movil.js)
 *   signature()          texto que cambia cuando cambia la biblioteca (para rehacer el índice)
 *   log(...)
 */
function createEscaner(opts) {
  const { dataDir, log = () => {} } = opts;
  const userFile = () => path.join(dataDir(), 'usuario', 'moviles.json');
  const localCacheFile = () => path.join(dataDir(), 'cache', 'huellas-locales.json');
  const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
  const writeJSON = (f, v) => { try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v, null, 1)); } catch (e) { log('Escáner:', e.message); } };

  let server = null, port = 0, code = '', wrongTries = 0;
  const saved = readJSON(userFile(), { phones: [] });
  let phones = saved.phones || [], enabled = !!saved.enabled;
  let index = null, gameById = new Map(), indexing = null, localProgress = { done: 0, total: 0 }, tiempo = creaTiempo();
  let lastScan = null;
  const status = () => ({
    running: !!server, enabled, port, addresses: lanAddresses(), code, pc: os.hostname(),
    qr: server ? `relicario://emparejar?h=${lanAddresses().map((a) => a + ':' + port).join(',')}&c=${code}&n=${encodeURIComponent(os.hostname())}` : '',
    phones: phones.map((p) => ({ id: p.id, name: p.name, paired: p.paired, last: p.last || 0 })),
    index: { ready: !!index && !indexing, count: index ? index.size : 0, local: { ...localProgress, avance: indexing && localProgress.total ? tiempo.texto(localProgress.done, localProgress.total) : '' } },
    lastScan,
    copia: opts.copia ? opts.copia.status() : null,
  });
  const changed = () => { try { opts.onChange && opts.onChange(status()); } catch (e) { /* nada */ } };
  const newCode = () => { code = String(crypto.randomInt(0, 10000)).padStart(4, '0'); wrongTries = 0; changed(); return code; };

  // ---------- Índice de huellas ----------
  function buildIndex() {
    if (indexing) return indexing;
    indexing = (async () => {
      const t0 = Date.now();
      builtSig = sigNow();
      const games = opts.games() || [];
      gameById = new Map(games.map((g) => [g.id, g]));
      const idx = H.createIndex(), have = new Set(), packGames = new Set();
      // 1) las de serie (solo de juegos que están en tu archivo)
      // 2.19.8: el índice se hace a trocitos de ~10 ms, soltando el proceso principal entre medias. Antes, con las
      // huellas ya en caché, recorría las ~28.000 portadas de golpe y relicario no respondía durante 20-30 s.
      let slice = Date.now();
      const breathe = async () => { if (Date.now() - slice > 10) { await new Promise((r) => setTimeout(r, 4)); slice = Date.now(); } };
      for (const dir of opts.packDirs()) {
        let files = []; try { files = fs.readdirSync(dir).filter((f) => f.endsWith('.huellas')); } catch (e) { continue; }
        for (const f of files) {
          await breathe();
          try {
            const { head, body } = readPack(fs.readFileSync(path.join(dir, f)));
            for (let i = 0; i < head.count; i++) {
              if ((i & 1023) === 0) await breathe();
              const k = head.keys[i]; if (have.has(k) || !gameById.has(k.split('|')[0])) continue;
              have.add(k); packGames.add(k.split('|')[0]); idx.add(k, body.subarray(i * H.D, (i + 1) * H.D), head.ar[i]);
            }
          } catch (e) { log('Escáner: no se pudo leer', f, e.message); }
        }
      }
      index = idx; changed();
      log(`Escáner: ${idx.size} huellas de serie en ${Date.now() - t0} ms`);
      // 2) las portadas de tus carpetas que no tienen huella de serie (poco a poco, sin frenar la app)
      const cache = readJSON(localCacheFile(), {}), seen = {};
      const todo = [];
      for (const g of games) for (const c of g.covers || []) if (!have.has(c.key) && !(c.remote && packGames.has(g.id))) todo.push(c);
      localProgress = { done: 0, total: todo.length }; tiempo = creaTiempo(); changed();
      let dirty = 0, lastSave = Date.now();
      for (const c of todo) {
        await breathe();
        let st; try { st = fs.statSync(c.file); } catch (e) { localProgress.done++; continue; }
        const ck = c.file + '|' + st.size + '|' + Math.round(st.mtimeMs);
        let e = cache[ck];
        if (!e) {
          try {
            const img = opts.decode(c.file);
            if (img && img.width > 16 && img.height > 16) { const d = H.describe(img); e = [Buffer.from(d.h.buffer, d.h.byteOffset, d.h.length).toString('base64'), +d.ar.toFixed(4)]; dirty++; }
          } catch (err) { /* imagen rota */ }
          await new Promise((r) => setImmediate(r));
        }
        if (e) { seen[ck] = e; if (!have.has(c.key)) { have.add(c.key); idx.add(c.key, new Int8Array(Buffer.from(e[0], 'base64')), e[1]); } }
        localProgress.done++;
        if (dirty && Date.now() - lastSave > 15000) { writeJSON(localCacheFile(), { ...cache, ...seen }); lastSave = Date.now(); dirty = 0; changed(); }
      }
      writeJSON(localCacheFile(), seen); // solo lo que sigue existiendo
      log(`Escáner: índice listo, ${idx.size} huellas (${todo.length} de tus carpetas) en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    })().catch((e) => log('Escáner (índice):', e.message)).finally(() => { indexing = null; changed(); });
    return indexing;
  }
  // Si cambia la biblioteca (catálogo nuevo, Skraper…), se rehace al siguiente escaneo.
  function invalidate() { if (!indexing) index = null; }

  // Si la biblioteca cambió (catálogo nuevo, Skraper…), el índice se rehace antes de buscar.
  let builtSig = '';
  const sigNow = () => { try { return opts.signature ? String(opts.signature()) : ''; } catch (e) { return ''; } };
  async function recognize(buf) {
    if (index && !indexing && builtSig !== sigNow()) index = null;
    if (!index) { buildIndex(); while (!index) await new Promise((r) => setTimeout(r, 100)); }
    const img = opts.decode(buf);
    if (!img) throw new Error('No se pudo leer la foto');
    const t0 = Date.now();
    const found = index.search(img, { top: 3, keyOf: (k) => k.split('|')[0] });
    const results = [];
    for (const r of found) {
      const [id, vid] = r.key.split('|'), g = gameById.get(id); if (!g) continue;
      const v = (g.versions || []).find((x) => x.id === vid) || null;
      let thumb = '';
      try { const t = await opts.thumb(id, vid); if (t) thumb = 'data:image/jpeg;base64,' + t.toString('base64'); } catch (e) { /* sin miniatura */ }
      results.push({ id, version: vid || '', title: g.title, platform: g.platformName || g.platform, year: g.year || '',
        region: (v && v.region) || g.region || '', score: r.score, thumb });
    }
    lastScan = { at: Date.now(), ms: Date.now() - t0, best: results[0] ? results[0].title : '' };
    log(`Escáner: foto ${img.width}×${img.height} → ${results.map((x) => `${x.title} (${x.score} %)`).join(', ')} en ${Date.now() - t0} ms`);
    return results;
  }

  // Huellas de unos juegos (para la copia del móvil, copia.js): espera a que el índice esté completo.
  async function huellasDe(ids) {
    if (index && !indexing && builtSig !== sigNow()) index = null;
    if (!index || indexing) { buildIndex(); await indexing; }
    const keys = [], ar = [], parts = [];
    for (let i = 0; i < index.size; i++) {
      const k = index.keys[i]; if (!ids.has(k.split('|')[0])) continue;
      keys.push(k); ar.push(+index.arOf(i).toFixed(4)); parts.push(Buffer.from(index.vec(i)));
    }
    return { keys, ar, body: Buffer.concat(parts) };
  }

  // ---------- Servidor en la red de casa ----------
  const send = (res, st, obj) => {
    const b = Buffer.from(JSON.stringify(obj));
    res.writeHead(st, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': b.length, 'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, X-Relicario-Token', 'Access-Control-Allow-Private-Network': 'true' });
    res.end(b);
  };
  const body = (req, max) => new Promise((resolve, reject) => {
    const parts = []; let n = 0;
    req.on('data', (c) => { n += c.length; if (n > max) { reject(new Error('demasiado grande')); req.destroy(); } else parts.push(c); });
    req.on('end', () => resolve(Buffer.concat(parts)));
    req.on('error', reject);
  });
  const phoneOf = (req) => {
    const t = String(req.headers['x-relicario-token'] || '');
    return t && phones.find((p) => p.token && crypto.timingSafeEqual(Buffer.from(p.tokenHash, 'hex'), crypto.createHash('sha256').update(t).digest()));
  };
  const savePhones = () => writeJSON(userFile(), { enabled, phones });

  async function handle(req, res) {
    const url = new URL(req.url, 'http://x');
    if (req.method === 'OPTIONS') return send(res, 204, {});
    if (req.method === 'GET' && url.pathname === '/relicario') return send(res, 200, { app: 'relicario', v: 1, pc: os.hostname() });
    if (req.method === 'POST' && url.pathname === '/emparejar') {
      const j = JSON.parse((await body(req, 4096)).toString('utf8') || '{}');
      if (!code || String(j.codigo || '') !== code) {
        if (++wrongTries >= 5) newCode(); // demasiados intentos: código nuevo
        return send(res, 403, { ok: false, error: 'El código no es correcto. Míralo en el PC: Ajustes › Móvil.' });
      }
      const token = crypto.randomBytes(24).toString('hex');
      const p = { id: crypto.randomBytes(6).toString('hex'), name: String(j.nombre || 'Móvil').slice(0, 40), paired: Date.now(), last: Date.now(),
        token: true, tokenHash: crypto.createHash('sha256').update(token).digest('hex') };
      phones = [...phones.filter((x) => x.name !== p.name), p].slice(-6); savePhones();
      newCode(); // el código sirve una vez
      log('Escáner: móvil emparejado:', p.name);
      changed();
      if (!index) buildIndex();
      return send(res, 200, { ok: true, token, pc: os.hostname() });
    }
    const phone = phoneOf(req);
    if (!phone) return send(res, 401, { ok: false, error: 'Este móvil no está emparejado con el PC.' });
    phone.last = Date.now();
    if (req.method === 'GET' && url.pathname === '/hola') { changed(); return send(res, 200, { ok: true, pc: os.hostname(), index: status().index }); }
    if (req.method === 'POST' && url.pathname === '/escanear') {
      const buf = await body(req, MAX_PHOTO);
      const results = await recognize(buf);
      changed();
      return send(res, 200, { ok: true, results });
    }
    if (req.method === 'POST' && url.pathname === '/abrir') {
      const j = JSON.parse((await body(req, 4096)).toString('utf8') || '{}');
      const g = gameById.get(String(j.id || ''));
      if (!g) return send(res, 404, { ok: false, error: 'Ese juego no está en el archivo del PC.' });
      opts.onOpen({ id: g.id, version: String(j.version || ''), title: g.title, phone: phone.name });
      savePhones();
      return send(res, 200, { ok: true });
    }
    // 2.27.0: sobres y álbum en el móvil (movil.js)
    if (opts.movil && url.pathname === '/movil/sincronizar' && req.method === 'POST') {
      const j = JSON.parse((await body(req, 4 * 1024 * 1024)).toString('utf8') || '{}');
      savePhones();
      return send(res, 200, { ok: true, ...(await opts.movil.sincronizar(Array.isArray(j.hechos) ? j.hechos : [])) });
    }
    const mc = /^\/movil\/carta\/([0-9a-f]{16})$/.exec(url.pathname);
    if (opts.movil && mc && req.method === 'GET') {
      const img = await opts.movil.carta(mc[1]);
      if (!img) return send(res, 404, { ok: false, error: 'No se pudo preparar esa carta.' });
      res.writeHead(200, { 'Content-Type': 'image/webp', 'Content-Length': img.length, 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
      return res.end(img);
    }
    // 3.2.0: tu música en el móvil (musica-movil.js): el índice, las carátulas y cada canción
    if (opts.musica && url.pathname === '/movil/musica' && req.method === 'GET') {
      const m = await opts.musica.prepara();
      return send(res, 200, { ok: true, indice: m ? m.indice : null });
    }
    const mm = /^\/movil\/musica\/(?:([0-9a-f]{40})|(mp-[0-9a-f]{12}))$/.exec(url.pathname);
    if (opts.musica && mm && req.method === 'GET') {
      const a = mm[1] ? await opts.musica.archivo(mm[1]) : null, f = a ? a.file : mm[2] ? opts.musica.portada(mm[2]) : '';
      let st; try { st = fs.statSync(f); } catch (e) { return send(res, 404, { ok: false, error: 'Esa canción ya no está en el PC.' }); }
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
      const s = fs.createReadStream(f); s.on('error', () => res.destroy()); res.on('close', () => s.destroy()); s.pipe(res);
      return;
    }
    // Copia ligera para el móvil (1.5, copia.js)
    if (opts.copia && url.pathname === '/copia' && req.method === 'GET') return send(res, 200, { ok: true, platforms: opts.copia.list(), ...opts.copia.status() });
    if (opts.copia && url.pathname === '/copia/preparar' && req.method === 'POST') {
      const j = JSON.parse((await body(req, 65536)).toString('utf8') || '{}');
      return send(res, 200, { ok: true, ...opts.copia.prepare((j.platforms || []).map(String)) });
    }
    const m = /^\/copia\/([\w.-]+?)(\.json\.gz|\.pack|\.huellas)$/.exec(url.pathname);
    if (opts.copia && m && req.method === 'GET') {
      const f = opts.copia.filePath(m[1], m[2]);
      if (!f) return send(res, 404, { ok: false, error: 'Esa consola aún no está preparada.' });
      const st = fs.statSync(f);
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
      fs.createReadStream(f).pipe(res);
      return;
    }
    return send(res, 404, { ok: false, error: 'No existe' });
  }

  function start(remember) {
    if (remember && !enabled) { enabled = true; savePhones(); }
    if (server) return Promise.resolve(status());
    if (!code) newCode();
    return new Promise((resolve) => {
      const tryPort = (p) => {
        const s = http.createServer((req, res) => handle(req, res).catch((e) => { log('Escáner:', e.message); try { send(res, 500, { ok: false, error: e.message }); } catch (x) { /* nada */ } }));
        s.once('error', (e) => { if (e.code === 'EADDRINUSE' && p < PORT + 10) tryPort(p + 1); else { log('Escáner: no se pudo abrir el puerto:', e.message); resolve(status()); } });
        s.listen(p, '0.0.0.0', () => { server = s; port = p; log('Escáner: escuchando en', lanAddresses().join(', '), 'puerto', p); changed(); resolve(status()); });
      };
      tryPort(PORT);
    });
  }
  function stop(remember) { if (remember && enabled) { enabled = false; savePhones(); } if (server) { server.close(); server = null; port = 0; changed(); } return status(); }
  function forget(id) { phones = phones.filter((p) => p.id !== id); savePhones(); changed(); return status(); }

  return { start, stop, status, newCode, forget, buildIndex, invalidate, recognize, huellasDe, changed };
}

// ¿Estaba encendido la última vez? (para encenderlo al abrir relicario)
function wasEnabled(dir) { try { return !!JSON.parse(fs.readFileSync(path.join(dir, 'usuario', 'moviles.json'), 'utf8')).enabled; } catch (e) { return false; } }

module.exports = { createEscaner, readPack, lanAddresses, wasEnabled };
