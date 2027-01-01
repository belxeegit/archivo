// relicario 5.11.0 — Muebles para estar, como los de IKEA y a su tamaño: sofá de dos plazas, butaca de madera curvada, puf de punto, escritorio con
// cajonera, taburete, alfombra redonda y lámpara de pie. Van en el suelo y se pueden girar; en el sofá y el escritorio caben cosas. Medidas en mm.
import * as T from '../vendor/three/three.module.min.js';
import { taller, ACABADO } from './muebles.js';
const TELAS = [['Azul petróleo', 0x24414b], ['Gris claro', 0x8d8e8c], ['Mostaza', 0xa97a2c], ['Terracota', 0x93503a], ['Verde bosque', 0x35493a], ['Rosa palo', 0xb58a84], ['Crudo', 0xc4baa6], ['Negro', 0x232326]], NOMBRES = TELAS.map((t) => t[0]);

// ---------- Telas ----------
// Un relieve calculado una vez: alto(u, v) de 0 a 1, que se repite por los bordes. Sale su mapa de luces.
const hechos = {}; function relieve(n, N, fuerza, alto) {
  if (hechos[n]) return hechos[n]; const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), im = x.createImageData(N, N), h = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] = alto(i / N, j / N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = (h[j * N + (i + N - 1) % N] - h[j * N + (i + 1) % N]) * fuerza, b = (h[((j + 1) % N) * N + i] - h[((j + N - 1) % N) * N + i]) * fuerza, l = Math.hypot(a, b, 1), k = (j * N + i) * 4; im.data[k] = (a / l * 0.5 + 0.5) * 255; im.data[k + 1] = (b / l * 0.5 + 0.5) * 255; im.data[k + 2] = (1 / l * 0.5 + 0.5) * 255; im.data[k + 3] = 255; }
  x.putImageData(im, 0, 0); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return (hechos[n] = t);
}
const ruido = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
const trama = () => relieve('trama', 256, 1.5, (u, v) => { const a = u * 16, b = v * 16, i = Math.floor(a), j = Math.floor(b), s = (i + j) % 2, x = a - i, y = b - j; return (s ? Math.sin(x * Math.PI) * (0.6 + 0.4 * Math.sin(y * Math.PI)) : Math.sin(y * Math.PI) * (0.6 + 0.4 * Math.sin(x * Math.PI))) * (0.75 + 0.25 * ruido(i, j)); }); // hilos cruzados
const punto = () => relieve('punto', 256, 5, (u, v) => { const a = u * 2, k = a % 1, m = k < 0.5 ? k * 2 : 2 - k * 2, b = (v * 4 + m * 0.75) % 1, d = Math.abs(b - 0.5) * 2, e = Math.abs(m - 0.5) * 2; return Math.sqrt(Math.max(0, 1 - d * d)) * Math.sqrt(Math.max(0, 1 - e * e * 0.92)); }); // trenza: uves, una encima de otra
const rizo = () => relieve('rizo', 256, 3, (u, v) => { let m = 0; const a = u * 20, b = v * 20; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const p = Math.floor(a) + i, q = Math.floor(b) + j, r = ruido((p + 20) % 20, (q + 20) % 20), s = ruido((q + 20) % 20 + 7, (p + 20) % 20); m = Math.max(m, (0.5 + r * 0.5) * (1 - Math.hypot(a - p - 0.3 - 0.4 * r, b - q - 0.3 - 0.4 * s) / 0.85)); } return Math.max(0, m); });
// La tela se ve más clara de refilón, como la de verdad (sheen).
const tela = (t, col, n, mm, f = 0.7) => { const m = t.mat(new T.MeshPhysicalMaterial({ color: col, roughness: 0.95, sheen: 0.22, sheenRoughness: 0.6, sheenColor: new T.Color(col).lerp(new T.Color(0xffffff), 0.35), normalMap: n, normalScale: new T.Vector2(f, f) })); m.userData.mm = mm; return m; };

// ---------- Formas ----------
// Alisa por posición (las caras de una caja no comparten puntos) y pone la tela a su tamaño.
function acaba(g, mm) {
  const p = g.attributes.position, ix = g.index.array, n = new Float32Array(p.count * 3), cl = new Map(), de = (i) => `${p.getX(i).toFixed(1)},${p.getY(i).toFixed(1)},${p.getZ(i).toFixed(1)}`, a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), ks = Array.from({ length: p.count }, (_, i) => de(i));
  for (let i = 0; i < ix.length; i += 3) { a.fromBufferAttribute(p, ix[i]); b.fromBufferAttribute(p, ix[i + 1]).sub(a); c.fromBufferAttribute(p, ix[i + 2]).sub(a); b.cross(c); for (let k = 0; k < 3; k++) { const q = ks[ix[i + k]], s = cl.get(q); if (s) s.add(b); else cl.set(q, b.clone()); } }
  const uv = new Float32Array(p.count * 2), on = g.attributes.normal; for (let i = 0; i < p.count; i++) { const s = cl.get(ks[i]) || a.set(0, 1, 0); c.copy(s).normalize(); n[i * 3] = c.x; n[i * 3 + 1] = c.y; n[i * 3 + 2] = c.z; const x = Math.abs(on.getX(i)), y = Math.abs(on.getY(i)), z = Math.abs(on.getZ(i)), [u, v] = y > x && y > z ? [p.getX(i), p.getZ(i)] : x > z ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)]; uv[i * 2] = u / mm; uv[i * 2 + 1] = v / mm; }
  g.setAttribute('normal', new T.BufferAttribute(n, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); return g;
}
// Un cojín: caja de cantos redondos y, si se pide, hinchada por arriba y por delante.
function cojin(t, m, w, h, d, r, x, y, z, hin = 0, rx = 0) {
  const N = (l) => Math.max(6, Math.min(26, Math.round(l / 32))), g = new T.BoxGeometry(w, h, d, N(w), N(h), N(d)), p = g.attributes.position, q = new T.Vector3(), i0 = new T.Vector3(), ap = (v, l) => { const u = (2 * v) / l, a = Math.abs(u); return Math.sign(u) * (1 - (1 - a) ** 1.0) * l / 2; };
  for (let i = 0; i < p.count; i++) { q.set(ap(p.getX(i), w), p.getY(i), ap(p.getZ(i), d)); i0.set(Math.max(-w / 2 + r, Math.min(w / 2 - r, q.x)), Math.max(-h / 2 + r, Math.min(h / 2 - r, q.y)), Math.max(-d / 2 + r, Math.min(d / 2 - r, q.z))); q.sub(i0); const l = q.length(); if (l > 1e-4) q.multiplyScalar(r / l); q.add(i0); const fx = 1 - (2 * q.x / w) ** 2, fy = 1 - (2 * q.y / h) ** 2, fz = 1 - (2 * q.z / d) ** 2; if (hin) { q.y += Math.sign(q.y) * hin * Math.max(0, fx * fz) * (q.y > 0 ? 1 : 0.2); q.z += Math.sign(q.z) * hin * 0.5 * Math.max(0, fx * fy); q.x += Math.sign(q.x) * hin * 0.25 * Math.max(0, fz * fy); } p.setXYZ(i, q.x, q.y, q.z); }
  const o = new T.Mesh(acaba(g, m.userData.mm), m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = o.receiveShadow = true; t.G.add(o); return o;
}
// Una tira que sigue una curva en el plano yz: madera doblada o un colchoncillo. grueso(s) de 0 a 1.
function cinta(t, m, pts, ancho, grueso, x, mm, n = 72, r = 0) {
  const cv = new T.CatmullRomCurve3(pts.map(([z, y]) => new T.Vector3(0, y, z)), false, 'centripetal'), P = cv.getSpacedPoints(n), L = cv.getLength(), pos = [], uv = [], ix = [], K = []; // el corte: un rectángulo, de cantos redondos si r
  if (r) { const a = ancho / 2 - r; for (let i = 0; i <= 8; i++) { const f = -Math.PI / 2 + (i / 8) * Math.PI; K.push([a + Math.cos(f) * r, Math.sin(f)]); } for (let i = 1; i < 12; i++) K.push([a - (2 * a * i) / 12, 1 + 0.16 * Math.sin((i / 12) * Math.PI)]); for (let i = 0; i <= 8; i++) { const f = Math.PI / 2 + (i / 8) * Math.PI; K.push([-a + Math.cos(f) * r, Math.sin(f)]); } } else for (const [a, b] of [[1, -1], [1, 1], [1, 1], [-1, 1], [-1, 1], [-1, -1], [-1, -1], [1, -1]]) K.push([a * ancho / 2, b]);
  const k = K.length; for (let i = 0; i <= n; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(n, i + 1)], dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dy, dz) || 1, ny = -dz / l * -1, nz = -dy / l, e = typeof grueso === 'function' ? grueso(i / n) : grueso / 2; let u = 0; K.forEach(([kx, kn], j) => { pos.push(x + kx, P[i].y + ny * kn * e, P[i].z + nz * kn * e); if (j) u += Math.hypot(kx - K[j - 1][0], (kn - K[j - 1][1]) * e); uv.push((i / n) * L / mm, u / mm); }); }
  for (let i = 0; i < n; i++) for (let j = 0; j < (r ? k : k - 1); j += r ? 1 : 2) { const a = i * k + j, b = i * k + (j + 1) % k; ix.push(a, a + k, b, b, a + k, b + k); } for (const i of [0, n]) for (let j = 1; j < k - 1; j++) ix.push(i * k, i * k + (i ? j + 1 : j), i * k + (i ? j : j + 1));
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); const o = new T.Mesh(g, m); o.castShadow = o.receiveShadow = true; t.G.add(o); return o;
}
const pieza = (t, g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; t.G.add(o); return o; };
const colorTela = (v) => TELAS[v % TELAS.length][1];

// Sofá de dos plazas: brazos y respaldo a la misma altura, rectos y con los cantos redondos; patas bajas de madera.
function sofa(v) {
  const t = taller(6), W = 1800, D = 880, H = 660, B = 210, m = tela(t, colorTela(v), trama(), 46), W2 = W - 2 * B;
  cojin(t, m, W - 20, 190, D - 60, 24, 0, 185, -10); for (const s of [-1, 1]) cojin(t, m, B, H - 100, D - 20, 44, s * (W - B) / 2, 100 + (H - 100) / 2, 0, 8); cojin(t, m, W2 + 20, H - 190, 215, 50, 0, 190 + (H - 190) / 2, -D / 2 + 125, 10, -0.1);
  for (const s of [-1, 1]) cojin(t, m, W2 / 2 - 3, 175, 660, 46, s * W2 / 4, 345, 95, 15); for (const a of [-1, 1]) for (const b of [-1, 1]) pieza(t, new T.CylinderGeometry(24, 18, 95, 20), t.madera(), a * (W / 2 - 110), 47, b * (D / 2 - 90));
  return { o: t.G, w: W, h: H, d: D, estantes: [{ y: 444, alto: 1e4, x0: -W2 / 2 + 25, x1: W2 / 2 - 25, z0: -170, z1: 360 }], orden: [0], tira: t.tira };
}
// Butaca: dos costados de madera doblada que hacen de pata y de brazo, y un colchoncillo largo apoyado en otros dos.
function butaca(v) {
  const t = taller(6), W = 680, H = 1000, D = 820, m = tela(t, colorTela(v), trama(), 46), ma = t.madera(), mb = 520;
  for (const s of [-1, 1]) {
    const x = s * (W / 2 - 29); cinta(t, ma, [[-360, 13], [-200, 12], [120, 12], [290, 14], [362, 46], [376, 120], [345, 300], [318, 450], [285, 525], [200, 556], [0, 545], [-215, 522]], 58, 24, x, mb, 90);
    cinta(t, ma, [[300, 392], [180, 368], [0, 318], [-110, 292], [-170, 320], [-205, 400], [-290, 700], [-368, 965]], 46, 22, s * 235, mb, 80);
  }
  for (const [z, y] of [[-330, 36], [255, 352], [-118, 268], [-352, 940]]) pieza(t, new T.BoxGeometry(W - 116, 42, 20), ma, 0, y, z); for (const s of [-1, 1]) for (const [z, y] of [[300, 430], [-205, 480]]) pieza(t, new T.CylinderGeometry(9, 9, 70, 14).rotateZ(Math.PI / 2), ma, s * 275, y - 45, z);
  const c = [[330, 452], [200, 432], [10, 384], [-70, 372], [-122, 400], [-152, 480], [-236, 740], [-312, 985]]; cinta(t, m, c, 545, (s) => { const k = Math.abs(Math.sin(s * Math.PI * 9)), b = Math.min(1, Math.min(s, 1 - s) * 22); return (27 + 19 * Math.sqrt(k)) * Math.sqrt(b) + 1; }, 0, 46, 200, 34);
  cojin(t, m, 430, 160, 80, 36, 0, 925, -250, 14, -0.3); return { o: t.G, w: W, h: H, d: D, tira: t.tira };
}
// Puf redondo de punto gordo, un poco aplastado.
function puf(v) {
  const t = taller(6), R = 240, H = 350, m = tela(t, colorTela(v), punto(), 1, 1.1), g = new T.SphereGeometry(1, 120, 60), p = g.attributes.position, uv = g.attributes.uv, e = (x, k) => Math.sign(x) * Math.abs(x) ** k;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)), s = Math.sqrt(Math.max(0, 1 - y * y)), r = R * s ** 0.62 * (1 + 0.016 * Math.abs(Math.sin(a * 15)) * s); p.setXYZ(i, Math.cos(a) * r, H / 2 + e(y, 0.86) * H / 2 - (y > 0 ? 16 * (1 - s) ** 2 : 0), Math.sin(a) * r); uv.setXY(i, uv.getX(i) * 15, uv.getY(i) * 7); } g.computeVertexNormals();
  { const n = g.attributes.normal; for (let j = 0; j <= 60; j++) { const a = j * 121, b = a + 120; for (const f of ['X', 'Y', 'Z']) { const q = (n['get' + f](a) + n['get' + f](b)) / 2; n['set' + f](a, q); n['set' + f](b, q); } } } pieza(t, g, m); pieza(t, new T.SphereGeometry(20, 24, 12).scale(1, 0.35, 1), m, 0, H - 15, 0); return { o: t.G, w: R * 2, h: H, d: R * 2, tira: t.tira };
}
// Escritorio: tablero sobre una cajonera de cinco cajones y dos patas redondas.
function escritorio(v) {
  const t = taller(v), c = taller(v === 7 || v === 1 ? 1 : 0), W = 1400, D = 600, H = 734, K = 360; t.G.add(c.G); t.pon(W, 34, D, 0, H - 17, 0, undefined, 2); const x = W / 2 - K / 2 - 30, y0 = 26, al = H - 34 - y0;
  c.pon(K, al, D - 50, x, y0 + al / 2, -6); c.pon(K - 40, y0, D - 110, x, y0 / 2, -6, c.madera(0.5)); const n = 5, f = (al - 12) / n, osc = c.mat(new T.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 1 }));
  for (let i = 0; i < n; i++) { const y = y0 + 6 + i * f; c.pon(K - 8, f - 4, 18, x, y + f / 2, D / 2 - 24); const o = pieza(c, new T.CapsuleGeometry(11, 80, 6, 16).rotateZ(Math.PI / 2).scale(1, 1, 0.12), osc, x, y + f - 26, D / 2 - 14); o.castShadow = false; }
  const hi = t.mat(new T.MeshStandardMaterial({ color: v === 1 || v === 7 ? 0x1b1b1d : 0xd8d6d0, roughness: 0.4, metalness: 0.2 })); for (const z of [-1, 1]) { pieza(t, new T.CylinderGeometry(20, 20, H - 34, 28), hi, -W / 2 + 70, (H - 34) / 2, z * (D / 2 - 70)); pieza(t, new T.CylinderGeometry(42, 42, 5, 28), hi, -W / 2 + 70, H - 37, z * (D / 2 - 70)); }
  return { o: t.G, w: W, h: H, d: D, estantes: [{ y: H, alto: 1e4, x0: -W / 2 + 6, x1: W / 2 - 6, z0: -D / 2 + 6, z1: D / 2 - 6 }], orden: [0], tira: () => { t.tira(); c.tira(); } };
}
// Taburete de tres patas de madera doblada.
function taburete(v) {
  const t = taller(v), m = t.madera(), R = 175, H = 455; pieza(t, new T.LatheGeometry([[0, H - 26], [R - 5, H - 26], [R, H - 21], [R, H - 5], [R - 5, H], [0, H]].map(([x, y]) => new T.Vector2(x, y)), 72), m); { const uv = t.G.children[0].geometry.attributes.uv, p = t.G.children[0].geometry.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i), p.getZ(i) + p.getY(i)); }
  for (let i = 0; i < 3; i++) { const g = new T.Group(); t.G.add(g); const q = { G: g }; cinta(q, m, [[30, H - 36], [90, H - 36], [128, H - 44], [150, H - 76], [162, H - 160], [190, 0]], 46, 20, 0, 1, 50); g.rotation.y = (i * 2 * Math.PI) / 3; }
  return { o: t.G, w: 385, h: H, d: 385, estantes: [{ y: H, alto: 1e4, x0: -125, x1: 125, z0: -125, z1: 125 }], orden: [0], tira: t.tira };
}
// Alfombra redonda de pelo corto. Encima se puede poner cualquier mueble.
function alfombra(v) {
  const t = taller(6), R = 750, m = tela(t, colorTela(v), rizo(), 1, 1.2), g = new T.LatheGeometry([[0, 21], [R * 0.33, 21], [R * 0.66, 21], [R - 16, 21], [R - 5, 17], [R, 9], [R - 3, 0.5]].map(([x, y]) => new T.Vector2(x, y)).reverse(), 120), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 150, p.getZ(i) / 150);
  m.roughness = 1; const o = pieza(t, g, m); o.castShadow = false; return { o: t.G, w: R * 2, h: 21, d: R * 2, tira: t.tira };
}
// Lámpara de pie: una columna de papel de arroz con sus aros y cuatro varillas.
function lampara() {
  const t = taller(1), W = 220, H = 1170, hi = t.mat(new T.MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.5, metalness: 0.3 })), papel = t.mat(new T.MeshStandardMaterial({ color: 0xf3e7d2, roughness: 0.9, emissive: 0xffb56b, emissiveIntensity: 0.75 })), c = document.createElement('canvas'); c.width = 8; c.height = 256; const x = c.getContext('2d'), q = x.createLinearGradient(0, 0, 0, 256); q.addColorStop(0, '#6b5a48'); q.addColorStop(0.3, '#fff'); q.addColorStop(0.62, '#f4dcc0'); q.addColorStop(1, '#54463a'); x.fillStyle = q; x.fillRect(0, 0, 8, 256); const tx = t.mat(new T.CanvasTexture(c)); tx.colorSpace = T.SRGBColorSpace; papel.emissiveMap = tx;
  const g = new T.CylinderGeometry(W * 0.62, W * 0.62, H - 190, 4, 1, true).rotateY(Math.PI / 4), o = pieza(t, g, papel, 0, 130 + (H - 190) / 2, 0); o.castShadow = false; for (let y = 130; y <= H - 60; y += (H - 190) / 7) { const a = pieza(t, new T.TorusGeometry(W * 0.625, 2.2, 6, 4).rotateX(Math.PI / 2).rotateY(Math.PI / 4), hi, 0, y, 0); a.castShadow = false; }
  for (const a of [-1, 1]) for (const b of [-1, 1]) pieza(t, new T.CylinderGeometry(5, 5, H, 10), hi, a * W * 0.445, H / 2, b * W * 0.445); pieza(t, new T.BoxGeometry(W * 0.9, 8, 14), hi, 0, 60, 0); pieza(t, new T.BoxGeometry(14, 8, W * 0.9), hi, 0, 60, 0);
  return { o: t.G, w: W, h: H, d: W, luz: { p: [0, 720, 0], col: 0xffb36b, f: 200000, lejos: 2600, cae: 1.75 }, tira: t.tira };
}

const S = 'Como los de IKEA', pie = { suelo: 1 }, te = { va: NOMBRES }, col = { va: ACABADO }; // zona: dónde sale, en uno de los lados: u, a lo largo de la pared; x, lo que se separa de ella; r, hacia dónde mira (90: de espaldas a la pared)
export const ASIENTOS = [
  { k: 'm-sofa', t: 'Sofá de dos plazas', s: `${S} · 180 × 88 × 66 cm`, ...pie, zona: { u: 560, r: 90 }, ...te, haz: async (v) => sofa(v) },
  { k: 'm-butaca', v0: 2, t: 'Butaca de madera curvada', s: `${S} · 68 × 82 × 100 cm`, ...pie, zona: { u: 1560, x: 560, r: 62 }, ...te, haz: async (v) => butaca(v) },
  { k: 'm-puf', v0: 3, t: 'Puf de punto', s: `${S} · 48 × 35 cm`, ...pie, zona: { u: 900, x: 1330, r: 0 }, ...te, haz: async (v) => puf(v) },
  { k: 'm-escritorio', v0: 6, t: 'Escritorio con cajonera', s: `${S} · 140 × 60 × 73 cm`, ...pie, zona: { u: 300, r: 90 }, ...col, haz: async (v) => escritorio(v) },
  { k: 'm-taburete', v0: 6, t: 'Taburete', s: `${S} · 38 × 45 cm`, ...pie, zona: { u: 300, x: 860, r: 90 }, ...col, haz: async (v) => taburete(v) },
  { k: 'm-redonda', v0: 6, t: 'Alfombra redonda', s: `${S} · 150 cm, se pueden poner muebles encima`, ...pie, plano: 1, zona: { u: 760, x: 1150, r: 0 }, ...te, haz: async (v) => alfombra(v) },
  { k: 'm-columna', t: 'Lámpara de pie de papel', s: `${S} · 22 × 117 cm, alumbra`, ...pie, zona: { u: 1660, x: 200, r: 0 }, haz: async () => lampara() },
];
