// relicario — Hojear el álbum de cartas: sale de donde esté puesto, viene a tus manos, se abre y se pasan sus hojas. Cada carta se saca de
// su funda para verla, y las nuevas de los sobres se meten solas en su hueco.
//  · Se dibuja encima de tu cuarto, con la misma gráfica y la misma cámara, pero con su propia luz: así la del cuarto no se toca.
//  · Las cartas son las del álbum de los sobres, por rareza y, dentro de cada una, por juego; lo que falta deja su hueco con el número.
//  · Cuáles ha visto ya el álbum se guarda en usuario/album-fisico.json.
import * as T from '../vendor/three/three.module.min.js';
import { album, tex, foto, fuentes, pintaCarta, SELLOS, lim, lerp, suave, W, H, D, PW, PH, COL, NOM } from './album.js';
const V3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), va = suave, calmo = () => document.documentElement.classList.contains('reduce-motion'), KIN = { gif: 'anim', art: 'arte', esc: 'escenas', per: 'personajes' }, MAX = 5; // MAX: cartas nuevas que se meten de una en una

// Las cartas, en el orden del álbum y con su número dentro de la rareza.
async function lista(B) {
  const S = window.RelicarioSobres; if (!S || !S.album) return []; await S.ready(); const col = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
  const l = S.album().filter((c) => KIN[c.r]).map((c) => ({ s: c.st === 6 ? 0 : 6 - c.st, key: c.k, t: c.t, g: c.g || '', k: KIN[c.r], url: c.url, vid: c.vid, mia: c.mia })).sort((a, b) => a.s - b.s || col.compare(a.g, b.g) || col.compare(a.t, b.t));
  const n = {}, t = {}; for (const c of l) t[c.s] = (t[c.s] || 0) + 1; for (const c of l) { n[c.s] = (n[c.s] || 0) + 1; c.num = `${String(n[c.s]).padStart(2, '0')}/${t[c.s]}`; } return l;
}

// ui: donde van los textos; cam: la del cuarto; r: la gráfica; ruido(n): sonidos; fin(): ya está otra vez en su sitio.
export function visor({ B, ui, r, cam: camC, lienzo, ruido, pistas, avisa }) {
  const A3 = { activo: false }; let M = null, P = null; // M: lo montado, que sirve para la próxima vez; P: la sesión
  const tit = document.createElement('div'), rz = document.createElement('div'); tit.className = 'su-al-tit'; rz.className = 'su-al-rz'; ui.append(tit, rz);
  const E = { m: '', sel: 0, a: 0, o: 0, gx: 0, gy: 0, rx: 0, ry: 0, vuelta: 0, ocupado: false, carta: null, tit: '' };
  const ALTO = () => 2 * Math.tan((camC.fov / 2) * Math.PI / 180), ZM = 300;

  // ---------- La escena: una vez ----------
  async function prepara() {
    if (M) return M; await fuentes(); const sc = new T.Scene(), cam = new T.PerspectiveCamera(26, 1, 20, 9000), e = new T.Scene(); e.background = new T.Color(0x0b0a0c);
    const L = (w, h, x, y, z, c, k) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); e.add(m); };
    L(5, 1.3, -3.5, 4.5, 2.5, 0xffe3c2, 9); L(0.7, 5, 6, 1, 1.5, 0xf6f2f4, 2.6); L(5, 0.9, -1, 3.4, 6, 0xfff1e0, 4); L(0.5, 3, -6, 0, 3, 0xffc890, 4); L(8, 2, 0, -5, 2, 0x5a3b26, 0.6);
    const au = r.autoClear, tm = r.toneMapping, pm = new T.PMREMGenerator(r); r.autoClear = true; try { sc.environment = pm.fromScene(e, 0.02).texture; } finally { r.autoClear = au; r.toneMapping = tm; pm.dispose(); }
    const foco = new T.SpotLight(0xfff6ee, 5.1, 0, 0.62, 0.85, 0); foco.position.set(-620, 900, 1150); foco.target.position.set(10, -20, 120); foco.castShadow = true; foco.shadow.mapSize.set(2048, 2048); foco.shadow.camera.near = 600; foco.shadow.camera.far = 2600; foco.shadow.bias = -0.0004; foco.shadow.normalBias = 1.2; foco.shadow.radius = 5;
    const lleno = new T.DirectionalLight(0xf3f0f4, 1.5); lleno.position.set(700, 200, 1000); sc.environmentIntensity = 0.85; sc.add(foco, foco.target, lleno);
    const velo = (ro) => { const m = new T.Mesh(new T.PlaneGeometry(9000, 9000), new T.MeshBasicMaterial({ color: 0x060607, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); m.renderOrder = ro; m.visible = false; m.pon = (k) => { m.material.opacity = k; m.visible = k > 0.002; }; sc.add(m); return m; }, v1 = velo(1), v2 = velo(50); v1.position.z = -260;
    // La carta suelta.
    const rect = (w, h, R) => { const s = new T.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + R, -y); s.lineTo(x - R, -y); s.absarc(x - R, -y + R, R, -Math.PI / 2, 0); s.lineTo(x, y - R); s.absarc(x - R, y - R, R, 0, Math.PI / 2); s.lineTo(-x + R, y); s.absarc(-x + R, y - R, R, Math.PI / 2, Math.PI); s.lineTo(-x, -y + R); s.absarc(-x + R, -y + R, R, Math.PI, Math.PI * 1.5); const g = new T.ShapeGeometry(s, 8), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / w + 0.5, u.getY(i) / h + 0.5); return g; };
    const cv = document.createElement('canvas'); cv.width = 900; cv.height = 1260; const ct = new T.CanvasTexture(cv); ct.colorSpace = T.SRGBColorSpace; ct.anisotropy = 16;
    const brillo = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { k: { value: 1 }, g: { value: new T.Vector2() } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 v;uniform float k;uniform vec2 g;vec3 hue(float h){return clamp(abs(fract(h+vec3(0.,.667,.333))*6.-3.)-1.,0.,1.);}
      void main(){float d=v.x*.75+v.y*.65+g.x*1.6-g.y*1.3;float banda=exp(-pow((fract(d*.5+.25)-.5)*6.,2.));float fino=exp(-pow((v.x*.9-v.y*.5+.05+g.x*1.9)*7.,2.));vec3 c=mix(vec3(1.),hue(d*1.1),.75)*banda*.14*k+vec3(1.,.97,.92)*fino*.13;gl_FragColor=vec4(c*smoothstep(0.,.02,min(min(v.x,1.-v.x),min(v.y,1.-v.y))),1.);}` });
    const naipe = new T.Group(), f = new T.Mesh(rect(CW, CH, 3), new T.MeshStandardMaterial({ map: ct, emissiveMap: ct, emissive: 0xffffff, emissiveIntensity: 0.42, roughness: 0.55, envMapIntensity: 0.6 })), b = new T.Mesh(rect(CW, CH, 3), new T.MeshPhysicalMaterial({ map: await tex('dorso', 1), roughness: 0.45, clearcoat: 0.4, clearcoatRoughness: 0.25, envMapIntensity: 0.6 })), h = new T.Mesh(rect(CW, CH, 3), brillo);
    f.position.z = 0.2; f.castShadow = true; b.rotation.y = Math.PI; b.position.z = -0.2; h.position.z = 0.3; h.renderOrder = 61; for (const m of [f, b]) { m.renderOrder = 60; m.material.transparent = true; } naipe.add(f, b, h); naipe.visible = false; sc.add(naipe);
    // El marco de la elegida.
    const c = document.createElement('canvas'); c.width = 695; c.height = 947; const x = c.getContext('2d'); x.strokeStyle = '#fff'; x.lineWidth = 13; x.beginPath(); x.roundRect(9, 9, 677, 929, 42); x.stroke(); const mt = new T.CanvasTexture(c); mt.anisotropy = 8; const marco = new T.Mesh(rect(69.5, 94.7, 5), new T.MeshBasicMaterial({ map: mt, transparent: true, toneMapped: false, depthWrite: false })); marco.renderOrder = 5; marco.visible = false; sc.add(marco);
    const raiz = new T.Group(); sc.add(raiz); return (M = { sc, cam, raiz, v1, v2, naipe, marco, cv, ct, brillo });
  }
  const CW = 63, CH = 88.2;

  // ---------- Animaciones ----------
  const anis = new Set(), anima = (d, f) => new Promise((ok) => { if (calmo()) d = Math.min(d, 0.15); anis.add({ t: 0, d, f, ok }); }), espera = (s) => anima(s, () => {});
  const qa = new T.Quaternion(), qb = new T.Quaternion(), eu = new T.Euler(), m4 = new T.Matrix4(), p0 = V3(), s0 = V3(), q0 = new T.Quaternion(), pz = V3();
  const visible = (n) => { const c = Math.floor(n / 9), A = P.A; return c === 2 * A.k || c === 2 * A.k - 1; };
  function coloca(dt) {
    const { A, c } = P, { cam, raiz, v1, marco } = M, g = va((E.a - 0.3) / 0.7), s = va(E.a / 0.45); cam.aspect = camC.aspect; cam.fov = camC.fov; cam.near = E.a > 0.45 ? 60 : camC.near; cam.far = camC.far; /* el del cuarto cambia con los muebles (hasta 400): vale para encajar en la balda, pero cortaría la carta en la mano */ cam.updateProjectionMatrix();
    const k1 = 1 - Math.exp(-dt * 7); E.gx += (E.rx - E.gx) * k1; E.gy += (E.ry - E.gy) * k1; const gi = E.carta ? 0.1 : E.m === 'abierto' || E.o ? 0.09 : 0.55, dist = Math.max(440 / ALTO(), 540 / (ALTO() * cam.aspect));
    cam.position.set(0, -17, ZM + dist); cam.rotation.set(0, 0, 0); cam.updateMatrixWorld(); camC.updateMatrixWorld();
    // De donde está puesto, visto con la cámara del cuarto, a tus manos. Primero sale hacia delante, entre lo que tiene al lado.
    c.g.updateMatrixWorld(true); m4.copy(cam.matrixWorld).multiply(camC.matrixWorldInverse).multiply(c.M.dentro.matrixWorld); m4.decompose(p0, q0, s0); pz.set(-1, 0, 0).applyQuaternion(q0); const C = A.centro;
    p0.add(V3(C.x, C.y, C.z).multiplyScalar(s0.x).applyQuaternion(q0)).addScaledVector(pz, (W + 40) * s0.x * s); eu.set(lerp(-0.05, -0.1, E.o) - E.gy * gi, lerp(0.3, 0, va(E.o)) + E.gx * gi + E.vuelta, 0); qb.setFromEuler(eu);
    raiz.position.copy(p0).lerp(V3(0, lerp(4, 6, E.o), ZM - 15 * (1 - E.o)), g); raiz.position.y += Math.sin(Math.PI * g) * 12; raiz.quaternion.copy(q0).slerp(qb, g); raiz.scale.setScalar(lerp(s0.x, 1, g)); A.g.position.copy(C).negate();
    v1.pon(0.78 * va((E.a - 0.2) / 0.6)); if (E.carta) cartaPaso(dt);
    const ver = E.m === 'abierto' && !E.ocupado && A.quieto && visible(E.sel); marco.visible = ver; if (ver) { const t = A.enFunda(E.sel, 2.1); raiz.updateMatrixWorld(); marco.position.copy(t.p); A.g.localToWorld(marco.position); marco.quaternion.copy(raiz.quaternion).multiply(t.q); }
  }
  // Carta: t 0 en su funda, 1 en la mano.
  const pMano = V3(), qMano = new T.Quaternion(); let hora = 0;
  function cartaPaso(dt) {
    const C = E.carta, { A, cartas } = P, { cam, raiz, naipe, v2, brillo } = M, t = A.enFunda(C.i, 2.2); raiz.updateMatrixWorld(); qa.copy(raiz.quaternion).multiply(t.q); const p = A.g.localToWorld(t.p.clone()), up = V3(0, 1, 0).applyQuaternion(qa), fr = V3(0, 0, 1).applyQuaternion(qa); hora += dt;
    const d = Math.max(CH / 0.7 / ALTO(), CW / 0.8 / (ALTO() * cam.aspect)); pMano.set(0, cam.position.y + d * 0.028, cam.position.z - d); C.gi += ((C.vuelta ? Math.PI : 0) - C.gi) * (1 - Math.exp(-dt * 8)); const q = calmo() ? 0 : 1, len = Math.sin(hora / 1.4) * 0.05 * q, le2 = Math.cos(hora / 1.9) * 0.035 * q; qMano.setFromEuler(eu.set(-E.gy * 0.5 + le2, E.gx * 0.75 + len + C.gi, 0));
    const a = va(C.t / 0.3), b = va((C.t - 0.2) / 0.8); naipe.position.copy(p).addScaledVector(up, a * 34).addScaledVector(fr, a * 6).lerp(pMano, b); naipe.quaternion.copy(qa).slerp(qMano, b); if (C.entra) naipe.position.y -= Math.pow(1 - C.entra, 3) * 190;
    brillo.uniforms.k.value = [1.5, 1.5, 1.1, 0.8, 0.35, 0.2][cartas[C.i].s]; brillo.uniforms.g.value.set(E.gx * 0.75 + len + C.gi * 0.2, E.gy * 0.5 - le2); v2.position.z = lerp(ZM + 60, cam.position.z - d - 45, va(C.t)); v2.pon(0.66 * b);
  }
  async function dibuja(c) { const im = await foto(c, 900), x = M.cv.getContext('2d'); x.clearRect(0, 0, 900, 1260); pintaCarta(x, c, im, 0, 0, 900); im.close(); M.ct.needsUpdate = true; r.initTexture(M.ct); }

  // ---------- Acciones ----------
  async function con(f) { if (!P || E.ocupado) return; const p = P; E.ocupado = true; textos(); try { await f(); } catch (e) { if (P === p) console.warn('álbum:', e); } if (P !== p) return; E.ocupado = false; textos(); }
  const abre = () => con(async () => { const A = P.A, v = E.vuelta; E.rx = E.ry = 0; await Promise.race([A.cara(0), espera(3)]); E.m = 'abierto'; ruido('tapa'); await anima(1.25, (t) => { E.vuelta = v * (1 - va(t * 2)); E.o = va(t); A.abre(E.o); }); E.o = 1; A.abre(1); ruido('hoja'); E.sel = Math.max(0, P.cartas.slice(0, 9).findIndex((c) => c.mia)); });
  async function cierra1() { const A = P.A, n = A.k; E.rx = E.ry = 0; if (n) { A.ve(0); for (let i = 0; i < Math.min(n, 3); i++) { ruido('hoja'); await espera(0.1); } while (!A.quieto) await espera(0.05); } await anima(1.05, (t) => { E.o = 1 - va(t); A.abre(E.o); }); E.o = 0; A.abre(0); ruido('tapa'); E.m = 'mano'; }
  const cierra = () => con(cierra1);
  const deja = () => con(async () => { ruido('vuela'); E.rx = E.ry = 0; const v = E.vuelta; await anima(1.2, (t) => { E.a = 1 - t; E.vuelta = v * (1 - va(t * 2)); }); ruido('posa'); acaba(); });
  function pasa(d, sel) { const A = P.A, k = A.k + d; if (k < 0 || k > A.N) return; A.ve(k); ruido('hoja'); E.sel = lim(sel !== undefined ? sel : d > 0 ? (k < A.N ? 18 * k : 18 * k - 9) : k > 0 ? 18 * k - 9 : 0, 0, P.cartas.length - 1); if (!visible(E.sel)) E.sel = lim(18 * k - 9, 0, P.cartas.length - 1); textos(); }
  function aRareza(s) { const i = P.cartas.findIndex((c) => c.s === s); if (i < 0) return; if (P.A.ve(Math.floor(i / 9 + 1) >> 1)) ruido('hoja'); E.sel = i; textos(); }
  function rareza(d) { const s = P.cartas[E.sel].s; let q = s + d; while (q >= 0 && q < 6 && !P.cartas.some((c) => c.s === q)) q += d; if (q >= 0 && q < 6) aRareza(q); }
  function mueve(dx, dy) {
    const { A, cartas } = P, c = Math.floor(E.sel / 9), i = E.sel % 9, co = i % 3 + (c % 2 ? 0 : 3) + dx, fi = Math.floor(i / 3) + dy; if (fi < 0 || fi > 2) return; // columnas 0-2, página izquierda; 3-5, derecha
    if (co < 0 || (co < 3 && A.k === 0)) { if (A.k > 0) pasa(-1, 18 * (A.k - 1) + fi * 3 + 2); return; } if (co > 5 || (co > 2 && A.k === A.N)) { if (A.k < A.N) pasa(1, 18 * (A.k + 1) - 9 + fi * 3); return; }
    const n = (co < 3 ? 18 * A.k - 9 + co : 18 * A.k + co - 3) + fi * 3; if (n >= 0 && n < cartas.length) { E.sel = n; ruido('paso'); textos(); }
  }
  const saca = () => { const c = P.cartas[E.sel], A = P.A; if (!c.mia || c.fuera || !visible(E.sel)) return ruido('paso'); return con(async () => { await dibuja(c); while (!A.quieto) await espera(0.05); E.rx = E.ry = 0; E.carta = { i: E.sel, t: 0, gi: 0, vuelta: false }; M.naipe.visible = true; c.fuera = true; A.repinta(E.sel); ruido('funda'); await anima(0.85, (t) => { E.carta.t = t; }); E.m = 'carta'; }); };
  async function mete() { const c = E.carta; c.vuelta = false; E.rx = E.ry = 0; ruido('vuela'); await anima(0.8, (t) => { c.t = 1 - t; if (t > 0.72 && !c.ya) { c.ya = 1; ruido('funda'); } }); P.cartas[c.i].fuera = false; P.A.repinta(c.i); M.naipe.visible = false; E.carta = null; M.v2.pon(0); }
  const guarda = () => con(async () => { await mete(); E.m = 'abierto'; });
  // Las de los últimos sobres: el álbum busca solo su hueco.
  const nuevas = () => con(async () => {
    const { A, cartas } = P, l = P.nuevas.splice(0), una = l.slice(0, MAX); for (const i of l.slice(MAX)) { cartas[i].fuera = false; A.repinta(i); } apunta();
    for (const i of una) { const c = cartas[i], ca = Math.floor(i / 9); await dibuja(c); E.sel = i; E.tit = 'nueva'; E.carta = { i, t: 1, gi: Math.PI, vuelta: true, entra: 0.001 }; M.naipe.visible = true; textos(); ruido('vuela'); await anima(0.6, (t) => { E.carta.entra = Math.max(0.001, t); }); E.carta.vuelta = false; ruido('nueva'); await espera(1.4);
      if (A.ve((ca + 1) >> 1)) ruido('hoja'); while (!A.quieto) await espera(0.05); await Promise.race([A.cara(ca), espera(4)]); await mete(); E.tit = ''; ruido('encaja'); await espera(0.5); }
    if (l.length > MAX) { const b = document.createElement('b'); b.textContent = l.length - MAX === 1 ? 'La otra nueva ya está también en su sitio' : `Las otras ${l.length - MAX} nuevas ya están también en su sitio`; tit.replaceChildren(b); await espera(2); }
  });
  const apunta = () => B.store.set('album-fisico', { v: 1, k: P.cartas.filter((c) => c.mia && !c.fuera0).map((c) => c.key) });
  const sello = () => { const n = (P.sello.v() + 1) % SELLOS.length; P.sello.pon(n); P.A.pinta(n); textos(); };

  // ---------- Textos y botones ----------
  function textos() {
    if (!P) return; const c = P.cartas[E.sel], dentro = E.m === 'abierto' || E.m === 'carta' || E.carta, el = (t, x, k) => { const e = document.createElement(t); if (k) e.style.color = k; e.textContent = x; return e; };
    if (!dentro) { tit.replaceChildren(el('b', 'Álbum de cartas'), el('span', P.nuevas.length ? `${P.nuevas.length} ${P.nuevas.length === 1 ? 'carta nueva' : 'cartas nuevas'} por meter` : `${P.tengo} de ${P.cartas.length} cartas`)); rz.replaceChildren(); }
    else {
      const l = P.cartas.filter((x) => x.s === c.s), n = l.filter((x) => x.mia).length, falta = !c.mia || (c.fuera && P.nuevas.includes(E.sel)); rz.replaceChildren(el('i', c.s ? '★'.repeat(6 - c.s) : '♛', COL[c.s]), ` ${NOM[c.s]} · ${n} de ${l.length}`);
      tit.replaceChildren(...(falta ? [el('b', c.mia ? '¡Nueva, por meter!' : 'Te falta'), el('span', `La ${+c.num.split('/')[0]} de ${NOM[c.s].toLowerCase()}`)] : [...(E.tit ? [el('em', '¡Nueva!')] : []), el('b', c.t), el('span', c.g)]));
    }
    pistas();
  }
  A3.pistas = () => {
    if (!P || E.ocupado) return []; if (E.m === 'mano') return [['A', 'Abrirlo'], ['X', `Letras: ${SELLOS[(P.sello.v() + 1) % SELLOS.length][1].toLowerCase()}`], ['B', 'A su sitio']]; if (E.m === 'carta') return [['A', 'Darle la vuelta'], ['B', 'A su funda']];
    return [['LB RB', 'Hoja'], ['LT RT', 'Rareza'], ['A', 'Sacarla'], ...(P.nuevas.length ? [['Y', P.nuevas.length === 1 ? 'Meter la nueva' : `Meter las ${P.nuevas.length} nuevas`]] : []), ['B', 'Cerrarlo']];
  };
  const gira = () => { E.carta.vuelta = !E.carta.vuelta; ruido('vuela'); };
  A3.accion = (a) => {
    if (!P || E.ocupado) return; const m = E.m; if (a === 'ok') ({ mano: abre, abierto: saca, carta: gira })[m]?.(); else if (a === 'no') ({ mano: deja, abierto: cierra, carta: guarda })[m]?.(); else if (a === 'x' && m === 'mano') sello(); else if (a === 'y' && m === 'abierto' && P.nuevas.length) nuevas();
    else if (m === 'abierto') ({ lb: () => pasa(-1), rb: () => pasa(1), lt: () => rareza(-1), rt: () => rareza(1), der: () => mueve(1, 0), izq: () => mueve(-1, 0), arr: () => mueve(0, -1), aba: () => mueve(0, 1) })[a]?.();
  };
  // Ratón y dedo: mover inclina; arrastrar gira el álbum cerrado o pasa la hoja; un clic en una carta la saca; en una lengüeta, a esa rareza.
  const ray = new T.Raycaster(), pt = new T.Vector2(); let ab = null, rued = 0;
  const donde = (e) => { const q = lienzo.getBoundingClientRect(); return [(e.clientX - q.left) / q.width, (e.clientY - q.top) / q.height]; };
  function toca(e) { const [x, y] = donde(e), { A } = P; pt.set(x * 2 - 1, 1 - y * 2); ray.setFromCamera(pt, M.cam); const h = ray.intersectObjects(A.hojas.flatMap((o) => [...o.caras.filter((m) => m.visible), ...(o.lengua ? [o.lengua] : [])]), false)[0]; if (!h) return null; if (h.object.userData.s !== undefined) return { s: h.object.userData.s }; const c = h.object.userData.cara, u = h.uv.x * PW - (c % 2 ? 6 : 14), v = (1 - h.uv.y) * PH - 6; return { n: c * 9 + lim(Math.floor(v / 96), 0, 2) * 3 + lim(Math.floor(u / 68), 0, 2) }; }
  A3.raton = (t, e) => {
    if (!P) return; if (t === 'wheel') { e.preventDefault(); const y = performance.now(); if (E.m !== 'abierto' || E.ocupado || y - rued < 260 || Math.abs(e.deltaY) < 4) return; rued = y; pasa(e.deltaY > 0 ? 1 : -1); return; }
    if (t === 'contextmenu') { e.preventDefault(); A3.accion('no'); return; } if (t === 'pointerdown') { if (e.button) return; ab = { x: e.clientX, y: e.clientY, mx: 0, v: E.vuelta }; lienzo.setPointerCapture(e.pointerId); return; } if (t === 'pointercancel') { ab = null; return; }
    const w = lienzo.clientWidth; if (t === 'pointermove') {
      const [x, y] = donde(e); E.rx = (x * 2 - 1) * (E.m === 'mano' && ab ? 0.3 : 1); E.ry = 1 - y * 2;
      if (ab) { const dx = e.clientX - ab.x; ab.mx = Math.max(ab.mx, Math.abs(dx), Math.abs(e.clientY - ab.y)); if (E.m === 'mano' && !E.ocupado && ab.mx > 6) E.vuelta = ab.v + (dx / w) * 7; if (E.m === 'abierto' && !E.ocupado && Math.abs(dx) > w * 0.07) { pasa(dx < 0 ? 1 : -1); ab = null; } return; }
      if (E.m === 'abierto' && !E.ocupado && P.A.quieto) { const q = toca(e); lienzo.style.cursor = q ? 'pointer' : ''; if (q && q.n !== undefined && q.n !== E.sel && visible(q.n) && P.cartas[q.n]) { E.sel = q.n; textos(); } } else lienzo.style.cursor = E.m === 'mano' && !E.ocupado ? 'pointer' : ''; return;
    }
    if (t === 'pointerup') { const a = ab; ab = null; if (!a || a.mx > 8 || E.ocupado) return; if (E.m !== 'abierto') return A3.accion('ok'); const q = toca(e); if (!q) return; if (q.s !== undefined) return aRareza(q.s); if (visible(q.n) && P.cartas[q.n]) { E.sel = q.n; textos(); saca(); } }
  };
  let mando = false; function stick(dt) { const s = window.Input && Input.rightStick ? Input.rightStick() : null; if (!s) return; const l = Math.hypot(s.x, s.y); if (l > 0.14) { mando = true; if (E.m === 'mano') E.vuelta += s.x * dt * 3; else E.rx = s.x; E.ry = -s.y; } else if (mando) { mando = false; E.rx = E.ry = 0; } }

  // ---------- Empezar y acabar ----------
  // c: la cosa puesta; sello: { v(), pon(n) }; fin(): al volver a su sitio.
  A3.abre = async (c, sello0, fin) => {
    if (P || A3.trae) return false; A3.trae = true; const aviso = setTimeout(() => avisa('Cogiendo el álbum…'), 700); try {
      const [cartas, visto] = await Promise.all([lista(B), B.store.get('album-fisico').catch(() => null)]); if (!A3.trae) return false; if (!cartas.length) { avisa('Aún no hay cartas en tus carpetas de Arte, Escenas, Personajes o Animadas'); return false; }
      await prepara(); const ya = visto && Array.isArray(visto.k) ? new Set(visto.k) : null, A = await album(cartas, r); if (!A3.trae) { A.tira(); return false; }
      P = { c, cartas, A, sello: sello0, fin, tengo: cartas.filter((q) => q.mia).length, nuevas: ya ? cartas.map((q, i) => (q.mia && !ya.has(q.key) ? i : -1)).filter((i) => i >= 0) : [] }; for (const i of P.nuevas) cartas[i].fuera = true; if (!ya) apunta();
      A.pinta(sello0.v()); M.raiz.add(A.g); A.paso(0.001); A.aligera(); Object.assign(E, { m: 'mano', sel: 0, a: 0, o: 0, gx: 0, gy: 0, rx: 0, ry: 0, vuelta: 0, ocupado: false, carta: null, tit: '' }); coloca(0.001); if (r.compileAsync) await conTono(() => r.compileAsync(M.sc, M.cam)).catch(() => null); if (!A3.trae) { suelta1(); return false; }
    } finally { clearTimeout(aviso); A3.trae = false; }
    A3.activo = true; c.fuera2 = true; c.g.visible = false; ui.dataset.album = 1; con(async () => { ruido('vuela'); await anima(1.4, (t) => { E.a = t; }); ruido('posa'); }); return true;
  };
  const conTono = (f) => { const t = r.toneMapping; r.toneMapping = T.NeutralToneMapping; try { return f(); } finally { r.toneMapping = t; } };
  function suelta1() { if (!P) return; const p = P; P = null; A3.activo = false; anis.clear(); ab = null; M.raiz.remove(p.A.g); p.A.tira(); M.naipe.visible = M.marco.visible = false; M.v1.pon(0); M.v2.pon(0); p.c.fuera2 = false; if (p.c.g) p.c.g.visible = true; delete ui.dataset.album; lienzo.style.cursor = ''; return p; }
  function acaba() { const p = suelta1(); if (p && p.fin) p.fin(); }
  A3.corta = () => { A3.trae = false; suelta1(); };
  // Mientras sale o vuelve, el cuarto se dibuja cada vez y el álbum se mete entre lo que tiene al lado.
  Object.defineProperty(A3, 'vuela', { get: () => A3.activo && E.a < 1 });
  A3.paso = (dt) => { if (!A3.activo) return; stick(dt); for (const a of [...anis]) { a.t = Math.min(1, a.t + dt / a.d); a.f(a.t); if (!P) return; if (a.t >= 1) { anis.delete(a); a.ok(); } } const { A } = P; A.paso(dt); A.aligera(); if (E.a === 1 && A.quieto) A.pide(A.k); };
  A3.pinta = (dt) => {
    if (!A3.activo) return; P.c.g.visible = false; coloca(dt); const au = r.autoClear, ss = r.shadowMap.needsUpdate; r.autoClear = false; if (E.a > 0.45) r.clearDepth(); r.shadowMap.needsUpdate = true; conTono(() => r.render(M.sc, M.cam)); r.autoClear = au; r.shadowMap.needsUpdate = ss;
  };
  A3.usaY = () => !!P && (E.ocupado || P.nuevas.length > 0);
  A3._test = { E, get P() { return P; }, get M() { return M; } }; return A3;
}
