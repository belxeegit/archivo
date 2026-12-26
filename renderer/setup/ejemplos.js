// relicario 3.8.0 — Setups de ejemplo para no empezar de cero, hechos con lo que tú tengas: tus juegos, tus cartas y tus modelos.
// Medidas en mm: x a la derecha, z hacia ti, y altura en la pared. Si algo no cabe donde dice, deco.js lo pone en el hueco más cercano.
const Z = /zelda/i, PS = /^ps[1-4]$/, NIN = /^(snes|n64|nes|gc)$/;
// j: juego (nombre, consola) · p: póster · c: carta (nombre o juego) · v: modelo de la Vitrina · k: cosa de la app
const HYRULE = [
  { id: 1, k: 'balda-l', x: 830, y: 590 }, { p: Z, x: -720, y: 560 }, { p: Z, x: -345, y: 580, v: 1 },
  { j: Z, c: NIN, s: 'b1', x: 490, z: -495, r: 0.12 }, { j: Z, c: NIN, s: 'b1', x: 690, z: -495, r: -0.1 }, { j: Z, c: NIN, s: 'b1', x: 890, z: -495, r: -0.12 }, { k: 'aloe', s: 'b1', x: 1140, z: -490, e: 0.8 },
  { k: 'tubo', x: -780, z: -300, r: 0.55 }, { k: 'x-gc', x: -470, z: -60, r: 0.35 }, { ca: Z, x: -300, z: 150, r: 0.12 }, { k: 'x-gba', x: 700, z: 130, r: -0.25 }, { k: 'planta', x: 930, z: -330 }, { ca: Z, x: 880, z: 120, r: -0.2 }, { vi: Z, s: 'tv', x: 40, z: -230, r: 0.15 },
  { j: Z, c: /./, s: 'h0', x: -700, z: 60, r: 0.12 }, { j: /mario/i, c: NIN, s: 'h0', x: -440, z: 60, r: -0.06 }, { k: 'x-nes', s: 'h1', x: 90, z: 60 }, { k: 'radio', s: 'h2', x: 790, z: 90, e: 0.75 }];
const NOCHE = [
  { id: 1, k: 'balda-c', x: 640, y: 640 }, { p: /metal gear|solid/i, x: -430, y: 585 }, { p: /silent hill|resident|final fantasy/i, x: -800, y: 560 }, { p: /shadow of the colossus|ico|bloodborne|souls/i, x: 1080, y: 575 },
  { j: /metal gear|resident evil/i, c: PS, s: 'b1', x: 500, z: -495, r: 0.1 }, { j: /silent hill|castlevania/i, c: PS, s: 'b1', x: 660, z: -495 }, { ca: /colossus|ico|final fantasy/i, s: 'b1', x: 820, z: -495, r: -0.1 },
  { k: 'lava', x: -700, z: -260, v: 1 }, { vi: /final fantasy|metal gear/i, s: 'tv', x: -25, z: -230, r: 0.2 }, { k: 'pato', s: 'tv', x: 215, z: -230, r: -0.4 }, { j: /final fantasy/i, c: PS, x: -420, z: 40, r: 0.25 }, { k: 'walkman', x: 760, z: 110, r: -0.3 }, { k: 'flexo', x: 900, z: -280, r: 3.14 }, { k: 'x-ps2', s: 'h0', x: -600, z: 60 }];
const DOMINGO = [
  { id: 1, k: 'balda-c', x: 830, y: 700 }, { p: /animal crossing/i, x: -790, y: 640 }, { p: /mario|earthbound|kirby/i, x: -420, y: 620, v: 2, r: -0.02 }, { p: /pok[eé]mon|wind waker|stardew/i, x: 640, y: 440, v: 1 },
  { j: /mario|kirby/i, c: /./, s: 'b1', x: 720, z: -495, r: 0.1 }, { j: /donkey kong|pok[eé]mon/i, c: /./, s: 'b1', x: 930, z: -495, r: -0.1 },
  { k: 'x-gb', x: -330, z: 140, r: 0.2 }, { k: 'planta', x: -760, z: -300 }, { k: 'radio', x: 760, z: -330, r: -0.15 }, { j: /mario kart|animal crossing/i, c: /./, x: -560, z: 60, r: 0.3 }, { vi: /mario|animal crossing|zelda/i, s: 'tv', x: 40, z: -230, r: 0.1 }, { k: 'pato', s: 'tv', x: 215, z: -230, r: -0.3 }, { k: 'aloe', x: 1020, z: 60 }, { k: 'x-nds', x: 740, z: 150, r: -0.3 }];
export function ejemplos() {
  const E = [['Hyrule', 'ej-0.webp', { luz: 'tarde', pared: 'verde', mueble: 'nogal', tira: 'no' }, HYRULE], ['Noche de PlayStation', 'ej-1.webp', { luz: 'noche', pared: 'azul', mueble: 'negro', tira: 'morada' }, NOCHE], ['Tarde de domingo', 'ej-2.webp', { luz: 'dia', pared: 'crema', mueble: 'roble', tira: 'no' }, DOMINGO], ['Vacío', 'ej-3.webp', { luz: 'dia', pared: 'gris', mueble: 'nogal', tira: 'no' }, []]];
  return E.map(([t, img, c, l]) => ({ ej: 1, t, img, s: l.length ? 'Con tus juegos, tus cartas y tu Vitrina' : 'Empieza de cero', haz: (L) => ({ c, l: rellena(l, L) }) }));
}
// Lo que pide cada hueco: primero lo que encaja por nombre, luego algo parecido, y si no hay nada, el hueco se queda libre.
function rellena(l, L) {
  const ya = new Set(), txt = (q) => `${q.t} ${q.s || ''}`, coge = (lista, ...f) => { for (const g of f) { const q = lista.find((x) => !ya.has(x.k.slice(2)) && g(x)); if (q) { ya.add(q.k.slice(2)); return q; } } return null; };
  return l.map((h, i) => {
    const { j, c, p, ca, vi, k, ...o } = h; let q = k;
    if (j) q = coge(L.juegos, (x) => c.test(x.p) && j.test(x.t) && x.img, (x) => c.test(x.p) && x.img); else if (p) q = coge(L.posters, (x) => p.test(txt(x)), () => true); else if (ca) q = coge(L.cartas, (x) => ca.test(txt(x)), () => true); else if (vi) q = coge(L.figuras, (x) => vi.test(txt(x)), () => true);
    if (q && q.k) q = q.k; return q && { z: 0, y: 0, r: 0, e: 1, v: 0, ...(vi ? { t: 1 } : {}), s: p || /^balda/.test(q) ? 'pared' : 'mesa', ...o, id: h.id || 100 + i, k: q };
  }).filter(Boolean);
}
