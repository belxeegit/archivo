// relicario 4.15.0 — Más muebles donde poner cosas, como los de IKEA y a su tamaño. De pie, a los lados del mueble: estantería de cubos,
// librería, estantería de metal y cristal, rejilla, carrito y mesita. En la pared: balda gruesa, repisa para carátulas, tablero de agujeros y cubo. Medidas en mm.
// «estantes» dice dónde se pueden dejar cosas, siempre con lo de arriba del todo al final; «orden», por dónde se empieza a llenar.
import * as T from '../vendor/three/three.module.min.js';
import { tabla, MADERAS } from './cuarto.js';
const std = (o) => new T.MeshStandardMaterial(o), traspasa = () => {};
// Los lisos van lacados; los de madera usan las fotos del cuarto.
const COLORES = [['Blanco', 'blanco', 0xdedbd3], ['Negro', 'blanco', 0x1d1d20], ['Amarillo', 'blanco', 0xd9a019], ['Rojo', 'blanco', 0xa32a20], ['Petróleo', 'blanco', 0x1f5f66], ['Rosa', 'blanco', 0xc98a86], ['Roble', 'roble', 0xdcc8ab], ['Nogal', 'nogal', 0x7a5c49]];
export const ACABADO = COLORES.map((c) => c[0]);
// La foto del roble lleva la veta de arriba abajo y la del nogal, de lado a lado: se gira una copia para que en las dos corra a lo largo de la tabla.
const giradas = new Map(); export const aLoLargo = (n, t) => { if (!t || n !== 'roble') return t; if (!giradas.has(t)) { const c = t.clone(); c.rotation = Math.PI / 2; c.needsUpdate = true; giradas.set(t, c); } return giradas.get(t); };

// Un mueble: el grupo, su madera (k: más oscura, para las traseras) y una forma corta de poner tablas. Las fotos de la madera son las del cuarto y no se sueltan.
export function taller(v) {
  const G = new T.Group(), mats = [], mat = (m) => { mats.push(m); return m; }, [, n, col] = COLORES[v] || COLORES[0], M = MADERAS[n];
  const madera = (k = 1) => { const m = mat(std({ map: aLoLargo(n, M.m[0]), roughnessMap: aLoLargo(n, M.m[1]), normalMap: M.nor ? M.m[2] : null, color: col, roughness: M.rug })); m.normalScale.setScalar(M.nor); m.color.multiplyScalar(k); return m; }, lisa = madera();
  const pon = (w, h, d, x, y, z, m = lisa, b = 1.2) => { const o = tabla(w, h, d, m, b); o.position.set(x, y, z); G.add(o); return o; };
  const metal = (m = 0.15) => mat(std({ color: col, roughness: 0.42, metalness: m }));
  return { G, mat, madera, metal, pon, tira: () => { G.traverse((o) => o.geometry && o.geometry.dispose()); for (const m of mats) m.dispose(); } };
}
const sitio = (y, alto, x0, x1, z0, z1) => ({ y, alto, x0, x1, z0, z1 });

// Estantería de cubos: marco grueso, tabiques finos y abierta por detrás. Uno de cada dos cubos lleva su balda en medio, para lo bajito.
function cubos(v, cols, filas) {
  const { G, pon, tira } = taller(v), D = 390, B = 38, t = 16, C = 336.5, F = 335, W = cols * C + (cols - 1) * t + 2 * B, H = filas * F + (filas - 1) * t + 2 * B, e = [];
  for (const y of [B / 2, H - B / 2]) pon(W, B, D, 0, y, 0); for (const s of [-1, 1]) pon(B, H - 2 * B, D, s * (W - B) / 2, H / 2, 0);
  for (let i = 1; i < cols; i++) pon(t, H - 2 * B, D - 4, -W / 2 + B + i * (C + t) - t / 2, H / 2, 0, undefined, 0.8);
  for (let c = 0; c < cols; c++) for (let f = 1; f < filas; f++) pon(C, t, D - 4, -W / 2 + B + C / 2 + c * (C + t), B + f * (F + t) - t / 2, 0, undefined, 0.8);
  for (let f = 0; f < filas; f++) for (let c = 0; c < cols; c++) {
    const x = -W / 2 + B + c * (C + t), y = B + f * (F + t), dos = (f + c) % 2 === 0, m = dos ? (F - 12) / 2 : F, q = (y) => e.push(sitio(y, m - 4, x + 3, x + C - 3, -D / 2 + 6, D / 2 - 6)); q(y); if (dos) { pon(C, 12, D - 14, x + C / 2, y + m + 6, -3, undefined, 0.8); q(y + m + 12); }
  }
  e.push(sitio(H, 1e4, -W / 2 + 4, W / 2 - 4, -D / 2 + 4, D / 2 - 4)); const n = e.length - 1;
  return { o: G, w: W, h: H, d: D, estantes: e, orden: [...Array.from({ length: n }, (_, i) => i).sort((a, b) => Math.abs(e[a].y - H * 0.6) - Math.abs(e[b].y - H * 0.6) || a - b), n], tira };
}
// Librería: zócalo, trasera y siete baldas, dos más que de fábrica: huecos de 22 cm, lo justo para una caja de PS2 o de Switch.
function libreria(v, W) {
  const { G, pon, madera, tira } = taller(v), H = 2020, D = 280, t = 20, Z = 80, n = 8, F = (H - Z - t * (n + 1)) / n, e = [];
  for (const s of [-1, 1]) pon(t, H, D, s * (W - t) / 2, H / 2, 0); pon(W - 2 * t, Z, 16, 0, Z / 2, D / 2 - 30); pon(W - 2 * t, H - Z, 4, 0, Z + (H - Z) / 2, -D / 2 + 5, madera(0.93), 0.5);
  for (let i = 0; i <= n; i++) pon(W - 2 * t, t, D - 14, 0, Z + t / 2 + i * (F + t), i === n ? 0 : 3);
  for (let i = 0; i < n; i++) e.push(sitio(Z + t + i * (F + t), F - 5, -W / 2 + t + 3, W / 2 - t - 3, -D / 2 + 9, D / 2 - 6)); e.push(sitio(H, 1e4, -W / 2 + 4, W / 2 - 4, -D / 2 + 4, D / 2 - 4));
  return { o: G, w: W, h: H, d: D, estantes: e, orden: [4, 3, 5, 2, 6, 1, 7, 0, 8], tira };
}
// Estantería de metal: tapa y base negras y cinco baldas de cristal, dos más que de fábrica.
function metal() {
  const { G, mat, pon, tira } = taller(1), n = 6, W = 510, D = 360, H = 1750, P = 18, BASE = 60, t = 18, F = (H - BASE - t) / n, e = [], hierro = mat(std({ color: 0x17171a, roughness: 0.5, metalness: 0.4 }));
  for (const a of [-1, 1]) { for (const b of [-1, 1]) pon(P, H - t, P, a * (W - P) / 2, (H - t) / 2, b * (D - P) / 2, hierro); for (let i = 0; i < n; i++) pon(P, P, D - 2 * P, a * (W - P) / 2, BASE - t - P / 2 + i * F + (i ? t - 6 : 0), 0, hierro); }
  for (const z of [-1, 1]) pon(W - 2 * P, P, P, 0, H - t - P / 2, z * (D - P) / 2, hierro); pon(W - 2 * P, P, P, 0, BASE - t - P / 2, -(D - P) / 2, hierro);
  pon(W, t, D, 0, H - t / 2, 0); pon(W - 2, t, D - 2, 0, BASE - t / 2, 0);
  const balda = mat(new T.MeshPhysicalMaterial({ color: 0xa9c9c4, roughness: 0.06, transparent: true, opacity: 0.22, depthWrite: false })), canto = mat(std({ color: 0x6fa598, roughness: 0.2, transparent: true, opacity: 0.75 }));
  for (let i = 1; i < n; i++) { const o = new T.Mesh(new T.BoxGeometry(W - 8, 6, D - 8), [canto, canto, balda, balda, canto, canto]); o.position.set(0, BASE + i * F - 3, 0); o.receiveShadow = true; o.raycast = traspasa; G.add(o); }
  for (let i = 0; i < n; i++) e.push(sitio(BASE + i * F, F - (i === n - 1 ? t + P : P + 6) - 5, -W / 2 + P + 3, W / 2 - P - 3, -D / 2 + 6, D / 2 - 6)); e.push(sitio(H, 1e4, -W / 2 + 4, W / 2 - 4, -D / 2 + 4, D / 2 - 4));
  return { o: G, w: W, h: H, d: D, estantes: e, orden: [3, 2, 4, 1, 5, 0, 6], tira };
}
// Rejilla lacada: tubos finos, trasera de malla y cuatro baldas de chapa con el borde levantado.
function malla(v) {
  const { G, mat, metal, pon, tira } = taller(v), W = 600, D = 250, H = 1160, P = 14, BASE = 50, n = 4, F = (H - BASE) / n, m = metal(), e = [];
  for (const a of [-1, 1]) for (const b of [-1, 1]) { const o = new T.Mesh(new T.CylinderGeometry(P / 2, P / 2, H, 20), m); o.position.set(a * (W - P) / 2, H / 2, b * (D - P) / 2); o.castShadow = o.receiveShadow = true; G.add(o); }
  for (let i = 0; i <= n; i++) { const y = BASE + i * F; pon(W - P, 3, D - P, 0, y - 1.5, 0, m, 0.4); for (const b of [-1, 1]) pon(W - P, 18, 3, 0, y - 9, b * (D - P) / 2, m, 0.4); for (const a of [-1, 1]) pon(3, 18, D - P, a * (W - P) / 2, y - 9, 0, m, 0.4); e.push(sitio(y, i < n ? F - 24 : 1e4, -W / 2 + P + 3, W / 2 - P - 3, -D / 2 + P + 2, D / 2 - 6)); }
  // La malla: varillas de verdad, en una sola pieza cada sentido.
  const varas = (g, k, f) => { const o = new T.InstancedMesh(g, m, k), q = new T.Matrix4(); for (let i = 0; i < k; i++) o.setMatrixAt(i, q.setPosition(...f(i))); o.castShadow = o.receiveShadow = true; o.raycast = traspasa; G.add(o); }, z = -(D - P) / 2, a = 30, nx = Math.round((W - 2 * P) / a), ny = Math.round((H - BASE) / a);
  varas(new T.BoxGeometry(2.4, H - BASE, 2.4), nx - 1, (i) => [-(W - 2 * P) / 2 + (i + 1) * (W - 2 * P) / nx, BASE + (H - BASE) / 2, z]); varas(new T.BoxGeometry(W - 2 * P, 2.4, 2.4), ny - 1, (i) => [0, BASE + (i + 1) * (H - BASE) / ny, z + 2]);
  return { o: G, w: W, h: H, d: D, estantes: e, orden: [2, 1, 3, 0, 4], tira };
}
// Carrito de tres bandejas con ruedas.
function carrito(v) {
  const { G, mat, metal, pon, tira } = taller(v), W = 450, D = 350, H = 780, m = metal(), negro = mat(std({ color: 0x18181a, roughness: 0.6 })), e = [], pone = (g, q, x, y, z) => { const o = new T.Mesh(g, q); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; G.add(o); return o; };
  for (const a of [-1, 1]) for (const b of [-1, 1]) { const x = a * (W / 2 - 9), z = b * (D / 2 - 60); pone(new T.CylinderGeometry(8, 8, H - 70, 20), m, x, 70 + (H - 70) / 2, z); pone(new T.CylinderGeometry(30, 30, 20, 28).rotateZ(Math.PI / 2), negro, x, 30, z); pone(new T.BoxGeometry(14, 32, 14), negro, x, 58, z); }
  for (const a of [-1, 1]) pone(new T.CylinderGeometry(8, 8, D - 120, 20).rotateX(Math.PI / 2), m, a * (W / 2 - 9), H - 8, 0);
  const w = W - 34, d = D - 8, al = 62; for (const y of [130, 400, 670]) { pon(w, 4, d, 0, y - 2, 0, m, 0.6); for (const s of [-1, 1]) { pon(w, al, 4, 0, y + al / 2 - 4, s * (d - 4) / 2, m, 1); pon(4, al, d - 8, s * (w - 4) / 2, y + al / 2 - 4, 0, m, 1); } e.push(sitio(y, y < 600 ? 262 : 1e4, -w / 2 + 7, w / 2 - 7, -d / 2 + 7, d / 2 - 7)); }
  return { o: G, w: W, h: H, d: D, estantes: e, orden: [2, 1, 0], tira };
}
// Mesita cuadrada de patas gruesas.
function mesita(v) {
  const { G, pon, tira } = taller(v), W = 550, H = 450, P = 50; pon(W, P, W, 0, H - P / 2, 0, undefined, 2); for (const a of [-1, 1]) for (const b of [-1, 1]) pon(P, H - P, P, a * (W - P) / 2, (H - P) / 2, b * (W - P) / 2);
  return { o: G, w: W, h: H, d: W, estantes: [sitio(H, 1e4, -W / 2 + 4, W / 2 - 4, -W / 2 + 4, W / 2 - 4)], orden: [0], tira };
}

// Lo de la pared va centrado de alto y con la espalda en z = 0.
function gruesa(v) { const { G, pon, tira } = taller(v), W = 1100, H = 50, D = 260; pon(W, H, D, 0, 0, D / 2, undefined, 2); return { o: G, w: W, h: H, d: D, estantes: [sitio(H / 2, 1e4, -W / 2 + 4, W / 2 - 4, 6, D - 4)], orden: [0], tira }; }
// Estrecha y con labio delante, para poner carátulas y cartas de frente.
function repisa(v) { const { G, pon, tira } = taller(v), W = 1150, H = 70, D = 120, t = 13; pon(W, H, t, 0, 0, t / 2); pon(W, t, D - 2 * t, 0, -H / 2 + t / 2, D / 2); pon(W, 32, t, 0, -H / 2 + 16, D - t / 2); return { o: G, w: W, h: H, d: D, estantes: [sitio(-H / 2 + t, 1e4, -W / 2 + 4, W / 2 - 4, t + 2, D - t - 2)], orden: [0], tira }; }
// Tablero de agujeros con dos estantes pequeños.
function tablero(v) {
  const { G, mat, metal, pon, tira } = taller(v), W = 560, D = 110, m = metal(0.05), oscuro = mat(std({ color: 0x0b0b0c, roughness: 0.9 })), e = []; pon(W, W, 6, 0, 0, 17, m, 1); for (const a of [-1, 1]) for (const b of [-1, 1]) pon(24, 24, 14, a * 230, b * 230, 7, m, 0.6);
  const g = new T.CapsuleGeometry(2.6, 10, 3, 10), o = new T.InstancedMesh(g, oscuro, 14 * 14 + 13 * 13), q = new T.Matrix4(); let k = 0; for (let i = 0; i < 27; i++) for (let j = 0; j < 27; j++) if (i % 2 === j % 2) o.setMatrixAt(k++, q.makeScale(1, 1, 0.2).setPosition(-W / 2 + 20 + i * 20, -W / 2 + 20 + j * 20, 20)); o.count = k; o.raycast = traspasa; G.add(o); // las ranuras, a tresbolillo
  for (const y of [-240, 25]) { pon(W - 60, 5, D - 22, 0, y - 2.5, 20 + (D - 22) / 2, m, 0.8); pon(W - 60, 18, 3, 0, y + 6, D - 4, m, 0.6); e.push(sitio(y, y < 0 ? 252 : 250, -W / 2 + 34, W / 2 - 34, 22, D - 7)); }
  return { o: G, w: W, h: W, d: D, estantes: e, orden: [1, 0], tira };
}
function cubo(v) {
  const { G, pon, madera, tira } = taller(v), W = 350, D = 250, t = 16; for (const s of [-1, 1]) { pon(W, t, D, 0, s * (W - t) / 2, D / 2); pon(t, W - 2 * t, D, s * (W - t) / 2, 0, D / 2); } pon(W - 2 * t, W - 2 * t, 6, 0, 0, 8, madera(0.93), 0.5);
  return { o: G, w: W, h: W, d: D, estantes: [sitio(-W / 2 + t, W - 2 * t - 5, -W / 2 + t + 3, W / 2 - t - 3, 14, D - 6), sitio(W / 2, 1e4, -W / 2 + 4, W / 2 - 4, 6, D - 4)], orden: [0, 1], tira };
}

const S = 'Como los de IKEA', pie = { suelo: 1, pegado: 1 }, col = { va: ACABADO }; // pegado: sale con la espalda contra la pared
// v0: el color con el que sale al cogerlo, el mismo de su miniatura.
export const MUEBLES = [
  { k: 'm-cubos8', t: 'Estantería de ocho cubos', s: `${S} · de pie, 77 × 39 × 147 cm`, ...pie, ...col, haz: async (v) => cubos(v, 2, 4) },
  { k: 'm-cubos4', v0: 5, t: 'Estantería de cuatro cubos', s: `${S} · de pie, 77 × 39 × 77 cm`, ...pie, ...col, haz: async (v) => cubos(v, 2, 2) },
  { k: 'm-libreria', v0: 7, t: 'Librería ancha', s: `${S} · de pie, 80 × 28 × 202 cm`, ...pie, ...col, haz: async (v) => libreria(v, 800) },
  { k: 'm-libreria-e', v0: 4, t: 'Librería estrecha', s: `${S} · de pie, 40 × 28 × 202 cm`, ...pie, ...col, haz: async (v) => libreria(v, 400) },
  { k: 'm-metal', t: 'Estantería de metal y cristal', s: `${S} · de pie, 51 × 36 × 175 cm`, ...pie, haz: async () => metal() },
  { k: 'm-malla', t: 'Estantería de rejilla', s: `${S} · de pie, 60 × 25 × 116 cm`, ...pie, ...col, haz: async (v) => malla(v) },
  { k: 'm-carrito', v0: 3, t: 'Carrito de tres bandejas', s: `${S} · con ruedas, 45 × 35 × 78 cm`, ...pie, ...col, haz: async (v) => carrito(v) },
  { k: 'm-mesita', v0: 2, t: 'Mesita', s: `${S} · 55 × 55 × 45 cm`, ...pie, ...col, haz: async (v) => mesita(v) },
  { k: 'm-gruesa', v0: 6, t: 'Balda gruesa', s: `${S} · en la pared, 110 × 26 cm`, pared: 1, ...col, haz: async (v) => gruesa(v) },
  { k: 'm-repisa', t: 'Repisa para carátulas', s: `${S} · en la pared, 115 × 12 cm`, pared: 1, ...col, haz: async (v) => repisa(v) },
  { k: 'm-panel', t: 'Tablero de agujeros', s: `${S} · en la pared, 56 × 56 cm, con dos estantes`, pared: 1, ...col, haz: async (v) => tablero(v) },
  { k: 'm-cubo', v0: 2, t: 'Cubo de pared', s: `${S} · 35 × 25 × 35 cm, con sitio dentro y encima`, pared: 1, ...col, haz: async (v) => cubo(v) },
];
