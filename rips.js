// alejandría — traer la música original de un juego (ripeos SPC, NSF, GBS, VGM…) a su carpeta de bandas sonoras.
// La app no descarga nada de esas webs: tú bajas el archivo en el navegador y la app lo coloca.
// · watch(g): durante unos minutos vigila tu carpeta Descargas; el primer .rsn, .rar, .zip o archivo de música
//   nuevo (y los siguientes, mientras sigan llegando) se descomprime en Alejandria-datos/bandas-sonoras/<consola>/<juego>/.
// · importFile(file, g): lo mismo con un archivo que arrastras a la ficha.
// Los .rsn de SNESmusic.org son RAR (versión 3) con los .spc dentro; se abren con node-unrar-js (sin programas aparte).
const fs = require('fs');
const path = require('path');

const MUSIC = ['.spc', '.nsf', '.nsfe', '.gbs', '.vgm', '.vgz', '.gym', '.hes', '.kss', '.ay', '.sap',
  '.mp3', '.ogg', '.wav', '.flac', '.m4a', '.opus', '.aac', '.psf', '.minipsf', '.psflib', '.psf2', '.minipsf2',
  '.usf', '.miniusf', '.usflib', '.gsf', '.minigsf', '.gsflib', '.2sf', '.mini2sf', '.2sflib'];
const KEEP = [...MUSIC, '.txt', '.m3u', '.jpg', '.jpeg', '.png'];
const ARCH = ['.rsn', '.rar', '.zip'];
const PARTIAL = /\.(crdownload|part|tmp|download|partial)$/i;

const safe = (s) => String(s || '').replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '') || 'juego';

function createRips({ app, dataDir, log = () => {} }) {
  const destOf = (g) => path.join(dataDir(), 'bandas-sonoras', safe(g.platform || 'otros'), safe(g.title));

  async function extract(buf, ext) {
    const out = [];
    const isRar = buf.slice(0, 4).toString('latin1') === 'Rar!';
    const isZip = buf[0] === 0x50 && buf[1] === 0x4b;
    if (isRar) {
      // El módulo de unrar (emscripten) se cuelga de uncaughtException/unhandledRejection y relanza los errores, lo
      // que tumbaría la app entera con cualquier fallo; se quitan esos manejadores en cuanto se carga.
      const evs = ['uncaughtException', 'unhandledRejection'], had = evs.map((ev) => process.listeners(ev).slice());
      let ex;
      try {
        const { createExtractorFromData } = require('node-unrar-js');
        const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length);
        ex = await createExtractorFromData({ data: ab });
      } finally {
        evs.forEach((ev, i) => { for (const l of process.listeners(ev)) if (!had[i].includes(l)) process.removeListener(ev, l); });
      }
      for (const f of ex.extract().files) if (!f.fileHeader.flags.directory && f.extraction) out.push([f.fileHeader.name, Buffer.from(f.extraction)]);
    } else if (isZip) {
      const { unzipSync } = require('fflate');
      for (const [name, data] of Object.entries(unzipSync(new Uint8Array(buf)))) if (!name.endsWith('/')) out.push([name, Buffer.from(data)]);
    } else if (ARCH.includes(ext)) throw new Error('No sé abrir ese archivo (¿está entero?)');
    return out;
  }

  // Devuelve { ok, dir, files } o lanza un error.
  async function importFile(file, g) {
    const ext = path.extname(file).toLowerCase();
    const dir = destOf(g);
    let entries;
    if (MUSIC.includes(ext)) entries = [[path.basename(file), fs.readFileSync(file)]];
    else if (ARCH.includes(ext)) entries = await extract(fs.readFileSync(file), ext);
    else throw new Error('Ese archivo no es música ni un .rsn, .rar o .zip');
    const keep = entries.filter(([n]) => KEEP.includes(path.extname(n).toLowerCase()));
    if (!keep.some(([n]) => MUSIC.includes(path.extname(n).toLowerCase()))) throw new Error('Dentro no hay música que reconozca');
    fs.mkdirSync(dir, { recursive: true });
    const files = [];
    for (const [n, data] of keep) {
      const f = path.join(dir, safe(path.basename(n)));
      fs.writeFileSync(f, data); files.push(f);
    }
    log('Música importada', g.id, files.length, path.basename(file));
    return { ok: true, dir, files: files.length };
  }

  // Vigilar Descargas. onDone(resultado) se llama una vez (o con {ok:false, timeout:true} si no llega nada).
  let current = null;
  function watch(g, onDone, minutes = 6) {
    stop();
    const dir = (() => {
      let d = ''; try { d = app.getPath('downloads'); } catch (e) { /* nada */ }
      const home = (() => { try { return app.getPath('home'); } catch (e) { return ''; } })();
      // Sin carpeta de descargas configurada (algunos Linux), Electron da la carpeta personal: se prueba Descargas/Downloads.
      if (!d || d === home) d = ['Descargas', 'Downloads'].map((n) => path.join(home, n)).find((x) => fs.existsSync(x)) || d;
      return d;
    })();
    if (!dir || !fs.existsSync(dir)) { onDone({ ok: false, error: 'No encuentro tu carpeta Descargas' }); return; }
    const before = new Set(fs.readdirSync(dir));
    const seen = new Set();
    let busy = false;
    const check = async () => {
      if (!current || busy) return;
      busy = true;
      try { await scan(); } finally { busy = false; }
    };
    const scan = async () => {
      let names = [];
      try { names = fs.readdirSync(dir); } catch (e) { return; }
      for (const n of names) {
        const ext = path.extname(n).toLowerCase();
        if (before.has(n) || seen.has(n) || PARTIAL.test(n) || !(ARCH.includes(ext) || MUSIC.includes(ext))) continue;
        const f = path.join(dir, n);
        // Esperar a que deje de crecer.
        let s1 = 0, s2 = -1;
        try { s1 = fs.statSync(f).size; await new Promise((r) => setTimeout(r, 1200)); s2 = fs.statSync(f).size; } catch (e) { continue; }
        if (!s1 || s1 !== s2) continue;
        if (!current || seen.has(n)) return;
        seen.add(n);
        // Se siguen recogiendo archivos (p. ej. un MP3 por pista) hasta que pasen unos minutos sin descargas nuevas.
        const me = current;
        clearTimeout(me.end); me.end = setTimeout(() => { if (current === me) stop(); }, minutes * 60000);
        try { me.onDone({ ...(await importFile(f, me.g)), from: n }); } catch (e) { me.onDone({ ok: false, error: e.message, from: n }); }
      }
    };
    const timer = setInterval(check, 1500);
    const end = setTimeout(() => { const me = current; stop(); if (me) me.onDone({ ok: false, timeout: true }); }, minutes * 60000);
    let w = null;
    try { w = fs.watch(dir, () => check()); } catch (e) { /* con el intervalo basta */ }
    current = { g, onDone, timer, end, w };
  }
  function stop() {
    if (!current) return;
    clearInterval(current.timer); clearTimeout(current.end);
    try { if (current.w) current.w.close(); } catch (e) { /* nada */ }
    current = null;
  }

  return { importFile, watch, stop, destOf, MUSIC, ARCH };
}

module.exports = { createRips };
