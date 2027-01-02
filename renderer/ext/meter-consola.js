// relicario 3.6.0 — «Meter en la consola»: desde la caja abierta de tu estantería (estanteria3d.js) el juego viaja a su consola,
// entra, se enciende la tele (o la pantalla de la portátil), suena su arranque y se abre tu emulador de verdad,
// en la propia tele o portátil (3.7.0, juego-escena.js), a pantalla completa o en su ventana (3.6.1).
//  · Todo depende de un solo reloj (S.t): por eso se puede acelerar con A y deshacer con B.
//  · Arranque: Relicario-datos/sonidos/<consola>/arranque.mp4 (o .webm). Sin vídeo, suena su arranque.mp3 con la pantalla de título.
//  · Ajustes → Pantalla y tema → «Meter en la consola» lo quita. Sin modelo de la consola, solo sale «Jugar».
// Usa el mismo dibujante (WebGL) que la estantería, así la caja no desaparece en ningún momento.
(() => {
  const B = window.Boxshelf, api = window.boxshelf; if (!B) return;
  const lim = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k, tr = (a, b, x) => lim((x - a) / (b - a), 0, 1), ss = (a, b, x) => { x = tr(a, b, x); return x * x * (3 - 2 * x); };
  const suave = (a, b, x) => { x = tr(a, b, x); return x * x * x * (x * (x * 6 - 15) + 10); };
  const quieto = () => document.documentElement.classList.contains('reduce-motion');
  const ui = () => (B.config && B.config.ui) || {};
  const PLAT = { n3ds: '3ds', megadrive: 'md' }, con = (g) => PLAT[g.platform] || g.platform;
  const activa = () => ui().meterConsola !== false;
  const puede = (g) => !!(g && activa() && window.RelicarioConsolas && RelicarioConsolas.hay(g.platform));

  // ---------- Ruiditos hechos aquí mismo (sin archivos): plástico, clics, tapa, disco y la tele ----------
  let c = null, ruido = null, sal = null;
  function audio() {
    if (!c) { c = new AudioContext(); sal = c.createGain(); sal.connect(c.destination); ruido = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = ruido.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    if (c.state === 'suspended') c.resume(); sal.gain.value = Math.min(1.4, volumen() * 2);
  }
  const volumen = () => (ui().volume ?? 0.5) * ((window.Theme && Theme.json && Theme.json.soundVolume) ?? 0.6) * 1.6;
  function raf(v, f, d, { f2 = f, q = 1, en = 0, sube = 0.002 } = {}) {
    const t = c.currentTime + en, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = ruido; s.loop = true; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + sube); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(b).connect(g).connect(sal); s.start(t, Math.random()); s.stop(t + d + 0.05);
  }
  function tono(v, f, f2, d, en = 0, tipo = 'sine') { const t = c.currentTime + en, o = c.createOscillator(), g = c.createGain(); o.type = tipo; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(sal); o.start(t); o.stop(t + d + 0.02); }
  const RUIDO = {
    luces() { raf(0.2, 1900, 0.03, { q: 2 }); raf(0.12, 1200, 0.03, { q: 2, en: 0.06 }); },
    abre() { raf(0.14, 1800, 0.05, { q: 1.5 }); raf(0.06, 900, 0.3, { f2: 500, en: 0.04, sube: 0.05 }); },
    vuela() { raf(0.05, 500, 0.6, { f2: 1300, q: 0.8, sube: 0.3 }); },
    toca() { raf(0.18, 1500, 0.045, { q: 1.4 }); tono(0.1, 260, 150, 0.06); },
    encaja() { raf(0.5, 1100, 0.07, { q: 0.9 }); raf(0.3, 2900, 0.03, { q: 2, en: 0.018 }); tono(0.42, 165, 62, 0.14); },
    clip() { raf(0.3, 2400, 0.035, { q: 1.6 }); raf(0.2, 3600, 0.02, { q: 2, en: 0.03 }); tono(0.12, 420, 210, 0.05); },
    posa() { raf(0.12, 3200, 0.03, { q: 3 }); tono(0.08, 420, 240, 0.05); },
    tapa() { raf(0.36, 1300, 0.06, { q: 1.2 }); raf(0.2, 2600, 0.03, { q: 2, en: 0.025 }); tono(0.25, 190, 85, 0.1); },
    clic() { raf(0.3, 2300, 0.022, { q: 2 }); raf(0.2, 1500, 0.025, { q: 2, en: 0.05 }); },
    motor() { raf(0.05, 420, 0.7, { f2: 520, q: 4, sube: 0.06 }); tono(0.03, 118, 132, 0.66, 0, 'triangle'); raf(0.14, 1500, 0.03, { en: 0.68, q: 1.5 }); },
    traga() { raf(0.05, 520, 0.8, { f2: 340, q: 4, sube: 0.08 }); tono(0.03, 140, 96, 0.76, 0, 'triangle'); raf(0.12, 900, 0.05, { en: 0.78 }); },
    gira() { raf(0.035, 300, 2.6, { f2: 1500, q: 3, sube: 1.2 }); tono(0.012, 90, 340, 2.4, 0, 'triangle'); },
    tele() { tono(0.35, 95, 42, 0.28); raf(0.14, 5200, 0.7, { f2: 7500, q: 0.6, sube: 0.03 }); tono(0.008, 7800, 7800, 1.4); },
    // El tocadiscos: el vinilo roza el cartón al salir y al entrar, la funda se apoya, el disco se posa en la goma y la aguja cae en el surco.
    saca() { raf(0.2, 1500, 0.62, { f2: 3400, q: 0.7, sube: 0.2 }); raf(0.1, 5200, 0.5, { f2: 7000, q: 0.8, en: 0.05, sube: 0.25 }); for (let i = 0; i < 7; i++) raf(0.055 + Math.random() * 0.05, 1800 + Math.random() * 1600, 0.03, { q: 1.5, en: 0.08 + i * 0.075 }); raf(0.09, 700, 0.07, { en: 0.58, sube: 0.01 }); },
    mete() { raf(0.18, 3200, 0.45, { f2: 1200, q: 0.7, sube: 0.12 }); raf(0.16, 620, 0.06, { en: 0.42 }); tono(0.12, 150, 80, 0.08, 0.42); },
    carton() { raf(0.13, 900, 0.05, { q: 0.8 }); tono(0.12, 170, 95, 0.07); },
    disco() { tono(0.2, 120, 58, 0.13); raf(0.14, 480, 0.09, { q: 0.7 }); raf(0.04, 2400, 0.05, { q: 1.2, en: 0.015 }); },
    aguja() {
      tono(0.34, 82, 44, 0.16); raf(0.3, 1500, 0.028, { q: 0.8 }); raf(0.2, 3400, 0.02, { q: 1.4, en: 0.045 }); tono(0.13, 68, 46, 0.12, 0.1); raf(0.09, 2100, 0.16, { f2: 3300, q: 1.1, en: 0.06, sube: 0.03 }); // el golpe, el bote y el arañazo
      raf(0.035, 4200, 5.5, { q: 0.35, en: 0.08, sube: 0.12 }); for (let i = 0; i < 46; i++) { const e = 0.2 + 5 * Math.pow(Math.random(), 1.5); raf((0.07 + 0.17 * Math.random() ** 3) * (1 - e / 7), 1700 + Math.random() * 3800, 0.006 + Math.random() * 0.008, { q: 1.6, en: e }); } // y el surco vacío, que cruje
    },
    apaga() { tono(0.22, 120, 45, 0.18); raf(0.1, 6000, 0.25, { f2: 900, q: 0.8 }); },
  };
  const suena = (n) => { if (ui().sounds === false) return; try { audio(); RUIDO[n](); } catch (e) { /* sin sonido */ } };

  // ---------- El rincón: mueble, pared, lámpara y teles ----------
  const CX = 90, ANTES = 1.15; // ANTES: lo que tarda en apagarse la estantería y encenderse el cuarto (tiempo negativo del reloj)
  let T = null, H = null, montando = null, Loader = null;
  function habitacion(V) {
    return montando || (montando = (async () => {
      T = V.T; RelicarioConsolas.usa(T); const base = new URL('vendor/three/', document.baseURI).href; ({ GLTFLoader: Loader } = await import(base + 'GLTFLoader.js'));
      const dir = new URL('consolas3d/', document.baseURI).href, sc = new T.Scene(), mundo = new T.Group(); sc.add(mundo); sc.environment = V.sc.environment; sc.environmentIntensity = 0.2;
      const t = (n, col) => new Promise((ok) => { new T.TextureLoader().load(`${dir}mesa-${n}.webp`, (x) => { x.wrapS = x.wrapT = T.RepeatWrapping; x.repeat.set(1 / 900, 1 / 900); x.anisotropy = 8; if (col) x.colorSpace = T.SRGBColorSpace; ok(x); }, undefined, () => ok(null)); });
      const [d, ru, no] = await Promise.all([t('d', 1), t('r'), t('n')]);
      const m = new T.MeshStandardMaterial({ map: d, roughnessMap: ru, normalMap: no, normalScale: new T.Vector2(0.5, 0.5), color: 0x6e5444, roughness: 0.9 });
      // Tablero con el canto redondeado.
      const s = new T.Shape(); s.moveTo(-620, -34); s.lineTo(268, -34); s.absarc(262, -26, 8, -Math.PI / 2, 0); s.lineTo(270, -8); s.absarc(262, -8, 8, 0, Math.PI / 2); s.lineTo(-620, 0); s.closePath();
      const g = new T.ExtrudeGeometry(s, { depth: 3600, bevelEnabled: false, curveSegments: 8 }); g.rotateY(-Math.PI / 2); g.translate(1800, 0, 0); const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i), p.getZ(i) + p.getY(i));
      const mesa = new T.Mesh(g, m); mesa.receiveShadow = true; const bajo = new T.Mesh(new T.BoxGeometry(3600, 500, 640), new T.MeshStandardMaterial({ map: d && d.clone(), color: 0x3a2c24, roughness: 0.7 })); if (d) bajo.material.map.repeat.set(4, 0.55); bajo.position.set(0, -284, -80); mundo.add(mesa, bajo);
      const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d'), im = x.createImageData(N, N); for (let i = 0; i < N * N; i++) { const v = 120 + Math.random() * 24; im.data.set([v, v, v, 255], i * 4); } x.putImageData(im, 0, 0); x.filter = 'blur(1px)'; x.drawImage(cv, 0, 0);
      const bm = new T.CanvasTexture(cv); bm.wrapS = bm.wrapT = T.RepeatWrapping; bm.repeat.set(16, 9); const pared = new T.Mesh(new T.PlaneGeometry(5000, 2600), new T.MeshStandardMaterial({ color: 0x3f4a55, roughness: 0.95, bumpMap: bm, bumpScale: 1.2 })); pared.position.set(0, 700, -590); pared.receiveShadow = true; mundo.add(pared);
      const lamp = new T.SpotLight(0xffdfbf, 8.5, 0, 0.8, 0.95, 0); lamp.position.set(-520, 1250, 820); lamp.target.position.set(130, 20, -20); lamp.castShadow = true; lamp.shadow.mapSize.set(2048, 2048); lamp.shadow.camera.near = 500; lamp.shadow.camera.far = 2600; lamp.shadow.bias = -0.0004; lamp.shadow.normalBias = 0.8; lamp.shadow.radius = 9;
      const pie = new T.PointLight(0xff9a4a, 260000, 1500, 2); pie.position.set(-700, 480, -440); const frio = new T.DirectionalLight(0xa9bcff, 0.7); frio.position.set(700, 500, 500); const brillo = new T.PointLight(0xffffff, 0, 1600, 1.6); sc.add(lamp, lamp.target, pie, frio, brillo);
      const tubo = await teleTubo(dir), plana = telePlana(); for (const q of [tubo, plana]) { q.R.position.x = CX; mundo.add(q.R); q.R.updateMatrixWorld(true); q.donde = q.centro.clone().add(q.R.position); q.dir = new T.Vector3(0, 0, 1); } tubo.id = 'tubo'; plana.id = 'plana'; plana.plana = true;
      // Cables de vídeo de la tele de tubo.
      const cables = new T.Group(); mundo.add(cables);
      [[0xd9a81c, 57], [0xd8d8d6, 75], [0xb3221c, 93]].forEach(([col, cx], i) => {
        const z = -128, y = 56, v = (a, b, e) => new T.Vector3(a, b, e), cl = new T.Mesh(new T.CylinderGeometry(4.6, 5.2, 20, 24), new T.MeshStandardMaterial({ color: col, roughness: 0.45 })); cl.rotation.x = Math.PI / 2; cl.position.set(CX + cx, y, z + 10);
        const cu = new T.CatmullRomCurve3([v(CX + cx, y, z + 18), v(CX + cx + 1, y - 6, z + 34), v(CX + cx + 4, 14, z + 42), v(CX + cx - 2 + i * 3, 3, z + 40), v(CX + 48 - i * 5, 3 + i, -86 + i * 3), v(CX + 24 - i * 5, 12, -74), v(CX + 20, 22, -52)]);
        const ca = new T.Mesh(new T.TubeGeometry(cu, 80, 2, 10), new T.MeshStandardMaterial({ color: 0x141518, roughness: 0.5 })); for (const q of [cl, ca]) { q.castShadow = q.receiveShadow = true; cables.add(q); }
      });
      // Velo negro entre el fondo y la caja: la estantería se apaga y el cuarto se enciende alrededor de ella.
      const velo = new T.Scene(), vm = new T.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false }), vq = new T.Mesh(new T.PlaneGeometry(2, 2), vm); vq.frustumCulled = false; velo.add(vq);
      return (H = { V, ponTele, teles: new Map(), elegida: null, C: null, sc, mundo, fijo: [mesa, bajo, pared], cam: new T.PerspectiveCamera(26, 16 / 9, 20, 9000), lamp, pie, frio, brillo, tubo, plana, cables, velo, vm, vc: new T.OrthographicCamera(-1, 1, 1, -1, -1, 1), cons: new Map() });
    })().catch((e) => { montando = null; throw e; }));
  }
  async function teleTubo(dir) {
    const L = new Loader(); L.register((p) => { p.textureLoader = new T.TextureLoader(p.options.manager); return { name: 'RELICARIO_texturas' }; });
    const sc = (await L.parseAsync(await fetch(dir + 'tele.glb').then((r) => r.arrayBuffer()), '')).scene, R = new T.Group(), M = new T.Group(), e = 1068; M.add(sc); R.add(M); M.scale.setScalar(e); M.rotation.y = Math.PI; M.position.set(0, 0, -36.388 * e); R.updateMatrixWorld(true);
    let pan; sc.traverse((o) => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; if (o.name === 'm3') pan = o; }); const q = RelicarioConsolas.pantalla(pan, 'tubo');
    const cr = new T.Mesh(pan.geometry, new T.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.16, transparent: true, blending: T.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 })); pan.parent.add(cr); cr.position.copy(pan.position); cr.quaternion.copy(pan.quaternion); cr.scale.copy(pan.scale); cr.renderOrder = 2;
    R.position.z = -335; return { ...q, R, cristal: cr.material, cubre: 0.925 };
  }
  function telePlana() {
    const R = new T.Group(), W = 640, A = 360, neg = new T.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.28, metalness: 0.2 }), gris = new T.MeshStandardMaterial({ color: 0x15161a, roughness: 0.5 }), pon = (g, m, x, y, z) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; R.add(o); return o; };
    pon(new T.BoxGeometry(W + 26, A + 30, 22), neg, 0, 262, -8); pon(new T.BoxGeometry(W * 0.62, A * 0.6, 34), gris, 0, 250, -34); pon(new T.BoxGeometry(90, 70, 16), gris, 0, 40, -16); const b = pon(new T.CylinderGeometry(1, 1, 8, 64), neg, 0, 4, -6); b.scale.set(170, 1, 95);
    const pan = pon(new T.PlaneGeometry(W, A), neg, 0, 266, 3.4), l = pon(new T.BoxGeometry(5, 1.4, 1), new T.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2a1a, emissiveIntensity: 1 }), W / 2 - 20, 78, 3.4); R.updateMatrixWorld(true); const q = RelicarioConsolas.pantalla(pan, 'plana');
    R.position.z = -250; return { ...q, R, led: l, cubre: 1 };
  }
  async function consola(V, n) {
    const l = H.cons; let p = l.get(n); if (p) { l.delete(n); l.set(n, p); return p; }
    p = RelicarioConsolas.carga(T, Loader, n).then(async (C) => { C.R.visible = false; H.mundo.add(C.R); C.K = guion(C); return C; }); l.set(n, p); p.catch(() => l.delete(n));
    while (l.size > 3) { const [k, v] = l.entries().next().value; l.delete(k); v.then((C) => { H.mundo.remove(C.R); C.R.traverse((o) => { if (!o.isMesh) return; o.geometry.dispose(); for (const m of [].concat(o.material)) { for (const q in m) if (m[q] && m[q].isTexture) m[q].dispose(); m.dispose(); } }); }).catch(() => {}); }
    return p;
  }
  // Los tiempos de cada mecanismo, en segundos desde que el juego sale volando.
  function guion(C) {
    const K = { ini: [0, 0.75], vuela: [0.1, 1.15], vuelve: [0.45, 1.75], mete: [1.25, 1.78] };
    if (C.tipo === 'mano') { K.golpe = K.mete[1] - 0.02; K.cierra = [1.85, 2.1]; K.giro = [2.05, 2.95]; K.abre = [2.6, 3.35]; K.pow = C.concha ? 3.3 : 2.95; }
    else if (C.tapa) { K.mete = [1.25, 1.95]; K.golpe = 1.92; K.cierra = [2.1, 2.6]; K.pow = 2.95; }
    else if (C.abre1 === 'bandeja') { K.mete = [1.3, 1.9]; K.golpe = 1.88; K.cierra = [2.05, 2.75]; K.pow = 3.0; }
    else if (C.traga) { K.mete = [1.3, 2.2]; K.golpe = 2.2; K.pow = 2.65; }
    else if (C.abre1 === 'puerta') { K.mete = [1.25, 1.8]; K.golpe = 1.78; K.hunde = [1.95, 2.08]; K.cierra = [2.25, 2.65]; K.pow = 2.95; }
    else { K.golpe = K.mete[1] - 0.02; K.pow = 2.35; }
    K.tv = K.pow + 0.25; K.cam = [K.pow + 0.1, K.pow + 2.1]; K.fin = K.pow + 2.2; return K;
  }

  // ---------- Lo que sale en la pantalla ----------
  const foto = (g) => { const l = B.artOf(g), de = (t) => { const a = l.find((x) => x.type === t && !/\.(mp4|webm)$/i.test(x.src)); return a && a.src; }; const u = de('title_screen') || de('screenshot') || (g.screenshots || [])[0]; return { u: u || de('fanart') || g.cover || '', cap: !!u }; }; // cap: es una captura, no una carátula
  async function textura(g) {
    const cv = document.createElement('canvas'); let b = null; const { u, cap } = foto(g); try { if (u) b = await createImageBitmap(await (await fetch(u)).blob()); } catch (e) { /* sin imagen */ }
    if (b) { const k = Math.min(1, 1280 / Math.max(b.width, b.height)); cv.width = Math.max(1, Math.round(b.width * k)); cv.height = Math.max(1, Math.round(b.height * k)); const x = cv.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, cv.width, cv.height); b.close(); } else { cv.width = 320; cv.height = 240; }
    const t = new T.CanvasTexture(cv); t.generateMipmaps = false; t.minFilter = T.LinearFilter;
    // Color medio, para la luz que echa la pantalla en el cuarto.
    const m = document.createElement('canvas'); m.width = m.height = 1; const x = m.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0, 1, 1); return { t, cap: cap || !b, ima: cv.width / cv.height, col: [...x.getImageData(0, 0, 1, 1).data].slice(0, 3) };
  }
  // Portátiles: si la imagen no es una captura con la forma de su pantalla (una carátula, por ejemplo), se ve entera sobre ella misma
  // desenfocada, sin franjas negras. En las de dos pantallas, la de abajo se queda con el desenfoque.
  function encaja(C, tx) {
    const P = C.pantallas; if (!P) return tx; const a = P[0].U.asp.value, dos = P.length === 2, r = tx.ima / (dos ? a / 2 : a); if (tx.cap && ((r > 0.9 && r < 1.13) || (C.n === 'nds' && tx.ima > 2.4))) return tx;
    const im = tx.t.image, W = 960, H = Math.round(W / a), cv = document.createElement('canvas'); cv.width = W; cv.height = dos ? H * 2 : H; const x = cv.getContext('2d'); x.imageSmoothingQuality = 'high';
    const pinta = (y, k, filtro) => { const w = im.width * k, h = im.height * k; x.save(); x.beginPath(); x.rect(0, y, W, H); x.clip(); x.filter = filtro; x.drawImage(im, (W - w) / 2, y + (H - h) / 2, w, h); x.restore(); };
    const llena = Math.max(W / im.width, H / im.height) * 1.12, cabe = Math.min(W / im.width, H / im.height); pinta(0, llena, 'blur(22px) brightness(.55)'); pinta(0, cabe, 'none'); if (dos) pinta(H, llena, 'blur(22px) brightness(.7)');
    const t = new T.CanvasTexture(cv); t.generateMipmaps = false; t.minFilter = T.LinearFilter; tx.t.dispose(); return { t, ima: cv.width / cv.height, col: tx.col };
  }
  // DS y 3DS: una captura de las dos pantallas juntas (una encima de otra o, en DS, una al lado de otra) se reparte entre las dos.
  function emite(C, tx) {
    const P = C.pantallas || [teleDe(C)], dos = P.length === 2 && tx.ima < 1, lado = C.n === 'nds' && tx.ima > 2.4;
    P.forEach((p, i) => { p.U.map.value = tx.t; p.U.tro.value.set(0, dos ? (i ? 0 : 0.5) : 0, 1, dos ? 0.5 : 1); p.U.ima.value = dos ? tx.ima * 2 : tx.ima; p.vale = dos || lado || !i;
      if (lado) { p.U.tro.value.set(i * 0.5, 0, 0.5, 1); p.U.ima.value = tx.ima / 2; }
      if (dos && i && C.n === '3ds') { p.U.tro.value.set(0.1, 0, 0.8, 0.5); p.U.ima.value = tx.ima * 1.6; } }); // la de abajo de la 3DS es más estrecha (320 de 400)
  }

  // ---------- La jugada ----------
  // S: { V, f, g, C, t (reloj, de -ANTES a fin), v (velocidad), fase: 'va' | 'tele' | 'jugando' | 'quieta', … }
  let S = null, prep = null;
  // Las texturas del cuarto y de la consola suben a la gráfica de una en una, sin parar la estantería.
  const subidas = new WeakSet();
  async function sube(r) {
    const l = new Set(); H.sc.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) for (const k in m) if (m[k] && m[k].isTexture && m[k].image && !subidas.has(m[k])) l.add(m[k]); });
    for (const t of l) { r.initTexture(t); subidas.add(t); await new Promise((ok) => setTimeout(ok, 8)); }
  }
  // 5.7.0: un primer dibujo que no se ve, con la consola puesta, para que no dé el tirón a la vista.
  function caldea(V, C) {
    const t = teleDe(C), l = [C.R, H.cables, ...todas().map((q) => q.R)].map((o) => [o, o.visible]); C.R.visible = true; for (const q of todas()) q.R.visible = q === t; H.cables.visible = t === H.tubo && C.tipo !== 'mano' && !C.plana; // 5.11.1: con su tele, que también estrena cosas
    if (H.setup) H.setup.C4.sucio(); try { RelicarioNitidez.calienta(T, V.r, H.sc, H.cam); } catch (e) { console.warn('caldea', e); } for (const [o, v] of l) o.visible = v;
  }
  // 5.11.1: y lo mismo con el juego a la luz del cuarto, que es lo primero que se ve volar.
  async function caldeaJuego(V, f) {
    if (!f || !f.grp || !f.ab || f.caldeado === f.ab) return; const luces2 = H.setup; f.caldeado = f.ab; if (V.r.compileAsync) await V.r.compileAsync(f.grp, H.cam, H.sc).catch(() => null); if (!f.grp.parent || (S && S.fase !== 'espera')) { f.caldeado = null; return; }
    const g = f.grp, pa = g.parent, l = [g, f.ab, f.caja, H.mundo].filter(Boolean).map((o) => [o, o.visible]); H.sc.add(g); g.visible = f.ab.visible = true; H.mundo.visible = false; try { RelicarioNitidez.calienta(T, V.r, H.sc, H.cam); } catch (e) { console.warn('caldea', e); } pa.add(g); for (const [o, v] of l) o.visible = v; if (luces2 !== H.setup) f.caldeado = null;
  }
  // 3.8.0: tu setup (setup.js) en lugar del rincón de siempre. Si algo falla, el de siempre.
  const ST = () => window.RelicarioSetup, puedeDecorar = () => !!(ST() && activa() && window.RelicarioConsolas);
  async function cuarto(V, C, si, tope) { // tope: lo que se espera a tu setup antes de entrar con el rincón de siempre
    const s = ST(); if (!s) return; H.C = C; if (si) { try { if (!(await Promise.race([s.monta(H, V, { suena }).then(() => true), new Promise((ok) => setTimeout(ok, tope || 60000, false))]))) { si = false; console.warn('Tu setup: aún se está preparando; se entra con el rincón de siempre'); } } catch (e) { console.error('Tu setup:', e); si = false; } } s.viste(si, H.elegida || porConsola(C)); if (si && H.setup) H.setup.X.calma = () => !!S && !/^(va|vuelve|espera|fin)$/.test(S.fase); // 5.11.1: mientras el juego vuela, la luz no se recalcula
    H.cam.far = si ? 24000 : 6000;
  }
  function prepara(V, g, f) { // f: su caja en la estantería, si ya está abierta
    if (!puede(g)) return Promise.resolve(null); if (prep && prep.id === g.id) return prep.p;
    if (prep) prep.p.then((x) => { if (x && (!S || S.tx !== x.tx)) x.tx.t.dispose(); });
    const id = g.id, p = (async () => {
      await habitacion(V); const [C, tx0, medios] = await Promise.all([consola(V, con(g)), textura(g), B.consoleBootMedia ? B.consoleBootMedia(con(g)) : null]), tx = encaja(C, tx0); await cuarto(V, C, !!ST() && ST().activo(), 8000);
      // Todo compilado y en la gráfica antes de empezar, para que la animación no dé ni un tirón.
      if (V.r.compileAsync) await V.r.compileAsync(H.mundo, H.cam, H.sc).catch(() => null);
      V.r.compile(H.velo, H.vc); V.r.initTexture(tx.t); await sube(V.r); if (!S || S.fase === 'espera') caldea(V, C); await caldeaJuego(V, f); if (H.setup) H.setup.X.luz.adelanta(() => !S && !!H.setup); return { C, tx, medios };
    })().catch((e) => { console.error('Meter en la consola:', e); if (prep && prep.id === id) prep = null; return null; });
    prep = { id, p }; return p;
  }
  // 3.8.1: si tarda, se dice; antes parecía que el botón no hacía nada.
  let aviso = null;
  function prepara2(s, texto) {
    setTimeout(() => {
      const host = S === s && s.V.r.domElement.closest('.e3-screen'); if (!host) return;
      if (!aviso) { aviso = document.createElement('div'); aviso.className = 'e3-nota'; } aviso.textContent = texto; if (aviso.parentNode !== host) host.append(aviso); aviso.getBoundingClientRect(); aviso.classList.add('on');
      const mira = () => (S === s ? setTimeout(mira, 60) : aviso.classList.remove('on')); mira();
    }, 500);
  }
  async function entra(V, f, g, rom, alSalir) { // rom: tienes el juego, así que al final se abre tu emulador
    if (S) return true; const espera = { V, f, g, fase: 'espera' }; S = espera; prepara2(espera, 'Preparando la consola…');
    const x = await prepara(V, g, f); if (x && S === espera) await caldeaJuego(V, f).catch(() => null);
    if (S !== espera) return true; if (!x) { S = null; return false; }
    const { C, tx, medios } = x; if (ST() && !!H.setup !== ST().activo()) await cuarto(V, C, ST().activo(), 1500); if (S !== espera) return true; // por si has cambiado el ajuste con la caja abierta
    if (D) D.n = C.n; S = { V, f, g, rom, C, tx, medios, alSalir, t: -ANTES, v: 1, fase: 'va', cuarto: false, sin: 0, col: tx.col, ini: 0, ox: 0, oy: 0 };
    teles(C);
    for (const p of H.cons.values()) p.then((o) => { o.R.visible = S && o === S.C; }); C.R.visible = true; for (const p of [...todas(), ...(C.pantallas || [])]) p.U.on.value = 0; emite(C, tx);
    if (rom && window.RelicarioRA && RelicarioRA.plan) RelicarioRA.plan(g).then((p) => { const s = S; if (s && s.g === g) { s.ra = !!(p && p.emu && /^ra:/.test(p.emu.id)); if (s.fase === 'quieta') elegir(); } });
    if (ui().setupConsola !== C.n) { B.config.ui.setupConsola = C.n; if (api && api.saveConfig) api.saveConfig(B.config); } // la que te encuentras puesta al entrar a tu setup
    f.gu.add(f.sop); luces(); suena('luces'); B.hints(); return true;
  }
  // ---------- 3.12.0: tu estantería por delante de tu cuarto ----------
  // Decorando, Start la trae: el cuarto se queda detrás, desenfocado (una foto suya, D.rt), y la balda sube por delante. El juego que elijas
  // sale de ella hacia la consola y, al sacarlo, vuelve a ella. B la baja y sigues en tu cuarto.
  let D = null; // { q (0 cuarto, 1 estantería), dir, n (la consola que hay puesta), viejo (hay que repetir la foto) }
  function lamina() {
    if (H.lam) return H.lam; const rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }), sc = new T.Scene();
    const mat = new T.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { t: { value: rt.texture }, k: { value: 0 }, op: { value: 1 }, as: { value: 1 } },
      vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `varying vec2 u; uniform sampler2D t; uniform float k, op, as;
        void main() {
          vec3 c = vec3(0.0); float s = 0.0;
          for (int i = 0; i < 24; i++) { float f = float(i), r = sqrt((f + 0.5) / 24.0) * 0.016 * k, a = f * 2.39996; c += textureLod(t, u + vec2(cos(a) / as, sin(a)) * r, 2.6 * k).rgb; s += 1.0; }
          c = c / s * mix(1.0, mix(0.18, 0.42, smoothstep(0.0, 0.55, u.y)) * mix(1.0, 0.6, smoothstep(0.6, 1.0, u.y)), k);
          gl_FragColor = vec4(c, op);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }), q = new T.Mesh(new T.PlaneGeometry(2, 2), mat); q.frustumCulled = false; sc.add(q); return (H.lam = { rt, sc, u: mat.uniforms });
  }
  // La foto del cuarto, con la cámara como esté.
  function fotografia(r) {
    const L = lamina(), v = r.getDrawingBufferSize(new T.Vector2()); if (L.rt.width !== v.x || L.rt.height !== v.y) L.rt.setSize(v.x, v.y); L.u.as.value = v.x / v.y;
    RelicarioNitidez.crudo(T, r, L.rt, () => { r.setClearColor(0x050608, 1); r.clear(); r.shadowMap.needsUpdate = true; r.render(H.sc, H.cam); }); D.viejo = false; D.w = v.x; D.h = v.y;
  }
  function pintaFoto(r, k, op) { const L = lamina(); L.u.k.value = k; L.u.op.value = op; r.render(L.sc, H.vc); }
  // Con el cuarto entero a la vista, el plano cercano se aleja: si no, la carátula y su caja (a décimas de mm) se mezclan de lejos.
  let mira3 = null;
  function cercano(c, lejos) {
    let n = 20;
    if (lejos) { c.getWorldDirection((mira3 = mira3 || new T.Vector3())); n = 400; for (const x of [-2410, 2590]) for (const y of [-440, 1700]) for (const z of [-590, 500]) n = Math.min(n, 0.8 * ((x - c.position.x) * mira3.x + (y - c.position.y) * mira3.y + (z - c.position.z) * mira3.z)); }
    c.near = Math.max(20, n);
  }
  function baldaBajo(V, k) { const w = 1000 * V.cam.aspect; if (k > 0) V.cam.setViewOffset(w, 1000, 0, -1000 * k, w, 1000); else if (V.cam.view && V.cam.view.enabled) V.cam.clearViewOffset(); V.cam.updateProjectionMatrix(); }
  // Un fotograma con la estantería delante del cuarto. Devuelve true mientras se está yendo.
  function fondo(dt, reloj, estanteria, V) {
    if (!D) return false; if (!A) nuevos(); const r = V.r, Y = H.setup, antes = D.q; if (D.dir > 0 || (S && S.fase === 'vuelve')) D.q = quieto() ? (D.dir > 0 ? 1 : 0) : lim(D.q + (dt * D.dir) / 0.75, 0, 1); const k = suave(0, 1, D.q), v = r.getDrawingBufferSize(new T.Vector2()); r.autoClear = false;
    if (Y && (D.viejo || antes < 1 || D.q < 1)) { const c = H.cam; ST().paso(dt, reloj); c.aspect = V.cam.aspect; c.fov = 26; Y.X.camara(PA, PB, c.aspect, 0, 0); c.position.copy(PA); c.lookAt(PB); const vy = 1000 * Y.X.sube(); if (vy) c.setViewOffset(1000 * c.aspect, 1000, 0, vy, 1000 * c.aspect, 1000); else if (c.view && c.view.enabled) c.clearViewOffset(); cercano(c, true); c.updateProjectionMatrix(); c.updateMatrixWorld(); fotografia(r); } else if (D.w !== v.x || D.h !== v.y) D.viejo = !!Y && !S;
    estanteria(dt, reloj); r.setClearColor(0x050608, 1); r.clear(); pintaFoto(r, k, 1); r.clearDepth(); baldaBajo(V, 1 - k); r.shadowMap.needsUpdate = true; r.render(V.sc, V.cam); baldaBajo(V, 0);
    if (D.dir < 0 && D.q <= 0 && S && S.fase === 'vuelve') { D = null; S.fase = 'va'; abreCuarto(); } return !D || D.dir < 0;
  }
  // Del cuarto a la estantería. Con un juego metido, primero sale de la consola.
  function aEstanteria() {
    const s = S; if (!s || !H.setup) return; const n = s.C.n; B.play('accept'); s.fase = 'va'; menu();
    if (s.solo) { D = { q: 0, dir: 1, n, viejo: true }; S = null; apagaTele(); if (window.Music) Music.duck(false); s.alSalir && s.alSalir(true); B.hints(); return; }
    D = { q: 1, dir: 1, n, viejo: true }; suena('apaga'); callaBoot(); s.fase = 'va'; s.v = -2.1; elegir(); B.hints();
  }
  async function vuelve(V, g, alSalir) { // de la estantería al cuarto
    if (S || !D) return; const espera = { V, g, fase: 'espera' }; S = espera; B.play('back'); B.hints(); let C;
    try { C = await consola(V, D.n); await cuarto(V, C, true); if (!H.setup) throw new Error('sin cuarto'); } catch (e) { console.error('Volver al setup:', e); if (S === espera) { S = null; D = null; suelta(V); B.hints(); } return; }
    if (S !== espera) return; ST().enciende(); teles(C); for (const p of H.cons.values()) p.then((o) => { o.R.visible = !!S && o === S.C; }); C.R.visible = true; for (const p of [...todas(), ...(C.pantallas || [])]) p.U.on.value = 0;
    S = { V, g, C, solo: true, directo, alSalir, t: 0, v: 0, fase: 'vuelve', sin: 0, col: [0, 0, 0], ox: 0, oy: 0, dk: 1 }; prep = null; A || nuevos(); pose(0, 0); D.dir = -1; luces(); B.hints();
  }
  const suelta = (V) => { if (V) { baldaBajo(V, 0); V.r.autoClear = true; V.r.setClearColor(0, 0); } };
  // 3.8.0: decorar. Desde la estantería (sin meter nada) o con el juego ya metido, desde la pantalla de elegir.
  // 3.16.0: con «dir» se entra directo a tu cuarto (tarjeta de Descubrir), sin pasar por la estantería: la pantalla sale de negro y vuelve a negro.
  async function decora(V, g, alSalir, dir) {
    if (S) return true; const espera = { V, g, fase: 'espera', directo: !!dir, alSalir }; S = espera; directo = !!dir; prepara2(espera, 'Preparando tu setup…'); const ult = ui().setupConsola, n = dir && ult && RelicarioConsolas.hay(ult) ? ult : puede(g) ? con(g) : 'snes'; let C;
    try { await habitacion(V); C = await consola(V, n); await cuarto(V, C, true); if (!H.setup) throw new Error('sin cuarto'); teles(C); if (V.r.compileAsync) await V.r.compileAsync(H.mundo, H.cam, H.sc).catch(() => null); V.r.compile(H.velo, H.vc); await sube(V.r); if (S === espera) caldea(V, C); } catch (e) { console.error('Decorar el setup:', e); if (S === espera) S = null; return false; }
    if (S !== espera) return true; ST().enciende(); S = { V, g, C, solo: true, directo, alSalir, t: directo ? -ANTES / 2 : -ANTES, v: 1, fase: 'va', sin: 0, col: [0, 0, 0], ox: 0, oy: 0, dk: 1 }; prep = null; // la próxima vez, preparado con lo que pongas
    for (const p of H.cons.values()) p.then((o) => { o.R.visible = !!S && o === S.C; }); C.R.visible = true; for (const p of [...todas(), ...(C.pantallas || [])]) p.U.on.value = 0; luces(); suena('luces'); B.hints(); return true;
  }
  const abreDeco = () => { const s = S; s.fase = 'deco'; s.suelta = false; elegir(); ST().abre(s.V.r.domElement.closest('.e3-screen'), () => { if (S !== s) return; if (s.directo) estar(); else if (s.solo) { s.fase = 'va'; s.v = -1.6; B.hints(); } else reposo(); }, aEstanteria); H.setup.X.vista = VISTA; B.hints(); };
  // ---------- 3.16.0: en tu cuarto, sin decorar ----------
  // Se ve el cuarto entero y se elige qué hacer: jugar (la estantería sube por delante), poner música en el tocadiscos o decorar.
  // Con el ratón, un clic en la tele o la consola, en el tocadiscos o en cualquier cosa hace lo mismo. B sale de la pantalla.
  let directo = false, caja2 = null, hacer = 0; const HACER = [['jugar', 'Jugar'], ['recreativa', 'Recreativa'], ['musica', 'Poner música'], ['album', 'Álbum de cartas'], ['decorar', 'Decorar'], ['mirar', 'Moverme']], PUESTO = { recreativa: 'recreativa', album: 'hayAlbum' }, sale1 = (i) => !PUESTO[HACER[i][0]] || !!(H.setup && H.setup.X[PUESTO[HACER[i][0]]]()); // la recreativa y el álbum, solo si los has puesto
  const abreCuarto = () => (S.directo ? estar() : abreDeco()), estando = () => !!(S && S.fase === 'estar');
  function estar() { S.fase = 'estar'; elegir(); menu(); B.hints(); }
  function menu() {
    const host = estando() && S.V.r.domElement.closest('.e3-screen'); if (!host) { if (caja2) caja2.classList.remove('on'); if (H && S && S.V) S.V.r.domElement.style.cursor = ''; return; }
    if (!caja2 || caja2.parentNode !== host) {
      if (caja2) caja2.remove(); caja2 = document.createElement('div'); caja2.className = 'e3-emu';
      HACER.forEach(([, t], i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = (e) => { b.blur(); if (!estando()) return; hacer = i; haz(HACER[i][0], null, !!e.pointerType); }; caja2.append(b); });
      host.append(caja2); caja2.getBoundingClientRect();
    }
    if (!sale1(hacer)) hacer = 0; [...caja2.children].forEach((b, i) => { b.hidden = !sale1(i); b.classList.toggle('on', i === hacer); }); caja2.classList.add('on');
  }
  function haz(q, c, raton) { // c: la cosa del cuarto en la que se ha hecho clic
    if (q === 'jugar') return aEstanteria(); if (q === 'mirar') { B.play('accept'); quedarse(false, raton ? 'raton' : ''); return; } const s = S, host = s.V.r.domElement.closest('.e3-screen'); B.play('accept');
    if (q === 'recreativa') return ponteDelante(c || H.setup.X.recreativa());
    if (q === 'musica') { s.fase = 'deco'; s.suelta = false; menu(); ST().musica(host, () => { if (S === s) estar(); }, aEstanteria, c, raton); B.hints(); return; }
    if (q === 'album') { s.fase = 'deco'; s.suelta = false; menu(); ST().album(host, () => { if (S === s) estar(); }, aEstanteria, c); B.hints(); return; }
    abreDeco(); menu(); if (c) { H.setup.X.disp = 'raton'; H.setup.X.sel = c; H.setup.X.va('escena'); }
  }
  // ---------- 4.17.0: jugar en la recreativa pequeña de tu cuarto ----------
  // Las ROMs, en la carpeta de recreativas (Ajustes → Emuladores y ROMs). Una máquina con el nombre de un juego (Relicario-datos/recreativas/) lo trae
  // elegido; si no, sale el último al que jugaste en ella. El emulador va como en la tele: su ventana se lleva a la pantalla de la máquina.
  let caja3 = null, tras = null; const normal = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  async function ponteDelante(c) {
    const s = S; if (!c || !s) return; const l = api && api.retro ? await api.retro('maquinas') : null; if (S !== s || s.fase !== 'estar') return;
    if (!l || !l.dir) { B.toast('Haz una carpeta «arcade» dentro de la de tus ROMs, o elígela en Ajustes → Emuladores y ROMs → Recreativas'); return; }
    if (!l.juegos || !l.juegos.length) { B.toast('No hay juegos en ' + l.dir + ': pon ahí tus .zip de recreativa, sin cambiarles el nombre'); return; }
    const n = normal(c.def.maquina), u = (ui().recreativas || {})[c.k], j = l.juegos, de = (f) => { const i = j.findIndex(f); return i < 0 ? null : i; };
    s.maq = { c, l: j, i: de((x) => u && x.rom === u) ?? (n ? de((x) => normal(x.title) === n || normal(x.rom) === n) ?? de((x) => normal(x.title).startsWith(n)) : null) ?? 0 };
    s.fase = 'maquina'; H.setup.X.delante(c); menu(); cartel(); B.hints();
  }
  function cartel() { // qué juego está puesto, debajo de la máquina
    const host = S && S.fase === 'maquina' && S.V.r.domElement.closest('.e3-screen'); const RM = window.RelicarioMaquina; if (RM) { if (!tras && host) tras = RM.crea(T); if (tras) { if (host) tras.pon(S.maq.c, RM.ficha(S.maq.l[S.maq.i])); else if (S && S.maq) tras.pausa(); else tras.deja(); } } if (!host) { if (caja3) caja3.classList.remove('on'); return; }
    if (!caja3 || caja3.parentNode !== host) {
      if (caja3) caja3.remove(); caja3 = document.createElement('div'); caja3.className = 'e3-emu e3-maq';
      for (const [k, t] of [['left', '‹'], ['accept', ''], ['right', '›']]) { const b = document.createElement('button'); b.type = 'button'; b.dataset.k = k; b.textContent = t; b.onclick = () => { b.blur(); accion(k); }; caja3.append(b); }
      host.append(caja3); caja3.getBoundingClientRect();
    }
    const m = S.maq, b = caja3.querySelectorAll('button'); b[1].textContent = m.l[m.i].title; b[1].classList.add('on'); b[0].hidden = b[2].hidden = m.l.length < 2; caja3.classList.add('on');
  }
  async function echaMoneda() {
    const s = S, m = s.maq, j = m.l[m.i], g = { id: 'arcade:' + j.rom, platform: 'arcade', title: j.title, versions: [{ name: j.rom }], ficha: j.ficha };
    if (j.falta && !j.avisado) { j.avisado = true; B.toast(`${j.title} es de Neo Geo y necesita ${j.falta}: ponlo en la misma carpeta que el juego. Con A otra vez, lo intento igual`); return; }
    const p = window.RelicarioRA ? await RelicarioRA.plan(g) : null; if (S !== s || s.fase !== 'maquina') return; if (p && p.why === 'nocore') { B.toast(`Falta ${p.emu.sub} en RetroArch: ábrelo y ve a Actualizador en línea → Descargar núcleos → Arcade`); return; }
    if ((ui().recreativas || {})[m.c.k] !== j.rom) { B.config.ui.recreativas = { ...ui().recreativas, [m.c.k]: j.rom }; if (api.saveConfig) api.saveConfig(B.config); }
    s.fase = 'jugando'; s.esc = true; cartel(); B.hints(); const ok = window.RelicarioRA ? await abreEmu(g, 'escena') : false; if (S !== s) return;
    if (!ok) { if (s.fase === 'jugando') otraVez(); return; } if (s.fase === 'jugando') { H.setup.X.delante(m.c, true); dentro(s, ok.ventana); }
  }
  function otraVez() { S.fase = 'maquina'; S.esc = false; H.setup.X.delante(S.maq.c); cartel(); B.hints(); } // acabada la partida, sigues delante
  function dejaMaquina() { const s = S; B.play('back'); H.setup.X.delante(null); s.maq = null; estar(); cartel(); }
  // Qué hay debajo del ratón: { q: qué se hace, c: la cosa }.
  let rayo = null; function debajo(x, y) {
    const V = S.V, q = V.r.domElement.getBoundingClientRect(), c = H.setup.X.encima(x, y); if (c) return { q: c.def.hojea ? 'album' : c.def.usa ? 'musica' : c.def.maquina && c.M.imagen ? 'recreativa' : 'decorar', c };
    if (!rayo) rayo = new T.Raycaster(); rayo.setFromCamera(new T.Vector2(((x - q.left) / q.width) * 2 - 1, 1 - ((y - q.top) / q.height) * 2), H.cam);
    return rayo.intersectObjects([S.C.R, teleDe(S.C).R], true).length ? { q: 'jugar' } : null;
  }
  function clic(x, y) { if (S && S.fase === 'libre') return clicLibre(x, y); if (S && S.fase === 'maquina') { const d = debajo(x, y); if (d && d.c === S.maq.c) echaMoneda(); return true; } if (!estando()) return false; const d = debajo(x, y); if (d) { hacer = HACER.findIndex(([id]) => id === d.q); haz(d.q, d.c, true); } return true; }
  let puntero = 0; function apunta(x, y) { const l = S && S.fase === 'libre'; if (!(l || estando()) || performance.now() - puntero < 80) return; puntero = performance.now(); if (l) { tocado(); S.V.r.domElement.style.cursor = S.arr ? 'grabbing' : enTele(x, y) && tv.hay() ? 'pointer' : 'grab'; return; } S.V.r.domElement.style.cursor = debajo(x, y) ? 'pointer' : ''; }
  // Al salir, una foto del cuarto para su tarjeta de Descubrir.
  function retrato(r) { try { const o = r.domElement, c = document.createElement('canvas'), k = Math.max(800 / o.width, 450 / o.height), w = o.width * k, h = o.height * k; c.width = 800; c.height = 450; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(o, (800 - w) / 2, (450 - h) / 2, w, h); ST().retrato(c.toDataURL('image/jpeg', 0.86)); } catch (e) { /* se queda la de antes */ } }
  // 5.10.0: y otras en grande para el menú de Mi perfil, con el cuarto corrido a la derecha (a la izquierda va la lista). Con la luz «según la
  // hora», una por cada momento del día. Se hace una por fotograma, mientras se sale, para que no dé un tirón.
  function preparaAlbum() {
    const Y = H.setup, { C4, X } = Y, n = C4.cambios; if (C4.est.luz !== 'hora') return [{ h: 'fija', pon: [] }];
    const l = ST().momentos().map((h) => { const q = { h, pon: null }; C4.luz(ST().HORAS[h]); Promise.all(X.cosas.filter((c) => c.M && c.M.otraHora).map((c) => c.M.otraHora())).then((p) => { q.pon = p; }, () => { q.pon = []; }); return q; }); // las vistas de la ventana, todas a la vez
    C4.luz(); C4.cambios = n; return l;
  }
  function album(r) {
    const Y = H.setup, i = S.album.findIndex((q) => q.pon); if (i < 0) return; const [{ h, pon }] = S.album.splice(i, 1), hora = h !== 'fija', n = Y.C4.cambios; let vuelve = [];
    try {
      const c = H.cam.clone(), w = 1600, a = 900, o = r.domElement, W = 1000 * H.cam.aspect; c.setViewOffset(W, 1000, -0.19 * W, -150, 1.28 * W, 1280); // algo más lejos, para que quepa todo
      if (hora) { Y.C4.luz(ST().HORAS[h]); Y.X.alumbra(); vuelve = pon.map((f) => f()); } r.clear(); r.shadowMap.needsUpdate = true; r.render(H.sc, c);
      const q = document.createElement('canvas'), k = Math.max(w / o.width, a / o.height); q.width = w; q.height = a; const x = q.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(o, (w - o.width * k) / 2, (a - o.height * k) / 2, o.width * k, o.height * k);
      q.toBlob((b) => b && ST().guardaFoto(h, b), 'image/jpeg', 0.88);
    } catch (e) { console.warn('foto del setup:', e); }
    if (hora) { Y.C4.luz(); Y.X.alumbra(); for (const f of vuelve) f(); } Y.C4.cambios = n;
  }
  async function decoraDentro() { // el cuarto se cambia mientras la cámara está metida en la pantalla
    const s = S; s.fase = 'viste'; elegir(); B.hints(); if (!H.setup) { await cuarto(s.V, s.C, true); if (S !== s) return; if (!H.setup) { reposo(); B.toast('No se pudo preparar el setup'); return; } if (s.V.r.compileAsync) await s.V.r.compileAsync(H.mundo, H.cam, H.sc).catch(() => null); await sube(s.V.r); if (S !== s) return; }
    ST().enciende(); H.setup.C4.sucio(); abreDeco();
  }
  function teles(C) { const t = teleDe(C); for (const q of todas()) q.R.visible = q === t; H.cables.visible = t === H.tubo && C.tipo !== 'mano' && !C.plana; }
  // ---------- 4.4.0: la tele que elijas para tu setup ----------
  // Los modelos están en setup/teles.js. H.elegida es la que has puesto; sin ninguna, la de cada consola: de tubo o plana, como siempre.
  const porConsola = (C) => (C.plana && C.tipo !== 'mano' ? H.plana : H.tubo), teleDe = (C) => (H.setup && H.elegida) || porConsola(C), todas = () => [H.tubo, H.plana, ...H.teles.values()];
  // Pone la tele k ('auto': la de cada consola) y la devuelve; null si no se ha podido cargar. Lo que se estaba viendo pasa a la nueva.
  let turno = 0;
  async function ponTele(k) {
    const mio = ++turno; let t = null; if (k === 'tubo' || k === 'plana') t = H[k]; else if (k !== 'auto') { try { t = await traeTele(k); } catch (e) { console.error('Tele del setup:', k, e); return null; } if (mio !== turno) return H.elegida || porConsola(H.C); }
    const de = teleDe(H.C); H.elegida = t; const a = t || porConsola(H.C); if (a !== de) { for (const n of ['map', 'on', 'nieve', 't', 'ima']) a.U[n].value = de.U[n].value; a.U.tro.value.copy(de.U.tro.value); a.vale = de.vale; de.U.on.value = 0; }
    if (H.setup && S && S.C) teles(S.C); for (const [n, q] of H.teles) { if (H.teles.size <= 2) break; if (q !== H.elegida) { H.teles.delete(n); tiraTele(q); } } return a;
  }
  async function traeTele(k) {
    let t = H.teles.get(k); if (t) { H.teles.delete(k); H.teles.set(k, t); return t; } const M = await import(new URL('setup/teles.js', document.baseURI).href); t = await M.carga(k); if (!t) throw new Error('no existe'); t.R.visible = false; t.R.position.x = CX;
    // El frente, a la altura del de la tele de siempre, para que la consola quepa igual delante; si es muy honda, sin tocar la pared.
    if (t.z == null) { const b = new T.Box3().setFromObject(t.R), f = new T.Box3().setFromObject(H.tubo.R).max.z; t.z = Math.max(f - b.max.z, -582 - b.min.z); } t.R.position.z = t.z; H.mundo.add(t.R); t.R.updateMatrixWorld(true); t.donde = t.centro.clone().add(t.R.position); t.dir = new T.Vector3(0, 0, 1);
    const r = H.V.r; if (H.setup) H.setup.X.luz.viste(t.R); if (r.compileAsync) await r.compileAsync(t.R, H.cam, H.sc).catch(() => null); await sube(r); H.teles.set(k, t); return t;
  }
  function tiraTele(t) { H.mundo.remove(t.R); t.R.traverse((o) => { if (!o.isMesh) return; o.geometry.dispose(); for (const m of [].concat(o.material)) { for (const q in m) if (m[q] && m[q].isTexture) m[q].dispose(); m.dispose(); } }); }
  // ---------- 4.1.0: quedarte en tu cuarto y moverte por él ----------
  // Desde los botones de tu cuarto o con un juego ya metido, se esconde todo y la cámara es tuya (setup-libre.js). B vuelve a donde estabas.
  // Mientras, en la tele salen vídeos de tus juegos (setup-tele.js). Decorando también se puede girar y acercar, sin soltar lo que haces.
  let L = null, tv = null, notaL = null, titulo = null; const libre = () => !!(S && S.fase === 'libre');
  function piezas() { if (!L) L = RelicarioLibre.camara(T); if (!tv) tv = RelicarioTele.tele(T, imagenTele, volumen); }
  function imagenTele(q) { // lo que se ve en la tele, o en la portátil si es el vídeo de su juego
    if (!S || !S.C) return; const t = teleDe(S.C); if (q && q.propio) return emite(S.C, q); if (S.tx) emite(S.C, S.tx); else if (!q) t.U.map.value = null; if (q) { t.U.map.value = q.t; t.U.tro.value.set(0, 0, 1, 1); t.U.ima.value = q.ima; }
  }
  function apagaTele() { if (tv) tv.para(); if (H) for (const t of todas()) t.U.on.value = 0; }
  // Cajas de lo que hay en el cuarto, para no atravesarlo y para saber qué tienes delante.
  function cajas(C) {
    const de = (o, m = 0) => { const b = new T.Box3().setFromObject(o); return { x: [b.min.x, b.max.x], y: [b.min.y - m, b.max.y], z: [b.min.z, b.max.z] }; }, Y = H.setup, l = [de(teleDe(C).R)];
    if (S.lk > 0.99 || C.tipo !== 'mano') l.push(de(C.R)); if (S.f && S.f.grp && S.f.grp.parent === H.sc) l.push(de(S.f.grp)); if (Y) l.push({ x: [-972, 1152], y: [-440, 0], z: [-590, 268] }, ...Y.X.bultos()); else l.push({ x: [-1800, 1800], y: [-540, 0], z: [-590, 270] }); return l;
  }
  const casa = () => { const as = H.cam.aspect; if (H.setup) H.setup.X.camara(PA, PB, as, 0, 0, true); else { PA.set(CX - 70, 575, 1600 * (as < 1 ? 0.99 / as : Math.max(1, 1.62 / as))); PB.set(CX + 20, 180, 0); } return { p: PA, m: PB }; };
  function limites() { const z = Math.max(casa().p.z * (H.setup ? 1.4 : 1.12), H.cam.position.z), c = cajas(S.C); return H.setup ? { x: [-1950, 2130], y: [-380, 1750], z: [-430, Math.max(z, 2300)], yaw: 1.66, pit: [-0.8, 1.05], mira: { x: H.setup.X.lados(), y: [-330, 1150] }, pared: -590, suelo: -440, techo: 1980, lados: H.setup.C4 ? H.setup.C4.lados : [CX - 2500, CX + 2500], cajas: c } : { x: [-620, 800], y: [70, 1000], z: [-300, z], yaw: 0.4, pit: [-0.15, 0.8], mira: { x: [-760, 940], y: [0, 760] }, pared: -590, suelo: 0, cajas: c }; }
  function quedarse(lejos, de) { // lejos: la cámara se echa atrás a ver el cuarto entero; si no, empieza donde está
    const s = S; if (!s || !(s.fase === 'estar' || s.fase === 'quieta')) return false; piezas(); lejos = lejos || s.C.tipo === 'mano' && !s.solo; s.desde = s.fase; s.fase = 'libre'; s.tl = lejos ? 1.2 : 0.5; s.arr = false; s.hecho = false; L.entra(H.cam, limites(), lejos && casa());
    menu(); elegir(); s.V.r.domElement.style.cursor = de === 'raton' ? 'grab' : ''; tocado(); ayuda(de || (RelicarioLibre.teclado ? 'tecla' : '')); B.hints(); return true;
  }
  // 5.11.0: de una pared a otra, con LB y RB: izquierda, de frente y derecha.
  function pared(d) { const y = L.yaw, l = lim((Math.abs(y) < 0.8 ? 0 : Math.sign(y)) + d, -1, 1); if (l) H.setup.X.aLado(l, PA, PB, H.cam.aspect); else casa(); L.ve(PA, PB); B.play('move'); }
  function vuelveBotones() { const s = S; B.play('back'); s.V.r.domElement.style.cursor = ''; if (notaL) notaL.classList.remove('on'); s.V.r.domElement.closest('.e3-screen').classList.remove('e3-solo'); if (s.desde === 'estar') estar(); else reposo(); }
  // Cómo te mueves, dicho una vez por sesión según con qué hayas entrado. Con el mando ya lo dicen las ayudas de abajo.
  const dicho = {}, COMO = { raton: 'Arrastra para girar, con el <b>botón derecho</b> te mueves y con la <b>rueda</b> te acercas', tecla: '<b>Flechas</b> para moverte, <b>Q</b> y <b>E</b> para girar, <b>Z</b> y <b>C</b> para alejarte y acercarte' };
  function ayuda(de) { if (!COMO[de] || dicho[de]) return; dicho[de] = 1; const host = S.V.r.domElement.closest('.e3-screen'); if (!notaL) { notaL = document.createElement('div'); notaL.className = 'e3-nota e3-como'; } notaL.innerHTML = COMO[de]; if (notaL.parentNode !== host) host.append(notaL); notaL.getBoundingClientRect(); notaL.classList.add('on'); clearTimeout(ayuda.t); ayuda.t = setTimeout(() => notaL.classList.remove('on'), 7000); }
  // Al rato sin tocar nada se quitan las ayudas y queda solo el cuarto.
  let toque = 0; function tocado() { toque = performance.now(); if (S && S.V) S.V.r.domElement.closest('.e3-screen').classList.remove('e3-solo'); }
  let rayoT = null; function enTele(x, y) { const q = S.V.r.domElement.getBoundingClientRect(); if (!rayoT) rayoT = new T.Raycaster(); rayoT.setFromCamera(new T.Vector2(((x - q.left) / q.width) * 2 - 1, 1 - ((y - q.top) / q.height) * 2), H.cam); const t = teleDe(S.C), h = rayoT.intersectObjects([t.R, S.C.R], true)[0]; let o = h && h.object; while (o && o !== t.R) o = o.parent; return !!o; }
  function clicLibre(x, y) { tocado(); const c = S.solo && H.setup && H.setup.X.encima(x, y); if (c && (c.def.usa || c.def.hojea || (c.def.maquina && c.M.imagen))) { S.fase = 'estar'; haz(c.def.hojea ? 'album' : c.def.usa ? 'musica' : 'recreativa', c, true); } else if (enTele(x, y) && tv.hay()) { B.play('move'); tv.otro(); } return true; }
  const puedeGirar = () => !!(S && !S.v && (S.fase === 'libre' || S.fase === 'estar' || S.fase === 'quieta'));
  function arrastra(dx, dy, b) { if (!puedeGirar()) return; if (!libre()) quedarse(false, 'raton'); S.arr = true; tocado(); S.V.r.domElement.style.cursor = 'grabbing'; L.arrastra(dx, dy, !!(b & 6), S.V.r.domElement.clientHeight || 720); }
  function rueda(d) { if (!puedeGirar()) return; if (!libre()) quedarse(false, 'raton'); tocado(); L.rueda(d, S.mx || 0, -(S.my || 0), H.cam); }
  // Lo mismo mientras decoras (setup/deco.js): la vista se suelta con el ratón o el stick derecho, y vuelve a su sitio al elegir con las flechas o al poner música.
  const suelto = () => { if (S.suelta) return; piezas(); S.suelta = true; S.tl = 0.4; L.entra(H.cam, limites()); }, VISTA = { arrastra(dx, dy, b) { if (!S || S.fase !== 'deco') return; suelto(); L.arrastra(dx, dy, !!(b & 6), S.V.r.domElement.clientHeight || 720); }, rueda(d, x, y) { if (!S || S.fase !== 'deco') return; suelto(); L.rueda(d, x, y, H.cam); } };
  // Cada fotograma: la cámara suelta y lo que sale en la tele.
  const NADA = { x: 0, y: 0, gx: 0, gy: 0, z: 0 };
  function cada(dt) {
    if (!S || !S.C) return; H.dt = dt; piezas(); const s = S, X = H.setup && H.setup.X, m = s.fase === 'libre' || s.fase === 'estar' || s.fase === 'quieta' || (s.fase === 'deco' && !(X && (X.modo === 'album' || X.modo === 'elige'))) ? RelicarioLibre.pide() : NADA; // con el álbum en la mano, los sticks son suyos
    if ((s.fase === 'estar' || s.fase === 'quieta') && !s.v && (Math.abs(m.gx) + Math.abs(m.gy) > 0.35)) quedarse(false, RelicarioLibre.teclado ? 'tecla' : '');
    if (s.fase === 'deco' && X) { if (X.modo === 'disco') s.suelta = false; else if (X.modo !== 'mano' && !RelicarioLibre.teclado && Math.abs(m.gx) + Math.abs(m.gy) > 0.2) suelto(); }
    const va = s.fase === 'libre' || (s.fase === 'deco' && s.suelta); s.l0 = quieto() ? +va : lim((s.l0 || 0) + (va ? dt : -dt) / (va ? s.tl : 0.8), 0, 1); s.lk = suave(0, 1, s.l0);
    if (s.lk) { if (va && s.l0 === 1 && !s.hecho) { s.hecho = true; L.cajas(cajas(s.C)); } const mv = va && (s.fase === 'libre' ? m : { ...NADA, gx: m.gx, gy: m.gy }); L.paso(dt, mv); if (s.fase === 'libre') { if (m.x || m.y || m.gx || m.gy || m.z) tocado(); if (performance.now() - toque > 6000) s.V.r.domElement.closest('.e3-screen').classList.add('e3-solo'); } }
    tv.quiere(s.v || s.juego ? 'nada' : s.fase === 'estar' || s.fase === 'maquina' || s.fase === 'libre' || s.fase === 'deco' ? 'azar' : s.fase === 'quieta' ? 'propio' : 'nada', s.g, s.C.tipo === 'mano'); tv.cada(dt); if (X) X.calla = s.juego || s.v || s.fase === 'maquina' || s.fase === 'jugando' ? 0 : tv.oye() ? 0.45 : 1; rotula();
  }
  // Qué juego es el de la tele: su nombre, un momento, arriba.
  function rotula() {
    const ul = tv.modo === 'azar' && tv.ultimo && tv.juego === tv.ultimo, g = (libre() || (ul && S.fase === 'estar')) && tv.modo === 'azar' ? tv.juego : null; if (!titulo) { if (!g) return; titulo = document.createElement('div'); titulo.className = 'e3-tele'; } if (titulo.g === g) return; titulo.g = g; clearTimeout(titulo.t); if (!g) return titulo.classList.remove('on');
    const p = (B.library.platforms || []).find((x) => x.id === g.platform), b = document.createElement('b'); b.textContent = String(g.title).replace(/ - /g, ': '); titulo.replaceChildren(...(ul ? [Object.assign(document.createElement('span'), { textContent: 'Lo último que jugaste' })] : []), b, (p && p.name) || ''); const host = S.V.r.domElement.closest('.e3-screen'); if (titulo.parentNode !== host) host.append(titulo); titulo.getBoundingClientRect(); titulo.classList.add('on'); titulo.t = setTimeout(() => titulo.classList.remove('on'), 5000);
  }
  // El trozo del dibujo que ocupa la pantalla de la tele, para seguir moviéndola con el cuarto quieto en alta definición.
  function zonaTele(w, h) {
    const t = teleDe(S.C), b = t.pan.geometry.boundingBox || (t.pan.geometry.computeBoundingBox(), t.pan.geometry.boundingBox); let a = 1, c = -1, d = 1, u = -1; const v = new T.Vector3();
    for (let i = 0; i < 8; i++) { v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(t.pan.matrixWorld).project(H.cam); if (v.z > 1) return [0, 0, w, h]; a = Math.min(a, v.x); c = Math.max(c, v.x); d = Math.min(d, v.y); u = Math.max(u, v.y); }
    const x0 = lim(Math.floor(((a + 1) / 2) * w) - 2, 0, w), x1 = lim(Math.ceil(((c + 1) / 2) * w) + 2, 0, w), y0 = lim(Math.floor(((d + 1) / 2) * h) - 2, 0, h), y1 = lim(Math.ceil(((u + 1) / 2) * h) + 2, 0, h); return x1 > x0 && y1 > y0 ? [x0, y0, x1 - x0, y1 - y0] : null;
  }
  // Un fotograma decorando desde la estantería: se apaga la balda, se enciende el cuarto, y al revés al salir.
  function soloCuarto(dt, reloj, estanteria) {
    const { V, C } = S, r = V.r; if (S.v) { S.t = lim(S.t + dt * S.v, -ANTES, 0); if (S.v > 0 && S.t >= 0) { S.v = 0; abreCuarto(); } else if (S.v < 0 && S.t <= (S.directo ? -ANTES / 2 : -ANTES)) { const s = S; S = null; apagaTele(); C.R.visible = false; r.autoClear = true; r.setClearColor(0x000000, 0); if (window.Music) Music.duck(false); if (s.directo) directo = false; s.alSalir && s.alSalir(); return s.directo; } }
    if (S.juego) combo(); else if (S.fase === 'jugando' && S.esc === false && ++baja % 30) return true; // el emulador, en su ventana: casi parado
    const k = (S.k = tr(-ANTES, 0, S.t)); r.autoClear = false; ST().paso(dt, reloj); mira2(dt); cada(dt);
    if (k < 0.45) { estanteria(dt, reloj); r.setClearColor(0x000000, 0); r.clear(); r.shadowMap.needsUpdate = true; r.render(V.sc, V.cam); H.vm.opacity = ss(0, 0.4, k); r.render(H.velo, H.vc); return true; }
    if (H.cam.aspect !== V.cam.aspect) H.cam.aspect = V.cam.aspect; pose(0, reloj); r.setClearColor(0x050608, 1); if (parado() && enHD(V)) return true;
    if (S.album && S.album.length && H.setup) album(r);
    if (tras) tras.cada(dt, quieto()); r.clear(); r.shadowMap.needsUpdate = !(S.juego && S.juego.tx); r.render(H.sc, H.cam); motas(r); if (S.foto) { S.foto = false; retrato(r); if (H.setup) S.album = preparaAlbum(); } const en = ss(0.5, 1, k); if (en < 1) { H.vm.opacity = 1 - en; r.render(H.velo, H.vc); } return true;
  }
  // 3.16.2: con el cuarto quieto se dibuja una vez en alta definición y se deja puesto; en cuanto se mueve algo, a dibujarlo como siempre.
  const motas = (r) => { if (H.setup && !S.juego && !S.foto) H.setup.X.motas.pinta(r, H.cam); }; // 5.11.0: el polvo, siempre encima
  let fina = null, quietos = 0; const parado = () => !!(S && !S.v && !S.foto && H.setup && (S.fase === 'libre' ? S.solo || S.lk === 1 : S.solo && (S.fase === 'estar' || S.fase === 'deco')));
  function enHD(V) {
    if (!fina) fina = RelicarioNitidez.quieta(T, V.r); const e = V.r.domElement, n = RelicarioNitidez.llena(), Y = H.setup, w = Math.floor(e.clientWidth * n), h = Math.floor(e.clientHeight * n);
    // Lo que no para nunca (el disco que gira, la lava, un modelo animado) se dibuja encima de la foto, solo en su trocito. Si ocupa mucho y el equipo va justo, todo como siempre.
    const l = Y.X.vivos(w, h); if (l && tv && teleDe(S.C).U.on.value > 0) { const q = zonaTele(w, h); if (q) l.push(q); } const mucho = V.nitidez < n - 0.01 && l && l.reduce((a, q) => a + q[2] * q[3], 0) > 0.3 * w * h;
    // 5.19.0: con la luz de la tele siguiendo al vídeo se hacen dos fotos, sin ella y con ella en blanco, y en cada fotograma solo se mezclan: el cuarto sigue quieto y nítido.
    const b = H.brillo, ref = S.C.tipo === 'mano' && b.intensity <= 5000 ? 5000 : 60000, con = H.viva && b.intensity > 0;
    if (!fina.igual(H.cam, [con ? [ref, ...b.position.toArray().map(Math.round)] : 0, w, h, S.C.n, teleDe(S.C).id, Y.C4.cambios, Y.X.modo, Y.X.sel ? Y.X.sel.id : '', S.fase === 'libre', con ? 1 : tv ? [tv.k, tv.n, ...tv.col.map(Math.round)] : ''].join()) || !l || mucho) { quietos = 0; if (V.hd) { V.hd = false; V.talla(); } return false; }
    if (Y.X.rehaz) { Y.X.rehaz = false; fina.repite(); } if (++quietos < 16) return false; if (con) { const k = b.intensity / ref; fina.tinte(b.color.r * k, b.color.g * k, b.color.b * k); }
    if (!fina.lista) { if (con && !V.hd && quietos % 2) return false; /* mientras se hacen, un fotograma sí y otro no: el vídeo no se para */ V.r.shadowMap.needsUpdate = true; const sigue = Y.X.reposa(), ya = fina.dibuja(H.sc, H.cam, w, h, con && foco(ref)); sigue(); if (!ya && !V.hd) return true; } if (!V.hd) { V.hd = true; V.talla(); } fina.pinta();
    const r = V.r; r.setScissorTest(l.length > 0); for (const [x, y, a, b] of l) { r.setScissor(x / n, y / n, a / n, b / n); r.clear(); r.render(H.sc, H.cam); } r.setScissorTest(false); motas(r); return true;
  }
  // Enciende en blanco, o apaga, la luz de la tele mientras dura f.
  const foco = (ref) => (si, f) => { const b = H.brillo, i = b.intensity, { r, g, b: a } = b.color; b.intensity = si ? ref : 0; b.color.setRGB(1, 1, 1); try { f(); } finally { b.intensity = i; b.color.setRGB(r, g, a); } };
  // Mirar alrededor con el stick derecho o el ratón (no mientras llevas algo).
  function mira2(dt) { const st = window.Input && Input.rightStick && !(H.setup && H.setup.X.album.activo) ? Input.rightStick() : { x: 0, y: 0 }, kk = 1 - Math.exp(-dt * 4), m = H.setup && ST().abierto && H.setup.X.modo !== 'bandeja' ? 0 : 1; S.ox += ((st.x || (S.mx || 0) * m) - S.ox) * kk; S.oy += (-(st.y || (S.my || 0) * m) - S.oy) * kk; }
  // 3.13.0: con un tocadiscos en tu cuarto, lo que suena sigue sonando al entrar a verlo; al meter un juego se calla, como siempre.
  const luces = () => { if (S && S.solo && (S.directo || (H.setup && H.setup.X.tieneDisco()))) return; if (window.Music) Music.duck(true); };

  let A, B3, qa, qb, sa, E3, PA, PB; const nuevos = () => { A = new T.Vector3(); PA = new T.Vector3(); PB = new T.Vector3(); B3 = new T.Vector3(); sa = new T.Vector3(); qa = new T.Quaternion(); qb = new T.Quaternion(); E3 = new T.Euler(); };
  const Q = (x, y, z = 0) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z));
  const est = (f) => !f.cajaCarton;
  const mano0 = (f) => [new T.Vector3(CX + (est(f) ? 40 : -35), 238, 330), Q(0.06, est(f) ? 0.1 : 0.22)];
  function salida() {
    if (S.sal) return S.sal; const { f } = S, G = f.grp, p = G.position.clone(), q = G.quaternion.clone(), [a, b] = mano0(f); G.position.copy(a); G.quaternion.copy(b); f.pon(1, 0, 0); G.updateMatrixWorld(true);
    const o = [new T.Vector3(), new T.Quaternion(), new T.Vector3()]; f.gu.matrixWorld.decompose(...o); G.position.copy(p); G.quaternion.copy(q); return (S.sal = o);
  }
  function pose(t, reloj) {
    const { C, f } = S, K = C.K, mano = C.tipo === 'mano', kt = S.k == null ? 1 : S.k;
    // El golpe al encajar hunde la consola un pelo y rebota.
    const dg = t - K.golpe, gol = dg > 0 && dg < 0.6 && !C.traga ? Math.exp(-dg * 9) * Math.sin(dg * 34) : 0, on = ss(K.pow, K.pow + 0.14, t);
    const cie = K.cierra ? ss(...K.cierra, t) : 0, ini = ss(...K.ini, t), o = { on, hunde: K.hunde ? ss(...K.hunde, t) : 0, abre: K.abre ? ss(...K.abre, t) : 0, puerta: 0, bandeja: 0, tapa: 0, pulsa: 0 };
    const mt = tr(...K.mete, t), baja = C.disco ? ss(...K.mete, t) : mt < 0.45 ? 0.55 * (mt / 0.45) ** 1.4 : mt < 0.62 ? 0.55 : 0.55 + 0.45 * ((mt - 0.62) / 0.38) ** 2.2; // toca, se para y entra de un empujón
    if (C.tapa) { o.tapa = ini * (1 - cie ** 1.6); o.pulsa = ss(-0.12, 0, t) * (1 - ss(0.1, 0.3, t)); } else if (C.abre1) o[C.abre1] = ini * (1 - cie); else if (!mano) o.puerta = tr(C.toca, C.toca + 0.35, baja);
    C.pon(o); C.luz.emissiveIntensity = on * 2.4;
    if (mano) { // la portátil sube de la mesa, recibe el juego y se da la vuelta hacia ti
      const de = 1 - Math.max(S.dk || 0, S.lk || 0), s = suave(-0.35, 0.95, t) * de, g = suave(...K.giro, t) * lerp(0.35, 1, de) * (1 - (S.lk || 0)); A.set(CX - 20, C.radio * 0.3, 90); B3.set(CX, 236, 420); C.R.position.lerpVectors(A, B3, s); C.R.position.y += Math.sin(Math.PI * g) * 14 - Math.abs(gol) * 3; C.R.position.z += Math.sin(Math.PI * g) * 60;
      C.R.quaternion.copy(C.poseMete).slerp(C.poseJuega, g); E3.set((1 - s) * -1.1, 0, 0); C.R.quaternion.premultiply(qa.setFromEuler(E3));
      if (s < 1) { if (C.suelo == null && !s && !g) { C.R.updateMatrixWorld(true); C.suelo = Math.max(0, 1 - new T.Box3().setFromObject(C.R, true).min.y); } C.R.position.y += (C.suelo || 0) * (1 - s); } // 3.16.0: descansa encima del mueble; antes quedaba medio hundida en él
    } else { C.R.position.set(CX, -Math.abs(gol) * (C.disco ? 0.5 : 2.4), C.abre1 === 'bandeja' || C.traga ? 12 : 55); C.R.rotation.set(gol * (C.disco ? 0.001 : 0.008), 0, 0); }
    C.R.updateMatrixWorld(true);
    // Pantallas.
    const TV = teleDe(C), lisa = mano || !!TV.plana, enc = tr(K.tv, K.tv + (lisa ? 0.5 : 0.75), t), P = C.pantallas || [teleDe(C)];
    P.forEach((p) => { p.U.on.value = p.vale === false ? 0 : enc; p.U.t.value = reloj; p.U.nieve.value = lisa ? 0 : 1 - ss(K.tv + 0.75, K.tv + 1.05, t); }); if (!lisa) TV.cristal.specularIntensity = Math.max(0, 1 - enc * 8);
    // 4.1.0: la tele del cuarto, con sus vídeos, y la luz que echa.
    const tk = tv ? tv.k : 0, az = tk > 0 && !(mano && S.fase === 'quieta'); if (tk > 0 || mano || S.solo) { TV.U.on.value = Math.max(mano ? 0 : enc, tk); TV.U.t.value = reloj; TV.U.nieve.value = TV.plana ? 0 : tk > 0 ? tv.n : 1; if (TV.cristal) TV.cristal.specularIntensity = Math.max(0, 1 - TV.U.on.value * 8); }
    const col = az || (tv && tv.propio && tv.modo === 'propio') ? tv.col : S.col, par = az || quieto() || lisa ? 1 : 0.95 + 0.05 * Math.sin(reloj * 23) * Math.sin(reloj * 7.3); H.brillo.color.setRGB(0.25 + (col[0] / 255) ** 1.5, 0.27 + (col[1] / 255) ** 1.5, 0.34 + (col[2] / 255) ** 1.5);
    const cp = mano ? centroMano(C) : P[0].donde; H.brillo.position.copy(cp); H.brillo.position.z += mano ? 90 : 120; H.brillo.intensity = enc * par * (mano ? 5000 : 60000); if (az) { H.brillo.position.copy(TV.donde); H.brillo.position.z += 120; H.brillo.intensity = Math.max(mano ? 0 : enc, tk) * 60000; }
    // 5.19.0: la luz sigue a lo que sale en la tele y llega un poco más lejos. Con la tele apagada no hay nada de esto.
    const viva = H.viva = !!H.setup && RelicarioTele.ilumina() && (az || !mano); H.brillo.distance = viva ? 3200 : 1600; if (H.setup && H.setup.X.luz) H.setup.X.luz.tele = viva ? H.brillo : null;
    if (viva && H.brillo.intensity > 0) { if (az || (tv && tv.propio && tv.modo === 'propio')) { tv.alumbra(S.V.r, H.dt || 0.016); H.brillo.color.setRGB(...tv.luz); } else H.brillo.color.setRGB(...RelicarioTele.tono(col.map((x) => (x / 255) ** 2.2))); }
    H.lamp.intensity = lerp(8.5, 6, enc); const Y = H.setup, dk = S.dk || 0; if (Y) Y.C4.brillo(lerp(1, 0.72, enc * (1 - dk)));
    // Cámara: el conjunto, un acercamiento a la jugada y dentro de la pantalla.
    const cam = H.cam, as = cam.aspect, lejos = as < 1 ? 0.99 / as : Math.max(1, 1.62 / as), ce = suave(...K.cam, t), jug = ss(K.vuela[0], K.mete[0], t) * (1 - ce), giro = 1 - ce; cam.fov = lerp(24, 26, ss(0, 1, kt));
    if (Y) Y.X.camara(PA, PB, as, S.ox * giro, S.oy * giro, true); // con tu setup se empieza viéndolo entero
    if (mano) { (Y ? A.copy(PA) : A.set(CX - 70 + S.ox * 130 * giro, 575 + S.oy * 80 * giro, 1600 * lejos)).lerp(sa.set(CX - 40 + S.ox * 90 * giro, 330 + S.oy * 60 * giro, 420 + 560 * lejos), jug); }
    else (Y ? A.copy(PA) : A.set(CX - 70 + S.ox * 130 * giro, 575 + S.oy * 80 * giro, 1600 * lejos)).lerp(sa.set(CX - 70 + S.ox * 130, 560 + S.oy * 80, (C.abre1 === 'bandeja' || C.traga ? 965 : 900) * lejos), jug);
    // Al elegir, la cámara se echa atrás lo justo para que los botones y la barra de ayudas queden debajo de la pantalla, sin taparla.
    const alto = S.V.r.domElement.clientHeight || 720, el = S.el || 0, pie = Math.min(0.34, 152 / alto) * el, hueco = 1 / (1 - pie - 0.03 * el);
    const tg = Math.tan((26 * Math.PI) / 360); let dz, dir;
    if (mano) { const n = P.length, larga = C.n === 'gb' || C.n === 'gbc' ? el : 0; if (larga) cp.lerp(C.R.position, larga); dir = C.concha ? sa.set(0, 0.42, 1).normalize() : sa.set(0, 0, 1).applyQuaternion(C.poseJuega); dz = Math.max(C.radio * (C.concha ? lerp(0.84, 0.9, el) : lerp(0.8, 0.98, larga)) * hueco, (C.radio * 1.02) / as) / tg; } else { dir = sa.set(0, 0, 1); const p = P[0]; dz = ((p.tam[1] * p.cubre) / 2 / tg) * Math.max(1.02 * hueco, ((p.tam[0] / p.tam[1]) * 1.02) / as); }
    B3.copy(cp).addScaledVector(dir, dz); A.lerp(B3, ce); cam.position.copy(A);
    (Y ? B3.copy(PB) : B3.set(as < 1 ? CX + 118 : CX + 20, as < 1 ? 120 : 180, 0)).lerp(mano ? sa.set(CX + 5, 232, 400) : sa.set(CX + 45, C.alto > 150 ? 150 : C.abre1 === 'bandeja' || C.traga ? 112 : 128, 30), jug).lerp(cp, ce); if (gol) B3.y += gol * 1.5; if (dk) { Y.X.camara(PA, PB, as, S.ox, S.oy); cam.position.lerp(PA, dk); B3.lerp(PB, dk); } const lk = S.lk || 0; if (lk) { cam.position.lerp(L.p, lk); B3.lerp(L.m, lk); } cam.lookAt(B3);
    const vy = 500 * (pie - 0.03 * el) * ce * (1 - dk) * (1 - lk) + (dk ? 1000 * Y.X.sube() * dk : 0); if (pie || vy) cam.setViewOffset(1000 * as, 1000, 0, vy, 1000 * as, 1000); else if (cam.view && cam.view.enabled) cam.clearViewOffset(); cercano(cam, !!Y && dk === 1); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    if (S.solo) return;
    // Caja: de tu mano (como la traías de la estantería) a la mesa, ya cerrada.
    const G = f.grp, [W, Al] = [f.caras.W, f.caras.H], [p0, q0] = mano0(f), kv = f.real && !mano ? [0.12, 1.3] : K.vuelve, vu = suave(...kv, t), vida = quieto() ? 0 : Math.sin(reloj * 0.9);
    A.set(CX + 285 + (C.n === 'x360' || C.n === 'ps4' || C.n === 'ps3' || C.n === 'ps2' || C.n === 'xbox' ? 20 : 0), Al / 2, 92); G.position.lerpVectors(p0, A, vu); G.position.y += Math.sin(Math.PI * vu) * 25; G.quaternion.copy(q0).slerp(qb.setFromEuler(E3.set(0, -0.42, 0)), vu); G.scale.set(1, 1, 1);
    if (kt < 1 && S.rel) { // viene de la estantería: mismo sitio en pantalla, y de ahí a la mano
      const e = suave(0.45, 1, kt); qa.copy(cam.quaternion).multiply(S.rel.q); A.copy(S.rel.p).applyQuaternion(cam.quaternion).add(cam.position); G.position.lerpVectors(A, sa.copy(G.position), e); G.quaternion.copy(qa.slerp(qb.copy(G.quaternion), e)); G.scale.copy(S.rel.s).lerp(sa.set(1, 1, 1), e);
    }
    f.pon(1 - tr(kv[0], kv[0] + 0.85, t), S.sin, 1 - ss(0, 1, kt));
    // El juego: con la caja hasta que sale volando.
    const M = f.sop, fl = suave(...K.vuela, t);
    if (fl <= 0) { if (M.parent !== f.gu) { f.gu.add(M); M.position.set(0, 0, 0); M.quaternion.identity(); M.scale.setScalar(1); } M.visible = true; } else {
      const [s0, sq, se] = salida(); if (M.parent !== H.sc) H.sc.add(M);
      const as2 = C.asiento.clone(); if (C.apoya) as2.y += (f.sop.userData.size[1] * C.escala) / 2; if (M.userData.alto) as2.y += (M.userData.alto * C.escala) / 2; as2.addScaledVector(C.entra, 1 - baja); if (C.sigue) as2.add(C.sigue(o, sa)); C.R.localToWorld(as2);
      M.position.lerpVectors(s0, as2, fl); const ar = Math.sin(Math.PI * fl); if (f.real && !mano) { M.position.y -= ar * 30; M.position.z += ar * (C.tapa ? 240 : 150); } else { M.position.y += ar * (mano ? 26 : 60); M.position.z += ar * (mano ? 30 : 40); } // el disco sale por delante de su caja, sin atravesarla
      C.R.getWorldQuaternion(qa).multiply(C.giro); M.quaternion.copy(sq).slerp(qa, ss(0.1, 1, fl)); M.scale.copy(se).lerp(sa.setScalar(C.escala), fl);
      if (C.disco && !C.traga) { const gi = Math.max(0, Math.min(t, K.fin) - K.pow); M.rotateZ(-gi * gi * 3); }
      M.visible = !(C.disco && ((C.traga && baja >= 1) || (K.cierra && t > K.cierra[1])));
    }
  }
  const cm = []; function centroMano(C) { const v = cm[0] || (cm[0] = new T.Vector3()), a = new T.Vector3(); if (C.foco) return C.R.localToWorld(v.copy(C.foco)); v.set(0, 0, 0); for (const p of C.pantallas) { p.pan.geometry.boundingBox || p.pan.geometry.computeBoundingBox(); p.pan.geometry.boundingBox.getCenter(a); v.add(p.pan.localToWorld(a)); } return v.multiplyScalar(1 / C.pantallas.length); }

  // ---------- Arranque: tu vídeo, tu sonido, o solo la pantalla de título ----------
  function arranque() {
    if (S.boot) return; const s = S, m = s.medios || {}, b = (s.boot = { listo: false }); const fin = () => { if (b.listo) return; b.listo = true; clearTimeout(b.tope); if (S === s && b.tx) { emite(s.C, s.tx); s.col = s.tx.col; } if (b.el) b.el.pause(); if (b.tx) b.tx.dispose(); };
    b.fin = fin; const vol = ui().sounds === false ? 0 : Math.min(1, volumen());
    if (m.video) {
      const v = document.createElement('video'); v.crossOrigin = 'anonymous'; v.playsInline = true; v.volume = vol; v.src = m.video; v.onended = fin; v.onerror = fin; b.el = v; b.tope = setTimeout(fin, 60000); const reloj = setTimeout(() => { if (!b.tx) fin(); }, 4000);
      v.onplaying = () => { if (b.tx || b.listo || S !== s) return; clearTimeout(reloj); if (!v.videoWidth) { b.tx = null; return; } b.tx = new T.VideoTexture(v); b.tx.generateMipmaps = false; b.tx.minFilter = T.LinearFilter; emite(s.C, { t: b.tx, ima: v.videoWidth / v.videoHeight || 4 / 3 }); };
      v.play().catch(fin);
    } else if (m.sound) { const a = new Audio(m.sound); a.volume = vol; a.onended = fin; a.onerror = fin; b.el = a; b.tope = setTimeout(fin, 12000); a.play().catch(fin); } else b.tope = setTimeout(fin, 3400);
  }
  // Al empezar, cómo se sale; se quita solo.
  let nota = null;
  // 4.17.1: en la recreativa, con las teclas de RetroArch y más rato, que Neo Geo tarda en arrancar. «Un toque»: manteniendo Start, FinalBurn Neo abre el
  // menú de servicio de la máquina.
  function avisa() { const host = S.V.r.domElement.closest('.e3-screen'); if (!host) return; if (!nota) { nota = document.createElement('div'); nota.className = 'e3-nota'; } nota.innerHTML = (S.maq ? '<b>Select</b> (Mayús derecha) echa la moneda. <b>Start</b> (Intro) empieza: un toque, sin mantenerlo.<br>' : '') + 'Para salir, mantén <b>Select</b> + <b>Start</b> un segundo' + (S.maq ? ', o usa <b>Esc</b>' : ''); if (nota.parentNode !== host) host.append(nota); nota.getBoundingClientRect(); nota.classList.add('on'); clearTimeout(avisa.t); avisa.t = setTimeout(() => nota.classList.remove('on'), S.maq ? 14000 : 5000); }
  const callaBoot = () => { if (S && S.boot) { S.boot.fin(); S.boot = null; } };
  // 3.6.1: con la consola encendida eliges si el emulador se abre a pantalla completa o en su ventana. Se recuerda (config.ui.jugarPantalla).
  const PANTALLA = [['escena', 'En la consola'], ['completa', 'Pantalla completa'], ['ventana', 'En ventana']];
  // «En la consola» va con RetroArch; con los demás emuladores quedan las otras dos.
  const modos = () => PANTALLA.filter(([id]) => id !== 'escena' || (S && S.ra)), pantalla = () => { const l = modos(), q = ui().jugarPantalla; return l.some(([id]) => id === q) ? q : l[0][0]; };
  const eligiendo = () => !!(S && S.fase === 'quieta' && S.rom);
  let caja = null;
  function elegir() {
    const ver = eligiendo(), host = ver && S.V.r.domElement.closest('.e3-screen');
    if (!host) { if (caja) caja.classList.remove('on'); return; }
    if (!caja || caja.parentNode !== host) {
      if (caja) caja.remove(); caja = document.createElement('div'); caja.className = 'e3-emu';
      for (const [id, t] of PANTALLA) { const b = document.createElement('button'); b.type = 'button'; b.dataset.id = id; b.textContent = t; b.onclick = () => { b.blur(); if (!eligiendo()) return; ponPantalla(id); lanza(); }; caja.append(b); }
      host.append(caja); caja.getBoundingClientRect(); // que entre con su fundido
    }
    for (const b of caja.children) { b.hidden = !modos().some(([id]) => id === b.dataset.id); b.classList.toggle('on', b.dataset.id === pantalla()); } caja.classList.add('on');
  }
  function ponPantalla(id) { if (id === pantalla()) return; B.config.ui.jugarPantalla = id; if (api && api.saveConfig) api.saveConfig(B.config); elegir(); }
  function reposo() { S.fase = 'quieta'; S.esc = false; elegir(); B.hints(); }
  // La primera vez del día RetroArch puede tardar medio minuto en abrir su ventana (5.0.1): se avisa para que no parezca colgado.
  async function abreEmu(g, modo) {
    const t = modo === 'escena' ? setInterval(() => B.toast('RetroArch está tardando en abrirse. Espera, que el juego sale aquí'), 7000) : 0;
    try { return await RelicarioRA.jugar(g, modo); } finally { clearInterval(t); }
  }
  async function lanza() {
    const s = S; s.fase = 'jugando'; s.esc = pantalla() === 'escena'; elegir(); B.hints(); const ok = window.RelicarioRA && RelicarioRA.jugar ? await abreEmu(s.g, pantalla()) : false; if (S !== s) return;
    if (!ok && s.fase === 'jugando') return reposo();
    if (s.esc && s.fase === 'jugando') dentro(s, ok.ventana);
  }
  // ---------- Jugar en la propia tele o portátil (juego-escena.js) ----------
  async function dentro(s, id) {
    if (!id) { s.esc = false; B.toast('No encuentro la ventana del emulador: se queda en su ventana'); return; }
    const J = (s.juego = {}), sigue = () => S === s && s.juego === J && s.fase === 'jugando';
    try {
      J.st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: id, minFrameRate: 60, maxFrameRate: 60, maxWidth: 1920, maxHeight: 1440 } } });
      if (!sigue()) return sale(s);
      const v = (J.v = document.createElement('video')); v.muted = true; v.playsInline = true; v.srcObject = J.st; J.tope = setTimeout(() => { if (sigue() && !J.tx) { sale(s); B.toast('No llega la imagen del emulador: se queda en su ventana'); } }, 15000);
      const cada = () => {
        if (!sigue()) return; v.requestVideoFrameCallback(cada);
        const w = v.videoWidth, h = v.videoHeight; if (!w || h < 60) return;
        if (!J.tx || J.w !== w || J.h !== h) { const viejo = J.tx; J.w = w; J.h = h; J.tx = new T.VideoTexture(v); J.tx.generateMipmaps = false; J.tx.minFilter = T.LinearFilter; if (s.maq) { J.tx.colorSpace = T.SRGBColorSpace; s.maq.c.M.imagen(J.tx, w / h); } else emite(s.C, { t: J.tx, ima: w / h }); if (viejo) viejo.dispose(); clearTimeout(J.tope); if (!J.ya) { J.ya = true; S.V.r.domElement.closest('.e3-screen').classList.add('e3-jugando'); avisa(); } if (!s.maq) elegir(); }
      };
      v.requestVideoFrameCallback(cada); await v.play();
    } catch (e) { console.error('Jugar en la consola:', e); if (sigue()) { sale(s); B.toast('No se puede llevar la imagen a la consola: se queda en su ventana'); } }
  }
  function sale(s, foco) {
    const J = s.juego, host = s.V.r.domElement.closest('.e3-screen'); s.juego = null; s.esc = false; if (host) host.classList.remove('e3-jugando'); if (nota) nota.classList.remove('on'); if (api && api.retro) api.retro('suelta', !!foco); if (!J) return; clearTimeout(J.tope); if (J.st) J.st.getTracks().forEach((t) => t.stop()); if (J.v) J.v.srcObject = null;
    if (s.maq) { if (s.maq.c.M && s.maq.c.M.imagen) s.maq.c.M.imagen(null); } else if (S === s) { emite(s.C, s.tx); s.col = s.tx.col; } if (J.tx) J.tx.dispose();
  }
  // Select + Start un segundo: cierra el emulador y se vuelve a la consola con el juego metido.
  function combo() {
    const J = S.juego; let p = false; for (const g of navigator.getGamepads()) if (g && g.buttons[8] && g.buttons[8].pressed && g.buttons[9] && g.buttons[9].pressed) p = true;
    if (!p) J.combo = 0; else if (!J.combo) J.combo = performance.now(); else if (J.combo > 0 && performance.now() - J.combo > 1000) { J.combo = Infinity; cierra(S); }
  }
  // Cierra el emulador; si a los 5 segundos sigue abierto (pregunta algo, se ha colgado), se le deja delante para verlo.
  function cierra(s) { api.retro('cierra'); setTimeout(() => { if (S === s && s.juego) { sale(s); B.toast('El emulador sigue abierto: ciérralo desde su ventana'); } }, 5000); }
  // La luz del cuarto sigue lo que sale en la pantalla.
  let mini = null;
  function ambiente(dt) {
    const J = S.juego; if (!J.tx) return; if (!mini) { const c = document.createElement('canvas'); c.width = c.height = 2; mini = c.getContext('2d', { willReadFrequently: true }); }
    if (performance.now() - (J.luz || 0) > 160) { J.luz = performance.now(); try { mini.drawImage(J.v, 0, 0, 2, 2); const d = mini.getImageData(0, 0, 2, 2).data; J.meta = [0, 1, 2].map((i) => (d[i] + d[i + 4] + d[i + 8] + d[i + 12]) / 4); } catch (e) { /* nada */ } }
    if (J.meta) { const k = 1 - Math.exp(-dt * 7); S.col = S.col.map((x, i) => x + (J.meta[i] - x) * k); }
  }
  if (api && api.onJugarCerrado) api.onJugarCerrado(() => { if (S && S.juego) sale(S, true); else if (api.retro) api.retro('suelta', true); if (S && S.fase === 'jugando') { luces(); if (S.maq) otraVez(); else reposo(); } });

  function hitos() {
    const { C } = S, K = C.K, l = [[K.vuela[0] + 0.1, 'vuela'], [K.pow, 'clic'], [K.tv, C.tipo === 'mano' || teleDe(C).plana ? 'nada' : 'tele']];
    if (C.tapa) l.push([0.02, 'clic'], [K.golpe, 'posa'], [K.cierra[1] - 0.03, 'tapa']); else if (C.abre1 === 'bandeja') l.push([0.02, 'motor'], [K.golpe, 'posa'], [K.cierra[0], 'motor']); else if (C.traga) l.push([K.mete[0] + 0.1, 'traga']);
    else { l.push([K.mete[0] + (K.mete[1] - K.mete[0]) * 0.45, 'toca'], [K.golpe, C.tipo === 'mano' ? 'clip' : 'encaja']); if (C.abre1) l.push([0.02, 'abre'], [K.cierra[1] - 0.03, 'tapa']); if (K.hunde) l.push([K.hunde[1], 'encaja']); if (C.concha) l.push([K.abre[1] - 0.1, 'clip']); }
    if (C.disco) l.push([K.pow + 0.1, 'gira']); return l;
  }
  // Un fotograma. Devuelve true si se ha encargado de dibujar (la estantería no pinta nada).
  let baja = 0, nS = 0;
  function paso(dt, reloj, estanteria) { const si = paso1(dt, reloj, estanteria), l = si && S && H && H.setup && H.setup.X.album; if (l && l.activo && S.k >= 0.45) l.pinta(dt); return si; } // el álbum de cartas, por delante de lo que haya
  function paso1(dt, reloj, estanteria) {
    if (!S || S.fase === 'espera' || S.fase === 'vuelve') return false; if (!A) nuevos(); if (S.solo) return soloCuarto(dt, reloj, estanteria); cada(dt); const { V, C, f } = S, r = V.r, K = C.K;
    if (S.juego) { combo(); ambiente(dt); } else if (S.fase === 'jugando' && ++baja % 30) return true; // con el emulador delante, casi parado
    const antes = S.t; if (S.v) {
      S.t = lim(S.t + dt * S.v, -ANTES, K.fin); const lo = Math.min(antes, S.t), hi = Math.max(antes, S.t);
      for (const [h, s] of hitos()) if (h > lo && h <= hi && s !== 'nada' && !(S.v < 0 && /tele|gira|vuela/.test(s))) suena(s);
      if (S.v > 0 && antes < K.tv && S.t >= K.tv) arranque();
      if (S.v < 0 && antes > K.golpe && S.t <= K.golpe) S.g3 = 0;
    }
    if (S.fase === 'va' && S.v > 0 && S.t >= K.fin && S.boot && S.boot.listo) { S.v = 0; reposo(); }
    if (S.v < 0 && S.t <= -ANTES) { const s = S; S = null; apagaTele(); f.gu.add(f.sop); f.sop.position.set(0, 0, 0); f.sop.quaternion.identity(); f.sop.scale.setScalar(1); f.sop.visible = true; if (f.grp.parent !== V.cajas) V.cajas.add(f.grp); s.C.R.visible = !!D; r.autoClear = true; r.setClearColor(0x000000, 0); if (window.Music) Music.duck(false); s.alSalir && s.alSalir(); return false; }
    { const a = S.fase === 'va' || (S.juego && S.juego.tx) ? 0 : 1, e = S.e0 = lim((S.e0 || 0) + (a ? dt : -dt) / 0.7, 0, 1); S.el = suave(0, 1, e); }
    if (H.setup) { const a = S.fase === 'deco' ? 1 : -1; S.d0 = lim((S.d0 || 0) + (dt * a) / 1.1, 0, 1); S.dk = suave(0, 1, S.d0); if (S.v) H.setup.C4.roce(); if (!S.juego) ST().paso(dt, reloj); }
    S.k = tr(-ANTES, 0, S.t); S.sin = reloj; r.autoClear = false; const k = S.k, cuarto = k >= 0.45;
    mira2(dt);
    if (!cuarto) {
      if (f.grp.parent !== V.cajas) { V.cajas.add(f.grp); if (f.sop.parent !== f.gu) f.gu.add(f.sop); }
      estanteria(dt, reloj); f.grp.updateMatrixWorld(true); V.cam.updateMatrixWorld(); const m = new T.Matrix4().copy(V.cam.matrixWorldInverse).multiply(f.grp.matrixWorld), p = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3(); m.decompose(p, q, s); S.rel = { p, q, s };
      r.setClearColor(0x000000, 0); r.clear(); f.grp.visible = false; r.shadowMap.needsUpdate = true; if (D) { pintaFoto(r, 1, 1); r.clearDepth(); baldaBajo(V, suave(0, 0.42, k)); r.render(V.sc, V.cam); baldaBajo(V, 0); } else { r.render(V.sc, V.cam); H.vm.opacity = ss(0, 0.4, k); r.render(H.velo, H.vc); } r.clearDepth();
      const v = V.cajas.children.map((x) => x.visible); V.cajas.children.forEach((x) => { x.visible = x === f.grp; }); V.balda.visible = false; r.render(V.sc, V.cam); V.cajas.children.forEach((x, i) => { x.visible = x === f.grp || v[i]; }); V.balda.visible = true;
    } else {
      if (f.grp.parent !== H.sc) { H.sc.add(f.grp); } f.grp.visible = true; f.ab.visible = true; f.caja.visible = false; if (H.cam.aspect !== V.cam.aspect) H.cam.aspect = V.cam.aspect; pose(S.t, reloj);
      r.setClearColor(0x050608, 1); if (k >= 1 && parado() && enHD(V)) return true; r.clear();
      const en = ss(0.5, 1, k), quietas = !S.v && !C.tipo; if (H.setup) r.shadowMap.needsUpdate = true; else if (!quietas) r.shadowMap.needsUpdate = S.v !== 0 || baja++ % 6 === 0; // con tu setup, cada luz dice cuándo repite su sombra
      if (en < 1) { if (D && S.v < 0 && !S.foto) { S.foto = true; posaFoto(); } f.grp.visible = false; r.render(H.sc, H.cam); if (D) pintaFoto(r, 1, 1 - en); else { H.vm.opacity = 1 - en; r.render(H.velo, H.vc); } r.clearDepth(); f.grp.visible = true; const mv = H.mundo.visible; H.mundo.visible = false; r.shadowMap.needsUpdate = false; r.render(H.sc, H.cam); H.mundo.visible = mv; } else r.render(H.sc, H.cam);
    }
    return true;
  }
  // Sacando el juego, la foto se repite con la consola que hay ahora, sin la caja que vuela.
  function posaFoto() { const g = S.f.grp, m = S.f.sop, a = g.visible, b = m.visible; g.visible = false; if (m.parent === H.sc) m.visible = false; fotografia(S.V.r); g.visible = a; m.visible = b; }
  // A acelera (o se salta el arranque); B lo saca; el resto no hace nada mientras tanto.
  function accion(a) {
    if (!S) return false; if (S.fase === 'espera') { if (a === 'back') { const s = S; S = null; if (s.directo && s.alSalir) { directo = false; s.alSalir(); } } return true; }
    if (S.fase === 'estar') {
      if (/^(music|musicHold|mute|song)$/.test(a)) return false; // otra canción, silenciar: como en cualquier pantalla
      if (a === 'left' || a === 'right') { const d = a === 'left' ? -1 : 1; let i = hacer + d; while (HACER[i] && !sale1(i)) i += d; if (HACER[i]) { hacer = i; menu(); B.play('move'); B.hints(); } }
      else if (a === 'accept') haz(HACER[hacer][0]); else if (a === 'menu') aEstanteria(); else if (a === 'pagePrev' || a === 'pageNext') quedarse(false); else if (a === 'mark') haz('decorar'); else if (a === 'back') { S.fase = 'va'; S.v = -1; S.foto = true; menu(); B.play('back'); B.hints(); }
      return true;
    }
    if (S.fase === 'libre') {
      if (/^(song|mute|musicHold)$/.test(a) || (a === 'music' && !tv.hay())) return false; tocado(); if ((a === 'prev' || a === 'next') && H.setup && !RelicarioLibre.teclado) { pared(a === 'next' ? 1 : -1); return true; } if (/^page/.test(a)) { const m = RelicarioLibre.pide(); if (!m.z) L.acerca(a === 'pageNext' ? 0.25 : -0.3); return true; } /* tocando la ayuda de abajo */ if (a === 'back') vuelveBotones(); else if (a === 'accept' && tv.hay()) { B.play('move'); tv.otro(); } else if (a === 'mark') { tv.alterna(); B.play('accept'); if (RelicarioTele.activa() && !tv.hay()) B.toast('Aún no tienes vídeos de juegos descargados'); B.hints(); } else if (a === 'music' && tv.hay()) { tv.voz(); B.play('move'); B.hints(); } else if (/^(up|down|left|right|prev|next)$/.test(a) && RelicarioLibre.teclado) ayuda('tecla'); return true;
    }
    if (S.fase === 'quieta' && (a === 'music' || a === 'pagePrev' || a === 'pageNext')) { B.play('accept'); quedarse(a === 'music'); return true; }
    if (S.fase === 'deco') { if (/^(up|down|left|right|accept)$/.test(a)) S.suelta = false; return ST().accion(a); } if (S.fase === 'viste' || S.fase === 'vuelve') return true;
    if (S.fase === 'maquina') {
      if (/^(music|musicHold|mute|song)$/.test(a)) return false; const m = S.maq, n = m.l.length;
      if (a === 'left' || a === 'right') { if (n > 1) { m.i = (m.i + (a === 'left' ? n - 1 : 1)) % n; cartel(); B.play('move'); } } else if (a === 'accept') echaMoneda(); else if (a === 'back') dejaMaquina(); return true;
    }
    if (S.maq) { if (a === 'back' && S.juego) cierra(S); return true; }
    if (S.solo) { if (a === 'back' && S.v > 0) { S.v = -1.6; B.play('back'); } return true; }
    if (a === 'mark' && S.fase === 'quieta' && puedeDecorar()) { B.play('accept'); decoraDentro(); return true; }
    const K = S.C.K;
    if (eligiendo() && /^(left|right|up|down)$/.test(a)) { const l = modos().map(([x]) => x), id = l[lim(l.indexOf(pantalla()) + (a === 'left' || a === 'up' ? -1 : 1), 0, l.length - 1)]; if (id !== pantalla()) { ponPantalla(id); B.play('move'); } return true; }
    if (a === 'accept') { if (S.fase === 'va' && S.v > 0) { if (S.t >= K.tv + 0.3) { if (S.boot) S.boot.fin(); S.v = 2.5; } else S.v = 3; } else if (S.fase === 'quieta' && S.rom) lanza(); else if (S.v < 0) { /* ya sale */ } B.hints(); return true; }
    if (S.fase === 'jugando' && S.esc) { if (a === 'back' && S.juego) cierra(S); return true; } // Esc con relicario delante
    if (a === 'back') { if (S.v < 0) S.v = -4; else { if (S.t > K.tv) suena('apaga'); callaBoot(); S.fase = 'va'; S.v = -2.1; elegir(); } B.hints(); return true; }
    return true;
  }
  const hints = () => { if (S.fase === 'libre') return [['L', 'Moverte'], ['R', 'Girar'], ['LT RT', 'Alejar y acercar'], ...(H.setup ? [['LB RB', 'Otra pared']] : []), ...(tv.hay() ? [['A', 'Otro vídeo'], ['Y', tv.oye() ? 'Silenciar la tele' : 'Oír la tele']] : []), ['X', RelicarioTele.activa() ? 'Quitar vídeos' : 'Poner vídeos'], ['B', 'Volver']]; if (S.fase === 'estar') return [['◀ ▶', 'Elegir'], ['A', HACER[hacer][1]], ['LT RT', 'Alejar y acercar'], ['B', 'Salir']]; if (S.fase === 'maquina') return [...(S.maq.l.length > 1 ? [['◀ ▶', 'Otro juego']] : []), ['A', 'Jugar'], ['B', 'Volver']]; if (S.fase === 'deco') return ST().hints(); if (S.fase === 'espera' || S.fase === 'viste' || S.fase === 'vuelve' || S.solo) return [['B', 'Volver']]; if (S.fase === 'jugando') return [['B', 'Sacar el juego']]; if (S.fase === 'quieta') return [...(S.rom ? [['◀ ▶', 'Elegir'], ['A', 'Jugar']] : []), ...(puedeDecorar() ? [['X', 'Decorar']] : []), ['Y', 'Quedarme aquí'], ['B', 'Sacar el juego']]; return S.v < 0 ? [['B', 'Más rápido']] : [['A', 'Acelerar'], ['B', 'Sacar el juego']]; };
  B.registerSetting({ label: 'Meter en la consola', section: 'pantalla', value: () => (activa() ? 'Sí' : 'No'), change: () => { B.config.ui.meterConsola = !activa(); } });
  window.RelicarioMeter = { get detras() { return !!D; }, fondo, vuelve, clic, apunta, arrastra, rueda, finArrastra() { if (S) { S.arr = false; if (libre()) S.V.r.domElement.style.cursor = 'grab'; } }, deja() { if (D) suelta(S && S.V); D = null; directo = false; }, puede, prepara, entra, decora, puedeDecorar, paso, accion, hints, get activo() { return !!S; }, get parado() { return parado(); }, get tapa() { return !!D || !!(S && S.fase !== 'espera' && S.k >= 0.45); }, get donde() { return !S ? 'balda' : S.juego ? 'juego' : S.fase === 'espera' || S.fase === 'viste' || S.fase === 'jugando' || S.v ? 'espera' : 'cuarto'; }, get eligiendo() { return eligiendo(); }, get dentro() { return !!(S && S.fase === 'jugando' && S.esc); }, raton(x, y) { if (S) { S.mx = x; S.my = y; } }, corta() { if (!S) return; apagaTele(); S.V && S.V.r.domElement.closest('.e3-screen') && S.V.r.domElement.closest('.e3-screen').classList.remove('e3-solo'); if (notaL) notaL.classList.remove('on'); if (titulo) { titulo.g = null; titulo.classList.remove('on'); } if (ST()) ST().corta(); callaBoot(); if (S.maq) { if (S.juego) sale(S); if (H.setup) H.setup.X.delante(null); } if (S.solo) { S.C.R.visible = false; S.V.r.autoClear = true; S.V.r.setClearColor(0, 0); if (window.Music) Music.duck(false); } else if (S.C) { const { V, f } = S; if (S.juego) sale(S); if (f.gu) { f.gu.add(f.sop); f.sop.position.set(0, 0, 0); f.sop.quaternion.identity(); f.sop.scale.setScalar(1); f.sop.visible = true; } if (f.grp) V.cajas.add(f.grp); S.C.R.visible = false; V.r.autoClear = true; V.r.setClearColor(0, 0); if (window.Music) Music.duck(false); } S.fase = 'fin'; menu(); cartel(); S = null; elegir(); }, _test: { get L() { return L; }, get tv() { return tv; }, get S() { return S; }, get H() { return H; } } };
})();
