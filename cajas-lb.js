// relicario 5.2.1 — contraportadas y lomos de PS4 y Switch que ScreenScraper no tiene. De PS4 le faltan las de la mayoría de los
// juegos, también de muchos muy conocidos; LaunchBox tiene las de unos cuantos de ellos y sus imágenes se bajan sin cuenta.
// Qué hay se sabe por defaults/cajas-launchbox.json (se rehace con tools/cajas-launchbox/genera.py), así que no se pregunta por
// los que no están. Solo valen si el nombre coincide, como en ScreenScraper (nombre-ss.js).
'use strict';
const fs = require('fs');
const path = require('path');
const { match, words } = require('./nombre-ss');

const URL_LB = process.env.ALEJANDRIA_LB_URL || 'https://images.launchbox-app.com/';
const FILE = path.join(__dirname, 'defaults', 'cajas-launchbox.json');
// Ancho entre alto de la contraportada de cada consola: fuera las de cajas especiales o mal recortadas.
const SHAPE = { ps4: [0.72, 0.88], switch: [0.54, 0.7] };
const key = (w) => w.join('');

let index = null;
function load() {
  if (index) return index;
  index = {};
  let data = {}; try { data = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { /* sin lista: como si no hubiera ninguna */ }
  for (const [p, list] of Object.entries(data)) {
    const same = new Map(), edition = new Map(); // nombre tal cual → juegos; nombre sin la coletilla de la edición → juegos
    const add = (m, k, x) => { if (m.has(k)) m.get(k).push(x); else m.set(k, [x]); };
    for (const [names, year, back, backEd, spine, spineEd] of list) {
      const x = { year, box_back: back ? { url: URL_LB + back, ed: backEd } : null, box_spine: spine ? { url: URL_LB + spine, ed: spineEd } : null };
      for (const n of names) {
        const w = words(n); if (!w.length) continue;
        add(same, key(w), x);
        for (let i = 1; i < w.length; i++) { const t = w.slice(0, i); if (match(w.join(' '), t.join(' ')) === 1) add(edition, key(t), x); }
      }
    }
    index[p] = { same, edition };
  }
  return index;
}
// { box_back: { url, ed } | null, box_spine: … } de un juego, o null. Con dos del mismo nombre («Resident Evil 4») vale el de año
// más cercano. Si la caja es de antes que el juego, o de muchos años después, es de otro («Resident Evil 4», 2016 y 2023).
function find(g) {
  const I = load()[g.platform]; if (!I) return null;
  const k = key(words(g.title)), later = (x) => (g.year && x.year ? x.year - g.year : 0);
  const near = (l) => (l || []).filter((x) => later(x) >= -2 && later(x) <= 15).sort((a, b) => Math.abs(later(a)) - Math.abs(later(b)))[0];
  return (k && (near(I.same.get(k)) || near(I.edition.get(k)))) || null;
}
// ¿Tiene forma de contraportada o de lomo de esa consola? d: { w, h } o null si no se sabe.
function fits(platform, face, d) {
  if (!d || !d.w || !d.h) return false;
  const s = SHAPE[platform] || [0, Infinity], r = d.w / d.h;
  return face === 'box_back' ? r >= s[0] && r <= s[1] : Math.min(r, 1 / r) <= 0.16;
}
module.exports = { find, fits };
