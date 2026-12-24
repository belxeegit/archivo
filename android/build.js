// Prepara la carpeta www/ de «relicario escáner» (la app del móvil desde la 1.1): copia android/escaner/ y las
// fuentes del tema Cine. Uso: node android/build.js   →   android/build/www/
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..');
const OUT = path.join(__dirname, 'build', 'www');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
fs.cpSync(path.join(__dirname, 'escaner'), OUT, { recursive: true });
// 1.5: para la copia ligera, el móvil reconoce cajas él solo (huella.js, la misma del PC) y enseña las curiosidades de serie
fs.copyFileSync(path.join(R, 'huella.js'), path.join(OUT, 'huella.js'));
fs.copyFileSync(path.join(R, 'renderer', 'ext', 'curiosidades-datos.js'), path.join(OUT, 'curiosidades-datos.js'));
// 3.4.4: el porcentaje y el tiempo restante se calculan igual que en el PC
fs.copyFileSync(path.join(R, 'renderer', 'tiempo.js'), path.join(OUT, 'tiempo.js'));
// 2.29.0: la app de GitHub con la que se entra es la misma que en el PC
const nubeJs = path.join(OUT, 'nube.js');
fs.writeFileSync(nubeJs, fs.readFileSync(nubeJs, 'utf8').replace('__CLIENT_ID__', require('../entrar').CLIENT_ID));
// 2.27.0: el sobre y las cartas se ven igual que en el PC (mismo CSS); de angelito.css, solo las imágenes de los logos
for (const f of ['sobres.css', 'foils.css']) fs.copyFileSync(path.join(R, 'renderer', 'ext', f), path.join(OUT, f));
const logos = /:root \{[\s\S]*?\n\}/.exec(fs.readFileSync(path.join(R, 'renderer', 'angelito.css'), 'utf8'));
if (!logos) throw new Error('No encuentro los logos en renderer/angelito.css');
fs.writeFileSync(path.join(OUT, 'logos.css'), logos[0] + '\n');
fs.mkdirSync(path.join(OUT, 'fuentes'), { recursive: true });
for (const f of ['Manrope-Regular.ttf', 'Manrope-Bold.ttf', 'Unbounded-Bold.ttf']) fs.copyFileSync(path.join(R, 'defaults', 'themes', 'cine', 'fuentes', f), path.join(OUT, 'fuentes', f));
const pkg = JSON.parse(fs.readFileSync(path.join(R, 'package.json'), 'utf8'));
const build = JSON.parse(fs.readFileSync(path.join(__dirname, 'version.json'), 'utf8')).build;
console.log('www listo:', OUT, '·', pkg.version + '-a' + build);
