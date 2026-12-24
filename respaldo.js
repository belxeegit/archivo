// relicario 2.24.0 — copia de seguridad de lo tuyo, y restaurarla. Parte del PC. (copia.js es otra cosa: la del móvil.)
//
// En la carpeta que elijas (OneDrive, otro disco…) se crea Relicario-copias/ con:
//   2026-12-22_133005/          una copia: copia.json (qué lleva; se escribe lo último, sin él está a medias), imagenes.json
//     datos/…                   usuario/*.json (diario, cartas, logros, tierlists, minijuegos…), config.json y los temas
//   archivos/…                  un solo juego de tus imágenes de cartas, avatares, vitrina y temas; solo se copia lo nuevo
//                               y nunca se borra nada de ahí
// Las claves de Cuentas NO se copian: van cifradas para este Windows (fuera no sirven) y no pintan nada en la nube.
// Tampoco los móviles emparejados. Los ajustes de la copia están en Relicario-datos/copia-seguridad.json, y no en
// config.json, porque la ventana reescribe config.json entero cada vez que guarda.
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { creaTiempo, junta } = require('./renderer/tiempo'); // 3.4.4

const ROOT = 'Relicario-copias';
const NAME_RE = /^\d{4}-\d\d-\d\d_\d{6}$/;
const FUERA = new Set(['moviles.json']); // de usuario/: lo que no se copia
const SIN_FIRMA = new Set(['deteccion.json', 'config.json']); // cambian solos: por ellos no se hace una copia nueva
const GRUPOS = ['cartas', path.join('usuario', 'avatares'), 'vitrina'];
const HORA = 3600e3, DIA = 24 * HORA;
const CADA = 4 * HORA; // con la app abierta, como mucho una copia cada 4 h (y otra al cerrar)
const RESERVA = 1024 * 1024 * 1024; // las imágenes nunca dejan el disco con menos de 1 GB

const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
function writeFile(f, data) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f + '.tmp', data); fs.renameSync(f + '.tmp', f);
}
const pad = (n) => String(n).padStart(2, '0');
const nameOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
const same = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
const inside = (f, dir) => (path.resolve(f) + path.sep).toLowerCase().startsWith((path.resolve(dir) + path.sep).toLowerCase());
const slash = (r) => r.split(path.sep).join('/');

function walk(root, rel = '', skip = null, out = []) {
  let ents = [];
  try { ents = fs.readdirSync(path.join(root, rel), { withFileTypes: true }); } catch (e) { return out; }
  for (const e of ents) {
    const r = path.join(rel, e.name);
    if (skip && skip(e.name)) continue;
    if (e.isDirectory()) walk(root, r, skip, out);
    else if (e.isFile() && !/\.(tmp|parcial)$/i.test(e.name)) out.push(r);
  }
  return out;
}

// Qué copias se quedan (de más nueva a más vieja): las 3 últimas, la última de cada día de las últimas dos semanas
// y la última de cada mes del último año.
function keep(names, now = Date.now()) {
  const out = new Set(), days = new Set(), months = new Set();
  [...names].sort().reverse().forEach((n, i) => {
    const day = n.slice(0, 10), month = n.slice(0, 7), age = now - new Date(day + 'T12:00:00').getTime();
    if (i < 3) out.add(n);
    if (!days.has(day) && age < 15 * DIA) out.add(n);
    if (!months.has(month) && age < 366 * DIA) out.add(n);
    days.add(day); months.add(month);
  });
  return out;
}

/**
 * opts:
 *   dataDir()          carpeta Relicario-datos
 *   version            de la app
 *   paused()           true si no hay que copiar (la app está usando la carpeta de reserva porque falta tu disco)
 *   onChange(estado)   para pintar la pantalla
 *   freeze(sí|no)      deja de aceptar lo que guarde la ventana (mientras se restaura)
 *   log(...)
 */
function createRespaldo(opts) {
  const { log = () => {} } = opts;
  const cfgFile = () => path.join(opts.dataDir(), 'copia-seguridad.json');
  const getCfg = () => ({ dest: '', auto: true, images: true, last: null, error: '', sig: '', ...readJSON(cfgFile(), {}) });
  const setCfg = (p) => writeFile(cfgFile(), JSON.stringify({ ...getCfg(), ...p }, null, 2));
  let busy = '', progress = '';
  const rootOf = (dest) => (path.basename(dest).toLowerCase() === ROOT.toLowerCase() ? dest : path.join(dest, ROOT));
  const changed = () => { try { opts.onChange && opts.onChange(status()); } catch (e) { /* nada */ } };
  const say = (t) => { progress = t; changed(); };

  function status() {
    const c = getCfg();
    return { dest: c.dest, name: c.dest ? placeName(c.dest) : '', auto: c.auto, images: c.images, last: c.last, error: c.error, busy, progress,
      connected: !!c.dest && fs.existsSync(c.dest) };
  }

  // ---------- Dónde ----------
  const oneDrives = () => [...new Set([process.env.OneDriveConsumer, process.env.OneDrive, process.env.OneDriveCommercial].filter((d) => d && fs.existsSync(d)).map((d) => path.resolve(d)))];
  function placeName(dest) {
    const o = oneDrives().find((d) => inside(dest, d));
    if (o) return same(dest, o) ? 'OneDrive' : 'OneDrive › ' + path.relative(o, dest);
    return dest;
  }
  // Un disco de red apagado puede tardar mucho en contestar: se le dan 2 s.
  const free = (d) => Promise.race([
    fs.promises.statfs(d).then((s) => s.bavail * s.bsize).catch(() => null),
    new Promise((r) => { setTimeout(() => r(null), 2000); }),
  ]);
  async function places() {
    const out = [];
    for (const d of oneDrives()) out.push({ dir: d, kind: 'onedrive', name: 'OneDrive', free: await free(d) });
    if (process.platform === 'win32') {
      const data = path.parse(path.resolve(opts.dataDir())).root.toUpperCase(), sys = path.parse(os.homedir()).root.toUpperCase();
      const found = await Promise.all('CDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(async (l) => ({ root: l + ':\\', free: await free(l + ':\\') })));
      for (const f of found) {
        if (f.free === null || f.root === data) continue; // en el mismo disco que tus datos no protege de nada
        out.push({ dir: f.root === sys ? os.homedir() : f.root, kind: 'disco', name: `Disco ${f.root.slice(0, 2)}`, free: f.free });
      }
    }
    return out;
  }
  function setDest(dir) {
    if (busy) return { ok: false, error: 'Espera a que termine la copia' };
    dir = path.resolve(String(dir || ''));
    if (inside(dir, opts.dataDir())) return { ok: false, error: 'No puede estar dentro de tu carpeta de datos' };
    try { fs.mkdirSync(rootOf(dir), { recursive: true }); fs.accessSync(rootOf(dir), fs.constants.W_OK); } catch (e) { return { ok: false, error: 'No se puede escribir ahí: ' + e.message }; }
    const cur = getCfg();
    setCfg({ dest: dir, error: '', ...(cur.dest && same(cur.dest, dir) ? {} : { last: null, sig: '' }) });
    changed();
    const sameDisk = path.parse(dir).root.toLowerCase() === path.parse(path.resolve(opts.dataDir())).root.toLowerCase() && !oneDrives().some((o) => inside(dir, o));
    return { ok: true, sameDisk };
  }
  function configure(p) {
    const q = {};
    for (const k of ['auto', 'images']) if (typeof (p || {})[k] === 'boolean') q[k] = p[k];
    setCfg(q); changed(); return status();
  }

  // ---------- Hacer la copia ----------
  // Lo pequeño (datos y temas), leído entero. Un .json que no se pueda leer no se copia: se avisa y quedan las copias de antes.
  function readData() {
    const d = opts.dataDir(), files = new Map(), bad = [];
    const add = (rel) => {
      let b; try { b = fs.readFileSync(path.join(d, rel)); if (/\.json$/i.test(rel)) JSON.parse(b.toString('utf8')); } catch (e) { bad.push(slash(rel)); return; }
      files.set(slash(rel), b);
    };
    let us = []; try { us = fs.readdirSync(path.join(d, 'usuario'), { withFileTypes: true }); } catch (e) { /* aún no hay */ }
    for (const e of us) if (e.isFile() && /\.json$/i.test(e.name) && !FUERA.has(e.name.toLowerCase())) add(path.join('usuario', e.name));
    if (fs.existsSync(path.join(d, 'config.json'))) add('config.json');
    for (const r of walk(path.join(d, 'themes'), '', (n) => n === 'copia-anterior')) if (/\.(json|css)$/i.test(r)) add(path.join('themes', r));
    return { files, bad };
  }
  function signature(files) {
    const h = crypto.createHash('sha1');
    for (const [k, b] of [...files].sort((a, b) => (a[0] < b[0] ? -1 : 1))) if (!SIN_FIRMA.has(path.posix.basename(k))) h.update(k + '\0').update(b);
    return h.digest('hex');
  }
  function resumen(files) {
    const j = (n) => { try { return JSON.parse(files.get('usuario/' + n + '.json').toString('utf8')) || {}; } catch (e) { return {}; } };
    const n = (o) => Object.keys(o || {}).length;
    return { diario: n(j('diary').games), cartas: n(j('sobres').cards), logros: n(j('perfil').unlocked), tierlists: (j('tierlists').lists || []).length };
  }
  function listImages() {
    const d = opts.dataDir(), out = [];
    const add = (rel) => { try { const s = fs.statSync(path.join(d, rel)); out.push({ rel, size: s.size, at: s.mtimeMs }); } catch (e) { /* se borró entre medias */ } };
    for (const g of GRUPOS) for (const r of walk(path.join(d, g))) add(path.join(g, r));
    for (const r of walk(path.join(d, 'themes'), '', (n) => n === 'copia-anterior')) if (!/\.(json|css)$/i.test(r)) add(path.join('themes', r));
    return out;
  }
  function list(dir) {
    dir = dir || getCfg().dest; if (!dir) return [];
    const root = rootOf(dir);
    let names = []; try { names = fs.readdirSync(root).filter((n) => NAME_RE.test(n)); } catch (e) { return []; }
    return names.sort().reverse().map((n) => {
      const m = readJSON(path.join(root, n, 'copia.json'), null);
      return m && m.app === 'relicario' ? { id: n, at: m.at, version: m.version, why: m.why || '', resumen: m.resumen || {} } : null;
    }).filter(Boolean);
  }
  function prune(root) {
    let names = []; try { names = fs.readdirSync(root).filter((n) => NAME_RE.test(n)); } catch (e) { return; }
    const whole = names.filter((n) => fs.existsSync(path.join(root, n, 'copia.json')));
    const stay = keep(whole), today = nameOf(new Date(Date.now() - DIA));
    for (const n of names) {
      if (whole.includes(n) ? stay.has(n) : n > today) continue; // las que se quedaron a medias, al día siguiente
      try { fs.rmSync(path.join(root, n), { recursive: true, force: true }); } catch (e) { log('Copia de seguridad: no se pudo quitar', n, e.message); }
    }
  }
  function snapshot(root, data, images, why) {
    const now = new Date();
    let name = nameOf(now), t = now.getTime();
    while (fs.existsSync(path.join(root, name))) { t += 1000; name = nameOf(new Date(t)); }
    const dir = path.join(root, name);
    for (const [rel, b] of data.files) { const f = path.join(dir, 'datos', rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, b); }
    for (const [rel, b] of data.files) if (fs.statSync(path.join(dir, 'datos', rel)).size !== b.length) throw new Error('no se copió bien ' + rel);
    if (images) fs.writeFileSync(path.join(dir, 'imagenes.json'), JSON.stringify(images.map((i) => [slash(i.rel), i.size])));
    fs.writeFileSync(path.join(dir, 'copia.json'), JSON.stringify({ app: 'relicario', version: opts.version, at: now.toISOString(), why, dataDir: opts.dataDir(), resumen: resumen(data.files), malos: data.bad }, null, 2));
    return name;
  }
  async function mirror(root, images) {
    const src = opts.dataDir(), dst = path.join(root, 'archivos'), todo = [];
    for (const i of images) {
      const s = await fs.promises.stat(path.join(dst, i.rel)).catch(() => null);
      if (!s || s.size !== i.size || Math.abs(s.mtimeMs - i.at) > 3000) todo.push(i); // 3 s: exFAT redondea la hora
    }
    const total = todo.reduce((n, i) => n + i.size, 0);
    if (!todo.length) return { n: 0, failed: 0 };
    const f = await free(root);
    if (f !== null && f < total + RESERVA) throw new Error(`no caben las imágenes: hacen falta ${mb(total)} y quedan ${mb(f)} libres`);
    let n = 0, failed = 0, last = 0, bytes = 0;
    const tiempo = creaTiempo(); tiempo.texto(0, total);
    for (const i of todo) {
      const to = path.join(dst, i.rel);
      try {
        await fs.promises.mkdir(path.dirname(to), { recursive: true });
        await fs.promises.copyFile(path.join(src, i.rel), to + '.parcial');
        await fs.promises.utimes(to + '.parcial', new Date(), new Date(i.at));
        await fs.promises.rename(to + '.parcial', to);
        n++;
      } catch (e) { if (!failed++) log('Copia de seguridad:', i.rel, e.message); }
      bytes += i.size;
      if (Date.now() - last > 400) { last = Date.now(); say(junta('Copiando imágenes…', tiempo.texto(bytes, total), `${n.toLocaleString('es')} de ${todo.length.toLocaleString('es')}`)); }
    }
    return { n, failed };
  }
  const mb = (n) => (n < 1073741824 ? Math.max(1, Math.round(n / 1048576)).toLocaleString('es') + ' MB' : (n / 1073741824).toLocaleString('es', { maximumFractionDigits: 1 }) + ' GB');
  const badText = (bad) => (bad.length ? `No se pudo leer ${bad.join(', ')}: sigue en las copias de antes` : '');
  function root4() {
    const c = getCfg();
    if (!c.dest) throw new Error('Elige primero dónde guardarla');
    if (opts.paused && opts.paused()) throw new Error('Ahora no se usa tu carpeta de datos de siempre');
    if (!fs.existsSync(c.dest)) throw new Error('No encuentro la carpeta de las copias. ¿Está conectado el disco?');
    const root = rootOf(c.dest);
    fs.mkdirSync(root, { recursive: true });
    return root;
  }

  async function run(why = 'a mano') {
    if (busy) return { ok: false, error: 'Ya se está haciendo una copia' };
    busy = 'copia'; say('Copiando tus datos…');
    try {
      const c = getCfg(), root = root4(), data = readData(), images = c.images ? listImages() : null;
      const name = snapshot(root, data, images, why);
      setCfg({ last: { at: new Date().toISOString(), id: name, resumen: resumen(data.files) }, sig: signature(data.files), error: badText(data.bad) });
      let img = { n: 0, failed: 0 };
      if (images) {
        try { img = await mirror(root, images); if (img.failed) throw new Error(`${img.failed} imágenes no se pudieron copiar`); }
        catch (e) { setCfg({ error: [badText(data.bad), 'Tus datos sí, pero ' + e.message].filter(Boolean).join('. ') }); log('Copia de seguridad (imágenes):', e.message); }
      }
      prune(root);
      log(`Copia de seguridad (${why}): ${name}, ${data.files.size} archivos de datos, ${img.n} imágenes nuevas`);
      return { ok: true, id: name, images: img.n, error: getCfg().error };
    } catch (e) {
      try { setCfg({ error: e.message }); } catch (e2) { /* sin disco */ }
      log('Copia de seguridad:', e.message);
      return { ok: false, error: e.message };
    } finally { busy = ''; say(''); }
  }

  // Sola, con la app abierta: si algo ha cambiado y la última tiene más de 4 h.
  async function tick() {
    const c = getCfg();
    if (!c.dest || !c.auto || busy || (opts.paused && opts.paused())) return null;
    if (c.last && Date.now() - Date.parse(c.last.at) < CADA) return null;
    if (c.last && !c.error && fs.existsSync(c.dest) && signature(readData().files) === c.sig) return null;
    return run('sola');
  }
  // Al cerrar: solo los datos (es un momento). Las imágenes nuevas, la próxima vez que se abra.
  function onQuit() {
    const c = getCfg();
    if (!c.dest || !c.auto || busy === 'restaurar' || (opts.paused && opts.paused()) || !fs.existsSync(c.dest)) return;
    try {
      const data = readData(), sig = signature(data.files);
      if (sig === c.sig) return;
      const root = root4(), name = snapshot(root, data, c.images ? listImages() : null, 'al cerrar');
      setCfg({ last: { at: new Date().toISOString(), id: name, resumen: resumen(data.files) }, sig, error: badText(data.bad) });
      prune(root);
    } catch (e) { log('Copia de seguridad (al cerrar):', e.message); }
  }
  // Aviso al abrir: si aún no la has puesto (una vez por semana) o si lleva más de 3 días sin poder hacerse.
  function notice() {
    const c = getCfg();
    if (!c.dest) {
      if (c.hint && Date.now() - c.hint < 7 * DIA) return '';
      if (!fs.existsSync(path.join(opts.dataDir(), 'usuario', 'diary.json'))) return '';
      setCfg({ hint: Date.now() });
      return 'Tu diario y tus cartas no tienen copia de seguridad: ponla en Ajustes → Cuentas y datos';
    }
    if (!c.auto || !c.error) return '';
    const days = c.last ? Math.floor((Date.now() - Date.parse(c.last.at)) / DIA) : 0;
    return days >= 3 ? `Hace ${days} días que no se hace la copia de seguridad: ${c.error}` : '';
  }

  // ---------- Restaurar ----------
  // 1) se comprueba la copia, 2) se guarda otra de cómo está todo ahora, 3) se traen las imágenes que falten y
  // 4) se ponen los datos. Quien llama reinicia la app en cuanto acaba (finish), sin dejar que nadie más escriba.
  async function restore(id, dir, finish) {
    if (busy) return { ok: false, error: 'Espera a que termine la copia' };
    if (!NAME_RE.test(String(id))) return { ok: false, error: 'Esa copia no existe' };
    if (opts.paused && opts.paused()) return { ok: false, error: 'Conecta primero el disco de tus datos' };
    busy = 'restaurar'; say('Comprobando la copia…');
    let done = false;
    try {
      const d = opts.dataDir(), root = rootOf(dir || getCfg().dest), from = path.join(root, id), datos = path.join(from, 'datos');
      const meta = readJSON(path.join(from, 'copia.json'), null);
      if (!meta || meta.app !== 'relicario') throw new Error('Esa copia está incompleta');
      const files = new Map();
      for (const rel of walk(datos)) {
        const r = slash(rel);
        if (!/^(usuario\/[^/]+\.json|config\.json|themes\/.+\.(json|css))$/i.test(r) || FUERA.has(path.basename(r).toLowerCase())) continue;
        let b = fs.readFileSync(path.join(datos, rel));
        if (/\.json$/i.test(r)) JSON.parse(b.toString('utf8'));
        // Rutas de Ajustes que apuntaban dentro de la carpeta de datos de entonces → a la de ahora.
        if (r === 'config.json' && meta.dataDir && meta.dataDir !== d) {
          const esc = (p) => JSON.stringify(p).slice(1, -1);
          b = Buffer.from(b.toString('utf8').split(esc(meta.dataDir)).join(esc(d)));
        }
        files.set(rel, b);
      }
      if (!files.size) throw new Error('Esa copia está vacía');
      if (opts.freeze) opts.freeze(true);
      say('Guardando cómo está ahora, por si quieres volver…');
      snapshot(root, readData(), listImages(), 'antes de restaurar');
      // Imágenes que falten. Si la misma (nombre y tamaño) está en otra carpeta de su grupo, es que la moviste: se deja.
      const groupOf = (rel) => [...GRUPOS, 'themes'].find((g) => inside(path.join(d, rel), path.join(d, g)));
      const have = new Set(listImages().map((i) => groupOf(i.rel) + '|' + path.basename(i.rel).toLowerCase() + '|' + i.size));
      const imgs = readJSON(path.join(from, 'imagenes.json'), []);
      let n = 0, lost = 0, last = 0, bytes = 0;
      const traer = [];
      for (const [r, size] of Array.isArray(imgs) ? imgs : []) {
        const rel = path.normalize(String(r)), g = groupOf(rel), to = path.join(d, rel);
        if (!g || fs.existsSync(to) || have.has(g + '|' + path.basename(rel).toLowerCase() + '|' + size)) continue;
        traer.push([r, rel, to, +size || 0]);
      }
      const total = traer.reduce((a, x) => a + x[3], 0), tiempo = creaTiempo(); tiempo.texto(0, total);
      for (const [r, rel, to, size] of traer) {
        try {
          await fs.promises.mkdir(path.dirname(to), { recursive: true });
          await fs.promises.copyFile(path.join(root, 'archivos', rel), to + '.parcial');
          await fs.promises.rename(to + '.parcial', to); n++;
        } catch (e) { fs.rmSync(to + '.parcial', { force: true }); if (!lost++) log('Restaurar:', r, e.message); }
        bytes += size;
        if (Date.now() - last > 400) { last = Date.now(); say(junta('Trayendo imágenes…', tiempo.texto(bytes, total), `${n.toLocaleString('es')} de ${traer.length.toLocaleString('es')}`)); }
      }
      say(`Copia restaurada${lost ? ` (faltan ${lost.toLocaleString('es')} imágenes)` : ''}. relicario se reinicia…`);
      await new Promise((r) => { setTimeout(r, 2000); });
      // De aquí al reinicio, todo seguido: primero se escriben todos al lado y luego se cambian de golpe.
      const tmp = [];
      for (const [rel, b] of files) { const f = path.join(d, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.tmp', b); tmp.push(f); }
      for (const f of tmp) fs.renameSync(f + '.tmp', f);
      log(`Restaurada la copia ${id}: ${files.size} archivos de datos, ${n} imágenes${lost ? `, ${lost} imágenes no estaban` : ''}`);
      done = true;
      finish();
      return { ok: true };
    } catch (e) {
      log('Restaurar:', e.message);
      return { ok: false, error: e.message };
    } finally { if (!done) { if (opts.freeze) opts.freeze(false); busy = ''; say(''); } }
  }
  const openDir = () => { const c = getCfg(); return c.dest ? rootOf(c.dest) : ''; };

  return { status, places, setDest, configure, run, tick, onQuit, notice, list, restore, openDir };
}

module.exports = { createRespaldo, keep };
