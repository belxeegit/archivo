// relicario 4.14.1 — cómo se llama un juego de PS4 o Switch en ScreenScraper. Allí no hay nombres de ROM con los que preguntar,
// y su buscador solo encuentra el texto tal cual, con sus dos puntos y sus guiones. IGDB dice «Horizon Zero Dawn» y ellos
// «Horizon - Zero Dawn»; IGDB, «Resident Evil Village» y ellos «Resident Evil: Village». Y a veces solo tienen una edición:
// «Hollow Knight: Voidheart Edition». Aquí se decide qué buscar (queries) y si lo que llega es ese juego (match).
'use strict';
const fold = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[™®©]/g, '').replace(/[’`´]/g, "'").replace(/\s+/g, ' ').trim();
const ROMAN = { ii: 2, iii: 3, iv: 4, vi: 6, vii: 7, viii: 8, ix: 9, xi: 11, xii: 12, xiii: 13, xiv: 14, xv: 15 };
// «Walking Dead, The - Destinies» → «The Walking Dead - Destinies»; «Marvel's» = «Marvel».
const words = (s) => fold(s).replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/^(.*?), (the|an?)\b/i, '$2 $1').toLowerCase().replace(/&/g, ' and ')
  .replace(/'s\b/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^the /, '').split(' ').filter(Boolean).map((w) => String(Object.hasOwn(ROMAN, w) ? ROMAN[w] : w));

// Lo que puede sobrar detrás del título sin que deje de ser el mismo juego. Nada de packs, pases ni remasterizaciones: en IGDB van
// aparte. Una palabra suelta solo vale justo delante de «Edition» («Voidheart Edition»).
const EDITION = new Set(('game of the year goty definitive complete special deluxe digital gold golden ultimate royal limited standard enhanced collectors collector '
  + 'day one launch premium platinum legendary anniversary final directors director extended nintendo switch playstation ps4 console steelbook the and').split(' '));
function isEdition(tail) {
  const last = tail[tail.length - 1], rest = tail.slice(0, -1);
  if (last === 'celebration') return rest.length > 0 && rest.every((w) => /^\d+(st|nd|rd|th)?$/.test(w) || w === 'year' || w === 'anniversary');
  if (last !== 'edition' && last !== 'cut') return tail.join(' ') === 'game of the year' || tail.join(' ') === 'goty';
  const odd = rest.filter((w) => !EDITION.has(w) && !/^\d+(st|nd|rd|th)$/.test(w));
  return !odd.length || (last === 'edition' && rest.length === 1 && !/\d/.test(odd[0]));
}
// 2 = el mismo nombre, 1 = una edición suya, 0 = otro juego.
function match(name, title) {
  const n = words(name), t = words(title);
  if (!n.length || !t.length) return 0;
  if (n.join('') === t.join('')) return 2;
  return n.length > t.length && t.every((w, i) => w === n[i]) && isEdition(n.slice(t.length)) ? 1 : 0;
}

// Qué buscar, de lo más seguro a lo más suelto. Cada búsqueda gasta una petición: max pone el tope.
function queries(title, max = 6) {
  const t = fold(String(title).replace(/\(.*?\)|\[.*?\]/g, ' ')), out = [];
  const add = (q) => { q = q.replace(/^[\s:–—-]+|[\s:–—-]+$/g, '').trim(); if (q.replace(/\bthe\b/gi, '').trim().length >= 4 && !out.some((o) => o.toLowerCase() === q.toLowerCase())) out.push(q); };
  const bare = t.replace(/^the /i, '');
  const cut = /^(.+?)\s*(?::|\s[-–—]\s)\s*(.+)$/.exec(bare);
  add(bare);
  if (cut) { // «A: B»: el mismo con el otro signo, y cada mitad
    const [, a, b] = cut;
    add(a); add(b); add(`${a}: ${b}`); add(`${a} - ${b}`); add(`${a} ${b}`);
  } else { // sin signo no se sabe dónde lo ponen ellos: se busca por trozos
    const w = bare.split(' '), n = w.length, last = w[n - 1];
    if (n > 1) {
      if (last.length >= 5 && !/^(edition|remastered|collection|deluxe|redux|remake|royal|golden)$/i.test(last)) add(last);
      add(w.slice(0, Math.ceil(n / 2)).join(' '));
      add(w.slice(0, n - 1).join(' '));
      add(w.slice(-2).join(' '));
      add(w.slice().sort((a, b) => b.length - a.length)[0]);
      if (w[0].length >= 4) add(w[0]);
    }
  }
  return out.slice(0, max);
}
module.exports = { match, queries, words };
