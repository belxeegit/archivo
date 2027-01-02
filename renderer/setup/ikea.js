// relicario 4.4.0 — Lámparas y plantas como las de IKEA, a su tamaño: globo de cristal, rosquilla, columna de papel, lámpara de brazo y
// quinqué; monstera en su cesto, ficus, lengua de tigre y poto. Unas están hechas a mano y otras son modelos (consolas3d/CREDITOS.md).
import * as T from '../vendor/three/three.module.min.js';
import { alAire } from './brisa.js';

// clon(modelo), apoya(o, escala, giro), std(material) y pon(forma, material, x, y, z) vienen de cosas.js.
export function ikea({ clon, apoya, std, pon }) {
  const torno = (p, m) => pon(new T.LatheGeometry(p.map(([a, b]) => new T.Vector2(a, b)), 72), m), sinSombra = (o) => { o.castShadow = o.receiveShadow = false; return o; };
  const suelta = (G) => () => G.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.material.map) o.material.map.dispose(); if (o.material.emissiveMap && o.material.emissiveMap !== o.material.map) o.material.emissiveMap.dispose(); o.material.dispose(); } });
  // Lo que da luz se ve más claro por el centro que por el borde, como el cristal opal o el papel.
  const brilla = (col, borde, f) => { const m = std({ color: 0xf2ece2, roughness: 0.32, emissive: col, emissiveIntensity: f }); m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance *= mix(${borde.toFixed(2)}, 1.0, pow(abs(dot(normalize(vNormal), normalize(vViewPosition))), 1.3));`); }; m.customProgramCacheKey = () => 'brilla' + borde; return m; };

  // Globo de cristal blanco: 25 cm de ancho y 24 de alto.
  function globo() {
    const G = new T.Group(), R = 125, p = [[0, 0], [54, 0], [57, 4], [57, 12]]; for (let i = 0; i <= 40; i++) { const a = -1.1 + (i / 40) * (Math.PI / 2 + 1.1); p.push([Math.max(0, Math.cos(a) * R), 122 + Math.sin(a) * 118]); }
    G.add(sinSombra(torno(p.slice(3), brilla(0xffd9a8, 0.5, 0.95)))); G.add(torno(p.slice(0, 4), std({ color: 0xe9e6df, roughness: 0.5 }))); return { o: G, w: 250, h: 240, d: 250, luz: { p: [0, 150, 40], col: 0xffc78a, f: 150000 }, tira: suelta(G) };
  }
  // Rosquilla de cristal: 30 cm de ancho y 11 de grueso. Tumbada en el mueble o colgada en la pared.
  const TONO = [[0xff6a14, 0xff4606, 0xff7a24], [0xf4eee4, 0xffd9ae, 0xffcf98]];
  function rosquilla(v, pared) {
    const G = new T.Group(), [c, e, l] = TONO[v % 2], m = brilla(e, v % 2 ? 0.5 : 0.35, v % 2 ? 0.95 : 1.15); m.color.set(c); m.roughness = 0.12; const o = sinSombra(pon(new T.TorusGeometry(95, 55, 40, 96), m)); G.add(o);
    if (pared) { o.position.z = 62; const b = pon(new T.TorusGeometry(95, 12, 10, 64), std({ color: 0xe9e6df, roughness: 0.6 }), 0, 0, 10); G.add(b); return { o: G, w: 300, h: 300, d: 117, luz: { p: [0, 0, 190], col: l, f: 130000 }, tira: suelta(G) }; }
    o.rotation.x = Math.PI / 2; o.position.y = 55; return { o: G, w: 300, h: 110, d: 300, luz: { p: [0, 150, 0], col: l, f: 120000 }, tira: suelta(G) };
  }
  // Columna de papel de arroz: 22 x 22 x 116 cm, de pie en el suelo.
  function columna() {
    const G = new T.Group(), W = 212, H = 1130, c = document.createElement('canvas'); c.width = 256; c.height = 1024; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 1024); for (const [a, k] of [[0, '#b98a58'], [0.14, '#efc795'], [0.32, '#fff0d8'], [0.55, '#fff4e0'], [0.82, '#f3cf9f'], [1, '#c4935e']]) g.addColorStop(a, k); x.fillStyle = g; x.fillRect(0, 0, 256, 1024);
    x.lineWidth = 0.7; for (let i = 0; i < 900; i++) { const u = Math.random() * 256, v = Math.random() * 1024, a = Math.random() * 6.28, l = 6 + Math.random() * 26; x.strokeStyle = i % 3 ? 'rgba(255,255,255,.16)' : 'rgba(120,80,40,.13)'; x.beginPath(); x.moveTo(u, v); x.quadraticCurveTo(u + Math.cos(a) * l * 0.6, v + Math.sin(a) * l * 0.3, u + Math.cos(a) * l, v + Math.sin(a) * l); x.stroke(); }
    x.fillStyle = 'rgba(90,60,30,.3)'; for (let i = 1; i < 28; i++) x.fillRect(0, i * 1024 / 28, 256, 1.6); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
    // El papel se mete un poco entre aro y aro.
    const e = new T.BoxGeometry(W, H, W, 1, 28 * 6, 1), p = e.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 - 0.016 * Math.abs(Math.sin(((p.getY(i) / H + 0.5) * 28) * Math.PI)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } e.computeVertexNormals();
    const pa = std({ color: 0xcfc3ae, map: t, roughness: 0.95, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.85 }); G.add(sinSombra(pon(e, pa, 0, 30 + H / 2, 0))); const al = std({ color: 0xdedbd3, roughness: 0.45, metalness: 0.3 });
    for (const y of [28, 30 + H]) for (const s of [-1, 1]) { G.add(pon(new T.BoxGeometry(220, 4, 4), al, 0, y, s * 108), pon(new T.BoxGeometry(4, 4, 220), al, s * 108, y, 0)); } for (const a of [-1, 1]) for (const b of [-1, 1]) G.add(pon(new T.BoxGeometry(5, 30, 5), al, a * 107, 15, b * 107));
    return { o: G, w: 220, h: 1162, d: 220, luz: { p: [0, 640, 170], col: 0xffcf98, f: 230000, lejos: 1700 }, tira: suelta(G) };
  }
  // De brazo, 42 cm de alto: la bombilla va dentro de la pantalla.
  async function brazo() {
    const s = await clon('lampara-pie'), b = sinSombra(pon(new T.SphereGeometry(0.042, 24, 16), std({ color: 0x331a05, emissive: 0xffc98a, emissiveIntensity: 5 }), -0.408, 0.235, 0)); s.add(b); const q = apoya(s, 432, 0.7), c = new T.Vector3(); b.castShadow = false; q.o.updateMatrixWorld(true); b.getWorldPosition(c); q.luz = { p: [c.x, c.y - 50, c.z + 10], col: 0xffc080, f: 170000 }; return q;
  }
  // Quinqué, 25 cm de alto: el modelo trae la base y la bombilla; el tubo de cristal está hecho a mano.
  async function quinque() {
    const s = await clon('tarro'); s.traverse((o) => { if (!o.isMesh) return; if (o.material.name === 'Material.002') o.material = std({ color: 0x40200a, emissive: 0xffa94e, emissiveIntensity: 3.2 }); else { o.material = o.material.clone(); o.material.transparent = false; o.material.depthWrite = true; } });
    const v = new T.Mesh(new T.LatheGeometry([[2.7, -0.27], [2.86, 0], [2.86, 7.9], [2.8, 8.2], [2.7, 7.9]].map(([a, b]) => new T.Vector2(a, b)), 64), new T.MeshPhysicalMaterial({ color: 0x120d08, roughness: 0.04, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, envMapIntensity: 0.9 })); v.renderOrder = 3; v.raycast = () => {}; s.add(v);
    const q = apoya(s, 19.36); v.castShadow = v.receiveShadow = false; s.traverse((o) => { if (o.isMesh && o.material.emissiveIntensity > 3) o.castShadow = false; }); q.luz = { p: [0, 165, 50], col: 0xffa24a, f: 110000 }; return q;
  }

  // ---------- Plantas ----------
  const AIRE = { monstera: [0.13, 0.012], ficus: [0.16, 0.012], sansevieria: [0.012, 0.012], poto: [0.15, 0.012] }; // cuánto las mueve la brisa: hoja y planta entera
  const hojas = (s, nombre, f) => s.traverse((o) => { if (o.isMesh && o.material.name === nombre) { o.material = o.material.clone(); Object.assign(o.material, { transparent: false, alphaTest: 0.5, depthWrite: true, side: T.DoubleSide }); if (f) f(o.material); } });
  async function monstera() {
    const G = new T.Group(), [a, b] = await Promise.all([clon('cesto'), clon('monstera')]), k = apoya(a, 1), e = 320 / k.w, p = apoya(b, 116); k.o.scale.setScalar(e); hojas(b, 'green', (m) => { m.color.set(0x86a873); m.roughness = 0.55; }); p.o.position.y = 150; const t = pon(new T.CylinderGeometry(118, 118, 8, 40), std({ color: 0x2a1d14, roughness: 1 }), 0, 188, 0);
    G.add(k.o, p.o, t); return alAire({ o: G, w: 520, h: 150 + p.h, d: 540, tira: () => t.geometry.dispose() }, ...AIRE.monstera);
  }
  async function planta(n, esc, cabe = 1, hoja) { const s = await clon(n); if (hoja) hojas(s, hoja); const q = apoya(s, esc); q.w *= cabe; q.d *= cabe; return alAire(q, ...AIRE[n]); } // cabe: las hojas de fuera pueden pasar por encima de lo de al lado

  const S = 'Como las de IKEA', L = [
    { k: 'globo', t: 'Globo de cristal', s: `${S} · 25 cm, da luz`, haz: async () => globo() },
    { k: 'rosquilla', t: 'Lámpara rosquilla', s: `${S} · 30 cm, en el mueble o en la pared`, va: ['Naranja', 'Blanca'], haz: async (v) => rosquilla(v) },
    { k: 'columna', t: 'Lámpara de papel', s: `${S} · de pie, 116 cm`, suelo: 1, haz: async () => columna() },
    { k: 'brazo', t: 'Lámpara de brazo', s: `${S} · 42 cm, negra y latón`, haz: brazo },
    { k: 'quinque', t: 'Quinqué', s: `${S} · 25 cm, luz cálida`, haz: quinque },
  ], P = [
    { k: 'monstera', t: 'Monstera en su cesto', s: `${S} · va en el suelo, 1 metro`, suelo: 1, haz: monstera },
    { k: 'ficus', t: 'Ficus', s: `${S} · va en el suelo, 85 cm`, suelo: 1, haz: () => planta('ficus', 9.5, 0.9) },
    { k: 'sansevieria', t: 'Lengua de tigre', s: `${S} · 45 cm`, haz: () => planta('sansevieria', 57) },
    { k: 'poto', t: 'Poto', s: `${S} · en maceta con patas de madera, 37 cm`, haz: () => planta('poto', 470, 0.85, 'POTHOS_Mat') },
  ], mini = (d) => ({ ...d, img: new URL(`./arte/mini/${d.k}.webp`, import.meta.url).href, a: 1 });
  // La misma rosquilla, en la pared: se pasa de una a otra con X, como los escudos de la Vitrina.
  const pared = { ...mini(L[1]), k: 'rosquilla-p', pared: 1, va: ['Naranja, en la pared', 'Blanca, en la pared'], haz: async (v) => rosquilla(v, true) };
  return { lamparas: L.map(mini), plantas: P.map(mini), pared };
}
