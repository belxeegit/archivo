// Genera web/dist/Archivo.html: la misma interfaz en un solo archivo, con datos de ejemplo.
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..');
const rd = (p) => fs.readFileSync(path.join(R, p), 'utf8');
const lib = JSON.parse(rd('defaults/library/games.json'));
const svgUri = (s) => 'data:image/svg+xml;base64,' + Buffer.from(s).toString('base64');
const fileUri = (p) => svgUri(fs.readFileSync(path.join(R, 'defaults/library', p), 'utf8'));
const hue = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };

function back(g) {
  const h = hue(g.title);
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><rect width="300" height="400" fill="hsl(${h},35%,16%)"/><rect x="24" y="24" width="252" height="120" rx="6" fill="hsl(${h},60%,45%)" opacity=".7"/>${[0,1,2,3,4,5].map(i=>`<rect x="24" y="${170+i*24}" width="${[240,200,230,150,220,120][i]}" height="10" rx="5" fill="#ffffff30"/>`).join('')}<text x="24" y="370" font-family="sans-serif" font-size="14" fill="#ffffff80">${g.developer.replace(/&/g,'&amp;')}</text></svg>`);
}
function media(g, disc) {
  const h = hue(g.title);
  return disc
    ? svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><defs><radialGradient id="r"><stop offset=".12" stop-color="#0000"/><stop offset=".13" stop-color="#ddd"/><stop offset=".2" stop-color="hsl(${h},70%,60%)"/><stop offset="1" stop-color="hsl(${(h+120)%360},70%,45%)"/></radialGradient></defs><circle cx="150" cy="150" r="145" fill="url(#r)"/><circle cx="150" cy="150" r="18" fill="#111"/><text x="150" y="235" font-family="sans-serif" font-size="18" fill="#fff" text-anchor="middle">${g.title.slice(0,22).replace(/&/g,'&amp;')}</text></svg>`)
    : svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect x="30" y="10" width="240" height="280" rx="12" fill="#55585f"/><rect x="58" y="40" width="184" height="170" rx="6" fill="hsl(${h},65%,50%)"/><text x="150" y="130" font-family="sans-serif" font-size="18" font-weight="700" fill="#fff" text-anchor="middle">${g.title.slice(0,16).replace(/&/g,'&amp;')}</text>${Array.from({length:14},(_, i)=>`<rect x="${92+i*8.5}" y="262" width="4" height="22" fill="#c9a14a"/>`).join('')}</svg>`);
}
// Pequeñas melodías de prueba (onda cuadrada, 8 bits) para enseñar la pestaña Música.
function melody(notes, bpm = 140) {
  const sr = 11025, beat = 60 / bpm / 2, data = [];
  for (const n of notes) {
    const len = Math.round(sr * beat), f = n ? 440 * Math.pow(2, (n - 69) / 12) : 0;
    for (let i = 0; i < len; i++) {
      const env = Math.max(0, 1 - i / len) * 0.8 + 0.2;
      const v = f ? ((Math.floor(i * f * 2 / sr) % 2) ? 1 : -1) * 34 * env : 0;
      data.push(128 + Math.round(v));
    }
  }
  const b = Buffer.alloc(44 + data.length);
  b.write('RIFF', 0); b.writeUInt32LE(36 + data.length, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr, 28);
  b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(data.length, 40);
  Buffer.from(data).copy(b, 44);
  return 'data:audio/wav;base64,' + b.toString('base64');
}
const A = [69, 72, 76, 72, 74, 77, 81, 77, 76, 72, 69, 72, 71, 0, 67, 0];
const B = [60, 64, 67, 72, 67, 64, 62, 65, 69, 74, 69, 65, 64, 67, 71, 76];
const C = [57, 0, 57, 60, 64, 0, 62, 60, 59, 0, 59, 62, 65, 64, 62, 59];
const tune = (m, reps) => melody(Array(reps).fill(m).flat());

const discs = new Set(['ps1', 'xbox']);
for (const g of lib.games) {
  g.cover = fileUri(g.cover);
  g.art = [{ type: 'box_back', src: back(g), label: 'Ejemplo' }, { type: 'media', src: media(g, discs.has(g.platform)), label: 'Ejemplo' }];
  g.screenshots = []; g.manualPages = []; g.trailers = []; g.logo = ''; g.manualUrl = ''; g.soundtrack = []; g.soundtracks = []; g.video = ''; g.background = '';
}
const ct = lib.games.find((g) => g.id === 'chrono-trigger');
const jpCover = svgUri(fs.readFileSync(path.join(R, 'defaults/library', 'covers/chrono-trigger.svg'), 'utf8').replace(/#c0392b|#2980b9|#27ae60|#8e44ad|#d35400|#16a085|#2c3e50/, '#b71c1c').replace('Chrono Trigger', 'クロノ・トリガー'));
ct.versions = [
  { id: 'v1', name: 'Chrono Trigger (USA)', title: 'Chrono Trigger', region: 'USA', languages: 'English', serial: 'SNS-ACTE-USA', flags: '', preferred: true, cover: ct.cover, logo: '', art: [] },
  { id: 'v2', name: 'Chrono Trigger (Japan)', title: 'Chrono Trigger (クロノ・トリガー)', region: 'Japan', languages: 'Japanese', serial: 'SHVC-ACTJ-JPN', flags: '', preferred: false, cover: jpCover, logo: '', art: [] },
];
for (const g of lib.games) g.versions = g.versions || [];
// Compositores reales de cada juego (las melodías son de prueba) para que se vea la página de compositores.
const st = (title, composers, tracks) => ({ title, composers, date: '', catalog: '', cover: '', tracks });
const find = (id) => lib.games.find((g) => g.id === id);
find('chrono-trigger').soundtracks = [st('Banda sonora de ejemplo', 'Yasunori Mitsuda, Nobuo Uematsu', [
  { disc: 1, track: 1, title: 'Tema principal', duration: 7, url: tune(A, 2), src: 'a.wav' },
  { disc: 1, track: 2, title: 'Pueblo', duration: 7, url: tune(B, 2), src: 'b.wav' },
  { disc: 1, track: 3, title: 'Mazmorra', duration: 7, url: tune(C, 2), src: 'c.wav' },
  { disc: 1, track: 4, title: 'Pista sin audio en el archivo', duration: 154, url: '', src: '' }])];
find('super-metroid').soundtracks = [st('Banda sonora de ejemplo', 'Kenji Yamamoto, Minako Hamano', [
  { disc: 1, track: 1, title: 'Planeta', duration: 7, url: tune(C, 2), src: 'c.wav' },
  { disc: 1, track: 2, title: 'Ripeo de consola (.spc)', duration: 0, url: 'x', src: 'x.spc' }])];
for (const g of lib.games) for (const al of g.soundtracks) for (const t of al.tracks) { if (t.url === 'x') t.url = 'data:,'; }

const themes = {};
for (const name of ['cine', 'orbita', 'provisional']) {
  const json = JSON.parse(rd(`defaults/themes/${name}/theme.json`));
  json.fonts.files = []; // en la web las fuentes vienen de Google Fonts
  const css = rd(`defaults/themes/${name}/theme.css`).replace(/@font-face[^}]*}/g, '');
  themes[name] = { json, css };
}
delete lib._nota;

let html = rd('renderer/index.html');
html = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\n/, '')
  .replace('<title>Archivo</title>', `<title>Archivo</title>
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@400;600;700&family=Manrope:wght@400;600;700;800&family=Unbounded:wght@700&display=swap">`)
  .replace('<link rel="stylesheet" href="base.css">', `<style>${rd('renderer/base.css')}</style>`)
  .replace('<link rel="stylesheet" href="angelito.css">', `<style>${rd('renderer/angelito.css')}</style>`)
  .replace('<style id="theme-css"></style>', `<style id="theme-css"></style>\n  <style id="web-mobile">${rd('web/mobile.css')}</style>`);
const inline = (f) => `<script>${rd('renderer/' + f).replace(/<\/script/g, '<\\/script')}</script>`;
html = html.replace(/  <script src="input.js"><\/script>[\s\S]*<script src="app.js"><\/script>/,
  `<script>window.__BOXSHELF_WEB__ = ${JSON.stringify({ library: lib, themes }).replace(/</g, '\\u003c')};</script>
  <script>${rd('web/shim.js')}</script>
  ${['input.js', 'music.js', 'ambient.js', 'sonidos-menu.js', 'theme.js', 'app.js'].map(inline).join('\n  ')}`);
// Extensiones (diario, Wrapped…): su CSS va al head y su JS se ejecuta cuando la app lo pida.
const extDir = path.join(R, 'renderer/ext');
const extFiles = fs.existsSync(extDir) ? fs.readdirSync(extDir).sort() : [];
const extCss = extFiles.filter((f) => f.endsWith('.css')).map((f) => rd('renderer/ext/' + f)).join('\n');
const extJs = extFiles.filter((f) => f.endsWith('.js')).map((f) => `(function(){${rd('renderer/ext/' + f)}\n})();`).join('\n');
html = html.replace('<style id="web-mobile">', `<style id="ext-css">${extCss}</style>\n  <style id="web-mobile">`);
html = html.replace('<script>window.__BOXSHELF_WEB__', `<script>window.__BOXSHELF_EXT__ = function () {${extJs.replace(/<\/script/g, '<\\/script')}\n};</script>\n  <script>window.__BOXSHELF_WEB__`);
// Ese bloque de html/head/body lo pone el publicador; dejamos solo el contenido.
html = html.replace(/<!doctype html>\s*<html[^>]*>\s*<head>\s*/i, '').replace(/<\/head>\s*<body>/, '').replace(/<\/body>\s*<\/html>\s*$/, '');
fs.mkdirSync(path.join(__dirname, 'dist'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'dist/Archivo.html'), html);
console.log('ok', (html.length / 1024).toFixed(0) + ' KB');
