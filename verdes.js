// relicario — «Borrar imágenes verdes» en segundo plano. Busca las plantillas verdes de ScreenScraper (skraper.js, findGreen)
// y manda cada una a la papelera según la encuentra, sin esperar a leerlas todas (Juanjo). La ventana no espera a nada:
// pide un trabajo, puede irse a otra pantalla y recibe «green-status» (cómo va) y «green-gone» (lo ya borrado).
// Trabajo: { platform } (una consola, o '*' todas) o { folder } (una carpeta de Skraper). Van de uno en uno, en cola.
//
// Quitar lo borrado de games.json es lento, así que se hace al acabar cada trabajo. Mientras, cada imagen se apunta en
// Relicario-datos/verdes-pendientes.txt ANTES de borrarla: si relicario se cierra a medias, se quita al volver a abrir.
//
// Con decenas de miles de imágenes tarda mucho, así que lo ya mirado se apunta en verdes-revisadas.txt: si se para, la
// siguiente vez sigue desde ahí.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { creaTiempo, junta } = require('./renderer/tiempo');
const { findGreen, imagesIn, withLimit, LATE } = require('./skraper');

const SEEN_VERSION = 'v1'; // súbela si cambia qué cuenta como verde: se vuelve a mirar todo

function createVerdes({ dataDir, log, roots, trash, forget, fileUrl, libraryDirs, busy, notify, readLimit = 20e3, trashLimit = 60e3 }) {
  const pendingFile = () => path.join(dataDir(), 'verdes-pendientes.txt');
  const idOf = (job) => (job.folder ? 'dir:' + job.folder : String(job.platform || '*'));
  const seenFile = () => path.join(dataDir(), 'verdes-revisadas.txt');
  // Las ya miradas, por una huella corta de ruta, tamaño y fecha. save() las guarda cada poco, no de una en una.
  function openSeen() {
    let lines = []; try { lines = fs.readFileSync(seenFile(), 'utf8').split('\n'); } catch (e) { /* la primera vez */ }
    const fresh = lines[0] !== SEEN_VERSION, set = new Set(fresh ? [] : lines);
    if (fresh) fs.writeFileSync(seenFile(), SEEN_VERSION + '\n');
    const hash = (key) => crypto.createHash('md5').update(key).digest('base64').slice(0, 14);
    let news = [];
    return {
      has: (key) => set.has(hash(key)),
      add: (key) => { const h = hash(key); if (!set.has(h)) { set.add(h); news.push(h); } },
      save: () => { if (!news.length) return; try { fs.appendFileSync(seenFile(), news.join('\n') + '\n'); news = []; } catch (e) { /* a la próxima */ } },
    };
  }
  const n = (x) => x.toLocaleString('es');
  let queue = [], current = null, running = null, done = {};

  const status = () => ({ running: !!current, current: current && { id: current.id, trashed: current.trashed, text: current.text },
    queue: queue.map((j) => j.id), done });
  const tell = () => notify('green-status', status());

  function start(job) {
    const why = busy(); if (why) return { ok: false, error: why };
    const id = idOf(job || {});
    if (!(current && current.id === id) && !queue.some((j) => j.id === id)) {
      delete done[id];
      queue.push({ id, folder: job.folder, platform: job.platform, scanned: 0, trashed: 0, failed: 0, stopped: false, text: '' });
      if (!running) running = loop().finally(() => { running = null; });
      tell();
    }
    return { ok: true, id };
  }
  // Sin id, para todo. Lo que ya está en la papelera se queda allí. La promesa acaba cuando ya no se toca ningún archivo.
  async function stop(id) {
    queue = queue.filter((j) => id && j.id !== id);
    if (current && (!id || current.id === id)) { current.stopped = true; current.text = 'parando…'; }
    tell();
    if (!id) await running;
  }
  async function loop() {
    while (queue.length) {
      const j = current = queue.shift();
      let error = '';
      try { await run(j); } catch (e) { error = e.message; log('Borrar verdes:', e.stack || e.message); }
      done[j.id] = { scanned: j.scanned, trashed: j.trashed, failed: j.failed, stopped: j.stopped, error };
      current = null;
      tell();
    }
  }
  async function run(j) {
    let urls = [], told = Date.now();
    const tellGone = () => { if (urls.length) notify('green-gone', urls); urls = []; told = Date.now(); };
    const tiempo = creaTiempo();
    j.text = 'buscando…'; tell();
    const lists = [];
    for (const r of j.folder ? [j.folder] : roots(j.platform)) lists.push([r, await imagesIn(r)]);
    const total = lists.reduce((a, [, l]) => a + l.length, 0);
    const seen = openSeen();
    let at = 0, file = '', since = Date.now(), noted = Date.now(), late = 0, stuck = 0; // late y stuck: seguidas sin respuesta
    // Con su propio reloj: así se ve si está esperando al disco o a la papelera en vez de quedarse el número quieto.
    const paint = () => {
      const waiting = Date.now() - since > 4000 ? 'esperando al disco' : '';
      j.text = j.stopped ? 'parando…' : junta(tiempo.texto(at, total), `${n(at)} de ${n(total)}`, waiting, `${n(j.trashed)} a la papelera`);
      tell();
      seen.save();
      if (Date.now() - told > 5000) tellGone();
      if (Date.now() - noted > 5 * 60e3) { noted = Date.now(); log(`Borrar verdes: va por ${at} de ${total}, ${j.trashed} a la papelera · ${file}`); }
    };
    paint();
    const clock = setInterval(paint, 700);
    try {
      for (const [r, files] of lists) {
        if (j.stopped) break;
        const t0 = Date.now(), before = j.scanned;
        const res = await findGreen(files, {
          readLimit,
          stop: () => j.stopped,
          known: seen.has, onClean: (key) => { stuck = 0; seen.add(key); },
          progress: (i, f) => { at = before + i; file = f; since = Date.now(); },
          onStuck: (f) => {
            log(`Borrar verdes: el disco no acaba de leer ${f}; me la salto`);
            if (++stuck >= 5) throw new Error('El disco no contesta');
          },
          onGreen: async (f) => {
            fs.appendFileSync(pendingFile(), path.resolve(f) + '\n');
            const res1 = await withLimit(trash(f).then(() => 'ok', (e) => e), trashLimit);
            if (res1 === 'ok') { late = 0; j.trashed++; urls.push(fileUrl(f)); return; }
            j.failed++;
            log(`Borrar verdes: no se pudo mandar a la papelera ${f}: ${res1 === LATE ? 'Windows no contesta' : res1.message}`);
            if (res1 === LATE && ++late >= 3) throw new Error('La papelera de Windows no contesta');
          },
        });
        at = j.scanned = before + res.scanned;
        log(`Borrar verdes: ${r} · ${res.scanned} imágenes, ${res.green} verdes, ${res.undecoded} sin poder abrir, ${res.unread} sin poder leer del disco, ${Math.round((Date.now() - t0) / 1000)} s${j.stopped ? ' (parado)' : ''}`);
      }
    } finally {
      clearInterval(clock); seen.save();
      tellGone();
      j.text = 'quitándolas de las fichas…'; tell();
      for (const step of cleanSteps()) { step(); await new Promise((r) => setTimeout(r, 20)); } // entre biblioteca y biblioteca, suelta la app
      log(`Borrar verdes: ${j.trashed} a la papelera, ${j.failed} no se pudieron`);
    }
  }

  // Fuera de las fichas: arte, portada, logo y capturas que apuntaban a lo borrado (del juego y de cada versión).
  function cleanLibrary(dir, gone) {
    const file = path.join(dir, 'games.json');
    let lib; try { lib = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return; }
    const dead = (src) => typeof src === 'string' && src && !/^[a-z]{2,}:/i.test(src) && gone.has(path.resolve(dir, src));
    let changed = false;
    for (const g of lib.games || []) {
      const versions = g.versions || [];
      let touched = false;
      for (const o of [g, ...versions]) {
        if (Array.isArray(o.art) && o.art.some((a) => a && dead(a.src))) { o.art = o.art.filter((a) => !(a && dead(a.src))); touched = true; }
        for (const k of ['cover', 'logo']) if (dead(o[k])) { o[k] = ''; touched = true; }
        if (Array.isArray(o.screenshots) && o.screenshots.some(dead)) { o.screenshots = o.screenshots.filter((x) => !dead(x)); touched = true; }
      }
      if (!touched) continue;
      changed = true;
      const front = (o) => ((o.art || []).find((x) => x.type === 'box_front') || {}).src || '';
      for (const v of versions) if (!v.cover) v.cover = front(v);
      if (!g.cover) g.cover = (versions.find((v) => v.cover) || {}).cover || front(g);
    }
    if (!changed) return;
    const bak = path.join(dir, 'games.json.antes-de-verdes');
    if (!fs.existsSync(bak)) fs.copyFileSync(file, bak);
    fs.writeFileSync(file + '.tmp', JSON.stringify(lib, null, 1)); fs.renameSync(file + '.tmp', file);
  }
  // Los pasos para limpiar lo pendiente, cada uno sin esperas: así nadie escribe games.json entre leerlo y guardarlo.
  // Lo que sigue en el disco no cuenta como borrado (no se pudo, se restauró o se ha vuelto a bajar).
  function cleanSteps() {
    let lines = []; try { lines = fs.readFileSync(pendingFile(), 'utf8').split('\n').filter(Boolean); } catch (e) { return []; }
    const gone = new Set(lines.filter((f) => !fs.existsSync(f)));
    let ok = true;
    const safe = (fn) => () => { try { fn(); } catch (e) { ok = false; log('Borrar verdes:', e.message); } };
    return [
      ...(gone.size ? [...libraryDirs().map((d) => safe(() => cleanLibrary(d, gone))), safe(() => forget(gone))] : []),
      // Si algo falló se queda apuntado para la próxima vez. Y lo que se apuntó mientras tanto no se pierde.
      safe(() => {
        if (!ok) return;
        let now = []; try { now = fs.readFileSync(pendingFile(), 'utf8').split('\n').filter(Boolean); } catch (e) { return; }
        const left = current ? now.filter((f) => !gone.has(f)) : [];
        if (left.length) fs.writeFileSync(pendingFile(), left.join('\n') + '\n'); else fs.rmSync(pendingFile(), { force: true });
      }),
    ];
  }
  const cleanPending = () => { for (const step of cleanSteps()) step(); };

  return { start, stop, status, cleanPending };
}
module.exports = { createVerdes };
