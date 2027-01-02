// relicario — Qué sale en una «Balda con tus juegos» de «Tu setup»: unos cuantos de los tuyos, de lomo, apoyados y en pila, con el álbum de
// cartas y una planta. Solo dice qué va y en qué orden; las medidas las toma deco.js cuando cada caja ya está hecha.
const ALTAS = ['ps2', 'ps3', 'gc', 'wii', 'ps4', 'x360', 'switch', 'ps1', 'dc', 'nds', '3ds', 'psp'];
// Repartidos por la lista, y no los primeros de la A: una consola por grupo, para que los lomos hagan juego.
function grupos(L) {
  const m = new Map(); for (const q of L.juegos) if (q.g && q.g.cover) (m.get(q.p) || m.set(q.p, []).get(q.p)).push(q); const v = (p) => { const i = ALTAS.indexOf(p); return i < 0 ? 99 : i; };
  return [...m].sort((a, b) => (v(a[0]) > 90) - (v(b[0]) > 90) || Math.min(b[1].length, 24) - Math.min(a[1].length, 24) || v(a[0]) - v(b[0])).map(([, l]) => l);
}
const reparte = (l, n, ya) => { const o = [], q = l.filter((x) => !ya.has(x.k)), s = Math.max(1, q.length / n); for (let i = 0; i < n && Math.floor(i * s) < q.length; i++) { const x = q[Math.floor(i * s)]; ya.add(x.k); o.push(x); } return o; };
export function juegosPara(cual, c, { LISTA, hayAlbum }) {
  const G = grupos(LISTA), ya = new Set(c.puestos || []), coge = (i, n) => { const o = []; for (let k = 0; k < G.length && o.length < n; k++) o.push(...reparte(G[(i + k) % G.length], n - o.length, ya)); return o; }, pisos = cual === 'libreria' ? (c.M.orden || [0]).slice(0, 4) : [0], l = [];
  pisos.forEach((piso, k) => {
    const pon = (q, v, o = {}) => l.push({ k: q.k, v, piso, ...o }); if (!G.length) return;
    const pila = (i, n = 4) => coge(i, n).forEach((q, j) => pon(q, 1, { p: j > 0, h: 14 })), fila = (i, n, inclina) => coge(i, n).forEach((q, j, a) => pon(q, inclina && j === a.length - 1 ? 4 : 3, { h: j ? 0.5 : 14 }));
    const planta = (e) => l.push({ k: 'aloe', v: 0, piso, h: 16, e });
    if (cual !== 'libreria') { pila(1); fila(0, 10, true); if (!hayAlbum) l.push({ k: 'album', v: 0, piso, h: 12 }); fila(0, 4, false); planta(0.85); fila(2, 7, true); pila(3, 3); } // el álbum, solo aquí: entre dos baldas de la librería no cabe de pie
    else if (k === 0) { pila(1); fila(0, 12, true); planta(0.7); fila(0, 7, true); pila(3, 3); } else if (k === 1) { fila(1, 13, true); pila(0); fila(2, 9, true); } else if (k === 2) { fila(0, 9, true); fila(2, 8, false); pila(2); fila(3, 4, true); } else { pila(3, 3); pila(0, 5); fila(1, 7, true); }
  }); return l;
}
// Lo mismo, con los juegos que has elegido (qs, las fichas de la lista) y lo demás que ya había puesto (otras: álbum y planta, como están).
// Los de una misma consola van juntos; las pilas salen de las consolas con menos.
export const CABEN = { balda: 32, libreria: 90 };
export function conEstos(cual, c, qs, otras = []) {
  const m = new Map(); for (const q of qs) (m.get(q.p) || m.set(q.p, []).get(q.p)).push(q); const L = [...m.values()].sort((a, b) => b.length - a.length).flat(), l = [], al = otras.find((o) => o.k === 'album'), resto = otras.filter((o) => o !== al);
  const piso = (p, n, modo) => {
    const pon = (q, v, o) => l.push({ k: q.k, v, piso: p, ...o }), fila = (k, inclina) => L.splice(0, k).forEach((q, j, a) => pon(q, inclina && a.length > 2 && j === a.length - 1 ? 4 : 3, { h: j ? 0.5 : 14 })), pila = (k) => k && L.splice(-k).forEach((q, j) => pon(q, 1, { p: j > 0, h: 14 })), extra = (o) => o && l.push({ ...o, piso: p, h: 14 });
    const mas = Math.max(0, n - 26), p1 = n >= 12 ? Math.min(6, 4 + Math.ceil(mas / 3)) : 0, p2 = n >= 19 ? Math.min(6, 3 + Math.floor(mas / 3)) : 0, r = n - p1 - p2, a = r < 7 ? r : Math.ceil(r * [0.5, 0.62, 0.42][modo % 3]), b = Math.min(r - a, modo === 0 && al && !p ? Math.ceil(r * 0.18) : r - a), d = r - a - b;
    if (modo !== 1) pila(p1); fila(a, true); if (modo === 0) extra(al); if (modo === 1) pila(p1); fila(b, !d); if (modo === 0) resto.forEach(extra); if (modo === 2) pila(p2); fila(d, true); if (modo !== 2) pila(p2);
  };
  if (cual !== 'libreria') { piso(0, L.length, 0); return l; }
  const P = c.M.orden.slice(0, -1), N = L.length, n = Math.max(1, Math.min(P.length, Math.ceil(N / 22))), k0 = Math.floor(N / n); for (let i = 0; i < n; i++) piso(P[i], i < N % n ? k0 + 1 : k0, i); return l;
}
