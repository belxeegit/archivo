// relicario 5.11.0 — Muebles para estar, como los de IKEA y a su tamaño: tres sofás pequeños, dos butacas, puf de punto, escritorio con
// cajonera, taburete, alfombra redonda y lámpara de pie. Van en el suelo y se pueden girar; en el sofá y el escritorio caben cosas. Medidas en mm.
import * as T from '../vendor/three/three.module.min.js';
import { taller, ACABADO } from './muebles.js';
const TELAS = [['Beige', 0xb0a088], ['Gris claro', 0x8f8f8b], ['Gris antracita', 0x3b3c3f], ['Verde salvia', 0x747d68], ['Teja', 0x8f5138], ['Tostado', 0x8a6440], ['Azul noche', 0x2a3342], ['Crudo', 0xc9c0ae]], NOMBRES = TELAS.map((t) => t[0]);

// ---------- Telas ----------
// Un relieve calculado una vez: alto(u, v) de 0 a 1, que se repite por los bordes. Sale su mapa de luces.
const hechos = {}; function relieve(n, N, fuerza, alto) {
  if (hechos[n]) return hechos[n]; const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), im = x.createImageData(N, N), h = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] = alto(i / N, j / N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = (h[j * N + (i + N - 1) % N] - h[j * N + (i + 1) % N]) * fuerza, b = (h[((j + 1) % N) * N + i] - h[((j + N - 1) % N) * N + i]) * fuerza, l = Math.hypot(a, b, 1), k = (j * N + i) * 4; im.data[k] = (a / l * 0.5 + 0.5) * 255; im.data[k + 1] = (b / l * 0.5 + 0.5) * 255; im.data[k + 2] = (1 / l * 0.5 + 0.5) * 255; im.data[k + 3] = 255; }
  x.putImageData(im, 0, 0); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return (hechos[n] = t);
}
const ruido = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
const trama = () => relieve('trama', 256, 1.1, (u, v) => { const a = u * 32, b = v * 32, i = Math.floor(a), j = Math.floor(b), x = a - i, y = b - j; return ((i + j) % 2 ? Math.sin(x * Math.PI) : Math.sin(y * Math.PI)) * (0.45 + 0.55 * ruido(i, j)); }); // lino gordo, con hilos desiguales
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
// Un cojín: caja de cantos redondos y, si se pide, hinchada por arriba y por delante. dobla(q): para curvarlo entero.
function cojin(t, m, w, h, d, r, x, y, z, hin = 0, rx = 0, dobla = null) {
  const C = 5, N = (l) => 2 * C + Math.max(2, Math.min(22, Math.round((l - 2 * r) / 45))), W = [w, h, d], n = W.map(N), g = new T.BoxGeometry(1, 1, 1, ...n), p = g.attributes.position, q = new T.Vector3(), i0 = new T.Vector3();
  const pon = (u, e) => { const l = W[e], k = Math.round((u + 0.5) * n[e]), f = Math.min(k, n[e] - k), s = k * 2 < n[e] ? -1 : 1; return f < C ? s * (l / 2 - r + r * Math.tan(((C - f) / C) * Math.PI / 4)) : -l / 2 + r + ((k - C) / (n[e] - 2 * C)) * (l - 2 * r); }, a = (v, l) => Math.max(-l / 2 + r, Math.min(l / 2 - r, v)); // los puntos, juntos en los cantos
  for (let i = 0; i < p.count; i++) { q.set(pon(p.getX(i), 0), pon(p.getY(i), 1), pon(p.getZ(i), 2)); i0.set(a(q.x, w), a(q.y, h), a(q.z, d)); q.sub(i0); const l = q.length(); if (l > 1e-4) q.multiplyScalar(r / l); q.add(i0); const fx = 1 - (2 * q.x / w) ** 2, fy = 1 - (2 * q.y / h) ** 2, fz = 1 - (2 * q.z / d) ** 2; if (hin) { q.y += Math.sign(q.y) * hin * Math.max(0, fx * fz) * (q.y > 0 ? 1 : 0.2); q.z += Math.sign(q.z) * hin * 0.5 * Math.max(0, fx * fy); q.x += Math.sign(q.x) * hin * 0.25 * Math.max(0, fz * fy); } if (dobla) dobla(q); p.setXYZ(i, q.x, q.y, q.z); }
  const o = new T.Mesh(acaba(g, m.userData.mm || 520), m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = o.receiveShadow = true; t.G.add(o); return o;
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

// Una pata cónica, un poco abierta hacia fuera.
const pata = (t, m, x, z, h, r0, r1, abre = 0) => { const o = pieza(t, new T.CylinderGeometry(r0, r1, h, 20), m, x + Math.sign(x) * abre / 2, h / 2, z + Math.sign(z) * abre / 2); o.rotation.set(-Math.sign(z) * abre / h, 0, Math.sign(x) * abre / h); return o; };
const asiento = (y, w, z0, z1) => [{ y, alto: 1e4, x0: -w / 2 + 20, x1: w / 2 - 20, z0, z1 }];
// Por dónde va de verdad la tela de un asiento, que está hinchada: (x, z) → mm por encima o por debajo de y. Las rendijas entre cojines se saltan.
function mullido(l, y, c = 12) {
  let H = null, n = 0, x0 = 0, z0 = 0; const hace = () => {
    const b = new T.Box3(), a = [new T.Vector3(), new T.Vector3(), new T.Vector3()]; for (const o of l) { o.updateMatrix(); o.geometry.computeBoundingBox(); b.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrix)); } x0 = b.min.x; z0 = b.min.z; n = Math.ceil((b.max.x - x0) / c) + 1; const k = Math.ceil((b.max.z - z0) / c) + 1; H = new Float32Array(n * k).fill(-7);
    for (const o of l) { const p = o.geometry.attributes.position, ix = o.geometry.index.array; for (let i = 0; i < ix.length; i += 3) { a.forEach((v, j) => v.fromBufferAttribute(p, ix[i + j]).applyMatrix4(o.matrix)); const [A, B, C] = a, d = (B.z - C.z) * (A.x - C.x) + (C.x - B.x) * (A.z - C.z); if (Math.abs(d) < 1e-6) continue; const u0 = Math.ceil((Math.min(A.x, B.x, C.x) - x0) / c), u1 = Math.floor((Math.max(A.x, B.x, C.x) - x0) / c), w0 = Math.ceil((Math.min(A.z, B.z, C.z) - z0) / c), w1 = Math.floor((Math.max(A.z, B.z, C.z) - z0) / c);
      for (let w = w0; w <= w1; w++) for (let u = u0; u <= u1; u++) { const X = x0 + u * c, Z = z0 + w * c, e = ((B.z - C.z) * (X - C.x) + (C.x - B.x) * (Z - C.z)) / d, f = ((C.z - A.z) * (X - C.x) + (A.x - C.x) * (Z - C.z)) / d; if (e > -1e-3 && f > -1e-3 && e + f < 1.001) H[w * n + u] = Math.max(H[w * n + u], e * A.y + f * B.y + (1 - e - f) * C.y - y); } } }
    const pasa = (r, g) => { const q = H.slice(); for (let w = 0; w < k; w++) for (let u = 0; u < n; u++) { const s = []; for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) s.push(q[Math.max(0, Math.min(k - 1, w + i)) * n + Math.max(0, Math.min(n - 1, u + j))]); H[w * n + u] = g(s); } }; pasa(2, (s) => Math.max(...s)); pasa(1, (s) => s.reduce((m, v) => m + v) / s.length);
  };
  return (x, z) => { if (!H) hace(); const k = H.length / n, u = Math.max(0, Math.min(n - 1.001, (x - x0) / c)), w = Math.max(0, Math.min(k - 1.001, (z - z0) / c)), i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j, q = j * n + i; return (H[q] * (1 - a) + H[q + 1] * a) * (1 - b) + (H[q + n] * (1 - a) + H[q + n + 1] * a) * b; };
}
// Sofá pequeño: brazos finos, dos cojines de asiento y dos de respaldo sueltos.
function sofa(v) {
  const t = taller(6), W = 1190, D = 780, B = 85, m = tela(t, colorTela(v), trama(), 190), W2 = W - 2 * B, ne = t.mat(new T.MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.6 }));
  cojin(t, m, W - 30, 150, D - 40, 16, 0, 175, 0); for (const s of [-1, 1]) cojin(t, m, B, 470, D, 26, s * (W - B) / 2, 335, 0, 3); cojin(t, m, W2 + 20, 500, 110, 30, 0, 370, -D / 2 + 58, 4);
  const as = []; for (const s of [-1, 1]) { as.push(cojin(t, m, W2 / 2 - 4, 150, 610, 42, s * W2 / 4, 322, 70, 12)); cojin(t, m, W2 / 2 - 12, 330, 135, 56, s * W2 / 4, 545, -205, 20, -0.2); } for (const a of [-1, 1]) for (const b of [-1, 1]) pata(t, ne, a * (W / 2 - 70), b * (D / 2 - 70), 102, 18, 14);
  return { o: t.G, w: W, h: 715, d: D, estantes: asiento(408, W2, -100, 350), mullido: mullido(as, 408), orden: [0], tira: t.tira };
}
// Sofá de patas altas: armazón de madera a la vista, brazos de madera y cojines finos. Deja ver el suelo por debajo.
function sofaMadera(v) {
  const t = taller(6), W = 1260, D = 760, m = tela(t, colorTela(v), trama(), 190), ma = t.madera(), W2 = W - 130;
  for (const s of [-1, 1]) { const x = s * (W / 2 - 26); cojin(t, ma, 58, 26, D - 70, 12, x, 560, 15, 0, 0.05); for (const z of [-1, 1]) { const o = pieza(t, new T.CylinderGeometry(19, 14, 552, 20), ma, x, 276, z * 285 + 15); o.rotation.x = -z * 0.07; } cojin(t, ma, 30, 44, 560, 8, x, 268, 15); }
  for (const z of [-250, 285]) cojin(t, ma, W - 60, 54, 28, 8, 0, 268, z); cojin(t, ma, W - 60, 50, 26, 8, 0, 690, -330); for (let i = 0; i < 9; i++) cojin(t, ma, 34, 430, 14, 5, -W2 / 2 + 60 + i * (W2 - 120) / 8, 480, -292, 0, -0.17);
  const as = []; for (const s of [-1, 1]) { as.push(cojin(t, m, W2 / 2 - 4, 125, 620, 40, s * W2 / 4, 350, 20, 9)); cojin(t, m, W2 / 2 - 8, 360, 120, 48, s * W2 / 4, 575, -225, 16, -0.17); }
  return { o: t.G, w: W, h: 750, d: D, estantes: asiento(420, W2, -130, 300), mullido: mullido(as, 420), orden: [0], tira: t.tira };
}
// Sofá bajo: sin brazos, todo cojín, casi a ras de suelo.
function sofaBajo(v) {
  const t = taller(6), W = 1280, D = 800, m = tela(t, colorTela(v), trama(), 190), ne = t.mat(new T.MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.8 }));
  cojin(t, ne, W - 120, 40, D - 120, 6, 0, 22, 0); const as = []; for (const s of [-1, 1]) { as.push(cojin(t, m, W / 2 - 3, 330, D - 10, 74, s * W / 4, 205, 5, 14)); cojin(t, m, W / 2 - 3, 300, 250, 88, s * W / 4, 490, -D / 2 + 128, 18, -0.07); }
  return { o: t.G, w: W, h: 655, d: D, estantes: asiento(384, W, -120, 340), mullido: mullido(as, 384), orden: [0], tira: t.tira };
}
// Butaca de armazón de madera: brazos rectos y dos cojines.
function butaca(v) {
  const t = taller(6), W = 640, D = 740, m = tela(t, colorTela(v), trama(), 190), ma = t.madera(), W2 = W - 120;
  for (const s of [-1, 1]) { const x = s * (W / 2 - 27); cojin(t, ma, 60, 26, D - 70, 12, x, 560, 10, 0, 0.05); for (const z of [-1, 1]) { const o = pieza(t, new T.CylinderGeometry(18, 13, 552, 20), ma, x, 276, z * 275 + 12); o.rotation.x = -z * 0.07; } cojin(t, ma, 28, 44, 540, 8, x, 272, 12); }
  for (const z of [-240, 275]) cojin(t, ma, W - 60, 54, 28, 8, 0, 272, z); cojin(t, ma, W2 + 10, 46, 26, 8, 0, 728, -330); for (let i = 0; i < 5; i++) cojin(t, ma, 32, 470, 14, 5, (i - 2) * W2 / 5, 500, -290, 0, -0.17);
  const as = [cojin(t, m, W2, 125, 610, 42, 0, 354, 20, 10)]; cojin(t, m, W2 - 6, 400, 115, 48, 0, 600, -230, 16, -0.17); return { o: t.G, w: W, h: 770, d: D, estantes: asiento(426, W2, -130, 290), mullido: mullido(as, 426), orden: [0], tira: t.tira };
}
// Butaca redonda: el respaldo da la vuelta y se vuelve brazo.
function butacaRedonda(v) {
  const t = taller(6), m = tela(t, colorTela(v), rizo(), 110, 0.35), R = 305, L = 2 * R * 2.05; // el respaldo: un cojín largo, curvado
  cojin(t, m, L, 430, 120, 56, 0, 395, 10, 0, 0, (q) => { const a = q.x / R, e = R - q.z * 1, c = 0.5 + 0.5 * Math.cos(a * 1.35); q.y = q.y + (q.y + 215) / 430 * (c * 95 - 40); q.x = Math.sin(a) * e; q.z = -Math.cos(a) * e; });
  const g = (r, h, k) => { const pt = []; for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + (i / 8) * Math.PI / 2; pt.push([r - k + Math.cos(a) * k, k + Math.sin(a) * k]); } for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI / 2; pt.push([r - k + Math.cos(a) * k, h - k + Math.sin(a) * k]); } pt.push([r * 0.6, h + 9], [r * 0.25, h + 13], [0, h + 14]); const l = new T.LatheGeometry([[0, 0], ...pt].map(([x, y]) => new T.Vector2(x, y)), 72), p = l.attributes.position, uv = l.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 150, (p.getZ(i) + p.getY(i)) / 150); return l; };
  pieza(t, g(R + 45, 150, 40), m, 0, 125, 10); const as = [pieza(t, g(R - 42, 150, 52), m, 0, 268, 30)]; const ma = t.madera(); for (const a of [-1, 1]) for (const b of [-1, 1]) pata(t, ma, a * 205, b * 205 + 10, 135, 19, 13, 26);
  return { o: t.G, w: 730, h: 670, d: 730, estantes: [{ y: 432, alto: 1e4, x0: -170, x1: 170, z0: -130, z1: 210 }], mullido: mullido(as, 432), orden: [0], tira: t.tira };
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
  { k: 'm-sofa', t: 'Sofá pequeño', s: `${S} · 119 × 78 × 72 cm`, ...pie, zona: { u: 1520, r: 90 }, ...te, haz: async (v) => sofa(v) },
  { k: 'm-sofa-madera', v0: 3, t: 'Sofá de madera y cojines', s: `${S} · 126 × 76 × 75 cm`, ...pie, zona: { u: 1520, r: 90 }, ...te, haz: async (v) => sofaMadera(v) },
  { k: 'm-sofa-bajo', v0: 1, t: 'Sofá bajo sin brazos', s: `${S} · 128 × 80 × 66 cm`, ...pie, zona: { u: 1440, r: 90 }, ...te, haz: async (v) => sofaBajo(v) },
  { k: 'm-butaca', v0: 7, t: 'Butaca de madera y cojines', s: `${S} · 64 × 74 × 77 cm`, ...pie, zona: { u: 1700, r: 75 }, ...te, haz: async (v) => butaca(v) },
  { k: 'm-butaca-redonda', t: 'Butaca redonda', s: `${S} · 73 × 73 × 67 cm`, ...pie, zona: { u: 1700, r: 75 }, ...te, haz: async (v) => butacaRedonda(v) },
  { k: 'm-puf', v0: 4, t: 'Puf de punto', s: `${S} · 48 × 35 cm`, ...pie, zona: { u: 1480, x: 1240, r: 0 }, ...te, haz: async (v) => puf(v) },
  { k: 'm-escritorio', v0: 6, t: 'Escritorio con cajonera', s: `${S} · 140 × 60 × 73 cm`, ...pie, zona: { u: 300, r: 90 }, ...col, haz: async (v) => escritorio(v) },
  { k: 'm-taburete', v0: 6, t: 'Taburete', s: `${S} · 38 × 45 cm`, ...pie, zona: { u: 300, x: 860, r: 90 }, ...col, haz: async (v) => taburete(v) },
  { k: 'm-redonda', v0: 7, t: 'Alfombra redonda', s: `${S} · 150 cm, se pueden poner muebles encima`, ...pie, plano: 1, zona: { u: 1480, x: 1240, r: 0 }, ...te, haz: async (v) => alfombra(v) },
  { k: 'm-columna', t: 'Lámpara de pie de papel', s: `${S} · 22 × 117 cm, alumbra`, ...pie, zona: { u: 1660, x: 200, r: 0 }, haz: async () => lampara() },
];
