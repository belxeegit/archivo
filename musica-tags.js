// relicario 1.3 — Etiquetas de tus canciones para la pantalla Música.
// Lee las etiquetas ID3 (mp3) y Vorbis (flac/ogg/opus): título, artista, álbum, pista y la carátula incrustada.
// La carátula se guarda una vez en Relicario-datos/cache/musica/ y lo leído en cache/musica.json (por tamaño y fecha),
// así la segunda vez no se vuelve a abrir cada archivo. Los archivos de música nunca se tocan.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MAX_TAG = 16 * 1024 * 1024;

function readHead(file, n) {
  const fd = fs.openSync(file, 'r');
  try { const b = Buffer.alloc(n); const r = fs.readSync(fd, b, 0, n, 0); return b.subarray(0, r); } finally { fs.closeSync(fd); }
}
const syncsafe = (b, o) => ((b[o] & 0x7f) << 21) | ((b[o + 1] & 0x7f) << 14) | ((b[o + 2] & 0x7f) << 7) | (b[o + 3] & 0x7f);
function unsync(b) { // quita los 0x00 de después de cada 0xFF
  const out = []; for (let i = 0; i < b.length; i++) { out.push(b[i]); if (b[i] === 0xff && b[i + 1] === 0) i++; }
  return Buffer.from(out);
}
function decodeText(enc, b) {
  try {
    if (enc === 0) return b.toString('latin1');
    if (enc === 3) return b.toString('utf8');
    if (enc === 1) { // UTF-16 con BOM
      if (b[0] === 0xfe && b[1] === 0xff) return swap16(b.subarray(2)).toString('utf16le');
      if (b[0] === 0xff && b[1] === 0xfe) return b.subarray(2).toString('utf16le');
      return b.toString('utf16le');
    }
    if (enc === 2) return swap16(b).toString('utf16le');
  } catch (e) { /* nada */ }
  return '';
}
function swap16(b) { const c = Buffer.from(b.subarray(0, b.length - (b.length % 2))); c.swap16(); return c; }
const clean = (s) => String(s || '').replace(/\u0000+$/g, '').split('\u0000')[0].trim();
// Fin de una cadena terminada en 0 (dos 0 seguidos y alineados en UTF-16).
function strEnd(b, o, enc) {
  if (enc === 1 || enc === 2) { for (let i = o; i + 1 < b.length; i += 2) if (b[i] === 0 && b[i + 1] === 0) return i; return b.length; }
  const i = b.indexOf(0, o); return i < 0 ? b.length : i;
}

function parseId3(file) {
  const head = readHead(file, 10);
  if (head.length < 10 || head.toString('latin1', 0, 3) !== 'ID3') return null;
  const ver = head[3], flags = head[5], size = syncsafe(head, 6);
  if (ver < 2 || ver > 4 || size <= 0 || size > MAX_TAG) return null;
  let tag = readHead(file, 10 + size).subarray(10);
  if (flags & 0x80 && ver < 4) tag = unsync(tag);
  let o = 0;
  if (flags & 0x40 && ver >= 3) o += ver === 4 ? syncsafe(tag, 0) : tag.readUInt32BE(0) + 4; // cabecera extendida
  const out = {}; let pic = null;
  const idLen = ver === 2 ? 3 : 4, hLen = ver === 2 ? 6 : 10;
  const MAP = { TIT2: 'title', TT2: 'title', TPE1: 'artist', TP1: 'artist', TALB: 'album', TAL: 'album', TRCK: 'track', TRK: 'track',
    TCOM: 'composer', TCM: 'composer', TPE2: 'albumArtist', TP2: 'albumArtist', TYER: 'year', TDRC: 'year', TYE: 'year', TLEN: 'length', TLE: 'length' };
  while (o + hLen <= tag.length) {
    const id = tag.toString('latin1', o, o + idLen);
    if (!/^[A-Z0-9]+$/.test(id)) break;
    let fsize = ver === 2 ? tag.readUIntBE(o + 3, 3) : ver === 4 ? syncsafe(tag, o + 4) : tag.readUInt32BE(o + 4);
    const fflags = ver === 2 ? 0 : tag[o + 9];
    let data = tag.subarray(o + hLen, o + hLen + fsize);
    o += hLen + fsize;
    if (fsize <= 0) continue;
    if (ver === 4 && fflags & 0x02) data = unsync(data);
    if (ver === 4 && fflags & 0x01) data = data.subarray(4); // longitud de datos
    if (MAP[id]) { const v = clean(decodeText(data[0], data.subarray(1))); if (v && !out[MAP[id]]) out[MAP[id]] = v; continue; }
    if ((id === 'APIC' || id === 'PIC') && !pic) {
      const enc = data[0];
      let p = 1, mime;
      if (id === 'PIC') { mime = data.toString('latin1', 1, 4).toLowerCase() === 'png' ? 'image/png' : 'image/jpeg'; p = 4; }
      else { const e = data.indexOf(0, 1); mime = data.toString('latin1', 1, e).toLowerCase(); p = e + 1; }
      const type = data[p]; p += 1;
      const de = strEnd(data, p, enc); p = de + (enc === 1 || enc === 2 ? 2 : 1);
      const img = data.subarray(p);
      if (img.length > 200 && (type === 3 || !pic)) pic = { mime, data: img };
    }
  }
  return { tags: out, pic };
}

// FLAC: bloques VORBIS_COMMENT (4) y PICTURE (6).
function parseFlac(file) {
  const head = readHead(file, 4);
  if (head.toString('latin1') !== 'fLaC') return null;
  const fd = fs.openSync(file, 'r');
  const out = {}; let pic = null;
  try {
    let pos = 4;
    for (let n = 0; n < 64; n++) {
      const h = Buffer.alloc(4); if (fs.readSync(fd, h, 0, 4, pos) < 4) break;
      const last = h[0] & 0x80, type = h[0] & 0x7f, len = h.readUIntBE(1, 3);
      pos += 4;
      if ((type === 4 || type === 6) && len < MAX_TAG) {
        const b = Buffer.alloc(len); fs.readSync(fd, b, 0, len, pos);
        if (type === 4) vorbis(b, 0, out);
        else if (!pic) {
          let p = 4; const ml = b.readUInt32BE(p); p += 4; const mime = b.toString('latin1', p, p + ml); p += ml;
          const dl = b.readUInt32BE(p); p += 4 + dl + 16; const il = b.readUInt32BE(p); p += 4;
          pic = { mime, data: b.subarray(p, p + il) };
        }
      }
      pos += len;
      if (last) break;
    }
  } catch (e) { /* archivo raro: lo que haya */ } finally { fs.closeSync(fd); }
  return { tags: out, pic };
}
function vorbis(b, p, out) {
  const vl = b.readUInt32LE(p); p += 4 + vl;
  const n = b.readUInt32LE(p); p += 4;
  const MAP = { title: 'title', artist: 'artist', album: 'album', tracknumber: 'track', composer: 'composer', albumartist: 'albumArtist', date: 'year' };
  for (let i = 0; i < n && p + 4 <= b.length; i++) {
    const l = b.readUInt32LE(p); p += 4;
    const s = b.toString('utf8', p, p + l); p += l;
    const k = s.indexOf('='); if (k < 0) continue;
    const key = MAP[s.slice(0, k).toLowerCase()];
    if (key && !out[key]) out[key] = s.slice(k + 1).trim();
  }
}
// OGG/Opus: busca el paquete de comentarios en los primeros 256 KB (sin carátula).
function parseOgg(file) {
  const b = readHead(file, 256 * 1024);
  if (b.toString('latin1', 0, 4) !== 'OggS') return null;
  const out = {};
  for (const sig of ['\u0003vorbis', 'OpusTags']) {
    const i = b.indexOf(Buffer.from(sig, 'latin1'));
    if (i >= 0) { try { vorbis(b, i + sig.length, out); } catch (e) { /* nada */ } break; }
  }
  return { tags: out, pic: null };
}

function readTags(file) {
  const ext = path.extname(file).toLowerCase();
  try {
    if (ext === '.flac') return parseFlac(file) || { tags: {}, pic: null };
    if (ext === '.ogg' || ext === '.opus') return parseOgg(file) || { tags: {}, pic: null };
    return parseId3(file) || { tags: {}, pic: null };
  } catch (e) { return { tags: {}, pic: null }; }
}

// items: [{title, url}] de scanMusic. Devuelve los mismos con file, tags y cover (url de la carátula incrustada).
function tagAll(items, dataDir) {
  const cacheFile = path.join(dataDir, 'cache', 'musica.json');
  const coverDir = path.join(dataDir, 'cache', 'musica');
  let cache = {};
  try { cache = JSON.parse(fs.readFileSync(cacheFile, 'utf8')); } catch (e) { /* primera vez */ }
  const next = {}; let changed = false;
  const out = items.map((it) => {
    const file = decodeURIComponent(String(it.url).replace(/^boxshelf:\/\/local\//, ''));
    let st; try { st = fs.statSync(file); } catch (e) { return { ...it, file, tags: {} }; }
    const key = file + '|' + st.size + '|' + Math.round(st.mtimeMs);
    let c = cache[file];
    if (!c || c.key !== key || (c.cover && !fs.existsSync(c.cover))) {
      const r = readTags(file);
      let cover = '';
      if (r.pic && r.pic.data && r.pic.data.length) {
        const ext = /png/i.test(r.pic.mime) ? '.png' : '.jpg';
        cover = path.join(coverDir, crypto.createHash('sha1').update(r.pic.data).digest('hex').slice(0, 20) + ext);
        try { if (!fs.existsSync(cover)) { fs.mkdirSync(coverDir, { recursive: true }); const tmp = cover + '.tmp'; fs.writeFileSync(tmp, r.pic.data); fs.renameSync(tmp, cover); } } catch (e) { cover = ''; }
      }
      c = { key, tags: r.tags, cover }; changed = true;
    }
    next[file] = c;
    return { ...it, file, tags: c.tags || {}, cover: c.cover ? 'boxshelf://local/' + encodeURIComponent(c.cover) : '' };
  });
  if (changed || Object.keys(cache).length !== Object.keys(next).length) {
    try { fs.mkdirSync(path.dirname(cacheFile), { recursive: true }); fs.writeFileSync(cacheFile, JSON.stringify(next)); } catch (e) { /* nada */ }
  }
  return out;
}

module.exports = { tagAll, readTags };
