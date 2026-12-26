// relicario 4.3.0 — La vitrina de pie: estructura de metal, cristal a los lados y en la puerta, dos baldas de cristal, una bandeja abajo
// y luz dentro. 42 x 37 x 155 cm, como las de verdad. La base está en y = 0; «estantes» dice dónde se pueden dejar cosas.
import * as T from '../vendor/three/three.module.min.js';
import { tabla } from './cuarto.js';
export const VITRINAS = ['Antracita, con luz', 'Antracita, sin luz', 'Blanca, con luz', 'Blanca, sin luz'];
const W = 420, D = 370, H = 1550, P = 20, X = W / 2, Z = D / 2, TAPA = 18, BAJA = 163, BASE = 507, B1 = 861, B2 = 1215; // P: grosor de las patas; lo demás, la altura de arriba de cada balda
const std = (o) => new T.MeshStandardMaterial(o), traspasa = () => {}; // el cristal no para el ratón: se coge lo que hay detrás

export function vitrina(v = 0) {
  const G = new T.Group(), blanca = v > 1, luz = !(v % 2), mats = [], mat = (m) => { mats.push(m); return m; };
  const metal = mat(std({ color: blanca ? 0xe4e2dc : 0x25262a, roughness: 0.5, metalness: blanca ? 0 : 0.35 })), fondo = mat(std({ color: blanca ? 0xd9d7d1 : 0x2c2d31, roughness: 0.72, metalness: blanca ? 0 : 0.15 })), goma = mat(std({ color: 0x0c0c0d, roughness: 0.9 }));
  const pon = (w, h, d, x, y, z, m = metal, b = 1.2) => { const o = tabla(w, h, d, m, b); o.position.set(x, y, z); G.add(o); return o; };
  // Estructura: patas de tubo cuadrado, tapa, base del cuerpo, bandeja de abajo y trasera.
  for (const a of [-1, 1]) for (const b of [-1, 1]) { const x = a * (X - P / 2), z = b * (Z - P / 2), al = H - TAPA - 8; pon(P, al, P, x, 8 + al / 2, z); const t = new T.Mesh(new T.CylinderGeometry(8, 7, 8, 20), goma); t.position.set(x, 4, z); G.add(t); }
  pon(W + 6, TAPA, D + 6, 0, H - TAPA / 2, 0); pon(W - 4, 22, D - 4, 0, BASE - 11, 0); pon(W - 4, 16, D - 4, 0, BAJA - 8, 0);
  const alto = H - TAPA - BASE, cy = BASE + alto / 2; pon(W - 2 * P, alto, 3, 0, cy, -Z + 6, fondo, 0.4);
  for (const s of [-1, 1]) for (const y of [BASE + 5, H - TAPA - 5]) pon(10, 10, D - 2 * P, s * (X - 8), y, 0); // marcos de los lados
  // Puerta: marco fino, tirador y bisagras.
  const pw = W - 2 * P - 4, ph = alto - 4, pz = Z - 7; for (const s of [-1, 1]) { pon(13, ph, 12, s * (pw - 13) / 2, cy, pz); pon(pw - 26, 13, 12, 0, cy + s * (ph - 13) / 2, pz); }
  pon(8, 78, 20, pw / 2 - 4, 1374, Z + 9); for (const y of [BASE + 90, H - TAPA - 90]) pon(9, 34, 8, -pw / 2 - 1, y, Z - 1);
  // Cristal: solo se le ven los brillos y un punto de verde. En los cantos de las baldas, más.
  const vidrio = mat(new T.MeshPhysicalMaterial({ color: 0x0a100f, roughness: 0.04, transparent: true, blending: T.AdditiveBlending, depthWrite: false, envMapIntensity: 0.4 })), plano = (w, h, x, y, z, ry) => { const o = new T.Mesh(new T.PlaneGeometry(w, h), vidrio); o.position.set(x, y, z); o.rotation.y = ry; o.renderOrder = 3; o.raycast = traspasa; G.add(o); };
  vidrio.side = T.DoubleSide; plano(pw - 26, ph - 26, 0, cy, pz, 0); for (const s of [-1, 1]) plano(D - 2 * P, alto - 20, s * (X - 8), cy, 0, s * Math.PI / 2);
  const balda = mat(new T.MeshPhysicalMaterial({ color: 0xa9c9c4, roughness: 0.06, transparent: true, opacity: 0.2, depthWrite: false })), canto = mat(std({ color: 0x7fb5aa, roughness: 0.2, transparent: true, opacity: 0.72, emissive: 0x2c5a50, emissiveIntensity: luz ? 0.5 : 0.15 }));
  for (const y of [B1, B2]) { const o = new T.Mesh(new T.BoxGeometry(W - 24, 5, D - 40), [canto, canto, balda, balda, canto, canto]); o.position.set(0, y - 2.5, -4); o.receiveShadow = true; o.raycast = traspasa; G.add(o); for (const a of [-1, 1]) for (const b of [-1, 1]) pon(10, 5, 14, a * (X - 17), y - 7.5, b * (Z - 60) - 4, metal, 0.8); }
  if (luz) { const l = new T.Mesh(new T.BoxGeometry(W - 2 * P - 30, 5, 12), mat(std({ color: 0x40331f, emissive: 0xffe2b8, emissiveIntensity: 4 }))); l.position.set(0, H - TAPA - 4, Z - 32); G.add(l); }
  const e = (y, tope, x = X - P - 4, z0 = -Z + 12, z1 = Z - 18) => ({ y, x0: -x, x1: x, z0, z1, alto: tope });
  return { o: G, w: W + 6, h: H, d: D + 6, luz: luz ? { p: [0, 1060, 140], col: 0xffdcae, f: blanca ? 1300 : 3600, lejos: 820, cae: 1 } : null,
    estantes: [e(BAJA, BASE - 22 - BAJA - 4), e(BASE, B1 - 5 - BASE - 6), e(B1, B2 - 5 - B1 - 6), e(B2, H - TAPA - B2 - 10), e(H, 1e4, X - 4, -Z + 4, Z - 4)],
    tira: () => { G.traverse((o) => o.geometry && o.geometry.dispose()); for (const m of mats) m.dispose(); } };
}
