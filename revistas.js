// relicario 1.1 — Revistas de la época (proceso principal).
// Las revistas NO vienen con la app: cada uno pone las suyas (escaneos en PDF, CBZ o carpetas de imágenes) en
// Relicario-datos/revistas/. Cada subcarpeta es una revista (Hobby Consolas, Nintendo Acción…) y cada archivo, un número:
//   revistas/Hobby Consolas/Hobby Consolas 001 (1991-10).pdf
//   revistas/Hobby Consolas/Hobby Consolas 002.cbz
//   revistas/Superjuegos/Superjuegos 015/  ← carpeta con las páginas en .jpg/.png
// Lo que esté suelto en revistas/ se agrupa por el nombre sin el número.
// · CBZ (y los .cbr que en realidad son zip): se leen sin descomprimirlos a disco (lector de zip mínimo, abajo).
// · Portadas: la primera página. De los PDF la dibuja la interfaz y la guarda aquí (cache/revistas/<clave>.jpg);
//   si hay una imagen con el mismo nombre al lado (Hobby Consolas 001.jpg), manda esa.
// · También lo que se baja de la pestaña «Papel» de las fichas (papel.js): las revistas, con las demás; las guías, en su fila.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

const IMG = /\.(jpe?g|png|webp|gif|bmp|avif)$/i;
const DOC = /\.(pdf|cbz|cbr|zip)$/i;
const collator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });
const MONTHS = { ene: 1, enero: 1, jan: 1, feb: 2, febrero: 2, mar: 3, marzo: 3, abr: 4, abril: 4, apr: 4, may: 5, mayo: 5,
  jun: 6, junio: 6, jul: 7, julio: 7, ago: 8, agosto: 8, aug: 8, sep: 9, sept: 9, septiembre: 9, oct: 10, octubre: 10,
  nov: 11, noviembre: 11, dic: 12, diciembre: 12, dec: 12 };

// Número, año y mes a partir del nombre: «Hobby Consolas 025 (1993-10)», «Nintendo Accion n12 - Mayo 1993», «#7»…
function parseName(name, series) {
  let s = name.replace(DOC, '').replace(/_/g, ' ');
  const out = { num: null, year: null, month: null };
  const ym = s.match(/\b(19[7-9]\d|20[0-4]\d)(?:[-. /](0?[1-9]|1[0-2])\b)?/);
  if (ym) { out.year = +ym[1]; if (ym[2]) out.month = +ym[2]; }
  if (!out.month) { const m = s.toLowerCase().match(/\b(ene(?:ro)?|feb(?:rero)?|mar(?:zo)?|abr(?:il)?|apr|may(?:o)?|jun(?:io)?|jul(?:io)?|ago(?:sto)?|aug|sept?(?:iembre)?|oct(?:ubre)?|nov(?:iembre)?|dic(?:iembre)?|dec)\b/); if (m) out.month = MONTHS[m[1]] || null; }
  let rest = s;
  if (series) rest = rest.replace(new RegExp('^\\s*' + series.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), ' ');
  rest = rest.replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/\b(19[7-9]\d|20[0-4]\d)\b/g, ' ');
  const n = rest.match(/(?:n[º°o.]?\s*|#|num(?:ero|\.)?\s*|vol\.?\s*|issue\s*)(\d{1,4})\b/i) || rest.match(/\b(\d{1,4})\b/);
  if (n) out.num = +n[1];
  return out;
}
// Nombre de la revista para los archivos sueltos: lo que hay antes del número.
function seriesOf(name) {
  const s = name.replace(DOC, '').replace(/_/g, ' ').replace(/\(.*?\)|\[.*?\]/g, ' ');
  const m = s.match(/^(.*?)(?:\s+(?:n[º°o.]?\s*|#|num(?:ero)?\.?\s*)?\d{1,4}\b)/i);
  return ((m && m[1]) || s).replace(/[-–·,]+$/, '').replace(/\s+/g, ' ').trim() || 'Otras revistas';
}

// ---------- Zip mínimo (CBZ) ----------
// Solo lo necesario para leer páginas: directorio central, entradas guardadas (0) o comprimidas (8). Sin zip64.
const zipCache = new Map(); // ruta → {mtime, entries}
function zipEntries(file) {
  const st = fs.statSync(file);
  const c = zipCache.get(file);
  if (c && c.mtime === st.mtimeMs) return c.entries;
  const fd = fs.openSync(file, 'r');
  try {
    const tail = Math.min(st.size, 65557), buf = Buffer.alloc(tail);
    fs.readSync(fd, buf, 0, tail, st.size - tail);
    let e = -1;
    for (let i = tail - 22; i >= 0; i--) if (buf.readUInt32LE(i) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error('no es un zip');
    const count = buf.readUInt16LE(e + 10), size = buf.readUInt32LE(e + 12), off = buf.readUInt32LE(e + 16);
    const cd = Buffer.alloc(size); fs.readSync(fd, cd, 0, size, off);
    const entries = [];
    for (let p = 0, k = 0; k < count && p + 46 <= cd.length; k++) {
      if (cd.readUInt32LE(p) !== 0x02014b50) break;
      const method = cd.readUInt16LE(p + 10), csize = cd.readUInt32LE(p + 20), usize = cd.readUInt32LE(p + 24);
      const nl = cd.readUInt16LE(p + 28), xl = cd.readUInt16LE(p + 30), cl = cd.readUInt16LE(p + 32), lho = cd.readUInt32LE(p + 42);
      const flags = cd.readUInt16LE(p + 8);
      const name = cd.slice(p + 46, p + 46 + nl).toString(flags & 0x800 ? 'utf8' : 'latin1');
      if (IMG.test(name) && !/(^|\/)__MACOSX\//.test(name) && !/(^|\/)\./.test(name)) entries.push({ name, method, csize, usize, lho });
      p += 46 + nl + xl + cl;
    }
    entries.sort((a, b) => collator.compare(a.name, b.name));
    zipCache.set(file, { mtime: st.mtimeMs, entries });
    if (zipCache.size > 40) zipCache.delete(zipCache.keys().next().value);
    return entries;
  } finally { fs.closeSync(fd); }
}
function zipRead(file, entry) {
  const fd = fs.openSync(file, 'r');
  try {
    const h = Buffer.alloc(30); fs.readSync(fd, h, 0, 30, entry.lho);
    const start = entry.lho + 30 + h.readUInt16LE(26) + h.readUInt16LE(28);
    const data = Buffer.alloc(entry.csize); fs.readSync(fd, data, 0, entry.csize, start);
    if (entry.method === 0) return data;
    if (entry.method === 8) return zlib.inflateRawSync(data);
    throw new Error('compresión no admitida');
  } finally { fs.closeSync(fd); }
}
// Ancho entre alto de una imagen mirando solo su principio (0 = no se sabe). Las fotos giradas por EXIF cuentan ya giradas.
function ratioOf(b) {
  try {
    if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return b.readUInt32BE(16) / b.readUInt32BE(20);
    if (b.length > 30 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') {
      const t = b.toString('latin1', 12, 16);
      if (t === 'VP8X') return (b.readUIntLE(24, 3) + 1) / (b.readUIntLE(27, 3) + 1);
      if (t === 'VP8 ') return (b.readUInt16LE(26) & 0x3fff) / (b.readUInt16LE(28) & 0x3fff);
      if (t === 'VP8L') { const v = b.readUInt32LE(21); return ((v & 0x3fff) + 1) / (((v >>> 14) & 0x3fff) + 1); }
    }
    if (b.length > 4 && b.readUInt16BE(0) === 0xffd8) {
      let giro = false;
      for (let p = 2; p + 9 < b.length;) {
        if (b[p] !== 0xff) { p++; continue; }
        const m = b[p + 1]; if (m === 0xff) { p++; continue; }
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) { const r = b.readUInt16BE(p + 7) / b.readUInt16BE(p + 5); return giro ? 1 / r : r; }
        if (m === 0xe1 && b.toString('latin1', p + 4, p + 8) === 'Exif') giro = exifGiro(b, p + 10) > 4;
        p += 2 + b.readUInt16BE(p + 2);
      }
    }
  } catch (e) { /* imagen rara o cortada: se mide al abrirla */ }
  return 0;
}
function exifGiro(b, t) {
  try {
    const le = b.toString('latin1', t, t + 2) === 'II', u16 = (p) => (le ? b.readUInt16LE(p) : b.readUInt16BE(p)), d = t + (le ? b.readUInt32LE(t + 4) : b.readUInt32BE(t + 4));
    for (let i = 0, n = u16(d); i < n; i++) if (u16(d + 2 + i * 12) === 0x0112) return u16(d + 2 + i * 12 + 8);
  } catch (e) { /* sin orientación */ }
  return 1;
}
const CABEZA = 65536; // con esto casi siempre basta para saber lo que mide una página
function zipHead(fd, entry) {
  const h = Buffer.alloc(30); fs.readSync(fd, h, 0, 30, entry.lho);
  const data = Buffer.alloc(Math.min(entry.csize, CABEZA)); fs.readSync(fd, data, 0, data.length, entry.lho + 30 + h.readUInt16LE(26) + h.readUInt16LE(28));
  return entry.method === 8 ? zlib.inflateRawSync(data, { finishFlush: zlib.constants.Z_SYNC_FLUSH }) : data;
}
const isZip = (file) => { try { const fd = fs.openSync(file, 'r'); const b = Buffer.alloc(4); fs.readSync(fd, b, 0, 4, 0); fs.closeSync(fd); return b.readUInt32LE(0) === 0x04034b50; } catch (e) { return false; } };
const mimeOf = (n) => ({ png: 'image/png', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', avif: 'image/avif' })[(n.match(/\.(\w+)$/) || [])[1]?.toLowerCase()] || 'image/jpeg';

function createRevistas({ dataDir, fileUrl, folders = () => [], papel = () => [], log = () => {} }) {
  const root = () => path.join(dataDir(), 'revistas');
  const coverDir = () => path.join(dataDir(), 'cache', 'revistas');
  const keyOf = (file, st) => crypto.createHash('sha1').update('r1|' + file + '|' + st.size + '|' + st.mtimeMs).digest('hex').slice(0, 20);
  const known = new Map(); // id → {file, kind}: solo se abren archivos que salieron en la lista

  // Lo que ya se sabe de cada número (la clave cambia si cambia el archivo): sin esto, cada entrada en el kiosko volvía
  // a abrir todas las revistas, y en un disco externo la app se quedaba parada.
  let seen = null, dirty = false;
  const seenFile = () => path.join(coverDir(), 'indice.json');
  const breathe = () => new Promise((r) => setImmediate(r));

  async function issue(file, series, st, siblings, covers) {
    const base = path.basename(file);
    const dir = st.isDirectory();
    const id = keyOf(file, st);
    let k = seen[id];
    if (!k) {
      k = { kind: dir ? 'images' : /\.pdf$/i.test(base) ? 'pdf' : 'cbz', pages: 0 };
      if (k.kind === 'cbz' && !isZip(file)) k.kind = 'rar'; // .cbr de verdad (RAR): no se puede leer
      if (k.kind === 'images') {
        const imgs = (await fsp.readdir(file)).filter((f) => IMG.test(f)).sort(collator.compare);
        k.pages = imgs.length; k.first = imgs[0] || '';
      } else if (k.kind === 'cbz') {
        try { k.pages = zipEntries(file).length; } catch (e) { k.bad = true; }
      }
      await breathe();
      dirty = true;
    }
    fresh[id] = k;
    known.set(id, { file, kind: k.kind });
    const it = { id, series, title: base.replace(DOC, ''), kind: k.bad ? 'rar' : k.kind, ...parseName(base, series), size: dir ? 0 : st.size, cover: '', pages: k.pages };
    // Portada: imagen al lado con el mismo nombre, la guardada en caché, o la primera imagen (carpetas y CBZ).
    const stem = base.replace(DOC, '').toLowerCase();
    const side = dir ? null : ['.jpg', '.jpeg', '.png', '.webp'].map((x) => siblings.get(stem + x)).find(Boolean);
    if (side) it.cover = fileUrl('', path.join(path.dirname(file), side));
    else if (covers.has(id + '.jpg')) it.cover = fileUrl('', path.join(coverDir(), id + '.jpg'));
    else if (k.first) it.cover = fileUrl('', path.join(file, k.first));
    if (k.kind === 'pdf') it.url = fileUrl('', file);
    return it;
  }

  async function scanDir(dir, series, out, depth, covers) {
    let names = [];
    try { names = await fsp.readdir(dir, { withFileTypes: true }); } catch (e) { return; }
    const siblings = new Map(names.map((d) => [d.name.toLowerCase(), d.name]));
    // Carpeta que solo tiene imágenes = un número en imágenes (si es la de una revista, sus subcarpetas son números).
    for (const d of names) {
      if (d.name.startsWith('.')) continue;
      const f = path.join(dir, d.name);
      let st; try { st = await fsp.stat(f); } catch (e) { continue; }
      if (st.isDirectory()) {
        const inner = await fsp.readdir(f);
        const onlyImages = inner.length && inner.some((x) => IMG.test(x)) && !inner.some((x) => DOC.test(x));
        if (onlyImages && series) out.push(await issue(f, series, st, siblings, covers));
        else if (depth < 2) await scanDir(f, series || d.name, out, depth + 1, covers);
      } else if (DOC.test(d.name)) {
        // Si la portada de al lado existe, no la cuenta como página suelta (IMG no entra aquí de todos modos).
        out.push(await issue(f, series || seriesOf(d.name), st, siblings, covers));
      }
    }
  }

  let running = null, fresh = {};
  const list = () => (running = running || scan().finally(() => { running = null; }));
  async function scan() {
    fs.mkdirSync(root(), { recursive: true });
    if (!seen) { try { seen = JSON.parse(await fsp.readFile(seenFile(), 'utf8')) || {}; } catch (e) { seen = {}; } }
    fresh = {}; dirty = false;
    let covers = new Set(); try { covers = new Set(await fsp.readdir(coverDir())); } catch (e) { /* aún no hay */ }
    const out = [];
    const dirs = [root(), ...folders().filter((d) => d && fs.existsSync(d))];
    for (const d of [...new Set(dirs)]) await scanDir(d, '', out, 0, covers);
    // Lo de «Papel». Si su revista ya está en el kiosko (o es de las conocidas), va con ella.
    const guides = [], rows = new Map(out.map((i) => [i.series.toLowerCase(), i.series])), files = new Set([...known].filter(([id]) => fresh[id]).map(([, k]) => k.file));
    for (const p of papel()) {
      if (files.has(p.file)) continue; let st; try { st = await fsp.stat(p.file); } catch (e) { continue; }
      const guide = p.kind === 'guide', own = seriesOf(p.title), series = guide ? 'Guías' : rows.get((p.magazine || own).toLowerCase()) || rows.get(own.toLowerCase()) || p.magazine || 'Otras revistas';
      const it = await issue(p.file, series, st, new Map(), covers), n = parseName(p.title, series);
      Object.assign(it, { title: p.title, key: p.key, num: guide || series === 'Otras revistas' ? null : n.num, year: p.year || n.year, month: guide ? null : n.month, game: p.game, platform: p.platform, guide });
      // «Club Nintendo Año 07 Nº 01 (México)»: el número se repite cada año y en cada país, así que se llama por lo que pone detrás del nombre.
      if (!guide && it.num != null && /\b(a[ñn]o|vol(umen?)?)\b\.?\s*\d/i.test(p.title)) {
        const resto = p.title.toLowerCase().startsWith(series.toLowerCase()) ? p.title.slice(series.length).replace(/^[\s\-–·:,]+/, '') : '';
        Object.assign(it, { num: null, tag: resto || p.title });
      }
      (guide ? guides : out).push(it);
    }
    guides.sort((a, b) => collator.compare(a.game || a.title, b.game || b.title) || collator.compare(a.title, b.title));
    seen = fresh;
    if (dirty) { try { await fsp.mkdir(coverDir(), { recursive: true }); await fsp.writeFile(seenFile(), JSON.stringify(seen)); } catch (e) { /* sin disco: se mira otra vez */ } }
    const bySeries = new Map();
    for (const it of out) { if (!bySeries.has(it.series)) bySeries.set(it.series, []); bySeries.get(it.series).push(it); }
    const series = [...bySeries.entries()].map(([name, issues]) => {
      issues.sort((a, b) => (a.num ?? 1e9) - (b.num ?? 1e9) || (a.year || 0) - (b.year || 0) || (a.month || 0) - (b.month || 0) || collator.compare(a.title, b.title));
      const ys = issues.map((i) => i.year).filter(Boolean);
      return { name, issues, from: ys.length ? Math.min(...ys) : null, to: ys.length ? Math.max(...ys) : null };
    }).sort((a, b) => collator.compare(a.name, b.name));
    return { dir: root(), series, guides, count: out.length };
  }

  // Páginas de un CBZ o de una carpeta: {pages: n} y luego cada página por separado.
  function pages(id) {
    const k = known.get(id); if (!k) throw new Error('revista desconocida');
    if (k.kind === 'images') return fs.readdirSync(k.file).filter((f) => IMG.test(f)).sort(collator.compare).map((f) => fileUrl('', path.join(k.file, f)));
    if (k.kind === 'cbz') return zipEntries(k.file).map((_, i) => `cbz:${i}`);
    if (k.kind === 'pdf') return { pdf: fileUrl('', k.file) };
    throw new Error('Los .cbr en formato RAR no se pueden abrir. Conviértelo a .cbz (por ejemplo con CBR to CBZ o 7-Zip).');
  }
  // Ancho entre alto de cada página (0 = no se sabe), para el librito: saber de antemano cuáles son dobles. De los PDF lo dice pdf.js.
  function sizes(id) {
    const k = known.get(id); if (!k || k.kind === 'pdf') return null;
    try {
      if (k.kind === 'images') return fs.readdirSync(k.file).filter((f) => IMG.test(f)).sort(collator.compare).map((f) => {
        const fd = fs.openSync(path.join(k.file, f), 'r');
        try { const b = Buffer.alloc(CABEZA); return ratioOf(b.subarray(0, fs.readSync(fd, b, 0, CABEZA, 0))); } finally { fs.closeSync(fd); }
      });
      const fd = fs.openSync(k.file, 'r');
      try { return zipEntries(k.file).map((e) => { try { return ratioOf(zipHead(fd, e)); } catch (err) { return 0; } }); } finally { fs.closeSync(fd); }
    } catch (e) { return null; }
  }
  function page(id, i) {
    const k = known.get(id); if (!k || k.kind !== 'cbz') throw new Error('revista desconocida');
    const e = zipEntries(k.file)[i]; if (!e) throw new Error('no hay página ' + (i + 1));
    return { mime: mimeOf(e.name), data: zipRead(k.file, e) };
  }
  // La interfaz manda la portada que ha dibujado (PDF o primera página del CBZ) para no repetirlo cada vez.
  function saveCover(id, dataUrl) {
    if (!known.has(id)) return '';
    const m = String(dataUrl || '').match(/^data:image\/jpeg;base64,(.+)$/); if (!m) return '';
    fs.mkdirSync(coverDir(), { recursive: true });
    const f = path.join(coverDir(), id + '.jpg');
    fs.writeFileSync(f, Buffer.from(m[1], 'base64'));
    return fileUrl('', f);
  }
  const fileOf = (id) => (known.get(id) || {}).file || '';
  return { list, fileOf, pages, sizes, page, saveCover, root };
}

module.exports = { createRevistas, parseName, seriesOf };
