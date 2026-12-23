// relicario 2.27.0 — sobres y álbum en el móvil. Parte del PC (proceso principal).
//
// La colección vive en la ventana (renderer/ext/sobres.js), así que las peticiones del móvil (escaner.js, /movil/…) se le
// preguntan a ella por IPC («movil-pide» → «movil-responde»):
//   sincronizar  el móvil manda los sobres que ha abierto; la ventana los suma y devuelve cómo está todo ahora
//   carta        la imagen de una carta, reducida para el móvil (la hace renderer/ext/movil.js)
//   retos        los retos de los próximos 365 días (3.1.0, renderer/ext/quiz.js y higherlower.js)
//   fichas       todos los juegos (título, consola, año) y la carátula de los del diario (3.3.0, renderer/ext/diary.js)
//   musica       tus canciones con su juego (3.2.0, renderer/ext/musica.js; lo demás, en musica-movil.js)
// Cada carta tiene un id fijo (de su clave) y una revisión (del tamaño de su archivo: la fecha cambia al copiarlo a
// otro PC): el móvil solo se baja lo que no tiene o ha cambiado. Al móvil no se le mandan rutas del disco.
'use strict';
const fs = require('fs');
const crypto = require('crypto');
const sha = (t) => crypto.createHash('sha1').update(String(t)).digest('hex');

function createMovil({ enviar, ocupado = () => false, log = () => {} }) {
  const esperas = new Map(); let seq = 0;
  let cartas = new Map(); // id → { url, r, vid }
  let musica = null; // 3.2.0: musica-movil.js, para saber qué canción es la de cada corazón
  function pide(que, datos, ms) {
    return new Promise((ok, mal) => {
      const id = ++seq;
      const t = setTimeout(() => { esperas.delete(id); mal(new Error('relicario tarda en contestar: prueba otra vez')); }, ms);
      esperas.set(id, { ok, mal, t });
      if (!enviar({ id, que, datos })) { clearTimeout(t); esperas.delete(id); mal(new Error('relicario se está cerrando')); }
    });
  }
  function responde(id, r) {
    const e = esperas.get(id); if (!e) return;
    esperas.delete(id); clearTimeout(e.t);
    if (r && r.error) e.mal(new Error(r.error)); else e.ok(r);
  }
  async function rev(url) {
    if (!url) return '';
    if (/^boxshelf:\/\/local\//.test(url)) {
      try { const st = await fs.promises.stat(decodeURIComponent(new URL(url).pathname.slice(1))); return 't' + st.size.toString(36); } catch (e) { return ''; }
    }
    return sha(url).slice(0, 12);
  }
  async function sincronizar(hechos) {
    if (ocupado()) throw new Error('relicario está restaurando una copia de seguridad');
    const r = await pide('sincronizar', musica ? musica.conArchivo(hechos) : hechos, 60000);
    const nuevas = new Map(), album = r.estado.album;
    for (let i = 0; i < album.length; i += 40) {
      await Promise.all(album.slice(i, i + 40).map(async (c) => {
        c.id = sha(c.k).slice(0, 16); c.rev = await rev(c.url);
        if (c.rev) nuevas.set(c.id, { url: c.url, r: c.r, vid: c.vid });
        delete c.url; delete c.vid;
      }));
    }
    cartas = nuevas;
    if (hechos.length) log(`Móvil: ${r.hechos.length} de ${hechos.length} cosas del móvil sumadas`);
    return r;
  }
  async function carta(id) {
    if (!cartas.size) await sincronizar([]); // relicario se ha reiniciado a mitad de la bajada
    const c = cartas.get(id); if (!c) return null;
    const buf = await pide('carta', c, 30000).catch((e) => { log('Móvil: carta sin preparar:', e.message); return null; });
    return buf && buf.byteLength ? Buffer.from(buf) : null;
  }
  // 3.1.0: los retos de un año, para jugarlos en el móvil sin el PC (los sube nube.js). Cada carátula lleva un id que es
  // igual en todos tus PCs; las direcciones se quedan aquí, en caratulas: id → { url, ancho }.
  async function retos() {
    if (ocupado()) return null;
    const r = await pide('retos', null, 180000); if (!r) return null;
    const caratulas = new Map(), pon = (o, clave, ancho) => { o.i = sha(clave).slice(0, 16); caratulas.set(o.i, { url: o.url, ancho }); delete o.url; };
    for (const q of r.dias) pon(q, 'q|' + q.p + '|' + q.k, 560);
    for (const h of r.hl) { pon(h, 'h|' + h.id, 380); }
    return { datos: r, caratulas };
  }
  const caratula = async (c) => { const b = await pide('carta', c, 30000).catch(() => null); return b && b.byteLength ? Buffer.from(b) : null; };
  const fichas = () => (ocupado() ? Promise.resolve(null) : pide('fichas', null, 60000));
  // null: ese juego no tiene carátula. Si solo ha fallado (sin red, muy lento), da error y se intenta otra vez.
  const portada = async (id) => { const b = await pide('portada', id, 30000); return b && b.byteLength ? Buffer.from(b) : null; };
  return { fichas, portada, responde, sincronizar, carta, retos, caratula, pide, rev, conMusica: (m) => { musica = m; } };
}
module.exports = { createMovil };
