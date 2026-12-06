// Genera las huellas de serie de las carátulas de los catálogos (para el escáner del móvil, ver huella.js).
// Baja cada portada de su URL de origen, calcula su huella y la tira (no guarda las imágenes).
//
//   cd tools/huellas && npm install jpeg-js pngjs      (solo hace falta aquí, la app no los usa)
//   node tools/huellas/generar.js <carpeta-con-los-catalogos .json.gz> <carpeta-de-salida> [consolas…]
//
// Sale <salida>/<consola>.huellas (ver formato en escaner.js → readPack). Es incremental: guarda lo ya calculado en
// <salida>/.cache-<consola>.json y la siguiente vez solo baja las portadas nuevas.
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const H = require('../../huella');
const jpeg = require(require.resolve('jpeg-js', { paths: [__dirname, process.cwd()] }));
const { PNG } = require(require.resolve('pngjs', { paths: [__dirname, process.cwd()] }));

const [, , catDir, outDir, ...only] = process.argv;
if (!catDir || !outDir) { console.error('Uso: node generar.js <catalogos> <salida> [consolas…]'); process.exit(1); }
fs.mkdirSync(outDir, { recursive: true });
const CONC = +process.env.HUELLAS_CONC || 24;

function decode(buf) {
  if (buf[0] === 0x89 && buf[1] === 0x50) { const p = PNG.sync.read(buf); return { width: p.width, height: p.height, data: p.data }; }
  if (buf[0] === 0xff && buf[1] === 0xd8) { const j = jpeg.decode(buf, { useTArray: true, maxMemoryUsageInMB: 1024 }); return { width: j.width, height: j.height, data: j.data }; }
  throw new Error('formato desconocido');
}
async function get(url, tries = 3) {
  for (let t = 0; ; t++) {
    try {
      const r = await fetch(url);
      if (r.status === 404) return null;
      if (!r.ok) throw new Error('HTTP ' + r.status);
      let b = Buffer.from(await r.arrayBuffer());
      // libretro: un archivo diminuto de texto es un enlace simbólico a otra imagen de la misma carpeta
      if (b.length < 400 && !(b[0] === 0x89 || b[0] === 0xff)) {
        const rel = b.toString('utf8').trim(); if (!rel || /[\r\n]/.test(rel)) return null;
        return get(new URL(rel.split('/').map(encodeURIComponent).join('/'), url).toString(), tries);
      }
      return b;
    } catch (e) { if (t >= tries) throw e; await new Promise((r) => setTimeout(r, 1500 * (t + 1))); }
  }
}

(async () => {
  const files = fs.readdirSync(catDir).filter((f) => f.endsWith('.json.gz')).filter((f) => !only.length || only.includes(f.replace('.json.gz', '')));
  for (const f of files) {
    const plat = f.replace('.json.gz', '');
    const lib = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(catDir, f))).toString('utf8'));
    // URL → claves «idJuego|idVersión» (la portada general del juego va con idVersión vacío)
    const byUrl = new Map();
    for (const g of lib.games || []) {
      const add = (u, k) => { if (u && /^https:/.test(u)) { if (!byUrl.has(u)) byUrl.set(u, []); byUrl.get(u).push(k); } };
      add(g.coverUrl, g.id + '|');
      for (const v of g.versions || []) if (v.coverUrl) add(v.coverUrl, g.id + '|' + (v.id || ''));
    }
    const cacheFile = path.join(outDir, '.cache-' + plat + '.json');
    const cache = fs.existsSync(cacheFile) ? JSON.parse(fs.readFileSync(cacheFile, 'utf8')) : {};
    const urls = [...byUrl.keys()], todo = urls.filter((u) => !(u in cache));
    let done = 0, fail = 0; const t0 = Date.now();
    const work = async () => {
      while (todo.length) {
        const u = todo.pop();
        try {
          const b = await get(u);
          if (!b) { cache[u] = null; fail++; continue; }
          const d = H.describe(decode(b));
          cache[u] = [Buffer.from(d.h.buffer).toString('base64'), +d.ar.toFixed(4)];
        } catch (e) { fail++; }
        if (++done % 200 === 0) {
          process.stdout.write(`${plat}: ${done}/${urls.length} (${fail} fallos, ${((Date.now() - t0) / done).toFixed(0)} ms/u)\n`);
          fs.writeFileSync(cacheFile, JSON.stringify(cache));
        }
      }
    };
    await Promise.all(Array.from({ length: CONC }, work));
    fs.writeFileSync(cacheFile, JSON.stringify(cache));
    // Escribe el paquete
    const keys = [], ar = [], bufs = [];
    for (const u of urls) {
      const c = cache[u]; if (!c) continue;
      // mejor la clave de una versión (así la ficha se abre en esa región)
      const ks = byUrl.get(u); keys.push(ks.find((k) => !k.endsWith('|')) || ks[0]); ar.push(c[1]); bufs.push(Buffer.from(c[0], 'base64'));
    }
    const head = Buffer.from(JSON.stringify({ v: 1, platform: plat, count: keys.length, keys, ar }));
    const len = Buffer.alloc(4); len.writeUInt32LE(head.length);
    const out = zlib.gzipSync(Buffer.concat([Buffer.from('RELH1\n'), len, head, ...bufs]), { level: 9 });
    fs.writeFileSync(path.join(outDir, plat + '.huellas'), out);
    console.log(`${plat}: ${keys.length} huellas, ${(out.length / 1024).toFixed(0)} KB`);
  }
})();
