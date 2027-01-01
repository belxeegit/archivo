// relicario 4.15.0 — Recreativa pequeña, de las de encima de un mueble: 42 x 40 x 59 cm. Va lisa y con la pantalla apagada.
// 4.16.0: con «arte» lleva las imágenes que ponga cada uno en Relicario-datos/recreativas/: lateral (o izquierdo y derecho), marquesina, panel y pantalla.
// Medidas en mm, base en y = 0 y el frente hacia +z.
import * as T from '../vendor/three/three.module.min.js';
import { crudo } from './cuarto.js';
const std = (o) => new T.MeshStandardMaterial(o), PI = Math.PI;
// Perfil visto de lado: puntos [z, y, radio].
function silueta(P) { const s = new T.Shape(), n = P.length, V = P.map((p) => new T.Vector2(p[0], p[1])); P.forEach((p, i) => { const a = V[(i + n - 1) % n], b = V[(i + 1) % n], c = V[i], r = p[2] || 0, da = a.clone().sub(c), db = b.clone().sub(c), k = Math.min(r, da.length() * 0.48, db.length() * 0.48), u = c.clone().add(da.setLength(k)), v = c.clone().add(db.setLength(k)); if (i) s.lineTo(u.x, u.y); else s.moveTo(u.x, u.y); if (k) s.quadraticCurveTo(c.x, c.y, v.x, v.y); }); s.closePath(); return s; }
function extruye(P, ancho, mats, b = 0) { const g = new T.ExtrudeGeometry(silueta(P), { depth: ancho - 2 * b, bevelEnabled: !!b, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 5, curveSegments: 14 }); g.translate(0, 0, -ancho / 2 + b); g.rotateY(-PI / 2); const o = new T.Mesh(g, mats); o.castShadow = o.receiveShadow = true; return o; }
// Una imagen que llena su hueco sin deformarse: lo que sobra se recorta por igual a los dos lados.
async function vinilo(u, prop, max = 1536) {
  const i = await createImageBitmap(await (await fetch(u)).blob()), a = i.width / i.height, w = a > prop ? i.height * prop : i.width, h = a > prop ? i.height : i.width / prop, k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const x = c.getContext('2d'); x.fillStyle = '#17171a'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(i, (i.width - w) / 2, (i.height - h) / 2, w, h, 0, 0, c.width, c.height); i.close();
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
export async function recreativa(arte = {}) {
  // Una imagen rota o borrada no deja sin máquina: ese hueco se queda liso.
  const tx = {}, lee = async (k, u, prop) => { if (u) tx[k] = await vinilo(u, prop).catch(() => null); }, lat = arte.lateral || arte.izquierdo || arte.derecho;
  await Promise.all([lee('izq', arte.izquierdo || lat, 400 / 590), lee('der', arte.derecho || lat, 400 / 590), lee('marq', arte.marquesina, 386 / Math.hypot(26, 102)), lee('panel', arte.panel, 386 / Math.hypot(146, 36)), lee('pant', arte.pantalla, 300 / 233)]);
  const G = new T.Group(), basura = [], m = (o) => { const q = std(o); basura.push(q); return q; }, W = 420, H = 590, F = 400, w = W - 34;
  const negro = m({ color: 0x0c0c0e, roughness: 0.55 }), cuerpo = m({ color: 0x17171a, roughness: 0.5 }), canto = m({ color: 0x17171a, roughness: 0.35 }), rojo = m({ color: 0xb3231f, roughness: 0.38 }), cromo = m({ color: 0xb9bcc2, roughness: 0.22, metalness: 1 });
  let vidrio = null, puesta = null; const S = [[-190, 0, 8], [-190, 545, 30], [-150, H, 20], [95, H, 26], [125, 470, 20], [40, 438, 30], [62, 178, 30], [210, 138, 16], [210, 0, 12]], I = [[-182, 8], [-182, 540], [-145, 580], [82, 580], [108, 478], [18, 432], [48, 164], [196, 128], [196, 8]];
  const m0 = [108, 478], m1 = [82, 580], p0 = [48, 166], p1 = [18, 430], c0 = [196, 129], c1 = [50, 165];
  // Un plano que va de [z, y] a [z, y], de abajo arriba; «sale» lo separa de lo de detrás y «cur» lo abomba.
  const placa = (w, a, b, mat, sale = 1, cur = 0) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = cur ? 24 : 1, g = new T.PlaneGeometry(w, L, n, n); if (cur) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w * 2, v = p.getY(i) / L * 2; p.setZ(i, cur * (1 - u * u) * (1 - v * v)); } g.computeVertexNormals(); } const o = new T.Mesh(g, mat), an = Math.atan2(b[0] - a[0], b[1] - a[1]); o.rotation.x = an; o.position.set(0, (a[1] + b[1]) / 2 - Math.sin(an) * sale, (a[0] + b[0]) / 2 + Math.cos(an) * sale); o.receiveShadow = true; G.add(o); return o; };
  G.add(extruye(I, W - 40, cuerpo)); for (const s of [-1, 1]) { const o = extruye(S, 16, [rojo, canto]); o.position.x = s * (W / 2 - 8); G.add(o);
    const map = s < 0 ? tx.izq : tx.der; if (!map) continue; // el vinilo, 0,6 mm por fuera, y al derecho en los dos lados para que se lea
    const g = new T.ShapeGeometry(silueta(S), 14), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const u = (p.getX(i) + 190) / F; uv.setXY(i, s < 0 ? u : 1 - u, p.getY(i) / H); }
    g.rotateY(-PI / 2); if (s > 0) { const x = g.index.array; for (let i = 0; i < x.length; i += 3) [x[i], x[i + 1]] = [x[i + 1], x[i]]; } g.computeVertexNormals();
    const v = new T.Mesh(g, m({ map, roughness: 0.42 })); v.position.x = s * (W / 2 + 0.6); v.receiveShadow = true; G.add(v); }
  placa(w, m0, m1, m(tx.marq ? { map: tx.marq, roughness: 0.3, emissive: 0xffffff, emissiveMap: tx.marq, emissiveIntensity: 0.5 } : { color: 0x4a463e, roughness: 0.3, emissive: 0xfff1d8, emissiveIntensity: 0.55 }), 2); for (const [q, n] of [[m0, 1], [m1, -1]]) { const o = new T.Mesh(new T.BoxGeometry(w, 6, 6), negro); o.position.set(0, q[1] + n * 3, q[0] + 3); o.rotation.x = 0.2; G.add(o); } // marquesina
  placa(w, p0, p1, m({ color: 0x08080a, roughness: 0.25 }), 1); { const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), q = (L - 233) / 2 / L, k = (t) => [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t], o = placa(300, k(q), k(1 - q), m(tx.pant ? { color: 0x101416, roughness: 0.09, emissive: 0xffffff, emissiveMap: tx.pant, emissiveIntensity: 0.8 } : { color: 0x101416, roughness: 0.09 }), 3, 9); o.receiveShadow = false; vidrio = o; } // pantalla
  placa(w, c0, c1, tx.panel ? m({ map: tx.panel, roughness: 0.4 }) : canto, 1); const g = new T.Group(); g.position.set(0, (c0[1] + c1[1]) / 2, (c0[0] + c1[0]) / 2); g.rotation.x = Math.atan2(c1[1] - c0[1], c0[0] - c1[0]); G.add(g); // mandos
  const pon = (ge, ma, x, y, z) => { const o = new T.Mesh(ge, ma); o.position.set(x, y, z); o.castShadow = true; g.add(o); }, crema = m({ color: 0xeeeae0, roughness: 0.25 }), ambar = m({ color: 0xe3b23a, roughness: 0.25 });
  pon(new T.CylinderGeometry(24, 26, 5, 32), negro, -110, 3, 6); pon(new T.CylinderGeometry(4.5, 4.5, 58, 16), cromo, -110, 30, 6); pon(new T.SphereGeometry(18, 32, 24), m({ color: 0x111111, roughness: 0.18 }), -110, 66, 6);
  for (const [x, z, c] of [[30, 14, crema], [74, 2, ambar], [118, -4, crema]]) { pon(new T.CylinderGeometry(17, 18.5, 6, 32), c, x, 3, z); pon(new T.CylinderGeometry(12.5, 12.5, 7, 32), c, x, 7, z); }
  // 4.17.0: jugando, la imagen del emulador va sobre el cristal, entera y sin deformar. Sin nada, vuelve la pantalla de siempre.
  const imagen = (t, a) => {
    if (!t) { if (puesta) { vidrio.remove(puesta); puesta.material.dispose(); puesta = null; } return; }
    if (!puesta) { puesta = new T.Mesh(vidrio.geometry, crudo({ toneMapped: false })); puesta.position.z = 1; vidrio.add(puesta); }
    const p = 300 / 233, q = a / p; puesta.scale.set(Math.min(1, q), Math.min(1, 1 / q), 1); puesta.material.map = t; puesta.material.needsUpdate = true;
  };
  return { o: G, w: W, h: H, d: F, imagen, centro: vidrio.position.toArray(), tira: () => { G.traverse((o) => o.geometry && o.geometry.dispose()); imagen(null); for (const q of basura) q.dispose(); for (const k in tx) if (tx[k]) tx[k].dispose(); } };
}
