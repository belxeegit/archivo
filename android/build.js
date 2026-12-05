// Prepara la carpeta www/ de la app de Android con la MISMA interfaz del PC (renderer/), sin tocarla:
// copia renderer/, los temas y datos de serie (defaults/), y añade shim.js (sustituye a main.js/preload.js),
// los ajustes de móvil de la versión web (web/mobile.css) y android.css.
// Uso: node android/build.js   →   android/build/www/
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..');
const OUT = path.join(__dirname, 'build', 'www');
const rd = (p) => fs.readFileSync(path.join(R, p), 'utf8');

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
fs.cpSync(path.join(R, 'renderer'), OUT, { recursive: true });
fs.cpSync(path.join(R, 'defaults', 'themes'), path.join(OUT, 'themes'), { recursive: true });
fs.cpSync(path.join(R, 'defaults', 'library'), path.join(OUT, 'library'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'defaults'), { recursive: true });
fs.copyFileSync(path.join(R, 'defaults', 'platforms.json'), path.join(OUT, 'defaults', 'platforms.json'));
fs.cpSync(path.join(R, 'defaults', 'platform-logos'), path.join(OUT, 'defaults', 'platform-logos'), { recursive: true });
fs.copyFileSync(path.join(R, 'web', 'mobile.css'), path.join(OUT, 'mobile.css'));
fs.copyFileSync(path.join(__dirname, 'android.css'), path.join(OUT, 'android.css'));
fs.copyFileSync(path.join(__dirname, 'shim.js'), path.join(OUT, 'shim.js'));

const pkg = JSON.parse(rd('package.json'));
const themes = fs.readdirSync(path.join(R, 'defaults', 'themes')).filter((t) => fs.existsSync(path.join(R, 'defaults', 'themes', t, 'theme.json')));
const ext = fs.existsSync(path.join(R, 'renderer', 'ext'))
  ? fs.readdirSync(path.join(R, 'renderer', 'ext')).filter((f) => /\.(js|css)$/.test(f)).sort().map((f) => 'ext/' + f) : [];
const platformLogos = {};
for (const f of fs.readdirSync(path.join(R, 'defaults', 'platform-logos'))) if (f.endsWith('.svg')) platformLogos[f.slice(0, -4)] = 'defaults/platform-logos/' + f;
const build = JSON.parse(fs.readFileSync(path.join(__dirname, 'version.json'), 'utf8')).build;
const manifest = { version: pkg.version + '-a' + build, themes, ext, platformLogos };

let html = rd('renderer/index.html');
const csp = /<meta http-equiv="Content-Security-Policy"[^>]*>/;
if (!csp.test(html)) throw new Error('index.html ha cambiado: no encuentro la CSP');
html = html.replace(csp, `<meta http-equiv="Content-Security-Policy" content="default-src 'self' data: blob:; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob: https:; media-src 'self' data: blob: https:; connect-src 'self' https: data: blob:">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`);
html = html.replace('<style id="theme-css"></style>', '<style id="theme-css"></style>\n  <link rel="stylesheet" href="mobile.css">\n  <link rel="stylesheet" href="android.css">');
if (!html.includes('<script src="input.js"></script>')) throw new Error('index.html ha cambiado: no encuentro input.js');
fs.writeFileSync(path.join(OUT, 'relicario.js'), `window.__RELICARIO__ = ${JSON.stringify(manifest)};\n`);
html = html.replace('<script src="input.js"></script>', '<script src="relicario.js"></script>\n  <script src="shim.js"></script>\n  <script src="input.js"></script>');
fs.writeFileSync(path.join(OUT, 'index.html'), html);
console.log('www listo:', OUT, '·', manifest.version, '·', themes.join(', '), '·', ext.length, 'extensiones');
