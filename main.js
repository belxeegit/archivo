// relicario — proceso principal de Electron.
// Se encarga de: ventana a pantalla completa, carpeta de datos del usuario,
// lectura de biblioteca, temas y música, y de vigilar los temas para recargar en vivo.
const { app, BrowserWindow, ipcMain, dialog, shell, protocol, net, safeStorage, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { creaTiempo, junta } = require('./renderer/tiempo'); // 3.4.4

const AUDIO_EXT = ['.mp3', '.ogg', '.wav', '.flac', '.m4a', '.opus', '.aac'];

// Carpeta de datos: junto al .exe si es la versión portable, si no en AppData.
// Se llama "Relicario-datos". Antes fue "Relicario-datos" (0.19–0.21), "Archivo-datos" (hasta la 0.18) y
// "boxshelf-data" (hasta la 0.10): si encuentra una antigua y aún no hay nueva, la renombra (o la copia si no
// puede renombrarla), así no se pierde ni el diario, ni el perfil, ni las marcas, ni los ajustes.
const DATA_NAME = 'Relicario-datos';
const ALEJ_DATA_NAME = 'Alejandria-datos'; // 0.19–0.21, cuando el programa se llamaba alejandría
const PREV_DATA_NAME = 'Archivo-datos'; // hasta la 0.18 el programa se llamaba Archivo
const OLD_DATA_NAME = 'boxshelf-data';
let dataDirCache = null;
function dataDir() {
  if (process.env.BOXSHELF_DATA) return process.env.BOXSHELF_DATA;
  if (dataDirCache) return dataDirCache;
  let dir, old;
  if (process.env.PORTABLE_EXECUTABLE_DIR) {
    const exe = process.env.PORTABLE_EXECUTABLE_DIR;
    dir = path.join(exe, DATA_NAME);
    old = [path.join(exe, ALEJ_DATA_NAME), path.join(exe, PREV_DATA_NAME), path.join(exe, OLD_DATA_NAME)];
  } else if ((dir = chosenDataDir())) {
    // 1.12: carpeta elegida en Ajustes → «Carpeta de mis datos» (p. ej. un disco externo). Sin migraciones.
    return (dataDirCache = dir);
  } else {
    dir = path.join(app.getPath('userData'), DATA_NAME);
    // Al cambiar de nombre el programa, AppData también cambió de carpeta (AppData/Alejandria, Archivo, boxshelf).
    const ad = app.getPath('appData');
    old = [path.join(ad, 'Alejandria', ALEJ_DATA_NAME), path.join(app.getPath('userData'), ALEJ_DATA_NAME),
      path.join(ad, 'Archivo', PREV_DATA_NAME), path.join(app.getPath('userData'), PREV_DATA_NAME),
      path.join(app.getPath('userData'), OLD_DATA_NAME), path.join(ad, 'boxshelf', OLD_DATA_NAME)];
  }
  migrateData(dir, old);
  return (dataDirCache = dir);
}
function migrateData(dir, oldDirs) {
  if (fs.existsSync(dir)) return;
  const old = oldDirs.find((d) => { try { return fs.statSync(d).isDirectory(); } catch (e) { return false; } });
  if (!old) return;
  try {
    fs.mkdirSync(path.dirname(dir), { recursive: true });
    fs.renameSync(old, dir);
    console.log(`Datos traídos de ${old} a ${dir}`);
  } catch (e) {
    // Otra unidad o carpeta en uso: se copia y la antigua se queda como estaba.
    try { fs.cpSync(old, dir, { recursive: true }); console.log(`Datos copiados de ${old} a ${dir}`); }
    catch (e2) { console.warn('No se pudo traer la carpeta de datos antigua:', e2.message); return; }
  }
  // Los ajustes pueden guardar rutas dentro de la carpeta antigua (música, papel, bibliotecas…): se cambian a la nueva.
  try {
    const f = path.join(dir, 'config.json');
    if (fs.existsSync(f)) {
      const txt = fs.readFileSync(f, 'utf8');
      const esc = (p) => JSON.stringify(p).slice(1, -1);
      const out = txt.split(esc(old)).join(esc(dir));
      if (out !== txt) fs.writeFileSync(f, out);
    }
  } catch (e) { console.warn('No se pudieron actualizar las rutas de los ajustes:', e.message); }
}

// ---------- 1.12: elegir dónde se guardan los datos (solo la versión instalada) ----------
// Un archivo pequeño en AppData\Roaming\Relicario apunta a la carpeta elegida: { "dir": "E:\\Relicario-datos" }.
// Si esa carpeta no está (disco desconectado), se avisa al arrancar y se puede reintentar, usar la de este PC
// por esta vez (sin cambiar nada) o salir. Tras mover los datos, la carpeta antigua se borra al siguiente arranque.
const dataPointerFile = () => path.join(app.getPath('userData'), 'donde-estan-mis-datos.json');
const defaultDataDir = () => path.join(app.getPath('userData'), DATA_NAME);
let dataDirMissing = null; // ruta elegida que no se encontró al arrancar
let dataDirFallback = false; // «usar la de este PC por ahora»
function readDataPointer() { try { return JSON.parse(fs.readFileSync(dataPointerFile(), 'utf8')) || {}; } catch (e) { return {}; } }
function chosenDataDir() {
  if (dataDirFallback) return null;
  const p = readDataPointer();
  if (!p.dir) return null;
  if (fs.existsSync(path.join(p.dir, 'config.json'))) { dataDirMissing = null; return p.dir; }
  dataDirMissing = p.dir;
  return null;
}
// Al arrancar, antes de abrir la ventana: si el disco con los datos no está, se pregunta.
function checkDataDirAtStart() {
  if (process.env.BOXSHELF_DATA || process.env.PORTABLE_EXECUTABLE_DIR) return;
  for (;;) {
    dataDirCache = null; dataDir();
    if (!dataDirMissing) break;
    const r = dialog.showMessageBoxSync({
      type: 'warning', title: 'Relicario', noLink: true, defaultId: 0, cancelId: 2,
      message: 'No encuentro tu carpeta de datos',
      detail: `Tus datos están en:\n${dataDirMissing}\n\n¿Está conectado el disco? Conéctalo y pulsa «Reintentar».\n\n«Usar la de este PC por ahora» abre relicario con la carpeta de AppData solo esta vez (no se borra ni se cambia nada de tu disco).`,
      buttons: ['Reintentar', 'Usar la de este PC por ahora', 'Salir'],
    });
    if (r === 1) { dataDirFallback = true; dataDirCache = null; dataDirMissing = null; break; }
    if (r === 2) { app.exit(0); return; }
  }
  // Tras mover los datos: se borra la carpeta antigua (ahora ya no la tiene abierta nadie).
  const p = readDataPointer();
  if (p.borrar && !dataDirFallback) {
    const cur = path.resolve(dataDir()), old = path.resolve(p.borrar);
    if (old !== cur && !cur.startsWith(old + path.sep) && fs.existsSync(path.join(cur, 'config.json'))) {
      try { fs.rmSync(old, { recursive: true, force: true }); } catch (e) { console.warn('No se pudo borrar la carpeta antigua:', e.message); }
    }
    if (!fs.existsSync(old) || old === cur) { delete p.borrar; writeDataPointer(p); }
  }
}
function writeDataPointer(p) {
  fs.mkdirSync(path.dirname(dataPointerFile()), { recursive: true });
  if (!p.dir) { try { fs.unlinkSync(dataPointerFile()); } catch (e) { /* no había */ } if (!p.borrar) return; }
  fs.writeFileSync(dataPointerFile(), JSON.stringify(p, null, 2));
}
function listFiles(root) {
  const out = [];
  const walk = (rel) => {
    for (const e of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
      const r = path.join(rel, e.name);
      if (e.isDirectory()) { out.push({ rel: r, dir: true }); walk(r); }
      else if (e.isFile()) out.push({ rel: r, size: fs.statSync(path.join(root, r)).size });
    }
  };
  walk('');
  return out;
}
const gb = (n) => (n < 1073741824 ? Math.max(1, Math.round(n / 1048576)).toLocaleString('es') + ' MB' : (n / 1073741824).toLocaleString('es', { maximumFractionDigits: 1 }) + ' GB');

const DEFAULT_CONFIG = {
  theme: 'cine',
  music: { folder: '', volume: 0.5, shuffle: true, enabled: true },
  ambient: { sound: 'bosque', volume: 0.35 },
  fullscreen: true,
};

// Copia recursiva solo de lo que falte (no pisa cambios del usuario).
function copyMissing(src, dst) {
  if (!fs.existsSync(src)) return;
  const st = fs.statSync(src);
  if (st.isDirectory()) {
    fs.mkdirSync(dst, { recursive: true });
    for (const f of fs.readdirSync(src)) copyMissing(path.join(src, f), path.join(dst, f));
  } else if (!fs.existsSync(dst)) {
    fs.copyFileSync(src, dst);
  }
}

// Temas de serie: se actualizan con cada versión de la app, salvo los archivos que hayas cambiado tú.
// themes/.versiones-de-serie.json guarda la huella de cada archivo tal y como lo puso la app.
// Si un archivo no tiene huella (instalaciones anteriores a la 0.7) y es distinto, se guarda una copia
// en themes/<tema>/copia-anterior/ antes de actualizarlo, para no perder nada.
function updateThemes(src, dst) {
  if (!fs.existsSync(src)) return;
  const crypto = require('crypto');
  const hash = (f) => crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex');
  const recFile = path.join(dst, '.versiones-de-serie.json');
  let rec = {};
  try { rec = JSON.parse(fs.readFileSync(recFile, 'utf8')); } catch (e) { /* primera vez */ }
  const walk = (rel) => {
    const s = path.join(src, rel), d = path.join(dst, rel);
    if (fs.statSync(s).isDirectory()) { fs.mkdirSync(d, { recursive: true }); for (const f of fs.readdirSync(s)) walk(path.join(rel, f)); return; }
    const key = rel.split(path.sep).join('/'), hs = hash(s);
    if (!fs.existsSync(d)) { fs.copyFileSync(s, d); rec[key] = hs; return; }
    const hd = hash(d);
    if (hd === hs) { rec[key] = hs; return; }
    if (rec[key] && rec[key] !== hd) return; // lo has cambiado tú: se respeta
    if (!rec[key]) {
      const parts = key.split('/'), backup = path.join(dst, parts[0], 'copia-anterior', ...parts.slice(1));
      fs.mkdirSync(path.dirname(backup), { recursive: true });
      fs.copyFileSync(d, backup);
    }
    fs.copyFileSync(s, d); rec[key] = hs;
  };
  fs.mkdirSync(dst, { recursive: true });
  for (const f of fs.readdirSync(src)) walk(f);
  try { fs.writeFileSync(recFile, JSON.stringify(rec, null, 1)); } catch (e) { /* solo lectura */ }
}

function ensureDataDir() {
  const d = dataDir();
  const defaults = path.join(__dirname, 'defaults');
  updateThemes(path.join(defaults, 'themes'), path.join(d, 'themes'));
  if (!fs.existsSync(path.join(d, 'library'))) copyMissing(path.join(defaults, 'library'), path.join(d, 'library'));
  fs.mkdirSync(path.join(d, 'music'), { recursive: true });
  fs.mkdirSync(path.join(d, 'ambient'), { recursive: true });
  fs.mkdirSync(path.join(d, 'fondos'), { recursive: true }); // 2.16.0: vídeos de la pantalla Relax
  fs.mkdirSync(path.join(d, 'recreativas'), { recursive: true }); // 4.16.0: imágenes de la recreativa de Tu setup
  fs.mkdirSync(path.join(d, 'logos'), { recursive: true });
  fs.mkdirSync(path.join(d, 'usuario', 'avatares'), { recursive: true });
  const cfg = path.join(d, 'config.json');
  if (!fs.existsSync(cfg)) fs.writeFileSync(cfg, JSON.stringify(DEFAULT_CONFIG, null, 2));
  return d;
}

function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return fallback; }
}

function loadConfig() {
  const c = readJSON(path.join(dataDir(), 'config.json'), {});
  return { ...DEFAULT_CONFIG, ...c, music: { ...DEFAULT_CONFIG.music, ...(c.music || {}) }, ambient: { ...DEFAULT_CONFIG.ambient, ...(c.ambient || {}) } };
}

// Convierte rutas relativas de la biblioteca en URLs que la ventana puede cargar.
function fileUrl(base, p) {
  if (!p) return '';
  // Atajo (mismo resultado que path.join): ruta relativa limpia, sin «.», «..» ni barras dobles. Con 35.000 juegos
  // y varias imágenes por juego, path.join era buena parte de lo que tardaba en abrirse.
  if (base && !/^[a-z]+:|^[\\/]|(^|[\\/])\.\.?([\\/]|$)|[\\/]{2}|[\\/]$/i.test(p) && !/[\\/]$/.test(base)) return 'boxshelf://local/' + encodeURIComponent(base + path.sep + (path.sep === '/' ? p : p.replace(/\//g, path.sep)));
  if (/^(https?|data|file|boxshelf):/i.test(p)) return p;
  const abs = path.isAbsolute(p) ? p : path.join(base, p);
  return 'boxshelf://local/' + encodeURIComponent(abs);
}

// Biblioteca: la carpeta elegida en Ajustes, o una carpeta Archivo-biblioteca… junto al .exe (tal cual sale
// del zip del catálogo, también si queda una carpeta dentro de otra), o la de ejemplo en Relicario-datos/library.
const hasGames = (d) => { try { return fs.statSync(path.join(d, 'games.json')).isFile(); } catch (e) { return false; } };
// Bibliotecas: la carpeta elegida en Ajustes (si la hay) y todas las Archivo-biblioteca* junto al .exe (o una carpeta
// dentro de ellas) que tengan games.json. Se cargan juntas, así cada tanda de consolas puede venir en su propia
// carpeta (Archivo-biblioteca-SNES-N64, Archivo-biblioteca-NES-MD-PS1-GB…). Si no hay ninguna, Relicario-datos/library.
function libraryDirs() {
  const out = [];
  const add = (d) => { if (d && !out.some((o) => path.resolve(o) === path.resolve(d))) out.push(d); };
  const dirs = (d) => { try { return fs.readdirSync(d).map((n) => path.join(d, n)).filter((f) => { try { return fs.statSync(f).isDirectory(); } catch (e) { return false; } }); } catch (e) { return []; } };
  // En una carpeta: ella misma si tiene games.json; si no, sus Archivo-biblioteca* (o una carpeta dentro de cada una).
  const scan = (base) => {
    if (!base) return;
    if (hasGames(base)) return add(base);
    for (const d of dirs(base).filter((d) => /^(archivo|alejandria|relicario)-biblioteca/i.test(path.basename(d))).sort()) add(hasGames(d) ? d : dirs(d).find(hasGames));
  };
  const cfg = loadConfig();
  // Las carpetas de Ajustes pueden ser una biblioteca o la carpeta que las contiene (p. ej. la de la versión portable).
  // Si es una biblioteca suelta, también se miran sus hermanas Archivo-biblioteca* (así no se pierde la anterior al
  // elegir la nueva).
  const lc = cfg.library || {};
  for (const f of [...(lc.folders || []), lc.folder].filter(Boolean)) {
    scan(f);
    if (hasGames(f) && /^(archivo|alejandria|relicario)-biblioteca/i.test(path.basename(f))) scan(path.dirname(f));
  }
  scan(path.join(dataDir(), 'catalogos')); // los bajados desde la app (GitHub)
  scan(process.env.PORTABLE_EXECUTABLE_DIR);
  scan(path.dirname(dataDir())); // instalada: junto a Relicario-datos (AppData/Relicario)
  if (!process.env.PORTABLE_EXECUTABLE_DIR) {
    scan(path.join(app.getPath('appData'), 'Alejandria')); // de cuando se llamaba alejandría
    scan(path.join(app.getPath('appData'), 'Archivo')); // de cuando se llamaba Archivo
  }
  const res = out.length ? out : [path.join(dataDir(), 'library')];
  // 1.4: tu biblioteca de Steam (steam.js), siempre la última para que el arte de Skraper no vaya a parar ahí.
  const st = path.join(dataDir(), 'steam', 'Archivo-biblioteca-steam');
  if (hasGames(st) && !res.some((o) => path.resolve(o) === path.resolve(st))) res.push(st);
  return res;
}
const libraryDir = () => libraryDirs()[0];

// Logo de cada consola cuando la biblioteca no trae uno: primero el tuyo en Relicario-datos/logos/<id>.svg|png|webp,
// si no, el de serie (defaults/platform-logos, del tema Carbon de RetroPie). Los de serie van como data: para que
// funcionen igual dentro del .exe.
const PLATFORM_LOGO_ALIAS = { psx: 'ps1', playstation: 'ps1', megadrive: 'md', famicom: 'nes', gameboy: 'gb', mastersystem: 'sms', dreamcast: 'dc', gamecube: 'gc', ngc: 'gc',
  xbox360: 'x360', n3ds: '3ds', nintendo3ds: '3ds', ds: 'nds', nintendods: 'nds', nswitch: 'switch', ns: 'switch', playstation3: 'ps3', playstation4: 'ps4' };
function platformLogo(id) {
  if (!id) return '';
  for (const ext of ['.svg', '.png', '.webp']) {
    const f = path.join(dataDir(), 'logos', id + ext);
    if (fs.existsSync(f)) return fileUrl('', f);
  }
  const f = path.join(__dirname, 'defaults', 'platform-logos', (PLATFORM_LOGO_ALIAS[id] || id) + '.svg');
  try { return 'data:image/svg+xml;base64,' + fs.readFileSync(f).toString('base64'); } catch (e) { return ''; }
}

// Fotos de consola. Orden: la de la biblioteca (platforms[].photo) → una que el usuario deje en
// Relicario-datos/fotos-consolas/<id>.png|jpg|webp → descargarla una vez de photoUrl (de la biblioteca o de
// defaults/platforms.json, que la app trae de serie con los anuncios), probando varias direcciones.
// Los fallos quedan en Relicario-datos/registro.txt y se avisan en pantalla.
const pendingPhotos = new Map();
const photoDir = () => path.join(dataDir(), 'fotos-consolas');
const photoCache = (id) => path.join(photoDir(), String(id).replace(/[^\w-]/g, '_') + '.png');
const userPhoto = (id) => ['.png', '.jpg', '.jpeg', '.webp'].map((e) => path.join(photoDir(), String(id).replace(/[^\w-]/g, '_') + e)).find((f) => fs.existsSync(f));
function logLine(...a) {
  try { fs.appendFileSync(path.join(dataDir(), 'registro.txt'), `[${new Date().toISOString()}] ${a.join(' ')}\n`); } catch (e) { /* nada */ }
}
let platformDefaults = null;
const platformDefault = (id) => {
  if (!platformDefaults) platformDefaults = readJSON(path.join(__dirname, 'defaults', 'platforms.json'), {});
  return platformDefaults[PLATFORM_LOGO_ALIAS[id] || id] || platformDefaults[id] || null;
};
async function downloadPhotos() {
  for (const [id, urls] of [...pendingPhotos]) {
    pendingPhotos.delete(id);
    const errors = [];
    let ok = false;
    for (const url of urls) {
      for (const headers of [{}, { 'User-Agent': 'Relicario/' + app.getVersion() + ' (archivo personal de videojuegos; Electron)' }]) {
        try {
          const res = await net.fetch(url, { headers });
          if (!res.ok) throw new Error('HTTP ' + res.status);
          if (!/^image\//.test(res.headers.get('content-type') || 'image/')) throw new Error('no es una imagen: ' + res.headers.get('content-type'));
          const buf = Buffer.from(await res.arrayBuffer());
          if (buf.length < 2000) throw new Error('archivo demasiado pequeño');
          const f = photoCache(id);
          fs.mkdirSync(path.dirname(f), { recursive: true });
          fs.writeFileSync(f, buf);
          logLine('Foto de', id, 'descargada de', url);
          if (win && !win.isDestroyed()) win.webContents.send('platform-photo', { id, url: fileUrl('', f) });
          ok = true;
          break;
        } catch (e) { errors.push(url + ' → ' + e.message); }
      }
      if (ok) break;
    }
    if (!ok) {
      logLine('No se pudo descargar la foto de', id + ':', errors.join(' | '));
      if (win && !win.isDestroyed()) win.webContents.send('platform-photo', { id, url: '', error: errors[errors.length - 1] || '', file: photoCache(id) });
    }
  }
}

// ---------- Arte bajo demanda ----------
const remoteArt = new Map(); // ruta absoluta que falta en disco → URL de origen
const artInflight = new Map(), artFailed = new Set();
let artActive = 0;
const artQueue = [];
function artSlot() { return new Promise((r) => { if (artActive < 8) { artActive++; r(); } else artQueue.push(r); }); }
function artFree() { const n = artQueue.shift(); if (n) n(); else artActive--; }
const isImageBuf = (b) => b && b.length > 8 && (
  (b[0] === 0x89 && b[1] === 0x50) || (b[0] === 0xff && b[1] === 0xd8) || b.slice(0, 3).toString() === 'GIF'
  || (b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP') || /^\s*<(\?xml|svg)/.test(b.slice(0, 100).toString()));
// mp4 («ftyp» en el byte 4) o webm (cabecera EBML).
const isVideoBuf = (b) => b && b.length > 12 && (b.slice(4, 8).toString() === 'ftyp' || (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3));
// Baja una imagen (o un vídeo si video) siguiendo los enlaces simbólicos de libretro. Devuelve el Buffer o lanza error.
async function fetchArtBuf(url, video) {
  let u = url, buf = null;
  for (let hop = 0; hop < 4; hop++) {
    const pide = (x) => net.fetch(x, { headers: { 'User-Agent': 'Relicario/' + app.getVersion() } });
    let res = await pide(u);
    // 4.5.0: los juegos de varios discos (Metal Gear Solid, Final Fantasy VII…) están en libretro con « (Disc 1)» al final y el catálogo no lo dice.
    if (res.status === 404 && /\/libretro-thumbnails\/.*\.png$/i.test(u) && !/%28Disc(%20| )/i.test(u)) { u = u.replace(/\.png$/i, '%20%28Disc%201%29.png'); res = await pide(u); }
    if (!res.ok) throw new Error('HTTP ' + res.status);
    buf = Buffer.from(await res.arrayBuffer());
    if (isImageBuf(buf) || (video && isVideoBuf(buf))) return buf;
    const t = buf.length < 400 ? buf.toString('utf8').trim() : '';
    if (!t || /[\r\n<>]/.test(t) || hop === 3) throw new Error('no es una imagen');
    u = new URL(t.split('/').map(encodeURIComponent).join('/'), u).href;
  }
  throw new Error('no es una imagen');
}
function fetchArt(file) {
  if (artInflight.has(file)) return artInflight.get(file);
  const url = remoteArt.get(file);
  const p = (async () => {
    await artSlot();
    try {
      // libretro-thumbnails tiene enlaces simbólicos: en raw.githubusercontent llegan como un texto corto con el nombre
      // de la imagen buena. Se sigue el enlace (hasta 3 saltos) y nunca se guarda algo que no sea una imagen.
      const buf = await fetchArtBuf(url, /\.(mp4|webm)$/i.test(file)); // 1.4.1: vídeos de Steam
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmp = file + '.part';
      fs.writeFileSync(tmp, buf); fs.renameSync(tmp, file);
      return true;
    } catch (e) {
      artFailed.add(file);
      logLine('No se pudo bajar', url, e.message);
      return false;
    } finally { artFree(); artInflight.delete(file); }
  })();
  artInflight.set(file, p);
  return p;
}

// path.resolve rápido para rutas relativas limpias (las de los catálogos); si no, el de siempre.
const fastResolve = (base, p) => (path.isAbsolute(base) && !/^[a-z]+:|^[\\/]|(^|[\\/])\.\.?([\\/]|$)|[\\/]{2}|[\\/]$/i.test(p) && !/[\\/]$/.test(base)
  ? base + path.sep + (path.sep === '/' ? p : p.replace(/\//g, path.sep)) : path.resolve(base, p));
// Qué manuales y cajas de ScreenScraper hay en disco: se lee la carpeta una vez en vez de mirar archivo por archivo.
let papelSeen = null;
const papelHas = (dir, name) => { if (!papelSeen) return true; const set = papelSeen[dir]; return !set || set.has(name); };
// 4.10.2: las consolas de cada biblioteca, apuntadas al cargarla: volver a leer todos los games.json solo para saber qué
// consolas hay paraba relicario cerca de un segundo.
const consolasDe = new Map();
const firmaDe = (file) => { try { const s = fs.statSync(file); return s.size + ':' + s.mtimeMs; } catch (e) { return ''; } };
const soloConsolas = (lib) => (lib.platforms || []).map((p) => ({ id: p.id, name: p.name, year: p.year }));
function rawPlatforms() {
  const out = [];
  for (const dir of libraryDirs()) {
    const file = path.join(dir, 'games.json'), firma = firmaDe(file); let c = consolasDe.get(file);
    if (!c || c.firma !== firma) { const lib = readJSON(file, null); if (!lib) continue; consolasDe.set(file, c = { firma, plats: soloConsolas(lib) }); }
    for (const p of c.plats) if (!out.some((x) => x.id === p.id)) out.push(p);
  }
  return out;
}
function loadOne(libDir) {
  const file = path.join(libDir, 'games.json'), firma = firmaDe(file), lib = readJSON(file, { platforms: [], games: [] });
  if (firma) consolasDe.set(file, { firma, plats: soloConsolas(lib) });
  const abs = (p) => (!p ? '' : path.isAbsolute(p) ? p : path.join(libDir, p));
  // Arte con URL de origen (coverUrl, logoUrl, art[].url): si el archivo no está en disco, se baja la primera vez
  // que se pide (ver remoteArt) y se guarda en su sitio. Sin ruta local, se usa la URL tal cual.
  let hd = null; // 2.26.5: portadas pequeñas de este juego ya cambiadas por otra mejor (descargador-ss.js)
  const ru = (src, url) => {
    if (hd && hd.has(src)) return hd.get(src);
    if (!src) return url && /^https:/i.test(url) ? url : '';
    if (url && /^https:/i.test(url) && !/^(https?|data|file|boxshelf):/i.test(src)) remoteArt.set(fastResolve(libDir, src), url);
    return fileUrl(libDir, src);
  };
  for (const p of lib.platforms || []) {
    for (const k of ['logo', 'background', 'icon', 'iconMono', 'video']) p[k] = ru(p[k], p[k + 'Url']);
    p.photo = fileUrl(libDir, p.photo);
    const def = platformDefault(p.id) || {};
    p.trailers = (p.trailers && p.trailers.length ? p.trailers : def.trailers || []).filter((t) => t && t.url);
    if (!p.photoCredit && def.photoCredit) p.photoCredit = def.photoCredit;
    if (!p.logo) p.logo = platformLogo(p.id);
    if (!p.photo) {
      // photoRev en defaults/platforms.json: si la foto de serie cambia, la descargada antes (.png de la caché) se repite.
      if (def.photoRev) {
        const revFile = path.join(photoDir(), '.revisiones.json'), revs = readJSON(revFile, {});
        if (revs[p.id] !== def.photoRev) {
          try { if (fs.existsSync(photoCache(p.id))) fs.unlinkSync(photoCache(p.id)); fs.mkdirSync(photoDir(), { recursive: true }); fs.writeFileSync(revFile, JSON.stringify({ ...revs, [p.id]: def.photoRev })); } catch (e) { /* nada */ }
        }
      }
      const f = userPhoto(p.id);
      const urls = [...new Set([p.photoUrl, ...(def.photoUrls || [])].filter(Boolean))];
      if (f) p.photo = fileUrl('', f); else if (urls.length) pendingPhotos.set(p.id, urls);
    }
  }
  for (const g of lib.games || []) {
    hd = ssdlBetter(g);
    g.cover = ru(g.cover, g.coverUrl);
    g.logo = ru(g.logo, g.logoUrl);
    // Las URL de origen (coverUrl, logoUrl, art[].url) ya quedan apuntadas en remoteArt y la ventana no las usa:
    // no se le mandan (eran un tercio de los datos y lo que más tardaba en pasar al abrir).
    const noUrl = (a) => { const { url, ...rest } = a; if (hd && a.label && [...hd.values()].includes(a.src)) rest.label = a.label.replace('libretro', 'ScreenScraper'); return rest; };
    delete g.coverUrl; delete g.logoUrl;
    g.versions = (g.versions || []).map((v) => {
      const o = { ...v, cover: ru(v.cover, v.coverUrl), logo: ru(v.logo, v.logoUrl),
        art: (v.art || []).filter((a) => a && (a.src || a.url)).map((a) => noUrl({ ...a, src: ru(a.src, a.url) })).filter((a) => a.src) };
      delete o.coverUrl; delete o.logoUrl;
      return o;
    });
    g.trailers = (g.trailers || []).filter((t) => t && t.url);
    g.background = fileUrl(libDir, g.background);
    g.manualPath = g.manual && /\.pdf$/i.test(g.manual) ? abs(g.manual) : '';
    g.manualUrl = g.manualPath ? fileUrl(libDir, g.manualPath) : '';
    const sid = g.id ? String(g.id).replace(/[^\w.-]/g, '_') : '';
    if (!g.manualUrl && g.id && typeof papel !== 'undefined' && papelHas('manuales', sid + '.pdf') && papel.hasManual(g.id)) g.manualUrl = fileUrl('', papel.manualFile(g.id)); // bajado de ScreenScraper
    g.manualPages = (g.manualPages || []).map((s) => fileUrl(libDir, s));
    g.screenshots = (g.screenshots || []).map((s) => fileUrl(libDir, s));
    g.art = (g.art || []).filter((a) => a && (a.src || a.url)).map((a) => noUrl({ ...a, src: ru(a.src, a.url) })).filter((a) => a.src);
    if (g.id && typeof papel !== 'undefined' && (papelHas('cajas', sid + '-back.img') || papelHas('cajas', sid + '-spine.img'))) { // contraportada y lomo bajados de ScreenScraper
      const bx = papel.boxLocal(g.id);
      if (bx.back && !g.art.some((a) => a.type === 'box_back')) g.art.push({ type: 'box_back', src: fileUrl('', bx.back), label: 'ScreenScraper' });
      if (bx.spine && !g.art.some((a) => a.type === 'box_spine')) g.art.push({ type: 'box_spine', src: fileUrl('', bx.spine), label: 'ScreenScraper' });
    }
    for (const ed of ['jp', 'us', 'eu']) if (g.id && typeof papel !== 'undefined' && (papelHas('cajas', `${sid}-${ed}-back.img`) || papelHas('cajas', `${sid}-${ed}-spine.img`))) { // 3.11.1: las de cada edición
      const bx = papel.boxLocal(g.id, ed);
      for (const k of ['back', 'spine']) if (bx[k]) g.art.push({ type: 'box_' + k, src: fileUrl('', bx[k]), label: 'ScreenScraper', ed });
    }
    g.soundtrack = (g.soundtrack || []).filter((t) => t && t.src).map((t) => ({ ...t, url: fileUrl(libDir, t.src) }));
    g.soundtrackDir = g.soundtrackDir ? abs(g.soundtrackDir) : '';
    g.soundtracks = (g.soundtracks || []).map((al) => ({
      ...al, cover: fileUrl(libDir, al.cover),
      tracks: (al.tracks || []).map((t) => ({ ...t, url: t.src ? fileUrl(libDir, t.src) : '' })),
    }));
    g.video = g.videoUrl ? ru(g.video, g.videoUrl) : fileUrl(libDir, g.video); delete g.videoUrl; // videoUrl: se baja la 1.ª vez (Steam)
    ssdlMerge(g); // 2.22.0: lo bajado de ScreenScraper sin Skraper (descargador-ss.js), solo huecos
    igdb.merge(g);
  }
  return lib;
}
function loadLibrary() {
  papelSeen = {};
  for (const [k, d] of [['manuales', path.join(dataDir(), 'manuales')], ['cajas', typeof papel !== 'undefined' && papel.boxDir ? papel.boxDir() : '']]) {
    if (!d) { papelSeen[k] = null; continue; }
    try { papelSeen[k] = new Set(fs.readdirSync(d)); } catch (e) { papelSeen[k] = fs.existsSync(d) ? null : new Set(); }
  }
  try { return loadLibraryAll(); } finally { papelSeen = null; }
}
function loadLibraryAll() {
  const all = { platforms: [], games: [] }, ids = new Set(), ents = new Map();
  for (const dir of libraryDirs()) {
    const lib = loadOne(dir);
    for (const p of lib.platforms || []) {
      const have = all.platforms.find((x) => x.id === p.id);
      if (!have) all.platforms.push(p);
      else for (const [k, v] of Object.entries(p)) if (v && (!have[k] || (Array.isArray(have[k]) && !have[k].length))) have[k] = v;
    }
    for (const g of lib.games || []) if (!ids.has(g.id)) { ids.add(g.id); all.games.push(g); }
    // Estudios y personas: los mismos ids en todas las bibliotecas; se juntan sumando juegos y uniendo papeles.
    for (const e of lib.entities || []) {
      all.entities = all.entities || [];
      const have = ents.get(e.id);
      if (!have) { const n = { ...e, roles: [...(e.roles || [])] }; ents.set(e.id, n); all.entities.push(n); continue; }
      have.games = (+have.games || 0) + (+e.games || 0);
      for (const r of e.roles || []) if (!have.roles.includes(r)) have.roles.push(r);
      for (const [k, v] of Object.entries(e)) if (v && !have[k]) have[k] = v;
    }
    for (const [k, v] of Object.entries(lib)) if (!(k in all)) all[k] = v;
  }
  try { attachLocalSoundtracks(all); } catch (e) { logLine('Bandas sonoras locales:', e.message); }
  // Consolas en orden cronológico (las que no tienen año, al final), como en una estantería de museo.
  all.platforms.sort((a, b) => (+a.year || 9999) - (+b.year || 9999) || String(a.name).localeCompare(String(b.name)));
  return all;
}

function listThemes() {
  const dir = path.join(dataDir(), 'themes');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => fs.existsSync(path.join(dir, f, 'theme.json')));
}

function loadTheme(name) {
  const dir = path.join(dataDir(), 'themes', name);
  const json = readJSON(path.join(dir, 'theme.json'), null);
  if (!json) return null;
  const cssFile = path.join(dir, 'theme.css');
  const css = fs.existsSync(cssFile) ? fs.readFileSync(cssFile, 'utf8') : '';
  return { name, json, css, base: 'boxshelf://local/' + encodeURIComponent(dir + path.sep) };
}

// ---------- Bandas sonoras locales ----------
// Carpetas Relicario-datos/bandas-sonoras y <biblioteca>/bandas-sonoras: cada carpeta con audio es un álbum y se
// empareja por su nombre con un juego ("Chrono Trigger", "Chrono Trigger - Original Soundtrack", "Super Mario World
// (SPC)"…). Una carpeta de consola por encima (snes/, nes/, gb/…) ayuda a acertar. Un archivo suelto con varias
// pistas (NSF, GBS…) también vale: "Super Mario Bros.nsf".
const OST_EXT = [...AUDIO_EXT, '.spc', '.nsf', '.nsfe', '.gbs', '.vgm', '.vgz', '.gym', '.hes', '.kss', '.ay', '.sap'];
const MULTI_EXT = ['.nsf', '.nsfe', '.gbs', '.hes', '.kss', '.ay', '.sap'];
const OST_PLAT = { snes: 'snes', sfc: 'snes', superfamicom: 'snes', supernintendo: 'snes', nes: 'nes', famicom: 'nes', fc: 'nes',
  gb: 'gb', gameboy: 'gb', gbc: 'gbc', gba: 'gba', n64: 'n64', nintendo64: 'n64', ps1: 'ps1', psx: 'ps1', playstation: 'ps1',
  md: 'md', megadrive: 'md', genesis: 'md', ps2: 'ps2', gc: 'gc', gamecube: 'gc', dc: 'dc', dreamcast: 'dc' };
const ostNorm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
const ostClean = (t) => String(t || '').replace(/\(.*?\)|\[.*?\]/g, ' ')
  .replace(/\b(original\s+)?(game\s+)?(sound\s*track|soundtrack|ost|music|bgm|spc|nsf|gbs|vgm|usf|psf|set|rip)\b/gi, ' ')
  .replace(/^(the|a)\s+/i, '').replace(/,\s*the\b/i, '').replace(/\s+-\s*$/, '');
function attachLocalSoundtracks(lib) {
  const roots = [path.join(dataDir(), 'bandas-sonoras'), ...libraryDirs().map((d) => path.join(d, 'bandas-sonoras'))].filter((d) => fs.existsSync(d));
  if (!roots.length) return 0;
  const byPlat = new Map(), all = new Map();
  const put = (m, k, g) => { if (k && k.length > 1 && !m.has(k)) m.set(k, g); };
  for (const g of lib.games) {
    if (!byPlat.has(g.platform)) byPlat.set(g.platform, new Map());
    for (const t of [g.title, ...(g.versions || []).map((v) => v.title || v.name)]) {
      put(byPlat.get(g.platform), ostNorm(ostClean(t)), g); put(all, ostNorm(ostClean(t)), g);
    }
  }
  const find = (name, plat, exact) => {
    const k = ostNorm(ostClean(name));
    if (!k) return null;
    const idx = (plat && byPlat.get(plat)) || all;
    if (idx.has(k)) return idx.get(k);
    if (exact) return null;
    // "Chrono Trigger Arranged Version" → el título de juego más largo que sea prefijo
    let best = null, bl = 0;
    if (k.length >= 5) for (const [kk, g] of idx) if (kk.length >= 5 && kk.length > bl && k.startsWith(kk)) { best = g; bl = kk.length; }
    return best;
  };
  const trackTitle = (f) => path.basename(f, path.extname(f)).replace(/^\s*(\d+[-.\s]+)?\d{1,3}\s*[-._)]\s*/, '').trim() || path.basename(f);
  let n = 0;
  const addAlbum = (g, title, files, dir) => {
    const tracks = files.sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).map((f, i) => ({
      track: i + 1, title: trackTitle(f), src: f, url: 'boxshelf://local/' + encodeURIComponent(f),
      multi: MULTI_EXT.includes(path.extname(f).toLowerCase()) || undefined,
    }));
    const cover = ['cover', 'folder', 'front', 'portada'].flatMap((b) => ['.jpg', '.png', '.jpeg', '.webp'].map((e) => path.join(dir, b + e))).find((f) => fs.existsSync(f));
    g.soundtracks.unshift({ title, kind: 'local', source: 'Tus archivos', cover: cover ? 'boxshelf://local/' + encodeURIComponent(cover) : '', tracks });
    n++;
  };
  const walk = (d, depth, plat) => {
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
    const audio = ents.filter((e) => e.isFile() && OST_EXT.includes(path.extname(e.name).toLowerCase())).map((e) => path.join(d, e.name));
    const name = path.basename(d);
    const g = depth > 0 && audio.length ? find(name, plat) : null;
    if (g) addAlbum(g, name, audio, d);
    else for (const f of audio) {
      // Archivo suelto con nombre de juego (sobre todo NSF/GBS, que traen todas las pistas dentro)
      const gg = find(path.basename(f, path.extname(f)), plat, true);
      if (gg) addAlbum(gg, path.basename(f, path.extname(f)), [f], d);
    }
    if (depth >= 4) return;
    for (const e of ents) if (e.isDirectory()) walk(path.join(d, e.name), depth + 1, OST_PLAT[ostNorm(e.name)] || plat);
  };
  for (const r of roots) walk(r, 0, null);
  return n;
}

function scanMusic(folder) {
  const out = [];
  const walk = (d, depth) => {
    if (depth > 4) return;
    let entries = [];
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
    for (const e of entries) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full, depth + 1);
      else if (AUDIO_EXT.includes(path.extname(e.name).toLowerCase()))
        out.push({ title: path.basename(e.name, path.extname(e.name)), url: 'boxshelf://local/' + encodeURIComponent(full) });
    }
  };
  if (folder) walk(folder, 0);
  return out.sort((a, b) => a.url.localeCompare(b.url, undefined, { numeric: true }));
}

let win;
let themeWatcher;

function watchTheme(name) {
  if (themeWatcher) themeWatcher.close();
  const dir = path.join(dataDir(), 'themes', name);
  let t;
  try {
    themeWatcher = fs.watch(dir, { recursive: true }, () => {
      clearTimeout(t);
      t = setTimeout(() => win && win.webContents.send('theme-changed', loadTheme(name)), 150);
    });
  } catch (e) { themeWatcher = null; }
}

protocol.registerSchemesAsPrivileged([
  { scheme: 'boxshelf', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } },
]);

// Sin el menú de serie de Electron (Archivo, Editar, Ayuda → Electron…) y con el nombre propio en la barra de tareas.
Menu.setApplicationMenu(null);
if (process.platform === 'win32') app.setAppUserModelId('com.boxshelf.app');
// Quita los bordes lisos de una carátula escaneada (blanco, negro o transparente, hasta un 12 % por lado) para la
// miniatura del mosaico. Mira una copia pequeña; si la imagen no tiene bordes, la deja igual.
function trimBorders(img) {
  try {
    const full = img.getSize();
    const sw = Math.min(160, full.width), sm = img.resize({ width: sw, quality: 'good' });
    const { width: w, height: h } = sm.getSize(), px = sm.toBitmap(); // BGRA
    const at = (x, y) => { const i = (y * w + x) * 4; return [px[i + 2], px[i + 1], px[i], px[i + 3]]; };
    const plain = (c) => c[3] < 30 || (c[0] > 228 && c[1] > 228 && c[2] > 228) || (c[0] < 26 && c[1] < 26 && c[2] < 26);
    const lineOk = (get, n) => { let bad = 0; for (let k = 0; k < n; k++) if (!plain(get(k))) bad++; return bad <= n * 0.04; };
    const maxX = Math.floor(w * 0.12), maxY = Math.floor(h * 0.12);
    let l = 0, r = 0, t = 0, b = 0;
    while (l < maxX && lineOk((k) => at(l, k), h)) l++;
    while (r < maxX && lineOk((k) => at(w - 1 - r, k), h)) r++;
    while (t < maxY && lineOk((k) => at(k, t), w)) t++;
    while (b < maxY && lineOk((k) => at(k, h - 1 - b), w)) b++;
    if (!(l || r || t || b)) return img;
    const f = full.width / w;
    const rect = { x: Math.round(l * f), y: Math.round(t * f), width: Math.round(full.width - (l + r) * f), height: Math.round(full.height - (t + b) * f) };
    return rect.width > 20 && rect.height > 20 ? img.crop(rect) : img;
  } catch (e) { return img; }
}

app.whenReady().then(async () => {
  checkDataDirAtStart();
  ensureDataDir();
  const deOtroPC = getNube().alAbrir().catch(() => {}); // 2.29.0: lo que hayas hecho en otro PC, antes de abrir la ventana (3 s como mucho)
  // boxshelf://local/<ruta> sirve archivos locales (portadas, música, fuentes del tema).
  protocol.handle('boxshelf', async (req) => {
    const u = new URL(req.url);
    const file = decodeURIComponent(u.pathname.replace(/^\//, ''));
    const rf = path.resolve(file);
    if (remoteArt.has(rf) && !artFailed.has(rf)) {
      // Un archivo diminuto que no es imagen es un enlace de libretro guardado por una versión anterior: se repite.
      try { const st = fs.statSync(rf); if (st.size < 400 && !isImageBuf(fs.readFileSync(rf))) fs.unlinkSync(rf); } catch (e) { /* no existe */ }
      if (!fs.existsSync(rf)) await fetchArt(rf);
    }
    // ?mini=1: miniatura ligera (para el mosaico del inicio), guardada en Relicario-datos/cache/mini/ para que
    // las siguientes veces salga al momento. Si algo falla, se sirve la imagen normal.
    if (u.searchParams.get('mini')) {
      try {
        const st = fs.statSync(rf);
        const key = require('crypto').createHash('sha1').update('v2|' + rf + '|' + st.size + '|' + st.mtimeMs).digest('hex');
        const dir = path.join(dataDir(), 'cache', 'mini'), out = path.join(dir, key + '.jpg');
        if (!fs.existsSync(out)) {
          const { nativeImage } = require('electron');
          let img = nativeImage.createFromPath(rf);
          if (!img.isEmpty()) {
            img = trimBorders(img);
            fs.mkdirSync(dir, { recursive: true });
            fs.writeFileSync(out, img.resize({ width: 260, quality: 'good' }).toJPEG(82));
          }
        }
        if (fs.existsSync(out)) return new Response(fs.readFileSync(out), { headers: { 'Content-Type': 'image/jpeg', 'Access-Control-Allow-Origin': '*' } });
      } catch (e) { /* se sirve la normal */ }
    }
    const res = await net.fetch(pathToFileURL(file).toString(), { headers: req.headers });
    const headers = new Headers(res.headers);
    headers.set('Access-Control-Allow-Origin', '*'); // la ventana (file://) puede leer fuentes y PDFs
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
  });

  await deOtroPC;
  const cfg = loadConfig();
  const icon = [path.join(process.resourcesPath || '', 'icon.png'), path.join(__dirname, 'build', 'icon.png')].find((f) => { try { return fs.existsSync(f); } catch (e) { return false; } });
  win = new BrowserWindow({
    title: 'Relicario', icon,
    width: 1280, height: 720, backgroundColor: '#000000',
    fullscreen: cfg.fullscreen && !process.env.BOXSHELF_WINDOWED && !process.argv.includes('--ventana'),
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, autoplayPolicy: 'no-user-gesture-required',
      backgroundThrottling: false }, // 2.12.1: que la música siga pasando de canción en segundo plano
  });
  win.webContents.on('did-start-navigation', (d) => { if (d.isMainFrame && !d.isSameDocument) getMovil().ventana(false); }); // se abre o se recarga
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  watchTheme(cfg.theme);
  // Buscar actualizaciones unos segundos después de abrir (sin molestar si no hay red).
  setTimeout(() => { if (loadConfig().autoUpdate !== false) upd.check().catch(() => {}); }, 8000);
  setTimeout(() => catalogs.updateInstalled((t) => sendWin('catalog-progress', t))
    .then((names) => { if (names.length) sendWin('catalogs-updated', names); })
    .then(() => catalogs.addNew((t) => sendWin('catalog-progress', t)))
    .then((r) => { if (r && (r.installed.length || r.available.length)) sendWin('catalogs-new', r); })
    .catch((e) => logLine('Catálogos:', e.message))
    .then(() => igdbAutoCatalogs()), 12000);
});

const upd = require('./updater').setup({ send: (c, d) => { if (win && !win.isDestroyed()) win.webContents.send(c, d); }, log: logLine });
ipcMain.handle('update-check', () => upd.check());

// Catálogos de consolas desde GitHub (ver catalogos.js).
const catalogs = require('./catalogos').createCatalogs({ net, dataDir, log: logLine });
const sendWin = (c, d) => { if (win && !win.isDestroyed()) win.webContents.send(c, d); };
const wrap = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { return { ok: false, error: e.message }; } };
ipcMain.handle('catalogs-list', wrap(async () => ({ ok: true, list: await catalogs.list() })));
ipcMain.handle('catalog-install', wrap((_e, id, lote) => catalogs.install(id, (t) => sendWin('catalog-progress', t), lote)));
ipcMain.handle('catalog-remove', wrap((_e, id) => catalogs.remove(id)));
ipcMain.handle('update-state', () => upd.state());
ipcMain.handle('update-install', () => upd.install());
ipcMain.handle('open-release', () => { const st = upd.state(); shell.openExternal(st.url || `https://github.com/${require('./updater').REPO}/releases/latest`); });

ipcMain.handle('get-state', () => {
  const t0 = Date.now(), library = loadLibrary();
  logLine('Arranque: biblioteca leída en', Date.now() - t0, 'ms ·', library.games.length, 'juegos'); // 2.22.3
  const st = { config: loadConfig(), library, themes: listThemes(), dataDir: dataDir(), libraryDir: libraryDir(), libraryDirs: libraryDirs(), portable: !!process.env.PORTABLE_EXECUTABLE_DIR, version: app.getVersion() };
  if (pendingPhotos.size) setTimeout(downloadPhotos, 3000);
  // 2.22.3: va como texto. Con PS4 y Switch (miles de fichas con mucho arte) pasar el objeto tal cual a la ventana
  // tardaba muchísimo más que leer la biblioteca; un JSON se copia de golpe y se lee enseguida.
  return JSON.stringify(st);
});
// Importar una carpeta de Skraper (ver skraper.js): copia su arte a la biblioteca y actualiza games.json
// (antes guarda una copia en games.json.antes-de-skraper).
// Todas las bibliotecas en bruto (rutas relativas) y una vista unida; cada juego sabe de qué carpeta es (__dir).
function rawLibraries() {
  const libs = [], merged = { platforms: [], games: [] };
  for (const dir of libraryDirs()) {
    const file = path.join(dir, 'games.json'), lib = readJSON(file, null);
    if (!lib) continue;
    lib.games = lib.games || []; lib.platforms = lib.platforms || [];
    libs.push({ dir, file, lib });
    for (const g of lib.games) { Object.defineProperty(g, '__dir', { value: dir, enumerable: false }); merged.games.push(g); }
    for (const p of lib.platforms) if (!merged.platforms.some((x) => x.id === p.id)) merged.platforms.push(p);
  }
  return { libs, merged };
}
// 2.15.10: lo importado se apunta en skraper-importado.json; con { incremental: true } solo entra lo nuevo o cambiado.
ipcMain.handle('import-skraper', async (_e, folder, opts) => {
  if (!folder) return { ok: false, error: 'No has elegido carpeta.' };
  const { libs, merged } = rawLibraries();
  if (!libs.length) return { ok: false, error: 'No encuentro games.json en la biblioteca.' };
  const send = (t) => { if (win && !win.isDestroyed()) win.webContents.send('skraper-progress', t); };
  try {
    const memoFile = path.join(dataDir(), 'skraper-importado.json');
    const state = readJSON(memoFile, {}) || {};
    const incremental = !!(opts && opts.incremental);
    const res = await require('./skraper').importSkraper(folder, merged, libs[0].dir, send, { incremental, state });
    if (res.ok && res.matched && (!incremental || res.changed)) for (const { dir, file, lib } of libs) {
      if (path.resolve(dir) === path.resolve(steam.root(), 'Archivo-biblioteca-steam')) continue; // la de Steam la escribe solo steam.js
      const bak = path.join(dir, 'games.json.antes-de-skraper');
      if (!fs.existsSync(bak)) fs.copyFileSync(file, bak);
      fs.writeFileSync(file + '.tmp', JSON.stringify(lib, null, 1)); fs.renameSync(file + '.tmp', file);
    }
    if (res.ok && res.changed) { try { fs.writeFileSync(memoFile + '.tmp', JSON.stringify(state)); fs.renameSync(memoFile + '.tmp', memoFile); } catch (e) { console.error(e); } }
    return res;
  } catch (e) { console.error(e); return { ok: false, error: e.message }; }
});
// 2.22.2: «Borrar imágenes verdes» sin elegir carpeta: primero pregunta dónde (tu biblioteca de relicario o una carpeta de
// Skraper). En la biblioteca mira el arte de cada biblioteca (media/) y lo bajado de ScreenScraper, manda las verdes a la
// papelera y las quita de games.json (copia antes en games.json.antes-de-verdes) para que no salgan rotas; lo bajado de
// ScreenScraper se olvida y «Descargar de ScreenScraper» lo vuelve a pedir (prueba otra región).
// 2.23.0: consola por consola (Juanjo: todas de golpe era pesadísimo). Sin consola, pregunta dónde y, si es tu biblioteca,
// la ventana abre la lista de consolas (pantalla «verdes», ext/verdes.js) y vuelve a llamar con { platform }.
const greenSteamDir = () => path.resolve(steam.root(), 'Archivo-biblioteca-steam');
function greenRoots(platform) {
  const libs = libraryDirs().filter((d) => path.resolve(d) !== greenSteamDir());
  if (!platform || platform === '*') return [...libs.map((d) => path.join(d, 'media')), ssdl.dir()].filter((d) => fs.existsSync(d));
  const safeP = String(platform).replace(/[^\w.-]/g, '_');
  return [...libs.map((d) => path.join(d, 'media', safeP)), path.join(ssdl.dir(), safeP)].filter((d) => fs.existsSync(d));
}
ipcMain.handle('green-consoles', () => {
  const plats = rawPlatforms(), out = [];
  const ids = new Set();
  for (const r of greenRoots('*')) { try { for (const e of fs.readdirSync(r, { withFileTypes: true })) if (e.isDirectory()) ids.add(e.name); } catch (e) { /* nada */ } }
  for (const p of plats) if (ids.has(p.id)) out.push({ id: p.id, name: p.name, year: p.year || 0 });
  out.sort((a, b) => (+a.year || 9999) - (+b.year || 9999) || String(a.name).localeCompare(String(b.name)));
  return out;
});
ipcMain.handle('library-clean-green', async (_e, opts) => {
  const platform = opts && opts.platform;
  if (!platform) {
  const where = await dialog.showMessageBox(win, { type: 'question', noLink: true, defaultId: 0, cancelId: 2, title: 'Relicario',
    message: '¿Dónde busco las imágenes verdes de ScreenScraper?',
    detail: 'En tu biblioteca de relicario: lo importado de Skraper y lo bajado de ScreenScraper. Se quitan también de las fichas.\n\nEn una carpeta de Skraper: para que Skraper vuelva a bajar solo lo que falta.',
    buttons: ['En mi biblioteca', 'En una carpeta de Skraper…', 'Cancelar'] });
  if (where.response === 1) return { ok: false, skraper: true };
  if (where.response !== 0) return { ok: false, cancel: true };
  return { ok: true, pickConsole: true };
  }
  const send = (t) => { if (win && !win.isDestroyed()) win.webContents.send('skraper-progress', t); };
  const steamDir = greenSteamDir();
  const roots = greenRoots(platform);
  const found = [], byDir = {};
  let scanned = 0;
  try {
    // 3.4.4: el porcentaje cuenta todas las carpetas juntas.
    const S = require('./skraper'), tiempo = creaTiempo(), listas = [];
    send('Buscando imágenes verdes…');
    for (const r of roots) listas.push(await S.imagesIn(r));
    const total = listas.reduce((a, l) => a + l.length, 0);
    for (const [i, r] of roots.entries()) {
      // 2.22.9: dice qué carpeta está mirando y deja en registro.txt lo que ha encontrado en cada una.
      const libOf = platform === '*' ? path.dirname(r) : path.dirname(path.dirname(r));
      const name = path.resolve(r).startsWith(path.resolve(ssdl.dir())) ? 'bajado de ScreenScraper' : (path.basename(libOf).replace(/^(archivo|alejandria|relicario)-biblioteca-?/i, '') || path.basename(libOf)), t0 = Date.now();
      const res = await S.findGreen(r, (p) => send(junta('Buscando imágenes verdes…', tiempo.texto(scanned + p.hechas, total), `${(found.length + p.verdes).toLocaleString('es')} encontradas`, name)), listas[i]);
      logLine(`Borrar verdes: ${r} · ${res.scanned} imágenes, ${res.files.length} verdes, ${res.undecoded || 0} sin poder leer, ${Math.round((Date.now() - t0) / 1000)} s`);
      found.push(...res.files); scanned += res.scanned;
      for (const f of res.files) { const k = path.relative(path.dirname(r), path.dirname(f)); byDir[k] = (byDir[k] || 0) + 1; }
    }
  } catch (e) { console.error(e); return { ok: false, error: e.message }; }
  if (!found.length) return { ok: true, found: 0, trashed: 0, scanned, library: true };
  const n = (x) => x.toLocaleString('es');
  const rows = Object.entries(byDir).sort((a, b) => b[1] - a[1]);
  const detail = rows.slice(0, 14).map(([d, c]) => `${d}: ${n(c)}`).join('\n') + (rows.length > 14 ? `\n… y ${rows.length - 14} carpetas más` : '')
    + `\n\n(Revisadas ${n(scanned)} imágenes de tu biblioteca)\n\nVan a la papelera de Windows y se quitan de las fichas. Si te equivocas, se pueden restaurar desde la papelera (y games.json.antes-de-verdes).`;
  for (;;) {
    const a = await dialog.showMessageBox(win, { type: 'question', noLink: true, defaultId: 0, cancelId: 2, title: 'Relicario',
      message: `¿Mandar a la papelera ${n(found.length)} imágenes verdes de ScreenScraper?`, detail,
      buttons: ['Mandar a la papelera', 'Ver la lista', 'Cancelar'] });
    if (a.response === 1) {
      const txt = path.join(app.getPath('temp'), 'relicario-imagenes-verdes.txt');
      try { fs.writeFileSync(txt, '\ufeff' + found.join('\r\n')); await shell.openPath(txt); } catch (e) { console.error(e); }
      continue;
    }
    if (a.response !== 0) return { ok: false, cancel: true };
    break;
  }
  const gone = new Set();
  let failed = 0, last = 0;
  const tiempo = creaTiempo();
  for (const f of found) {
    try { await shell.trashItem(f); gone.add(path.resolve(f)); } catch (e) { failed++; }
    if (Date.now() - last > 700) { last = Date.now(); send(junta('Mandando a la papelera…', tiempo.texto(gone.size + failed, found.length), `${n(gone.size + failed)} de ${n(found.length)}`)); }
  }
  // Fuera de las fichas: arte, portada y logo que apuntaban a lo borrado (del juego y de cada versión).
  const { libs } = rawLibraries();
  for (const { dir, file, lib } of libs) {
    if (path.resolve(dir) === steamDir) continue;
    const dead = (src) => typeof src === 'string' && src && !/^[a-z]+:/i.test(src) && gone.has(path.resolve(dir, src));
    let changed = false;
    for (const g of lib.games) {
      for (const o of [g, ...(g.versions || [])]) {
        if (Array.isArray(o.art) && o.art.some((a) => a && dead(a.src))) { o.art = o.art.filter((a) => !(a && dead(a.src))); changed = true; }
        for (const k of ['cover', 'logo']) if (dead(o[k])) { o[k] = ''; changed = true; }
        if (Array.isArray(o.screenshots) && o.screenshots.some(dead)) { o.screenshots = o.screenshots.filter((x) => !dead(x)); changed = true; }
      }
      if (!g.cover) { const v = (g.versions || []).find((x) => x.cover); const a = (g.art || []).find((x) => x.type === 'box_front'); if (v || a) { g.cover = v ? v.cover : a.src; changed = true; } }
      for (const v of g.versions || []) if (!v.cover) { const a = (v.art || []).find((x) => x.type === 'box_front'); if (a) { v.cover = a.src; changed = true; } }
    }
    if (!changed) continue;
    const bak = path.join(dir, 'games.json.antes-de-verdes');
    try { if (!fs.existsSync(bak)) fs.copyFileSync(file, bak); fs.writeFileSync(file + '.tmp', JSON.stringify(lib, null, 1)); fs.renameSync(file + '.tmp', file); }
    catch (e) { logLine('Borrar verdes:', e.message); }
  }
  let forgot = 0; try { forgot = ssdl.forget(gone); } catch (e) { logLine('Borrar verdes (ScreenScraper):', e.message); }
  logLine(`Borrar verdes: ${gone.size} a la papelera, ${failed} no se pudieron, ${forgot} de ScreenScraper para volver a pedir`);
  return { ok: true, found: found.length, trashed: gone.size, failed, scanned, library: true };
});
// 2.15.12: borrar las plantillas verdes de ScreenScraper de una carpeta de Skraper, para que al volver a scrapear Skraper
// baje solo lo que falta (se salta lo que ya existe). Cuenta, pregunta y las manda a la papelera de Windows.
ipcMain.handle('skraper-clean-green', async (_e, folder) => {
  if (!folder) return { ok: false, error: 'No has elegido carpeta.' };
  const send = (t) => { if (win && !win.isDestroyed()) win.webContents.send('skraper-progress', t); };
  let res, tiempo = creaTiempo();
  send('Buscando imágenes verdes…');
  try { res = await require('./skraper').findGreen(folder, (p) => send(junta('Buscando imágenes verdes…', tiempo.texto(p.hechas, p.total), `${p.verdes.toLocaleString('es')} encontradas`))); } catch (e) { console.error(e); return { ok: false, error: e.message }; }
  if (!res.files.length) return { ok: true, found: 0, trashed: 0, scanned: res.scanned };
  const n = (x) => x.toLocaleString('es');
  const rows = Object.entries(res.byDir).sort((a, b) => b[1] - a[1]);
  const detail = rows.slice(0, 14).map(([d, c]) => `${d}: ${n(c)}`).join('\n') + (rows.length > 14 ? `\n… y ${rows.length - 14} carpetas más` : '')
    + `\n\n(Revisadas ${n(res.scanned)} imágenes en ${folder})\n\nVan a la papelera de Windows: si te equivocas, se pueden restaurar desde ahí.`;
  for (;;) {
    const a = await dialog.showMessageBox(win, { type: 'question', noLink: true, defaultId: 0, cancelId: 2, title: 'Relicario',
      message: `¿Mandar a la papelera ${n(res.files.length)} imágenes verdes de ScreenScraper?`, detail,
      buttons: ['Mandar a la papelera', 'Ver la lista', 'Cancelar'] });
    if (a.response === 1) {
      const txt = path.join(app.getPath('temp'), 'relicario-imagenes-verdes.txt');
      try { fs.writeFileSync(txt, '\ufeff' + res.files.join('\r\n')); await shell.openPath(txt); } catch (e) { console.error(e); }
      continue;
    }
    if (a.response !== 0) return { ok: false, cancel: true };
    break;
  }
  let trashed = 0, failed = 0, last = 0;
  tiempo = creaTiempo();
  for (const f of res.files) {
    try { await shell.trashItem(f); trashed++; } catch (e) { failed++; }
    if (Date.now() - last > 700) { last = Date.now(); send(junta('Mandando a la papelera…', tiempo.texto(trashed + failed, res.files.length), `${n(trashed + failed)} de ${n(res.files.length)}`)); }
  }
  return { ok: true, found: res.files.length, trashed, failed, scanned: res.scanned };
});
// Elegir la carpeta de la biblioteca: solo vale si tiene games.json. '' vuelve a la búsqueda automática.
ipcMain.handle('set-library-folder', (_e, folder) => {
  if (folder && !hasGames(folder)) {
    let ok = false;
    try { ok = fs.readdirSync(folder).some((n) => /^(archivo|alejandria|relicario)-biblioteca/i.test(n)); } catch (e) { /* nada */ }
    if (!ok) return false;
  }
  const file = path.join(dataDir(), 'config.json');
  const c = readJSON(file, {});
  const lc = c.library || {};
  // Se van sumando: elegir una carpeta ya puesta la quita.
  let folders = [...new Set([...(lc.folders || []), lc.folder].filter(Boolean))];
  let removed = false;
  if (folder) {
    const i = folders.findIndex((f) => path.resolve(f) === path.resolve(folder));
    if (i >= 0) { folders.splice(i, 1); removed = true; } else folders.push(folder);
  } else folders = [];
  c.library = { ...lc, folder: '', folders };
  fs.writeFileSync(file, JSON.stringify(c, null, 2));
  return removed ? 'removed' : true;
});

// ---------- Cuentas (ScreenScraper, IGDB) ----------
// Se guardan en Relicario-datos/cuentas.json. Contraseñas y secretos van cifrados con safeStorage
// (en Windows, DPAPI: solo tu usuario de Windows en este PC puede descifrarlos). La ventana nunca los recibe:
// solo sabe si están puestos. accountsEnv() los da al importador como variables de entorno.
const ACCOUNT_FIELDS = {
  'screenscraper.user': { env: 'SCREENSCRAPER_USER' },
  'screenscraper.password': { env: 'SCREENSCRAPER_PASSWORD', secret: true },
  'screenscraper.devid': { env: 'SCREENSCRAPER_DEVID' },
  'screenscraper.devpassword': { env: 'SCREENSCRAPER_DEVPASSWORD', secret: true },
  'igdb.clientId': { env: 'IGDB_CLIENT_ID' },
  'igdb.clientSecret': { env: 'IGDB_CLIENT_SECRET', secret: true },
  'anthropic.apiKey': { env: 'RELICARIO_CLAUDE_KEY', secret: true },
  'steam.apiKey': { env: 'RELICARIO_STEAM_KEY', secret: true }, // 1.4: tu biblioteca de Steam (steam.js)
  'steam.id': { env: 'RELICARIO_STEAM_ID' }, // asistente de IA (renderer/ext/asistente.js)
  'ra.user': { env: 'RELICARIO_RA_USER' }, // 2.5: RetroAchievements (retro.js)
  'ra.apiKey': { env: 'RELICARIO_RA_KEY', secret: true },
};
const accountsFile = () => path.join(dataDir(), 'cuentas.json');
function readSecret(v) {
  if (!v || typeof v !== 'object') return typeof v === 'string' ? v : '';
  try { return v.enc ? safeStorage.decryptString(Buffer.from(v.enc, 'base64')) : v.plain || ''; } catch (e) { return ''; }
}
function accountsEnv() {
  const a = readJSON(accountsFile(), {}), env = {};
  for (const [k, f] of Object.entries(ACCOUNT_FIELDS)) {
    const v = f.secret ? readSecret(a[k]) : a[k];
    if (v) env[f.env] = String(v);
  }
  return env;
}
// ---------- Steam (1.4): tus juegos de Steam como una consola más ----------
const steam = require('./steam').createSteam({ net, dataDir, log: logLine, version: app.getVersion() });
let steamBusy = null, steamBusyWho = '';
function steamSync() {
  const e = accountsEnv(), who = (e.RELICARIO_STEAM_KEY || '') + '|' + (e.RELICARIO_STEAM_ID || '');
  if (steamBusy && steamBusyWho === who) return steamBusy;
  // Si cambiaste la clave o el perfil mientras sincronizaba, se repite con los nuevos al terminar.
  const before = steamBusy || Promise.resolve();
  const p = before.catch(() => {}).then(() => steam.sync({ key: e.RELICARIO_STEAM_KEY, who: e.RELICARIO_STEAM_ID }, (t) => sendWin('steam-progress', t)))
    .catch((err) => { logLine('Steam:', err.message); return { ok: false, error: err.message }; })
    .finally(() => { if (steamBusy === p) steamBusy = null; });
  steamBusy = p; steamBusyWho = who;
  return p;
}
ipcMain.handle('steam-sync', () => steamSync());
ipcMain.handle('steam-info', () => { const e = accountsEnv(); return { ready: !!(e.RELICARIO_STEAM_KEY && e.RELICARIO_STEAM_ID), ...(steam.info() || {}) }; });
// Al abrir: si hay claves y la última vez fue hace más de 12 h, se pone al día en segundo plano (se ve al volver a abrir).
setTimeout(async () => {
  const e = accountsEnv(), i = steam.info();
  if (!e.RELICARIO_STEAM_KEY || !e.RELICARIO_STEAM_ID || (i && i.who === e.RELICARIO_STEAM_ID && Date.now() - Date.parse(i.synced) < 12 * 3600e3)) return;
  const r = await steamSync();
  if (r && r.ok) sendWin('steam-synced', { ...r, first: !i });
}, 25000);

// ---------- RetroAchievements y Jugar (2.5): retro.js ----------
const retro = require('./retro').createRetro({ net, dataDir, log: logLine, version: app.getVersion(), accounts: () => accountsEnv(), win: () => win });
const escena = require('./juego-escena').createEscena({ win: () => win, vivo: retro.vivo, log: logLine });
const retroGame = (g) => ({ id: String(g && g.id || ''), platform: String(g && g.platform || ''), title: String(g && g.title || ''),
  prefer: String(g && g.prefer || ''), versions: Array.isArray(g && g.versions) ? g.versions.map(String).slice(0, 60) : [] });
ipcMain.handle('retro', async (_e, method, ...a) => {
  try {
    switch (method) {
      case 'ready': return retro.ready();
      case 'index': return await retro.index(a[0]);
      case 'game': return await retro.game(+a[0], !!a[1]);
      case 'profile': return await retro.profile(!!a[0]);
      case 'plan': return retro.plan(retroGame(a[0]));
      case 'launch': {
        if (a[1] !== 'escena') return retro.launch(retroGame(a[0]), ['completa', 'ventana'].includes(a[1]) ? a[1] : '');
        const pl = retro.plan(retroGame(a[0])); if (pl.ok && !/^ra:/.test(pl.emu.id)) return { ok: false, error: `En la consola, de momento, solo con RetroArch (este va con ${pl.emu.name})` };
        const antes = await escena.prepara(), r = retro.launch(retroGame(a[0]), 'escena');
        if (!r.started) return r;
        const ventana = await escena.espera(antes, /retroarch/i);
        return retro.vivo() ? { ...r, ventana } : { ...r, ok: false, error: 'El emulador se ha cerrado nada más abrirse' };
      }
      case 'suelta': return escena.suelta(!!a[0]);
      case 'cierra': return retro.cierra();
      case 'matchRom': { const g = retroGame(a[0]); return await retro.matchRom(g.platform, retro.findRom(g)); }
      case 'owned': return retro.owned((Array.isArray(a[0]) ? a[0] : []).map(retroGame)); // 2.19.9: «Tus juegos»
      case 'overview': return retro.overview(a[0]);
      case 'setEmu': return retro.setEmu(String(a[0]), String(a[1]));
      case 'pick': return await retro.pick(String(a[0]), String(a[1] || ''));
      case 'rescan': return retro.rescan();
      default: return null;
    }
  } catch (e) { return { error: e.message }; }
});

// ---------- Banda sonora (MusicBrainz) y personajes (IGDB) ----------
const ost = require('./ost').createOst({ net, dataDir, version: app.getVersion(), log: logLine });
const gameArg = (g) => ({ id: String(g && g.id || ''), title: String(g && g.title || ''), platform: String(g && g.platform || ''), igdbId: g && g.igdbId || 0 });
ipcMain.handle('ost-find', async (_e, g, refresh) => {
  try { return { ok: true, ...(await ost.find(gameArg(g), { refresh: !!refresh })) }; }
  catch (err) { logLine('Banda sonora:', err.message); return { ok: false, error: err.message, ...ost.links(gameArg(g)) }; }
});
ipcMain.handle('igdb-ready', () => { const e = accountsEnv(); return !!(e.IGDB_CLIENT_ID && e.IGDB_CLIENT_SECRET); });
ipcMain.handle('igdb-scores', async (_e, g) => {
  const e = accountsEnv();
  if (!e.IGDB_CLIENT_ID || !e.IGDB_CLIENT_SECRET) return { ok: false, nokeys: true };
  try { return { ok: true, data: await igdb.scores(gameArg(g)) }; }
  catch (err) { logLine('Notas IGDB:', err.message); return { ok: false, error: err.message }; }
});
// 2.27.0: lista de juegos con nota de 90 o más (categoría del Bingo). Sin claves, nada.
ipcMain.handle('igdb-top90', async () => {
  const e = accountsEnv();
  if (!e.IGDB_CLIENT_ID || !e.IGDB_CLIENT_SECRET) return { ok: false, nokeys: true };
  try { return { ok: true, list: await igdb.top90() }; }
  catch (err) { logLine('Notas de 90 (Bingo):', err.message); return { ok: false, error: err.message }; }
});
// 2.9.2: al guardar una clave de IGDB se olvida lo de antes y se prueban las nuevas (aviso claro si fallan).
ipcMain.handle('igdb-test', async () => {
  igdb.forget();
  const e = accountsEnv();
  if (!e.IGDB_CLIENT_ID || !e.IGDB_CLIENT_SECRET) return { ok: false, nokeys: true };
  try { await igdb.test(); return { ok: true }; }
  catch (err) { logLine('IGDB (probar claves):', err.message); return { ok: false, error: err.message }; }
});
// 2.10.0: edades, ilustraciones oficiales, capturas y tráilers de IGDB (renderer/ext/igdb-extras.js). Sin claves, nada.
ipcMain.handle('igdb-extras', async (_e, g) => {
  const e = accountsEnv();
  if (!e.IGDB_CLIENT_ID || !e.IGDB_CLIENT_SECRET) return { ok: false, nokeys: true };
  try { return { ok: true, data: await igdb.extras(gameArg(g)) }; }
  catch (err) { logLine('Extras IGDB:', err.message); return { ok: false, error: err.message }; }
});
ipcMain.handle('igdb-characters', async (_e, g) => {
  try { return { ok: true, list: await igdb.characters(gameArg(g)) }; }
  catch (err) { logLine('Personajes:', err.message); return { ok: false, error: err.message }; }
});
// ---------- Creadores, estudios y sus fotos (Wikidata y Wikimedia Commons) ----------
const wiki = require('./wiki').createWiki({ net, dataDir, version: app.getVersion(), log: logLine });
const wikiCall = (what, fn) => fn().then((v) => ({ ok: true, v })).catch((err) => { logLine(what + ':', err.message); return { ok: false, error: err.message }; });
ipcMain.handle('wiki-game', (_e, g) => wikiCall('Wikidata (juego)', () => wiki.game({ title: String(g && g.title || ''), year: +(g && g.year) || 0, platform: String(g && g.platform || ''), developer: String(g && g.developer || ''), publisher: String(g && g.publisher || '') })));
ipcMain.handle('wiki-person', (_e, qid) => wikiCall('Wikidata (creador)', () => wiki.person(String(qid || ''))));
ipcMain.handle('wiki-studio', (_e, name) => wikiCall('Wikidata (estudio)', () => wiki.studio(String(name || ''))));
ipcMain.handle('wiki-photo', (_e, qid, file, name) => wikiCall('Foto de creador', async () => { const f = await wiki.photo(String(qid || ''), String(file || ''), String(name || '')); return f ? fileUrl('', f) : ''; }));
// ---------- Música original del juego: colocar lo que bajes (Descargas o arrastrar) ----------
const rips = require('./rips').createRips({ app, dataDir, log: logLine });
const localAlbums = (g) => { const x = { id: g.id, title: g.title, platform: g.platform, versions: [], soundtracks: [] }; attachLocalSoundtracks({ games: [x] }); return x.soundtracks; };
ipcMain.handle('rips-watch', (e, g) => {
  const gg = gameArg(g);
  rips.watch(gg, (r) => { if (!e.sender.isDestroyed()) e.sender.send('rips-imported', { gameId: gg.id, ...r, albums: r.ok ? localAlbums(gg) : [] }); });
  return true;
});
ipcMain.handle('rips-stop', () => { rips.stop(); return true; });
ipcMain.handle('rips-import', async (_e, file, g) => {
  const gg = gameArg(g);
  try { const r = await rips.importFile(String(file), gg); return { ...r, albums: localAlbums(gg) }; }
  catch (err) { return { ok: false, error: err.message }; }
});
// ---------- Papel (guías y revistas) y manuales de ScreenScraper ----------
const papel = require('./papel').createPapel({
  isGreen: (f) => { try { return require('./skraper')._test.isGreenTemplate(f); } catch (e) { return false; } },
  net, dataDir, log: logLine,
  creds: () => { const e = accountsEnv(); return { user: e.SCREENSCRAPER_USER || '', password: e.SCREENSCRAPER_PASSWORD || '', devid: e.SCREENSCRAPER_DEVID || '', devpassword: e.SCREENSCRAPER_DEVPASSWORD || '' }; },
  folders: () => { const c = loadConfig(); return [c.papel && c.papel.folder].filter(Boolean); },
});
const papelGame = (g) => ({ id: String(g && g.id || ''), title: String(g && g.title || ''), platform: String(g && g.platform || ''), ssId: g && g.ssId || '', ed: /^(jp|us|eu)$/.test(g && g.ed) ? g.ed : '', falta: ['back', 'spine'].filter((k) => !(g && Array.isArray(g.falta)) || g.falta.includes(k)) });
ipcMain.handle('papel-find', async (_e, g) => {
  try { const r = await papel.find(papelGame(g)); return { ok: true, ...r, local: r.local.map((f) => ({ ...f, url: fileUrl('', f.file) })) }; }
  catch (err) { return { ok: false, error: err.message }; }
});
ipcMain.handle('papel-open', async (e, id) => {
  try { const f = await papel.openIa(id, (t) => { if (!e.sender.isDestroyed()) e.sender.send('papel-progress', t); }); return { ok: true, url: fileUrl('', f) }; }
  catch (err) { logLine('Papel:', err.message); return { ok: false, error: err.message }; }
});
// 1.1: Revistas de la época (revistas.js). Las pone el usuario en Relicario-datos/revistas/.
const revistas = require('./revistas').createRevistas({ dataDir, fileUrl, log: logLine });
ipcMain.handle('revistas-list', async () => { try { return { ok: true, ...(await revistas.list()) }; } catch (e) { logLine('Revistas:', e.message); return { ok: false, error: e.message, series: [] }; } });
ipcMain.handle('revista-pages', (_e, id) => { try { return { ok: true, pages: revistas.pages(String(id)), sizes: revistas.sizes(String(id)) }; } catch (e) { return { ok: false, error: e.message }; } });
ipcMain.handle('revista-page', (_e, id, i) => { try { return { ok: true, ...revistas.page(String(id), +i || 0) }; } catch (e) { return { ok: false, error: e.message }; } });
ipcMain.handle('revista-cover', (_e, id, dataUrl) => { try { return revistas.saveCover(String(id), dataUrl); } catch (e) { return ''; } });
ipcMain.handle('revistas-open-dir', () => { fs.mkdirSync(revistas.root(), { recursive: true }); return shell.openPath(revistas.root()); });
// 1.18.0: Noticias (noticias.js): RSS de 15 medios y la página entera de una noticia para leerla dentro.
const noticias = require('./noticias');
ipcMain.handle('noticias-list', async (_e, force) => { try { noticias.init(dataDir()); return await noticias.list(!!force); } catch (e) { logLine('Noticias:', e.message); return { ok: false, error: e.message, items: [] }; } });
ipcMain.handle('noticia-article', async (_e, url) => { try { return await noticias.article(String(url || '')); } catch (e) { return { ok: false, error: e.message }; } });
ipcMain.handle('open-external', (_e, url) => { if (/^https:\/\//i.test(String(url))) shell.openExternal(String(url)); });
ipcMain.handle('ss-manual', async (e, g) => {
  try { const f = await papel.manual(papelGame(g), (t) => { if (!e.sender.isDestroyed()) e.sender.send('papel-progress', t); }); return { ok: true, url: fileUrl('', f) }; }
  catch (err) { logLine('Manual:', err.message); return { ok: false, error: err.message }; }
});
ipcMain.handle('ss-box', async (_e, g) => {
  try { const r = await papel.boxArt(papelGame(g)); return { ok: true, back: r.back ? fileUrl('', r.back) : '', spine: r.spine ? fileUrl('', r.spine) : '', eds: r.eds }; }
  catch (err) { logLine('Caja:', err.message); return { ok: false, error: err.message }; }
});
ipcMain.handle('ss-test', async () => {
  const e = accountsEnv();
  if (!e.SCREENSCRAPER_DEVID || !e.SCREENSCRAPER_DEVPASSWORD) return { ok: false, nokeys: true };
  try { return { ok: true, ...(await papel.test()) }; }
  catch (err) { logLine('ScreenScraper (probar claves):', err.message); return { ok: false, error: err.message }; }
});
// ---------- 2.22.0: descargar de ScreenScraper sin Skraper (descargador-ss.js) ----------
// Por lotes, de uno en uno, en segundo plano y reanudable. Lo bajado va a Relicario-datos/screenscraper/ y se añade al
// cargar la biblioteca (games.json no se toca); lo que ya tiene cada juego (Skraper, libretro…) manda.
const ssdl = require('./descargador-ss').createDescargador({
  net, dataDir, log: logLine, ssSystems: require('./papel').SS_SYSTEMS,
  creds: () => { const e = accountsEnv(); return { user: e.SCREENSCRAPER_USER || '', password: e.SCREENSCRAPER_PASSWORD || '', devid: e.SCREENSCRAPER_DEVID || '', devpassword: e.SCREENSCRAPER_DEVPASSWORD || '' }; },
  rawGames: async () => { // 4.10.2: de biblioteca en biblioteca, con un respiro entre medias
    const out = [];
    for (const dir of libraryDirs()) { const lib = readJSON(path.join(dir, 'games.json'), null); if (lib) for (const g of lib.games || []) { Object.defineProperty(g, '__dir', { value: dir, enumerable: false }); out.push(g); } await new Promise((ok) => setImmediate(ok)); }
    return out;
  },
  hasLocal: (g) => { const s = ssdlSeen(), sid = String(g.id).replace(/[^\w.-]/g, '_'); return { box_back: s.cajas.has(sid + '-back.img'), box_spine: s.cajas.has(sid + '-spine.img'), manual: s.manuales.has(sid + '.pdf') }; },
  isGreen: (f) => require('./skraper')._test.isGreenTemplate(f),
  imageSize: (b) => require('./skraper')._test.headerSize(b),
  shrink: shrinkCover,
  store: (n) => readJSON(storeFile(n), null), // 4.14.0: tus juegos van delante en PS4 y Switch (orden-descarga.js)
  fame: (p) => igdb.fame(p), refreshFame: (ps) => igdb.refreshFame(ps),
  send: (s) => sendWin('ssdl-status', s),
});
// 2.26.5: hay portadas de varios MB (PNG enormes) y son miles. Las que pesan y no tienen transparencia pasan a JPEG al
// 90 %, con 1.600 px de lado mayor como mucho (medio mega más o menos). Si algo falla, se queda la original.
function shrinkCover(file) {
  try {
    const size = fs.statSync(file).size; if (size < 300e3) return file;
    const { nativeImage } = require('electron');
    let img = nativeImage.createFromPath(file); if (img.isEmpty()) return file;
    const { width: w, height: h } = img.getSize(), k = 1600 / Math.max(w, h);
    const bmp = img.toBitmap(); // BGRA
    for (const [x, y] of [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1], [w >> 1, 0], [w >> 1, h - 1], [0, h >> 1], [w - 1, h >> 1]]) if (bmp[(y * w + x) * 4 + 3] < 250) return file;
    if (k < 1) img = img.resize({ width: Math.round(w * k), height: Math.round(h * k), quality: 'best' });
    const jpg = img.toJPEG(90); if (!jpg.length || jpg.length >= size) return file;
    const out = file.replace(/\.\w+$/, '.jpg');
    fs.writeFileSync(out + '.tmp', jpg); fs.renameSync(out + '.tmp', out);
    if (out !== file) fs.unlinkSync(file);
    return out;
  } catch (e) { logLine('Portada grande:', e.message); return file; }
}
// 2.22.3: contraportadas, lomos y manuales bajados desde la ficha: una lista de cada carpeta (vale 1 min) en vez de mirar
// archivo por archivo, que con decenas de miles de juegos dejaba relicario congelado al abrir.
let ssdlSeenMemo = null;
function ssdlSeen() {
  if (ssdlSeenMemo && Date.now() - ssdlSeenMemo.t < 60e3) return ssdlSeenMemo;
  const ls = (d) => { try { return new Set(fs.readdirSync(d)); } catch (e) { return new Set(); } };
  return (ssdlSeenMemo = { t: Date.now(), cajas: ls(papel.boxDir()), manuales: ls(path.join(dataDir(), 'manuales')) });
}
function ssdlBetter(g) { try { return ssdl.betterCovers(g, fileUrl); } catch (e) { return null; /* aún no está creado */ } }
function ssdlMerge(g) { try { ssdl.merge(g, fileUrl); } catch (e) { /* aún no está creado */ } }
const ssdlPlatforms = () => { const S = require('./papel').SS_SYSTEMS; return rawPlatforms().filter((p) => S[p.id]); };
ipcMain.handle('ssdl-info', async () => { try { return { ok: true, ...(await ssdl.info()), all: ssdlPlatforms() }; } catch (e) { return { ok: false, error: e.message }; } });
ipcMain.handle('ssdl-start', (_e, opts) => { const k = accountsEnv(); if (!k.SCREENSCRAPER_DEVID || !k.SCREENSCRAPER_DEVPASSWORD) return { ok: false, nokeys: true }; return { ok: true, ...ssdl.start(opts || {}) }; });
ipcMain.handle('ssdl-pause', () => ({ ok: true, ...ssdl.pause() }));
ipcMain.handle('ssdl-config', (_e, opts) => ({ ok: true, ...ssdl.configure(opts || {}) }));
app.on('before-quit', () => { try { ssdl.save(); } catch (e) { /* nada */ } });
setTimeout(() => { try { ssdl.resume(); } catch (e) { logLine('ScreenScraper (descargas):', e.message); } }, 25000); // sigue donde lo dejó
ipcMain.handle('ss-ready', () => { const e = accountsEnv(); return !!(e.SCREENSCRAPER_DEVID && e.SCREENSCRAPER_DEVPASSWORD); });
// ---------- IGDB: completar descripciones, tráilers y carátulas grandes ----------
const igdb = require('./igdb').createIgdb({
  net, readJSON, dataDir, log: logLine,
  creds: () => { const e = accountsEnv(); return { id: e.IGDB_CLIENT_ID || '', secret: e.IGDB_CLIENT_SECRET || '' }; },
});
let igdbBusy = false;
ipcMain.handle('igdb-sync', async (e) => {
  if (igdbBusy) return { ok: false, error: 'Ya se está completando con IGDB.' };
  igdbBusy = true;
  try {
    const prog = (t) => { if (!e.sender.isDestroyed()) e.sender.send('igdb-progress', t); };
    const fresh = await igdb.refreshCatalogs(prog); // PS4, Switch…: juegos nuevos
    const lib = rawLibraries().merged;
    if (!lib.games.length && !fresh.length) return { ok: false, error: 'La biblioteca está vacía.' };
    const r = await igdb.sync(lib, prog);
    r.catalogs = fresh;
    igdb.reset();
    logLine('IGDB:', JSON.stringify(r));
    return r;
  } catch (err) {
    logLine('IGDB falló:', err.message);
    return { ok: false, error: err.message };
  } finally { igdbBusy = false; }
});
// 2.21.0: PS4 y Switch se crean solas desde IGDB (con tus claves) y se rehacen cada semana. Ver igdb.autoCatalogs.
async function igdbAutoCatalogs() {
  if (igdbBusy) return;
  igdbBusy = true;
  try {
    const r = await igdb.autoCatalogs((t) => sendWin('catalog-progress', t));
    if (r.added.length || r.updated.length) logLine('IGDB catálogos:', JSON.stringify(r));
    if (r.added.length) sendWin('catalogs-new', { installed: r.added, available: [] });
    if (r.updated.length) sendWin('catalogs-updated', r.updated);
  } catch (err) { logLine('IGDB catálogos solos:', err.message); }
  finally { igdbBusy = false; }
}
ipcMain.handle('igdb-catalog', async (e, id) => {
  if (igdbBusy) return { ok: false, error: 'IGDB está ocupado; espera a que acabe.' };
  igdbBusy = true;
  try { return await igdb.buildCatalog(id, (t) => { if (!e.sender.isDestroyed()) e.sender.send('igdb-progress', t); }); }
  catch (err) { logLine('IGDB catálogo falló:', err.message); return { ok: false, error: err.message }; }
  finally { igdbBusy = false; }
});
ipcMain.handle('igdb-only', () => Object.entries(igdb.ONLY).map(([id, o]) => ({ id, name: o.name, year: o.year,
  installed: fs.existsSync(path.join(dataDir(), 'catalogos', 'Archivo-biblioteca-' + id, 'games.json')) })));
ipcMain.handle('accounts-get', () => {
  const a = readJSON(accountsFile(), {}), out = {};
  for (const [k, f] of Object.entries(ACCOUNT_FIELDS)) out[k] = f.secret ? !!readSecret(a[k]) : a[k] || '';
  out.encrypted = safeStorage.isEncryptionAvailable();
  return out;
});
function setAccount(key, value) {
  const f = ACCOUNT_FIELDS[key]; if (!f) return false;
  const a = readJSON(accountsFile(), {});
  value = String(value || '').trim();
  if (!value) delete a[key];
  else if (!f.secret) a[key] = value;
  else a[key] = safeStorage.isEncryptionAvailable() ? { enc: safeStorage.encryptString(value).toString('base64') } : { plain: value };
  const tmp = accountsFile() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(a, null, 2)); fs.renameSync(tmp, accountsFile());
  return true;
}
ipcMain.handle('accounts-set', (_e, key, value) => { const r = setAccount(key, value); getNube().cambio(5e3); return r; });
// ---------- Asistente de IA (API de Claude) ----------
// La clave de Juanjo está cifrada en cuentas.json y nunca llega a la ventana: la ventana manda la conversación
// y las herramientas, y aquí se hace la llamada. Opus 5.5 lleva «fallbacks» (si se niega por un filtro, otro modelo
// lo intenta en la misma llamada).
const IA_MODELS = ['claude-opus-5-5', 'claude-haiku-5-5'];
let iaClient = null, iaKey = '';
function claudeClient() {
  const key = readSecret(readJSON(accountsFile(), {})['anthropic.apiKey']);
  if (!key) return null;
  if (key !== iaKey || !iaClient) {
    const A = require('@anthropic-ai/sdk');
    iaClient = new (A.default || A)({ apiKey: key, timeout: 120000, maxRetries: 2 });
    iaKey = key;
  }
  return iaClient;
}
function iaError(err) {
  const st = err && err.status;
  const msg = String((err && err.message) || err || '');
  if (st === 401) return { error: 'clave', message: 'La clave de la API no es válida.' };
  if (st === 403) return { error: 'permiso', message: 'La clave no tiene permiso para este modelo.' };
  if (st === 429) return { error: 'limite', message: 'Demasiadas preguntas seguidas. Espera un momento.' };
  if (st === 400 && /credit|balance|billing/i.test(msg)) return { error: 'saldo', message: 'Tu cuenta de la API no tiene saldo. Añade crédito en console.anthropic.com.' };
  if (st === 529 || st >= 500) return { error: 'servidor', message: 'Los servidores de Claude están ocupados. Prueba en un rato.' };
  if (!st) return { error: 'red', message: 'No hay conexión con la API de Claude.' };
  return { error: 'otro', message: msg.slice(0, 300) };
}
ipcMain.handle('ia-ready', () => !!readSecret(readJSON(accountsFile(), {})['anthropic.apiKey']));
ipcMain.handle('ia-ask', async (_e, req) => {
  const client = claudeClient();
  if (!client) return { ok: false, error: 'sinclave', message: 'Falta la clave de la API de Claude.' };
  const model = IA_MODELS.includes(req && req.model) ? req.model : IA_MODELS[0];
  const params = {
    model, max_tokens: 16000,
    system: [{ type: 'text', text: String(req.system || ''), cache_control: { type: 'ephemeral' } }],
    messages: req.messages, tools: req.tools,
    output_config: { effort: 'low' },
  };
  if (model === 'claude-opus-5-5') { params.betas = ['server-side-fallback-2026-07-01']; params.fallbacks = 'default'; }
  try {
    const r = await client.beta.messages.create(params);
    return { ok: true, content: r.content, stop_reason: r.stop_reason, usage: r.usage, model: r.model };
  } catch (err) {
    logLine('Asistente:', err && err.status, err && err.message);
    return { ok: false, ...iaError(err) };
  }
});
// Probar la clave sin gastar: pedir los datos del modelo.
ipcMain.handle('ia-test', async (_e, model) => {
  const client = claudeClient();
  if (!client) return { ok: false, error: 'sinclave', message: 'Falta la clave.' };
  try { const m = await client.models.retrieve(IA_MODELS.includes(model) ? model : IA_MODELS[0]); return { ok: true, name: m.display_name || m.id }; }
  catch (err) { return { ok: false, ...iaError(err) }; }
});
// Pegar la clave desde el portapapeles (con el mando no se puede escribir una clave tan larga).
ipcMain.handle('ia-key-paste', () => {
  const { clipboard } = require('electron');
  const v = String(clipboard.readText() || '').trim();
  if (!/^sk-ant-[A-Za-z0-9_-]{20,}$/.test(v)) return { ok: false };
  const a = readJSON(accountsFile(), {});
  a['anthropic.apiKey'] = safeStorage.isEncryptionAvailable() ? { enc: safeStorage.encryptString(v).toString('base64') } : { plain: v };
  const tmp = accountsFile() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(a, null, 2)); fs.renameSync(tmp, accountsFile());
  return { ok: true, tail: v.slice(-4) };
});
// Editor de temas: guarda theme.json. Un tema de serie se copia antes a "mi-<tema>" (los de serie se actualizan con la app).
const DEFAULT_THEMES = ['cine', 'orbita', 'provisional'];
ipcMain.handle('save-theme', (_e, name, json) => {
  try {
    const root = path.join(dataDir(), 'themes');
    let target = String(name || '').replace(/[^\w.-]/g, '');
    if (!target || !fs.existsSync(path.join(root, target))) return { ok: false, error: 'No encuentro el tema' };
    if (DEFAULT_THEMES.includes(target)) {
      const dst = 'mi-' + target;
      if (!fs.existsSync(path.join(root, dst))) fs.cpSync(path.join(root, target), path.join(root, dst), { recursive: true, filter: (f) => !/copia-anterior/.test(f) });
      json = { ...json, name: /^Mi /.test(json.name || '') ? json.name : 'Mi ' + (json.name || target) };
      target = dst;
    }
    const f = path.join(root, target, 'theme.json');
    fs.writeFileSync(f + '.tmp', JSON.stringify(json, null, 2)); fs.renameSync(f + '.tmp', f);
    return { ok: true, name: target, title: json.name || target, themes: listThemes() };
  } catch (e) { return { ok: false, error: e.message }; }
});
// Añadir una fuente: se copia a themes/<tema>/fuentes/ (en el tema de serie todavía; al guardar se copia con él).
ipcMain.handle('add-theme-font', async (_e, name) => {
  const r = await dialog.showOpenDialog(win, { title: 'Fuente para el tema', properties: ['openFile'], filters: [{ name: 'Fuentes', extensions: ['ttf', 'otf', 'woff', 'woff2'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  const src = r.filePaths[0], dir = path.join(dataDir(), 'themes', String(name).replace(/[^\w.-]/g, ''), 'fuentes');
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(src, path.join(dir, path.basename(src)));
  const family = path.basename(src, path.extname(src)).replace(/[-_](regular|bold|black|medium|light|italic|semibold|extrabold)$/i, '').replace(/[-_]+/g, ' ').trim();
  return { family, src: 'fuentes/' + path.basename(src) };
});
// Traer los datos de la versión portable (diario, ajustes, temas, música, fotos…) a la instalada.
// Se elige la carpeta donde estaba el .exe portable (o su Relicario-datos). Lo que ya hubiera aquí se guarda aparte.
ipcMain.handle('import-portable', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Carpeta de la versión portable (donde está Relicario-datos, Alejandria-datos o Archivo-datos)', properties: ['openDirectory'] });
  if (r.canceled || !r.filePaths[0]) return { ok: false, cancel: true };
  let src = r.filePaths[0];
  const NAMES = [DATA_NAME, ALEJ_DATA_NAME, PREV_DATA_NAME];
  if (!NAMES.some((n) => path.basename(src).toLowerCase() === n.toLowerCase())) src = NAMES.map((n) => path.join(src, n)).find((d) => fs.existsSync(d)) || path.join(src, DATA_NAME);
  if (!fs.existsSync(src)) return { ok: false, error: 'En esa carpeta no hay ' + NAMES.join(', ') };
  const dst = dataDir();
  if (path.resolve(src) === path.resolve(dst)) return { ok: false, error: 'Es la misma carpeta de datos que ya usas' };
  if (dataMoving) return { ok: false, error: 'Ya se están moviendo los datos' };
  dataMoving = true;
  try {
    // 3.4.4: archivo a archivo, para que relicario no se quede parado y se vea cuánto falta.
    const ida = listFiles(src), copia = fs.existsSync(dst) ? listFiles(dst) : null, peso = (l) => l.reduce((n, f) => n + (f.size || 0), 0);
    const total = peso(ida) + peso(copia || []), tiempo = creaTiempo();
    let done = 0, last = 0;
    const lleva = async (files, de, a) => {
      await fs.promises.mkdir(a, { recursive: true });
      for (const f of files) {
        if (f.dir) { await fs.promises.mkdir(path.join(a, f.rel), { recursive: true }); continue; }
        await fs.promises.copyFile(path.join(de, f.rel), path.join(a, f.rel));
        done += f.size;
        if (Date.now() - last > 700) { last = Date.now(); sendWin('data-dir-progress', junta('Trayendo tus datos…', tiempo.texto(done, total), `${gb(done)} de ${gb(total)}`)); }
      }
    };
    if (copia) await lleva(copia, dst, dst + '-antes-de-traer-' + Date.now());
    await lleva(ida, src, dst);
    // Las bibliotecas junto al .exe portable: se apuntan en Ajustes en lugar de copiarlas (pesan varios GB).
    const c = readJSON(path.join(dst, 'config.json'), {});
    c.library = { ...(c.library || {}), folder: path.dirname(src) };
    fs.writeFileSync(path.join(dst, 'config.json'), JSON.stringify(c, null, 2));
    dataDirCache = null;
    return { ok: true };
  } catch (e) { return { ok: false, error: e.message }; } finally { dataMoving = false; }
});
// 1.12: Ajustes → «Carpeta de mis datos». Elige carpeta, mueve los datos (copia, comprueba y la antigua se
// borra al reiniciar) y relicario se reinicia usando la nueva. Si allí ya hay datos de relicario, se usan tal cual.
let dataMoving = false;
ipcMain.handle('data-dir-info', () => ({ dir: dataDir(), custom: !!readDataPointer().dir && !dataDirFallback, fallback: dataDirFallback, portable: !!process.env.PORTABLE_EXECUTABLE_DIR }));
ipcMain.handle('data-dir-choose', async () => {
  if (process.env.PORTABLE_EXECUTABLE_DIR) return { ok: false, error: 'La versión portable guarda los datos junto al .exe' };
  if (dataMoving) return { ok: false, error: 'Ya se están moviendo los datos' };
  const cur = dataDir();
  const r = await dialog.showOpenDialog(win, { title: 'Elige dónde guardar tus datos de relicario (se creará Relicario-datos dentro)', defaultPath: path.dirname(cur), properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled || !r.filePaths[0]) return { ok: false, cancel: true };
  let dst = r.filePaths[0];
  if (path.basename(dst).toLowerCase() !== DATA_NAME.toLowerCase()) dst = path.join(dst, DATA_NAME);
  const src = path.resolve(cur); dst = path.resolve(dst);
  if (dst.toLowerCase() === src.toLowerCase()) return { ok: false, error: 'Tus datos ya están en esa carpeta' };
  if (dst.toLowerCase().startsWith(src.toLowerCase() + path.sep)) return { ok: false, error: 'No puede ser una carpeta dentro de la de datos' };
  const toDefault = dst.toLowerCase() === path.resolve(defaultDataDir()).toLowerCase();
  const pointer = (extra = {}) => ({ ...readDataPointer(), dir: toDefault ? undefined : dst, ...extra });
  const restart = () => setTimeout(() => { app.relaunch(); app.exit(0); }, 2500);
  // Ya hay datos de relicario allí (otro PC, o el disco cambió de letra): se usan sin copiar nada.
  if (fs.existsSync(path.join(dst, 'config.json'))) {
    const a = await dialog.showMessageBox(win, { type: 'question', noLink: true, defaultId: 0, cancelId: 1, title: 'Relicario',
      message: 'En esa carpeta ya hay datos de relicario', detail: `${dst}\n\nrelicario usará esos datos y se reiniciará. Los de la carpeta actual no se tocan.`,
      buttons: ['Usar esa carpeta', 'Cancelar'] });
    if (a.response !== 0) return { ok: false, cancel: true };
    const p = pointer(); delete p.borrar; writeDataPointer(p);
    restart(); return { ok: true, used: true, dir: dst };
  }
  let files;
  try { files = listFiles(src); } catch (e) { return { ok: false, error: 'No se pudo leer la carpeta actual: ' + e.message }; }
  const total = files.reduce((n, f) => n + (f.size || 0), 0);
  const wasEmpty = (() => { try { return !fs.readdirSync(dst).length; } catch (e) { return true; } })();
  try {
    fs.mkdirSync(dst, { recursive: true });
    const free = (() => { try { const s = fs.statfsSync(dst); return s.bavail * s.bsize; } catch (e) { return Infinity; } })();
    if (free < total + 200 * 1048576) return { ok: false, error: `No cabe: hacen falta ${gb(total)} y en ese disco quedan ${gb(free)}` };
  } catch (e) { return { ok: false, error: 'No se puede escribir ahí: ' + e.message }; }
  const a = await dialog.showMessageBox(win, { type: 'question', noLink: true, defaultId: 0, cancelId: 1, title: 'Relicario',
    message: `¿Mover tus datos (${gb(total)}) a esta carpeta?`,
    detail: `De: ${src}\nA:  ${dst}\n\nSe copian, se comprueba que esté todo y relicario se reinicia usando la carpeta nueva. La carpeta antigua se borra al reiniciar, solo si la copia salió bien.\n\nNo cierres relicario mientras se copia.`,
    buttons: ['Mover mis datos', 'Cancelar'] });
  if (a.response !== 0) { try { if (!fs.readdirSync(dst).length) fs.rmdirSync(dst); } catch (e) { /* nada */ } return { ok: false, cancel: true }; }
  dataMoving = true;
  const send = (t) => { if (win && !win.isDestroyed()) win.webContents.send('data-dir-progress', t); };
  try {
    let done = 0, last = 0;
    const tiempo = creaTiempo();
    for (const f of files) {
      const to = path.join(dst, f.rel);
      if (f.dir) { await fs.promises.mkdir(to, { recursive: true }); continue; }
      await fs.promises.mkdir(path.dirname(to), { recursive: true });
      await fs.promises.copyFile(path.join(src, f.rel), to);
      done += f.size;
      if (Date.now() - last > 700) { last = Date.now(); send(junta('Moviendo tus datos…', tiempo.texto(done, total), `${gb(done)} de ${gb(total)}`)); }
    }
    // Comprobación: mismos archivos y mismos tamaños.
    const bad = files.filter((f) => !f.dir && (() => { try { return fs.statSync(path.join(dst, f.rel)).size !== f.size; } catch (e) { return true; } })());
    if (bad.length) throw new Error(`${bad.length} archivos no se copiaron bien (p. ej. ${bad[0].rel})`);
    // Rutas de Ajustes que apuntaban dentro de la carpeta antigua (música, papel…) → a la nueva.
    const cf = path.join(dst, 'config.json');
    if (fs.existsSync(cf)) {
      const esc = (p) => JSON.stringify(p).slice(1, -1), txt = fs.readFileSync(cf, 'utf8'), out = txt.split(esc(src)).join(esc(dst));
      if (out !== txt) fs.writeFileSync(cf, out);
    }
    writeDataPointer(pointer({ borrar: src }));
    send('Datos movidos. relicario se reinicia…');
    restart();
    return { ok: true, dir: dst, size: gb(total) };
  } catch (e) {
    dataMoving = false;
    if (wasEmpty) { try { fs.rmSync(dst, { recursive: true, force: true }); } catch (e2) { /* nada */ } }
    // Algo falló: se sigue usando la carpeta de siempre y no se borra nada de ella.
    return { ok: false, error: 'No se pudieron mover los datos: ' + e.message + '. Tus datos siguen donde estaban.' };
  }
});
// ---------- 2.24.0: copia de seguridad de lo tuyo (respaldo.js, ext/respaldo.js) ----------
let datosCongelados = false; // al restaurar, lo que la ventana quiera guardar ya no vale (pisaría lo restaurado)
const respaldo = require('./respaldo').createRespaldo({
  dataDir, log: logLine, version: app.getVersion(),
  paused: () => dataDirFallback || dataMoving,
  freeze: (si) => { datosCongelados = si; },
  onChange: (s) => sendWin('respaldo-estado', s),
});
ipcMain.handle('respaldo', async (_e, method, ...a) => {
  const pick = async (title) => { const r = await dialog.showOpenDialog(win, { title, properties: ['openDirectory', 'createDirectory'] }); return r.canceled ? '' : r.filePaths[0] || ''; };
  switch (method) {
    case 'status': return respaldo.status();
    case 'places': return respaldo.places();
    case 'list': return respaldo.list(String(a[0] || ''));
    case 'configure': return respaldo.configure(a[0]);
    case 'setDest': return respaldo.setDest(a[0]);
    case 'elegirDestino': { const d = await pick('Elige dónde guardar las copias de seguridad (se creará Relicario-copias dentro)'); return d ? respaldo.setDest(d) : { cancel: true }; }
    case 'elegirCopias': { const d = await pick('Elige la carpeta donde está Relicario-copias'); return d ? { dir: d } : { cancel: true }; }
    case 'run': return respaldo.run();
    case 'open': { const d = respaldo.openDir(); return d ? shell.openPath(d) : ''; }
    case 'restore': return respaldo.restore(String(a[0] || ''), String(a[1] || ''), () => {
      const exe = process.env.PORTABLE_EXECUTABLE_FILE; // la portable se relanza desde su .exe, no desde la carpeta temporal
      app.relaunch(exe ? { execPath: exe } : undefined);
      app.exit(0); // sin before-quit ni will-quit: nadie escribe encima
    });
    default: return null;
  }
});
app.whenReady().then(() => {
  const t = () => respaldo.tick().catch((e) => logLine('Copia de seguridad:', e.message));
  // Con calma: ni compite con el arranque ni corre prisa.
  setTimeout(() => t().then(() => { const n = respaldo.notice(); if (n) sendWin('respaldo-aviso', n); }), 90e3);
  setInterval(t, 30 * 60e3);
});
app.on('will-quit', () => { try { respaldo.onQuit(); } catch (e) { logLine('Copia de seguridad:', e.message); } });
ipcMain.handle('open-themes-dir', () => shell.openPath(path.join(dataDir(), 'themes')));
ipcMain.handle('load-theme', (_e, name) => { watchTheme(name); return loadTheme(name); });
ipcMain.handle('save-config', (_e, cfg) => {
  if (datosCongelados) return true; // restaurando una copia
  fs.writeFileSync(path.join(dataDir(), 'config.json'), JSON.stringify(cfg, null, 2));
  getNube().cambio(60e3);
  return true;
});
ipcMain.handle('scan-music', (_e, folder) => scanMusic(folder || path.join(dataDir(), 'music')));
// 1.3: pantalla Música. Tus canciones con sus etiquetas (título, artista, álbum) y la carátula que traen dentro.
ipcMain.handle('music-tags', (_e, folder) => {
  try { return require('./musica-tags').tagAll(scanMusic(folder || path.join(dataDir(), 'music')), dataDir()); }
  catch (e) { logLine('Etiquetas de música', e.message); return []; }
});
// 1.5.1: carátula para los juegos de tus canciones que no están en el archivo y no traen carátula (Wikipedia / Steam).
const musicArt = require('./musica-portadas').createMusicArt({ net, dataDir, version: app.getVersion(), log: logLine });
ipcMain.handle('music-cover', async (_e, name) => {
  try { const f = await musicArt.cover(String(name || '')); return f ? 'boxshelf://local/' + encodeURIComponent(f) : ''; }
  catch (e) { logLine('Carátula de música', e.message); return ''; }
});
// Elegir canciones sueltas: se copian a la carpeta de música (la elegida o Relicario-datos/music). Devuelve cuántas.
ipcMain.handle('add-music-files', async (_e, folder) => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'], title: 'Canciones para el menú',
    filters: [{ name: 'Música', extensions: AUDIO_EXT.map((x) => x.slice(1)) }] });
  if (r.canceled || !r.filePaths.length) return 0;
  const dest = folder || path.join(dataDir(), 'music');
  fs.mkdirSync(dest, { recursive: true });
  let n = 0;
  for (const f of r.filePaths) {
    try { const d = path.join(dest, path.basename(f)); if (path.resolve(d) !== path.resolve(f)) fs.copyFileSync(f, d); n++; } catch (e) { logLine('No se pudo copiar', f, e.message); }
  }
  return n;
});
ipcMain.handle('pick-folder', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'] });
  return r.canceled ? '' : r.filePaths[0];
});
ipcMain.handle('open-manual', (_e, file) => {
  if (!file || !fs.existsSync(file)) return false;
  // Electron muestra PDFs de forma nativa; se cierra con Esc o el botón B (ver renderer).
  const w = new BrowserWindow({ parent: win, fullscreen: true, autoHideMenuBar: true, backgroundColor: '#222' });
  w.loadURL(pathToFileURL(file).toString());
  w.webContents.on('before-input-event', (ev, input) => { if (input.key === 'Escape') w.close(); });
  return true;
});
// Datos propios del usuario (diario, notas…): Relicario-datos/usuario/<nombre>.json
const storeFile = (name) => path.join(dataDir(), 'usuario', String(name).replace(/[^\w-]/g, '_') + '.json');
// Archivos del usuario (p. ej. usuario/avatares/): lista de {name, url}. Solo dentro de Relicario-datos/usuario.
// Detector de juegos (Steam, emuladores): vive en detector.js, que mantiene el hilo del diario.
// Si falta o falla, la app sigue funcionando sin él.
let detector = {};
try { detector = require('./detector'); } catch (e) { console.warn('detector.js no disponible:', e.message); }
ipcMain.handle('detector', async (_e, method, ...args) => {
  if (!Object.prototype.hasOwnProperty.call(detector, method) || typeof detector[method] !== 'function') return null;
  try { return await detector[method]({ dataDir: dataDir() }, ...args); } catch (e) { console.error('detector', method, e); return null; }
});
ipcMain.handle('list-user-files', (_e, dir) => {
  const base = path.join(dataDir(), 'usuario');
  const d = path.resolve(base, String(dir || ''));
  if (d !== base && !d.startsWith(base + path.sep)) return [];
  try {
    const ents = fs.readdirSync(d, { withFileTypes: true }), out = new Map();
    for (const f of ents) if (f.isFile() && !f.name.startsWith('.')) out.set(f.name, { name: f.name, url: fileUrl(d, f.name) });
    // 2.15.11 (Juanjo): en usuario/avatares, lo que hay dentro de 1-bronce … 5-rubi cuenta como si estuviera suelto,
    // pero con la rareza de su carpeta (si está en los dos sitios, manda la carpeta).
    if (path.relative(base, d).toLowerCase() === 'avatares') {
      for (const sd of ents) {
        const st = sd.isDirectory() ? rarezaOfDir(sd.name) : 0; if (!st) continue;
        const dd = path.join(d, sd.name);
        try { for (const f of fs.readdirSync(dd, { withFileTypes: true })) if (f.isFile() && !f.name.startsWith('.')) out.set(f.name, { name: f.name, url: fileUrl(dd, f.name), stars: st }); } catch (e) { /* sin permiso */ }
      }
    }
    return [...out.values()];
  } catch (e) { return []; }
});
// 2.15.11: archivos sueltos de usuario/avatares, contando los de las carpetas de rareza: [{ name, dir }]
function avatarLooseFiles(base) {
  const out = [];
  for (const d of fs.readdirSync(base, { withFileTypes: true })) {
    if (d.name.startsWith('.')) continue;
    if (d.isFile()) out.push({ name: d.name, dir: base });
    else if (d.isDirectory() && rarezaOfDir(d.name)) {
      try { for (const f of fs.readdirSync(path.join(base, d.name), { withFileTypes: true })) if (f.isFile() && !f.name.startsWith('.')) out.push({ name: f.name, dir: path.join(base, d.name) }); } catch (e) { /* sin permiso */ }
    }
  }
  return out;
}
// 1.9.0: skins de avatares. Cada subcarpeta de usuario/avatares (p. ej. avatares/knight/) guarda las versiones
// de ese personaje: { knight: { dir: 'knight', files: [{ name, url }, …] } }. Solo imágenes; el resto se ignora.
// 1.9.1: las carpetas de personajes sin logro («Quirrel - Hollow Knight») son avatares que se ganan en los sobres.
// 1.16.0: frases tuyas para los avatares. «Personaje - Juego.txt» (o «link.txt») junto a la imagen, o «frase.txt» dentro
// de la carpeta del personaje. Mandan sobre las que trae la app: { 'zote - hollow knight': 'texto' }.
ipcMain.handle('avatar-frases', () => {
  const base = path.join(dataDir(), 'usuario', 'avatares'), out = {};
  const read = (f) => { try { return fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/)[0].trim().slice(0, 300); } catch (e) { return ''; } };
  try {
    for (const f of avatarLooseFiles(base)) if (/\.txt$/i.test(f.name)) { const t = read(path.join(f.dir, f.name)); if (t) out[f.name.replace(/\.txt$/i, '').toLowerCase()] = t; } // 2.15.11: también en las carpetas de rareza
    for (const d of fs.readdirSync(base, { withFileTypes: true })) {
      if (d.name.startsWith('.') || !d.isDirectory() || rarezaOfDir(d.name)) continue;
      const t = read(path.join(base, d.name, 'frase.txt')); if (t) out[d.name.toLowerCase()] = t;
    }
  } catch (e) { /* aún no hay carpeta */ }
  return out;
});
ipcMain.handle('avatar-skins', () => {
  const base = path.join(dataDir(), 'usuario', 'avatares'), out = {};
  // 2.15.11: carpetas de rareza en avatares\ (solo si la carpeta ya existe)
  try { if (fs.existsSync(base)) for (const r of RAREZA_DIRS) fs.mkdirSync(path.join(base, r), { recursive: true }); } catch (e) { /* da igual */ }
  try {
    const img = (f) => f.isFile() && !f.name.startsWith('.') && /\.(png|jpe?g|webp|gif|avif)$/i.test(f.name);
    for (const d of fs.readdirSync(base, { withFileTypes: true })) {
      if (!d.isDirectory() || d.name.startsWith('.') || rarezaOfDir(d.name)) continue; // 2.15.11: 1-bronce… no son personajes
      const dir = path.join(base, d.name);
      try {
        const ents = fs.readdirSync(dir, { withFileTypes: true }), byName = new Map();
        for (const f of ents) if (img(f)) byName.set(f.name, { name: f.name, url: fileUrl(dir, f.name) });
        // 2.15.11 (Juanjo): skins dentro de 1-bronce … 5-rubi (en la carpeta del personaje) = esa rareza. Es la misma skin
        // esté donde esté (se reconoce por el nombre del archivo).
        for (const sd of ents) {
          const st = sd.isDirectory() ? rarezaOfDir(sd.name) : 0; if (!st) continue;
          const dd = path.join(dir, sd.name);
          try { for (const f of fs.readdirSync(dd, { withFileTypes: true })) if (img(f)) byName.set(f.name, { name: f.name, url: fileUrl(dd, f.name), stars: st }); } catch (e) { /* sin permiso */ }
        }
        const files = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }));
        if (files.length) out[d.name.toLowerCase()] = { dir: d.name, files };
      } catch (e) { /* carpeta sin permiso: se salta */ }
    }
  } catch (e) { /* aún no hay carpeta */ }
  return out;
});
// 1.17.1: sonidito de cada avatar al ponértelo. «link.ogg» o «Quirrel - Hollow Knight.mp3» junto a la imagen, o cualquier
// .ogg/.mp3/.wav/.m4a/.opus dentro de la carpeta del personaje (si hay varios, uno al azar): { 'link': [url, …] }.
ipcMain.handle('avatar-sonidos', () => {
  const base = path.join(dataDir(), 'usuario', 'avatares'), out = {}, re = /\.(ogg|mp3|wav|m4a|opus|flac)$/i;
  const push = (k, u) => { (out[k] = out[k] || []).push(u); };
  try {
    for (const f of avatarLooseFiles(base)) if (re.test(f.name)) push(f.name.replace(re, '').toLowerCase(), fileUrl(f.dir, f.name)); // 2.15.11: también en las carpetas de rareza
    for (const d of fs.readdirSync(base, { withFileTypes: true })) {
      if (d.name.startsWith('.') || rarezaOfDir(d.name)) continue;
      if (d.isDirectory()) {
        try {
          const dir = path.join(base, d.name);
          for (const f of fs.readdirSync(dir, { withFileTypes: true })) if (f.isFile() && !f.name.startsWith('.') && re.test(f.name)) push(d.name.toLowerCase(), fileUrl(dir, f.name));
        } catch (e) { /* carpeta sin permiso */ }
      }
    }
  } catch (e) { /* aún no hay carpeta */ }
  return out;
});
// Abre la carpeta de skins de un personaje (la crea si no está): usuario/avatares/<id>
ipcMain.handle('avatar-skins-open-dir', (_e, id) => {
  const base = path.join(dataDir(), 'usuario', 'avatares');
  // 1.9.1: vale el id de un logro (knight) o el nombre de una carpeta que ya existe («Quirrel - Hollow Knight»).
  const raw = String(id || '');
  let name = raw.toLowerCase().replace(/[^\w-]/g, '');
  try { const hit = fs.readdirSync(base).find((n) => n.toLowerCase() === raw.toLowerCase()); if (hit) name = hit; } catch (e) { /* aún no hay carpeta */ }
  const d = name ? path.join(base, name) : base;
  try {
    fs.mkdirSync(d, { recursive: true });
    // 2.15.11: las carpetas de rareza, para arrastrar ahí avatares (en avatares\) o skins (en la carpeta del personaje)
    for (const r of RAREZA_DIRS) { try { fs.mkdirSync(path.join(d, r), { recursive: true }); } catch (e) { /* da igual */ } }
    return shell.openPath(d);
  } catch (e) { return ''; }
});
ipcMain.handle('store-get', (_e, name) => readJSON(storeFile(name), null));
ipcMain.handle('store-set', (_e, name, data) => {
  if (datosCongelados) return true; // restaurando una copia
  const f = storeFile(name), tmp = f + '.tmp';
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, f);
  if (name !== 'deteccion' && name !== 'bingo-colores' && name !== 'colores') getNube().cambio(name === 'sobres' ? undefined : 60e3); // 2.29.0: al móvil y a tus otros PCs
  return true;
});
// 1.6: cartas especiales de los sobres, con tus imágenes en Relicario-datos/cartas/<carpeta> («Título - Juego.jpg»).
//  escenas: momentos de juegos · personajes (1.6.1): personajes que te gusten.
const CARTAS_LEEME = {
  escenas: `Cartas de escena (relicario)
Pon aquí imágenes (JPG, PNG o WEBP) de momentos de juegos que te gusten. Cada una se convierte en una carta
de «Escena» que puede salir en el sobre del día. Llámalas «Título - Juego», por ejemplo:
  La Llanura de Hyrule - Ocarina of Time.jpg
  Los tres días - Majora's Mask.png
`,
  arte: `Cartas de arte (relicario)
Pon aquí arte de juegos que te guste: pósters, anuncios de revistas (los japoneses molan), páginas de artbook,
ilustraciones oficiales, cartas… (JPG, PNG o WEBP). Cada imagen es una carta de «Arte» que puede salir en el sobre
del día. Mejor en vertical. Llámalas «Título - Juego», por ejemplo:
  Póster japonés - Ocarina of Time.jpg
  Anuncio Dreamcast - Sonic Adventure.png
`,
  animadas: `Cartas animadas (relicario)
Pon aquí GIF animados de juegos, o vídeos cortos MP4 o WEBM (se ven mejor que los GIF; sin sonido y en bucle). Cada uno es una carta «Animada»: son las más raras
de los sobres. En el sobre y en el álbum se ve el GIF moviéndose recortado a carta; al abrirla con A se ve entero,
a pantalla completa. Llámalos «Título - Juego», por ejemplo:
  Link toca la ocarina - Ocarina of Time.gif
  La luna - Majora's Mask.gif
`,
  personajes: `Cartas de personaje (relicario)
Pon aquí imágenes (JPG, PNG o WEBP) de personajes que te gusten. Cada una se convierte en una carta
de «Personaje» que puede salir en el sobre del día. Mejor en vertical. Llámalas «Nombre - Juego», por ejemplo:
  Link - Ocarina of Time.png
  Solaire - Dark Souls.jpg
`,
};
const cartasDir = (kind) => path.join(dataDir(), 'cartas', kind);
// 2.15.4 (Juanjo): la rareza de una carta la decides tú metiéndola en una subcarpeta de su tipo:
//  cartas\arte\1-bronce, 2-plata, 3-oro, 4-amatista, 5-rubi (igual en escenas y personajes). Las que se quedan sueltas
//  en la carpeta del tipo siguen con la rareza de siempre (sale de su nombre). La carta es la MISMA esté donde esté
//  (se reconoce por el nombre del archivo), así que moverla no la duplica ni la quita del álbum.
const RAREZA_DIRS = ['1-bronce', '2-plata', '3-oro', '4-amatista', '5-rubi'];
const RAREZA_LEEME = `
RAREZA (desde la 2.15.4)
Aquí dentro hay cinco carpetas: 1-bronce, 2-plata, 3-oro, 4-amatista y 5-rubi. Arrastra una carta a la carpeta de
la rareza que quieras que tenga y ya está (no le cambies el nombre). Las que dejes sueltas aquí siguen con la
rareza que les toca al azar, como hasta ahora. Moverlas no te quita ni te duplica las cartas que ya tienes.
`;
// «1-bronce», «1 bronce», «bronce», «Rubí»… → 1-5 (si no es carpeta de rareza, 0)
function rarezaOfDir(name) {
  const n = String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const m = /^([1-5])(?:[\s._-]*(?:bronce|plata|oro|amatista|rubi|estrellas?|★+)?)?$/.exec(n);
  if (m) return +m[1];
  const i = ['bronce', 'plata', 'oro', 'amatista', 'rubi'].indexOf(n);
  return i + 1;
}
for (const kind of Object.keys(CARTAS_LEEME)) {
  ipcMain.handle(`${kind}-list`, () => {
    const d = cartasDir(kind);
    try {
      fs.mkdirSync(d, { recursive: true });
      const withRz = kind !== 'animadas'; // las animadas son siempre la rareza máxima (coronita)
      const lee = path.join(d, 'LEEME.txt');
      if (!fs.existsSync(lee) || (withRz && !fs.readFileSync(lee, 'utf8').includes('1-bronce'))) fs.writeFileSync(lee, CARTAS_LEEME[kind] + (withRz ? RAREZA_LEEME : ''));
      if (withRz) for (const r of RAREZA_DIRS) { try { fs.mkdirSync(path.join(d, r), { recursive: true }); } catch (e) { /* sin permiso: da igual */ } }
      const ok = (f) => f.isFile() && (kind === 'animadas' ? /\.(jpe?g|png|webp|gif|avif|mp4|webm|m4v)$/i : /\.(jpe?g|png|webp|gif|avif)$/i).test(f.name); // 2.13.0: las animadas también en vídeo
      const ents = fs.readdirSync(d, { withFileTypes: true });
      const out = new Map(); // por nombre de archivo: si está suelta y también en una carpeta de rareza, cuenta una sola vez
      for (const f of ents) if (ok(f)) out.set(f.name, { name: f.name, url: fileUrl(d, f.name) });
      if (withRz) {
        for (const sd of ents) {
          const st = sd.isDirectory() ? rarezaOfDir(sd.name) : 0; if (!st) continue;
          const dd = path.join(d, sd.name);
          for (const f of fs.readdirSync(dd, { withFileTypes: true })) if (ok(f)) out.set(f.name, { name: f.name, url: fileUrl(dd, f.name), stars: st });
        }
      }
      return [...out.values()];
    } catch (e) { return []; }
  });
  ipcMain.handle(`${kind}-open-dir`, () => { try { fs.mkdirSync(cartasDir(kind), { recursive: true }); return shell.openPath(cartasDir(kind)); } catch (e) { return ''; } });
}
// Cartas con profundidad: cartas\profundidad\<nombre de la carta>\ con fondo.webp, capa1.webp…, p0.png… y datos.json
// (ext/profundidad.js cuenta qué es cada cosa). Una carpeta a medias no cuenta: esa carta sale como siempre.
ipcMain.handle('profundidad-list', () => {
  const d = cartasDir('profundidad'), out = [];
  let ents = []; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return out; }
  for (const c of ents) {
    if (!c.isDirectory()) continue;
    try {
      const dd = path.join(d, c.name), hay = new Set(fs.readdirSync(dd)), j = JSON.parse(fs.readFileSync(path.join(dd, 'datos.json'), 'utf8'));
      const capas = j.capas > 1 ? 2 : 1, n = [...Array(capas).keys()];
      const pide = ['fondo.webp', 'p0.png', ...n.flatMap((i) => [`capa${i + 1}.webp`, `p${i + 1}.png`])];
      if (!pide.every((f) => hay.has(f)) || !(j.foco >= 0) || !(j.fondo > 0)) continue;
      out.push({ name: c.name, capas, foco: +j.foco, fondo: +j.fondo, fondoUrl: fileUrl(dd, 'fondo.webp'),
        capaUrls: n.map((i) => fileUrl(dd, `capa${i + 1}.webp`)), pUrls: [0, ...n.map((i) => i + 1)].map((i) => fileUrl(dd, `p${i}.png`)) });
    } catch (e) { logLine('Cartas con profundidad:', c.name, e.message); }
  }
  return out;
});
// 1.7.0: Vitrina 3D. Modelos que bajas de Sketchfab (u otro sitio) en Relicario-datos/vitrina:
//  · un .glb suelto, «Nombre - Juego.glb»
//  · o una carpeta «Nombre - Juego» con lo que trae el .zip de glTF (scene.gltf, scene.bin, textures/…)
const VITRINA_LEEME = `Vitrina 3D (relicario)
Pon aquí modelos 3D de objetos, personajes o consolas de juegos (por ejemplo los que bajas de Sketchfab).
Llámalos «Nombre - Juego», y la app los relaciona sola con la ficha de su juego:
  Espada Maestra - Ocarina of Time.glb
  Estus - Dark Souls.glb
Vale el formato GLB (un solo archivo, el más cómodo). Si bajas el «glTF» (un .zip), descomprímelo en una
carpeta con ese nombre:  Espada Maestra - Ocarina of Time\\scene.gltf (con su scene.bin y la carpeta textures).
En «Tu setup» salen a su tamaño de verdad. Si relicario no acierta con alguno, pon lo que mide al final del nombre:
  Lámpara rara - Zelda (24 cm).glb
Debajo del nombre sale una descripción corta. Para poner la tuya, deja junto al modelo un .txt que se llame igual:
  Espada Maestra - Ocarina of Time.txt
(si el modelo va en una carpeta, dentro de ella y con el nombre descripcion.txt).
Mira la licencia de cada modelo: muchos son solo para uso personal.
`;
// 4.2.0: la medida del nombre, «… (24 cm)» o «… (1,2 m)», va aparte: así, al ponerla o quitarla, el modelo sigue siendo el mismo (su carta del sobre va por el nombre).
function conMedida(l) {
  const ya = new Set(l.map((m) => m.name));
  for (const m of l) {
    const q = /\s*\(\s*(\d+(?:[.,]\d+)?)\s*(mm|cm|m)\s*\)/i.exec(m.name); if (!q) continue;
    m.cm = parseFloat(q[1].replace(',', '.')) * { mm: 0.1, cm: 1, m: 100 }[q[2].toLowerCase()]; const n = m.name.replace(q[0], '').trim(); if (n && !ya.has(n)) { ya.add(n); m.name = n; }
  }
  return l;
}
const vitrinaDir = () => path.join(dataDir(), 'vitrina');
ipcMain.handle('vitrina-list', () => {
  const d = vitrinaDir();
  try {
    fs.mkdirSync(d, { recursive: true });
    const lee = path.join(d, 'LEEME.txt');
    if (!fs.existsSync(lee)) fs.writeFileSync(lee, VITRINA_LEEME);
    const out = [];
    // 4.5.0: tu descripción de un modelo: «Nombre - Juego.txt» a su lado, o descripcion.txt dentro de su carpeta. Manda sobre la de la app.
    const texto = (f) => { try { return fs.statSync(f).size > 20000 ? '' : fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '').replace(/\s+/g, ' ').trim().replace(/^(.{0,240})\s.{20,}$/, '$1…'); } catch (e) { return ''; } };
    const ents = fs.readdirSync(d, { withFileTypes: true }), txts = new Map(ents.filter((f) => f.isFile() && /\.txt$/i.test(f.name)).map((f) => [f.name.replace(/\.txt$/i, '').toLowerCase(), f.name]));
    for (const f of ents) {
      const full = path.join(d, f.name);
      if (f.isFile() && /\.glb$/i.test(f.name)) { const st = fs.statSync(full); out.push({ name: f.name.replace(/\.glb$/i, ''), url: fileUrl(d, f.name), size: st.size, date: st.mtimeMs }); continue; }
      if (f.isFile() && /\.gltf$/i.test(f.name)) {
        // .gltf suelto: sus archivos (bin, texturas) están en la misma carpeta.
        const files = {};
        for (const x of fs.readdirSync(d, { withFileTypes: true })) if (x.isFile()) files[x.name] = fileUrl(d, x.name);
        out.push({ name: f.name.replace(/\.gltf$/i, ''), url: fileUrl(d, f.name), files, date: fs.statSync(full).mtimeMs });
        continue;
      }
      if (!f.isDirectory()) continue;
      // Carpeta «Nombre - Juego»: el primer .glb o .gltf de dentro (hasta 3 niveles) y todos sus archivos.
      const files = {}; let main = null, size = 0, mtime = 0, count = 0;
      const walk = (dir, rel, depth) => {
        if (depth > 3 || count > 3000) return; // carpetas enormes: no se recorren enteras
        for (const x of fs.readdirSync(dir, { withFileTypes: true })) {
          if (++count > 3000) return;
          const r = rel ? rel + '/' + x.name : x.name, fp = path.join(dir, x.name);
          if (x.isDirectory()) { walk(fp, r, depth + 1); continue; }
          if (!x.isFile()) continue;
          files[r] = fileUrl(dir, x.name);
          try { const st = fs.statSync(fp); mtime = Math.max(mtime, st.mtimeMs); if (!main && /\.(glb|gltf)$/i.test(x.name)) size = st.size; } catch (e) { /* nada */ }
          if (!main && /\.(glb|gltf)$/i.test(x.name)) main = { url: files[r], rel: r };
        }
      };
      try { walk(full, '', 0); } catch (e) { continue; }
      if (!main) continue;
      // Rutas relativas al .gltf (las texturas se nombran desde su carpeta).
      const baseRel = main.rel.includes('/') ? main.rel.slice(0, main.rel.lastIndexOf('/') + 1) : '';
      const rf = {}; for (const [k, v] of Object.entries(files)) rf[baseRel && k.startsWith(baseRel) ? k.slice(baseRel.length) : k] = v;
      out.push({ name: f.name, url: main.url, files: rf, texto: texto(path.join(full, 'descripcion.txt')), size, date: mtime || fs.statSync(full).mtimeMs }); // date: lo último que cambió dentro (para rehacer la miniatura)
    }
    const pon = () => { for (const m of out) { const t = !m.texto && txts.get(m.name.toLowerCase()); if (t) m.texto = texto(path.join(d, t)); } };
    pon(); conMedida(out); pon(); // vale con la medida en el nombre o sin ella
    return out.sort((a, b) => a.name.localeCompare(b.name, 'es'));
  } catch (e) { return []; }
});
ipcMain.handle('vitrina-open-dir', () => { try { fs.mkdirSync(vitrinaDir(), { recursive: true }); return shell.openPath(vitrinaDir()); } catch (e) { return ''; } });
// 4.16.0: las imágenes que pones tú a la recreativa pequeña de Tu setup, en Relicario-datos/recreativas/. Vale una carpeta por máquina
// («Mi juego/lateral.jpg») o todo suelto con el nombre delante («Mi juego - lateral.jpg»).
const RECREATIVAS_LEEME = `Recreativas (relicario)

Aquí van las imágenes para vestir la recreativa pequeña de Tu setup.
Haz una carpeta con el nombre del juego y mete dentro las que tengas:

  lateral      el vinilo de los lados, de frente y entero (más alto que ancho)
  marquesina   el cartel alargado de arriba
  panel        lo que va debajo de la palanca y los botones
  pantalla     una captura

Todas son opcionales: lo que falte se queda liso. Valen .jpg, .png y .webp.
Si cada lado lleva un dibujo, llámalos «lateral izquierdo» y «lateral derecho».

También puedes dejarlas sueltas aquí con el nombre delante: «Mi juego - lateral.jpg».
Cada juego sale como una recreativa más en Tu setup, Decorar, Lámparas y más.
`;
const recreativasDir = () => path.join(dataDir(), 'recreativas');
ipcMain.handle('recreativas-list', () => {
  const d = recreativasDir(), m = new Map();
  const parte = (t) => { const s = t.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim(); if (/^(lateral|side ?art)( (izquierd[oa]|izq|left))$/.test(s)) return 'izquierdo'; if (/^(lateral|side ?art)( (derech[oa]|der|right))$/.test(s)) return 'derecho'; return { lateral: 'lateral', sideart: 'lateral', 'side art': 'lateral', marquesina: 'marquesina', marquee: 'marquesina', panel: 'panel', 'panel de mandos': 'panel', cpo: 'panel', pantalla: 'pantalla', captura: 'pantalla' }[s]; };
  const mete = (juego, p, dir, f) => { const k = juego.toLowerCase(); if (!m.has(k)) m.set(k, { name: juego }); const q = m.get(k); if (!q[p]) q[p] = fileUrl(dir, f); };
  try {
    fs.mkdirSync(d, { recursive: true }); const lee = path.join(d, 'LEEME.txt'); if (!fs.existsSync(lee)) fs.writeFileSync(lee, RECREATIVAS_LEEME);
    const foto = /\.(jpe?g|png|webp)$/i;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) { const s = path.join(d, e.name); for (const f of fs.readdirSync(s)) { if (!foto.test(f)) continue; const b = f.replace(foto, ''), p = parte(b) || parte(b.slice(b.lastIndexOf(' - ') + 3)); if (p) mete(e.name, p, s, f); } continue; }
      if (!e.isFile() || !foto.test(e.name)) continue; const b = e.name.replace(foto, ''), i = b.lastIndexOf(' - '), p = i > 0 && parte(b.slice(i + 3)); if (p) mete(b.slice(0, i).trim(), p, d, e.name);
    }
  } catch (e) { /* sin carpeta, la lisa */ }
  return [...m.values()].sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }));
});
// Extensiones de la interfaz: renderer/ext/*.js y *.css
ipcMain.handle('list-ext', () => {
  const dir = path.join(__dirname, 'renderer', 'ext');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => /\.(js|css)$/.test(f)).sort().map((f) => 'ext/' + f);
});
// Sonidos ambiente propios: Relicario-datos/ambient/*.mp3|ogg|wav…
ipcMain.handle('scan-ambient', () => scanMusic(path.join(dataDir(), 'ambient')));
// 2.16.0: Relax. Tus vídeos de paisajes en Relicario-datos/fondos/ (también en subcarpetas), «Sitio - Juego.mp4».
ipcMain.handle('scan-fondos', () => {
  const dir = path.join(dataDir(), 'fondos'), items = [];
  const walk = (d, depth) => {
    if (depth > 3) return;
    let entries = [];
    try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
    for (const e of entries) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full, depth + 1);
      else if (/\.(mp4|webm|m4v|mov|mkv|ogv)$/i.test(e.name)) items.push({ name: path.basename(e.name, path.extname(e.name)), url: 'boxshelf://local/' + encodeURIComponent(full), dir: d });
      else if (/\.(mp3|ogg|oga|opus|m4a|wav|flac)$/i.test(e.name)) sounds.set(path.join(d, path.basename(e.name, path.extname(e.name))).toLowerCase(), 'boxshelf://local/' + encodeURIComponent(full));
    }
  };
  // 2.20.0: un sonido con el mismo nombre que el vídeo («Sitio - Juego.mp3») suena en bucle aparte y el vídeo va mudo.
  const sounds = new Map();
  try { fs.mkdirSync(dir, { recursive: true }); } catch (e) { /* nada */ }
  walk(dir, 0);
  for (const it of items) { const a = sounds.get(path.join(it.dir, it.name).toLowerCase()); if (a) it.audio = a; delete it.dir; }
  items.sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }));
  return { dir, items };
});
// 0.27: sonidos originales de cada consola, puestos por el usuario en Relicario-datos/sonidos/<consola>/
// (arranque, mover, aceptar, atras .mp3/.wav/.ogg…). No vienen con la app: son de sus dueños.
const SOUND_NAMES = { arranque: 'boot', inicio: 'boot', boot: 'boot', startup: 'boot', mover: 'move', move: 'move',
  aceptar: 'accept', accept: 'accept', atras: 'back', 'atrás': 'back', back: 'back', volver: 'back' };
const SOUND_LEEME = `Sonidos originales de cada consola (relicario)

Pon aquí, en la carpeta de cada consola, los sonidos que quieras. Nombres:
  arranque   suena al entrar en la consola (el logo de la PlayStation, el de la GameCube...)
  mover      al moverte por sus juegos
  aceptar    al elegir
  atras      al volver
En .mp3, .wav, .ogg, .m4a o .flac (por ejemplo ps1/arranque.mp3). El que falte usa el sonido normal de relicario.
También puedes poner el VÍDEO de arranque: arranque.mp4 (o .webm). Se ve en la tele al meter un juego en su consola
(Tus juegos, en la estantería 3D) y, si no hay arranque.mp3, su sonido se usa también en el menú y en el Museo.
Se activan o se quitan en Ajustes > Editor de tema > Sonido > «Sonidos de cada consola».

Carpeta «entrar»: los sonidos que pongas ahí (con cualquier nombre) suenan al pulsar en la pantalla de inicio,
uno al azar cada vez. Si está vacía, suena el de relicario. Se quita en Editor de tema > Sonido > «Sonido al entrar».
Los cambios se ven al volver a abrir relicario.
`;
ipcMain.handle('console-sounds', () => {
  const root = path.join(dataDir(), 'sonidos'), out = {};
  try {
    fs.mkdirSync(root, { recursive: true });
    const leeme = path.join(root, 'LEEME.txt');
    if (!fs.existsSync(leeme) || (/^Sonidos originales/.test(fs.readFileSync(leeme, 'utf8')) && fs.readFileSync(leeme, 'utf8') !== SOUND_LEEME)) fs.writeFileSync(leeme, SOUND_LEEME);
    if (!platformDefaults) platformDefault('snes');
    for (const id of Object.keys(platformDefaults || {})) { const d = path.join(root, id); if (!fs.existsSync(d)) fs.mkdirSync(d); }
    // 1.1.1: sonidos al entrar (pantalla de inicio): los de Relicario-datos/sonidos/entrar/ y los que trae la app.
    const AUDIO = /\.(mp3|wav|ogg|m4a|flac|opus|webm)$/i;
    const enterDir = path.join(root, 'entrar');
    if (!fs.existsSync(enterDir)) fs.mkdirSync(enterDir);
    const mine = fs.readdirSync(enterDir).filter((f) => AUDIO.test(f)).map((f) => fileUrl(enterDir, f));
    const ownDir = path.join(__dirname, 'defaults', 'sonidos-entrar');
    const builtIn = fs.existsSync(ownDir) ? fs.readdirSync(ownDir).filter((f) => AUDIO.test(f)).map((f) => fileUrl(ownDir, f)) : [];
    out._enter = mine.length ? mine : builtIn;
    for (const id of fs.readdirSync(root)) {
      const d = path.join(root, id);
      if (id === 'entrar' || !fs.statSync(d).isDirectory()) continue;
      for (const f of fs.readdirSync(d)) {
        const m = /^(.+)\.(mp3|wav|ogg|m4a|flac|opus|webm)$/i.exec(f);
        const k = m && SOUND_NAMES[m[1].toLowerCase().normalize('NFC')];
        if (k) (out[id] = out[id] || {})[k] = fileUrl(d, f);
        // 3.6.0: vídeo de arranque de la consola, para la tele de «Meter en la consola».
        const v = /^(.+)\.(mp4|webm|m4v)$/i.exec(f);
        if (v && SOUND_NAMES[v[1].toLowerCase().normalize('NFC')] === 'boot') (out[id] = out[id] || {}).video = fileUrl(d, f);
      }
      if (out[id] && out[id].video && !out[id].boot) out[id].boot = out[id].video;
    }
  } catch (e) { logLine('Sonidos de consola:', e.message); }
  return out;
});
// 1.0.1: GIF de la pantalla de inicio. El usuario los pone en Relicario-datos/inicio/ y sale uno al azar en cada arranque.
ipcMain.handle('splash-gifs', () => {
  const root = path.join(dataDir(), 'inicio');
  try {
    fs.mkdirSync(root, { recursive: true });
    const leeme = path.join(root, 'LEEME.txt');
    if (!fs.existsSync(leeme)) fs.writeFileSync(leeme, 'Pon aquí GIF animados (también .webp, .png o .jpg) para la pantalla de inicio de relicario.\r\nEn cada arranque sale uno al azar, a pantalla completa y un poco oscurecido, con el nombre encima.\r\nSe quita en Ajustes → Editor de tema → Animaciones → «Inicio: GIF de la carpeta inicio».\r\n');
    // 2.19.3: file:// para que la ventana lo lea sola del disco mientras aquí se carga el archivo (antes esperaba a eso).
    return fs.readdirSync(root).filter((f) => /\.(gif|webp|png|jpe?g)$/i.test(f)).map((f) => pathToFileURL(path.join(root, f)).href);
  } catch (e) { logLine('GIF de inicio:', e.message); return []; }
});
ipcMain.on('splash-log', (_e, t) => logLine('Inicio:', t)); // 2.19.7
ipcMain.handle('save-screenshot', async (_e, name) => {
  const img = await win.webContents.capturePage();
  const f = path.join(dataDir(), 'usuario', String(name).replace(/[^\w-]/g, '_') + '.png');
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, img.toPNG());
  return f;
});
// Tráiler de YouTube a pantalla completa. Se cierra con Esc o con B del mando.
ipcMain.handle('open-trailer', (_e, url) => new Promise((resolve) => {
  const id = (String(url).match(/(?:youtu\.be\/|[?&]v=|embed\/|shorts\/)([\w-]{11})/) || [])[1];
  if (!id && /^https:\/\/www\.youtube\.com\/results\?/.test(String(url))) {
    // Búsqueda de anuncios en YouTube: dentro de la app, a pantalla completa. B / Esc vuelve.
    const s = new BrowserWindow({ parent: win, fullscreen: true, autoHideMenuBar: true, backgroundColor: '#000' });
    s.loadURL(String(url));
    s.webContents.on('before-input-event', (ev, input) => { if (input.type === 'keyDown' && input.key === 'Escape') s.close(); });
    s.webContents.on('did-finish-load', () => s.webContents.executeJavaScript(`(function(){let was=false;(function poll(){for(const g of navigator.getGamepads()){if(!g)continue;
      const b=g.buttons[1]&&g.buttons[1].pressed;if(b&&!was&&!/[?&]v=/.test(location.href)){window.close();return;}if(b&&!was&&/[?&]v=/.test(location.href)){history.back();}was=b;}requestAnimationFrame(poll)})();})()`).catch(() => {}));
    s.on('closed', () => resolve(true));
    return;
  }
  if (!id) { shell.openExternal(url); return resolve(false); }
  const w = new BrowserWindow({ parent: win, fullscreen: true, autoHideMenuBar: true, backgroundColor: '#000' });
  // YouTube rechaza los vídeos insertados sin página de origen (error 152/153): se manda un Referer.
  // B / Esc vuelve; Y / N abre el vídeo en el navegador por si el dueño no deja verlo insertado.
  const watch = `https://www.youtube.com/watch?v=${id}`;
  const external = () => { shell.openExternal(watch); if (!w.isDestroyed()) w.close(); };
  w.loadURL(`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&playsinline=1`, { httpReferrer: 'https://www.youtube-nocookie.com/' });
  w.webContents.setWindowOpenHandler(({ url: u }) => { shell.openExternal(u); return { action: 'deny' }; });
  w.webContents.on('before-input-event', (ev, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'Escape' || input.key === 'Backspace') w.close();
    else if (input.key.toLowerCase() === 'n' || input.key.toLowerCase() === 'y') external();
  });
  w.webContents.on('console-message', (e) => { if (e && e.message === 'archivo:abrir-fuera') external(); });
  w.webContents.on('did-fail-load', (_e, code, desc, _u, main) => { if (!main || code === -3) return; logLine('Anuncio', id, 'no cargó:', code, desc); external(); });
  w.webContents.on('did-finish-load', () => w.webContents.executeJavaScript(`(function(){
    const h=document.createElement('div');h.textContent='B / Esc: volver · Y / N: abrir en el navegador';
    h.style.cssText='position:fixed;right:16px;top:12px;z-index:99999;font:600 14px sans-serif;color:#fff;background:rgba(0,0,0,.6);padding:6px 12px;border-radius:6px;pointer-events:none;transition:opacity 1s';
    document.documentElement.appendChild(h);setTimeout(()=>h.style.opacity='0',6000);
    let tries=0;const chk=setInterval(()=>{if(document.querySelector('.ytp-error,.ytp-error-content,.ytp-embed-error')){clearInterval(chk);console.log('archivo:abrir-fuera');}if(++tries>20)clearInterval(chk);},500);
    let was={};(function poll(){for(const g of navigator.getGamepads()){if(!g)continue;
      if(g.buttons[1]&&g.buttons[1].pressed){window.close();return;}
      if(g.buttons[3]&&g.buttons[3].pressed&&!was[g.index]){console.log('archivo:abrir-fuera');return;}
      was[g.index]=g.buttons[3]&&g.buttons[3].pressed;}requestAnimationFrame(poll)})();})()`).catch(() => {}));
  w.on('closed', () => resolve(true));
}));
// ---------- Escáner de carátulas con el móvil (1.1, ver escaner.js y android/) ----------
// Solo se enciende si lo activas en Ajustes › Móvil; luego se queda encendido al abrir relicario
// (se apunta en Relicario-datos/usuario/moviles.json, no en config.json).
let escaner = null, rawById = null;
function escanerGames() {
  const { merged } = rawLibraries();
  const names = new Map(merged.platforms.map((p) => [p.id, p.name || p.id]));
  rawById = new Map();
  return merged.games.filter((g) => g && g.id).map((g) => {
    rawById.set(String(g.id), g);
    const covers = [], dir = g.__dir;
    // remote: la portada viene de una URL de los catálogos (ya tiene huella de serie, salvo juegos nuevos)
    const local = (c, key, url) => { if (c && typeof c === 'string' && !/^[a-z]+:/i.test(c)) covers.push({ key, file: path.isAbsolute(c) ? c : fastResolve(dir, c), remote: !!url }); };
    local(g.cover, g.id + '|', g.coverUrl);
    for (const v of g.versions || []) if (v.cover && v.cover !== g.cover) local(v.cover, g.id + '|' + (v.id || ''), v.coverUrl);
    return { id: String(g.id), title: g.title || '', platform: g.platform || '', platformName: names.get(g.platform) || g.platform || '',
      year: g.year || '', region: g.region || '', versions: (g.versions || []).map((v) => ({ id: v.id || '', name: v.name || '', region: v.region || '' })), covers };
  });
}
function escanerDecode(src) {
  const { nativeImage } = require('electron');
  const img = Buffer.isBuffer(src) ? nativeImage.createFromBuffer(src) : nativeImage.createFromPath(src);
  if (img.isEmpty()) return null;
  const { width, height } = img.getSize();
  return { width, height, data: img.toBitmap(), bgra: true };
}
async function escanerThumb(id, vid) {
  const g = rawById && rawById.get(String(id)); if (!g) return null;
  const v = vid ? (g.versions || []).find((x) => x.id === vid) : null;
  const pick = v && v.cover ? v : g, src = pick.cover, url = pick.coverUrl;
  if (!src) return null;
  const file = /^[a-z]+:/i.test(src) ? '' : path.isAbsolute(src) ? src : fastResolve(g.__dir, src);
  if (!file) return null;
  if (!fs.existsSync(file)) {
    if (url && /^https:/i.test(url) && !remoteArt.has(file)) remoteArt.set(file, url);
    if (!remoteArt.has(file) || !(await fetchArt(file))) return null;
  }
  const { nativeImage } = require('electron');
  const img = nativeImage.createFromPath(file);
  return img.isEmpty() ? null : img.resize({ width: 300, quality: 'good' }).toJPEG(82);
}
// Copia ligera para el móvil (1.5, ver copia.js): el móvil se baja una versión pequeña de cada consola.
let copia = null;
const copiaFailed = new Set();
function getCopia() {
  if (copia) return copia;
  const { nativeImage } = require('electron');
  copia = require('./copia').createCopia({
    dataDir, log: logLine,
    source: () => {
      const { libs, merged } = rawLibraries(), entities = new Map();
      for (const { lib } of libs) for (const e of lib.entities || []) if (e && e.id && e.name && !entities.has(e.id)) entities.set(e.id, e.name);
      return { platforms: merged.platforms, games: merged.games, entities };
    },
    // Del disco si está; si no, se baja a memoria (no se guarda: el PC lo bajará a tamaño completo cuando lo mires).
    image: async (dir, src, url) => {
      if (src && typeof src === 'string' && !/^[a-z]+:/i.test(src)) {
        const f = path.isAbsolute(src) ? src : fastResolve(dir || '', src);
        try { return fs.readFileSync(f); } catch (e) { /* no está */ }
      }
      if (!url || !/^https:/i.test(url) || copiaFailed.has(url)) return null;
      await artSlot();
      try { return await fetchArtBuf(url); } catch (e) { copiaFailed.add(url); return null; } finally { artFree(); } // no se reintenta hasta reabrir relicario
    },
    describe: (buf) => { const img = escanerDecode(buf); return img && img.width > 16 && img.height > 16 ? require('./huella').describe(img) : null; },
    resize: (buf, width, quality) => {
      const img = nativeImage.createFromBuffer(buf);
      if (img.isEmpty()) return null;
      const { width: w } = img.getSize();
      return (w > width ? img.resize({ width, quality: 'good' }) : img).toJPEG(quality);
    },
    huellas: (ids) => getEscaner().huellasDe(ids),
    onChange: () => { if (escaner) escaner.changed(); },
  });
  return copia;
}
// 2.27.0: sobres y álbum en el móvil (movil.js). La colección la lleva la ventana (ext/sobres.js): aquí solo se le pregunta.
let movil = null;
function getMovil() {
  if (!movil) movil = require('./movil').createMovil({ log: logLine, origen: (u) => { try { return remoteArt.get(path.resolve(decodeURIComponent(new URL(u).pathname.slice(1)))) || ''; } catch (e) { return ''; } }, enviar: (o) => { if (!win || win.isDestroyed()) return false; sendWin('movil-pide', o); return true; }, ocupado: () => datosCongelados });
  return movil;
}
// 3.2.0: tu música en el móvil (musica-movil.js), por el wifi o por la nube.
let musicaMovil = null;
function getMusicaMovil() {
  if (!musicaMovil) { musicaMovil = require('./musica-movil').createMusicaMovil({ dataDir, movil: getMovil(), log: logLine }); getMovil().conMusica(musicaMovil); }
  return musicaMovil;
}
// Cuánta música hay, sin prepararla: para decirlo antes de subirla.
function musicaInfo() {
  const c = readJSON(path.join(dataDir(), 'config.json'), {}), l = scanMusic((c.music && c.music.folder) || path.join(dataDir(), 'music'));
  let bytes = 0; for (const x of l) { try { bytes += fs.statSync(decodeURIComponent(x.url.replace(/^boxshelf:\/\/local\//, ''))).size; } catch (e) { /* ya no está */ } }
  return { canciones: l.length, bytes };
}
// 2.29.0: la nube (nube.js): lo tuyo en tu móvil y en tus otros PCs, en un repositorio privado de GitHub.
let nube = null;
function getNube() {
  if (nube) return nube;
  const cifra = (v) => (safeStorage.isEncryptionAvailable() ? { enc: safeStorage.encryptString(v).toString('base64') } : { plain: v });
  nube = require('./nube').createNube({ dataDir, movil: getMovil(), musica: getMusicaMovil(), log: logLine, fetch: (...a) => net.fetch(...a), cifra, descifra: readSecret,
    ocupado: () => datosCongelados || dataDirFallback || dataMoving, onChange: () => sendWin('nube-estado', nube.estado()),
    temasDeSerie: () => { try { return fs.readdirSync(path.join(__dirname, 'defaults', 'themes')); } catch (e) { return []; } },
    cuentas: {
      lee: () => { const a = readJSON(accountsFile(), {}), o = {}; for (const [k, f] of Object.entries(ACCOUNT_FIELDS)) { const v = f.secret ? readSecret(a[k]) : a[k]; if (v) o[k] = String(v); } return o; },
      pon: setAccount,
    },
    ventana: {
      // ¿Se puede recargar sin molestar? Nadie toca nada desde hace 2 min y no suena nada.
      libre: () => !!win && !win.isDestroyed() && require('electron').powerMonitor.getSystemIdleTime() > 120 && !win.webContents.isCurrentlyAudible(),
      // Cambia los datos sin que la ventana escriba encima y la recarga. fn devuelve true si ha cambiado algo.
      cambia: async (fn) => {
        await new Promise((r) => { setTimeout(r, 700); }); // lo último que estuviera guardando
        datosCongelados = true;
        try {
          if (!fn()) return false;
          if (win && !win.isDestroyed()) { const hecho = new Promise((r) => { win.webContents.once('did-start-navigation', r); setTimeout(r, 5000); }); win.webContents.reload(); await hecho; }
          return true;
        } finally { datosCongelados = false; }
      },
    } });
  return nube;
}
ipcMain.handle('nube', async (_e, que, ...a) => {
  const n = getNube();
  try {
    if (que === 'entrar') await n.empieza();
    if (que === 'cancelar') n.cancela();
    if (que === 'conectar') return await n.conecta();
    if (que === 'salir') return n.sal();
    if (que === 'sube') n.sube(true);
    if (que === 'contrasena') { const claves = await n.contrasena(a[0], { otra: a[1] === true }); return { ...n.estado(), claves }; }
    if (que === 'sin-contrasena') return n.sinContrasena();
    if (que === 'musica') return n.ponMusica(a[0] === true);
    if (que === 'musica-info') return { ...n.estado(), hay: musicaInfo() };
    if (que === 'copiar') { const c = n.estado().codigo; if (c) require('electron').clipboard.writeText(c.codigo); }
    return n.estado();
  } catch (e) { return { ...n.estado(), error: e.message }; }
});
app.whenReady().then(() => getNube().arranca());
let nubeCerrando = false;
app.on('before-quit', (e) => {
  if (nubeCerrando) return;
  const p = getNube().alCerrar(); if (!p) return;
  nubeCerrando = true; e.preventDefault(); if (win && !win.isDestroyed()) win.hide();
  p.finally(() => app.quit());
});
ipcMain.on('movil-listo', () => getMovil().ventana(true));
ipcMain.on('movil-responde', (_e, id, r) => getMovil().responde(id, r));
function getEscaner() {
  if (escaner) return escaner;
  escaner = require('./escaner').createEscaner({
    copia: getCopia(), movil: getMovil(), musica: getMusicaMovil(),
    dataDir, log: logLine,
    packDirs: () => [path.join(__dirname, 'defaults', 'huellas'), path.join(dataDir(), 'huellas')],
    games: escanerGames, decode: escanerDecode, thumb: escanerThumb,
    signature: () => libraryDirs().map((d) => { try { const st = fs.statSync(path.join(d, 'games.json')); return d + ':' + st.size + ':' + st.mtimeMs; } catch (e) { return d; } }).join('|'),
    onOpen: (o) => {
      if (win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
      sendWin('escaner-abrir', o);
    },
    onChange: (st) => sendWin('escaner-estado', st),
  });
  return escaner;
}
ipcMain.handle('escaner', async (_e, method, ...args) => {
  const esc = getEscaner();
  if (method === 'status') return esc.status();
  if (method === 'start') {
    const st = await esc.start(true); esc.buildIndex(); return st;
  }
  if (method === 'stop') return esc.stop(true);
  if (method === 'new-code') { esc.newCode(); return esc.status(); }
  if (method === 'forget') return esc.forget(String(args[0] || ''));
  if (method === 'library-changed') { esc.invalidate(); return true; }
  return null;
});
app.whenReady().then(() => setTimeout(() => {
  // 2.19.8: el índice de huellas, medio minuto después (no compite con el arranque; si escaneas antes, se hace entonces).
  if (require('./escaner').wasEnabled(dataDir())) getEscaner().start().then(() => setTimeout(() => getEscaner().buildIndex(), 30000)).catch((e) => logLine('Escáner:', e.message));
}, 6000));

ipcMain.handle('open-data-dir', () => shell.openPath(dataDir()));
// 2.2.0: imagen de una tierlist o un top 10 (ext/tierlists.js): JPEG en Relicario-datos/tierlists/ y se enseña en la carpeta.
ipcMain.handle('tierlist-save', (_e, name, dataUrl) => {
  try {
    const m = /^data:image\/jpeg;base64,(.+)$/.exec(String(dataUrl || '')); if (!m) return '';
    const dir = path.join(dataDir(), 'tierlists');
    fs.mkdirSync(dir, { recursive: true });
    const base = String(name || 'tierlist').replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 90) || 'tierlist';
    let f = path.join(dir, base + '.jpg'), n = 2;
    while (fs.existsSync(f)) f = path.join(dir, `${base} (${n++}).jpg`);
    fs.writeFileSync(f, Buffer.from(m[1], 'base64'));
    shell.showItemInFolder(f);
    return f;
  } catch (e) { return ''; }
});
ipcMain.handle('toggle-fullscreen', () => { win.setFullScreen(!win.isFullScreen()); return win.isFullScreen(); });
ipcMain.handle('quit', () => app.quit());

app.on('window-all-closed', () => app.quit());
