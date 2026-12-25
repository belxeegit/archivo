// La tienda de los 90: pasear, mirar los estantes, coger una caja y darle la vuelta. Lo que la une a relicario (tarjeta, ajuste,
// botones de la app) está en ext/tienda.js, que carga esto la primera vez que se entra.
import * as T from '../vendor/three/three.module.min.js';
import { estantes, mueve } from './estantes.js';
import { laminas } from './laminas.js';
import { local, reloj } from './local.js';
import { suelo } from './andar.js';
import { suena, lluvia, volumen, duerme } from './sonidos.js';

const ORD = ['nes', 'snes', 'n64', 'gc', 'ps1', 'ps2', 'ps3', 'ps4', 'wii', 'switch', 'dc', 'x360', 'gb', 'gba', 'nds', '3ds'];
const lerp = (a, b, k) => a + (b - a) * k, lim = (v, a, b) => Math.max(a, Math.min(b, v)), ss = (a, b, x) => { x = lim((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, ang = (a) => ((((a + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI, va = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));

// host: la pantalla. o: { juegos, datos, color, medidas, nombre, year…, quieto(), vol(), pistas(), traseras(g) }. memo: por dónde ibas.
export async function tienda(host, o, memo) {
  const RC = window.RelicarioCajas, quieto = o.quieto, $ = (c) => host.querySelector('.' + c);
  host.insertAdjacentHTML('beforeend', `<div class="ti-lienzo"></div><div class="ti-velo"></div><div class="ti-mira"></div><div class="ti-lugar"><b></b><span></span><i></i></div><div class="ti-info no"><p></p><h1></h1></div>
    <div class="ti-secs" role="dialog" aria-label="Ir a una consola"><h2>¿A qué estante vamos?</h2><div></div></div><div class="ti-carga"><b>Abriendo la tienda</b><span><i></i></span></div>`);
  const r = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.02; r.autoClear = false; const C = r.domElement; C.className = 'ti-c'; $('ti-lienzo').append(C);
  let nit = Math.min(devicePixelRatio, 2);
  const sc = new T.Scene(), mano = new T.Scene(), cam = new T.PerspectiveCamera(60, 16 / 9, 0.05, 40); cam.rotation.order = 'YXZ'; sc.background = new T.Color(0x040508);
  let hechos = 0; const avance = (n = 1) => { hechos += n; const b = host.querySelector('.ti-carga i'); if (b) b.style.width = Math.min(100, (hechos / 14) * 100) + '%'; };
  const [plano, letra] = await Promise.all([fetch(new URL('./plano.json', import.meta.url)).then((x) => x.json()), fetch(new URL('../fonts/Manrope-Bold.ttf', import.meta.url)).then((x) => x.arrayBuffer())]); avance(2);
  const L = laminas(letra); let ST; try { [ST] = await Promise.all([estantes(sc, plano, { ...o, L, donde: memo.tandas }), local(sc, avance)]); } catch (e) { L.tira(); r.dispose(); r.forceContextLoss(); throw e; }
  avance(3); ST.sube = (t) => r.initTexture(t);
  const piso = suelo(plano), BA = {}; ORD.forEach((p, i) => { BA[p] = ST.E.find((X) => X.p === p); BA[p].ord = i; });
  // El reflejo del local en los plásticos: una foto de la propia tienda (al montarla y cuando ya hay cajas en los estantes).
  let refl = null; function reflejo() { const rt = new T.WebGLCubeRenderTarget(256, { type: T.HalfFloatType }), cc = new T.CubeCamera(0.1, 40, rt); cc.position.set(0, 1.55, 0.9); sc.add(cc); const tm = r.toneMapping; r.toneMapping = T.NoToneMapping; r.autoClear = true; cc.update(r, sc); r.autoClear = false; r.toneMapping = tm; const pm = new T.PMREMGenerator(r); const n = pm.fromCubemap(rt.texture); sc.environment = mano.environment = n.texture; sc.remove(cc); rt.dispose(); pm.dispose(); if (refl) refl.dispose(); refl = n; mano.environmentIntensity = 1.5; }
  reflejo();

  // ---------- La caja en la mano ----------
  const luzM = new T.DirectionalLight(0xfff1e2, 2.3), luzF = new T.DirectionalLight(0xffb27a, 0.9), sombraV = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { a: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){u=uv; gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 u; uniform float a; void main(){float d=length((u-.5)*vec2(1.3,1.)); gl_FragColor=vec4(.012,.012,.02,a*mix(.66,.88,smoothstep(.15,.7,d)));}' }));
  const camM = new T.Group(); camM.add(luzM, luzM.target, luzF, luzF.target); luzM.position.set(-0.5, 0.75, 1); luzM.target.position.set(0, 0, -1); luzF.position.set(1.2, 0.1, 0.5); luzF.target.position.set(0, 0, -1); mano.add(camM, new T.AmbientLight(0xffe9d6, 0.5)); sombraV.frustumCulled = false; const velo = new T.Scene(); velo.add(sombraV);
  const listas = new Map();
  function lista(c) { // monta la caja de verdad, con sus tres caras grandes
    const g = c.g; if (listas.has(g.id)) return listas.get(g.id); const P = (async () => {
      const d = o.datos(c.X.p, c.q), F = await L.caras({ ...d, M: o.medidas(c.X.p), col: o.color(c.X.p) }); if (!F) throw new Error('sin caras'); if (!vivo) { F.im.forEach((x) => x.close()); throw new Error('cerrada'); }
      const tx = F.im.map((i) => { const t = new T.Texture(i); t.flipY = false; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 16; t.needsUpdate = true; t.onUpdate = () => { i.close(); t.onUpdate = null; }; return t; }), G = new T.Group();
      const caja = RC.has(c.X.p) ? RC.cerrada(T, c.X.p, RC.materiales(T, c.X.p, tx)) : RC.carton(T, F, RC.cartonMats(T, F, tx)); caja.scale.setScalar(0.001); G.add(caja); G.userData = { W: F.W, H: F.H, tira() { tx.forEach((t) => t.dispose()); G.traverse((x) => { if (x.geometry && !x.geometry.userData.comun) x.geometry.dispose(); if (x.material) [x.material].flat().forEach((m) => m.dispose()); }); } };
      for (const t of tx) { r.initTexture(t); await new Promise((k) => setTimeout(k)); } return G;
    })(); listas.set(g.id, P); P.catch(() => listas.delete(g.id));
    if (listas.size > 10) for (const id of [...listas.keys()]) { if (listas.size <= 8) break; if (id !== g.id && !(M.c && M.c.g.id === id)) olvida(id); } return P;
  }
  function olvida(id) { const q = listas.get(id); listas.delete(id); if (q) q.then((x) => x.userData.tira()).catch(() => 0); }

  // ---------- Estado ----------
  const J = { p: new T.Vector3(...(memo.p || [0.25, 0, 3.75])), v: new T.Vector3(), yaw: memo.yaw ?? 0.06, pit: memo.pit ?? -0.045, tyaw: memo.yaw ?? 0.06, tpit: memo.pit ?? -0.045, paso: 0, viaje: null, sel: null, fijo: false, raton: null, ult: 'mando', caza: 0 };
  let vivo = true, parado = true, raf = 0;
  const M = { c: null, G: null, k: 0, fin: 0, yaw: 0, pit: 0, ty: 0, tp: 0, zoom: 1, tz: 1, px: 0, py: 0, tpx: 0, tpy: 0, lado: 0, pide: false, m0: new T.Vector3(), q0: new T.Quaternion() };
  const ALT = 1.6, dirV = new T.Vector3(), RAY = new T.Raycaster(), A = new T.Vector3(), B = new T.Vector3(), qa = new T.Quaternion(), qb = new T.Quaternion(), ma = new T.Matrix4();
  const salidas = new Map(); // cajas asomando
  function elige(c, ruido = true) { if (c === J.sel) return; J.sel = c; ST.foco(c); if (c) { salidas.set(c, salidas.get(c) || { k: 0 }); if (ruido) suena('roza'); clearTimeout(J.caza); J.caza = setTimeout(() => { if (J.sel === c) lista(c).catch(() => 0); }, 160); } rotulo(); }
  function apunta(nx, ny) { // qué caja hay bajo la mira o el ratón
    RAY.setFromCamera({ x: nx, y: ny }, cam); const o = RAY.ray; let mejor = null, md = 3.4;
    for (const X of ST.E) {
      if (X.quiere !== X.k || X.u.uSale.value < 0.9) continue; A.copy(o.origin).applyMatrix4(X.inv); B.copy(o.direction).transformDirection(X.inv); if (A.z < 0.1 || B.z > -0.05 || A.distanceTo(new T.Vector3(0, 1, 0)) > 4.8) continue;
      for (const c of X.cajas) { const z = c.z - (c.sp ? 0 : 0.012 + c.h * 0.07), t = (z - A.z) / B.z; if (t < 0 || t > md) continue; const x = A.x + B.x * t, y = A.y + B.y * t; if (Math.abs(x - c.xc) < c.w / 2 + (c.sp ? 0.0005 : 0.006) && y > c.y - 0.004 && y < c.y + c.h + 0.006) { mejor = c; md = t; } }
      if (Math.abs(A.x + B.x * ((0.3 - A.z) / B.z)) < X.b.w / 2 && mejor && mejor.X === X) continue;
    }
    if (mejor && tapado(o, md)) return null; return mejor;
  }
  function tapado(o, d) { for (const x of [-1.38, 1.38]) { const y1 = 1.36; for (let i = 1; i < 22; i++) { const t = (d - 0.12) * (i / 22), X = o.origin.x + o.direction.x * t, Y = o.origin.y + o.direction.y * t, Z = o.origin.z + o.direction.z * t; if (Y < y1 && Math.abs(X - x) < 0.24 && Z > -3.08 && Z < -0.42) return true; } } return false; }

  // Ir a un punto mirando a un sitio, esquivando muebles.
  function viaja(x, z, yaw, pit = -0.06, vel = 1) {
    const L = piso.camino([J.p.x, J.p.z], [x, z]), n = []; let d = 0; for (let i = 0; i < L.length; i++) { if (i) d += Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]); n.push(d); }
    if (quieto()) { J.p.set(x, 0, z); J.yaw = J.tyaw = yaw; J.pit = J.tpit = pit; J.viaje = null; return; }
    J.viaje = { L, n, d, t: 0, T: lim((0.55 + d * 0.36) / vel, 0.5, 3.4), y0: J.yaw, dy: ang(yaw - J.yaw), p0: J.pit, pit }; J.v.set(0, 0, 0); J.fijo = false;
  }
  function aEstante(X, x = 0, dist = X.b.gon ? 1.12 : 1.5) { const a = A.set(x, 0, 0.37 + dist).applyMatrix4(X.base).clone(); J.X = X; viaja(a.x, a.z, (X.b.rot * Math.PI) / 180, X.b.gon ? -0.52 : -0.2); }
  const cercano = () => { let m = null; for (const X of ST.E) { A.copy(J.p).setY(0).applyMatrix4(X.inv); if (A.z < 0 || Math.abs(A.x) > X.b.w / 2 + 0.4) continue; dirV.set(-Math.sin(J.yaw), 0, -Math.cos(J.yaw)); const mira = -(dirV.x * X.n[0] + dirV.z * X.n[1]); if (mira < 0.35) continue; const d = A.z - mira; if (!m || d < m[0]) m = [d, X, A.z]; } return m && m[2] < 3 ? m[1] : null; };
  function seccion(d) { const X = J.viaje && J.X ? J.X : cercano() || J.X, n = X ? X.ord + d : d > 0 ? 0 : 15; aEstante(BA[ORD[(n + 16) % 16]]); }

  // Cruceta y flechas: de caja en caja, y la vista las sigue.
  function salta(dx, dy) {
    let X = cercano(); const s = J.sel; if (!X && !s) { X = ST.E.slice().sort((a, b) => a.centro.distanceTo(cam.position) - b.centro.distanceTo(cam.position))[0]; aEstante(X); }
    if (s && s.X === (X || s.X)) {
      X = s.X; let m = null; for (const c of X.cajas) { if (c === s) continue; const a = (c.xc - s.xc) * dx, b = (c.yc - s.yc) * dy; let p; if (dx) { if (a <= 0.002 || Math.abs(c.yc - s.yc) > Math.max(c.h, s.h) * 0.45) continue; p = a + Math.abs(c.yc - s.yc) * 3; } else { if (b <= (s.sp && c.sp ? 0.01 : 0.05)) continue; p = b * 2.2 + Math.abs(c.xc - s.xc); } if (!m || p < m[0]) m = [p, c]; }
      if (!m && dx) { // al llegar al borde se pasa al mueble de al lado
        const Y = ST.E.find((q) => q !== X && q.b.rot === X.b.rot && !q.b.gon === !X.b.gon && Math.abs(A.copy(s.X.centro).set((dx * (X.b.w + q.b.w)) / 2, 1, 0.3).applyMatrix4(X.base).distanceTo(q.centro)) < 0.3); if (Y) { X = Y; for (const c of Y.cajas) { const p = Math.abs(c.xc + (dx * Y.b.w) / 2) + Math.abs(c.yc - s.yc) * 3; if (!m || p < m[0]) m = [p, c]; } }
      }
      if (m) { elige(m[1]); J.fijo = true; sigue(m[1]); } return !!m;
    }
    if (!X.cajas.length || X.quiere !== X.k) return; const v = J.viaje ? X.b.gon ? 0.9 : 1.35 : ALT + Math.tan(J.pit) * 1.6; let m = null; A.copy(J.p).setY(0).applyMatrix4(X.inv); const cx = J.viaje ? 0 : lim(A.x, -X.b.w / 2, X.b.w / 2); for (const c of X.cajas) { const p = Math.hypot(c.xc - cx, c.yc - v); if (!m || p < m[0]) m = [p, c]; } elige(m[1]); J.fijo = true; if (!J.viaje) sigue(m[1]);
  }
  function sigue(c) { // se coloca delante de la caja, sin prisa
    const X = c.X, dist = X.b.gon ? 0.95 : 1.15, lx = lim(c.xc * 0.9, -X.b.w / 2 + 0.1, X.b.w / 2 - 0.1), a = A.set(lx, 0, 0.37 + dist).applyMatrix4(X.base).clone(); J.X = X; J.viaje = null; J.meta = { x: a.x, z: a.z }; const w = B.set(c.xc, c.yc, c.z).applyMatrix4(X.base), dx = w.x - a.x, dz = w.z - a.z, h = Math.hypot(dx, dz); J.tyaw = J.yaw + ang(Math.atan2(-dx, -dz) - J.yaw); J.tpit = lim(Math.atan2(w.y - ALT, h) * 0.92, -1.1, 0.5); J.mete = true;
  }

  // ---------- Coger, girar y dejar ----------
  async function coge() {
    const c = J.sel; if (!c || M.c || M.pide) return; M.pide = true; let G; try { G = await lista(c); } catch (e) { M.pide = false; return; } M.pide = false; if (J.sel !== c) return;
    Object.assign(M, { c, G, k: 0, fin: 0, yaw: 0, pit: 0, ty: 0.0, tp: 0, zoom: 1, tz: 1, px: 0, py: 0, tpx: 0, tpy: 0, lado: 0, giro0: 0 }); J.v.set(0, 0, 0); J.viaje = null; J.meta = null; J.mete = false; pose(c); mano.add(G); const s = salidas.get(c) || { k: 0 }; salidas.delete(c); mueve(c, s.k * 0.05, true); suena('coge'); $('ti-mira').style.opacity = 0; hints(); rotulo();
  }
  function pose(c) { // dónde está la caja en el estante (centro y giro)
    ma.copy(c.local).premultiply(c.X.base); ma.decompose(M.m0, M.q0, B); const h = new T.Vector3(0, c.H / 2, 0).applyQuaternion(M.q0); M.m0.add(h); M.q0.normalize();
  }
  function deja() { if (!M.c || M.fin) return; M.fin = 1; M.tz = 1; M.tpx = M.tpy = 0; suena('deja'); hints(); $('ti-info').classList.add('no'); }
  function vuelta() { M.lado = 1 - M.lado; M.ty = Math.round(M.ty / Math.PI) * Math.PI + Math.PI; if ((Math.round(M.ty / Math.PI) & 1) !== M.lado) M.ty += Math.PI; M.tp = 0; suena('gira'); hints(); if (M.lado) o.traseras(M.c.g); }
  function zoom(z) { M.tz = lim(M.tz * z, 0.8, 3); if (M.tz <= 1.02) M.tpx = M.tpy = 0; }

  // ---------- Letreros ----------
  let tT = 0; const rot = $('ti-info'); function rotulo() {
    const c = M.c || J.sel, g = c && c.g; clearTimeout(tT); if (!g) { tT = setTimeout(() => rot.classList.add('no'), 160); return; }
    rot.children[0].textContent = [o.nombre(c.X.p), g.year, g.developer].filter(Boolean).join(' · '); const t = String(g.title).replace(/ - /g, ': '); rot.children[1].textContent = t; rot.children[1].classList.toggle('largo', t.length > 44); rot.classList.remove('no');
  }
  // Dónde estás y qué parte del archivo enseña el estante.
  const lug = $('ti-lugar'); let lugT = ''; function lugar(X) {
    const z = X ? o.nombre(X.p) : J.p.z > 2.4 && J.p.x < -1 ? 'El rincón de probar' : J.p.z > 2.4 && J.p.x > 1.4 ? 'El mostrador' : '', t = X && X.T[X.quiere], n = X ? X.T.length : 0, s = !X ? '' : !t.L.length ? 'Todavía no hay juegos de esta consola en el archivo' : t.rotulo + (n > 1 ? '|' + (X.quiere + 1) + ' de ' + n : ''); if (z + s === lugT) return; lugT = z + s;
    const [a, c] = s.split('|'); lug.children[0].textContent = z; lug.children[1].textContent = a || ''; lug.children[2].textContent = c || ''; hints();
  }
  let hT = 0; const hints = () => { clearTimeout(hT); hT = setTimeout(() => vivo && !parado && o.pistas(), 30); };
  let sF = 0; const secEl = $('ti-secs'), secL = secEl.lastElementChild, abierto = () => secEl.classList.contains('on');
  secL.innerHTML = ORD.map((p, i) => { const or = plano.letreros.indexOf(p); return `<button type="button" tabindex="-1" data-i="${i}" class="${BA[p].T[0].L.length ? '' : 'vacio'}" aria-label="${o.nombre(p)}" style="background-position:${(or % 2) * 100}% ${(Math.floor(or / 2) / 7) * 100}%"></button>`; }).join('');
  function secs(on) { secEl.classList.toggle('on', on); if (on) { const X = cercano() || J.X; sF = X ? X.ord : 0; pintaS(); } hints(); }
  function pintaS() { [...secL.children].forEach((b, i) => { b.classList.toggle('f', i === sF); }); }
  const eligeSec = (i) => { secs(false); aEstante(BA[ORD[i]]); };
  secEl.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) eligeSec(+b.dataset.i); else if (e.target === secEl) secs(false); });

  // LT/RT: el estante que tienes delante pasa a la tanda siguiente.
  function tanda(d) { const X = J.viaje ? null : cercano(); if (!X || M.c || M.pide || !ST.pasa(X, d)) return; if (J.sel && J.sel.X === X) { elige(null); J.fijo = false; } for (const c of [...salidas.keys()]) if (c.X === X) salidas.delete(c); suena('gira'); lugar(X); }
  ST.recoloca = (X) => { for (const c of X.cajas) if (c === (M.c || null)) mueve(c, 0, true); else if (salidas.has(c)) mueve(c, salidas.get(c).k * (c.sp ? 0.035 : 0.045)); };

  // ---------- Teclado, ratón y dedo ----------
  const T_ = new Set(), pon = (u) => { if (J.ult !== u) { J.ult = u; hints(); } };
  // Lo que hace cada botón. Llega ya con nombre: de la app (mando y ayudas de abajo) o del teclado.
  function accion(a) {
    if (parado || !vivo || /^(menu|profile|mute|song)$/.test(a)) return false; const d = { left: [-1, 0], right: [1, 0], up: [0, 1], down: [0, -1] }[a];
    if (abierto()) { if (d) { sF = (sF + d[0] - d[1] * 4 + 16) % 16; pintaS(); suena('roza'); } else if (a === 'accept') eligeSec(sF); else if (a === 'back' || a === 'music') secs(false); return true; }
    if (M.c) { if (M.fin) return true; if (a === 'accept') vuelta(); else if (a === 'back') deja(); else if (d && d[0]) { M.ty += d[0] * 0.4; M.lado = Math.round(M.ty / Math.PI) & 1; hints(); } else if (d) { if (M.tz > 1.05) M.tpy = lim(M.tpy - d[1] * 0.25, -1, 1); else zoom(d[1] > 0 ? 1.25 : 0.8); } else if (a === 'pagePrev') zoom(0.8); else if (a === 'pageNext') zoom(1.25); return a !== 'music'; }
    if (d) salta(...d); else if (a === 'accept') coge(); else if (a === 'prev') seccion(-1); else if (a === 'next') seccion(1); else if (a === 'pagePrev') tanda(-1); else if (a === 'pageNext') tanda(1); else if (a === 'music') secs(true); else return false; return true;
  }
  const TEC = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Enter: 'accept', NumpadEnter: 'accept', Space: 'accept', KeyF: 'accept', Escape: 'back', Backspace: 'back', KeyQ: 'prev', KeyE: 'next', KeyZ: 'pagePrev', KeyC: 'pageNext', PageUp: 'pagePrev', PageDown: 'pageNext', Tab: 'music', KeyY: 'music' }, ANDA = { KeyW: 'up', KeyA: 'left', KeyS: 'down', KeyD: 'right' };
  // Devuelve true si la tecla es de la tienda (entonces la app no la ve).
  function tecla(e) {
    const k = e.code; if (ANDA[k]) { pon('raton'); if (abierto() || M.c) accion(ANDA[k]); else if (!e.repeat) T_.add(k); return true; }
    const a = TEC[k]; if (!a) return false; pon('raton'); if (e.repeat && !/^(left|right|up|down|page)/.test(a)) return true; if (a === 'back' && !abierto() && !M.c) return false; accion(a); return true;
  }
  const sueltaTecla = (e) => T_.delete(e.code);
  const dedos = new Map(); let arr = null, pin = 0;
  C.addEventListener('pointerdown', (e) => { C.setPointerCapture(e.pointerId); dedos.set(e.pointerId, e); if (dedos.size === 2) { const [a, b] = [...dedos.values()]; pin = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); arr = null; return; } arr = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, m: 0, b: e.button }; pon('raton'); });
  C.addEventListener('pointermove', (e) => {
    if (dedos.has(e.pointerId)) dedos.set(e.pointerId, e);
    if (dedos.size === 2 && M.c) { const [a, b] = [...dedos.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pin) zoom(d / pin); pin = d; return; }
    if (e.pointerType === 'mouse') { J.raton = { x: (e.clientX / innerWidth) * 2 - 1, y: 1 - (e.clientY / innerHeight) * 2 }; if (Math.abs(e.movementX) + Math.abs(e.movementY) > 0) { J.fijo = false; pon('raton'); } }
    if (!arr) return; const dx = e.clientX - arr.x, dy = e.clientY - arr.y; arr.x = e.clientX; arr.y = e.clientY; arr.m += Math.abs(dx) + Math.abs(dy); if (arr.m < 5) return; C.classList.add('gira');
    if (M.c) { if (M.tz > 1.15 && arr.b !== 2) { const e2 = 2.2 / innerHeight; M.tpx = lim(M.tpx - dx * e2, -1, 1); M.tpy = lim(M.tpy - dy * e2, -1, 1); } else { M.ty += dx * 0.009; M.tp = lim(M.tp + dy * 0.007, -1.1, 1.1); M.lado = Math.round(M.ty / Math.PI) & 1; } }
    else { const s = (cam.fov * Math.PI) / 180 / innerHeight; J.tyaw += dx * s * 1.25; J.tpit = lim(J.tpit + dy * s * 1.25, -1.2, 1); J.viaje = null; J.meta = null; J.mete = false; J.fijo = false; }
  });
  const suelta = (e) => {
    dedos.delete(e.pointerId); C.classList.remove('gira'); const a = arr; arr = null; if (!a || a.m >= 5 || e.type === 'pointercancel') { if (M.c && a) hints(); return; }
    if (M.c) { if (a.b === 2) deja(); else { RAY.setFromCamera({ x: (e.clientX / innerWidth) * 2 - 1, y: 1 - (e.clientY / innerHeight) * 2 }, cam); RAY.intersectObject(M.G, true).length ? vuelta() : deja(); } return; }
    const nx = (e.clientX / innerWidth) * 2 - 1, ny = 1 - (e.clientY / innerHeight) * 2, c = apunta(nx, ny); if (c) { const d = B.set(c.xc, c.yc, c.z).applyMatrix4(c.X.base).distanceTo(cam.position); if (d > 2.6) { sigue(c); elige(c); J.fijo = true; return; } elige(c); return void coge(); }
    // Pinchar en el suelo: ir hasta allí. En un letrero o un estante lejano: ponerse delante.
    RAY.setFromCamera({ x: nx, y: ny }, cam); const o = RAY.ray; let mx = 1e9, X = null; for (const q of ST.E) { A.copy(o.origin).applyMatrix4(q.inv); B.copy(o.direction).transformDirection(q.inv); if (A.z < 0.4 || B.z > -0.02) continue; const t = ((q.b.gon ? 0.2 : 0.34) - A.z) / B.z, x = A.x + B.x * t, y = A.y + B.y * t; if (Math.abs(x) < q.b.w / 2 && y > 0 && y < (q.b.gon ? 1.72 : 2.4) && t < mx) { mx = t; X = q; } }
    if (o.direction.y < -0.02) { const t = -o.origin.y / o.direction.y; if (t < mx) { const x = lim(o.origin.x + o.direction.x * t, -4, 4), z = lim(o.origin.z + o.direction.z * t, -4.8, 4.8); viaja(x, z, J.yaw, J.pit * 0.5); return; } } if (X) aEstante(X);
  };
  C.addEventListener('pointerup', suelta); C.addEventListener('pointercancel', suelta); C.addEventListener('contextmenu', (e) => e.preventDefault()); C.addEventListener('pointerleave', () => { J.raton = null; });
  C.addEventListener('wheel', (e) => { e.preventDefault(); if (M.c) zoom(Math.exp(-e.deltaY * 0.0014)); else { J.viaje = null; J.meta = null; J.mete = false; J.fijo = false; const f = lim(-e.deltaY * 0.006, -1, 1); J.v.x += -Math.sin(J.yaw) * f; J.v.z += -Math.cos(J.yaw) * f; } }, { passive: false });

  // ---------- Mando ----------
  // Los botones llegan por la app (accion); aquí solo los sticks y los gatillos, que van poco a poco.
  const mandos = () => (window.RelicarioRA && window.RelicarioRA.abierto && !document.hasFocus() ? [] : [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter((x) => x && x.connected));
  let latido = 0; function mando(dt) {
    const s = { mx: 0, mz: 0, lx: 0, ly: 0 }, ej = (v) => (Math.abs(v) < 0.16 ? 0 : (Math.sign(v) * (Math.abs(v) - 0.16)) / 0.84); let a = [0, 0, 0, 0], lt = 0, rt = 0, al = false;
    for (const g of mandos()) { const b = [0, 1, 2, 3].map((i) => ej(g.axes[i] || 0)); if (b.some((v) => v)) a = b; lt = Math.max(lt, g.buttons[6] ? g.buttons[6].value : 0); rt = Math.max(rt, g.buttons[7] ? g.buttons[7].value : 0); al = al || g.buttons.some((x) => x.pressed); }
    al = al || a.some((v) => v); if (al) { pon('mando'); J.raton = null; latido += dt; if (latido > 20) { latido = 0; dispatchEvent(new Event('touchstart')); } } // el salvapantallas no cuenta los sticks: se le avisa de que sigues aquí
    if (abierto()) return s;
    if (M.c) { if (M.fin) return s; if (rt || lt) zoom(Math.exp((rt - lt) * dt * 1.7)); if (M.tz > 1.05) { M.tpx = lim(M.tpx + a[0] * dt * 1.7, -1, 1); M.tpy = lim(M.tpy + a[1] * dt * 1.7, -1, 1); } M.ty += a[2] * dt * 3.4; M.tp = lim(M.tp + a[3] * dt * 2.6, -1.1, 1.1); if (a[2]) { const l = Math.round(M.ty / Math.PI) & 1; if (l !== M.lado) { M.lado = l; hints(); } } return s; }
    s.mx = a[0]; s.mz = a[1]; s.lx = a[2]; s.ly = a[3]; if (al && a.some((v) => v)) J.fijo = false; return s;
  }
  // De la app: ¿esta flecha es de la cruceta, o es el stick de andar (que también las manda)?
  const esStick = () => { const m = mandos(); return m.some((g) => Math.hypot(g.axes[0] || 0, g.axes[1] || 0) > 0.3) && !m.some((g) => [12, 13, 14, 15].some((i) => g.buttons[i] && g.buttons[i].pressed)); }, enMando = () => mandos().some((g) => g.buttons.some((b) => b.pressed) || g.axes.some((v) => Math.abs(v) > 0.3));

  // ---------- Cada fotograma ----------
  let ant = 0, len = 0, lentos = 0;
  function paso(dt, t) {
    reloj.value = t; const g = mando(dt);
    if (!M.c) {
      let mx = g.mx + (T_.has('KeyD') ? 1 : 0) - (T_.has('KeyA') ? 1 : 0), mz = g.mz + (T_.has('KeyS') ? 1 : 0) - (T_.has('KeyW') ? 1 : 0); const n = Math.hypot(mx, mz); if (n > 1) { mx /= n; mz /= n; } if (n) { J.viaje = null; J.meta = null; J.mete = false; J.fijo = false; }
      if (g.lx || g.ly) { J.viaje = null; J.meta = null; J.mete = false; const f = J.sel && !J.fijo ? 0.55 : 1; J.tyaw -= Math.sign(g.lx) * Math.abs(g.lx) ** 1.6 * dt * 2.7 * f; J.tpit = lim(J.tpit - Math.sign(g.ly) * Math.abs(g.ly) ** 1.6 * dt * 1.9 * f, -1.2, 1); }
      const V = J.viaje; if (V) {
        V.t = Math.min(1, V.t + dt / V.T); const k = V.t * V.t * V.t * (V.t * (V.t * 6 - 15) + 10), s = k * V.d; let i = 1; while (i < V.n.length - 1 && V.n[i] < s) i++; const a = V.L[i - 1], b = V.L[i], f = V.n[i] > V.n[i - 1] ? (s - V.n[i - 1]) / (V.n[i] - V.n[i - 1]) : 1, ox = J.p.x, oz = J.p.z;
        J.p.x = va(J.p.x, lerp(a[0], b[0], f), 14, dt); J.p.z = va(J.p.z, lerp(a[1], b[1], f), 14, dt); if (V.t >= 1 && Math.hypot(J.p.x - b[0], J.p.z - b[1]) < 0.01) J.viaje = null; anda(Math.hypot(J.p.x - ox, J.p.z - oz)); const kg = ss(0.05, 0.95, V.t); J.yaw = J.tyaw = V.y0 + V.dy * kg; J.pit = J.tpit = lerp(V.p0, V.pit, kg);
        if (!J.viaje && J.fijo && J.sel) sigue(J.sel);
      } else {
        const c = Math.cos(J.yaw), s = Math.sin(J.yaw), vm = 2.1; J.v.x = va(J.v.x, (mx * c + mz * s) * vm, n ? 9 : 7, dt); J.v.z = va(J.v.z, (-mx * s + mz * c) * vm, n ? 9 : 7, dt); const ox = J.p.x, oz = J.p.z;
        if (J.meta) { J.p.x = va(J.p.x, J.meta.x, 5, dt); J.p.z = va(J.p.z, J.meta.z, 5, dt); if (Math.hypot(J.p.x - J.meta.x, J.p.z - J.meta.z) < 0.002) J.meta = null; } else { J.p.x += J.v.x * dt; J.p.z += J.v.z * dt; } piso.choca(J.p); anda(Math.hypot(J.p.x - ox, J.p.z - oz));
        const kv = J.mete ? 6 : 24; J.yaw = va(J.yaw, J.tyaw, kv, dt); J.pit = va(J.pit, J.tpit, kv, dt);
      }
    }
    const on = quieto() ? 0 : Math.sin(J.paso * 4.3) * 0.011 * Math.min(1, Math.hypot(J.v.x, J.v.z) / 1.6); cam.position.set(J.p.x, ALT + on, J.p.z); cam.rotation.set(J.pit, J.yaw, 0); cam.updateMatrixWorld();
    if (!M.c && !J.fijo && !M.pide) { const l = arr && arr.m > 5 ? null : J.viaje ? null : J.ult === 'mando' || !J.raton ? (J.ult === 'mando' || T_.size ? apunta(0, 0) : null) : apunta(J.raton.x, J.raton.y); elige(l); }
    lug.classList.toggle('no', !!M.c && !M.fin); $('ti-mira').style.opacity = M.c || J.ult !== 'mando' || J.fijo ? 0 : 0.65; C.classList.toggle('caja', !!J.sel && !M.c);
    for (const [c, s] of salidas) { const m = c === J.sel && !M.c ? 1 : 0, k = va(s.k, m, m ? 16 : 11, dt); if (Math.abs(k - s.k) > 1e-5) { s.k = k; mueve(c, k * (c.sp ? 0.035 : 0.045)); } if (!m && k < 0.004) { mueve(c, 0); salidas.delete(c); } }
    if (M.c) enMano(dt); cam.getWorldDirection(dirV); ST.cerca(cam.position, dirV, t);
    const X = J.viaje && J.X ? J.X : cercano(); lugar(X); ST.delante(X); ST.paso(dt);
    lluvia(0.05 + 0.3 * ss(8, 0.5, 5.2 - J.p.z));
  }
  function anda(d) { const a = Math.floor(J.paso * 1.37); J.paso += d; if (Math.floor(J.paso * 1.37) !== a) suena('pisa'); }
  function enMano(dt) {
    M.k = quieto() ? (M.fin ? 0 : 1) : lim(M.k + (M.fin ? -dt / 0.42 : dt / 0.55), 0, 1); const e = M.k * M.k * M.k * (M.k * (M.k * 6 - 15) + 10), g = M.G.userData;
    M.yaw = va(M.yaw, M.fin ? 0 : M.ty, 11, dt); M.pit = va(M.pit, M.fin ? 0 : M.tp, 11, dt); M.zoom = va(M.zoom, M.tz, 12, dt); M.px = va(M.px, M.tpx, 12, dt); M.py = va(M.py, M.tpy, 12, dt); if (M.fin && M.yaw > Math.PI * 1.01) { M.yaw -= Math.PI * 2 * Math.round(M.yaw / Math.PI / 2); }
    // Que quepa: por alto o por ancho, dejando sitio al título.
    const H = g.H / 1000, W = g.W / 1000, th = Math.tan((cam.fov * Math.PI) / 360), d = Math.max(H / 0.64 / 2 / th, W / 0.8 / 2 / th / cam.aspect) / M.zoom, alto = 2 * th * d;
    const vx = -M.px * Math.max(0, W / 2 - alto * cam.aspect * 0.32), vy = M.py * Math.max(0, H / 2 - alto * 0.3) + alto * 0.045 / Math.max(1, M.zoom ** 2); const G = M.G; B.set(vx, vy, -d).applyMatrix4(cam.matrixWorld); G.position.lerpVectors(M.m0, B, e); G.position.y += Math.sin(Math.PI * e) * 0.03;
    qa.setFromEuler(new T.Euler(M.pit, M.yaw, 0, 'XYZ')); qb.copy(cam.quaternion).multiply(qa); G.quaternion.copy(M.q0).slerp(qb, e); camM.position.copy(cam.position); camM.quaternion.copy(cam.quaternion); sombraV.material.uniforms.a.value = e;
    if (M.fin && M.k <= 0) { const c = M.c; mano.remove(G); mueve(c, 0); Object.assign(M, { c: null, G: null, fin: 0 }); if (J.sel === c) salidas.set(c, { k: 0.01 }); hints(); rotulo(); }
  }
  function dibuja() { r.clear(); r.render(sc, cam); if (M.c) { r.render(velo, cam); r.clearDepth(); r.render(mano, cam); } }
  function medida() { r.setPixelRatio(nit); r.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.fov = cam.aspect < 1 ? 78 : cam.aspect < 1.5 ? 68 : 60; cam.updateProjectionMatrix(); }
  addEventListener('resize', medida); medida();
  function cuadro(ms) {
    if (parado || !vivo) return; raf = requestAnimationFrame(cuadro); const t = ms / 1000, real = t - ant, dt = Math.min(0.05, real || 0.016); ant = t; paso(dt, t); dibuja();
    // Si el equipo va justo, baja la nitidez él solo.
    if (document.visibilityState === 'visible' && real < 0.5 && !ST.ocupada) { len = lerp(len || real, real, 0.05); if (len > 0.0215) lentos++; else lentos = 0; if (lentos > 50 && nit > 0.7) { nit = Math.max(0.7, nit * 0.85); lentos = 0; len = 0; medida(); } }
  }
  const entra = () => { if (!vivo || !parado) return; parado = false; volumen(o.vol()); duerme(false); T_.clear(); ant = performance.now() / 1000; len = lentos = 0; raf = requestAnimationFrame(cuadro); hints(); };
  const sale = () => { if (parado) return; parado = true; cancelAnimationFrame(raf); T_.clear(); secEl.classList.remove('on'); duerme(true); memo.p = [J.p.x, 0, J.p.z]; memo.yaw = J.yaw; memo.pit = J.pit; memo.tandas = Object.fromEntries(ST.E.map((X) => [X.p, X.quiere])); };
  const api = { entra, sale, accion, tecla, sueltaTecla, esStick, enMando, get parado() { return parado; }, get abierto() { return abierto(); }, get mano() { return !!M.c && !M.fin; }, get lado() { return M.lado; }, get ult() { return J.ult; }, get juego() { const c = M.c || J.sel; return c && c.g; }, get tandas() { const X = cercano(); return X ? X.T.length : 0; },
    repasa: (ids) => { for (const id of ids) { olvida(id); if (M.c && M.c.g.id === id && !M.fin) { const c = M.c; lista(c).then((G) => { if (M.c !== c || M.G === G) return; mano.remove(M.G); G.position.copy(M.G.position); G.quaternion.copy(M.G.quaternion); M.G = G; mano.add(G); }).catch(() => 0); } } ST.repasa(ids); },
    tira() { if (!vivo) return; sale(); vivo = false; removeEventListener('resize', medida); L.tira(); ST.tira(); for (const id of [...listas.keys()]) olvida(id); const s = new Set(); sc.traverse((x) => { if (x.geometry) x.geometry.dispose(); for (const m of [x.material || []].flat()) { for (const k in m) if (m[k] && m[k].isTexture) s.add(m[k]); m.dispose(); } }); for (const t of s) t.dispose(); refl.dispose(); r.dispose(); r.forceContextLoss(); host.remove(); },
    prueba: { r, sc, mano, cam, J, M, ST, BA, L, paso, dibuja, medida, elige, coge, vuelta, deja, aEstante, salta, apunta, lista, viaja, sigue, piso, secs, tanda, T, set parado(v) { parado = v; } } };
  r.compile(sc, cam); avance(2); ST.empieza();
  // Se abre cuando los estantes ya tienen algo dentro; lo demás se va llenando a la vista.
  { const t0 = performance.now(); while (vivo && (ST.listas < 16 || (ST.enteras < 10 && performance.now() - t0 < 5000)) && performance.now() - t0 < 12000) { reloj.value = 0; ST.paso(0.05); ST.cerca(cam.position.set(J.p.x, ALT, J.p.z), cam.getWorldDirection(dirV), performance.now() / 1000); await new Promise((k) => setTimeout(k, 50)); } }
  if (vivo) { reflejo(); medida(); paso(0.016, performance.now() / 1000); dibuja(); const ca = $('ti-carga'); ca.style.opacity = 0; setTimeout(() => ca.remove(), 900); } return api;
}
