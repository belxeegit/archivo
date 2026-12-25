// relicario 3.8.0 — El cuarto del setup: mueble con huecos, pared, suelo y la luz (día, tarde, noche o la hora que sea). Medidas en mm.
import * as T from '../vendor/three/three.module.min.js';
export const CX = 90, MX = [-960, 1140], ZF = 268, ZT = -590, HU = [-34, -312]; // mueble de lado a lado, canto de delante, pared, techo y suelo de los huecos
const SUELO = -440, lerp = (a, b, k) => a + (b - a) * k;

const carga = new T.TextureLoader(), esperas = [], url = (n) => new URL(n.startsWith('mesa-') ? `../consolas3d/${n}.webp` : `./arte/${n}.webp`, import.meta.url).href;
export const listas = () => Promise.all(esperas); // todas las texturas del cuarto, ya leídas
const tex = (n, col, rep) => { let ok; esperas.push(new Promise((f) => { ok = f; })); const t = carga.load(url(n), ok, undefined, ok); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(1 / rep, 1 / rep); t.anisotropy = 8; if (col) t.colorSpace = T.SRGBColorSpace; return t; };
const nogal = [tex('mesa-d', 1, 900), tex('mesa-r', 0, 900), tex('mesa-n', 0, 900)], roble = [tex('roble-d', 1, 1100), tex('roble-r', 0, 1100)];
export const MADERAS = {
  nogal: { t: 'Nogal', c: '#6b4030', m: nogal, col: 0x6e5444, rug: 0.9, nor: 0.5 },
  roble: { t: 'Roble', c: '#c49a6c', m: roble, col: 0xd9c3a4, rug: 0.95, nor: 0 },
  negro: { t: 'Negro', c: '#1c1c1f', m: nogal, col: 0x17120f, rug: 0.75, nor: 0.8 },
  blanco: { t: 'Blanco', c: '#e4e1da', m: [null, null], col: 0xd6d2c9, rug: 0.5, nor: 0 },
};
export const PAREDES = [['gris', 'Gris azulado', '#59656f'], ['crema', 'Crema', '#cbbca0'], ['verde', 'Verde botella', '#2c4a3f'], ['azul', 'Azul noche', '#223a5e'], ['burdeos', 'Burdeos', '#5c2630'], ['mostaza', 'Mostaza', '#b98630'], ['terracota', 'Terracota', '#a4553c'], ['lila', 'Lila', '#776a94'], ['blanca', 'Blanca', '#d9d7d2'], ['negra', 'Negra', '#202226']];
export const TIRAS = [['no', 'Sin tira', null], ['calida', 'Cálida', '#ff9a45'], ['roja', 'Roja', '#ff2a30'], ['rosa', 'Rosa', '#ff3fa4'], ['morada', 'Morada', '#7a3cff'], ['azul', 'Azul', '#2468ff'], ['verde', 'Verde', '#25e06a']];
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
export const matSombra = new T.MeshBasicMaterial({ map: tb, transparent: true, depthWrite: false, opacity: 0.62, color: 0, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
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
  const R = new T.Group(); mundo.add(R);
  // Mueble
  const mm = new T.MeshStandardMaterial(), ms = new T.MeshStandardMaterial(), P = (w, h, d, x, y, z, m = mm, v) => { const o = tabla(w, h, d, m, 2.2, v); o.position.set(x, y, z); R.add(o); return o; };
  const an = MX[1] - MX[0], G = 24;
  { // tablero de canto redondeado
    const s = new T.Shape(); s.moveTo(-560, -34); s.lineTo(260, -34); s.absarc(262, -26, 8, -Math.PI / 2, 0); s.lineTo(270, -8); s.absarc(262, -8, 8, 0, Math.PI / 2); s.lineTo(-560, 0); s.closePath();
    const g = new T.ExtrudeGeometry(s, { depth: an + 24, bevelEnabled: true, bevelSize: 2, bevelThickness: 2, bevelSegments: 2, curveSegments: 8 }); g.rotateY(-Math.PI / 2); g.translate(MX[1] + 12, 0, 0); vetas(g, 0); const o = new T.Mesh(g, mm); o.castShadow = o.receiveShadow = true; R.add(o);
  }
  const alto = HU[0] - HU[1], fondo = 760, zc = ZF - 10 - fondo / 2, paso = (an - G) / 3;
  P(an, G, fondo, (MX[0] + MX[1]) / 2, HU[1] - G / 2, zc); for (let i = 0; i < 4; i++) P(G, alto, fondo, MX[0] + G / 2 + i * paso, HU[1] + alto / 2, zc, mm, 1);
  P(an - 10, alto, 12, (MX[0] + MX[1]) / 2, HU[1] + alto / 2, -190, ms); // trasera de los huecos
  for (const x of [MX[0] + 120, MX[1] - 120]) for (const z of [200, -440]) { const g = new T.CylinderGeometry(20, 13, SUELO * -1 + HU[1] - G, 32), o = new T.Mesh(g, mm); vetas(g, 1); o.position.set(x, (SUELO + HU[1] - G) / 2, z); o.castShadow = true; R.add(o); }
  // Pared, rodapié y suelo
  const pn = tex('pared-n', 0, 1); pn.repeat.set(4, 2.4); const pared = new T.Mesh(new T.PlaneGeometry(7000, 4200), new T.MeshStandardMaterial({ roughness: 0.93, normalMap: pn, normalScale: new T.Vector2(0.45, 0.45) })); pared.position.set(CX, SUELO + 2100, ZT); pared.receiveShadow = true; R.add(pared);
  const rod = tabla(7000, 110, 16, new T.MeshStandardMaterial({ color: 0xcfcac0, roughness: 0.55 })); rod.position.set(CX, SUELO + 55, ZT + 8); R.add(rod);
  const su = new T.MeshStandardMaterial({ map: tex('suelo-d', 1, 1), roughnessMap: tex('suelo-r', 0, 1), color: 0x9b8674, roughness: 0.85 }); su.map.repeat.set(5, 3); su.roughnessMap.repeat.set(5, 3);
  const suelo = new T.Mesh(new T.PlaneGeometry(7000, 4200), su); suelo.rotation.x = -Math.PI / 2; suelo.position.set(CX, SUELO, ZT + 2100); suelo.receiveShadow = true; R.add(suelo);
  const s1 = sombra(an, 760, 6); s1.position.set(CX, SUELO + 1, -110); R.add(s1); for (let i = 0; i < 2; i++) { const s = s1.clone(); R.add(s); }
  const s2 = new T.Mesh(new T.PlaneGeometry(1, 1), matSombra); s2.scale.set(an * 1.45, 560, 1); s2.position.set(CX, -190, ZT + 1.5); R.add(s2); // el mueble contra la pared

  // Luz: la que entra por la ventana (con sombras), la del cuarto y la tira de detrás de la tele.
  const gobo = { dia: ventana('dia'), tarde: ventana('tarde') }; gobo.noche = gobo.dia;
  const sol = new T.SpotLight(0xffffff, 1, 0, 0.42, 0.25, 0); sol.castShadow = true; sol.map = gobo.tarde; sol.shadow.mapSize.set(2048, 2048); sol.shadow.camera.near = 800; sol.shadow.camera.far = 6500; sol.shadow.bias = -0.0005; sol.shadow.normalBias = 1.2; sol.shadow.radius = 4; sol.shadow.autoUpdate = false;
  const cenital = new T.DirectionalLight(0xffffff, 1); cenital.position.set(-300, 1500, 1500); cenital.target.position.set(CX, 0, -300); cenital.castShadow = true; cenital.shadow.mapSize.set(2048, 2048); Object.assign(cenital.shadow.camera, { left: -1500, right: 1500, top: 1300, bottom: -1000, near: 200, far: 4200 }); cenital.shadow.radius = 11; cenital.shadow.bias = -0.0006; cenital.shadow.normalBias = 1.6; cenital.shadow.autoUpdate = false;
  const frio = new T.DirectionalLight(0xa9bcff, 0.5); frio.position.set(700, 180, 1500);
  const tira = [-1, 1].map((s) => { const l = new T.PointLight(0xffffff, 0, 1500, 1.7); l.position.set(CX + s * 170, 330, ZT + 75); sc.add(l); return l; });
  sc.add(sol, sol.target, cenital, cenital.target, frio);
  const C3 = (h) => new T.Color(h), L = {
    amanece: { sol: 7, cs: C3(0xffc9a0), pos: [-2700, 900, 1500], cen: 0.7, cc: C3(0xd8dcff), fr: 0.4, amb: 0.2, g: 'tarde' },
    dia: { sol: 6.5, cs: C3(0xfff0dc), pos: [-1900, 1750, 1700], cen: 1.5, cc: C3(0xeaf0ff), fr: 0.55, amb: 0.42, g: 'dia' },
    tarde: { sol: 13, cs: C3(0xff9d52), pos: [-2500, 1000, 1750], cen: 0.62, cc: C3(0xffd9bd), fr: 0.4, amb: 0.17, g: 'tarde' },
    noche: { sol: 1.6, cs: C3(0x7f9dff), pos: [-1900, 1500, 1500], cen: 0.55, cc: C3(0x9fadea), fr: 0.2, amb: 0.1, g: 'noche' },
  };
  const HORAS = [[0, 'noche'], [6.3, 'noche'], [8, 'amanece'], [10.5, 'dia'], [16, 'dia'], [18.2, 'tarde'], [20.5, 'noche'], [24, 'noche']];
  const est = { luz: 'tarde', pared: 'gris', mueble: 'nogal', tira: 'no' }, V = { sol: 0, cen: 0, noche: 0 };
  function luz(h) {
    let a = L[est.luz] || L.tarde, b = a, k = 0; if (est.luz === 'hora') { const d = new Date(), x = h ?? d.getHours() + d.getMinutes() / 60; for (let i = 1; i < HORAS.length; i++) if (x <= HORAS[i][0]) { a = L[HORAS[i - 1][1]]; b = L[HORAS[i][1]]; k = (x - HORAS[i - 1][0]) / (HORAS[i][0] - HORAS[i - 1][0]); break; } }
    sol.color.copy(a.cs).lerp(b.cs, k); cenital.color.copy(a.cc).lerp(b.cc, k); V.sol = lerp(a.sol, b.sol, k); V.cen = lerp(a.cen, b.cen, k); frio.intensity = lerp(a.fr, b.fr, k); sc.environmentIntensity = lerp(a.amb, b.amb, k); sol.map = gobo[(k < 0.5 ? a : b).g]; sol.position.set(...a.pos.map((v, i) => lerp(v, b.pos[i], k))); sol.target.position.set(CX + 60, 330, -420); sol.target.updateMatrixWorld();
    V.noche = 1 - Math.min(1, Math.max(0, V.cen - 0.5) / 0.5); api.brillo(1); api.sucio();
  }
  const api = {
    R, est, V, sol, cenital, mats: { mm, ms }, luces: [sol, cenital, frio, ...tira],
    brillo(k) { sol.intensity = V.sol * k; cenital.intensity = V.cen * k; }, cambios: 0, sucio() { api.cambios++; sol.shadow.needsUpdate = cenital.shadow.needsUpdate = true; },
    pon(c) {
      Object.assign(est, c); if (est.luz !== 'hora' && !L[est.luz]) est.luz = 'tarde'; const M = MADERAS[est.mueble] || MADERAS.nogal; for (const [m, k] of [[mm, 1], [ms, 0.8]]) { m.map = M.m[0]; m.roughnessMap = M.m[1]; m.normalMap = M.nor ? M.m[2] : null; m.normalScale.setScalar(M.nor); m.color.set(M.col).multiplyScalar(k); m.roughness = M.rug; m.needsUpdate = true; }
      pared.material.color.set((PAREDES.find((p) => p[0] === est.pared) || PAREDES[0])[2]); const t = TIRAS.find((x) => x[0] === est.tira); for (const l of tira) { l.intensity = t && t[2] ? 230000 : 0; if (t && t[2]) l.color.set(t[2]); } luz();
    }, luz,
  };
  return api;
}
