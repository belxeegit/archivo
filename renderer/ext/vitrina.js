// relicario 1.7.0 — Mi colección y Vitrina 3D.
//  · Mi colección: tarjeta en la fila del menú, justo detrás de las consolas. Junta tu Álbum de cartas (sobres.js),
//    tus Avatares (logros de profile.js) y la Vitrina.
//  · Vitrina: modelos 3D que pones en Relicario-datos/vitrina («Nombre - Juego.glb», o una carpeta con el glTF de
//    Sketchfab). Cada modelo sale en grande sobre un pedestal con un foco; lo giras con el stick derecho (o arrastrando
//    con el ratón), LT/RT acercan y alejan y A abre la ficha de su juego. Abajo, una fila con todos tus modelos.
//    Efectos (giro solo, haz de luz, polvo, aro) en Editor de tema → Animaciones.
// Usa three.js (renderer/vendor/three, licencia MIT). No toca nada del resto de la app.
(() => {
  const B = window.Boxshelf, api = window.boxshelf || {};
  if (!B) return;
  const esc = (s) => B.esc(s);
  const put = (el, html) => el.replaceChildren(...new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html').body.childNodes);
  const nice = (t) => String(t || '').replace(/ - /g, ': ');
  const platOf = (g) => (B.library.platforms || []).find((p) => p.id === g.platform) || null;
  const reduce = () => document.documentElement.classList.contains('reduce-motion');
  const opt = () => (window.Theme && Theme.json && Theme.json.vitrina) || {};
  const ICON = '<svg viewBox="0 0 46 46" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"><rect x="6" y="10" width="20" height="28" rx="3" transform="rotate(-12 16 24)"/><rect x="20" y="8" width="20" height="28" rx="3" transform="rotate(10 30 22)"/></svg>';

  // ---------- three.js (se carga la primera vez que hace falta) ----------
  let T3 = null;
  const three = () => (T3 = T3 || (async () => {
    const base = new URL('vendor/three/', document.baseURI).href;
    const [THREE, { GLTFLoader }, { RoomEnvironment }] = await Promise.all([import(base + 'three.module.min.js'), import(base + 'GLTFLoader.js'), import(base + 'RoomEnvironment.js')]);
    return { THREE, GLTFLoader, RoomEnvironment };
  })());

  // ---------- Tus modelos ----------
  let models = [], listed = null;
  function parseName(n) {
    const i = n.lastIndexOf(' - ');
    return { title: (i > 0 ? n.slice(0, i) : n).trim(), gameName: i > 0 ? n.slice(i + 3).trim() : '' };
  }
  const gameOf = (m) => {
    if (m.game !== undefined) return m.game;
    const S = window.RelicarioSobres;
    m.game = m.gameName && S && S.gameOfName ? S.gameOfName(m.gameName) : null;
    return m.game;
  };
  // 4.5.0: descripción corta de cada objeto: la tuya (el .txt junto al modelo) o la que trae la app (renderer/vitrina-textos.js).
  const textos = () => import(new URL('vitrina-textos.js', document.baseURI).href).catch((e) => { console.warn('vitrina: sin descripciones', e); return null; });
  const loadList = () => (listed = Promise.all([api.vitrinaList ? api.vitrinaList() : [], textos()]).then(([l, D]) => {
    models = (l || []).map((x) => { const n = parseName(x.name); if (D && !n.gameName) n.gameName = D.juegoDe(n.title); return { ...x, ...n, desc: x.texto || (D ? D.descripcion(n.title, n.gameName) : '') }; });
    return models;
  }).catch((e) => { console.warn('vitrina: no se pudo leer la carpeta', e); models = []; return models; }));
  const ensureList = () => listed || loadList();
  // 1.7.1 (Juanjo): cada modelo empieza bloqueado y se desbloquea cuando te toca su carta «Objeto 3D» en un sobre.
  let paintedSig = '';
  const lockSig = () => models.map((m) => (owned(m) ? 1 : 0)).join('');
  const owned = (m) => { const S = window.RelicarioSobres; return !m || !S || !S.has || S.has('v:' + m.name); };

  // ---------- Cargar un modelo ----------
  async function loadModel(m) {
    const { THREE, GLTFLoader } = await three();
    const mgr = new THREE.LoadingManager();
    {
      // glTF con archivos aparte: «scene.bin» o «textures/x.png» → su archivo de la carpeta.
      // Un .glb suelto solo puede usar lo que lleva dentro (o el propio archivo): nada de internet ni de la red local.
      const PRE = 'boxshelf://local/', files = m.files || {};
      mgr.setURLModifier((u) => {
        if (u === m.url) return u;
        if (files[u]) return files[u];
        if (u.startsWith(PRE)) {
          let rel = u.slice(PRE.length); try { rel = decodeURIComponent(rel); } catch (e) { /* tal cual */ }
          rel = rel.replace(/\\/g, '/').replace(/^\.\//, '');
          if (files[rel]) return files[rel];
          const low = rel.toLowerCase(), k = Object.keys(files).find((f) => f.toLowerCase() === low || low.endsWith('/' + f.toLowerCase()));
          if (k) return files[k];
        }
        // Solo se cargan archivos de la carpeta del modelo (o incrustados): nada de rutas de fuera.
        return /^(data|blob):/.test(u) ? u : 'data:,';
      });
    }
    const gltf = await new GLTFLoader(mgr).loadAsync(m.url);
    const root = gltf.scene || (gltf.scenes && gltf.scenes[0]);
    if (!root) throw new Error('sin escena');
    return { root, clips: gltf.animations || [] };
  }
  // Coloca el modelo de pie y centrado, lo más grande que se pueda sin salirse del pedestal al girar.
  // 4.5.0 (Juanjo: «el lobo y tal los veo muy peques»): antes todos medían lo mismo de largo, y los alargados quedaban pequeños.
  // Ahora cada uno crece hasta su tope de alto, de ancho al girar o de bulto, y se centra por donde tiene el cuerpo, no por lo que sobresale.
  const ALTO = 2.2, ANCHO = 2.9, BULTO = 1.9;
  function fit(THREE, root) {
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root), s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    const pts = [], q = [0, 1, 2].map(() => new THREE.Vector3()), u = new THREE.Vector3(), w = new THREE.Vector3(); let sx = 0, sz = 0, area = 0, tri = 0;
    root.traverse((o) => { if (o.isMesh) tri += (o.geometry.index || o.geometry.attributes.position).count / 3; });
    const paso = Math.max(1, Math.ceil(tri / 40000)) * 3; // en los modelos muy pesados basta con una parte de los triángulos
    root.traverse((o) => {
      if (!o.isMesh) return; const I = o.geometry.index, n = (I || o.geometry.attributes.position).count;
      for (let i = 0; i + 2 < n; i += paso) {
        q.forEach((v, k) => { o.getVertexPosition(I ? I.getX(i + k) : i + k, v); v.applyMatrix4(o.matrixWorld); pts.push(v.x, v.z); });
        const a = u.subVectors(q[1], q[0]).cross(w.subVectors(q[2], q[0])).length(); if (!(a > 0)) continue;
        area += a; sx += a * (q[0].x + q[1].x + q[2].x) / 3; sz += a * (q[0].z + q[1].z + q[2].z) / 3;
      }
    });
    if (area) { c.x += (sx / area - c.x) * 0.6; c.z += (sz / area - c.z) * 0.6; }
    let r = 0; for (let i = 0; i < pts.length; i += 2) r = Math.max(r, Math.hypot(pts[i] - c.x, pts[i + 1] - c.z));
    const d = Math.max(2 * r, 1e-6), h = Math.max(s.y, 1e-6), k = Math.min(ALTO / h, ANCHO / d, BULTO / Math.sqrt(h * d));
    root.scale.multiplyScalar(k);
    root.position.sub(c.multiplyScalar(k));
    root.position.y += (s.y * k) / 2;
    root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const g = new THREE.Group(); g.add(root);
    // Lo que es más largo que ancho (un lobo, un cañón) empieza casi de lado: de frente no se le ve el largo.
    return { group: g, height: s.y * k, yaw: s.z > s.x * 1.3 ? -1.05 : -0.6 };
  }
  // Bloqueado: solo se ve la silueta oscura sobre el pedestal.
  function silhouette(THREE, root) {
    const mat = new THREE.MeshStandardMaterial({ color: 0x0c0e15, roughness: 0.85, metalness: 0.1 });
    root.traverse((o) => {
      if (!o.isMesh) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const mt of ms) { if (!mt) continue; for (const val of Object.values(mt)) if (val && val.isTexture) val.dispose(); mt.dispose(); }
      o.material = mat;
    });
  }
  function dispose(obj) {
    if (!obj) return;
    obj.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const mt of ms) { for (const v of Object.values(mt)) if (v && v.isTexture) v.dispose(); mt.dispose(); }
    });
  }

  // ---------- Miniaturas (se guardan para que la fila salga al momento) ----------
  const thumbKey = (m) => 'rel-vt-mini:' + m.name + ':' + Math.round(m.date || 0);
  const thumbOf = (m) => { try { return localStorage.getItem(thumbKey(m)) || ''; } catch (e) { return ''; } };
  // 4.5.0: las miniaturas de antes (con el objeto más pequeño) ya no valen; se quitan para que no ocupen.
  try { Object.keys(localStorage).filter((k) => k.startsWith('rel-vt-thumb:')).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* nada */ }
  let thumbR = null, thumbQ = Promise.resolve();
  // Recorta la foto a lo que ocupa el objeto, para que todos llenen su cuadro.
  function recorta(de, a) {
    const n = de.width, g = a.getContext('2d', { willReadFrequently: true }), t = 128; g.clearRect(0, 0, 256, 256); g.drawImage(de, 0, 0, t, t);
    const p = g.getImageData(0, 0, t, t).data; let x0 = t, y0 = t, x1 = -1, y1 = -1;
    for (let i = 0; i < t * t; i++) if (p[i * 4 + 3] > 12) { const x = i % t, y = (i / t) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    g.clearRect(0, 0, 256, 256); if (x1 < 0) { g.drawImage(de, 0, 0, 256, 256); return a; }
    const f = n / t, l = (Math.max(x1 - x0, y1 - y0) + 3) * f, cx = (x0 + x1 + 1) / 2 * f, cy = (y0 + y1 + 1) / 2 * f; g.imageSmoothingQuality = 'high';
    g.drawImage(de, cx - l / 2, cy - l / 2, l, l, 0, 0, 256, 256); return a;
  }
  function makeThumb(m) {
    thumbQ = thumbQ.then(async () => {
      if (thumbOf(m)) return;
      const { THREE, RoomEnvironment } = await three();
      if (!thumbR) {
        const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
        r.setSize(512, 512); r.toneMapping = THREE.ACESFilmicToneMapping; r.outputColorSpace = THREE.SRGBColorSpace;
        const sc = new THREE.Scene(); sc.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
        const l = new THREE.DirectionalLight(0xffffff, 1.6); l.position.set(2, 3, 3); sc.add(l);
        const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 50); cam.position.set(0, 1.5, 6.2); cam.lookAt(0, 0.95, 0);
        const out = document.createElement('canvas'); out.width = out.height = 256;
        thumbR = { r, sc, cam, out };
      }
      let md = null;
      try {
        md = await loadModel(m);
        const { group, yaw } = fit(THREE, md.root); group.rotation.y = yaw + 0.1;
        thumbR.sc.add(group); thumbR.r.render(thumbR.sc, thumbR.cam); thumbR.sc.remove(group);
        const url = recorta(thumbR.r.domElement, thumbR.out).toDataURL('image/webp', 0.85);
        try { localStorage.setItem(thumbKey(m), url); } catch (e) { /* sin sitio: se vuelve a hacer otro día */ }
        dispose(md.root);
        document.querySelectorAll(`.vt-th[data-i]`).forEach((el) => { const mm = models[+el.dataset.i]; if (mm === m) { const im = el.querySelector('img'); if (im) { im.classList.remove('ld-err'); im.src = url; } el.classList.remove('vt-noimg'); } });
        document.querySelectorAll('.sb-v3d[data-v3d]').forEach((c) => { if (c.dataset.v3d === m.name) { const box = c.querySelector('.sb-v3dimg'); if (box) box.innerHTML = `<img src="${url}" alt="">`; } });
        paintColPreview();
      } catch (e) { m.broken = true; if (md) dispose(md.root); }
    });
    return thumbQ;
  }

  // ---------- La escena del pedestal ----------
  let V = null; // { THREE, renderer, scene, cam, ped, ring, beam, dust, holder, mixer }
  async function stage() {
    if (V) return V;
    const { THREE, RoomEnvironment } = await three();
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.className = 'vt-canvas';
    const scene = new THREE.Scene();
    scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.55;
    scene.add(new THREE.HemisphereLight(0x9fb8ff, 0x080810, 0.35));
    const cam = new THREE.PerspectiveCamera(32, 16 / 9, 0.05, 100);
    // Pedestal
    const ped = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.25, 0.4, 96), new THREE.MeshStandardMaterial({ color: 0x101218, metalness: 0.6, roughness: 0.35 }));
    body.position.y = -0.2; body.receiveShadow = true; ped.add(body);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.02, 96), new THREE.MeshStandardMaterial({ color: 0x1a1d26, metalness: 0.3, roughness: 0.25 }));
    top.receiveShadow = true; ped.add(top);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.012, 8, 160), new THREE.MeshBasicMaterial({ color: 0x7cc4ff }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.005; ped.add(ring);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(3.2, 64), new THREE.MeshBasicMaterial({ color: 0x7cc4ff, transparent: true, opacity: 0.07, depthWrite: false }));
    glow.rotation.x = -Math.PI / 2; glow.position.y = -0.399; ped.add(glow);
    scene.add(ped);
    // Luces: foco cálido desde arriba y contraluz del color del tema.
    const spot = new THREE.SpotLight(0xfff1dc, 90, 14, 0.42, 0.55, 1.4);
    spot.position.set(0.4, 5.5, 1.5); spot.castShadow = true; spot.shadow.mapSize.set(2048, 2048); spot.shadow.bias = -0.0004;
    scene.add(spot); scene.add(spot.target);
    const rim = new THREE.DirectionalLight(0x7cc4ff, 1.4); rim.position.set(-3, 2, -3); scene.add(rim);
    const fill = new THREE.DirectionalLight(0xffffff, 0.35); fill.position.set(2, 1.5, 4); scene.add(fill);
    // Haz de luz y polvo
    const beam = new THREE.Mesh(new THREE.ConeGeometry(1.5, 5, 64, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff1dc, transparent: true, opacity: 0.035, side: THREE.DoubleSide, depthWrite: false }));
    beam.position.y = 2.2; scene.add(beam);
    const pts = []; for (let i = 0; i < 260; i++) pts.push((Math.random() - 0.5) * 2.2, Math.random() * 3.4, (Math.random() - 0.5) * 2.2);
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xfff1dc, size: 0.012, transparent: true, opacity: 0.5, depthWrite: false }));
    scene.add(dust);
    const holder = new THREE.Group(); scene.add(holder);
    V = { THREE, renderer, scene, cam, ped, ring, glow, rim, beam, dust, holder, mixer: null, clock: new THREE.Clock() };
    return V;
  }
  function accent() {
    const c = getComputedStyle(document.documentElement).getPropertyValue('--bs-color-accent').trim();
    return c || '#7cc4ff';
  }
  function applyOptions() {
    if (!V) return;
    const o = opt(), ring = o.ring || 'tema';
    const col = ring === 'oro' ? '#ffd36b' : ring === 'blanco' ? '#ffffff' : accent();
    try { V.ring.material.color.set(col); V.glow.material.color.set(col); V.rim.color.set(ring === 'blanco' ? '#c8d4ff' : col); } catch (e) { /* color raro del tema */ }
    V.ring.visible = V.glow.visible = ring !== 'no';
    V.beam.visible = o.beam !== false;
    V.dust.visible = o.dust !== false && !reduce();
  }

  // ---------- Pantalla Vitrina ----------
  let el = null, idx = 0, cur = null, loadTok = 0, raf = 0;
  const view = { yaw: -0.6, pitch: 0, zoom: 1, tYaw: -0.6, tPitch: 0, tZoom: 1, lastInput: 0 };
  function paintVitrina(host) {
    el = host; el.classList.add('vt-screen');
    if (!models.length) {
      put(el, `<div class="vt-empty"><div class="hero-kicker">Vitrina</div><h1 class="hero-title">Aún no hay modelos</h1>
        <p>Baja modelos 3D (por ejemplo de Sketchfab, en formato GLB) y ponlos en <b>Relicario-datos\\vitrina</b> con el nombre «Nombre - Juego», como <i>Espada Maestra - Ocarina of Time.glb</i>. La app los relaciona sola con la ficha de su juego.</p>
        ${api.vitrinaOpenDir ? '<button type="button" class="museo-chip" data-nav data-act="dir">Abrir la carpeta de la vitrina</button>' : ''}</div>`);
      const b = el.querySelector('[data-act="dir"]'); if (b) b.onclick = () => api.vitrinaOpenDir();
      setTimeout(() => B.focus(el.querySelector('[data-nav]')));
      return;
    }
    idx = Math.max(0, Math.min(idx, models.length - 1));
    paintedSig = lockSig();
    put(el, `<div class="vt-stage"></div>
      <div class="vt-count">${models.filter(owned).length} de ${models.length} ${models.length === 1 ? 'modelo' : 'modelos'} desbloqueados</div>
      <div class="vt-info"></div>
      <div class="vt-row">${models.map((m, i) => { const t = thumbOf(m); return `<button type="button" class="vt-th${t ? '' : ' vt-noimg'}${owned(m) ? '' : ' vt-locked'}" data-nav data-i="${i}"><img src="${esc(t)}" alt=""><span>${esc(m.title)}</span></button>`; }).join('')}</div>
      <div class="vt-load" hidden>Cargando el modelo…</div>`);
    el.querySelectorAll('.vt-th').forEach((b) => { b.onclick = () => select(+b.dataset.i); });
    stage().then((v) => {
      if (!el || !el.isConnected) return;
      el.querySelector('.vt-stage').appendChild(v.renderer.domElement);
      wirePointer(v.renderer.domElement);
      applyOptions();
      select(idx, true);
      startLoop();
      models.forEach((m) => { if (!thumbOf(m)) makeThumb(m); });
    }).catch((e) => { console.error(e); B.toast('La vitrina no puede dibujar en 3D en este equipo'); });
    setTimeout(() => B.focus(el.querySelector(`.vt-th[data-i="${idx}"]`)));
  }
  function paintInfo() {
    const m = models[idx], box = el && el.querySelector('.vt-info'); if (!m || !box) return;
    const g = gameOf(m), p = g && platOf(g);
    if (!owned(m)) {
      put(box, `<div class="hero-kicker vt-kick">🔒 Bloqueado</div><h1 class="vt-title">???</h1>
        <div class="vt-game vt-hint"><span>Te puede tocar en un sobre. Cuando salga su carta, se desbloquea aquí.</span></div>`);
      encaja(); B.hints(); return;
    }
    const kick = ['◆ Modelo 3D', p && p.name, g && g.year].filter(Boolean).join(' · ');
    put(box, `<div class="hero-kicker vt-kick">${esc(kick)}</div><h1 class="vt-title">${esc(m.title)}</h1>
      ${m.desc ? `<p class="vt-desc">${esc(m.desc)}</p>` : ''}
      ${g ? `<div class="vt-game">${g.cover ? `<img src="${esc(g.cover)}" alt="">` : ''}<span>${esc(nice(g.title))}</span></div>` : m.gameName ? `<div class="vt-game"><span>${esc(m.gameName)}</span></div>` : ''}`);
    const im = box.querySelector('.vt-game img'); if (im) im.onerror = () => { im.remove(); }; // sin carátula (sin internet, por ejemplo): solo el nombre, sin hueco
    encaja();
    if (g) { const bd = B.backdropOf(g); B.setBackground('vt-' + g.id, (bd && bd.src) || g.cover, (p && p.color) || '#05060a', bd && bd.kind); }
    B.hints();
  }
  // 4.5.0: que nada se solape. A lo ancho, el texto llega hasta el pedestal (que mide según el alto de la ventana); a lo alto, si entre el
  // contador de arriba y la fila de abajo no cabe todo, encogen el título y la descripción. La carátula y el nombre del juego no se tocan.
  function encaja() {
    const box = el && el.querySelector('.vt-info'), st = el && el.querySelector('.vt-stage'), n = el && el.querySelector('.vt-count'); if (!box || !st || !st.clientWidth) return;
    const W = st.clientWidth, H = st.clientHeight, vw = Math.min(W / 100, H * 0.017778);
    box.style.setProperty('--vt-ancho', Math.max(24 * vw, W * 0.655 - H * 0.4 - 7.5 * vw) + 'px');
    const tope = n.getBoundingClientRect().bottom + 1.2 * vw;
    for (let k = 1; k >= 0.55; k -= 0.05) { box.style.setProperty('--vt-k', k.toFixed(2)); if (box.getBoundingClientRect().top >= tope) break; }
  }
  addEventListener('resize', () => { if (B.screen === 'vitrina') encaja(); });
  async function select(i, force) {
    if (!models.length) return;
    i = (i + models.length) % models.length;
    if (i === idx && cur && !force) return;
    idx = i;
    const th = el && el.querySelector(`.vt-th[data-i="${i}"]`); if (th && B.focused !== th) B.focus(th);
    paintInfo();
    const v = await stage(), tok = ++loadTok, m = models[i];
    const ld = el && el.querySelector('.vt-load'); if (ld) ld.hidden = false;
    let md = null;
    try { md = await loadModel(m); } catch (e) {
      console.warn('vitrina: no se pudo abrir', m.name, e);
      if (tok === loadTok) {
        if (ld) ld.hidden = true; B.toast(`No se pudo abrir «${m.title}». ¿Es un .glb o un glTF completo?`);
        // Que no se quede en el pedestal el modelo anterior con el nombre de este.
        if (cur) { v.holder.remove(cur.group); dispose(cur.group); cur = null; }
        if (v.mixer) { v.mixer.stopAllAction(); v.mixer = null; }
      }
      return;
    }
    if (tok !== loadTok || !el || !el.isConnected) { dispose(md.root); return; }
    if (ld) ld.hidden = true;
    if (cur) { v.holder.remove(cur.group); dispose(cur.group); }
    if (v.mixer) { v.mixer.stopAllAction(); v.mixer = null; }
    if (!owned(m)) silhouette(v.THREE, md.root);
    const f = fit(v.THREE, md.root);
    cur = { group: f.group, height: f.height };
    v.holder.add(f.group);
    // Si el modelo trae animación (un personaje que respira, una llama…), se reproduce la primera.
    if (md.clips.length && !reduce()) { v.mixer = new v.THREE.AnimationMixer(md.root); v.mixer.clipAction(md.clips[0]).play(); }
    view.tYaw = view.yaw = f.yaw; view.tPitch = view.pitch = 0; view.tZoom = view.zoom = 1;
    if (!reduce()) { f.group.scale.setScalar(0.85); cur.pop = performance.now(); }
    if (!thumbOf(m)) makeThumb(m);
  }
  // Ratón: arrastrar gira, la rueda acerca.
  function wirePointer(cv) {
    if (cv.dataset.wired) return; cv.dataset.wired = '1';
    let drag = null;
    cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => {
      if (!drag) return;
      view.tYaw += (e.clientX - drag.x) * 0.008; view.tPitch = Math.max(-0.5, Math.min(0.7, view.tPitch + (e.clientY - drag.y) * 0.005));
      drag = { x: e.clientX, y: e.clientY }; view.lastInput = performance.now();
    });
    cv.addEventListener('pointerup', () => { drag = null; });
    cv.addEventListener('wheel', (e) => { view.tZoom = Math.max(0.6, Math.min(2.6, view.tZoom * (e.deltaY < 0 ? 1.1 : 0.9))); view.lastInput = performance.now(); e.preventDefault(); }, { passive: false });
  }
  function startLoop() { if (!raf) raf = requestAnimationFrame(loop); }
  function loop(t) {
    raf = 0;
    if (B.screen !== 'vitrina' || !V || !el || !el.isConnected) return; // fuera de la vitrina no se dibuja nada
    const v = V, cv = v.renderer.domElement, w = cv.parentElement ? cv.parentElement.clientWidth : 0, h = cv.parentElement ? cv.parentElement.clientHeight : 0;
    if (w && h && (cv.width !== Math.round(w * v.renderer.getPixelRatio()) || cv.height !== Math.round(h * v.renderer.getPixelRatio()))) { v.renderer.setSize(w, h, false); cv.style.width = w + 'px'; cv.style.height = h + 'px'; }
    const dt = Math.min(0.05, v.clock.getDelta());
    // Stick derecho: girar (izquierda/derecha) e inclinar (arriba/abajo).
    const st = window.Input && Input.rightStick ? Input.rightStick() : { x: 0, y: 0 };
    if (Math.abs(st.x) + Math.abs(st.y) > 0.05) { view.tYaw += st.x * dt * 2.6; view.tPitch = Math.max(-0.5, Math.min(0.7, view.tPitch + st.y * dt * 1.6)); view.lastInput = t; }
    if (zoomHeld) { view.tZoom = Math.max(0.6, Math.min(2.6, view.tZoom * (1 + zoomHeld * dt * 1.4))); view.lastInput = t; }
    // Si no lo tocas en 3 s, gira despacito solo.
    if (opt().spin !== false && !reduce() && t - view.lastInput > 3000) view.tYaw += dt * 0.35;
    // Al acercar mucho el modelo, la descripción se aparta para no quedar encima de él.
    el.classList.toggle('vt-cerca', view.tZoom > 1.12);
    const k = reduce() ? 1 : 1 - Math.pow(0.001, dt);
    view.yaw += (view.tYaw - view.yaw) * k; view.pitch += (view.tPitch - view.pitch) * k; view.zoom += (view.tZoom - view.zoom) * k;
    if (cur) {
      cur.group.rotation.y = view.yaw;
      if (cur.pop) { const p = Math.min(1, (t - cur.pop) / 500); cur.group.scale.setScalar(0.85 + 0.15 * (1 - Math.pow(1 - p, 3))); if (p >= 1) cur.pop = 0; }
    }
    if (v.mixer) v.mixer.update(dt);
    if (v.dust.visible) { v.dust.rotation.y += dt * 0.03; v.dust.position.y = Math.sin(t / 4000) * 0.05; }
    // Cámara: el pedestal a la derecha, la información a la izquierda (como en el tema Cine).
    const H = cur ? cur.height : 2, dist = 6.4 / view.zoom, lookY = Math.min(1.25, 0.2 + H * 0.4);
    v.cam.aspect = w && h ? w / h : 16 / 9;
    v.cam.position.set(0, lookY + 0.3 + Math.sin(view.pitch) * dist, Math.cos(view.pitch) * dist);
    v.cam.lookAt(0, lookY, 0);
    if (w && h) v.cam.setViewOffset(w, h, -w * 0.155, h * 0.12, w, h); else v.cam.clearViewOffset();
    v.cam.updateProjectionMatrix();
    v.renderer.render(v.scene, v.cam);
    raf = requestAnimationFrame(loop);
  }
  let zoomHeld = 0, zoomTimer = 0;
  function zoomPulse(d) { zoomHeld = d; clearTimeout(zoomTimer); zoomTimer = setTimeout(() => { zoomHeld = 0; }, 180); }

  B.registerScreen('vitrina', {
    render: (host) => { const S = window.RelicarioSobres; Promise.all([ensureList(), S && S.ready ? S.ready().catch(() => null) : null]).then(() => { paintVitrina(host); B.hints(); }); },
    onShow: (host) => {
      if (!models.length || el !== host) return;
      // Si te ha tocado un modelo en un sobre mientras estabas fuera, se vuelve a pintar ya desbloqueado.
      if (lockSig() !== paintedSig) { paintVitrina(host); B.hints(); return; }
      applyOptions(); paintInfo(); startLoop();
    },
    get crumb() { return ['Mi colección', 'Vitrina']; },
    hints: () => (!models.length ? [['A', 'Abrir carpeta'], ['B', 'Volver']]
      : [['◀ ▶', 'Modelo'], ['R', 'Girar'], ['LT RT', 'Zoom'], ...(owned(models[idx]) && gameOf(models[idx] || {}) ? [['A', 'Abrir ficha del juego']] : []), ['X', 'Carpeta'], ['B', 'Volver']]),
    onAction: (a) => {
      if (!models.length) return false;
      if (a === 'left' || a === 'right' || a === 'prev' || a === 'next') { select(idx + (a === 'right' || a === 'next' ? 1 : -1)); B.play('move'); return true; }
      if (a === 'up' || a === 'down') return true;
      if (a === 'pagePrev' || a === 'pageNext') { zoomPulse(a === 'pageNext' ? 1 : -1); return true; }
      if (a === 'accept' && !owned(models[idx])) { B.toast('Aún no lo tienes: te puede tocar en un sobre'); return true; }
      if (a === 'accept') { const g = gameOf(models[idx]); if (g) { B.play('accept'); B.openGame(g); } else B.toast('Este modelo no está relacionado con ningún juego del archivo. Llámalo «Nombre - Juego»'); return true; }
      if (a === 'mark') { if (api.vitrinaOpenDir) api.vitrinaOpenDir(); return true; }
      return false;
    },
  });

  // ---------- Pantalla Mi colección ----------
  let colEl = null;
  const P = () => window.Profile;
  function avatarsInfo() {
    const pr = P(); if (!pr || !pr.ACHIEVEMENTS) return { have: 0, tot: 0, html: '' };
    const un = (pr.data && pr.data.unlocked) || {};
    const all = pr.ACHIEVEMENTS.filter((a) => a.avatar);
    const got = all.filter((a) => un[a.id]).sort((a, b) => String(un[b.id]).localeCompare(String(un[a.id])));
    const show = [...got.slice(0, 8), ...all.filter((a) => !un[a.id]).slice(0, Math.max(4, 12 - Math.min(8, got.length)))].slice(0, 12);
    return { have: got.length, tot: all.length, html: show.map((a) => pr.avatarHtml(a.avatar.id, 'vt-av', !un[a.id])).join('') };
  }
  function paintColPreview() {
    const box = colEl && colEl.isConnected && colEl.querySelector('.col-vt-prev'); if (!box) return;
    const m = models.find((x) => owned(x) && thumbOf(x)) || models.find((x) => thumbOf(x));
    if (m && !owned(m)) { put(box, `<img class="vt-sil" src="${esc(thumbOf(m))}" alt="">`); return; }
    put(box, m ? `<img src="${esc(thumbOf(m))}" alt="">` : '<div class="col-ped"><i></i><b></b></div>');
  }
  function paintCol(host) {
    colEl = host; host.classList.add('col-screen');
    const S = window.RelicarioSobres, av = avatarsInfo();
    const have = S ? S.owned() : 0, tot = S ? S.total() : 0, leg = S ? S.legendary() : 0;
    const cards = S ? S.recentHtml(3) : [];
    const pct = (a, b) => (b ? Math.max(a ? 1.5 : 0, (a / b) * 100) : 0).toFixed(1);
    put(host, `<div class="col-head"><h1 class="col-h1">Mi colección</h1><p>Todo lo que has ido consiguiendo, en un mismo sitio</p></div>
      <div class="col-panels">
        <button type="button" class="col-panel" data-nav data-go="album">
          <div class="col-prev col-cards">${cards.length ? cards.map((c, i) => `<div class="col-card col-card-${i}">${c}</div>`).join('') : '<p class="col-none">Abre tu sobre en Explorar → Sobres</p>'}</div>
          <div class="col-tx"><h2>Álbum de cartas</h2><small>${have.toLocaleString('es')} de ${tot.toLocaleString('es')} cartas${leg ? ` · ${leg} ${leg === 1 ? 'legendaria' : 'legendarias'}` : ''}</small><i class="col-bar" style="--p:${pct(have, tot)}%"></i></div>
        </button>
        <button type="button" class="col-panel" data-nav data-go="avatares">
          <div class="col-prev col-avs">${av.html}</div>
          <div class="col-tx"><h2>Avatares</h2><small>${av.have} de ${av.tot} · se ganan con logros</small><i class="col-bar" style="--p:${pct(av.have, av.tot)}%"></i></div>
        </button>
        <button type="button" class="col-panel col-panel-vt" data-nav data-go="vitrina">
          <div class="col-prev col-vt-prev"></div>
          <div class="col-tx"><h2>Vitrina</h2><small>${models.length ? `${models.filter(owned).length} de ${models.length} ${models.length === 1 ? 'modelo 3D' : 'modelos 3D'} · se ganan en los sobres` : 'Tus modelos 3D, en un pedestal'}</small></div>
        </button>
      </div>`);
    if (S && S.fitCovers) S.fitCovers(host);
    paintColPreview();
    host.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => go(b.dataset.go); });
    setTimeout(() => B.focus(host.querySelector('[data-go]')));
  }
  function go(where) {
    B.play('accept');
    if (where === 'album') B.openScreen('sobres-album');
    else if (where === 'avatares') B.openScreen('logros');
    else B.openScreen('vitrina');
  }
  B.registerScreen('coleccion', {
    render: (host) => {
      const S = window.RelicarioSobres;
      Promise.all([ensureList(), S && S.ready ? S.ready() : null]).then(() => { paintCol(host); B.hints(); models.forEach((m) => { if (!thumbOf(m)) makeThumb(m); }); });
    },
    onShow: (host) => { loadList().then(() => { if (B.screen === 'coleccion') { const f = B.focused && B.focused.dataset.go; paintCol(host); if (f) B.focus(host.querySelector(`[data-go="${f}"]`)); } }); },
    get crumb() { return ['Mi colección']; },
    hints: () => [['◀ ▶', 'Elegir'], ['A', 'Entrar'], ['B', 'Volver']],
    onAction: (a) => {
      if (a === 'accept' && B.focused && B.focused.dataset.go) { go(B.focused.dataset.go); return true; }
      if (a === 'up' || a === 'down') return true;
      return false;
    },
  });

  // ---------- Tarjeta del menú (justo detrás de las consolas) ----------
  B.registerExplore({ id: 'coleccion', first: true, icon: ICON, name: 'Mi colección', color: '#3a2f66',
    open: () => { loadList(); B.openScreen('coleccion'); },
    meta: () => 'Cartas, avatares y vitrina 3D',
    text: () => 'Tu álbum de cartas, los avatares que has ganado con logros y tu vitrina de modelos 3D.' });
  // 1.7.1: para las cartas «Objeto 3D» de los sobres (su imagen es la miniatura del modelo) y para abrir un modelo.
  window.RelicarioVitrina = {
    thumbOfName: (name) => { const m = models.find((x) => x.name === name); return m ? thumbOf(m) : ''; },
    // 1.14.0: miniatura para el panel «Vitrina 3D» de Mi colección (la de uno que tengas; si no, una silueta).
    previewThumb: () => { const m = models.find((x) => owned(x) && thumbOf(x)) || models.find((x) => thumbOf(x)); return m ? { src: thumbOf(m), locked: !owned(m) } : null; },
    // 3.8.0: para «Tu setup» (renderer/setup/cosas.js): tus modelos ya desbloqueados y cómo se cargan.
    lista: () => ensureList(), mios: () => models.filter((m) => owned(m) && !m.broken).map((m) => ({ name: m.name, title: m.title, gameName: m.gameName, cm: m.cm || 0, thumb: thumbOf(m) })),
    carga: async (name) => { const m = models.find((x) => x.name === name); if (!m) throw new Error('ese modelo ya no está'); return loadModel(m); },
    open: (name) => ensureList().then(() => { const i = models.findIndex((x) => x.name === name); if (i >= 0) idx = i; B.openScreen('vitrina'); }),
  };
  // Las miniaturas que falten se hacen al rato de arrancar, sin prisa, para que las cartas tengan su imagen.
  // Al arrancar solo se hacen las miniaturas de modelos normales; uno muy pesado se hace cuando lo eliges en la Vitrina.
  const AUTO_THUMB_MAX = 60 * 1024 * 1024;
  loadList().then(() => setTimeout(() => { models.forEach((m) => { if (!thumbOf(m) && !(m.size > AUTO_THUMB_MAX)) makeThumb(m); }); }, 15000));
})();
