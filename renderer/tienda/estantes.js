// Las cajas de los estantes. Cada consola son uno o dos dibujos para la gráfica (dos si tiene cajas de dos formas), con una lámina
// donde van todas sus portadas y lomos. De cerca, la caja con su forma de verdad (cajas3d.js); de lejos, una caja sencilla.
// En cada estante hay una tanda del archivo (reparto.js) y se pasa de tanda sin tocar lo demás: siempre hay las mismas cajas a la vista.
import * as T from '../vendor/three/three.module.min.js';
import { tandas, pila } from './reparto.js';
export const LUZ_MAX = 6; // tope de las luces horneadas (van guardadas como raíz cuadrada)
const TILT = 0.14, CARTON = { nes: [[127, 178, 24.5], [150, 104, 22]], snes: [[178, 125, 30], [105, 190, 30]], n64: [[190, 138.5, 34.4], [130, 181, 26.8]], gb: [[125, 125, 22.7]], gba: [[125, 125, 23.1], [132, 84, 21]] }; // la segunda, la japonesa de la otra forma
const RC = window.RelicarioCajas;

// Une piezas en una geometría con «cara»: 0 plástico o cartón, 1 portada, 2 lomo, 3 trasera (de ella solo se ve el canto), 4 solapa.
function une(piezas) {
  const pos = [], nor = [], uv = [], col = [], cara = [], idx = [], v = new T.Vector3(), nm = new T.Matrix3();
  for (const { g, m, de } of piezas) {
    const b = pos.length / 3, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color, k = new Float32Array(P.count); nm.getNormalMatrix(m);
    const ix = g.index ? g.index.array : [...Array(P.count).keys()];
    for (const { start, count, materialIndex } of g.groups.length ? g.groups : [{ start: 0, count: ix.length, materialIndex: 0 }]) for (let i = start; i < Math.min(ix.length, start + count); i++) k[ix[i]] = de(materialIndex);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m); pos.push(v.x / 1000, v.y / 1000, v.z / 1000); v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z);
      uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0); C ? col.push(C.getX(i), C.getY(i), C.getZ(i)) : col.push(1, 1, 1); cara.push(k[i]);
    }
    for (const i of ix) idx.push(b + i);
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setAttribute('cara', new T.Float32BufferAttribute(cara, 1)); g.setIndex(idx); return g;
}
const tinte = (g, c) => { const a = g.attributes.color, k = g.attributes.cara; for (let i = 0; i < a.count; i++) if (k.getX(i) < 0.5) a.setXYZ(i, a.getX(i) * c.r, a.getY(i) * c.g, a.getZ(i) * c.b); return g; };

// La caja cerrada de esa consola, apoyada en y = 0 y centrada. También dice qué trozo de papel ocupa la portada.
const formas = new Map();
function forma(p, ancha, cerca) {
  const k = p + ancha + cerca; if (formas.has(k)) return formas.get(k); let r;
  const im = { width: ancha ? 1100 : 1000, height: 1000 }, tx = [0, 1, 2].map(() => { const t = new T.Texture(); t.image = im; return t; });
  if (RC.has(p)) {
    const m = RC.materiales(T, p, tx), o = RC.cerrada(T, p, m), [W, H, D] = RC.mide(p); o.updateMatrixWorld(true);
    if (cerca) { const l = []; o.traverse((x) => { if (!x.isMesh || x.material === m.cr) return; const c = x.material === m.fr ? 1 : x.material === m.lo ? 2 : x.material === m.ba ? 3 : x.material === m.pl ? 0 : -1; if (c >= 0) l.push({ g: x.geometry, m: x.matrixWorld.clone().premultiply(new T.Matrix4().makeTranslation(0, H / 2, 0)), de: () => c }); }); r = une(l); if (!m.G.vidrio) tinte(r, new T.Color(RC.color(p))); }
    else {
      const e = 0.6, pl = (w, h, x, y, z, ry) => new T.Matrix4().makeRotationY(ry).setPosition(x, y + H / 2, z), F = m.G, col = new T.Color(F.F.color);
      r = tinte(une([{ g: new T.BoxGeometry(W, H, D), m: pl(0, 0, 0, 0, 0, 0), de: () => 0 }, { g: new T.PlaneGeometry(F.pw, F.ph), m: pl(0, 0, F.cx, F.cy, D / 2 + e, 0), de: () => 1 }, { g: new T.PlaneGeometry(D * 0.94, F.ph), m: pl(0, 0, -W / 2 - e, F.cy, 0, -Math.PI / 2), de: () => 2 }]), col);
    }
    r.userData = { papel: [m.G.pw, m.G.ph], mide: [W, H, D] };
  } else {
    const [W, H, D] = CARTON[p][ancha] || CARTON[p][0], land = W > H * 1.1, g = cerca ? RC.carton(T, { W, H, depth: D, land, col: ['#fff', '#fff', '#fff', '#fff'] }, []).geometry : new T.BoxGeometry(W, H, D);
    r = une([{ g, m: new T.Matrix4().makeTranslation(0, H / 2, 0), de: (i) => (i === 4 ? 1 : i === 5 ? 3 : i === (land ? 2 : 1) ? 2 : 0) }]); r.userData = { papel: [W, H], mide: [W, H, D] };
  }
  formas.set(k, r); return r;
}

const comun = { luz: { value: null }, foco: { value: -1 } };
function material(u, soy) {
  const m = new T.MeshStandardMaterial({ roughness: 0.3, vertexColors: true, envMapIntensity: 1 });
  m.defines = { ...m.defines, USE_UV: '' };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tLuz: comun.luz, uFoco: comun.foco, uSoy: { value: soy } }, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float cara; attribute vec4 iF, iS, iL, iN; attribute vec3 iC; uniform float uFoco, uSoy, uSale; varying vec2 vA, vLz; varying float vCara, vSom, vOn; varying vec3 vTin;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vCara = cara; vec4 R = cara > 1.5 ? iS : iF; vA = R.xy + vec2(uv.x, 1. - uv.y) * R.zw; vTin = cara < .5 ? iC : vec3(1.);
      mat3 giro = mat3(instanceMatrix); vec3 wn = normalize(giro * normal); vec3 bn = vec3(iN.x, 0., iN.y); float fr = dot(wn, bn);
      vec3 lp = giro * position; vec3 lado = vec3(bn.z, 0., -bn.x); vLz = iL.xy + vec2(dot(lp, lado) * iL.z, lp.y * iL.w); vSom = mix(.22, 1., clamp(fr, 0., 1.)) + .35 * max(wn.y, 0.); if (fr < -.5) vSom = .1;
      // Al cambiar de tanda las cajas se meten hacia el fondo, unas detrás de otras, y salen las nuevas.
      float ap = clamp(uSale * 1.6 - iN.z * .6, 0., 1.); ap = ap * ap * (3. - 2. * ap); vSom *= mix(.25, 1., ap); if (ap < 1.) transformed += ((bn * (ap - 1.) * iN.w) * giro) / max(vec3(dot(giro[0], giro[0]), dot(giro[1], giro[1]), dot(giro[2], giro[2])), 1e-4); transformed *= step(.004, ap);
      vOn = uSoy == floor(uFoco / 4096.) && float(gl_InstanceID) == mod(uFoco, 4096.) ? 1. : 0.;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D tLuz, tA, tB; uniform float uMez; varying vec2 vA, vLz; varying float vCara, vSom, vOn; varying vec3 vTin;`)
      .replace('#include <map_fragment>', `if (vCara > .5 && vCara < 2.5) { diffuseColor.rgb = mix(texture2D(tA, vA).rgb, texture2D(tB, vA).rgb, uMez); if (vCara < 1.5) diffuseColor.rgb = max(vec3(0.), mix(vec3(dot(diffuseColor.rgb, vec3(.2126, .7152, .0722))), diffuseColor.rgb, 1.22)); }`)
      .replace('#include <color_fragment>', `if (vCara < .5) diffuseColor.rgb *= vColor * vTin; else if (vCara > 2.5) diffuseColor.rgb = vec3(.2);`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      { vec3 z = texture2D(tLuz, vLz).rgb; z = z * z * ${LUZ_MAX.toFixed(1)} + vec3(.13, .1, .075); float lu = dot(z, vec3(.3, .6, .1)); z *= 1. / (1. + lu * .16); irradiance = z * PI * vSom * (1. + vOn * .35) + vOn * .5; iblIrradiance = vec3(0.); radiance *= min(1., lu * .8) * vSom * .7; }`);
  };
  m.customProgramCacheKey = () => 'estante'; return m;
}

const textura = (im, an) => { const t = new T.Texture(im); t.flipY = false; t.colorSpace = T.SRGBColorSpace; t.anisotropy = an; t.needsUpdate = true; t.onUpdate = () => { im.close && im.close(); t.onUpdate = null; }; return t; };
const TOPE = 400; // cajas por dibujo
const az = (i) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5; return x - Math.floor(x); };
const V = new T.Vector3(), S = new T.Vector3(), Q = new T.Quaternion(), EU = new T.Euler(), M = new T.Matrix4(), CO = new T.Color();
const CERO = new T.Matrix4().makeScale(0, 0, 0), celda = ([x, y, w, h], [AW, AH], pr) => { if (pr) { const k = w / h / pr; if (k > 1.06) { x += (w * (1 - 1 / k)) / 2; w /= k; } else if (k < 0.94) { y += (h * (1 - k)) / 2; h *= k; } } return [x / AW, y / AH, w / AW, h / AH]; };

// juegos: consola → [{ g, n, W, H, D, land, tiene, fama }]. datos(p, q): lo que hace falta para dibujar ese juego. L: laminas.js.
export async function estantes(sc, plano, { juegos, datos, color, medidas, L, quieto, donde }) {
  const arte = (n) => new URL('./arte/' + n, import.meta.url).href, fr = await new T.TextureLoader().loadAsync(arte('frentes.png')); fr.flipY = false; fr.generateMipmaps = false; fr.minFilter = T.LinearFilter; comun.luz.value = fr;
  const gris = new T.DataTexture(new Uint8Array([24, 24, 26, 255]), 1, 1); gris.colorSpace = T.SRGBColorSpace; gris.needsUpdate = true;
  const E = plano.bays.map((b, bi) => {
    const rot = (b.rot * Math.PI) / 180, base = new T.Matrix4().makeRotationY(rot).setPosition(b.x, 0, b.z), u = { tA: { value: gris }, tB: { value: gris }, uMez: { value: 1 }, uSale: { value: 0 } };
    const X = { b, bi, p: b.p, base, inv: base.clone().invert(), n: [Math.sin(rot), Math.cos(rot)], u, cajas: [], grupos: [], T: tandas(b, juegos.get(b.p) || []), k: 0, sale: 0, meta: 0, version: 0 };
    X.k = Math.min(X.T.length - 1, (donde && donde[b.p]) || 0); X.quiere = X.k;
    const dos = RC.has(b.p) ? b.p === 'ps1' || b.p === 'dc' : CARTON[b.p].length > 1;
    for (const a of dos ? [0, 1] : [0]) {
      const at = { iF: [4], iS: [4], iL: [4], iC: [3], iN: [4] }, gs = [0, 1].map((c) => { const f = forma(b.p, a, c), g = new T.BufferGeometry(); for (const n in f.attributes) g.setAttribute(n, f.attributes[n].clone()); g.setIndex(f.index.clone()); g.userData = f.userData; return g; });
      for (const n in at) { const q = new T.InstancedBufferAttribute(new Float32Array(TOPE * at[n][0]), at[n][0]); q.setUsage(T.DynamicDrawUsage); at[n] = q; for (const g of gs) g.setAttribute(n, q); }
      const me = new T.InstancedMesh(gs[0], material(u, bi * 2 + a), TOPE); me.instanceMatrix.setUsage(T.DynamicDrawUsage); me.count = 0; me.matrixAutoUpdate = false; me.boundingSphere = new T.Sphere(new T.Vector3(0, 1.1, 0.15).applyMatrix4(base), 1.6); sc.add(me); X.grupos.push({ me, at, lej: gs[0], cer: gs[1] });
    }
    X.centro = new T.Vector3(0, 1, 0.3).applyMatrix4(base); return X;
  });
  // Etiquetas de precio, todas juntas: cada estante tiene su trozo.
  const PE = 90, pr = await new T.TextureLoader().loadAsync(arte('precios.png')); pr.flipY = false; pr.colorSpace = T.SRGBColorSpace; pr.anisotropy = 8; const pg = new T.PlaneGeometry(0.044, 0.022), iE = new T.InstancedBufferAttribute(new Float32Array(PE * E.length * 3), 3), iZ = new T.InstancedBufferAttribute(new Float32Array(PE * E.length * 2), 2);
  pg.setAttribute('iE', iE); pg.setAttribute('iZ', iZ); const uP = { value: E.map(() => 0) };
  const precios = new T.InstancedMesh(pg, new T.ShaderMaterial({ uniforms: { map: { value: pr }, tLuz: comun.luz, uP }, vertexShader: `attribute vec3 iE; attribute vec2 iZ; uniform float uP[${E.length}]; varying vec2 a, z; void main(){ a = iE.xy + vec2(uv.x, 1. - uv.y) * .25; z = iZ; float v = smoothstep(.25, .8, uP[int(iE.z)]); gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position * vec3(1., v, 1.), 1.); }`,
    fragmentShader: `uniform sampler2D map, tLuz; varying vec2 a, z; void main(){ vec3 l = texture2D(tLuz, z).rgb; l = l * l * 6.; l /= 1. + dot(l, vec3(.33)) * .16; gl_FragColor = vec4(texture2D(map, a).rgb * l * .8, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }` }), PE * E.length); precios.frustumCulled = false; for (let i = 0; i < PE * E.length; i++) precios.setMatrixAt(i, CERO); sc.add(precios);
  function etiquetas(X) {
    let n = 0; const iw = X.b.w - 0.045; for (const c of X.cajas) { if (c.sp || n >= PE) continue; const t = X.b.t[c.t], r = az(c.k * 3 + X.bi * 77 + X.k * 13), k = X.bi * 8 + c.t, e = r > 0.965 ? 12 : r > 0.93 ? 13 : r > 0.9 ? 14 : Math.floor(r * 1000) % 12, i = X.bi * PE + n++; M.makeTranslation(c.xm, t.y - 0.011, t.z + 0.0185).premultiply(X.base); precios.setMatrixAt(i, M); iE.setXYZ(i, (e % 4) / 4, Math.floor(e / 4) / 4, X.bi); iZ.setXY(i, (k % 2) * 0.5 + 0.004 + ((c.xm + iw / 2) / iw) * 0.492, 1 - Math.floor(k / 2) / 64 - 0.004); }
    for (; n < PE; n++) precios.setMatrixAt(X.bi * PE + n, CERO); precios.instanceMatrix.needsUpdate = iE.needsUpdate = iZ.needsUpdate = true;
  }

  // ---------- Poner una caja en su sitio, con la medida que tenga de verdad ----------
  function pose(X, c) {
    const { b } = X, B = b.t[c.t], q = c.q, sp = c.sp, cart = !RC.has(b.p), a = X.grupos.length > 1 && (cart ? !!q.land !== CARTON[b.p][0][0] > CARTON[b.p][0][1] * 1.1 : q.an) ? 1 : 0, G = X.grupos[a], [mW, mH, mD] = G.cer.userData.mide, [pw, ph] = G.cer.userData.papel, r = az(c.k * 3 + X.bi * 77), r2 = az(c.k * 7 + 3 + X.bi);
    let { W, H, D } = q; if (!sp) { const k = Math.min(1, c.hueco[0] / W, c.hueco[1] / H); W *= k; H *= k; D *= k; } W /= 1000; H /= 1000; D /= 1000;
    const xm = c.xm, y = c.ym; let w = W, h = H, x0 = xm, y0 = B.y; if (cart) S.set((W * 1000) / mW, (H * 1000) / mH, (D * 1000) / mD); else S.set(1, 1, 1);
    if (sp && pila(b.p)) { // en pila, tumbada, con el lomo hacia fuera
      if (q.land) { Q.setFromEuler(EU.set(Math.PI / 2, 0, (r - 0.5) * 0.06, 'XYZ')); V.set(xm, B.y + y + D / 2, B.z - H - r2 * 0.012); } else { Q.setFromEuler(EU.set(Math.PI / 2, 0, -Math.PI / 2, 'XYZ')); V.set(xm - H / 2, B.y + y + D / 2, B.z - W / 2); w = H; } h = D; y0 = V.y - D / 2;
    } else if (sp && q.land) { MB.makeBasis(V.set(0, -1, 0), S2.set(0, 0, 1), S3.set(-1, 0, 0)); Q.setFromRotationMatrix(MB); V.set(xm, B.y + W / 2, B.z - H); w = D; h = W; }
    else if (sp) { Q.setFromEuler(EU.set(0, Math.PI / 2, 0, 'XYZ')); V.set(xm, B.y, B.z - W / 2 - r2 * 0.005 - (r > 0.93 ? 0.012 : 0)); w = D; }
    else { const z = c.copia ? D + 0.003 : 0; Q.setFromEuler(EU.set(-TILT, (r - 0.5) * 0.05, 0, 'YXZ')); V.set(xm + (r2 - 0.5) * 0.004 + (c.copia ? (r - 0.5) * 0.008 : 0), B.y + 0.002 + z * Math.sin(TILT) * 0.2, B.z - D / 2 - z * Math.cos(TILT)); x0 = V.x; }
    M.compose(V, Q, S); c.local.copy(M); M.premultiply(X.base);
    for (let i = 0; i < X.grupos.length; i++) X.grupos[i].me.setMatrixAt(c.i, i === a ? M : CERO);
    const { iF, iS, iL, iC, iN } = G.at, ce = c.cel, tam = X.tanda.lamina().tam, iw = b.w - 0.045; if (ce.f) iF.setXYZW(c.i, ...celda(ce.f, tam, cart ? 0 : pw / ph)); iS.setXYZW(c.i, ...celda(ce.s, tam)); if (cart) { CO.set(q.col || color(b.p)); if (!q.col) CO.multiplyScalar(0.55); iC.setXYZ(c.i, CO.r, CO.g, CO.b); } else iC.setXYZ(c.i, 1, 1, 1);
    // Luz: la casilla de su balda en la lámina de frentes horneados.
    const k = X.bi * 8 + c.t, bh = pila(b.p) && sp ? 0.24 : b.short ? 0.125 : 0.18, cx = (k % 2) * 0.5, cy = Math.floor(k / 2) / 64, ah = 1 / 64 - 0.004; iL.setXYZW(c.i, cx + 0.004 + ((V.x + iw / 2) / iw) * 0.492, 1 - (cy + 0.002) - ((V.y - B.y) / bh) * ah * 0.9, 0.492 / iw, (-ah / bh) * 0.9);
    iN.setXYZW(c.i, X.n[0], X.n[1], Math.min(1, Math.max(0, (xm / iw + 0.5) * 0.82 + r2 * 0.18)), sp ? 0.31 : 0.17);
    Object.assign(c, { me: G.me, gi: a, x: x0, y: y0, w, h, z: B.z, xc: x0, yc: y0 + h / 2, H });
  }
  const MB = new T.Matrix4(), S2 = new T.Vector3(), S3 = new T.Vector3();
  const sube = (X) => { for (const G of X.grupos) { G.me.instanceMatrix.needsUpdate = true; for (const n in G.at) G.at[n].needsUpdate = true; } };
  function pon(X) { // la tanda X.k en su estante
    const t = (X.tanda = X.T[X.k]), { cel } = t.lamina(), sp = X.b.t.findIndex((q) => q.sp), hu = (X.b.t[2].y - X.b.t[1].y) * 1000 - 20; X.cajas = []; X.todas = []; X.version++; let i = 0;
    t.pos.forEach(([n, ti, x, y], k) => { const q = t.L[n], es = ti === sp; for (const copia of es ? [0] : [0, 1]) { if (i >= TOPE) return; const c = { X, g: q.g, q, n, t: ti, sp: es, k, copia, i: i++, xm: x / 1000, ym: y / 1000, cel: cel[n], hueco: [q.W + 12, hu], local: new T.Matrix4() }; pose(X, c); X.todas.push(c); if (!copia) X.cajas.push(c); } });
    for (const G of X.grupos) G.me.count = i; sube(X); etiquetas(X);
  }

  // ---------- Láminas ----------
  const imagen = (X, tx, funde) => { const { tA, tB, uMez } = X.u, v = tA.value; if (tB.value !== v && v !== gris) v.dispose(); if (!funde || quieto()) { if (tB.value !== gris) tB.value.dispose(); tA.value = tB.value = tx; uMez.value = 1; } else { tA.value = tB.value; tB.value = tx; uMez.value = 0; } api.sube(tx); };
  const pideAlta = async (X) => { const k = X.version, r = X.blobs; if (!r || X.alta || X.pidiendo) return; X.pidiendo = true; try { const im = await createImageBitmap(r.alta); if (X.version !== k || !api.vivo) return im.close(); X.alta = true; imagen(X, textura(im, 12), true); } catch (e) { /* se queda la pequeña */ } finally { X.pidiendo = false; } };
  const claveDe = (X, t) => { t.d = t.d || new Map(t.L.map((q) => [q, datos(X.p, q)])); const l = t.lamina(); return { d: t.d, l, clave: L.clave(X.p, t.L.map((q, i) => { const u = t.d.get(q).u; return [q.g.id, u.cover, u.spine, u.full, l.cel[i] && l.cel[i].f ? 1 : 0].join('|'); }).join('\n')) }; };
  function encarga(X, k, solo) {
    const t = X.T[k]; if (!t.L.length) { if (!solo) { X.lista = true; } return null; } const { d, l, clave } = claveDe(X, t), v = X.version; let visto = false;
    const j = { clave, prio: () => (solo ? 60 : X.cerca <= 1 ? 0 : 1 + (X.cerca || 0)), datos: () => ({ M: medidas(X.p), col: color(X.p), tam: l.tam, L: t.L.map((q, i) => ({ i, g: d.get(q).g, u: d.get(q).u, ...(l.cel[i] || {}) })).filter((q) => q.s || q.f) }),
      hecha: (b) => { if (!solo && X.version === v) X.blobs = b; },
      parte(r) {
        if (solo || X.version !== v || !api.vivo) { r.baja && r.baja.close(); r.alta && r.alta.close(); return; }
        if (visto && !r.fin) { r.baja.close(); return; } if (r.guardada) visto = true; // ya se ve entera: lo que se reintenta sale solo al acabar
        if (r.info && r.info.length !== X.sabidas) { X.sabidas = r.info.length; for (const f of r.info) { const q = t.L[f.i]; Object.assign(q, { W: f.W, H: f.H, D: f.D, land: f.land, an: f.an, col: f.col }); } for (const c of X.todas) pose(X, c); sube(X); etiquetas(X); api.recoloca(X); }
        const alta = r.alta && X.cer !== false && (X.cerca || 9) < 5.5; if (alta) { r.baja.close(); X.alta = true; imagen(X, textura(r.alta, 12), X.lista); } else { r.alta && r.alta.close(); X.alta = false; imagen(X, textura(r.baja, 8), X.lista); }
        X.lista = true; if (r.fin) { X.entera = true; if (!X.falla) vecinas(X); }
      },
      fin(e) { X.lista = X.entera = true; if (e && e.error) console.warn('La tienda:', X.p, e.error); } };
    L.pide(j); return j;
  }
  function vecinas(X) { for (const j of X.van || []) L.deja(j); X.van = []; if (X.delante && X.T.length > 1) for (const d of [1, -1]) { const k = (X.k + d + X.T.length) % X.T.length; if (k !== X.k) { const j = encarga(X, k, true); if (j) X.van.push(j); } } }
  function cambia(X, k) { L.deja(X.job); for (const j of X.van || []) L.deja(j); X.van = []; X.k = X.quiere = k; X.alta = X.lista = X.entera = false; X.blobs = null; X.sabidas = -1; pon(X); X.job = encarga(X, k); }

  // Cerca o lejos: forma de verdad y lámina grande solo en los estantes de al lado.
  let ult = 0; function cerca(pos, dir, t) {
    if (t - ult < 0.12) return; ult = t; const d = E.map((X) => { V.copy(X.centro).sub(pos); const k = V.length(), fr2 = V.x * X.n[0] + V.z * X.n[1]; return [k + (fr2 > 0 ? 6 : 0) - Math.max(0, V.dot(dir)) * 0.15, X]; }).sort((a, b) => a[0] - b[0]);
    let una = false; d.forEach(([k, X], i) => { X.cerca = i ? Math.max(1.01, k) : 0; const c = k < (X.cer ? 3.1 : 2.8); if (c !== X.cer) { X.cer = c; for (const G of X.grupos) G.me.geometry = c ? G.cer : G.lej; } if (i > 5 && X.alta && X.blobs && !X.pidiendo) { X.alta = false; X.pidiendo = true; const v = X.version; createImageBitmap(X.blobs.baja).then((im) => { if (X.version !== v || !api.vivo) im.close(); else imagen(X, textura(im, 8), true); }).catch(() => 0).finally(() => { X.pidiendo = false; }); } });
    for (const [k, X] of d.slice(0, 4)) if (!una && k < 5.5 && !X.alta && X.blobs && X.u.uMez.value >= 1) { una = true; pideAlta(X); }
  }
  // La animación de cambiar de tanda y el fundido entre láminas.
  function paso(dt) {
    E.forEach((X) => {
      const { u } = X; if (u.uMez.value < 1 && (u.uMez.value = Math.min(1, u.uMez.value + dt / 0.35)) >= 1 && u.tA.value !== u.tB.value) { if (u.tA.value !== gris) u.tA.value.dispose(); u.tA.value = u.tB.value; }
      if (X.quiere !== X.k) { X.espera -= dt; u.uSale.value = quieto() ? 0 : Math.max(0, u.uSale.value - dt / 0.3); if (u.uSale.value <= 0 && X.espera <= 0) cambia(X, X.quiere); } else if (X.lista && u.uSale.value < 1) u.uSale.value = quieto() ? 1 : Math.min(1, u.uSale.value + dt / 0.55);
      uP.value[X.bi] = u.uSale.value;
    });
  }
  const api = { E, cerca, paso, vivo: true, sube() {}, recoloca() {}, foco(c) { comun.foco.value = c ? (c.X.bi * 2 + c.gi) * 4096 + c.i : -1; },
    pasa(X, d) { const n = X.T.length; if (n < 2) return false; X.quiere = (X.quiere + d + n) % n; X.espera = 0.2; if (X.quiere === X.k) X.espera = 0; return true; },
    delante(X) { for (const Y of E) if (Y.delante !== (Y === X)) { Y.delante = Y === X; if (Y.delante && Y.entera) vecinas(Y); else if (!Y.delante) { for (const j of Y.van || []) L.deja(j); Y.van = []; } } },
    // Al volver de la ficha: si a un juego le ha cambiado la portada, su estante se rehace.
    repasa(ids) { for (const X of E) for (const t of X.T) if (t.d && t.L.some((q) => ids.has(q.g.id))) { t.d = null; if (t === X.tanda) { const { clave } = claveDe(X, t); if (!X.job || clave !== X.job.clave) { L.deja(X.job); X.sabidas = -1; X.job = encarga(X, X.k); } } } },
    empieza() { E.forEach((X) => cambia(X, X.k)); }, get listas() { return E.filter((X) => X.lista).length; }, get enteras() { return E.filter((X) => X.entera || !X.tanda.L.length).length; },
    tira() { api.vivo = false; for (const X of E) { for (const v of new Set([X.u.tA.value, X.u.tB.value])) v.dispose(); for (const G of X.grupos) { G.lej.dispose(); G.cer.dispose(); G.me.material.dispose(); G.me.dispose(); } } } };
  return api;
}

// Mueve una caja: sacada d metros del estante, o escondida porque la tienes en la mano.
const MT = new T.Matrix4();
export function mueve(c, d, fuera = false) { MT.copy(c.local); MT.premultiply(M.makeTranslation(0, d * 0.12, d)); if (fuera) MT.scale(S.set(0, 0, 0)); MT.premultiply(c.X.base); c.me.setMatrixAt(c.i, MT); c.me.instanceMatrix.needsUpdate = true; }
