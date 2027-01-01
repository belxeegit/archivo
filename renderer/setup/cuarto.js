// relicario 3.8.0 — El cuarto del setup: mueble con huecos, pared, suelo y la luz (día, tarde, noche o la hora que sea). Medidas en mm.
import * as T from '../vendor/three/three.module.min.js';
import { techo } from './techo.js';
export const CX = 90, MX = [-960, 1140], ZF = 268, ZT = -590, HU = [-34, -312]; // mueble de lado a lado, canto de delante, pared, techo y suelo de los huecos
export const LADO = 2180, CERCA = LADO; // del centro a las paredes de los lados (5.11.0: las dos igual, que ahora también se decoran)
export const ladoX = (s) => CX + s * CERCA;
export const SUELO = -440; const lerp = (a, b, k) => a + (b - a) * k;

const carga = new T.TextureLoader(), esperas = [], url = (n) => new URL(n.startsWith('mesa-') ? `../consolas3d/${n}.webp` : `./arte/${n}.webp`, import.meta.url).href;
export const listas = () => Promise.all(esperas); // todas las texturas del cuarto, ya leídas
const tex = (n, col, rep) => { let ok; esperas.push(new Promise((f) => { ok = f; })); const t = carga.load(url(n), ok, undefined, ok); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(1 / rep, 1 / rep); t.anisotropy = 8; if (col) t.colorSpace = T.SRGBColorSpace; return t; };
const nogal = [tex('mesa-d', 1, 900), tex('mesa-r', 0, 900), tex('mesa-n', 0, 900)], roble = [tex('roble-d', 1, 1100), tex('roble-r', 0, 1100)];
export const MADERAS = {
  nogal: { t: 'Nogal', c: '#6b4030', m: nogal, col: 0x6e5444, rug: 0.9, nor: 0.5 },
  roble: { t: 'Roble', c: '#c49a6c', m: roble, col: 0xd9c3a4, rug: 0.95, nor: 0 },
  negro: { t: 'Negro', c: '#1c1c1f', m: nogal, col: 0x17120f, rug: 0.75, nor: 0.8 },
  blanco: { t: 'Blanco', c: '#e4e1da', m: [null, null], col: 0xd6d2c9, rug: 0.5, nor: 0 },
  salvia: { t: 'Lacado salvia', c: '#8fa083', m: [null, null], col: 0x7d9172, rug: 0.45, nor: 0 }, // 4.1.0
  petroleo: { t: 'Lacado petróleo', c: '#1f4a55', m: [null, null], col: 0x173f4a, rug: 0.42, nor: 0 },
  rojo: { t: 'Lacado rojo', c: '#a32a24', m: [null, null], col: 0x941f1a, rug: 0.4, nor: 0 },
};
export const PAREDES = [['gris', 'Gris azulado', '#59656f'], ['crema', 'Crema', '#cbbca0'], ['verde', 'Verde botella', '#2c4a3f'], ['azul', 'Azul noche', '#223a5e'], ['burdeos', 'Burdeos', '#5c2630'], ['mostaza', 'Mostaza', '#b98630'], ['terracota', 'Terracota', '#a4553c'], ['lila', 'Lila', '#776a94'], ['blanca', 'Blanca', '#d9d7d2'], ['negra', 'Negra', '#202226'], ['salvia', 'Salvia', '#8a9a7b'], ['rosa', 'Rosa viejo', '#c08d84'], ['cielo', 'Azul cielo', '#86a9c0'], ['berenjena', 'Berenjena', '#40273f'], ['chocolate', 'Chocolate', '#4b352b']];
export const TIRAS = [['no', 'Sin tira', null], ['calida', 'Cálida', '#ff9a45'], ['roja', 'Roja', '#ff2a30'], ['rosa', 'Rosa', '#ff3fa4'], ['morada', 'Morada', '#7a3cff'], ['azul', 'Azul', '#2468ff'], ['verde', 'Verde', '#25e06a'], ['turquesa', 'Turquesa', '#1fd8d0'], ['blanca', 'Blanca', '#fff1dc']];
// 4.1.0: de qué es la pared, el suelo y la alfombra. mm: lo que mide el dibujo antes de repetirse; tinta: lleva encima el color de la pared.
const mues = (i) => `url(${new URL('./arte/muestras.webp', import.meta.url).href}) ${(i / 7) * 100}% 0 / 800% 100%`;
export const ACABADOS = [['lisa', 'Lisa', '#8d949a'], ['pintado', 'Ladrillo pintado', mues(7), { n: 'pintado-n', mm: 1500, fn: 1, tinta: 1, rug: 0.8 }], ['ladrillo', 'Ladrillo visto', mues(0), { d: 'ladrillo-d', n: 'ladrillo-n', mm: 1400, fn: 1, rug: 0.95 }], ['lamas', 'Listones de madera', mues(1), { d: 'lamas-d', n: 'lamas-n', mm: [800, 2200], fn: 1, rug: 0.6 }], ['rayas', 'Papel de rayas', 'repeating-linear-gradient(90deg,#8d949a 0 7px,#a9b0b5 7px 14px)', { dib: 'rayas', mm: 260, tinta: 1, rug: 0.85 }], ['retro', 'Papel años 70', 'radial-gradient(circle,#b9bfc4 22%,#8d949a 23% 44%,#a3aab0 45% 66%,#7d848a 67%)', { dib: 'retro', mm: 340, tinta: 1, rug: 0.85 }]];
export const SUELOS = [['tarima', 'Tarima oscura', '#6d5644'], ['espiga', 'Espiga', mues(2), { d: 'espiga-d', r: 'espiga-r', mm: 3400, rug: 0.8 }], ['claro', 'Roble claro', mues(3), { d: 'claro-d', mm: 1700, rug: 0.5 }], ['damero', 'Damero', 'conic-gradient(#e4dfd4 25%,#1c1c1f 0 50%,#e4dfd4 0 75%,#1c1c1f 0) 0 0 / 60% 60%', { dib: 'damero', mm: 800, rug: 0.28 }]];
export const ALFOMBRAS = [['no', 'Sin alfombra', null], ['cuadros', 'Cuadros', mues(4), { d: 'cuadros-d', n: 'cuadros-n', mm: [1100, 930], borde: 0x4d4549 }], ['borrego', 'Borrego', mues(5), { d: 'borrego-d', n: 'borrego-n', mm: 640, borde: 0xd9c7ae }], ['gallo', 'Pata de gallo', mues(6), { d: 'gallo-d', n: 'gallo-n', mm: [620, 770], borde: 0x1d1c1c }]];
// Los dibujos que no son foto. Los del papel van en gris claro: el color lo pone la pared.
const DIBUJO = {
  rayas(x, N) { x.fillStyle = '#fff'; x.fillRect(0, 0, N, N); x.fillStyle = '#cfcfcf'; x.fillRect(0, 0, N / 2, N); x.fillStyle = '#e6e6e6'; for (const p of [0.47, 0.97]) x.fillRect(N * p, 0, N * 0.012, N); },
  retro(x, N) { x.fillStyle = '#b4b4b4'; x.fillRect(0, 0, N, N); const f = (cx, cy) => [[0.35, '#fff'], [0.285, '#8f8f8f'], [0.205, '#dcdcdc'], [0.115, '#a2a2a2']].forEach(([r, c]) => { x.fillStyle = c; x.beginPath(); x.arc(cx * N, cy * N, r * N, 0, 6.2832); x.fill(); }); for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]]) f(a, b); },
  damero(x, N) { for (let i = 0; i < 4; i++) { const a = i % 2, b = i >> 1, c = (a + b) % 2; x.fillStyle = c ? '#1a1a1c' : '#d9d4c8'; x.fillRect(a * N / 2, b * N / 2, N / 2, N / 2); for (let k = 0; k < 900; k++) { x.fillStyle = c ? 'rgba(255,255,255,.025)' : 'rgba(90,70,40,.035)'; x.fillRect(a * N / 2 + Math.random() * N / 2, b * N / 2 + Math.random() * N / 2, 3 + Math.random() * 26, 1.5); } } x.fillStyle = '#6b675f'; for (const p of [0, 0.5, 1]) { x.fillRect(p * N - 1.5, 0, 3, N); x.fillRect(0, p * N - 1.5, N, 3); } },
};
const hechas = {}; // cada textura se lee una vez, al elegirla
export function textura(n, col, dib) { return hechas[n] || (hechas[n] = dib ? (() => { const c = document.createElement('canvas'); c.width = c.height = 1024; DIBUJO[n](c.getContext('2d'), 1024); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; t.colorSpace = T.SRGBColorSpace; return t; })() : tex(n, col, 1)); }
export const TIEMPOS = [['claro', 'Despejado', '#9cc4ea'], ['lluvia', 'Lluvia', '#6d7a86']]; // lo que se ve por la ventana
export const LUCES = [['hora', 'La de ahora', '#fff'], ['dia', 'Día', '#dfeaff'], ['tarde', 'Tarde', '#ffa35c'], ['noche', 'Noche', '#23315c']];

// Tabla con los cantos matados y la veta en milímetros.
export function tabla(w, h, d, m, b = 2.2, veta = 0) {
  const s = new T.Shape(), x = w / 2 - b, y = h / 2 - b; s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.closePath();
  const g = new T.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 1 }); g.translate(0, 0, -d / 2 + b); vetas(g, veta || (h > w && h > d ? 1 : 0));
  const o = new T.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o;
}
const azar = () => Math.random() * 900;
function vetas(g, vert) {
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, a = azar(), b = azar();
  for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i)); const [u, v] = nx > ny && nx > nz ? [Z, Y] : ny > nz ? [X, Z] : [X, Y]; if (vert) uv.setXY(i, v + a, u + b); else uv.setXY(i, u + a, v + b); }
}
// Sombra suave de contacto, para que nada parezca flotar.
const cvb = document.createElement('canvas'); cvb.width = cvb.height = 128; { const x = cvb.getContext('2d'); x.filter = 'blur(13px)'; x.fillRect(30, 30, 68, 68); }
const tb = new T.CanvasTexture(cvb);
// Un material que no pasa por el tono de la pantalla y que aun así sale bien en RelicarioNitidez.crudo().
export const crudo = (q) => Object.assign(new T.MeshBasicMaterial(q), { defines: { CRUDO: '' } });
export const matSombra = crudo({ map: tb, transparent: true, depthWrite: false, opacity: 0.62, color: 0, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
export function sombra(w, d, k = 1) { const m = new T.Mesh(new T.PlaneGeometry(1, 1), matSombra); m.rotation.x = -Math.PI / 2; m.scale.set((w + 34 * k) * 1.55, (d + 34 * k) * 1.55, 1); m.renderOrder = 1; return m; }

// Lo que deja pasar la ventana: hojas y persiana, un poco desenfocado.
function ventana(tipo) {
  const N = 1024, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, N, N); x.filter = `blur(${tipo === 'dia' ? 13 : 5}px)`; x.fillStyle = '#fff';
  const X = 110, Y = 190, W = 800, H = 610;
  if (tipo === 'tarde') for (let i = 0; i < 17; i++) { x.fillRect(X, Y + i * 36, W / 2 - 16, 21); x.fillRect(X + W / 2 + 16, Y + i * 36, W / 2 - 16, 21); }
  else for (const a of [0, 1]) for (const b of [0, 1]) x.fillRect(X + a * (W / 2 + 12), Y + b * (H / 2 + 12), W / 2 - 12, H / 2 - 12);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}

// sc: la escena (las luces); mundo: el grupo donde va lo demás.
export function cuarto(sc, mundo) {
  const R = new T.Group(), MU = new T.Group(); mundo.add(R); R.add(MU); // MU: el mueble
  // Mueble
  const mm = new T.MeshStandardMaterial(), ms = new T.MeshStandardMaterial(), P = (w, h, d, x, y, z, m = mm, v) => { const o = tabla(w, h, d, m, 2.2, v); o.position.set(x, y, z); MU.add(o); return o; };
  const an = MX[1] - MX[0], G = 24;
  { // tablero de canto redondeado
    const s = new T.Shape(); s.moveTo(-560, -34); s.lineTo(260, -34); s.absarc(262, -26, 8, -Math.PI / 2, 0); s.lineTo(270, -8); s.absarc(262, -8, 8, 0, Math.PI / 2); s.lineTo(-560, 0); s.closePath();
    const g = new T.ExtrudeGeometry(s, { depth: an + 24, bevelEnabled: true, bevelSize: 2, bevelThickness: 2, bevelSegments: 2, curveSegments: 8 }); g.rotateY(-Math.PI / 2); g.translate(MX[1] + 12, 0, 0); vetas(g, 0); const o = new T.Mesh(g, mm); o.castShadow = o.receiveShadow = true; MU.add(o);
  }
  const alto = HU[0] - HU[1], fondo = 760, zc = ZF - 10 - fondo / 2, paso = (an - G) / 3;
  P(an, G, fondo, (MX[0] + MX[1]) / 2, HU[1] - G / 2, zc); for (let i = 0; i < 4; i++) P(G, alto, fondo, MX[0] + G / 2 + i * paso, HU[1] + alto / 2, zc, mm, 1);
  P(an - 10, alto, 12, (MX[0] + MX[1]) / 2, HU[1] + alto / 2, -190, ms); // trasera de los huecos
  for (const x of [MX[0] + 120, MX[1] - 120]) for (const z of [200, -440]) { const g = new T.CylinderGeometry(20, 13, SUELO * -1 + HU[1] - G, 32), o = new T.Mesh(g, mm); vetas(g, 1); o.position.set(x, (SUELO + HU[1] - G) / 2, z); o.castShadow = true; MU.add(o); }
  // Pared, rodapié y suelo
  const AN = 21000; /* 4.1.0: tres veces más ancha, porque ahora se puede mirar de lado */
  // Suelo y paredes llegan más allá de donde alcanza la cámara, para que no se vea dónde acaban. El dibujo se queda a su escala: cuenta con un paño de AN × 4200.
  const FONDO = 13000, ALTO = 9000, pano = (an, al) => { const g = new T.PlaneGeometry(an, al), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * an / AN, uv.getY(i) * al / 4200); return g; };
  const pn = tex('pared-n', 0, 1); pn.repeat.set(12, 2.4); const pared = new T.Mesh(pano(AN, ALTO), new T.MeshStandardMaterial({ roughness: 0.93, normalMap: pn, normalScale: new T.Vector2(0.45, 0.45) })); pared.position.set(CX, SUELO + ALTO / 2, ZT);
  // El hueco de la ventana: ahí la pared del lado no se dibuja. hueco: de z a z y de y a y; muro: la x de esa pared.
  const hueco = { value: new T.Vector4(0, 0, 0, 0) }, muro = { value: 0 }; pared.material.onBeforeCompile = (q) => { q.uniforms.hueco = hueco; q.uniforms.muro = muro; q.vertexShader = q.vertexShader.replace('void main() {', 'varying vec3 enMundo;\nvoid main() {\n  enMundo = (modelMatrix * vec4(position, 1.0)).xyz;'); q.fragmentShader = q.fragmentShader.replace('void main() {', `varying vec3 enMundo; uniform vec4 hueco; uniform float muro;\nvoid main() {\n  if (abs(enMundo.x - muro) < 1.0 && enMundo.z > hueco.x && enMundo.z < hueco.y && enMundo.y > hueco.z && enMundo.y < hueco.w) discard;`); };
  pared.receiveShadow = true; pared.renderOrder = 5; R.add(pared); // 5.7.0: lo de detrás de todo se dibuja lo último
  // 4.1.0: las paredes de los lados, que solo se ven al moverse. Llevan lo mismo que la del fondo, a la misma escala.
  const rl = []; for (const s of [-1, 1]) { const F = FONDO, l = new T.Mesh(pano(F, ALTO), pared.material); l.rotation.y = -s * Math.PI / 2; l.position.set(CX + s * LADO, SUELO + ALTO / 2, ZT + F / 2); l.receiveShadow = true; l.renderOrder = 5; R.add(l); rl.push([s, F, l]); }
  const rod = tabla(AN, 110, 16, new T.MeshStandardMaterial({ color: 0xcfcac0, roughness: 0.55 })); rod.position.set(CX, SUELO + 55, ZT + 8); R.add(rod); for (const q of rl) { const [s, F] = q, o = tabla(16, 110, F, rod.material); o.position.set(CX + s * (LADO - 8), SUELO + 55, ZT + F / 2); R.add(o); q.push(o); }
  const su = new T.MeshStandardMaterial({ map: tex('suelo-d', 1, 1), roughnessMap: tex('suelo-r', 0, 1), color: 0x9b8674, roughness: 0.85 }); su.map.repeat.set(15, 3); su.roughnessMap.repeat.set(15, 3); const sd = su.map, sr = su.roughnessMap;
  const gs = pano(AN, FONDO); { const uv = gs.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) + 1 - FONDO / 4200); } const suelo = new T.Mesh(gs, su); suelo.rotation.x = -Math.PI / 2; suelo.position.set(CX, SUELO, ZT + FONDO / 2); suelo.receiveShadow = true; suelo.renderOrder = 4; R.add(suelo);
  const s1 = sombra(an, 760, 6); s1.position.set(CX, SUELO + 1, -110); R.add(s1); for (let i = 0; i < 2; i++) { const s = s1.clone(); R.add(s); }
  const s2 = new T.Mesh(new T.PlaneGeometry(1, 1), matSombra); s2.scale.set(an * 1.45, 560, 1); s2.position.set(CX, -190, ZT + 1.5); R.add(s2); // el mueble contra la pared

  const te = techo(R, pn); // 5.18.0

  // Alfombra, delante del mueble
  const ma = new T.MeshStandardMaterial({ roughness: 1, normalScale: new T.Vector2(0.9, 0.9) }), mb = new T.MeshStandardMaterial({ roughness: 1 }), alf = new T.Group(); alf.visible = false; R.add(alf);
  { const w = 2300, d = 1500, r = 30, s = new T.Shape(), a = w / 2, b = d / 2; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.absarc(a - r, -b + r, r, -Math.PI / 2, 0); s.lineTo(a, b - r); s.absarc(a - r, b - r, r, 0, Math.PI / 2); s.lineTo(-a + r, b); s.absarc(-a + r, b - r, r, Math.PI / 2, Math.PI); s.lineTo(-a, -b + r); s.absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5);
    const g = new T.ExtrudeGeometry(s, { depth: 10, bevelEnabled: true, bevelSize: 4, bevelThickness: 4, bevelSegments: 3, curveSegments: 8 }); g.rotateX(-Math.PI / 2); g.translate(0, 4, 0); const o = new T.Mesh(g, [ma, mb]); o.receiveShadow = o.castShadow = true; const so = sombra(w, d, 2); so.position.y = 0.8; alf.add(o, so); alf.position.set(CX, SUELO + 0.5, 1130); }
  // Pone un material a su tamaño real: an x al, lo que mide lo que cubre (con la alfombra, 1 x 1: sus puntos ya van en mm).
  const cubre = (t, mm, an, al) => { if (!t) return null; const [u, v] = [].concat(mm, mm); t.repeat.set(an / u, al / v); t.offset.set(an > 1 ? 0.5 - (an / u / 2) % 1 : 0, 0); return t; };
  function viste(m, q, an, al) { m.map = cubre(q.dib ? textura(q.dib, 1, 1) : q.d ? textura(q.d, 1) : null, q.mm, an, al); m.normalMap = cubre(q.n ? textura(q.n, 0) : null, q.mm, an, al); m.roughnessMap = cubre(q.r ? textura(q.r, 0) : null, q.mm, an, al); if (q.rug) m.roughness = q.rug; m.needsUpdate = true; }

  // Luz: la que entra por la ventana (con sombras), la del cuarto y la tira de detrás de la tele.
  const gobo = { dia: ventana('dia'), tarde: ventana('tarde') }; gobo.noche = gobo.dia;
  const sol = new T.SpotLight(0xffffff, 1, 0, 0.42, 0.25, 0); sol.castShadow = true; sol.map = gobo.tarde; sol.shadow.mapSize.set(2048, 2048); sol.shadow.camera.near = 800; sol.shadow.camera.far = 6500; sol.shadow.bias = -0.0005; sol.shadow.normalBias = 1.2; sol.shadow.radius = 4; sol.shadow.autoUpdate = false;
  const cenital = new T.DirectionalLight(0xffffff, 1); cenital.position.set(-300, 1500, 1500); cenital.target.position.set(CX, 0, -300); cenital.castShadow = true; cenital.shadow.mapSize.set(2048, 2048); Object.assign(cenital.shadow.camera, { left: -1500, right: 1500, top: 1300, bottom: -1000, near: 200, far: 4200 }); cenital.shadow.radius = 11; cenital.shadow.bias = -0.0006; cenital.shadow.normalBias = 1.6; cenital.shadow.autoUpdate = false;
  const frio = new T.DirectionalLight(0xa9bcff, 0.5); frio.position.set(700, 180, 1500);
  const C3 = (h) => new T.Color(h), tira = [-1, 1].map((s) => { const l = new T.PointLight(0xffffff, 0, 1500, 1.7); l.position.set(CX + s * 170, 330, ZT + 75); sc.add(l); return l; });
  // La que entra por la ventana de la pared: el sol, con sombras, y la claridad del cielo.
  const rayo = new T.SpotLight(0xffffff, 0, 0, 0.36, 0.3, 0), claro = new T.SpotLight(0xffffff, 0, 0, 1.3, 1, 1.2), rebote = new T.DirectionalLight(0xffffff, 0); /* rebote: la luz del cuarto que vuelve a la pared de la ventana */ rayo.castShadow = true; rayo.shadow.mapSize.set(2048, 2048); rayo.shadow.camera.near = 500; rayo.shadow.camera.far = 9500 /* 5.11.1: hasta el rincón más lejano; con menos, ahí salía un triángulo de sol sin sombra */; rayo.shadow.bias = -0.0005; rayo.shadow.normalBias = 1.2; rayo.shadow.radius = 3; rayo.shadow.autoUpdate = false; rayo.visible = claro.visible = rebote.visible = false; sc.add(rayo, rayo.target, claro, claro.target, rebote, rebote.target);
  sc.add(sol, sol.target, cenital, cenital.target, frio);
  const L = {
    amanece: { sol: 7, cs: C3(0xffc9a0), pos: [-2700, 900, 1500], cen: 0.7, cc: C3(0xd8dcff), fr: 0.4, amb: 0.2, g: 'tarde' },
    dia: { sol: 6.5, cs: C3(0xfff0dc), pos: [-1900, 1750, 1700], cen: 1.5, cc: C3(0xeaf0ff), fr: 0.55, amb: 0.42, g: 'dia' },
    tarde: { sol: 13, cs: C3(0xff9d52), pos: [-2500, 1000, 1750], cen: 0.62, cc: C3(0xffd9bd), fr: 0.4, amb: 0.17, g: 'tarde' },
    noche: { sol: 1.6, cs: C3(0x7f9dff), pos: [-1900, 1500, 1500], cen: 0.55, cc: C3(0x9fadea), fr: 0.2, amb: 0.1, g: 'noche' },
  };
  for (const n in L) L[n].n = n;
  const HORAS = [[0, 'noche'], [6.3, 'noche'], [8, 'amanece'], [10.5, 'dia'], [16, 'dia'], [18.2, 'tarde'], [20.5, 'noche'], [24, 'noche']];
  const est = { luz: 'tarde', pared: 'gris', mueble: 'nogal', tira: 'no', acabado: 'lisa', suelo: 'tarima', alfombra: 'no', techo: 'rustico', tele: 'auto', tiempo: 'claro', vista: 'amsterdam' }, V = { horno: false, suave: 0, k: 1, sol: 0, cen: 0, frio: 0, noche: 0, rayo: 0, claridad: 0, cielo: new T.Vector3(0, 1, 0), lluvia: { value: 0 }, claro: new T.Color(0) }; let vent = null; // vent: la ventana puesta: su z, su altura y en qué lado
  const CIELO = { amanece: [0, 1, 0], dia: [1, 0, 0], tarde: [0, 1, 0], noche: [0, 0, 1] }, FUERA = { amanece: [5, C3(0xffc7a0), 1050, 5200, C3(0xd9cfd6)], dia: [7.5, C3(0xfff1dc), 1750, 8200, C3(0xdbe8ff)], tarde: [9, C3(0xff9a55), 900, 4600, C3(0xe8c3b4)], noche: [0, C3(0x8fa8ff), 1500, 900, C3(0x8a93c8)] }; // sol, su color, lo alto que está, claridad y su color
  function luz(h) {
    let a = L[est.luz] || L.tarde, b = a, k = 0; if (est.luz === 'hora') { const d = new Date(), x = h ?? d.getHours() + d.getMinutes() / 60; for (let i = 1; i < HORAS.length; i++) if (x <= HORAS[i][0]) { a = L[HORAS[i - 1][1]]; b = L[HORAS[i][1]]; k = (x - HORAS[i - 1][0]) / (HORAS[i][0] - HORAS[i - 1][0]); break; } }
    sol.color.copy(a.cs).lerp(b.cs, k); cenital.color.copy(a.cc).lerp(b.cc, k); V.sol = lerp(a.sol, b.sol, k); V.cen = lerp(a.cen, b.cen, k); V.frio = lerp(a.fr, b.fr, k); sc.environmentIntensity = lerp(a.amb, b.amb, k); sol.map = gobo[(k < 0.5 ? a : b).g]; sol.position.set(...a.pos.map((v, i) => lerp(v, b.pos[i], k))); sol.target.position.set(CX + 60, 330, -420); sol.target.updateMatrixWorld();
    { const p = CIELO[a.n], q = CIELO[b.n], A = FUERA[a.n], O = FUERA[b.n], ll = est.tiempo === 'lluvia'; V.cielo.set(...p.map((x, i) => lerp(x, q[i], k))); V.lluvia.value = ll ? 1 : 0; V.rayo = ll ? 0 : lerp(A[0], O[0], k); V.claridad = lerp(A[3], O[3], k) * (ll ? 0.75 : 1); claro.color.copy(A[4]).lerp(O[4], k); rayo.color.copy(A[1]).lerp(O[1], k); if (ll) { claro.color.lerp(C3(0xc4d0dc), 0.7); cenital.color.lerp(C3(0xb9c6d4), 0.6 * (1 - V.cielo.z)); V.cen *= 0.72; }
      rayo.visible = !!vent && mundo.visible; claro.visible = rebote.visible = rayo.visible && !V.horno; sol.visible = !vent && mundo.visible; frio.visible = mundo.visible && !V.horno; /* la que no luce no se calcula; con horno, las de relleno van dentro de la luz suave */ V.claro.copy(claro.color).multiplyScalar(V.claridad / 8200); if (vent) { V.sol = 0; const [z, y, s] = vent, x = ladoX(s); rayo.position.set(x + s * 2500, y + lerp(A[2], O[2], k), z + 900); rayo.target.position.set(x - s * 900, y - 420, z - 330); claro.position.set(x + s * 60, y + 60, z); claro.target.position.set(x - s * 1000, y - 420, z - 250); rebote.color.copy(cenital.color).lerp(C3(0xffc48a), 0.8 * V.cielo.z); rebote.position.set(-s * 1000, 350, 500); for (const l of [rayo, claro, rebote]) l.target.updateMatrixWorld(); } }
    V.noche = 1 - Math.min(1, Math.max(0, V.cen - 0.5) / 0.5); api.brillo(1); api.sucio();
  }
  const faltan = new Set(), dan = () => [[sol, V.sol], [cenital, V.cen], [rayo, V.rayo && rayo.visible]].filter((q) => q[1]).map((q) => q[0]); // las luces encendidas que hacen sombra
  const SUAVE = [[1.1, 0.72, 0.6, 1, 1], [1, 0.86, 0.5, 2.5, 0.8]]; // sin ventana y con ella: sol, relleno de arriba, frío, claridad y el que vuelve a la pared de la ventana
  const api = {
    R, est, SUAVE, techo: te, horno: [frio, claro, rebote], V, sol, rayo, cenital, mats: { mm, ms }, luces: [sol, cenital, frio, ...tira, rayo, claro, rebote],
    lados: [CX - LADO, CX + LADO], mueble: MU, piezas: { pared: pared.material, suelo: su, alf, ma }, get hueco() { const h = hueco.value; return h.y > h.x ? { z0: h.x, z1: h.y, y0: h.z, y1: h.w, s: vent[2] } : null; }, // lo que mira luz.js
    // La ventana: su z, su altura, en qué lado (-1 o 1) y lo que mide el hueco. Su pared se acerca para que se vea; sin ventana, vuelve a su sitio.
    ventana(z, y, s, m) {
      const n = m ? [z, y, s] : null; if (String(n) === String(vent)) return; vent = n; if (n) { hueco.value.set(z - m[0] - 3, z + m[0] + 3, y - m[1] - 3, y + m[1] + 3); muro.value = ladoX(s); } else hueco.value.set(0, 0, 0, 0);
      api.lados = rl.map(([l, , pa, zo]) => { const x = CX + l * (n && l === s ? CERCA : LADO); pa.position.x = x; zo.position.x = x - l * 8; return x; }); luz();
    },
    ancho(m, alto = 1300, bajo = -1000) { const k = cenital.shadow.camera; if (k.right === m && k.top === alto && k.bottom === bajo) return; k.left = -m; k.right = m; k.top = alto; k.bottom = bajo; k.updateProjectionMatrix(); api.sucio(); }, // 4.3.0: hasta dónde llegan las sombras, si hay algo de pie a los lados
    // 5.11.0: con la luz suave (V.suave, de 0 a 1) manda lo que entra por la ventana y el relleno baja, que lo que falta ya lo ponen los rebotes.
    fuerzas(s, k = 1) { const g = SUAVE[vent ? 1 : 0]; return [[sol, V.sol * lerp(1, g[0], s)], [cenital, V.cen * lerp(1, g[1], s)], [frio, V.frio * lerp(1, g[2], s)], [rayo, V.rayo * lerp(1, g[0], s)], [claro, V.claridad * lerp(1, g[3], s)], [rebote, V.cen * lerp(0.62, 0.95, V.cielo.z) * lerp(1, g[4], s)]].map(([l, f]) => [l, f * (l === frio ? 1 : k)]); },
    brillo(k = V.k) { V.k = k; for (const [l, f] of api.fuerzas(V.suave, k)) l.intensity = f; }, suave(s) { if (V.suave !== s) { V.suave = s; api.brillo(); } }, cambios: 0, sucio() { api.cambios++; faltan.clear(); for (const l of dan()) l.shadow.needsUpdate = true; },
    // 5.7.0: mientras algo se mueve, las sombras se rehacen por turnos, una luz en cada fotograma, en vez de todas a la vez.
    roce() { api.cambios++; for (const l of dan()) faltan.add(l); },
    turno() { for (const l of faltan) { faltan.delete(l); l.shadow.needsUpdate = true; return; } },
    pon(c) {
      Object.assign(est, c); if (est.luz !== 'hora' && !L[est.luz]) est.luz = 'tarde'; const M = MADERAS[est.mueble] || MADERAS.nogal; for (const [m, k] of [[mm, 1], [ms, 0.8]]) { m.map = M.m[0]; m.roughnessMap = M.m[1]; m.normalMap = M.nor ? M.m[2] : null; m.normalScale.setScalar(M.nor); m.color.set(M.col).multiplyScalar(k); m.roughness = M.rug; m.needsUpdate = true; }
      const mp = pared.material, q = (l, k) => (l.find((p) => p[0] === k) || l[0]), ac = q(ACABADOS, est.acabado)[3], sl = q(SUELOS, est.suelo)[3], al = q(ALFOMBRAS, est.alfombra)[3], antes = esperas.length;
      if (ac) { viste(mp, ac, AN, 4200); mp.normalScale.setScalar(ac.fn || 0); } else { mp.map = null; mp.normalMap = pn; mp.normalScale.setScalar(0.45); mp.roughness = 0.93; mp.needsUpdate = true; }
      if (sl) { viste(su, sl, AN, 4200); su.color.set(0xffffff); } else { su.map = sd; su.normalMap = null; su.roughnessMap = sr; su.roughness = 0.85; su.color.set(0x9b8674); su.needsUpdate = true; }
      te.pon(est.techo); alf.visible = !!al; if (al) { viste(ma, al, 1, 1); mb.color.set(al.borde); } if (esperas.length > antes) Promise.all(esperas.slice(antes)).then(() => api.sucio()); // al llegar las fotos, se repite
      if (ac && !ac.tinta) mp.color.set(0xffffff); else mp.color.set((PAREDES.find((p) => p[0] === est.pared) || PAREDES[0])[2]); const t = TIRAS.find((x) => x[0] === est.tira); for (const l of tira) { l.intensity = t && t[2] ? 230000 : 0; if (t && t[2]) l.color.set(t[2]); } luz();
    }, luz,
  };
  return api;
}
