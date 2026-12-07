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
fs.mkdirSync(path.join(OUT, 'fuentes'), { recursive: true });
for (const f of ['Manrope-Regular.ttf', 'Manrope-Bold.ttf', 'Unbounded-Bold.ttf']) fs.copyFileSync(path.join(R, 'defaults', 'themes', 'cine', 'fuentes', f), path.join(OUT, 'fuentes', f));
const pkg = JSON.parse(fs.readFileSync(path.join(R, 'package.json'), 'utf8'));
const build = JSON.parse(fs.readFileSync(path.join(__dirname, 'version.json'), 'utf8')).build;
console.log('www listo:', OUT, '·', pkg.version + '-a' + build);
