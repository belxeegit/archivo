// Archivo — importar una carpeta de Skraper (proceso principal).
// Skraper deja en cada carpeta de consola un gamelist.xml (formato EmulationStation/Recalbox) y subcarpetas de media.
// Cada <game> se empareja por el nombre de su archivo (el nombre No-Intro de la versión) con versions[].name de la
// biblioteca, se copian sus imágenes, manual y vídeo a la biblioteca y se rellenan los datos que falten en games.json.
// Referencia: import_skraper() del importador (boxshelf_import.py).
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { creaTiempo, junta } = require('./renderer/tiempo'); // 3.4.4

const MEDIA_EXT = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.pdf', '.mp4', '.mkv', '.webm'];
// Subcarpeta → tipo de arte (se busca de dentro hacia fuera; gana la primera clave que aparezca en el nombre).
const DIRS = [['box3d', 'box_3d'], ['box-3d', 'box_3d'],
  // 0.28.2: carátula del soporte (la pegatina del cartucho o la serigrafía del disco) y Steam Grid (arte de SteamGridDB)
  ['supporttexture', 'media_label'], ['support-texture', 'media_label'], ['supportlabel', 'media_label'], ['label', 'media_label'],
  ['steamgrid', 'steamgrid'], ['steam-grid', 'steamgrid'], ['grid', 'steamgrid'],
  ['support', 'media'], ['cart', 'media'], ['disc', 'media'], // antes que «texture» (supporttexture)
  ['backcover', 'box_back'], ['back', 'box_back'],
  ['side', 'box_spine'], ['spine', 'box_spine'], ['lomo', 'box_spine'], // 0.27.1: «box2dside» de Skraper es el lomo, no la portada
  ['texture', 'box_full'], ['box2d', 'box_front'], ['box-2d', 'box_front'], ['cover', 'box_front'],
  ['box', 'box_front'], ['wheel', 'logo'], ['logo', 'logo'], ['marquee', 'logo'],
  ['titlescreen', 'title_screen'], ['title', 'title_screen'], ['screenshot', 'screenshot'],
  ['snap', 'screenshot'], ['fanart', 'fanart'], ['manual', 'manual'], ['video', 'video'],
  ['map', 'map'], ['image', 'screenshot'],
  ['thumbnail', 'box_front']];
const TAGS = { image: 'screenshot', thumbnail: 'box_front', marquee: 'logo', video: 'video', manual: 'manual', map: 'map',
  fanart: 'fanart', boxart: 'box_front', wheel: 'logo', titleshot: 'title_screen' };
// Nombre de carpeta de Skraper/Recalbox → id de consola de la biblioteca.
const ALIAS = { sfc: 'snes', superfamicom: 'snes', supernintendo: 'snes', snes: 'snes', n64: 'n64', nintendo64: 'n64',
  nes: 'nes', famicom: 'nes', fc: 'nes', megadrive: 'md', genesis: 'md', md: 'md', psx: 'ps1', ps1: 'ps1', playstation: 'ps1',
  gb: 'gb', gameboy: 'gb', gbc: 'gbc', gba: 'gba', gameboyadvance: 'gba', ps2: 'ps2', playstation2: 'ps2', gamecube: 'gc', gc: 'gc', ngc: 'gc',
  dreamcast: 'dc', dc: 'dc', wii: 'wii', nds: 'nds', ds: 'nds', '3ds': '3ds', n3ds: '3ds', ps3: 'ps3', playstation3: 'ps3',
  xbox360: 'x360', x360: 'x360', ps4: 'ps4', switch: 'switch' };

const norm = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const decode = (s) => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_m, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&amp;/g, '&').trim();
const tagAll = (xml, tag) => [...xml.matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'g'))].map((m) => decode(m[1]));
const tag1 = (xml, tag) => tagAll(xml, tag)[0] || '';
const kindOf = (rel) => {
  const parts = rel.split(/[\\/]/).slice(0, -1).map((p) => p.toLowerCase()).reverse();
  for (const part of parts) for (const [k, kind] of DIRS) if (part.includes(k)) return kind;
  return null;
};

const SUFFIX = { image: 'screenshot', thumb: 'box_front', thumbnail: 'box_front', marquee: 'logo', wheel: 'logo', video: 'video',
  manual: 'manual', map: 'map', fanart: 'fanart', box: 'box_front', box2d: 'box_front', box3d: 'box_3d', screenshot: 'screenshot',
  snap: 'screenshot', title: 'title_screen', titlescreen: 'title_screen',
  back: 'box_back', backcover: 'box_back', side: 'box_spine', spine: 'box_spine', texture: 'box_full', boxtexture: 'box_full',
  support: 'media', supporttexture: 'media_label', label: 'media_label', steamgrid: 'steamgrid', grid: 'steamgrid',
  // 0.28.7: los nombres que pone Skraper cuando lo guarda todo en una carpeta («Juego-box2dback.png»…)
  boxback: 'box_back', box2dback: 'box_back', boxside: 'box_spine', box2dside: 'box_spine', boxspine: 'box_spine',
  boxfront: 'box_front', box2dfront: 'box_front', boxart: 'box_front', box3d: 'box_3d', supporttexture2: 'media_label',
  supportlabel: 'media_label', cartridge: 'media', cart: 'media', disc: 'media', disk: 'media', titleshot: 'title_screen',
  wheelcarbon: 'logo', wheelsteel: 'logo', screenmarquee: 'logo' };
// El sufijo solo cuenta si el archivo se llama como el juego MÁS el sufijo («Juego-box2dback»): así un juego que se
// llame «… Grid» o «… Back» no se confunde.
const kindOfName = (f, stem) => {
  const fs0 = path.basename(f, path.extname(f));
  if (stem != null && norm(fs0) === norm(stem)) return null;
  const m = fs0.match(/[-_ ]([a-z0-9]+)$/i); return (m && SUFFIX[m[1].toLowerCase()]) || null;
};

// 0.28.8: en una carpeta genérica de cajas («boxes») van juntas la portada plana y la caja 3D de Skraper. La 3D es un
// PNG con fondo transparente: si las cuatro esquinas son transparentes, es la caja 3D.
function isRender3d(f) {
  try {
    const { nativeImage } = require('electron');
    const img = nativeImage.createFromPath(f); const { width: w, height: h } = img.getSize();
    if (!w || !h) return false;
    const bmp = img.toBitmap(); // BGRA
    const a = (x, y) => bmp[(y * w + x) * 4 + 3];
    return [a(1, 1), a(w - 2, 1), a(1, h - 2), a(w - 2, h - 2)].every((v) => v < 16);
  } catch (e) { return false; }
}
// 1.5.2: algunas imágenes de ScreenScraper son una plantilla verde (croma) sin arte (Pac-Man Collection de GBA salía
// con la caja verde fosforito). Si casi toda la imagen (80 %) es verde croma puro, no se importa.
const chromaSeen = new Map();
function isChroma(f) {
  if (chromaSeen.has(f)) return chromaSeen.get(f);
  let out = false;
  try {
    const { nativeImage } = require('electron');
    const img = nativeImage.createFromPath(f).resize({ width: 48, height: 48 });
    const bmp = img.toBitmap(); // BGRA
    let green = 0, seen = 0;
    for (let i = 0; i < bmp.length; i += 4) {
      if (bmp[i + 3] < 128) continue; // transparente: no cuenta
      seen++;
      if (bmp[i + 1] > 200 && bmp[i] < 60 && bmp[i + 2] < 60) green++;
    }
    out = seen > 0 && green / seen > 0.8;
  } catch (e) { out = false; }
  chromaSeen.set(f, out);
  return out;
}
// 2.15.12: «plantilla verde» de ScreenScraper (lo que manda cuando no tiene esa imagen; muy común en box2dback de DS y
// PS2). Es más tolerante que isChroma (el JPEG la ensucia y alguna lleva letras), como la del visor 3D (2.15.7): verde
// intenso en más del 70 % de la imagen. Las plantillas suelen ser idénticas, así que se recuerda por tamaño + md5.
const greenByHash = new Map();
// Ancho y alto de un PNG, JPEG, GIF o WebP leyendo solo la cabecera (null si no se sabe).
function headerSize(b) {
  try {
    if (b[0] === 0x89 && b.toString('latin1', 1, 4) === 'PNG') return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
    if (b.toString('latin1', 0, 3) === 'GIF') return { w: b.readUInt16LE(6), h: b.readUInt16LE(8) };
    if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') {
      const t = b.toString('latin1', 12, 16);
      if (t === 'VP8X') return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
      if (t === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
      if (t === 'VP8L') { const n = b.readUInt32LE(21); return { w: 1 + (n & 0x3fff), h: 1 + ((n >> 14) & 0x3fff) }; }
      return null;
    }
    if (b[0] === 0xff && b[1] === 0xd8) {
      for (let i = 2; i < b.length - 9;) {
        if (b[i] !== 0xff) { i++; continue; }
        const m = b[i + 1];
        if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
        if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
        i += 2 + b.readUInt16BE(i + 2);
      }
    }
  } catch (e) { /* no se sabe */ }
  return null;
}
let undecoded = 0; // 2.22.9: imágenes que no se pudieron leer (van al registro)
const GREEN_MAX = 8e6; // 2.22.7: las plantillas verdes son pequeñas; no se descodifica lo enorme
function isGreenTemplate(f) {
  try { return fs.statSync(f).size <= GREEN_MAX && isGreenBuf(f, fs.readFileSync(f)); } catch (e) { return false; }
}
// Lee la imagen sin parar la app (el disco puede ir lento). Devuelve { key, buf }: sin buf no hace falta mirarla. key cambia si
// cambia el archivo; known(key) dice si ya se miró otra vez y no era verde.
async function greenRead(f, known) {
  const { size, mtimeMs } = await fsp.stat(f), key = `${f}|${size}|${mtimeMs}`;
  if (known(key) || size > GREEN_MAX) return { key };
  if (size <= GREEN_HEAVY) return { key, buf: await fsp.readFile(f) };
  // De las que pesan solo se miran las apaisadas (ver isGreenBuf): con la cabecera basta para descartar el resto.
  const h = await fsp.open(f);
  try {
    const head = Buffer.alloc(65536), { bytesRead } = await h.read(head, 0, head.length, 0), d = headerSize(head.subarray(0, bytesRead));
    return d && !isWide(d) ? { key } : { key, buf: await h.readFile() };
  } finally { await h.close(); }
}
const GREEN_HEAVY = 250e3, isWide = (d) => d.w > d.h * 1.2;
function isGreenBuf(f, buf) {
  let key = '';
  try {
    const size = buf.length;
    // 2.22.9: descodificar cada imagen grande costaba ~0,1 s (con decenas de miles parecía colgado). Una imagen casi toda
    // verde liso pesa muy poco, así que lo que pesa más de 250 KB solo se mira si es apaisado (caja desplegada con media
    // caja verde); el tamaño en píxeles se lee de la cabecera, sin descodificar.
    if (size > GREEN_HEAVY) { const d = headerSize(buf); if (d && !isWide(d)) return false; }
    key = buf.length + ':' + require('crypto').createHash('md5').update(buf).digest('hex');
    if (greenByHash.has(key)) return greenByHash.get(key);
  } catch (e) { return false; }
  let out = false;
  try {
    const { nativeImage } = require('electron');
    let img = nativeImage.createFromPath(f);
    if (img.isEmpty()) img = nativeImage.createFromBuffer(buf); // 2.22.9: por si la extensión engaña
    if (img.isEmpty()) undecoded++;
    if (!img.isEmpty()) {
      const bmp = img.resize({ width: 40, height: 40 }).toBitmap(); // BGRA
      // 2.22.9: también por mitades. En las cajas desplegadas (box_full, más anchas que altas) ScreenScraper pone
      // verde solo la mitad de la contraportada y la portada de verdad al lado (Juanjo: miles en DS).
      const { width: w0, height: h0 } = img.getSize(), wide = w0 > h0 * 1.2;
      const side = [[0, 0], [0, 0]]; // [verdes, vistos] de la mitad izquierda y de la derecha
      for (let i = 0; i < bmp.length; i += 4) {
        if (bmp[i + 3] < 128) continue;
        const half = ((i / 4) % 40) < 20 ? 0 : 1;
        side[half][1]++;
        const b = bmp[i], g = bmp[i + 1], r = bmp[i + 2];
        if (g > 170 && r < 100 && b < 100 && g - Math.max(r, b) > 100) side[half][0]++;
      }
      const green = side[0][0] + side[1][0], seen = side[0][1] + side[1][1];
      out = (seen > 0 && green / seen > 0.7) || (wide && side.some(([gr, se]) => se > 0 && gr / se > 0.8));
    }
  } catch (e) { out = false; }
  greenByHash.set(key, out);
  return out;
}
// Busca las plantillas verdes entre files (ver imagesIn) y avisa de cada una con onGreen (se la espera) nada más verla.
// progress(i, f) dice por cuál va; se llama antes de cada imagen. stop() a true la para. known/onClean: las que ya se miraron
// otra vez. Una imagen que el disco no acaba de leer se salta (onStuck) para que no lo pare todo.
// Devuelve { scanned, green, undecoded, unread }.
const imagesIn = async (root) => (await walk(root)).filter((f) => isImage(path.extname(f).toLowerCase()));
const GREEN_AHEAD = 6; // imágenes que se van leyendo del disco por adelantado
async function findGreen(files, { onGreen, onClean = () => {}, onStuck = () => {}, known = () => false, progress = () => {}, stop = () => false, readLimit = 20e3 } = {}) {
  undecoded = 0;
  const ahead = [];
  let i = 0, green = 0, unread = 0, breath = Date.now();
  const read = (f) => greenRead(f, known).catch((e) => ({ error: e }));
  for (; i < files.length && !stop(); i++) {
    const f = files[i];
    progress(i, f);
    while (ahead.length < GREEN_AHEAD && i + ahead.length < files.length) ahead.push(read(files[i + ahead.length]));
    const r = await withLimit(ahead.shift(), readLimit);
    if (r === LATE) { unread++; onStuck(f); } else if (r.error) unread++;
    else if (r.buf && isGreenBuf(f, r.buf)) { green++; await onGreen(f); } else onClean(r.key);
    // 2.22.7: suelta la app cada pocos ms: con miles de imágenes relicario dejaba de responder.
    if (Date.now() - breath > 12) { await new Promise((r2) => setTimeout(r2, 4)); breath = Date.now(); }
  }
  const bad = undecoded; undecoded = 0;
  return { scanned: i, green, undecoded: bad, unread };
}
// Lo que dé la promesa, o LATE si tarda más de ms (lo que hubiera en marcha sigue, pero ya no se espera).
const LATE = Symbol('tarde');
function withLimit(promise, ms) {
  let t;
  return Promise.race([promise, new Promise((r) => { t = setTimeout(r, ms, LATE); })]).finally(() => clearTimeout(t));
}
const isImage = (ext) => ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext);
async function walk(dir, out = []) {
  let ents = [];
  try { ents = await fsp.readdir(dir, { withFileTypes: true }); } catch (e) { return out; }
  for (const e of ents) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) await walk(f, out);
    else if (MEDIA_EXT.includes(path.extname(e.name).toLowerCase())) out.push(f);
  }
  return out;
}

// Carpetas de consola: las que tienen gamelist.xml o se llaman como una consola (snes, n64…), buscando hasta tres
// niveles por debajo de la elegida (vale Archivo-skraper/, Archivo-skraper/roms/ o share/roms/). Si no hay ninguna,
// la propia carpeta elegida.
function findBases(root, known) {
  const out = [];
  const visit = (d, depth) => {
    const name = norm(path.basename(d));
    if (fs.existsSync(path.join(d, 'gamelist.xml')) || ALIAS[name] || known.has(name)) { out.push(d); return; }
    if (depth >= 3) return;
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
    for (const e of ents) if (e.isDirectory() && !/^(media|images|videos|manuals)$/i.test(e.name)) visit(path.join(d, e.name), depth + 1);
  };
  visit(root, 0);
  return out.length ? out : [root];
}

// Importa. lib = games.json ya leído (rutas relativas), libDir = carpeta de la biblioteca. progress(texto) informa.
// Con gamelist.xml se usan sus datos y rutas; sin él (Skraper puede bajar solo imágenes) se empareja cada archivo
// de media por su nombre, que es el de la ROM.
// 2.15.10: opts.state = lo que se importó la última vez (main.js lo guarda en Relicario-datos/skraper-importado.json):
// por cada juego, una «huella» de su entrada del gamelist y de la fecha y el tamaño de sus archivos. Con
// opts.incremental («Importar solo lo nuevo»), los juegos con la misma huella se saltan enteros, y los archivos que ya
// están copiados en la biblioteca con el mismo tamaño no se vuelven a leer ni comprobar (lo lento era eso).
async function importSkraper(root, lib, libDir, progress = () => {}, opts = {}) {
  chromaSeen.clear(); // la caché solo vale para esta importación
  const memo = opts.state || null, inc = !!opts.incremental;
  let unchanged = 0, changed = 0;
  // Índice de versiones por consola: nombre normalizado → [juego, versión].
  const byPlat = new Map();
  // 2.21.1: los juegos de PS4 y Switch (catálogo de IGDB) no traen versiones: se emparejan por su título y, si Skraper
  // los reconoce, se les crea una versión con ese nombre para guardar ahí su arte, como en el resto de consolas.
  for (const g of lib.games) for (const v of (g.versions && g.versions.length ? g.versions : /^igdb-/.test(String(g.id)) ? [{ name: g.title }] : [])) {
    if (!byPlat.has(g.platform)) byPlat.set(g.platform, new Map());
    // 1.1.5: el mismo juego puede estar en dos bibliotecas (p. ej. la del zip y el catálogo bajado de GitHub). Antes
    // solo se rellenaba una copia y a veces no era la que enseña la app; ahora se rellenan todas.
    const m = byPlat.get(g.platform), k = norm(v.name);
    (m.get(k) || m.set(k, []).get(k)).push([g, v]);
  }
  const all = new Map(); for (const m of byPlat.values()) for (const [k, x] of m) if (!all.has(k)) all.set(k, x);
  const bases = findBases(root, new Set(byPlat.keys()));
  let matched = 0, files = 0, seenGames = 0;
  const unmatched = [];
  const seen = new Set();
  // 3.4.4: para el porcentaje, cuántos juegos habrá en cada carpeta: los del gamelist o, sin él, los nombres distintos de
  // sus archivos. Al llegar a cada una se cambia por los que hay de verdad.
  const n = (x) => x.toLocaleString('es'), tiempo = creaTiempo(), cuantos = [];
  progress('Mirando qué hay en la carpeta…');
  for (const base of bases) {
    let c = 0;
    try { c = ((await fsp.readFile(path.join(base, 'gamelist.xml'), 'utf8')).match(/<game[\s>]/g) || []).length; } catch (e) { /* sin gamelist */ }
    cuantos.push(c || new Set((await walk(base)).map((f) => norm(path.basename(f, path.extname(f))))).size);
  }
  let antes = 0, last = Date.now();
  const perBase = []; // 1.1.5: cuántos juegos reconoce en cada carpeta de consola, para el aviso final
  for (const [bi, base] of bases.entries()) {
    const baseSeen = new Set();
    const plat = ALIAS[norm(path.basename(base))] || (byPlat.has(norm(path.basename(base))) ? norm(path.basename(base)) : null);
    const index = (plat && byPlat.get(plat)) || all;
    progress(`Leyendo ${path.basename(base)}…`);
    let xml = '';
    try { xml = await fsp.readFile(path.join(base, 'gamelist.xml'), 'utf8'); } catch (e) { /* sin gamelist */ }
    const byStem = new Map();
    for (const f of await walk(base)) {
      // 0.28.8: si dos imágenes caen en la misma carpeta con el mismo nombre, Skraper le añade a una un código largo
      // («Juego (Europe) 7F7FB7E2091C76A67050268495….png»); se quita para saber de qué juego es.
      const k = norm(path.basename(f, path.extname(f)).replace(/\s+[0-9a-f]{16,}$/i, ''));
      (byStem.get(k) || byStem.set(k, []).get(k)).push(f);
    }
    const entries = (xml.match(/<game[\s>][\s\S]*?<\/game>/g) || []).map((gx) => {
      const p = tag1(gx, 'path').replace(/\\/g, '/');
      return { gx, stem: path.basename(p, path.extname(p)) };
    });
    const inList = new Set(entries.map((e) => norm(e.stem)));
    // Archivos de media sin entrada en el gamelist: un "juego" por nombre (quitando sufijos tipo "-image").
    for (const [k, fl] of byStem) {
      if (inList.has(k)) continue;
      const stem = path.basename(fl[0], path.extname(fl[0])).replace(/\s+[0-9a-f]{16,}$/i, '');
      if (index.has(k)) { entries.push({ gx: '', stem }); inList.add(k); continue; }
      const base2 = stem.replace(/[-_ ](image|thumb|thumbnail|marquee|video|manual|map|fanart|box\w*|wheel\w*|screenshot|snap|title\w*|support\w*|cart\w*|disc|disk|label|steamgrid|grid|mix\w*|back\w*|side|spine|texture)$/i, '');
      const k2 = norm(base2);
      if (k2 === k || !index.has(k2)) continue;
      const e = entries.find((x) => (x.key || norm(x.stem)) === k2);
      if (e) (e.extra = e.extra || []).push(...fl);
      else { entries.push({ gx: '', stem: base2, key: k2, extra: [...fl] }); inList.add(k2); }
    }
    cuantos[bi] = entries.length;
    const total = cuantos.reduce((a, b) => a + b, 0);
    for (const [ei, { gx, stem, key, extra }] of entries.entries()) {
      if (Date.now() - last > 700) {
        last = Date.now();
        progress(junta(inc ? 'Buscando lo nuevo en Skraper…' : 'Importando de Skraper…', tiempo.texto(antes + ei, total), inc ? `${n(matched)} juegos revisados, ${n(unchanged)} sin cambios` : `${n(matched)} juegos, ${n(files)} archivos`));
      }
      seenGames++;
      const hits = index.get(key || norm(stem));
      if (!hits) { if (gx) unmatched.push(stem); continue; }
      if (!seen.has(hits[0][1])) { seen.add(hits[0][1]); matched++; }
      baseSeen.add(hits[0][1]);
      // Solo copias del mismo juego (mismo id): dos juegos distintos con nombres casi iguales no se mezclan.
      for (const [g, v] of hits.filter(([h]) => h.id === hits[0][0].id)) {
        if (!(g.versions || []).includes(v)) (g.versions = g.versions || []).push(v); // 2.21.1: versión nueva de un juego de IGDB
      // Datos: la descripción de Skraper se usa si no había; el resto solo rellena huecos.
      if (gx) {
        const desc = tag1(gx, 'desc');
        if (desc && !g.description) g.description = desc;
        // 2.21.1: en PS4 y Switch la de IGDB viene en inglés: manda la de Skraper (en tu idioma) y se guarda al rehacer.
        else if (desc && /^IGDB/.test(g.descriptionSource || '') && /^igdb-/.test(String(g.id))) { g.description = desc; g.descriptionSource = 'ScreenScraper'; g.descriptionSk = true; }
        for (const k of ['developer', 'publisher', 'genre']) if (!g[k] && tag1(gx, k)) g[k] = tag1(gx, k);
        const pl = (tag1(gx, 'players').match(/\d+/) || [])[0];
        if (!g.players && pl) g.players = pl;
        const yr = tag1(gx, 'releasedate').slice(0, 4);
        if (!g.year && /^\d{4}$/.test(yr)) g.year = +yr;
      }
      // Media: lo que cita el gamelist + todo lo que se llame igual que la ROM en las subcarpetas.
      const found = new Map();
      for (const [t, kind] of Object.entries(TAGS)) for (const rel of gx ? tagAll(gx, t) : []) {
        if (!rel) continue;
        const f = path.resolve(base, rel.replace(/\\/g, '/'));
        if (fs.existsSync(f)) found.set(f, kindOfName(f, stem) || kindOf(path.relative(base, f)) || kind);
      }
      for (const f of [...(byStem.get(key || norm(stem)) || []), ...(extra || [])]) if (!found.has(f)) found.set(f, kindOfName(f, stem) || kindOf(path.relative(base, f)) || 'screenshot');
      v.art = v.art || []; g.art = g.art || [];
      // 2.15.10: huella del juego; si no ha cambiado desde la última vez y su arte sigue en la biblioteca, se salta.
      const mdir = g.__dir || libDir;
      const mkey = `${path.resolve(mdir)}|${g.id}|${path.resolve(base)}|${key || norm(stem)}`;
      let sig = '';
      if (memo) {
        const parts = [gx];
        for (const f of [...found.keys()].sort()) {
          try { const st = await fsp.stat(f); parts.push(`${f}|${st.size}|${Math.round(st.mtimeMs)}`); } catch (e) { parts.push(f); }
        }
        sig = require('crypto').createHash('md5').update(parts.join('\n')).digest('hex');
        const old = memo[mkey];
        if (inc && old && old.sig === sig && old.rels.every((r) => v.art.some((a) => a.src === r) && fs.existsSync(path.join(mdir, r)))) {
          unchanged++; files += old.n || 0; continue;
        }
      }
      const artRels = new Set();
      const now = new Set(); // lo que entra en esta importación no se quita aunque se llame igual en otra carpeta
      const sums = new Set(); // 0.28.9: imágenes idénticas (mismo contenido) entran una sola vez
      let skipped = false; // 1.5.2: alguna se descartó por ser croma: hay que limpiar lo viejo aunque no entre nada
      for (let [f, kind] of found) {
        const ext = path.extname(f).toLowerCase();
        const safe = (stem.replace(/[^\w.-]+/g, '_').slice(-40)) + '_' + norm(path.basename(path.dirname(f))).slice(0, 12) + '_' + norm(path.basename(f, ext)).slice(-6);
        const fname = `${g.id}_sk_${safe}${ext}`;
        const box2d = kind === 'box_front' && ext === '.png' && !/2d|front|cover/i.test(path.basename(path.dirname(f)));
        // 2.15.10: solo lo nuevo: si ya está copiado con el mismo tamaño, ni se abre (ni croma, ni caja 3D, ni md5).
        let quick = false;
        if (inc) {
          try {
            const size = (await fsp.stat(f)).size;
            for (const k of box2d ? ['box_front', 'box_3d'] : [kind]) {
              try { if ((await fsp.stat(path.join(g.__dir || libDir, 'media', g.platform, k, fname))).size === size) { kind = k; quick = true; break; } } catch (e) { /* no está */ }
            }
          } catch (e) { /* se importa normal */ }
        }
        if (!quick) {
          if (isImage(ext) && (isChroma(f) || (kind === 'box_full' && isGreenTemplate(f)))) { skipped = true; continue; }
          if (box2d && isRender3d(f)) kind = 'box_3d';
        }
        const rel = ['media', g.platform, kind, fname].join('/');
        const dest = path.join(g.__dir || libDir, rel);
        if (!quick) try {
          const sum = require('crypto').createHash('md5').update(await fsp.readFile(f)).digest('hex');
          if (sums.has(sum)) continue;
          sums.add(sum);
          const st = await fsp.stat(f);
          let same = false;
          try { same = (await fsp.stat(dest)).size === st.size; } catch (e) { /* no existe */ }
          if (!same) { await fsp.mkdir(path.dirname(dest), { recursive: true }); await fsp.copyFile(f, dest); }
        } catch (e) { continue; }
        files++;
        // 0.27.1: si una importación anterior lo metió con otro tipo (p. ej. el lomo «box2dside» como portada), se quita.
        const wrong = (a) => a.src !== rel && !now.has(a.src) && a.src.startsWith(`media/${g.platform}/`) && a.src.endsWith('/' + fname);
        v.art = v.art.filter((a) => !wrong(a)); g.art = g.art.filter((a) => !wrong(a));
        if (v.cover && wrong({ src: v.cover })) { if (g.cover === v.cover) g.cover = ''; v.cover = ''; }
        if (g.cover && wrong({ src: g.cover })) g.cover = '';
        now.add(rel);
        if (kind === 'manual' && ext === '.pdf') { if (!g.manual) g.manual = rel; continue; }
        if (kind === 'video') { if (!g.video) g.video = rel; continue; }
        artRels.add(rel);
        const item = { type: kind, src: rel, label: [v.region, 'Skraper'].filter(Boolean).join(' · ') };
        if (!v.art.some((a) => a.src === rel)) v.art.push(item);
        if (!g.art.some((a) => a.src === rel)) g.art.push(item);
        // Las carátulas y logos de Skraper suelen ser mejores: pasan a ser los de la versión.
        if (kind === 'box_front') { const old = v.cover; v.cover = rel; if (!g.cover || g.cover === old) g.cover = rel; }
        if (kind === 'logo') { const old = v.logo; v.logo = rel; if (!g.logo || g.logo === old) g.logo = rel; }
      }
      // 0.28.9: al volver a importar, lo que trajo Skraper antes para este juego y ya no está se quita (no se acumula).
      if (now.size || skipped) {
        const pre = `${g.id}_sk_${stem.replace(/[^\w.-]+/g, '_').slice(-40)}_`;
        const stale = (src) => typeof src === 'string' && !now.has(src) && src.startsWith(`media/${g.platform}/`) && path.basename(src).startsWith(pre);
        v.art = v.art.filter((a) => !stale(a.src)); g.art = g.art.filter((a) => !stale(a.src));
        if (stale(v.cover)) { if (g.cover === v.cover) g.cover = ''; v.cover = ''; }
        if (stale(g.cover)) g.cover = '';
        if (stale(v.logo)) { if (g.logo === v.logo) g.logo = ''; v.logo = ''; }
        if (stale(g.logo)) g.logo = '';
      }
      if (!v.cover) { const a = v.art.find((x) => x.type === 'box_front'); if (a) v.cover = a.src; }
      if (!g.cover) { const a = (g.versions || []).find((x) => x.cover) || g.art.find((x) => x.type === 'box_front'); if (a) g.cover = a.cover || a.src; }
      if (memo) { memo[mkey] = { sig, rels: [...artRels], n: now.size }; changed++; }
      }
    }
    antes += entries.length;
    perBase.push(`${path.basename(base)} ${baseSeen.size}`);
  }
  if (!seenGames) return { ok: false, error: 'No encontré imágenes de Skraper con nombres de juegos en esa carpeta (ni gamelist.xml). Elige la carpeta donde Skraper guardó las imágenes.' };
  return { ok: true, matched, perBase, unmatched: unmatched.length, examples: unmatched.slice(0, 5), files, total: seenGames, unchanged, changed };
}

module.exports = { importSkraper, findGreen, imagesIn, withLimit, LATE, _test: { norm, kindOf, decode, isChroma, isGreenTemplate, headerSize } };
