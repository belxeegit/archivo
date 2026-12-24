// relicario 3.2.0 — tu música en el móvil. Parte del PC (proceso principal).
//
// La pantalla Música (renderer/ext/musica.js) ya sabe de qué juego es cada canción, así que se le pregunta a ella y aquí se
// prepara para el móvil: un índice con canciones y juegos, un paquete con las carátulas (WebP, una detrás de otra) y qué
// archivo es cada canción. El móvil lo coge por el wifi de casa (escaner.js, /movil/musica…) o de la nube (nube.js, rama musica).
// Cada canción lleva de id el mismo sha que le da git a su contenido: vale en cualquier PC, aunque cambies el nombre del
// archivo, y es a la vez la dirección de su blob en la nube. Las rutas del disco no salen de aquí.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const sha = (t) => crypto.createHash('sha1').update(t).digest('hex');
const ANCHO = 560;

function createMusicaMovil({ dataDir, movil, log = () => {} }) {
  const cacheFile = () => path.join(dataDir(), 'cache', 'musica-movil.json');
  const packFile = (n) => path.join(dataDir(), 'cache', n + '.pack');
  let cache = null; // { ids: { archivo: [tamaño, fecha, id] }, portadas: { n, size, img: { juego: [desde, largo] } } }
  const lee = () => { if (!cache) { try { cache = JSON.parse(fs.readFileSync(cacheFile(), 'utf8')); } catch (e) { cache = {}; } cache.ids = cache.ids || {}; } return cache; };
  function guarda() { const f = cacheFile(); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.tmp', JSON.stringify(cache)); fs.renameSync(f + '.tmp', f); }

  const idDe = (file, size) => new Promise((ok, mal) => {
    const h = crypto.createHash('sha1').update(`blob ${size}\0`); let n = 0;
    fs.createReadStream(file, { highWaterMark: 1 << 20 }).on('data', (b) => { n += b.length; h.update(b); }).on('error', mal)
      .on('end', () => (n === size ? ok(h.digest('hex')) : mal(new Error('el archivo está cambiando'))));
  });
  // Las carátulas de los juegos en un solo paquete. Mientras no cambien, es siempre el mismo.
  async function portadas(juegos) {
    const con = [];
    for (const j of juegos) { const r = await movil.rev(j.url); if (r) con.push([j, r]); }
    const n = 'mp-' + sha(JSON.stringify(con.map(([j, r]) => [j.k, r]))).slice(0, 12), ya = lee().portadas;
    if (ya && ya.n === n && fs.existsSync(packFile(n))) return ya;
    const trozos = [], img = {}; let size = 0, mal = 0;
    for (const [j] of con) {
      const b = await movil.caratula({ url: j.url, ancho: ANCHO });
      if (!b) { mal++; continue; }
      img[j.k] = [size, b.length]; trozos.push(b); size += b.length;
    }
    if (!size) return null;
    const buf = Buffer.concat(trozos);
    // Con alguna sin preparar (sin internet, p. ej.) el nombre es otro, para volver a probar la próxima vez.
    const p = { n: mal ? 'mp-' + sha(buf).slice(0, 12) : n, size, img };
    fs.mkdirSync(path.dirname(packFile(p.n)), { recursive: true });
    fs.writeFileSync(packFile(p.n), buf);
    if (ya && ya.n !== p.n) fs.rmSync(packFile(ya.n), { force: true });
    cache.portadas = p; return p;
  }

  let haciendo = null, ultimo = null;
  // { indice, archivos: Map id → { file, size } }, o null si no hay canciones.
  // 3.4.4: avisa(bytes leídos, bytes por leer); solo cuentan las canciones que hay que leer enteras.
  let avisa = null;
  function prepara(alAvanzar) {
    if (alAvanzar) avisa = alAvanzar;
    haciendo = haciendo || (async () => {
      const m = await movil.pide('musica', null, 5 * 60e3);
      if (!m || !m.canciones.length) return (ultimo = null);
      const ids = {}, archivos = new Map(), porRuta = new Map(), canciones = [];
      let va = 0, peso = 0;
      for (const s of m.canciones) { try { const st = await fs.promises.stat(s.file), c = lee().ids[s.file]; if (!c || c[0] !== st.size || c[1] !== Math.round(st.mtimeMs)) peso += st.size; } catch (e) { /* no está */ } }
      for (const s of m.canciones) {
        let st; try { st = await fs.promises.stat(s.file); } catch (e) { continue; }
        if (!st.size) continue;
        const f = Math.round(st.mtimeMs), c = lee().ids[s.file];
        let id = c && c[0] === st.size && c[1] === f ? c[2] : '';
        if (!id) { try { id = await idDe(s.file, st.size); } catch (e) { log('Música del móvil:', e.message); continue; } finally { va += st.size; if (avisa) avisa(va, peso); } }
        ids[s.file] = [st.size, f, id]; porRuta.set(s.file, id);
        if (archivos.has(id)) continue; // la misma canción dos veces
        archivos.set(id, { file: s.file, size: st.size });
        canciones.push({ i: id, t: s.title, j: s.k, c: s.composers, e: path.extname(s.file).slice(1).toLowerCase(), s: st.size });
      }
      cache.ids = ids;
      const usados = new Set(canciones.map((c) => c.j)), juegos = m.juegos.filter((j) => usados.has(j.k)), p = await portadas(juegos);
      guarda();
      const indice = { v: 1, at: Date.now(), entero: true, canciones, juegos: juegos.map(({ url, ...j }) => j), portadas: p, fav: m.fav.map((f) => porRuta.get(f)).filter(Boolean), nombre: m.nombre || '' };
      return (ultimo = { indice, archivos });
    })().finally(() => { haciendo = null; avisa = null; });
    return haciendo;
  }
  const archivo = async (id) => { const u = ultimo || (await prepara()); return (u && u.archivos.get(id)) || null; };
  const portada = (n) => { const p = lee().portadas; return p && p.n === n && fs.existsSync(packFile(n)) ? packFile(n) : ''; };
  // El corazón que pulsas en el móvil viene con el id de la canción; la ventana la conoce por su archivo.
  function conArchivo(hechos) {
    if (!hechos.some((h) => h && h.tipo === 'fav')) return hechos;
    const m = new Map(Object.entries(lee().ids).map(([f, x]) => [x[2], f]));
    return hechos.map((h) => (h && h.tipo === 'fav' ? { ...h, file: m.get(h.c) || '' } : h));
  }
  return { prepara, archivo, portada, conArchivo };
}
module.exports = { createMusicaMovil };
