// relicario — El álbum de cartas de «Tu setup»: tapas de cuero, lomo y hojas de nueve fundas que se pasan. Medidas en mm.
// Origen: la bisagra de la tapa de detrás; x hacia fuera de ella, y hacia arriba, z hacia quien mira.
// «tapado» es el de la balda, cerrado y ligero; «album», el que se hojea (album-ver.js). El cuero es de Poly Haven (CC0).
import * as T from '../vendor/three/three.module.min.js';
export const W = 238, H = 316, D = 52, PW = 224, PH = 300, COL = ['#8fd3ff', '#d2414f', '#9b5de5', '#e3b341', '#9aa3b2', '#b8733f'], NOM = ['Animadas', 'Rubí', 'Amatista', 'Oro', 'Plata', 'Bronce']; // s: 0 las animadas y de ahí abajo, de más a menos raras
const G0 = 3.5, lim = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, suave = (x) => { x = lim(x, 0, 1); return x * x * (3 - 2 * x); };
export { lim, lerp, suave };
const carga = new T.TextureLoader(), texs = new Map(), arte = new URL('./arte/album/', import.meta.url).href;
export const tex = (n, col) => { if (!texs.has(n)) { const p = carga.loadAsync(arte + n + '.webp').then((t) => { t.anisotropy = 16; if (col) t.colorSpace = T.SRGBColorSpace; return t; }); p.catch(() => texs.delete(n)); texs.set(n, p); } return texs.get(n); };
// Las letras de las cartas, las mismas de la app con su propio nombre para el dibujo.
let letras = null; export const fuentes = () => letras || (letras = Promise.all([['Album Titulo', 'Unbounded-Bold'], ['Album Texto', 'Manrope-Bold']].map(([n, f]) => new FontFace(n, `url(${new URL('../fonts/' + f + '.ttf', import.meta.url).href})`, { weight: '700' }).load().then((x) => document.fonts.add(x)))).catch((e) => console.warn('álbum:', e)));
const lienzo = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// ---------- Cartas ----------
const ESTR = new Path2D('M12 2.2l2.9 6.5 7 .7-5.3 4.7 1.6 6.9L12 17.4 5.8 21l1.6-6.9L2.1 9.4l7-.7z');
const CORO = new Path2D('M3 7.5l4.6 4 4.4-7 4.4 7 4.6-4-1.9 11H4.9zM4.9 19.6h14.2v2H4.9z');
const TIPO = { anim: ['▶ ANIMADA', '#bfe6ff'], arte: ['✦ ARTE', '#ffb0a8'], escenas: ['✦ ESCENA', '#e0b3ff'], personajes: ['✦ PERSONAJE', '#8ff0d8'] };
// Como en relicario: el filo del color de su rareza, la ilustración entera y el nombre abajo.
export function pintaCarta(x, c, im, X, Y, w) {
  const h = w * 1.4, k = w / 315, b = 6 * k, r = 15 * k; x.save(); x.translate(X, Y); x.beginPath(); x.roundRect(0, 0, w, h, r); x.fillStyle = COL[c.s]; x.fill();
  x.beginPath(); x.roundRect(b, b, w - 2 * b, h - 2 * b, r - b * 0.7); x.clip(); x.imageSmoothingQuality = 'high'; x.drawImage(im, b, b, w - 2 * b, h - 2 * b);
  const g = x.createLinearGradient(0, h, 0, h * 0.56); g.addColorStop(0, 'rgba(0,0,0,.92)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, h * 0.55, w, h);
  const [tt, tc] = TIPO[c.k]; x.font = `700 ${11.5 * k}px "Album Texto", sans-serif`; x.letterSpacing = `${1.9 * k}px`; const tw = x.measureText(tt).width; x.fillStyle = 'rgba(0,0,0,.72)'; x.beginPath(); x.roundRect(18 * k, 18 * k, tw + 20 * k, 23 * k, 12 * k); x.fill(); x.fillStyle = tc; x.textBaseline = 'middle'; x.fillText(tt, 28 * k, 30.3 * k);
  const n = c.s ? 6 - c.s : 1, pw = n * 17 * k + 12 * k; x.fillStyle = 'rgba(0,0,0,.72)'; x.beginPath(); x.roundRect(w - 18 * k - pw, 18 * k, pw, 23 * k, 12 * k); x.fill(); x.fillStyle = COL[c.s]; for (let i = 0; i < n; i++) { x.save(); x.translate(w - 18 * k - pw + 6 * k + i * 17 * k, 21 * k); x.scale(0.71 * k, 0.71 * k); x.fill(c.s ? ESTR : CORO); x.restore(); }
  x.letterSpacing = '0px'; x.textBaseline = 'alphabetic'; x.font = `700 ${20.5 * k}px "Album Titulo", sans-serif`; const L = []; for (const p of c.t.split(' ')) { const q = L.length ? L[L.length - 1] + ' ' + p : p; if (L.length && x.measureText(q).width <= w - 46 * k) L[L.length - 1] = q; else L.push(p); }
  if (L.length > 3) { L.length = 3; L[2] += '…'; } x.fillStyle = '#fff'; x.shadowColor = 'rgba(0,0,0,.8)'; x.shadowBlur = 12 * k; L.forEach((l, i) => x.fillText(l, 23 * k, h - 46 * k - (L.length - 1 - i) * 23 * k, w - 44 * k)); x.shadowBlur = 0;
  x.font = `700 ${10.5 * k}px "Album Texto", sans-serif`; x.letterSpacing = `${1.1 * k}px`; x.fillStyle = '#cfd5e3'; let g1 = c.g.toUpperCase(); while (g1.length > 4 && x.measureText(g1).width > w - 105 * k) g1 = g1.slice(0, -2).trimEnd() + '…'; x.fillText(g1, 23 * k, h - 22 * k); x.textAlign = 'right'; x.fillText(c.num, w - 22 * k, h - 22 * k); x.restore();
}
// Recortada a 5:7, como en los sobres, y a la medida a la que se va a ver: las originales pesan varios megas.
async function cuadro(u) { // primer instante de un vídeo
  const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.src = u; await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; setTimeout(no, 6000); }); return v;
}
export async function foto(c, w = 330) {
  const im = c.vid ? await cuadro(c.url) : await fetch(c.url).then((r) => r.blob()).then((b) => createImageBitmap(b)), W0 = im.videoWidth || im.width, H0 = im.videoHeight || im.height, q = W0 / H0 > 5 / 7, a = q ? H0 * 5 / 7 : W0, b = q ? H0 : W0 * 7 / 5;
  const o = await createImageBitmap(im, (W0 - a) / 2, (H0 - b) * 0.3, a, b, { resizeWidth: w, resizeHeight: Math.round(w * 1.4), resizeQuality: 'high' }); if (im.close) im.close(); else im.removeAttribute('src'); return o;
}

// ---------- El objeto ----------
export const SELLOS = [['plata', 'Plata', 0xe9ebf0, 0.27, 1], ['oro', 'Oro', 0xe2b45c, 0.27, 1], ['negro', 'Negro brillante', 0x050506, 0.1, 0]];
// El cuero es el mismo para todos los de la balda, y otro igual para el que se hojea, que va con su propia luz; las letras, de cada uno.
const CU = {}; const cueros = (cual) => CU[cual] || (CU[cual] = (async () => {
  const [tn, tm, dn, dm, ln, lm] = await Promise.all(['tapa-n', 'tapa-m', 'detras-n', 'detras-m', 'lomo-n', 'lomo-m'].map((n) => tex(n)));
  // Cuero: el hilo y el surco se tiñen a partir de la máscara.
  const tinte = (m) => { const i = m.image, c = lienzo(i.width, i.height), x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height), p = d.data; for (let k = 0; k < p.length; k += 4) { const h = p[k] / 255, s = p[k + 2] / 255, v = lerp(24 * (1 - 0.55 * s), 62, h); p[k] = v; p[k + 1] = v; p[k + 2] = v * 1.03; } x.putImageData(d, 0, 0); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 16; return t; };
  const cuero = (n, m) => new T.MeshPhysicalMaterial({ map: tinte(m), normalMap: n, normalScale: new T.Vector2(1.15, 1.15), roughness: 0.47, color: 0x777777, specularIntensity: 0.75, envMapIntensity: 0.7, side: T.DoubleSide });
  const mt = cuero(tn, tm), md = cuero(dn, dm), ml = cuero(ln, lm), forro = new T.MeshStandardMaterial({ color: 0x131315, roughness: 0.95 });
  const sello = (n, m) => new T.MeshPhysicalMaterial({ alphaMap: m, transparent: true, normalMap: n, normalScale: new T.Vector2(0.9, 0.9), metalness: 1, roughness: 0.3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false });
  return { mt, md, ml, forro, sellos: () => [sello(tn, tm), sello(ln, lm)] };
})().catch((e) => { delete CU[cual]; throw e; }));
// Las tapas y el lomo, en g. Devuelve cómo abrirlas y cómo cambiar las letras.
async function tapas(g, cual, sep) { // sep: lo que se separan las letras del cuero; de lejos, con menos, se mezclan
  const { mt, md, ml, forro, sellos } = await cueros(cual), [s1, s2] = sellos();
  function tapa(m, sel) {
    const o = new T.Group(), R = 9, s = new T.Shape(), x0 = 1.5, b = 1.4; s.moveTo(x0 + b, -H / 2 + b); s.lineTo(W - R, -H / 2 + b); s.absarc(W - R, -H / 2 + R, R - b, -Math.PI / 2, 0); s.lineTo(W - b, H / 2 - R); s.absarc(W - R, H / 2 - R, R - b, 0, Math.PI / 2); s.lineTo(x0 + b, H / 2 - b); s.closePath();
    const e = new T.ExtrudeGeometry(s, { depth: G0 - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 5, curveSegments: 10 }); e.translate(0, 0, b); const p = e.attributes.position, uv = e.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / W, p.getY(i) / H + 0.5);
    const a = new T.Mesh(e, m); a.castShadow = a.receiveShadow = true; o.add(a);
    const f = new T.ShapeGeometry(new T.Shape([[5, -H / 2 + 5], [W - 5, -H / 2 + 5], [W - 5, H / 2 - 5], [5, H / 2 - 5]].map((q) => new T.Vector2(...q)))), fo = new T.Mesh(f, forro); fo.rotation.x = Math.PI; fo.position.z = -0.25; fo.receiveShadow = true; o.add(fo);
    if (sel) { const q = new T.PlaneGeometry(W, H); q.translate(W / 2, 0, G0 + sep); const z = new T.Mesh(q, sel); z.receiveShadow = true; o.add(z); } return o;
  }
  const delante = tapa(mt, s1), detras = new T.Group(); { const d = tapa(md); d.rotation.x = Math.PI; detras.add(d); } g.add(delante, detras);
  // Lomo abombado. En su sitio cuando está abierto: de x = 0 a -D, por fuera hacia -z.
  const lomo = new T.Group(); {
    const n = 28, hace = (dz, dar) => { const q = new T.PlaneGeometry(1, 1, n, 1), p = q.attributes.position, u = q.attributes.uv; for (let i = 0; i < p.count; i++) { const k = u.getX(i), s = lerp(-3, D + 3, k), e = Math.max(0, Math.sin(Math.PI * lim(s / D, 0, 1))); p.setXYZ(i, -s, (u.getY(i) - 0.5) * H, -(G0 - 1.6 + 6 * Math.pow(e, 0.7)) + dz); } if (dar) q.index.array.reverse(); q.computeVertexNormals(); return q; };
    const a = new T.Mesh(hace(0), ml), s = new T.Mesh(hace(-sep), s2), b = new T.Mesh(hace(1.8), forro); forro.side = T.DoubleSide; a.castShadow = a.receiveShadow = true; b.castShadow = true; lomo.add(a, b, s); g.add(lomo);
  }
  const pinta = (i) => { const s = SELLOS[i] || SELLOS[0]; for (const m of [s1, s2]) { m.color.set(s[2]); m.roughness = s[3]; m.metalness = s[4]; m.clearcoat = s[4] ? 0 : 1; } };
  const abre = (o) => { const t = Math.PI / 2 * (1 + o); delante.position.set(D * Math.cos(t), 0, D * Math.sin(t)); delante.rotation.y = -Math.PI * o; lomo.rotation.y = (1 - o) * Math.PI / 2; };
  abre(0); pinta(0); return { pinta, abre, tira() { g.traverse((o) => o.geometry && o.geometry.dispose()); s1.dispose(); s2.dispose(); } };
}
// Cerrado y de pie, de lomo hacia z: el de la balda. Por dentro, un taco de hojas.
let tacoT = null; export async function tapado(v) {
  const G = new T.Group(), g = new T.Group(), t = await tapas(g, 'balda', 0.4); g.rotation.y = Math.PI / 2; g.position.set(-D / 2, H / 2, W / 2 - 3); G.add(g);
  if (!tacoT) { const c = lienzo(128, 4), x = c.getContext('2d'); for (let i = 0; i < 128; i++) { const q = i % 4; x.fillStyle = q < 1 ? '#060607' : q < 3 ? '#1d1d20' : '#121214'; x.fillRect(i, 0, 1, 4); } tacoT = new T.CanvasTexture(c); tacoT.colorSpace = T.SRGBColorSpace; tacoT.anisotropy = 8; }
  const m = new T.MeshStandardMaterial({ map: tacoT, roughness: 0.8 }), q = new T.BoxGeometry(D - 3, PH, PW), o = new T.Mesh(q, m); o.position.set(0, H / 2, -2); o.castShadow = o.receiveShadow = true; G.add(o); t.pinta(v);
  return { o: G, dentro: g, w: D + 2 * G0, h: H, d: W + 8, pinta: t.pinta, tira() { t.tira(); m.dispose(); q.dispose(); } };
}

export async function album(cartas, r) {
  const caras = Math.ceil(cartas.length / 9), N = Math.max(1, Math.ceil(caras / 2)), GR = (D - 4) / N, g = new T.Group(), K = 5, [t, fn, fm] = await Promise.all([tapas(g, 'mano', 0.05), tex('funda-n'), tex('funda-m')]);

  // ---------- Hojas ----------
  const SG = 26, FI = 4, nv = (SG + 1) * (FI + 1), tela = lienzo(256, 256); { const x = tela.getContext('2d'), d = x.createImageData(256, 256); for (let i = 0; i < d.data.length; i += 4) { const v = 17 + Math.random() * 9 + ((i / 4) % 4 < 2 ? 1.5 : 0); d.data.set([v, v, v * 1.06, 255], i); } x.putImageData(d, 0, 0); }
  fn.wrapS = fm.wrapS = T.RepeatWrapping; const esp = (t) => { const q = t.clone(); q.repeat.x = -1; q.offset.x = 1; q.needsUpdate = true; return q; }, fn2 = esp(fn), fm2 = esp(fm), liso = lienzo(4, 4); { const x = liso.getContext('2d'); x.fillStyle = '#121214'; x.fillRect(0, 0, 4, 4); } const vacia = new T.CanvasTexture(liso); vacia.colorSpace = T.SRGBColorSpace;
  const canto = new T.MeshStandardMaterial({ color: 0x17171a, roughness: 0.9, side: T.DoubleSide });
  const idx = (s) => { const l = []; for (let j = 0; j < FI; j++) for (let i = 0; i < SG; i++) { const a = j * (SG + 1) + i, b = a + SG + 1; s > 0 ? l.push(a, b, a + 1, b, b + 1, a + 1) : l.push(a, a + 1, b, b, a + 1, b + 1); } return l; };
  const malla = (n, uv, ix, m) => { const q = new T.BufferGeometry(); q.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); q.setAttribute('normal', new T.BufferAttribute(new Float32Array(n * 3), 3)); q.setAttribute('uv', new T.BufferAttribute(new Float32Array(uv), 2)); q.setIndex(ix); q.boundingSphere = new T.Sphere(new T.Vector3(), 600); const o = new T.Mesh(q, m); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const hojas = Array.from({ length: N }, (_, i) => {
    const h = { i, q: 0, va: 0, espera: 0, caras: [], sucia: true };
    for (const s of [1, -1]) { const uv = []; for (let j = 0; j <= FI; j++) for (let k = 0; k <= SG; k++) uv.push(s > 0 ? k / SG : 1 - k / SG, 1 - j / FI);
      const m = new T.MeshPhysicalMaterial({ map: vacia, roughness: 0.8, clearcoat: 1, clearcoatMap: s > 0 ? fm : fm2, clearcoatRoughness: 0.2, clearcoatNormalMap: s > 0 ? fn : fn2, clearcoatNormalScale: new T.Vector2(s * 0.9, 0.9) }); const o = malla(nv, uv, idx(s), m); o.userData = { cara: 2 * i + (s > 0 ? 0 : 1) }; h.caras.push(o); }
    const ix = []; for (let k = 0; k < 2 * SG + FI; k++) ix.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2); h.canto = malla((2 * SG + FI + 1) * 2, new Array((2 * SG + FI + 1) * 4).fill(0), ix, canto);
    const c = cartas[i * 18], ant = cartas[i * 18 - 1]; if (c && (!ant || ant.s !== c.s)) { h.lengua = new T.Mesh(new T.BoxGeometry(11, 30, 1.1), new T.MeshStandardMaterial({ color: new T.Color(COL[c.s]).multiplyScalar(0.8), roughness: 0.5 })); h.lengua.castShadow = true; h.lengua.userData = { s: c.s }; g.add(h.lengua); } return h;
  });
  // La forma de una hoja: q 0 = a la derecha, 1 = a la izquierda. ab: cómo de abierto está el álbum.
  function forma(h, ab) {
    const { i } = h, hd = (N - 1 - i + 0.5) * GR + 1, hi = (i + 0.5) * GR + 1, bx = lerp(5, -D * (N - i - 0.5) / N, ab), ds = PW / SG, P = h.pts || (h.pts = new Float32Array(nv * 3)), rep = (alto, u) => lerp(alto, alto * (1 - Math.exp(-Math.max(0, u) / 16)), ab);
    for (let j = 0; j <= FI; j++) { let x = 0, z = 0; const fila = lim(h.q * 1.07 - 0.07 * (1 - j / FI), 0, 1);
      for (let k = 0; k <= SG; k++) { const u = k / SG, a = Math.PI * suave(fila * 1.38 - 0.38 * (1 - u)); if (k) { x += Math.cos(a) * ds; z += Math.sin(a) * ds; } const w = Math.abs(x), q = (1 - Math.cos(a)) / 2, zd = rep(hd, w), zi = rep(hi, w), n = (j * (SG + 1) + k) * 3;
        P[n] = bx + x; P[n + 1] = PH / 2 - (j / FI) * PH; P[n + 2] = Math.max(z + lerp(zd, zi, q), x < 0 ? zi : zd); } }
    const A = h.caras[0].geometry, B = h.caras[1].geometry; A.attributes.position.array.set(P); A.computeVertexNormals(); const nn = A.attributes.normal.array, pa = A.attributes.position.array, pb = B.attributes.position.array, nb = B.attributes.normal.array, e0 = Math.min(1.25, GR * 0.42);
    for (let k = 0; k < nv * 3; k++) { const e = e0 * (0.12 + 0.88 * suave(((Math.floor(k / 3) % (SG + 1)) / SG) * 7)); pa[k] = P[k] + nn[k] * e; pb[k] = P[k] - nn[k] * e; nb[k] = -nn[k]; }
    const C = h.canto.geometry, pc = C.attributes.position.array; let m = 0; const mete = (v) => { for (const q of [pa, pb]) { pc[m++] = q[v * 3]; pc[m++] = q[v * 3 + 1]; pc[m++] = q[v * 3 + 2]; } }; for (let k = 0; k <= SG; k++) mete(k); for (let j = 1; j <= FI; j++) mete(j * (SG + 1) + SG); for (let k = SG - 1; k >= 0; k--) mete(FI * (SG + 1) + k); C.computeVertexNormals();
    for (const q of [A, B, C]) { q.attributes.position.needsUpdate = q.attributes.normal.needsUpdate = true; } h.nn = nn;
    if (h.lengua) { const t = punto(h, PW + 4.2, 30 + h.lengua.userData.s * 46, 0); h.lengua.position.copy(t.p); h.lengua.quaternion.copy(t.q); }
  }
  // Punto de la hoja a «u» mm del doblez y «v» mm desde arriba, con su giro. cara 0 delante, 1 detrás.
  const X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3(), MM = new T.Matrix4();
  function punto(h, u, v, cara, sep = 0) {
    const P = h.pts, k = lim(Math.floor((u / PW) * SG), 0, SG - 1), f = (u / PW) * SG - k, j = lim(Math.floor((v / PH) * FI), 0, FI - 1), fj = (v / PH) * FI - j, a = (j * (SG + 1) + k) * 3, b = a + (SG + 1) * 3, at = (n) => lerp(lerp(P[a + n], P[a + 3 + n], f), lerp(P[b + n], P[b + 3 + n], f), fj);
    const p = new T.Vector3(at(0), at(1), at(2)); X.set(P[a + 3] - P[a], 0, P[a + 5] - P[a + 2]).normalize(); Y.set(0, 1, 0); if (cara) X.negate(); Z.crossVectors(X, Y).normalize(); MM.makeBasis(X, Y, Z); p.addScaledVector(Z, sep); return { p, q: new T.Quaternion().setFromRotationMatrix(MM) };
  }
  const sitio = (n) => { const c = n % 9, cara = Math.floor(n / 9), co = c % 3, fi = Math.floor(c / 3), at = cara % 2; return { h: hojas[cara >> 1], u: at ? 14 + (2 - co) * 68 + 34 : 14 + co * 68 + 34, v: 6 + fi * 96 + 48.5, at, cara }; };
  const enFunda = (n, sep = 1.6) => { const s = sitio(n); return punto(s.h, s.u, s.v, s.at, sep); };

  // ---------- Lo dibujado en cada cara ----------
  const pint = new Map(); // cara -> { c, x, t }
  function funda(P, n) {
    const c = cartas[n], k = n % 9, at = Math.floor(n / 9) % 2, x0 = (at ? 6 : 14) + (k % 3) * 68, y0 = 6 + Math.floor(k / 3) * 96, x = P.x; x.save(); x.scale(K, K); x.fillStyle = tp(x); x.beginPath(); x.rect(x0, y0, 68, 96); x.fill(); x.fillStyle = 'rgba(255,255,255,.028)'; x.beginPath(); x.roundRect(x0 + 1, y0 + 1, 66, 94, 1.5); x.fill(); x.strokeStyle = 'rgba(0,0,0,.55)'; x.lineWidth = 0.5; x.stroke();
    const X0 = x0 + 2.5, Y0 = y0 + 4.4; if (!c.mia || c.fuera) { x.fillStyle = 'rgba(0,0,0,.34)'; x.beginPath(); x.roundRect(X0, Y0, 63, 88.2, 3); x.fill(); x.fillStyle = 'rgba(255,255,255,.3)'; x.font = '700 6px "Album Titulo", sans-serif'; x.textAlign = 'center'; x.fillText(c.num.split('/')[0], x0 + 34, y0 + 51); }
    else { x.fillStyle = 'rgba(0,0,0,.6)'; x.beginPath(); x.roundRect(X0 - 0.4, Y0 + 0.3, 63.8, 88.9, 3); x.fill(); if (c.im) pintaCarta(x, c, c.im, X0, Y0, 63); } x.restore();
  }
  const tp = (x) => { const p = x.createPattern(tela, 'repeat'); p.setTransform(new DOMMatrix().scale(1 / K)); return p; };
  let va = null; function pide(k) { // las caras de alrededor, de una en una
    for (const [c, P] of pint) if (Math.abs(c - 2 * k + 0.5) > 9) { P.t.dispose(); pint.delete(c); for (const q of cartas.slice(c * 9, c * 9 + 9)) if (q.im) { q.im.close(); q.im = null; } hojas[c >> 1].caras[c % 2].material.map = vacia; }
    if (va) return; const q = [0, -1, 2, -3, 1, -2, 3, 4, -4, -5].map((d) => 2 * k + d).find((c) => c >= 0 && c < caras && !pint.has(c)); if (q === undefined) return;
    va = cara(q).catch((e) => console.warn(e)).finally(() => { va = null; });
  }
  async function cara(n) {
    const l = []; for (let i = n * 9; i < n * 9 + 9; i++) if (cartas[i] && cartas[i].mia && !cartas[i].im) l.push(foto(cartas[i]).then((im) => { cartas[i].im = im; }, () => {})); await Promise.all(l); if (pint.has(n)) return;
    const c = lienzo(PW * K, PH * K), x = c.getContext('2d'), P = { c, x }; x.save(); x.scale(K, K); x.fillStyle = tp(x); x.fillRect(0, 0, PW, PH); x.restore(); for (let i = n * 9; i < n * 9 + 9; i++) if (cartas[i]) funda(P, i);
    P.t = new T.CanvasTexture(c); P.t.colorSpace = T.SRGBColorSpace; P.t.anisotropy = 16; r.initTexture(P.t); pint.set(n, P); hojas[n >> 1].caras[n % 2].material.map = P.t;
  }
  const repinta = (n) => { const P = pint.get(Math.floor(n / 9)); if (P) { funda(P, n); P.t.needsUpdate = true; } };

  const A = { g, N, hojas, caras, k: 0, o: 0, pinta: t.pinta, enFunda, sitio, repinta, cara, pide, centro: new T.Vector3(),
    // k: hojas ya pasadas.
    ve(k) { k = lim(k, 0, N); if (k === A.k) return false; const d = k > A.k ? 1 : -1, cada = Math.min(0.07, 0.6 / Math.abs(k - A.k)); let n = 0; for (let i = d > 0 ? A.k : A.k - 1; d > 0 ? i < k : i >= k; i += d) { const h = hojas[i]; h.va = d > 0 ? 1 : 0; h.espera = n++ * cada; } A.k = k; return true; },
    abre(o) { // 0 cerrado, 1 abierto del todo
      A.o = o; t.abre(o); for (const h of hojas) h.sucia = true; A.centro.set(lerp(W / 2, -D / 2, suave(o)), 0, lerp(D / 2, 8, o)); },
    paso(dt) { let m = false; for (const h of hojas) { if (h.q !== h.va) { m = true; if (h.espera > 0) { h.espera -= dt; continue; } h.q = h.va > h.q ? Math.min(1, h.q + dt / 0.75) : Math.max(0, h.q - dt / 0.75); h.sucia = true; } if (h.sucia) { const q = h.q; h.q = q < 0.5 ? 2 * q * q * 0.6 + 0.4 * q : 1 - (2 * (1 - q) * (1 - q) * 0.6 + 0.4 * (1 - q)); forma(h, A.o); h.q = q; h.sucia = false; m = true; } } return m; },
    // Con cientos de cartas, solo se dibujan enteras las hojas de encima de cada lado; de las demás, el canto.
    aligera() { for (const h of hojas) { const ve = A.o < 1 || h.q !== h.va || h.espera > 0 || Math.abs(h.i - A.k + 0.5) < 3; for (const m of h.caras) m.visible = ve; h.canto.castShadow = ve; } },
    tira() { t.tira(); for (const P of pint.values()) P.t.dispose(); for (const c of cartas) if (c.im) { c.im.close(); c.im = null; } for (const h of hojas) for (const m of h.caras) m.material.dispose(); g.traverse((o) => o.geometry && o.geometry.dispose()); vacia.dispose(); fn2.dispose(); fm2.dispose(); A.fuera = true; },
    get quieto() { return hojas.every((h) => h.q === h.va); } };
  A.abre(0); return A;
}
