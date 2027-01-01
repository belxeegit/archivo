// relicario 5.18.0 — El techo del setup, con sus vigas. Dos dibujos en total (las vigas, todas juntas, y lo que hay entre ellas), y solo cuando se mira hacia arriba.
// No da sombra ni entra en las cuentas de la luz ni en los reflejos: el cuarto se ve igual con cualquiera. Las sombras de los rincones van pintadas en los propios puntos. Medidas en mm.
import * as T from '../vendor/three/three.module.min.js';
import { CX, LADO, ZT, textura } from './cuarto.js';
export const ALTO = 2160, CUMBRE = 3010, ALERO = 2070; // el techo plano, a 2,60 m del suelo; el de dos aguas, de los lados al centro
const LARGO = 8200;
// El color de las vigas y de lo de en medio; mas: cuánto se aclara la foto, que es gris; tabla: lo de en medio es de madera.
export const TECHOS = [
  ['rustico', 'Vigas rústicas', 'repeating-linear-gradient(90deg,#3d2a1e 0 22%,#ece8df 22% 50%)', { viga: 0xa87650, col: 0xe6e2d9 }],
  ['viguetas', 'Viguetas', 'linear-gradient(0deg,#4a3020 0 24%,transparent 0),repeating-linear-gradient(90deg,#5b3d29 0 12%,#ece8df 12% 25%)', { viga: 0xb98a62, col: 0xe6e2d9 }],
  ['cabana', 'Roble y tabla', 'repeating-linear-gradient(90deg,#8a5a31 0 22%,#d0a06a 22% 50%)', { viga: 0xe0a468, col: 0xf0ba7c, tabla: 1 }],
  ['buhardilla', 'Buhardilla', 'linear-gradient(150deg,transparent 50%,#ece8df 0),linear-gradient(210deg,#4a3020 50%,#ece8df 0)', { viga: 0xb07d55, col: 0xe6e2d9, agua: 1 }],
  ['nordico', 'Madera decapada', 'repeating-linear-gradient(90deg,#d9d5cc 0 22%,#b9a998 22% 50%)', { viga: 0xfffaf0, col: 0xfffaf0, tabla: 1, mas: 1.75 }],
  ['liso', 'Liso, sin vigas', '#ece8df', { col: 0xe6e2d9 }],
];
export const techoAlto = (k) => (k === 'buhardilla' ? CUMBRE : ALTO); // hasta dónde se calcula la luz de las paredes

// Los puntos de una pieza: sitio, hacia dónde mira, dibujo en mm y sombra.
const bolsa = () => ({ p: [], n: [], u: [], c: [], i: [] });
function malla(b) { const g = new T.BufferGeometry(); for (const [k, v, m] of [['position', b.p, 3], ['normal', b.n, 3], ['uv', b.u, 2], ['color', b.c, 3]]) g.setAttribute(k, new T.Float32BufferAttribute(v, m)); g.setIndex(b.i); g.computeBoundingSphere(); return g; }
// Una rejilla: f(a, b) da [x, y, z, u, v, sombra]. La normal sale de sus vecinos.
const P1 = new T.Vector3(), P2 = new T.Vector3(), P3 = new T.Vector3();
function rejilla(b, as, bs, f) {
  const o = b.p.length / 3, W = bs.length, q = as.map((a, i) => bs.map((c, j) => f(a, c, i, j))), de = (i, j) => q[Math.max(0, Math.min(as.length - 1, i))][Math.max(0, Math.min(W - 1, j))];
  as.forEach((_, i) => bs.forEach((_2, j) => { const e = q[i][j]; b.p.push(e[0], e[1], e[2]); b.u.push(e[3], e[4]); b.c.push(e[5], e[5], e[5]); P1.set(...de(i + 1, j)).sub(P3.set(...de(i - 1, j))); P2.set(...de(i, j + 1)).sub(P3.set(...de(i, j - 1))); P1.cross(P2).normalize(); b.n.push(P1.x, P1.y, P1.z); if (i && j) { const k = o + i * W + j; b.i.push(k - W - 1, k - 1, k, k - W - 1, k, k - W); } }));
}
// Una viga de p a q, cortada a hacha: an × al, los cantos matados y nunca del todo recta. arriba: hacia dónde queda el techo. libre: no toca el techo, así que arriba no oscurece.
function viga(b, p, q, an, al, azar, { arriba = new T.Vector3(0, 1, 0), tosca = 5, libre = 0 } = {}) {
  const eje = q.clone().sub(p), L = eje.length(); eje.normalize(); const lado = new T.Vector3().crossVectors(eje, arriba).normalize(), alza = new T.Vector3().crossVectors(lado, eje), n = Math.max(1, Math.round(L / 260)), c = Math.min(an, al) * 0.09, x = an / 2, y = al / 2, ts = [...Array(n + 1).keys()];
  const esq = [[-x, y - c], [-x, -y + c], [-x + c, -y], [x - c, -y], [x, -y + c], [x, y - c], [x - c, y], [-x + c, y]], baila = esq.map(() => ts.map(() => [(azar() - 0.5) * tosca, (azar() - 0.5) * tosca])), u0 = azar() * 900, v0 = azar() * 900; // baila: lo que se sale cada canto en cada tramo
  let u = u0; for (let k = 0; k < (libre ? 8 : 5); k++) { const m = (k + 1) % 8, an2 = Math.hypot(esq[m][0] - esq[k][0], esq[m][1] - esq[k][1]); rejilla(b, ts, [0, 1], (t, s) => { const e = s ? m : k, [bx, by] = baila[e][t], a = esq[e][0] + bx, h = esq[e][1] + by, o = p.clone().addScaledVector(eje, t / n * L).addScaledVector(lado, a).addScaledVector(alza, h); return [o.x, o.y, o.z, u + s * an2, v0 + t / n * L, libre ? 0.95 : 0.52 + 0.48 * Math.min(1, Math.max(0, 0.5 - h / al) * 1.5)]; }); u += an2 + (k % 2 ? 0 : 7); }
}
// Cortes de una rejilla, más juntos al lado de cada canto para que su sombra salga suave.
const CERCA = [0, 25, 60, 120, 220, 380], cortes = (a, b, cantos, paso = 900) => { const l = new Set([a, b]); for (let x = a; x < b; x += paso) l.add(x); for (const c of cantos) for (const d of CERCA) for (const s of [-1, 1]) { const x = c + s * d; if (x > a && x < b) l.add(x); } return [...l].sort((x, y) => x - y); };
const roce = (d, k = 0.42) => 1 - k * Math.exp(-Math.max(0, d) / 75);

function monta(k) {
  let s = 7; const azar = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, V = (x, y, z) => new T.Vector3(x, y, z), vig = bolsa(), lis = bolsa(), A = LADO + 4, Z0 = ZT - 4, x0 = CX - A, x1 = CX + A, z1 = ZT + LARGO, zs = [], xs = []; // xs, zs: [centro, medio ancho] de lo que toca el techo a lo largo y a lo ancho
  if (k === 'rustico' || k === 'cabana' || k === 'nordico') for (let i = 0; i < 5; i++) { const x = CX + (i - 2) * 900, an = k === 'rustico' ? 170 + azar() * 30 : 150; xs.push([x, an / 2]); viga(vig, V(x, ALTO - 78, Z0), V(x, ALTO - 78, z1), an, 165, azar, { tosca: k === 'rustico' ? 13 : 3 }); }
  if (k === 'viguetas') { for (let i = 0; i < 11; i++) { const x = CX + (i - 5) * 405; xs.push([x, 42]); viga(vig, V(x, ALTO - 48, Z0), V(x, ALTO - 48, z1), 84, 104, azar, { tosca: 5 }); } for (const z of [ZT + 1700, ZT + 4300, ZT + 6900]) viga(vig, V(x0, ALTO - 190, z), V(x1, ALTO - 190, z), 210, 190, azar, { tosca: 12, libre: 1 }); }
  if (k !== 'buhardilla') {
    const cx = xs.flatMap(([x, m]) => [x - m, x + m]); rejilla(lis, cortes(x0, x1, [...cx, x0, x1]), cortes(Z0, z1, [Z0]), (x, z) => [x, ALTO, z, x, z, Math.min(1, xs.reduce((n, [c, m]) => n * (Math.abs(x - c) < m ? 0.5 : roce(Math.abs(x - c) - m)), 1)) * roce(z - Z0, 0.3) * roce(Math.min(x - x0, x1 - x), 0.3)]);
  } else {
    const sube = CUMBRE - ALERO, L = Math.hypot(A, sube), pares = []; for (let z = ZT + 330; z < z1; z += 720) pares.push(z);
    for (const l of [-1, 1]) {
      const en = (d, z, baja = 0) => V(CX + l * (A - d / L * A) - l * baja * sube / L, ALERO + d / L * sube - baja * A / L, z), fuera = V(l * sube / L, A / L, 0); // d: lo que se ha subido por el faldón; baja: lo que se separa de él
      for (const z of pares) viga(vig, en(0, z, 58), en(L, z, 58), 105, 124, azar, { arriba: fuera, tosca: 8 });
      const f = (z, d) => { const q = en(d, z); return [q.x, q.y, q.z, d, z, pares.reduce((n, c) => n * (Math.abs(z - c) < 52 ? 0.5 : roce(Math.abs(z - c) - 52)), 1) * roce(z - Z0, 0.3) * roce(d, 0.3) * roce(L - d - 60, 0.3)]; }, ds = cortes(0, L, [0, L]), zc = cortes(Z0, z1, [Z0, ...pares.flatMap((z) => [z - 52, z + 52])]);
      rejilla(lis, l < 0 ? [...zc].reverse() : zc, ds, f);
      viga(vig, V(CX + l * (A - 60), ALERO - 20, Z0), V(CX + l * (A - 60), ALERO - 20, z1), 130, 150, azar, { tosca: 6, libre: 1 }); // la que va apoyada en la pared
    }
    viga(vig, V(CX, CUMBRE - 150, Z0), V(CX, CUMBRE - 150, z1), 170, 230, azar, { tosca: 10, libre: 1 });
    for (const z of [ZT + 1770, ZT + 3930, ZT + 6090]) { viga(vig, V(x0, ALERO + 30, z), V(x1, ALERO + 30, z), 165, 175, azar, { tosca: 12, libre: 1 }); viga(vig, V(CX, ALERO + 110, z), V(CX, CUMBRE - 250, z), 140, 140, azar, { arriba: V(0, 0, 1), tosca: 9, libre: 1 }); } // tirante y pendolón
  }
  return [vig.i.length ? malla(vig) : null, malla(lis)];
}

export function techo(R, liso) {
  const claro = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); claro.colorSpace = T.SRGBColorSpace; claro.needsUpdate = true;
  const mat = () => new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, map: claro, normalMap: liso }), mv = mat(), ml = mat(), G = new T.Group(), v = new T.Mesh(new T.BufferGeometry(), mv), l = new T.Mesh(new T.BufferGeometry(), ml); G.add(v, l); R.add(G); for (const o of [v, l]) { o.receiveShadow = false; o.renderOrder = 5; }
  const foto = (n, col, mm) => { const t = textura(n, col); t.repeat.set(1 / mm, 1 / mm); return t; }, yeso = liso.clone(); yeso.repeat.set(1 / 1750, 1 / 1750); let puesto = null;
  return { G, get k() { return puesto; },
    pon(k) {
      const q = TECHOS.find((t) => t[0] === k) || TECHOS[0]; if (q[0] === puesto) return; puesto = q[0]; const c = q[3], [gv, gl] = monta(q[0]); v.geometry.dispose(); l.geometry.dispose(); v.visible = !!gv; if (gv) v.geometry = gv; l.geometry = gl;
      if (gv) { mv.map = foto('viga-d', 1, 700); mv.normalMap = foto('viga-n', 0, 700); mv.normalScale.setScalar(q[0] === 'nordico' ? 0.5 : 1); mv.color.set(c.viga).multiplyScalar(c.mas || 1); mv.roughness = q[0] === 'nordico' ? 0.6 : 0.82; }
      ml.map = c.tabla ? foto('tabla-d', 1, 1890) : claro; ml.normalMap = c.tabla ? foto('tabla-n', 0, 1890) : yeso; ml.normalScale.setScalar(c.tabla ? 1 : 0.45); ml.color.set(c.col).multiplyScalar(c.tabla ? c.mas || 1.15 : 1); ml.roughness = c.tabla ? 0.7 : 0.94;
    } };
}
