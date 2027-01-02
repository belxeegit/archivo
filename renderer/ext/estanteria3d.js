// relicario 3.5.0 (3.6.0: jugar desde la caja abierta) — Tu estantería en 3D: tus juegos de lomo en una balda. El elegido sale, gira y enseña la portada; con A
// se abre y sale su cartucho o su disco. Son las mismas cajas y cartuchos de «Ver en 3D» (visor3d.js, cartuchos3d.js).
// Se abre desde «Tus juegos» (baldas Discos, Cartuchos y Todos, o como las organices con Y) y desde «Mis estanterías» → «Ver en 3D» (una balda por estantería).
//
// Para que vaya fluida con miles de juegos:
//  · Las imágenes se leen, se recortan y se encogen en dos hilos aparte (Worker); la ventana solo las recibe hechas.
//  · Solo existen las cajas que se ven. Las de lomo son dos piezas; la caja entera se monta para la elegida y las de al lado.
//  · A la gráfica se sube como mucho una textura grande por fotograma.
//  · Al pasar deprisa las cajas solo asoman; la portada sale al parar. Si el equipo va justo, baja la nitidez él solo.
(() => {
  const B = window.Boxshelf;
  if (!B) return; // visor3d.js se carga después (van por orden alfabético): se usa ya con la pantalla abierta
  const SCR = 'estanteria3d';
  const quieto = () => document.documentElement.classList.contains('reduce-motion');
  const lerp = (a, b, k) => a + (b - a) * k, lim = (v, a, b) => Math.max(a, Math.min(b, v));
  const ss = (a, b, x) => { x = lim((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const platOf = (g) => (B.library.platforms || []).find((p) => p.id === g.platform) || { id: g.platform, name: g.platform };
  const titleOf = (g) => String(g.title || '').replace(/ - /g, ': ');

  // 3.14.0: el manual, fuera de la caja (manual3d.js).
  const ML = () => window.RelicarioManual, leyendo = () => !!(ML() && ML().activo);

  // ---------- Hilos aparte: de los archivos a las caras ya hechas ----------
  // «lomo»: solo el lomo de pie, pequeño. «caras»: portada, trasera y lomo. Van del revés en vertical, como las pide WebGL.
  function hilo() {
    const lee = async (u) => {
      if (!u) return null;
      try { const r = await fetch(u); if (!r.ok) return null; const b = await createImageBitmap(await r.blob()); b.naturalWidth = b.width; b.naturalHeight = b.height; return b; } catch (e) { return null; }
    };
    const da = (c, w, h) => { const o = new OffscreenCanvas(w || c.width, h || c.height), x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; x.translate(0, o.height); x.scale(1, -1); x.drawImage(c, 0, 0, o.width, o.height); return o.transferToImageBitmap(); };
    // Juego sin portada: una caja lisa con su título.
    const sinPortada = (t, col) => {
      const c = new OffscreenCanvas(700, 980), x = c.getContext('2d'); c.naturalWidth = 700; c.naturalHeight = 980;
      x.fillStyle = col || '#23262e'; x.fillRect(0, 0, 700, 980); x.fillStyle = isLight(col || '#23262e') ? '#1b1c20' : '#fff'; x.font = '700 58px sans-serif'; x.textAlign = 'center';
      let l = '', y = 400; for (const p of t.split(' ')) { if (l && x.measureText(l + ' ' + p).width > 600) { x.fillText(l, 350, y); y += 72; l = p; } else l = l ? l + ' ' + p : p; }
      x.fillText(l, 350, y); return c;
    };
    self.onmessage = async ({ data: { id, tipo, g, M, u, ancho, alto } }) => {
      try {
        let sp = await lee(u.spine); if (sp && isChroma(sp)) sp = null;
        if (tipo === 'lomo' && sp) {
          let c = canvasOf(sp, null, sp.width > sp.height ? 90 : 0, 1400);
          if (M.carton) { // el lomo corto de una caja apaisada (Nintendo 64…) se alarga por su parte lisa en vez de estirarse
            if (c.height / c.width < (alto / ancho) * 0.82) { const t = tira(canvasOf(sp, null, sp.width > sp.height ? 0 : -90, 1400), alto / ancho); if (t) c = canvasOf(Object.assign(t, { naturalWidth: t.width, naturalHeight: t.height }), null, 90, 1400); } else c = lomoJusto(c, ancho / alto);
          }
          const im = da(lomoJusto(c, M.justo), ancho, alto);
          return self.postMessage({ id, lomo: im, col: M.plastic || edgeColor(sp, 'all') }, [im]);
        }
        const [cov, back, full] = await Promise.all([lee(u.cover), tipo === 'lomo' ? null : lee(u.back), !sp || !u.back ? lee(u.full) : null]);
        const c = boxFaces({ cov, back, spine: sp, full, ed: u.ed, eds: u.eds }, g, M, 1024) || boxFaces({ cov: sinPortada(String(g.title), M.plastic), back, spine: sp, full }, g, M, 1024);
        if (tipo === 'lomo') {
          const s = c.spine; s.naturalWidth = s.width; s.naturalHeight = s.height;
          const im = da(c.land ? canvasOf(s, null, 90, 1400) : s, ancho, alto);
          return self.postMessage({ id, lomo: im, col: c.right }, [im]);
        }
        const im = [da(c.front), da(c.back), da(c.spine), ...(c.end ? [da(c.end)] : [])];
        self.postMessage({ id, caras: { W: c.W, H: c.H, depth: c.depth, land: c.land, dos: c.dos, col: [c.right, c.left, c.top, c.bottom], im } }, im);
      } catch (e) { self.postMessage({ id, error: String(e && e.message) }); }
    };
  }
  const H = { w: [], cola: new Map(), n: 0 };
  function hilos() {
    if (H.w.length) return;
    const src = `const document = { createElement: () => new OffscreenCanvas(1, 1) };\n${Visor3D.facesCode()}\n(${hilo})();`;
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    for (let i = 0; i < 2; i++) {
      const w = new Worker(url); w.job = null;
      w.onmessage = ({ data }) => { const j = w.job; w.job = null; reparte(); if (data.error) console.warn('estantería 3D', j && j.g.title, data.error); if (j) j.fin(data); };
      w.onerror = (e) => { console.warn('estantería 3D', e.message); const j = w.job; w.job = null; if (j) j.fin({ error: e.message }); reparte(); };
      H.w.push(w);
    }
  }
  // Se atiende primero lo más cercano al juego elegido.
  function reparte() {
    for (const w of H.w) {
      if (w.job || !H.cola.size) continue;
      let mejor = null; for (const j of H.cola.values()) if (!mejor || j.prio() < mejor.prio()) mejor = j;
      H.cola.delete(mejor.clave); w.job = mejor;
      const g = mejor.g, cover = B.portada(g), bx = B.boxArt(g, cover); // 3.11.1: caras de la misma edición que la portada. 3.12.1: la portada, la que elegiste en la ficha
      w.postMessage({ id: ++H.n, tipo: mejor.tipo, g: { title: g.title, platform: g.platform }, M: Visor3D.boxMeasures(g.platform),
        u: { cover, back: bx.back, spine: bx.spine, full: bx.full, ed: bx.ed, eds: bx.eds }, ancho: mejor.ancho, alto: mejor.alto });
    }
  }
  function pide(tipo, g, prio, fin, extra) { const clave = (extra && extra.clave) || tipo + g.id; H.cola.set(clave, { clave, tipo, g, prio, fin, ...extra }); reparte(); }

  // ---------- Escena ----------
  let V = null;
  async function escena() {
    if (V) return V;
    const { THREE: T, RoomEnvironment } = await Visor3D.three();
    if (V) return V;
    const r = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    RelicarioNitidez.deCerca(r); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.shadowMap.autoUpdate = false;
    r.toneMapping = T.ACESFilmicToneMapping; r.outputColorSpace = T.SRGBColorSpace; r.domElement.className = 'e3-canvas';
    const sc = new T.Scene(), pm = new T.PMREMGenerator(r); sc.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; sc.environmentIntensity = 0.42; pm.dispose();
    const key = new T.DirectionalLight(0xfff3e4, 2.6); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.6;
    Object.assign(key.shadow.camera, { left: -470, right: 470, top: 330, bottom: -200, near: 10, far: 1600 }); sc.add(key, key.target);
    const rim = new T.DirectionalLight(0xa9c6ff, 0.7), rimT = rim.target; sc.add(rim, rimT);
    const balda = new T.Group(); sc.add(balda);
    const tabla = new T.Mesh(new T.BoxGeometry(6000, 9, 230), new T.MeshStandardMaterial({ color: 0x08090b, roughness: 0.55, metalness: 0.1 })); tabla.position.set(0, -4.5, -95); tabla.receiveShadow = true;
    const canto = new T.Mesh(new T.BoxGeometry(6000, 0.7, 0.7), new T.MeshBasicMaterial({ color: 0x5c606b })); canto.position.set(0, -0.3, 20); balda.add(tabla, canto);
    // Caja de lomo: ancho 1 × alto 1 × fondo 1, apoyada en la balda y con el lomo delante. Dos piezas: el lomo y lo demás.
    const geo = new T.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, -0.5);
    const ix = [...geo.index.array], otro = ix.filter((_, i) => i < 24 || i >= 30); geo.setIndex([...otro, ...ix.slice(24, 30)]); geo.clearGroups(); geo.addGroup(0, 30, 0); geo.addGroup(30, 6, 1);
    const cajas = new T.Group(); sc.add(cajas);
    const Q = (x, y) => new T.Quaternion().setFromEuler(new T.Euler(x, y, 0));
    V = { T, r, sc, cam: new T.PerspectiveCamera(24, 16 / 9, 50, 6000), key, rim, rimT, balda, geo, cajas, Q, rc: new T.Raycaster(),
      deLado: Q(0, Math.PI / 2), dePie: new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(new T.Vector3(0, -1, 0), new T.Vector3(0, 0, 1), new T.Vector3(-1, 0, 0))), q: new T.Quaternion(), e: new T.Euler(),
      lados: new Map(), nitidez: Math.min(2, window.devicePixelRatio || 1), hd: false, talla: () => talla(true) }; // hd: el cuarto quieto, a toda la resolución de la pantalla (nitidez.js)
    return V;
  }
  const textura = (im, an = 8) => { const t = new V.T.Texture(im); t.flipY = false; t.colorSpace = V.T.SRGBColorSpace; t.anisotropy = an; t.needsUpdate = true; return t; };
  function lado(col, plastico) { const k = col + plastico; let m = V.lados.get(k); if (!m) V.lados.set(k, (m = new V.T.MeshStandardMaterial({ color: new V.T.Color(col), roughness: plastico ? 0.4 : 0.6 }))); return m; }
  const suelta = (o, tex) => o && o.traverse((x) => { if (x.geometry && x.geometry !== V.geo && !x.geometry.userData.comun) x.geometry.dispose(); for (const m of [x.material || []].flat()) { if (tex && m.map) m.map.dispose(); if (tex && m.normalMap) m.normalMap.dispose(); m.dispose(); } });

  // ---------- Estado ----------
  // baldas: [{ id, name, games, pre (dónde empieza cada caja, mm) }]. «vivas»: las que están saliendo o entrando.
  const E = { baldas: [], k: 0, i: 0, miga: ['Tus juegos'], x: 0, salta: true, tO: 0, yaw: 0, pit: 0, tY: 0, tP: 0, ult: 0, donde: new Map() };
  const luz = new Map();    // índice → caja de lomo a la vista
  const lomos = new Map();  // juego → { tex, col } (se reciclan los más viejos)
  const full = new Map();   // juego → { g, caras, grp, ab, … } caja entera
  const vivas = new Map();  // índice → { s, o }
  const subir = [];         // texturas que esperan turno para ir a la gráfica
  let el = null, raf = 0, reloj = 0, listo = 0, fondoT = 0, abT = 0, cargaT = 0;
  const bal = () => E.baldas[E.k], sel = () => { const b = bal(); return b && b.games[E.i]; };
  const med = new Map();
  const medida = (p) => { let m = med.get(p); if (!m) { const M = Visor3D.boxMeasures(p), L = M.fixed ? M.fixed[1] : M.long; med.set(p, (m = { alto: L, d: M.fixed ? M.fixed[2] : M.depth * M.long, fondo: M.fixed ? M.fixed[0] : M.carton ? Math.min(M.carton[0][0], M.carton[0][1]) : M.long * 0.72, plastico: !!M.plastic, real: !!M.justo, col: M.canto || M.plastic || '#1c1e24' })); } return m; };
  // 5.26.1: en la balda, las cajas muy altas (Neo Geo) se ven a escala para no subir por detrás del título ni de las consolas; las demás, a su tamaño.
  const TOPE = 205, enBalda = (md) => Math.min(1, TOPE / md.alto), grosor = (md) => md.d * enBalda(md);
  function mide(b) { if (b.pre) return; b.pre = new Float32Array(b.games.length + 1); b.games.forEach((g, i) => { b.pre[i + 1] = b.pre[i] + grosor(medida(g.platform)) + 0.5; }); }

  function vacia() {
    const Me = window.RelicarioMeter; if (Me && Me.activo) { Me.corta(); if (el) el.classList.remove('e3-dentro'); } if (ML()) ML().corta();
    for (const c of luz.values()) quita(c); luz.clear(); vivas.clear();
    for (const id of [...full.keys()]) tira(id);
    // Un lomo que se queda sin hacer se vuelve a pedir en la otra balda. Antes seguía contando como pedido y la caja salía lisa hasta cerrar relicario.
    for (const j of [...H.cola.values()]) if (!j.fija) { H.cola.delete(j.clave); if (j.tipo === 'lomo') pedidos.delete(j.g.id); } subir.length = 0;
    for (const [id, l] of lomos) if (!l.tex) lomos.delete(id); // los que fallaron, otra oportunidad
  }
  const quita = (c) => { V.cajas.remove(c.m); if (c.mat) c.mat.dispose(); };
  function tira(id) { const f = full.get(id); if (!f) return; full.delete(id); f.muerta = true; if (f.grp) { V.cajas.remove(f.grp); suelta(f.caja); suelta(f.ab); if (f.sop) suelta(f.sop, true); } if (f.tex) f.tex.forEach((t) => t.dispose()); if (f.caras) f.caras.im.forEach((x) => x.close()); }

  // 3.12.1: cambió la portada elegida, o llegó el lomo de su edición: esa caja se hace de nuevo. La que está abierta, cuando se cierre.
  const viejas = new Set();
  function renueva() {
    if (!viejas.size || !V || (window.RelicarioMeter && RelicarioMeter.activo)) return false; let n = 0;
    for (const id of [...viejas]) {
      if (B.screen === SCR && E.tO && sel() && sel().id === id) continue; viejas.delete(id); n++;
      const l = lomos.get(id); lomos.delete(id); pedidos.delete(id); H.cola.delete('lomo' + id); H.cola.delete('caras' + id); tira(id);
      for (const [i, c] of luz) if (c.g.id === id) { quita(c); luz.delete(i); } if (l && l.tex) l.tex.dispose();
    }
    return n > 0;
  }
  B.on('caja', (g) => { viejas.add(g.id); if (B.screen === SCR && !E.tO && renueva() && sel()) elige(E.i, true); });

  // ---------- Cajas ----------
  function ponLomo(c) {
    const l = lomos.get(c.g.id); if (!l || !l.tex || c.mat) return;
    lomos.delete(c.g.id); lomos.set(c.g.id, l); // la más reciente, al final
    c.mat = new V.T.MeshStandardMaterial({ map: l.tex, roughness: c.md.plastico ? 0.34 : 0.6 }); c.m.material = [lado(l.col, c.md.plastico), c.mat]; c.t0 = reloj; c.mat.color.setScalar(0.6);
  }
  function lomoDe(i, b) {
    const g = b.games[i], md = medida(g.platform); let c = { g, i, md };
    const RC = window.RelicarioCajas, real = RC && RC.balda(V.T, g.platform); // caja con su forma de verdad (cajas3d.js): ya viene a su tamaño
    c.m = new V.T.Mesh(real || V.geo, [lado(md.col, md.plastico), lado(md.col, md.plastico)]); if (!real) c.m.scale.set(md.d, md.alto, md.fondo); c.m.scale.multiplyScalar(enBalda(md)); c.m.castShadow = c.m.receiveShadow = true; c.m.userData.i = i; V.cajas.add(c.m);
    if (lomos.has(g.id)) { ponLomo(c); if (c.mat) { c.mat.color.setScalar(1); c.t0 = 0; } } else pideLomo(g, i, b);
    return c;
  }
  const pedidos = new Set();
  function pideLomo(g, i, b) {
    if (pedidos.has(g.id)) return; pedidos.add(g.id);
    const md = medida(g.platform), alto = 720;
    pide('lomo', g, () => (b === bal() ? Math.abs(i - E.i) + 3 : 1e6), (d) => {
      pedidos.delete(g.id); if (!d.lomo) { lomos.set(g.id, { tex: null, col: md.col }); return; }
      const t = textura(d.lomo); subir.push({ t, peso: 0.25, fin: () => { d.lomo.close(); lomos.set(g.id, { tex: t, col: md.real ? md.col : d.col || md.col }); for (const c of luz.values()) if (c.g === g) ponLomo(c); recorta(); } });
    }, { ancho: Math.max(28, Math.round((alto * md.d) / md.alto)), alto });
  }
  function recorta() {
    if (lomos.size < 320) return; const vis = new Set([...luz.values()].map((c) => c.g.id));
    for (const [id, l] of lomos) { if (lomos.size < 240) break; if (!vis.has(id)) { if (l.tex) l.tex.dispose(); lomos.delete(id); } }
  }
  function entera(g, i) {
    let f = full.get(g.id); if (f) { f.i = i; return f; }
    f = { g, i }; full.set(g.id, f);
    pide('caras', g, () => Math.abs(f.i - E.i), (d) => {
      if (f.muerta) { if (d.caras) d.caras.im.forEach((x) => x.close()); return; }
      if (!d.caras) { f.falla = true; return; }
      f.caras = d.caras; f.tex = d.caras.im.map((x) => textura(x));
      f.tex.forEach((t, n) => subir.push({ t, peso: 1, de: f, fin: n === f.tex.length - 1 ? () => monta(f) : null }));
    });
    return f;
  }
  function monta(f) {
    const { T } = V, c = f.caras, md = medida(f.g.platform), rough = md.plastico ? 0.32 : 0.62;
    const RC = window.RelicarioCajas;
    if (RC && RC.has(f.g.platform)) { f.real = RC.materiales(T, f.g.platform, f.tex); f.caja = RC.cerrada(T, f.g.platform, f.real); return cuelga(f); }
    if (RC && !md.plastico) { f.mats = RC.cartonMats(T, c, f.tex); f.caja = RC.carton(T, c, f.mats); return cuelga(f); }
    const m = (o) => new T.MeshStandardMaterial({ roughness: rough, ...o }), p = (col) => m({ color: new T.Color(col) }), [fr, ba, lo] = f.tex.map((map) => m({ map })), [de, iz, ar, ab] = c.col;
    f.mats = c.land ? [p(de), p(iz), lo, p(ab), fr, ba] : [p(de), lo, p(ar), p(ab), fr, ba];
    f.caja = new T.Mesh(new T.BoxGeometry(c.W, c.H, c.depth), f.mats); f.caja.castShadow = f.caja.receiveShadow = true;
    cuelga(f);
  }
  function cuelga(f) {
    const { T } = V, c = f.caras;
    f.grp = new T.Group(); f.grp.add(f.caja); f.grp.visible = false; f.fondo = c.land ? c.H : c.W; f.caja.userData.i = f.i; f.t = medida(f.g.platform).d / c.depth;
    V.cajas.add(f.grp);
    if (E.quiere === f.g.id && sel() === f.g && B.screen === SCR) { E.quiere = null; pulsaA(); }
  }
  // El cartucho o el disco se prepara cuando llevas un momento en el juego (o al pulsar A).
  function abre(f) {
    if (!f || !f.grp || f.pab) return f && f.pab;
    return (f.pab = (async () => {
      const s = await Visor3D.makeCart(V.T, f.g, { cover: B.portada(f.g) }).catch((e) => { console.warn('estantería 3D', e); return null; });
      if (!s) return; if (f.muerta) { suelta(s, true); return; }
      const tx = []; s.traverse((x) => { x.castShadow = true; for (const m of [x.material || []].flat()) if (m.map) tx.push(m.map); });
      f.sop = s;
      // Los materiales nuevos se preparan aparte, para que la primera vez que se abre una caja no dé un tirón.
      if (V.r.compileAsync) await V.r.compileAsync(s, V.cam, V.sc).catch(() => null);
      if (f.muerta) { suelta(s, true); return; }
      if (!tx.length) f.ab = pieza(f, s); else tx.forEach((t, n) => subir.push({ t, peso: 1, de: f, fin: n === tx.length - 1 ? () => { f.ab = pieza(f, s); f.ab.visible = false; f.grp.add(f.ab); } : null }));
    })());
  }
  // Caja de disco con su forma de verdad (cajas3d.js): el disco sale de su hueco igual que en las demás.
  function estuche(f, sop) {
    const { W } = f.caras, A = window.RelicarioCajas.abierta(V.T, f.g.platform, f.real), gu = new V.T.Group(), [mw, mh, md] = sop.userData.size, grande = lim(105 / Math.max(mw, mh), 1, 2.1), disco = Visor3D.isDisc(f.g.platform), tum = window.RelicarioCajas.tumbado(f.g.platform) ? Math.PI / 2 : 0;
    A.disco = window.RelicarioCajas.disco(f.g.platform); f.manual = A.manual; gu.add(sop); A.o.add(gu); f.gu = gu; f.cajaCarton = false; f.ancho = W * 1.6;
    f.pon = (q, t, vivo = 1) => {
      const a = ss(0, 0.5, q), b = ss(0.32, 0.72, q), c = ss(0.62, 1, q), vai = quieto() ? 0 : Math.sin(t * 0.9) * 0.3 * vivo;
      A.abre(a); gu.scale.setScalar(lerp(A.disco, Math.min(1, A.disco * 1.25) * grande, b)); gu.position.set(disco ? A.cx + W * 0.3 * c : lerp(A.cx, W * 0.3, c), (A.cy || 0) * (1 - c), lerp(A.suelo + md / 2, 34 + md, b)); gu.rotation.set(0, b * vai, disco ? -b * 0.35 : tum * (1 - b));
    };
    return A.o;
  }
  // Las mismas caras en piezas sueltas: estuche con bisagra en el lomo, o caja de cartón con solapa.
  function pieza(f, sop) {
    if (f.real) return estuche(f, sop);
    const { T } = V, { W, H: Hh, depth: D, land } = f.caras, M = f.mats, p = f.g.platform, est = medida(p).plastico, disco = Visor3D.isDisc(p);
    const claro = /^(wii|nds|3ds|n3ds|switch)$/.test(p), dentro = new T.MeshStandardMaterial({ color: est ? (claro ? 0xd9dadd : 0x17181b) : 0xb3a58f, roughness: est ? 0.4 : 0.9 });
    const G = new T.Group(), eje = new T.Group(), gu = new T.Group(), e = est ? 1.4 : 0.9; gu.add(sop); G.add(eje, gu); f.gu = gu; f.cajaCarton = !est; // «gu» lleva el juego; para meterlo en la consola se suelta de aquí
    const pan = (w, h, d, x, y, z, cara, mat, en = G) => { const ms = Array(6).fill(dentro); ms[cara] = mat; const m = new T.Mesh(new T.BoxGeometry(w, h, d), ms); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; en.add(m); };
    const [mw, mh, md] = sop.userData.size, grande = lim(105 / Math.max(mw, mh), 1, 2.1);
    if (est) {
      const db = D * 0.6, zb = -D / 2 + db / 2, dl = D - db;
      pan(W, Hh, e, 0, 0, -D / 2 + e / 2, 5, M[5]); pan(e, Hh, D, -W / 2 + e / 2, 0, 0, 1, M[1]);
      pan(e, Hh, db, W / 2 - e / 2, 0, zb, 0, M[0]); pan(W, e, db, 0, Hh / 2 - e / 2, zb, 2, M[2]); pan(W, e, db, 0, -Hh / 2 + e / 2, zb, 3, M[3]);
      const hueco = disco ? new T.Mesh(new T.RingGeometry(61.5, 63, 96), new T.MeshStandardMaterial({ color: claro ? 0xb9bbc0 : 0x2b2d32, roughness: 0.35 })) : new T.Mesh(new T.PlaneGeometry(mw + 5, mh + 5), new T.MeshStandardMaterial({ color: 0x9fa2a8, roughness: 0.5 }));
      hueco.position.z = -D / 2 + e + 0.3; if (disco) hueco.scale.setScalar(Math.min(1, (Math.min(W, Hh) - 4) / 126)); G.add(hueco);
      eje.position.set(-W / 2, 0, D / 2);
      pan(W, Hh, e, W / 2, 0, -e / 2, 4, M[4], eje); pan(e, Hh, dl, W - e / 2, 0, -dl / 2, 0, M[0], eje); pan(W, e, dl, W / 2, Hh / 2 - e / 2, -dl / 2, 2, M[2], eje); pan(W, e, dl, W / 2, -Hh / 2 + e / 2, -dl / 2, 3, M[3], eje);
      const papel = new T.MeshStandardMaterial({ color: 0xe8e6e0 }), man = new T.Mesh(new T.BoxGeometry(W * 0.86, Hh * 0.92, 1), Array.from({ length: 6 }, (_, i) => (i === 4 ? new T.MeshStandardMaterial({ map: M[4].map, roughness: 0.55 }) : papel)));
      man.rotation.y = Math.PI; man.position.set(W * 0.48, 0, -e - 0.8); eje.add(man); f.manual = { malla: man, w: W * 0.86, h: Hh * 0.92 };
    } else {
      pan(W, Hh, e, 0, 0, D / 2 - e / 2, 4, M[4]); pan(W, Hh, e, 0, 0, -D / 2 + e / 2, 5, M[5]); pan(W, e, D, 0, -Hh / 2 + e / 2, 0, 3, M[3]); pan(e, Hh, D, -W / 2 + e / 2, 0, 0, 1, M[1]);
      if (land) { pan(W, e, D, 0, Hh / 2 - e / 2, 0, 2, M[2]); eje.position.set(W / 2, 0, -D / 2); pan(e, Hh, D, 0, 0, D / 2, 0, M[0], eje); }
      else { pan(e, Hh, D, W / 2 - e / 2, 0, 0, 0, M[0]); eje.position.set(0, Hh / 2, -D / 2); pan(W, e, D, 0, 0, D / 2, 2, M[2], eje); }
    }
    f.ancho = est ? W * 1.55 : W + mw * grande + 24;
    f.pon = (q, t, vivo = 1) => {
      const a = ss(0, 0.5, q), b = ss(0.32, 0.72, q), c = ss(0.62, 1, q), vai = quieto() ? 0 : Math.sin(t * 0.9) * 0.3 * vivo, s = lerp(1, grande, est ? b : c); gu.scale.setScalar(s);
      if (est) { eje.rotation.y = -a * 2.55; gu.position.set(W * 0.3 * c, 0, lerp(-D / 2 + e + md / 2 + 0.6, 34 + md, b)); gu.rotation.set(0, b * vai, disco ? -b * 0.35 : 0); }
      else if (land) { eje.rotation.y = a * 2.1; gu.position.set(lerp(0, W / 2 + (mw * s) / 2 + 14, b), 0, 26 * c); gu.rotation.set(0, c * vai, 0); }
      else { eje.rotation.x = -a * 1.95; gu.position.set((W / 2 + (mw * grande) / 2 + 10) * c, lerp(0, Hh / 2 + mh / 2 + 8, b) * (1 - c), 30 * c); gu.rotation.set(0, c * vai, 0); }
    };
    return G;
  }

  // ---------- Fotograma ----------
  const orden = []; let lastX = NaN, sombra = 0;
  function coloca(dt, t) {
    const b = bal(), n = b.games.length, k = quieto() ? 1 : 1 - Math.exp(-dt * 7.5), { cam } = V;
    E.yaw += (E.tY - E.yaw) * k; E.pit += (E.tP - E.pit) * k;
    if (!vivas.has(E.i)) vivas.set(E.i, { s: 0, o: 0 });
    // Cuánto sitio de más pide cada caja que ha salido.
    orden.length = 0;
    for (const [i, v] of vivas) {
      const g = b.games[i], f = full.get(g.id), md = medida(g.platform), gr = grosor(md), on = i === E.i, hay = f && f.grp;
      v.s += ((on ? (hay ? 1 : 0.1) : 0) - v.s) * k; const tO = on && hay && f.ab ? E.tO : 0; v.o = quieto() ? tO : v.o + lim(tO - v.o, -dt * 1.5, dt * 0.85);
      if (!on && v.s < 0.003 && v.o < 0.003) { vivas.delete(i); continue; }
      const c = hay ? f.caras : null, sw = c ? c.W * 0.93 + (c.land ? 0 : c.depth * 0.5) + 34 : gr + 14, base = c ? lerp(gr + 0.5, sw, v.s) : gr + 0.5 + 60 * v.s;
      v.w = c && f.ab ? lerp(base, f.ancho + (md.plastico ? 95 : 50) + (md.alto > 215 ? 60 : 0), ss(0, 0.6, v.o)) : base; v.mas = v.w - gr - 0.5; v.i = i; orden.push(v);
    }
    orden.sort((p, q) => p.i - q.i);
    let tot = b.pre[n], antes = 0; for (const v of orden) { tot += v.mas; if (v.i < E.i) antes += v.mas; }
    const xs = b.pre[E.i] + antes + vivas.get(E.i).w / 2;
    // Cámara: sigue al juego sin salirse de los extremos. Si el salto es largo, se acerca de golpe y solo recorre el final.
    const as = cam.aspect, alto = Math.max(372, 330 / as), an = alto * as, dist = alto / 2 / Math.tan((cam.fov * Math.PI) / 360);
    const yo = vivas.get(E.i), fy = full.get(b.games[E.i].id), aire = fy && fy.real ? 130 * ss(0, 0.6, yo.o) : 0; // al abrir la primera de la balda, sitio para que la tapa no quede bajo los botones
    const min = Math.min(an / 2 - 45 - aire, tot / 2), max = Math.max(tot - an / 2 + 45, tot / 2), tx = min > max ? tot / 2 : lim(xs, min, max);
    if (E.salta) { E.x = tx; E.salta = false; } else { if (Math.abs(tx - E.x) > an * 1.1) E.x = tx - Math.sign(tx - E.x) * an * 0.7; E.x += (tx - E.x) * k; }
    cam.position.set(E.x, 172, dist); cam.lookAt(E.x, 118, 0); V.balda.position.x = E.x;
    V.key.position.set(E.x + 210, 560, 620); V.key.target.position.set(E.x, 60, -30); V.rim.position.set(E.x - 500, 200, 300); V.rimT.position.set(E.x, 0, 0);
    // Solo las cajas que caen dentro de la vista (y unas pocas a cada lado).
    let mas = 0, o = 0, i = 0; { let lo = 0, hi = n; const bus = E.x - an / 2 - 160 - antes - (vivas.get(E.i).mas || 0); while (lo < hi) { const m = (lo + hi) >> 1; if (b.pre[m + 1] < bus) lo = m + 1; else hi = m; } i = lo; }
    while (o < orden.length && orden[o].i < i) mas += orden[o++].mas;
    const desde = i, fin = E.x + an / 2 + 130; let ult = i - 1;
    for (; i < n; i++) {
      const x0 = b.pre[i] + mas; if (x0 > fin) break; ult = i;
      const g = b.games[i], v = o < orden.length && orden[o].i === i ? orden[o] : null, md = medida(g.platform), w = v ? v.w : grosor(md) + 0.5; if (v) { mas += v.mas; o++; }
      const f = full.get(g.id), usa = !!(f && f.grp && (v || Math.abs(i - E.i) < 2)), s = v ? v.s : 0, x = x0 + w / 2;
      let c = luz.get(i); if (!c) luz.set(i, (c = lomoDe(i, b)));
      c.m.visible = !usa; c.m.position.set(x, s * 26, s * 90);
      if (c.t0) { const q = lim((reloj - c.t0) / 220, 0, 1); c.mat.color.setScalar(lerp(0.6, 1, q)); if (q === 1) c.t0 = 0; }
      if (f && f.grp) {
        f.grp.visible = usa; f.vista = reloj; if (!usa) continue;
        const { W, H: Hh, land } = f.caras, q = v ? ss(0, 0.6, v.o) : 0, est = md.plastico, vida = quieto() ? 0 : Math.sin(t * 0.8) * 0.07;
        V.e.set((land ? lerp(0.34, 0.2, q) : lerp(0.05, 0.1, q)) + E.pit, (land ? lerp(-0.34, -0.12, q) : lerp(0.52, est ? 0.06 : 0.3, q)) + vida + E.yaw, 0); V.q.setFromEuler(V.e);
        f.grp.quaternion.copy(land ? V.dePie : V.deLado).slerp(V.q, s); const eb = enBalda(md), al = lerp(eb, Math.min(1, 196 / md.alto), s); f.grp.scale.set(al, al, al * lerp(f.t, 1, s)); // 5.23.0: las muy altas (Neo Geo) se acercan un poco menos, para que no queden debajo del título
        const des = f.ab && q ? (est ? 0.3 * W + (md.alto > 215 ? 45 : 0) : -0.5 * (f.ancho - W)) * q * al : 0;
        f.grp.position.set(x + des, lerp((md.alto * eb) / 2, Math.max((Hh * al) / 2, 78) + 9, s), lerp((-f.fondo * eb) / 2, 62, s) + Math.sin(Math.PI * s) * 26);
        if (f.ab) { const ver = v && v.o > 0.001; f.ab.visible = !!ver; f.caja.visible = !ver; if (ver) f.pon(v.o, t); }
      }
    }
    for (const [j, c] of luz) if (j < desde - 4 || j > ult + 4) { quita(c); luz.delete(j); } else if (j < desde || j > ult) c.m.visible = false;
    for (const f of full.values()) if (f.grp && f.vista !== reloj) f.grp.visible = false;
    if (n) H.cola.forEach((j) => { if (j.tipo === 'lomo' && j.prio() > 140) { H.cola.delete(j.clave); pedidos.delete(j.g.id); } });
    E.vis = [desde, ult]; if (leyendo()) ML().paso(dt);
  }
  // Texturas: pocas por fotograma, para que subir una portada no dé un tirón.
  function sube() { let p = 1; while (subir.length && p > 0) { const s = subir.shift(); if (s.de && s.de.muerta) continue; V.r.initTexture(s.t); if (s.fin) s.fin(); p -= s.peso; } }
  // 3.16.2: la balda, tu cuarto y jugar dentro de la consola se miden cada uno por su lado, y no cuenta lo que tarda en cargarse.
  // Antes, los tirones de preparar tu cuarto bajaban la resolución y se quedaba baja hasta cerrar relicario.
  const M3 = {}; let medido = '', desde0 = 0;
  function mira(ms) {
    const Me = window.RelicarioMeter, q = Me && Me.donde ? Me.donde : 'balda', m = M3[q] || (M3[q] = RelicarioNitidez.medidor()); if (q !== medido) { medido = q; desde0 = reloj; m.abre(); }
    if (E.carga || q === 'espera' || V.hd || !listo || listo + 1500 > reloj || desde0 + 1200 > reloj) m.limpia(); else m.mide(ms);
    if (q !== 'espera' && V.nitidez !== m.valor) { V.nitidez = m.valor; if (!V.hd) talla(true); }
  }
  let tw = 0, th = 0;
  function talla(ya) {
    const st = el && el.querySelector('.e3-stage'), w = st ? st.clientWidth : 0, h = st ? st.clientHeight : 0; if (!w || !h || (!ya && w === tw && h === th)) return;
    tw = w; th = h; RelicarioNitidez.mide(V.r, w, h, V.hd ? RelicarioNitidez.llena() : V.nitidez); V.cam.aspect = w / h; V.cam.updateProjectionMatrix();
  }
  // 5.7.0: con tu cuarto a la vista, el fondo de la aplicación no se ve: ni se dibuja ni se mueve.
  let tapado = false; const tapa = (si) => { if (si !== tapado) document.body.classList.toggle('e3-tapa', (tapado = si)); };
  // Al salir se apunta en registro.txt cómo ha ido: fotogramas por segundo y nitidez en cada sitio.
  const cuenta = () => { const l = Object.keys(M3).filter((q) => M3[q].media).map((q) => `${q} ${Math.round(1000 / M3[q].media)} fps (nitidez ${M3[q].valor.toFixed(2)})`); for (const q in M3) M3[q].media = 0; if (!l.length || !window.boxshelf || !window.boxshelf.splashLog) return; let gr = ''; try { const g = V.r.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); gr = x ? ' · ' + g.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; } catch (e) { /* nada */ } window.boxshelf.splashLog(`fluidez en 3D: ${l.join(', ')}${gr}`); };
  let zoomT = 0;
  function loop(t) {
    raf = 0; if (B.screen !== SCR || !V || !el || !el.isConnected || !sel()) { tapa(false); cuenta(); return; } // fuera de la estantería no se dibuja nada
    raf = requestAnimationFrame(loop);
    if (E.org && E.org.abierto && listo) { reloj = 0; return; } // 5.13.0: con el panel de organizar delante, la balda no se dibuja
    const ms = t - (reloj || t), dt = Math.min(0.05, ms / 1000); reloj = t; mira(ms);
    const st = window.Input && Input.rightStick ? Input.rightStick() : { x: 0, y: 0 };
    if (Math.abs(st.x) + Math.abs(st.y) > 0.05) gira(st.x * dt * 2.8, st.y * dt * 1.8);
    const Me = window.RelicarioMeter; if (V.hd && !(Me && Me.parado)) { V.hd = false; talla(true); } talla(); sube();
    if (Me && Me.activo && Me.paso(dt, t / 1000, coloca)) { tapa(Me.tapa && !!listo); if (!E.dentro) { E.dentro = true; el.classList.add('e3-dentro'); } return; }
    if (E.carga) return; // 3.16.0: preparando tu cuarto, aún no hay nada que enseñar
    if (E.dentro) { E.dentro = false; el.classList.remove('e3-dentro'); } tapa(!!(Me && Me.detras && listo));
    if (Me && Me.detras) { if (Me.fondo(dt, t / 1000, coloca, V)) { E.dentro = true; el.classList.add('e3-dentro'); } } // 3.12.0: con tu cuarto detrás
    else {
      coloca(dt, t / 1000);
      if (E.x !== lastX || vivas.size > 1 || ++sombra % 2) V.r.shadowMap.needsUpdate = true; lastX = E.x;
      V.r.render(V.sc, V.cam);
    }
    if (!listo) { // se enseña cuando ya hay lomos puestos (o al cabo de un segundo)
      let falta = 0; for (const c of luz.values()) if (!c.mat && !(lomos.has(c.g.id))) falta++;
      if (falta < 3 || t - cargaT > 1200) { listo = t; const e = el; e.classList.add('on'); }
    }
  }
  const arranca = () => { if (!raf) { reloj = 0; raf = requestAnimationFrame(loop); } };
  const gira = (x, y) => { E.tY += x; E.tP = lim(E.tP + y, -0.9, 0.9); };

  // ---------- Moverse ----------
  function elige(i, balda) {
    const b = bal(); if (!b) return false; i = lim(i, 0, b.games.length - 1); if (i === E.i && !balda) return false;
    E.i = i; E.donde.set(b.id, sel().id); E.tO = 0; E.man = null; renueva(); E.quiere = null; E.tY = E.tP = 0; cartel(); botones(); clearTimeout(abT);
    const rapido = performance.now() - E.ult < 170; E.ult = performance.now();
    // Pasando deprisa no se montan portadas; al parar, la elegida y sus vecinas.
    clearTimeout(E.t); const para = () => {
      if (B.screen !== SCR) return; const cerca = new Set();
      for (const d of [0, 1, -1, 2, -2]) { const g = b.games[E.i + d]; if (g) { entera(g, E.i + d); cerca.add(g.id); } }
      for (const [id, f] of full) if (!cerca.has(id) && !vivas.has(f.i)) { H.cola.delete('caras' + id); tira(id); }
      abT = setTimeout(() => abre(full.get(sel().id)), 450);
    };
    for (const d of [0, 1, -1, 2, -2]) { const g = b.games[E.i + d], f = g && full.get(g.id); if (f) f.i = E.i + d; }
    if (rapido) E.t = setTimeout(para, 140); else para();
    clearTimeout(fondoT); fondoT = setTimeout(fondo, rapido || balda ? 260 : 120);
    return true;
  }
  function ponBalda(k) {
    const n = E.baldas.length; if (!n) return; k = (k + n) % n; if (V) vacia(); E.k = k; const b = bal(); mide(b);
    const j = b.games.findIndex((g) => g.id === E.donde.get(b.id)); if (E.org) E.ultima = b.id; E.i = Math.max(0, j); E.salta = true; elige(E.i, true); pintaBaldas();
  }
  const letra = (g) => { const c = B.norm(titleOf(g)).replace(/^[^a-z0-9]+/, '').charAt(0); return /[a-z]/.test(c) ? c : '#'; };
  function saltaLetra(d) {
    const G = bal().games, cur = letra(G[E.i]); let i = E.i; if (bal().porAno) { if (elige(i + d * 10)) B.play('move'); return; } // 5.13.0: van por año, no por letra
    if (d > 0) { while (i < G.length && letra(G[i]) === cur) i++; if (i >= G.length) return; }
    else { if (i > 0 && letra(G[i - 1]) === cur) { while (i > 0 && letra(G[i - 1]) === cur) i--; } else { if (!i) return; i--; const p = letra(G[i]); while (i > 0 && letra(G[i - 1]) === p) i--; } }
    if (elige(i)) B.play('move');
  }
  // LB/RB: a la consola de al lado; al acabarse la balda, a la siguiente.
  function saltaConsola(d) {
    const b = bal(), G = b.games, p = (i) => G[i] && b.salto.de(G[i]); if (!b.salto) return E.baldas.length > 1 && ponBalda(E.k + d);
    let i = E.i; if (d > 0) { while (i < G.length && p(i) === p(E.i)) i++; } else { while (i >= 0 && p(i) === p(E.i)) i--; const q = p(i); while (i > 0 && p(i - 1) === q) i--; }
    if (i >= 0 && i < G.length) return elige(i);
    if (E.baldas.length < 2) return; E.k = (E.k + d + E.baldas.length) % E.baldas.length; const N = bal(); let j = 0; if (d < 0) { j = N.games.length - 1; const de = (N.salto || b.salto).de; while (j > 0 && de(N.games[j - 1]) === de(N.games[j])) j--; }
    E.donde.set(N.id, N.games[j].id); ponBalda(E.k);
  }
  // 3.6.0: con la caja abierta, si tienes el juego: «Jugar» (tu emulador, directo) o «Meter en la consola» (meter-consola.js).
  // Si no tienes la ROM, «Ver ficha» en lugar de «Jugar», y la consola solo se enciende (no hay nada que abrir). Se recuerda lo último que elegiste (config.ui.jugarModo).
  // 3.8.0: con la caja abierta, Y lleva a decorar el rincón de la consola (setup.js).
  const puedeDeco = () => !!(window.RelicarioSetup && window.RelicarioMeter && RelicarioMeter.puedeDecorar());
  const tengo = (g) => !!(window.RelicarioRA && RelicarioRA.jugar && window.RelicarioTusJuegos && RelicarioTusJuegos.has(g));
  const mete = (g) => !!(window.RelicarioMeter && RelicarioMeter.puede(g));
  // 3.12.0: con la estantería traída desde tu cuarto se vuelve a él, y de primeras se mete en la consola, que a eso se viene (no cambia lo que tengas elegido).
  const enCuarto = () => !!(window.RelicarioMeter && RelicarioMeter.detras), alCuarto = (aqui) => { if (!aqui && E.cuarto) { E.cuarto = E.carga = false; if (B.screen === SCR) B.back(); return; } E.modoC = 'consola'; if (aqui) { E.tO = 0; E.tY = E.tP = 0; } botones(); B.hints(); };
  // 3.14.0: el manual se elige cada vez (no se recuerda). Si no lo tienes y hay claves de ScreenScraper, se busca ahí.
  const conManual = (g) => !!(ML() && (ML().tiene(g) || ML().puedeBuscar(g)));
  const modo = (g) => (E.man === g.id && conManual(g) ? 'manual' : (enCuarto() ? E.modoC || 'consola' : B.config.ui.jugarModo) === 'consola' && mete(g) ? 'consola' : 'directo');
  function ponModo(m) { E.man = m === 'manual' ? sel().id : null; if (E.man) { if (ML().tiene(sel())) alaVista(full.get(E.man)); } else if (enCuarto()) E.modoC = m; else if (B.config.ui.jugarModo !== m) { B.config.ui.jugarModo = m; if (window.boxshelf && window.boxshelf.saveConfig) window.boxshelf.saveConfig(B.config); } botones(); B.hints(); }
  const opciones = (g) => [tengo(g) ? ['directo', 'Jugar'] : ['directo', 'Ver ficha'], ...(mete(g) ? [['consola', 'Meter en la consola']] : []), ...(conManual(g) ? [['manual', ML().tiene(g) ? 'Hojear el manual' : 'Buscar el manual']] : [])];
  const elegibles = (g) => tengo(g) || mete(g) || conManual(g);
  // El librito de la tapa enseña su portada de verdad en cuanto está leída.
  function alaVista(f) {
    if (!f || !f.grp || !ML() || !ML().tiene(f.g)) return; ML().prepara(V, f, f.g).then((p) => {
      if (!p || f.muerta || !f.manual || f.manual.puesta) return; const t = ML().imagen(f.g), k = f.manual, m = [k.malla.material].flat().find((x) => x.map); if (!t || !m) return;
      k.puesta = true; m.map = textura(t); m.map.flipY = true; m.needsUpdate = true; f.tex.push(m.map); if (!k.mas) { const a = Math.min(k.w, k.h * p.asp); k.malla.scale.set(a / k.w, a / p.asp / k.h, 1); }
    });
  }
  async function hojea(g, f) {
    if (!enCuarto() && B.config.ui.jugarModo !== E.pref) { B.config.ui.jugarModo = E.pref; if (window.boxshelf && window.boxshelf.saveConfig) window.boxshelf.saveConfig(B.config); } // al bajar hasta el manual se pasa por «Meter en la consola»: no cuenta como elegirlo
    if (!ML().tiene(g)) { if (!(await ML().busca(g)) || sel() !== g || !E.tO || B.screen !== SCR) { botones(); B.hints(); return; } E.man = g.id; botones(); B.hints(); }
    if (!f || !f.ab) { abre(f); return f && f.pab && f.pab.then(() => { const fin = performance.now() + 15000, mira = () => { if (sel() !== g || !E.tO || E.man !== g.id || B.screen !== SCR) return; if (f.ab) hojea(g, f); else if (performance.now() < fin) setTimeout(mira, 80); }; mira(); }); }
    E.tY = E.tP = 0; const k = f.manual, c = f.caras;
    const de = k ? { malla: k.malla, mas: k.mas, real: (a) => Math.min(k.h, k.w / a) } : { caja: f.ab, W: c.W, H: c.H, D: c.depth, land: c.land };
    if (!(await ML().saca(V, f, g, de, el, () => { botones(); B.hints(); }))) B.toast('No se ha podido abrir el manual');
  }
  function botones() {
    const c = el && el.querySelector('.e3-acc'), g = sel(); if (!c || !g) return; const ver = !!E.tO && elegibles(g); c.classList.toggle('on', ver); if (!ver) return;
    const l = opciones(g), m = modo(g);
    c.replaceChildren(...l.map(([id, t]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.classList.toggle('on', id === m); b.onclick = () => { ponModo(id); juega(); b.blur(); }; return b; }));
  }
  function juega() {
    const g = sel(), f = g && full.get(g.id); if (!g) return; if (modo(g) === 'manual') { B.play('accept'); return hojea(g, f); } if (modo(g) === 'directo') { if (tengo(g)) return RelicarioRA.jugar(g); B.play('accept'); return B.openGame(g); }
    if (!f || !f.ab) { // el cartucho aún se está preparando: la pulsación espera a que esté (3.8.1), que antes se perdía si el equipo iba cargado
      if (E.espera === g.id) return; E.espera = g.id; abre(f); const fin = performance.now() + 20000;
      const mira = () => { const sigue = E.espera === g.id && sel() === g && E.tO && B.screen === SCR && modo(g) === 'consola'; if (sigue && !f.ab && performance.now() < fin) return setTimeout(mira, 80); if (E.espera === g.id) E.espera = null; if (sigue && f.ab) juega(); else if (sigue) B.toast('No se pudo preparar el juego'); };
      return mira();
    }
    E.tY = E.tP = 0; B.play('accept'); RelicarioMeter.entra(V, f, g, tengo(g), () => { if (sel() === g) { E.tO = 0; botones(); B.hints(); } }).then((ok) => { if (!ok) B.toast('No se pudo preparar la consola'); });
  }
  function pulsaA() {
    const g = sel(), f = g && full.get(g.id); if (!g) return;
    if (E.tO) return juega();
    if (f && f.grp) { E.tO = 1; E.pref = B.config.ui.jugarModo; E.tY = E.tP = 0; clearTimeout(abT); abre(f); if (ML()) { ML().mirar(); alaVista(f); } B.play('accept'); botones(); B.hints(); if (modo(g) === 'consola') setTimeout(() => { if (sel() === g && E.tO) RelicarioMeter.prepara(V, g, f); }, 700); return; }
    if (!f || !f.falla) E.quiere = g.id; // aún se está preparando: se abre sola en cuanto esté
  }

  // ---------- Pantalla ----------
  function fondo() { const g = sel(); if (!g || B.screen !== SCR) return; const bd = B.backdropOf(g) || {}; B.setBackground('e3-' + g.id, bd.src || g.cover, platOf(g).color || '#05060a', bd.kind); }
  function cartel() {
    const g = sel(); if (!g || !el) return; const p = platOf(g), t = titleOf(g), h = el.querySelector('.e3-title');
    el.querySelector('.e3-kick').textContent = [p.name, g.year, g.developer].filter(Boolean).join(' · ');
    h.textContent = t; h.classList.toggle('largo', t.length > 24); h.classList.toggle('muy-largo', t.length > 48);
    el.querySelector('.e3-n').textContent = `${(E.i + 1).toLocaleString('es')} / ${bal().games.length.toLocaleString('es')}`;
    B.hints();
  }
  function pintaBaldas() {
    const c = el && el.querySelector('.e3-baldas'); if (!c) return; c.hidden = E.baldas.length < 2;
    if (c.children.length !== E.baldas.length) c.replaceChildren(...E.baldas.map((b, i) => { const x = document.createElement('button'); x.type = 'button'; x.textContent = b.name; x.onclick = () => { if (i !== E.k) { ponBalda(i); B.play('move'); } x.blur(); }; return x; }));
    [...c.children].forEach((x, i) => x.classList.toggle('on', i === E.k));
    const on = c.children[E.k]; if (on) { const x = on.offsetLeft - (c.clientWidth - on.offsetWidth) / 2; c.classList.toggle('mas', Math.max(0, x) + c.clientWidth < c.scrollWidth - 4); c.scrollTo({ left: x, behavior: quieto() ? 'auto' : 'smooth' }); }
  }
  function raton(cv) {
    if (cv.dataset.wired) return; cv.dataset.wired = '1'; let d = null, rueda = 0;
    cv.addEventListener('pointerdown', (e) => { d = { x: e.clientX, y: e.clientY, m: 0 }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => { if (window.RelicarioMeter && RelicarioMeter.activo) { if (d) { const x = e.clientX - d.x, y = e.clientY - d.y; d.m += Math.abs(x) + Math.abs(y); if (d.m > 6) { d.x = e.clientX; d.y = e.clientY; RelicarioMeter.arrastra(x, y, e.buttons); return; } } const q = cv.getBoundingClientRect(); RelicarioMeter.apunta(e.clientX, e.clientY); RelicarioMeter.raton(((e.clientX - q.left) / q.width) * 2 - 1, ((e.clientY - q.top) / q.height) * 2 - 1); return; } if (!d) return; const x = e.clientX - d.x, y = e.clientY - d.y; d.m += Math.abs(x) + Math.abs(y); d.x = e.clientX; d.y = e.clientY; if (d.m > 6) { if (leyendo()) ML().raton.arrastra(x, y); else gira(x * 0.008, y * 0.006); } });
    cv.addEventListener('contextmenu', (e) => e.preventDefault()); cv.addEventListener('pointercancel', () => { d = null; if (window.RelicarioMeter) RelicarioMeter.finArrastra(); if (leyendo()) ML().raton.suelta(); });
    cv.addEventListener('pointerup', (e) => {
      const a = d; d = null; if (leyendo()) ML().raton.suelta(); if (window.RelicarioMeter && RelicarioMeter.activo) { RelicarioMeter.finArrastra(); if (e.button === 2) return; } if (!a || a.m > 6) return; if (leyendo()) { const q = cv.getBoundingClientRect(); return ML().raton.clic((e.clientX - q.left) / q.width); } if (window.RelicarioMeter && RelicarioMeter.activo) { if (RelicarioMeter.clic(e.clientX, e.clientY)) return; if (!RelicarioMeter.eligiendo) RelicarioMeter.accion('accept'); return; } const q = cv.getBoundingClientRect();
      V.rc.setFromCamera(new V.T.Vector2(((e.clientX - q.left) / q.width) * 2 - 1, 1 - ((e.clientY - q.top) / q.height) * 2), V.cam);
      const h = V.rc.intersectObjects(V.cajas.children, true).find((z) => { for (let o = z.object; o; o = o.parent) if (!o.visible) return false; return true; }); if (!h) return;
      const f = [...full.values()].find((z) => { for (let o = h.object; o; o = o.parent) if (o === z.grp) return true; return false; }), i = f ? f.i : h.object.userData.i;
      if (i === E.i) pulsaA(); else if (elige(i)) B.play('move');
    });
    cv.addEventListener('wheel', (e) => { e.preventDefault(); if (window.RelicarioMeter && RelicarioMeter.activo) { RelicarioMeter.rueda(e.deltaY || e.deltaX); return; } const n = performance.now(); if (n - rueda < 60) return; rueda = n; if (leyendo()) return ML().raton.rueda(e.deltaY + e.deltaX); if (elige(E.i + (e.deltaY + e.deltaX > 0 ? 1 : -1))) B.play('move'); }, { passive: false });
  }
  // 3.16.0: directo a tu cuarto (setup.js), con la estantería esperando detrás.
  function entraCuarto(host) {
    RelicarioMeter.deja(); listo = performance.now(); host.classList.add('on');
    RelicarioMeter.decora(V, sel(), alCuarto, true).then((ok) => { if (el !== host || !E.cuarto) return; E.carga = false; if (!ok) { B.toast('No se pudo preparar el setup'); alCuarto(); } });
  }
  function pinta(host) {
    el = host; E.carga = E.dentro = !!E.cuarto; host.classList.toggle('e3-dentro', E.dentro); host.classList.toggle('e3-cuarto', E.dentro); host.classList.remove('on'); host.classList.add('e3-screen'); listo = 0; cargaT = performance.now();
    host.innerHTML = '<div class="e3-stage"></div><div class="e3-head"><p class="hero-kicker e3-kick"></p><h1 class="hero-title e3-title"></h1><p class="e3-n"></p><div class="e3-acc"></div></div><div class="e3-baldas"></div>';
    if (!E.baldas.length) return; cartel();
    escena().then((v) => {
      if (el !== host) return; hilos(); host.querySelector('.e3-stage').appendChild(v.r.domElement); raton(v.r.domElement); tw = th = 0;
      ponBalda(E.k); arranca(); if (E.cuarto) entraCuarto(host);
    }).catch((e) => { console.error(e); B.toast('Este equipo no puede dibujar en 3D'); if (E.cuarto) alCuarto(); else if (E.lista) { const l = E.lista; B.back(); l(); } });
  }
  B.registerScreen(SCR, {
    render: pinta,
    onShow: () => { if (viejas.size && V && sel()) { E.tO = 0; if (renueva()) elige(E.i, true); } fondo(); arranca(); requestAnimationFrame(pintaBaldas); },
    get crumb() { return E.miga; },
    // Pocos botones, para que quepan en una línea también con el acabado de siempre.
    hints: () => (window.RelicarioMeter && RelicarioMeter.activo ? RelicarioMeter.hints() : E.carga ? [['B', 'Volver']] : leyendo() ? ML().hints() : E.org && E.org.abierto ? E.org.pistas()
      : E.tO && sel() && elegibles(sel()) ? [['◀ ▶', 'Juego'], ...(opciones(sel()).length > 1 ? [['▲ ▼', 'Elegir']] : []), ['A', opciones(sel()).find(([id]) => id === modo(sel()))[1]], ['X', 'Ficha'], ...(puedeDeco() ? [['Y', enCuarto() ? 'Volver al setup' : 'Decorar el setup']] : []), ['B', 'Cerrar la caja']]
      : E.tO ? [['◀ ▶', 'Juego'], ['R', 'Girar'], ['A', 'Ver ficha'], ['B', 'Cerrar la caja']]
      : [['◀ ▶', 'Juego'], ...(E.baldas.length > 1 ? [['▲ ▼', 'Balda']] : []), ...(bal() && bal().salto ? [['LB RB', bal().salto.label]] : []), ...(bal() && bal().porAno ? (bal().games.length > 10 ? [['LT RT', 'Saltar 10']] : []) : [['LT RT', 'Letra']]), ['A', 'Abrir'], ['X', 'Ficha'], ...(E.org ? [['Y', 'Organizar']] : []), ['B', enCuarto() ? 'Volver al setup' : 'Volver']]),
    onAction(a) {
      if (!sel()) return false;
      if (window.RelicarioMeter && RelicarioMeter.activo) return RelicarioMeter.accion(a);
      if (E.carga) { if (a === 'back') { E.cuarto = E.carga = false; return false; } return true; }
      if (leyendo()) return ML().accion(a);
      const d = { left: -1, right: 1 }[a], v = { up: -1, down: 1 }[a];
      if (d) { if (elige(E.i + d)) B.play('move'); return true; }
      if (v && E.tO && elegibles(sel())) { const l = opciones(sel()).map(([id]) => id), m = l[lim(l.indexOf(modo(sel())) + v, 0, l.length - 1)]; if (m !== modo(sel())) { ponModo(m); B.play('move'); } if (m === 'consola') RelicarioMeter.prepara(V, sel(), full.get(sel().id)); return true; }
      if (v) { if (E.baldas.length > 1) { ponBalda(E.k + v); B.play('move'); } return true; }
      if (a === 'prev' || a === 'next') { saltaConsola(a === 'next' ? 1 : -1); B.play('move'); return true; }
      if (a === 'pagePrev' || a === 'pageNext') { saltaLetra(a === 'pageNext' ? 1 : -1); return true; }
      if (a === 'accept') { pulsaA(); return true; }
      if (a === 'mark') { B.play('accept'); B.openGame(sel()); return true; }
      if (enCuarto() && ((a === 'back' && !E.tO) || (a === 'music' && E.tO))) { RelicarioMeter.vuelve(V, sel(), alCuarto); return true; }
      if (a === 'music' && E.tO && puedeDeco()) { E.tY = E.tP = 0; B.play('accept'); RelicarioMeter.decora(V, sel(), alCuarto).then((ok) => { if (!ok) B.toast('No se pudo preparar el setup'); }); return true; }
      if (a === 'music' && !E.tO && E.org) { B.play('accept'); E.org.abre(el, bal().id, (l, id) => { pon(l); E.k = Math.max(0, E.baldas.findIndex((b) => b.id === id)); ponBalda(E.k); }); return true; }
      if (a === 'back' && E.tO) { E.tO = 0; botones(); B.play('back'); B.hints(); return true; }
      return false;
    },
  });
  // baldas: [{ id, name, games, salto, porAno }] (salto: { label, de(g) }, tramos seguidos por los que salta LB/RB; porAno: LT/RT salta de diez en diez);
  // o: { miga, balda (id), lista (si no hay 3D), organiza (panel de Y, tusjuegos.js) }
  const pon = (baldas) => { E.baldas = baldas.filter((b) => b.games && b.games.length).map((b) => ({ id: b.id, name: b.name, games: b.games, porAno: b.porAno, salto: b.salto && new Set(b.games.map(b.salto.de)).size > 1 ? b.salto : null })); };
  window.RelicarioEstanteria = {
    open(baldas, o = {}) {
      if (V) vacia(); if (window.RelicarioMeter) RelicarioMeter.deja(); pon(baldas); E.org = o.organiza || null; if (!E.baldas.length) return false;
      E.miga = o.miga || ['Tus juegos']; E.lista = o.lista || null; const k = E.baldas.findIndex((b) => b.id === (o.balda || (E.org && E.ultima))); E.k = Math.max(0, k); E.i = Math.max(0, bal().games.findIndex((g) => g.id === E.donde.get(bal().id))); E.tO = 0;
      E.tus = !!o.tusJuegos; E.cuarto = !!o.cuarto; E.carga = false; // cuarto: se entra a «Tu setup», y la estantería se trae desde ahí
      if (B.screen === SCR && el && V && !E.cuarto) ponBalda(E.k); else B.openScreen(SCR);
      return true;
    },
    get deTusJuegos() { return E.tus; },
    // 3.8.0: las caras de la caja de un juego, hechas en los mismos hilos, para «Tu setup».
    caras: (g) => new Promise((ok) => { hilos(); pide('caras', g, () => 0.5, (d) => ok(d.caras || null), { clave: 'setup' + g.id + '#' + ++H.n, fija: true }); }),
    _test: { E, luz, lomos, full, vivas, subir, H, get V() { return V; }, get nivel() { return nivel; } },
  };
})();
