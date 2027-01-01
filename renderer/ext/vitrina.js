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
    if (window.RelicarioNitidez) RelicarioNitidez.aligera(THREE); // 5.7.0
    return { THREE, GLTFLoader, RoomEnvironment };
  })());

  // ---------- Tus modelos ----------
  let models = [], listed = null;
  function parseName(n) {
    const i = n.lastIndexOf(' - ');
    return { title: (i > 0 ? n.slice(0, i) : n).trim(), gameName: i > 0 ? n.slice(i + 3).trim() : '' };
  }
  // Juegos de ordenador, que no están en el archivo: sin ficha antes que con la de otro que se llame parecido.
  const SOLO_PC = /^(league of legends|digimon masters)$/i;
  const gameOf = (m) => {
    if (m.game !== undefined) return m.game;
    const S = window.RelicarioSobres;
    m.game = m.gameName && S && S.gameOfName ? S.gameOfName(m.gameName) : null;
    if (m.game && SOLO_PC.test(m.gameName) && B.norm(m.game.title) !== B.norm(m.gameName)) m.game = null;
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
    return { group: g, height: s.y * k, ancho: d * k, yaw: s.z > s.x * 1.3 ? -1.05 : -0.6 };
  }
  // Bloqueado: solo se ve la silueta oscura sobre el pedestal.
  function silhouette(THREE, root) {
    // Negra, sin relieve por dentro (con la luz de estudio se adivinaba qué era): solo un hilo de luz por el borde.
    const mat = new THREE.MeshLambertMaterial({ color: 0x000000 });
    mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(.006, .007, .011) + vec3(.10, .13, .19) * pow(1. - abs(dot(normal, normalize(vViewPosition))), 5.);'); };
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
      for (const mt of ms) { for (const [k, v] of Object.entries(mt)) if (v && v.isTexture && k !== 'envMap') v.dispose(); mt.dispose(); }
    });
  }

  // ---------- Miniaturas (se guardan para que la fila salga al momento) ----------
  const thumbKey = (m) => 'rel-vt-mini:' + m.name + ':' + Math.round(m.date || 0);
  const thumbOf = (m) => { try { return localStorage.getItem(thumbKey(m)) || ''; } catch (e) { return ''; } };
  // 4.5.0: las miniaturas de antes (con el objeto más pequeño) ya no valen; se quitan para que no ocupen.
  try { Object.keys(localStorage).filter((k) => k.startsWith('rel-vt-thumb:')).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* nada */ }
  let thumbR = null, thumbQ = Promise.resolve();
  // 4.10.2: hacer una miniatura dejaba la pantalla parada un momento. Ahora la tarjeta gráfica prepara el dibujo por su cuenta
  // (compileAsync), se guardan los últimos materiales para no volver a prepararlo con cada modelo y se espera a un hueco.
  const hueco = () => new Promise((ok) => requestIdleCallback(ok, { timeout: 1000 }));
  function sueltaMini(root) {
    const mats = new Set();
    root.traverse((o) => { if (o.geometry) o.geometry.dispose(); for (const mt of o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []) mats.add(mt); });
    for (const mt of mats) { for (const [k, v] of Object.entries(mt)) if (v && v.isTexture && k !== 'envMap') v.dispose(); thumbR.mats.push(mt); }
    while (thumbR.mats.length > 24) thumbR.mats.shift().dispose();
  }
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
      await hueco();
      const { THREE, RoomEnvironment } = await three();
      if (!thumbR) {
        const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.debug.checkShaderErrors = false;
        r.setSize(512, 512); r.toneMapping = THREE.ACESFilmicToneMapping; r.outputColorSpace = THREE.SRGBColorSpace;
        const sc = new THREE.Scene(); sc.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
        const l = new THREE.DirectionalLight(0xffffff, 1.6); l.position.set(2, 3, 3); sc.add(l);
        const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 50); cam.position.set(0, 1.5, 6.2); cam.lookAt(0, 0.95, 0);
        const out = document.createElement('canvas'); out.width = out.height = 256;
        thumbR = { r, sc, cam, out, mats: [] };
      }
      let md = null;
      try {
        md = await loadModel(m);
        const { group, yaw } = fit(THREE, md.root); group.rotation.y = yaw + 0.1;
        await hueco(); await thumbR.r.compileAsync(group, thumbR.cam, thumbR.sc);
        thumbR.sc.add(group); thumbR.r.render(thumbR.sc, thumbR.cam); thumbR.sc.remove(group);
        const url = recorta(thumbR.r.domElement, thumbR.out).toDataURL('image/webp', 0.85);
        try { localStorage.setItem(thumbKey(m), url); } catch (e) { /* sin sitio: se vuelve a hacer otro día */ }
        sueltaMini(md.root);
        document.querySelectorAll(`.vt-th[data-i]`).forEach((el) => { const mm = models[+el.dataset.i]; if (mm === m) { const im = el.querySelector('img'); if (im) { im.classList.remove('ld-err'); im.src = url; } el.classList.remove('vt-noimg'); } });
        document.querySelectorAll('.sb-v3d[data-v3d]').forEach((c) => { if (c.dataset.v3d === m.name) { const box = c.querySelector('.sb-v3dimg'); if (box) box.innerHTML = `<img src="${url}" alt="">`; } });
        if (colEl && colEl.querySelector('.col-vt-prev .col-ped')) paintColPreview(); // la primera que se hace, si aún no había ninguna
      } catch (e) { m.broken = true; if (md) dispose(md.root); }
    });
    return thumbQ;
  }

  // ---------- Luz, materiales y color ----------
  function estudio(THREE) {
    const sc = new THREE.Scene(), caja = new THREE.BoxGeometry(1, 1, 1);
    const sala = new THREE.Mesh(caja, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.05, 0.055, 0.07), side: THREE.BackSide })); sala.scale.set(14, 10, 14); sc.add(sala);
    const panel = (x, y, z, w, h, f, c = [1, 1, 1]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c[0] * f, c[1] * f, c[2] * f), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); sc.add(m); };
    panel(-4.5, 2.6, 3.4, 3.2, 3.6, 7, [1, 0.95, 0.87]); // ventana grande, a la izquierda
    panel(5.2, 1.2, 1.6, 0.8, 5.5, 8, [0.88, 0.94, 1]); // tira alta, a la derecha
    panel(-5.4, 0.8, -3, 0.9, 5.5, 9, [0.88, 0.94, 1]); // contraluces
    panel(4.6, 1.6, -4.2, 1.2, 5, 9);
    panel(0, 4.8, -0.5, 4.5, 2.2, 4); // techo
    return sc;
  }
  function halo(THREE) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 40, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.42)'); g.addColorStop(0.55, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  // Superficie de la peana: refleja el objeto. Se dibuja otra vez, a media resolución, con la cámara puesta del revés bajo la peana.
  function reflejo(THREE) {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }), cam = new THREE.PerspectiveCamera(), clip = new THREE.Vector2();
    const u = { espejo: { value: rt.texture }, pant: { value: new THREE.Vector2(1, 1) }, sombra: { value: null }, giro: { value: 0 }, hay: { value: 0 } };
    const material = new THREE.MeshStandardMaterial({ color: 0x2b2e38, metalness: 0.35, roughness: 0.42 });
    material.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = 'varying vec2 vPlano;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlano = vec2(position.x, -position.y);');
      sh.fragmentShader = 'uniform sampler2D espejo, sombra; uniform vec2 pant; uniform float giro, hay; varying vec2 vPlano;\n' + sh.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
          float cg = cos(giro), sg = sin(giro); vec2 q = vec2(cg * vPlano.x - sg * vPlano.y, sg * vPlano.x + cg * vPlano.y);
          float som = hay * texture2D(sombra, q / 3.2 + .5).a; diffuseColor.rgb *= 1. - .9 * som;`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          vec2 uvE = vec2(gl_FragCoord.x / pant.x, 1. - gl_FragCoord.y / pant.y); vec4 re = vec4(0.);
          for (int i = 0; i < 16; i++) { float a = float(i) * 2.39996, d = sqrt(float(i) / 16.) * .0065; re += texture2D(espejo, uvE + vec2(cos(a) * pant.y / pant.x, sin(a)) * d); }
          re /= 16.; totalEmissiveRadiance += re.rgb * .42 * (1. - .75 * smoothstep(.55, 1.12, length(vPlano)));`)
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= 1. - som; reflectedLight.indirectSpecular *= 1. - .8 * som;');
    };
    return { rt, material, u,
      dibuja(r, scene, main, ocultar) {
        r.getDrawingBufferSize(clip); u.pant.value.copy(clip); const w = Math.max(4, clip.x >> 1), h = Math.max(4, clip.y >> 1); if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
        main.updateMatrixWorld(); // cámara reflejada en el suelo, con la imagen dada la vuelta en vertical
        cam.matrixAutoUpdate = false; cam.matrix.makeScale(1, -1, 1).multiply(main.matrixWorld).multiply(new THREE.Matrix4().makeScale(1, -1, 1)); cam.matrixWorldNeedsUpdate = true; cam.updateMatrixWorld();
        cam.projectionMatrix.copy(main.projectionMatrix); cam.projectionMatrix.elements[9] *= -1; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
        const vis = ocultar.map((o) => o.visible), sm = r.shadowMap.autoUpdate; ocultar.forEach((o) => { o.visible = false; });
        r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.render(scene, cam); r.setRenderTarget(null); r.shadowMap.autoUpdate = false;
        ocultar.forEach((o, i) => { o.visible = vis[i]; }); return () => { r.shadowMap.autoUpdate = sm; };
      } };
  }
  // Sombra de contacto: el objeto visto desde debajo de la peana, más oscuro cuanto más cerca del suelo, y difuminado.
  function sombraDe(v, group) {
    const { THREE, renderer: r } = v, N = 256, c0 = new THREE.OrthographicCamera(-1.6, 1.6, 1.6, -1.6, 0, 0.7); c0.position.set(0, -0.02, 0); c0.up.set(0, 0, 1); c0.lookAt(0, 1, 0);
    const sc = new THREE.Scene(), rt = new THREE.WebGLRenderTarget(N, N), y = group.rotation.y, padre = group.parent; group.rotation.y = 0;
    sc.overrideMaterial = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: '#include <common>\n#include <skinning_pars_vertex>\nvarying float z; void main(){\n#include <skinbase_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\n#include <project_vertex>\nz = gl_Position.z * .5 + .5; }',
      fragmentShader: 'varying float z; void main(){ float a = 1. - clamp(z, 0., 1.); gl_FragColor = vec4(0., 0., 0., a * a); }' });
    sc.add(group); r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.render(sc, c0); const px = new Uint8Array(N * N * 4); r.readRenderTargetPixels(rt, 0, 0, N, N, px); r.setRenderTarget(null);
    sc.remove(group); if (padre) padre.add(group); group.rotation.y = y; rt.dispose(); sc.overrideMaterial.dispose();
    const a = document.createElement('canvas'), b = document.createElement('canvas'); a.width = a.height = b.width = b.height = N;
    const im = a.getContext('2d').createImageData(N, N); // vista desde abajo: x va al revés
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) im.data[(j * N + (N - 1 - i)) * 4 + 3] = px[(j * N + i) * 4 + 3];
    a.getContext('2d').putImageData(im, 0, 0); const g = b.getContext('2d'); g.filter = 'blur(9px)'; g.drawImage(a, 0, 0); g.filter = 'blur(3px)'; g.globalAlpha = 0.6; g.drawImage(a, 0, 0);
    const u = v.espejo.u; if (u.sombra.value) u.sombra.value.dispose(); const t = new THREE.CanvasTexture(b); t.flipY = false; u.sombra.value = t; u.hay.value = 1;
  }
  // Los modelos vienen casi todos con el mismo material mate. Lo que es de metal brilla como metal, y lo demás gana un poco de lustre.
  const METAL = /\b(sword|greatsword|espada|shield|escudo|key|keyblade|llave|helm|helmet|casco|yelmo|badge|insignia|ring|anillo|blades?|espadas|hammer|martillo|cleaver|gear|rex|ray|feisar|ship|nave|kart|gun|pistola|arwing|falcon|layton|patriot|turret|torreta|pip boy|fat man)\b/;
  function materiales(root, m) {
    const metal = METAL.test(m.title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' '));
    const vistos = new Set();
    root.traverse((o) => { if (o.isMesh) for (const mt of Array.isArray(o.material) ? o.material : [o.material]) if (mt && mt.isMeshStandardMaterial) vistos.add(mt); });
    vistos.forEach((mt) => {
      if (mt.metalness < 0.2 && mt.roughness < 0.3) mt.envMap = V.scene.environment, mt.envMapIntensity = 0.12, mt.roughness = 0.3; // cristales y pantallas: un reflejo suave, que apagadas no parezcan encendidas
      if (mt.metalness > 0.2 || mt.roughness < 0.3) return; // ya venía con su brillo puesto a propósito
      if (!metal) { if (!mt.roughnessMap) mt.roughness = Math.min(mt.roughness, 0.6); return; }
      mt.roughnessMap = mt.metalnessMap = null; mt.metalness = 0.7; mt.roughness = 0.36;
      // Dentro de un objeto de metal, lo gris es acero y lo de color es pintura, cuero o madera.
      mt.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nfloat mx = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), mn = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)); float pint = smoothstep(.22, .6, (mx - mn) / max(mx, .02)); metalnessFactor *= 1. - .65 * pint; roughnessFactor = mix(roughnessFactor, .45, pint);'); };
      mt.needsUpdate = true;
    });
  }
  // Color de cada juego: el tono vivo que más se ve en su carátula. Sin carátula, el del propio objeto.
  const tonos = new Map();
  async function tonoDe(src) {
    if (tonos.has(src)) return tonos.get(src);
    let out = '';
    try {
      const im = new Image(); im.crossOrigin = 'anonymous'; im.src = src; await im.decode(); const N = 48, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(im, im.width * 0.06, im.height * 0.1, im.width * 0.88, im.height * 0.84, 0, 0, N, N); const d = x.getImageData(0, 0, N, N).data, B0 = Array.from({ length: 24 }, () => [0, 0, 0]);
      for (let i = 0; i < d.length; i += 4) {
        const [r, g, b] = [d[i] / 255, d[i + 1] / 255, d[i + 2] / 255], M = Math.max(r, g, b), n = M - Math.min(r, g, b); if (d[i + 3] < 128 || M < 0.16 || n / M < 0.22) continue;
        const h = (M === r ? (g - b) / n + 6 : M === g ? (b - r) / n + 2 : (r - g) / n + 4) % 6, k = B0[Math.floor(h * 4) % 24], w = (n / M) * M; k[0] += w; k[1] += h * w; k[2] += (n / M) * w;
      }
      const s = B0.map((k, i) => k[0] + 0.5 * (B0[(i + 1) % 24][0] + B0[(i + 23) % 24][0])), i = s.indexOf(Math.max(...s)), k = B0[i];
      if (k[0] > 12) out = `hsl(${Math.round((k[1] / k[0]) * 60)}, ${Math.round(Math.min(90, 45 + (k[2] / k[0]) * 50))}%, 62%)`;
    } catch (e) { /* carátula que no se deja leer */ }
    tonos.set(src, out); return out;
  }
  async function colorDe(m) {
    if (!owned(m)) return '';
    const g = gameOf(m);
    return (g && g.cover && await tonoDe(g.cover)) || (thumbOf(m) ? tonoDe(thumbOf(m)) : '');
  }

  // ---------- La escena del pedestal ----------
  let V = null; // { THREE, renderer, scene, cam, ped, ring, beam, dust, holder, mixer }
  async function stage() {
    if (V) return V;
    const { THREE } = await three();
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    RelicarioNitidez.deCerca(renderer);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.className = 'vt-canvas';
    const scene = new THREE.Scene();
    // Estudio de fotos: cuarto oscuro con paneles de luz. Es lo que se ve reflejado en los metales y lo que recorta la silueta.
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(estudio(THREE), 0.02).texture; pm.dispose();
    scene.environmentIntensity = 0.8;
    const cam = new THREE.PerspectiveCamera(32, 16 / 9, 0.05, 100);
    // Peana: un disco fino con el canto redondeado, sobre un pie más estrecho que casi no se ve, para que parezca que flota.
    const ped = new THREE.Group();
    const canto = [[0, -0.075], [1.1, -0.075], [1.135, -0.068], [1.15, -0.05], [1.15, -0.022], [1.142, -0.007], [1.125, 0]].map(([x, y]) => new THREE.Vector2(x, y));
    const body = new THREE.Mesh(new THREE.LatheGeometry(canto, 160), new THREE.MeshStandardMaterial({ color: 0x23262f, metalness: 0.9, roughness: 0.28 }));
    ped.add(body);
    const pie = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.9, 0.07, 96), new THREE.MeshStandardMaterial({ color: 0x07080b, metalness: 0.4, roughness: 0.6 }));
    pie.position.y = -0.11; ped.add(pie);
    const espejo = reflejo(THREE);
    const top = new THREE.Mesh(new THREE.CircleGeometry(1.126, 160), espejo.material);
    top.rotation.x = -Math.PI / 2; top.position.y = 0.0005; top.receiveShadow = true; ped.add(top);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.128, 0.0055, 8, 200), new THREE.MeshBasicMaterial({ color: 0x7cc4ff, toneMapped: false }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.002; ped.add(ring);
    // Luz que se derrama por debajo de la peana, difuminada hasta perderse.
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 5.4), new THREE.MeshBasicMaterial({ color: 0x7cc4ff, map: halo(THREE), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    glow.rotation.x = -Math.PI / 2; glow.position.y = -0.146; ped.add(glow);
    scene.add(ped);
    // Luces: principal cálida de lado, dos contraluces por detrás (uno del color del juego) y un relleno muy suave.
    const spot = new THREE.SpotLight(0xffeed8, 95, 16, 0.36, 0.9, 1.5);
    spot.position.set(-2.4, 5.2, 3.2); spot.target.position.set(0, 0.6, 0); spot.castShadow = true;
    spot.shadow.mapSize.set(2048, 2048); spot.shadow.bias = -0.0004; spot.shadow.normalBias = 0.012; spot.shadow.radius = 6;
    scene.add(spot); scene.add(spot.target);
    const rim = new THREE.SpotLight(0x7cc4ff, 120, 16, 0.42, 0.9, 1.4); rim.position.set(3.4, 2.6, -3.6); rim.target.position.set(0, 0.9, 0); scene.add(rim, rim.target);
    const rim2 = new THREE.SpotLight(0xdfe8ff, 80, 16, 0.42, 0.9, 1.4); rim2.position.set(-3, 3.8, -3.4); rim2.target.position.set(0, 0.9, 0); scene.add(rim2, rim2.target);
    const fill = new THREE.DirectionalLight(0xffffff, 0.3); fill.position.set(2, 1.2, 4); scene.add(fill);
    // Haz de luz: se apaga hacia los bordes y hacia abajo, sin que se le vea el corte.
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 1.35, 5, 96, 1, true), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.FrontSide, blending: THREE.AdditiveBlending, uniforms: { color: { value: new THREE.Color(0xfff1dc) }, fuerza: { value: 0.3 } },
      vertexShader: 'varying vec3 n; varying vec3 v; varying float y; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); v = normalize(-p.xyz); y = uv.y; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform vec3 color; uniform float fuerza; varying vec3 n; varying vec3 v; varying float y; void main(){ float b = pow(abs(dot(normalize(n), normalize(v))), 2.6); float a = fuerza * b * smoothstep(0., .55, y); gl_FragColor = vec4(color * a, a); }' }));
    beam.position.y = 2.5; scene.add(beam);
    const pts = []; for (let i = 0; i < 260; i++) pts.push((Math.random() - 0.5) * 2.2, Math.random() * 3.4, (Math.random() - 0.5) * 2.2);
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xfff1dc, size: 0.012, transparent: true, opacity: 0.4, depthWrite: false }));
    scene.add(dust);
    const holder = new THREE.Group(); scene.add(holder);
    V = { THREE, renderer, scene, cam, ped, espejo, ring, glow, spot, rim, rim2, fill, beam, dust, holder, mixer: null, clock: new THREE.Clock() };
    return V;
  }
  function accent() {
    const c = getComputedStyle(document.documentElement).getPropertyValue('--bs-color-accent').trim();
    return c || '#7cc4ff';
  }
  function applyOptions() {
    if (!V) return;
    const o = opt(), ring = o.ring || 'juego';
    const col = ring === 'oro' ? '#ffd36b' : ring === 'blanco' ? '#ffffff' : (ring === 'juego' && tono) || accent();
    try { V.ring.material.color.set(col); V.ringCol = V.ring.material.color.clone(); V.glow.material.color.set(col); V.rim.color.set(ring === 'blanco' ? '#c8d4ff' : col); } catch (e) { /* color raro del tema */ }
    V.ring.visible = V.glow.visible = ring !== 'no';
    V.beam.visible = o.beam !== false;
    V.dust.visible = o.dust !== false && !reduce();
  }

  // Entrada de cada objeto: se apaga la luz, el nuevo llega girando a oscuras, solo con el filo de los contraluces, y se enciende el foco.
  // foco y filo van de 0 (apagado) a 1 (como siempre).
  const LUZ = { spot: 95, rim: 120, rim2: 80, fill: 0.3, env: 0.8, glow: 0.5, beam: 0.3 };
  const entrada = { on: false, t: 0, foco: 1, filo: 1, apaga: false };
  const suave = (a, b, x) => { const p = Math.max(0, Math.min(1, (x - a) / (b - a))); return p * p * (3 - 2 * p); };
  const conEntrada = () => opt().entrada !== false && !reduce();
  function ilumina(foco, filo) {
    const v = V; v.spot.intensity = LUZ.spot * foco; v.fill.intensity = LUZ.fill * foco; v.rim.intensity = LUZ.rim * filo; v.rim2.intensity = LUZ.rim2 * filo;
    v.scene.environmentIntensity = LUZ.env * (0.03 + 0.97 * foco); v.glow.material.opacity = LUZ.glow * (0.12 + 0.88 * filo); v.beam.material.uniforms.fuerza.value = LUZ.beam * foco;
    v.ring.material.color.copy(v.ringCol || v.ring.material.color).multiplyScalar(0.15 + 0.85 * filo); v.dust.material.opacity = 0.4 * foco;
  }
  const GIRO = 2.3, DURA = 2.4; // cuánto gira al llegar (radianes) y en cuántos segundos se frena
  function pasoEntrada(dt) {
    const e = entrada;
    if (e.apaga) { e.foco = Math.max(0, e.foco - dt / 0.28); e.filo = Math.max(0, e.filo - dt / 0.34); } else if (e.on) {
      if (window.RelicarioVibra && e.t < 0.75 && e.t + dt >= 0.75) RelicarioVibra('objeto'); // se enciende el foco
      e.t += dt; e.filo = suave(0.05, 0.6, e.t); e.foco = suave(0.65, 1.55, e.t); if (e.t >= DURA) { e.on = false; e.foco = e.filo = 1; }
    }
    ilumina(e.foco, e.filo);
    return e.on ? -GIRO * Math.pow(1 - Math.min(1, e.t / DURA), 3) : 0;
  }
  // Modo admirar: fuera textos y miniaturas, y el objeto en el centro, a toda pantalla.
  let admira = false, admK = 0, quieto = 0;
  function ponAdmira(si) {
    if (admira === si) return; admira = si; quieto = 0; centra(); view.tPitch = 0;
    document.documentElement.classList.toggle('vt-admira', si); document.documentElement.classList.remove('vt-quieto'); B.play(si ? 'accept' : 'back'); B.hints();
  }

  // ---------- Pantalla Vitrina ----------
  // 5.0.0 (Juanjo: «hay mucha cosa ya»): los objetos van por sagas (vitrina-grupos.js). La fila enseña solo la saga en la que estás, con los
  // nombres de las sagas encima; LB/RB cambia de saga y ▼ abre todos los objetos de un vistazo (pantalla «vitrina-todo», más abajo).
  let grupos = [], gi = 0, elegido = ''; // elegido: el nombre del modelo en el pedestal (la lista se vuelve a leer a menudo y cambia de orden)
  function ordena() {
    grupos = window.RelicarioVitrinaGrupos.agrupa(models, gameOf, (x) => +owned(x)); models = grupos.flatMap((g) => g.modelos);
    idx = Math.max(0, models.findIndex((m) => m.name === elegido));
  }
  const primero = (k) => grupos.slice(0, k).reduce((n, g) => n + g.modelos.length, 0); // en qué puesto empieza la saga k
  const grupoDe = (i) => Math.max(0, grupos.findIndex((g, k) => i < primero(k) + g.modelos.length));
  const thHtml = (m, i) => { const t = thumbOf(m); return `<button type="button" class="vt-th${t ? '' : ' vt-noimg'}${owned(m) ? '' : ' vt-locked'}" data-nav data-i="${i}"><img src="${esc(t)}" alt=""><span>${esc(m.title)}</span></button>`; };
  function pintaFila() {
    const row = el && el.querySelector('.vt-row'), tabs = el && el.querySelector('.vt-tabs'); if (!row) return;
    gi = grupoDe(idx); const n = primero(gi);
    put(row, grupos[gi].modelos.map((m, i) => thHtml(m, n + i)).join('')); row.scrollLeft = 0;
    row.querySelectorAll('.vt-th').forEach((b) => { b.onclick = () => select(+b.dataset.i); });
    put(tabs, grupos.map((g, k) => `<button type="button" class="vt-tab${k === gi ? ' on' : ''}" data-k="${k}">${esc(g.nombre)}<small>${g.modelos.length}</small></button>`).join(''));
    tabs.querySelectorAll('.vt-tab').forEach((b) => { b.onclick = () => select(primero(+b.dataset.k)); });
    // Se ve la saga anterior asomando por la izquierda, para que se note que hay más a los dos lados.
    tabs.scrollLeft = gi ? tabs.querySelector('.on').offsetLeft - tabs.clientWidth * 0.16 : 0;
    tabs.classList.toggle('vt-tabs-mas', tabs.scrollLeft > 0); tabs.classList.toggle('vt-tabs-fin', tabs.scrollLeft + tabs.clientWidth >= tabs.scrollWidth - 1);
  }
  let el = null, idx = 0, cur = null, loadTok = 0, raf = 0, tono = '';
  const view = { yaw: -0.6, pitch: 0, zoom: 1, tYaw: -0.6, tPitch: 0, tZoom: 1, lastInput: 0, x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, sube: 0, alto: 2, girada: false };
  // Cámara libre del modo admirar: además de girar, se mueve a los lados, arriba y abajo, llega a verlo desde encima y acerca
  // mucho más. view.x/y/z es cuánto se ha apartado del centro el punto al que mira, medido en el propio objeto: así, al girar,
  // lo que tenías en el centro sigue en el centro. Fuera del modo admirar todo va como siempre.
  const CERCA = 12, lim = (v, a, b) => Math.max(a, Math.min(b, v));
  const centra = () => { view.girada = false; view.tZoom = 1; view.tx = view.ty = view.tz = 0; };
  const movida = () => admira && (view.girada || Math.abs(view.tZoom - 1) > 0.02 || Math.hypot(view.tx, view.ty, view.tz) > 0.01);
  const fino = () => (admira ? 1 / Math.max(1, Math.sqrt(view.zoom)) : 1); // de cerca, al admirar, gira más despacio
  function gira(dx, dy) { view.girada = admira; view.tYaw += dx; view.tPitch = lim(view.tPitch + dy, admira ? -0.35 : -0.5, admira ? 1.45 : 0.7); view.lastInput = performance.now(); }
  function acerca(k) { view.tZoom = lim(view.tZoom * k, 0.6, admira ? CERCA : 2.6); view.lastInput = performance.now(); }
  // dx, dy: cuánto se mueve la mirada, en altos de pantalla (a la derecha y hacia arriba).
  function mueve(dx, dy) {
    if (!cur) return; const a = dx * view.alto, b = dy * view.alto, wz = -Math.sin(view.sube) * b, c = Math.cos(view.yaw), s = Math.sin(view.yaw);
    view.tx += c * a - s * wz; view.tz += s * a + c * wz; view.ty += Math.cos(view.sube) * b;
    const r = Math.hypot(view.tx, view.tz), R = cur.ancho * 0.55; if (r > R) { view.tx *= R / r; view.tz *= R / r; }
    view.ty = lim(view.ty, -cur.height * 0.47, cur.height * 0.6); view.lastInput = performance.now();
  }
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
    ordena();
    paintedSig = lockSig();
    put(el, `<div class="vt-stage"></div>
      <div class="vt-count">${models.filter(owned).length} de ${models.length} ${models.length === 1 ? 'modelo' : 'modelos'} desbloqueados</div>
      <div class="vt-info"></div>
      <div class="vt-tabs"></div><div class="vt-row"></div>
      <div class="vt-load" hidden>Cargando el modelo…</div>`);
    pintaFila();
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
  addEventListener('resize', () => { if (B.screen === 'vitrina') { encaja(); B.hints(); } });
  async function select(i, force) {
    if (!models.length) return;
    i = (i + models.length) % models.length;
    if (i === idx && cur && !force) return;
    idx = i; elegido = models[i].name; if (grupoDe(i) !== gi) pintaFila();
    const th = el && el.querySelector(`.vt-th[data-i="${i}"]`); if (th && B.focused !== th) B.focus(th);
    paintInfo();
    const v = await stage(), tok = ++loadTok, m = models[i], viva = conEntrada();
    if (viva && cur) entrada.apaga = true;
    const ld = el && el.querySelector('.vt-load'); if (ld) ld.hidden = false;
    let md = null;
    try { md = await loadModel(m); } catch (e) {
      console.warn('vitrina: no se pudo abrir', m.name, e);
      if (tok === loadTok) {
        entrada.apaga = false; entrada.foco = entrada.filo = 1;
        if (ld) ld.hidden = true; B.toast(`No se pudo abrir «${m.title}». ¿Es un .glb o un glTF completo?`);
        // Que no se quede en el pedestal el modelo anterior con el nombre de este.
        if (cur) { v.holder.remove(cur.group); dispose(cur.group); cur = null; }
        if (v.mixer) { v.mixer.stopAllAction(); v.mixer = null; }
      }
      return;
    }
    if (tok !== loadTok || !el || !el.isConnected) { dispose(md.root); return; }
    const t0 = await colorDe(m);
    // El cambio se hace a oscuras: se espera a que la luz termine de bajar.
    while (tok === loadTok && viva && cur && entrada.filo > 0 && B.screen === 'vitrina') await new Promise((ok) => requestAnimationFrame(ok));
    if (tok !== loadTok || !el || !el.isConnected) { dispose(md.root); return; }
    if (owned(m)) materiales(md.root, m); else silhouette(v.THREE, md.root);
    const f = fit(v.THREE, md.root);
    // 5.7.0: los materiales y las fotos del objeto se preparan antes de sacarlo, para que entre sin tirón.
    await v.renderer.compileAsync(f.group, v.cam, v.scene).catch(() => null);
    { const l = new Set(); f.group.traverse((o) => { if (o.isMesh) for (const mt of [].concat(o.material)) for (const q in mt) if (mt[q] && mt[q].isTexture && mt[q].image) l.add(mt[q]); }); for (const x of l) { if (tok !== loadTok) break; v.renderer.initTexture(x); await new Promise((ok) => setTimeout(ok, 6)); } }
    if (tok !== loadTok || !el || !el.isConnected) { dispose(md.root); return; }
    if (ld) ld.hidden = true;
    if (cur) { v.holder.remove(cur.group); dispose(cur.group); }
    if (v.mixer) { v.mixer.stopAllAction(); v.mixer = null; }
    tono = t0; applyOptions();
    cur = { group: f.group, height: f.height, ancho: f.ancho };
    v.holder.add(f.group);
    // Si el modelo trae animación (un personaje que respira, una llama…), se reproduce la primera.
    if (md.clips.length && !reduce()) { v.mixer = new v.THREE.AnimationMixer(md.root); v.mixer.clipAction(md.clips[0]).play(); }
    sombraDe(v, f.group);
    view.tYaw = view.yaw = f.yaw; view.tPitch = view.pitch = 0; centra(); view.zoom = 1; view.x = view.y = view.z = 0;
    Object.assign(entrada, { apaga: false, on: viva, t: 0, foco: viva ? 0 : 1, filo: viva ? 0 : 1 });
    if (!thumbOf(m)) makeThumb(m);
  }
  // Ratón: arrastrar gira y la rueda acerca. En el modo admirar, el botón derecho (o el central) mueve y la rueda va hacia donde apuntas.
  function wirePointer(cv) {
    if (cv.dataset.wired) return; cv.dataset.wired = '1';
    let drag = null;
    cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, mueve: admira && e.button > 0 }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y, f = fino();
      if (drag.mueve) mueve(-dx / cv.clientHeight, dy / cv.clientHeight); else gira(dx * 0.008 * f, dy * 0.005 * f);
      drag.x = e.clientX; drag.y = e.clientY;
    });
    for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, () => { drag = null; });
    cv.addEventListener('contextmenu', (e) => { if (admira) e.preventDefault(); });
    cv.addEventListener('wheel', (e) => {
      const antes = view.tZoom, k = e.deltaY < 0 ? 1.1 : 0.9; acerca(admira && k > 1 ? 1.18 : admira ? 0.85 : k); e.preventDefault();
      if (!admira || view.tZoom <= antes) return;
      const b = cv.getBoundingClientRect(), x = (e.clientX - b.left) / b.width - 0.5, y = (e.clientY - b.top) / b.height - 0.5;
      if (!apunta(x * 2, -y * 2)) return; // señalando al vacío, se acerca al centro: así no se pierde el objeto de vista
      const f = (1 - antes / view.tZoom) * (view.zoom / antes); mueve((x * b.width / b.height) * f, -y * f);
    }, { passive: false });
  }
  function startLoop() { if (!raf) raf = requestAnimationFrame(loop); }
  function loop(t) {
    raf = 0;
    if (B.screen !== 'vitrina' || !V || !el || !el.isConnected) return; // fuera de la vitrina no se dibuja nada
    const v = V, cv = v.renderer.domElement, w = cv.parentElement ? cv.parentElement.clientWidth : 0, h = cv.parentElement ? cv.parentElement.clientHeight : 0;
    // 5.7.0: si los fotogramas no llegan a tiempo, un poco menos de nitidez. Antes, en ventana, el lienzo se creaba de nuevo en cada fotograma.
    const nz = (v.nz = v.nz || RelicarioNitidez.medidor()), de = t - (v.antes || 0); v.antes = t; if (de > 400) { nz.abre(); v.desde = t; } else if (t - v.desde > 1200 && !entrada.apaga) nz.mide(de); else nz.limpia();
    if (w && h && RelicarioNitidez.mide(v.renderer, w, h, nz.valor)) { cv.style.width = w + 'px'; cv.style.height = h + 'px'; }
    const dt = Math.min(0.05, v.clock.getDelta());
    // Stick derecho: girar (izquierda/derecha) e inclinar (arriba/abajo).
    const st = window.Input && Input.rightStick ? Input.rightStick() : { x: 0, y: 0 };
    if (Math.abs(st.x) + Math.abs(st.y) > 0.05) gira(st.x * dt * 2.6 * fino(), st.y * dt * 1.6 * fino());
    // En el modo admirar, el stick izquierdo mueve y LT/RT responden según lo que aprietas.
    const izq = admira ? palanca() : null, z = (admira && window.RelicarioLibre && RelicarioLibre.pide().z) || zoomHeld;
    if (izq && (izq.x || izq.y)) mueve(izq.x * dt * 0.7, -izq.y * dt * 0.7);
    if (z) acerca(Math.exp(z * dt * 1.4));
    // Si no lo tocas en 3 s, gira despacito solo (si has movido la cámara para mirar algo, se queda quieto).
    if (opt().spin !== false && !reduce() && !movida() && t - view.lastInput > 3000) view.tYaw += dt * 0.35;
    // Al acercar mucho el modelo, la descripción se aparta para no quedar encima de él.
    el.classList.toggle('vt-cerca', view.tZoom > 1.12);
    const k = reduce() ? 1 : 1 - Math.pow(0.001, dt);
    view.yaw += (view.tYaw - view.yaw) * k; view.pitch += (view.tPitch - view.pitch) * k; view.zoom += (view.tZoom - view.zoom) * k;
    for (const e of ['x', 'y', 'z']) view[e] += (view['t' + e] - view[e]) * k;
    const extra = pasoEntrada(dt);
    if (cur) {
      cur.group.rotation.y = view.yaw + extra;
    }
    if (v.mixer) v.mixer.update(dt);
    if (v.dust.visible) { v.dust.rotation.y += dt * 0.03; v.dust.position.y = Math.sin(t / 4000) * 0.05; }
    // Cámara: el pedestal a la derecha, la información a la izquierda (como en el tema Cine).
    // En el modo admirar pasa al centro y se acerca hasta llenar la pantalla.
    admK = reduce() ? +admira : admK + (+admira - admK) * (1 - Math.pow(0.004, dt)); if (Math.abs(admira - admK) < 0.0005) admK = +admira;
    const H = cur ? cur.height : 2, A = cur ? cur.ancho : 2, mez = (a, b) => a + (b - a) * admK, asp = w && h ? w / h : 16 / 9;
    const base = mez(6.4, Math.max(H, A / Math.min(1.5, asp * 0.85)) / 0.43 + A * 0.25), lookY = mez(Math.min(1.25, 0.2 + H * 0.4), H * 0.47) + view.y;
    // Se acerca de verdad hasta la esfera que envuelve el objeto, para no meterse dentro; desde ahí amplía con el objetivo, como un teleobjetivo.
    const cy = Math.cos(view.yaw + extra), sy = Math.sin(view.yaw + extra), mx = cy * view.x + sy * view.z, mz = cy * view.z - sy * view.x;
    const alza = view.pitch + admK * 0.3 / base, R = Math.hypot(A, H) / 2 + 0.1, my = lookY - H / 2, td = my * Math.sin(alza) + mz * Math.cos(alza);
    const tope = -td + Math.sqrt(Math.max(0, td * td - mx * mx - my * my - mz * mz + R * R)), dist = mez(base / view.zoom, Math.max(base / view.zoom, Math.min(tope, base)));
    // Nunca por debajo de la peana: si no, taparía el objeto.
    const sube = mez(view.pitch, Math.max(alza, Math.asin(lim((0.06 - lookY) / dist, -1, 1))));
    v.cam.aspect = asp; v.cam.zoom = Math.max(1, mez(1, view.zoom * dist / base));
    v.cam.position.set(mx, lookY + 0.3 * (1 - admK) + Math.sin(sube) * dist, mz + Math.cos(sube) * dist);
    v.cam.lookAt(mx, lookY, mz);
    view.sube = sube; view.alto = (2 * Math.tan(Math.PI * 16 / 180) * dist) / v.cam.zoom;
    if (admira && view.tPitch < view.pitch && sube > alza) view.tPitch = Math.max(view.tPitch, sube - 0.3 / base); // al llegar al suelo, el stick no sigue acumulando
    if (w && h) v.cam.setViewOffset(w, h, -w * 0.155 * (1 - admK), h * mez(0.12, 0.01), w, h); else v.cam.clearViewOffset();
    // Las ayudas de abajo se van solas a los 3 s; vuelven al pulsar un botón.
    if (admira) { quieto += dt; document.documentElement.classList.toggle('vt-quieto', quieto > 3); }
    v.cam.updateProjectionMatrix();
    v.espejo.u.giro.value = cur ? view.yaw + extra : 0; if (!cur) v.espejo.u.hay.value = 0;
    const fin = v.espejo.dibuja(v.renderer, v.scene, v.cam, [v.ped, v.beam, v.dust]);
    v.renderer.render(v.scene, v.cam); fin();
    raf = requestAnimationFrame(loop);
  }
  function apunta(x, y) { // ¿hay objeto debajo del ratón?
    if (!cur || !V) return false; const T = V.THREE, r = new T.Raycaster(); r.setFromCamera(new T.Vector2(x, y), V.cam); return r.intersectObject(cur.group, true).length > 0;
  }
  const palanca = () => (window.Input && Input.leftStick ? Input.leftStick() : { x: 0, y: 0 });
  let zoomHeld = 0, zoomTimer = 0;
  function zoomPulse(d) { zoomHeld = d; clearTimeout(zoomTimer); zoomTimer = setTimeout(() => { zoomHeld = 0; }, 180); }

  B.registerScreen('vitrina', {
    render: (host) => { ponAdmira(false); const S = window.RelicarioSobres; Promise.all([ensureList(), S && S.ready ? S.ready().catch(() => null) : null]).then(() => { paintVitrina(host); B.hints(); }); },
    onShow: (host) => {
      ponAdmira(false);
      if (!models.length || el !== host) return;
      // Si te ha tocado un modelo en un sobre mientras estabas fuera, se vuelve a pintar ya desbloqueado.
      if (lockSig() !== paintedSig) { paintVitrina(host); B.hints(); return; }
      applyOptions(); startLoop();
      // De vuelta de «todos»: si has elegido otro, sube al pedestal; la fila se pone en su saga.
      if (models[idx] && models[idx].name !== elegido) { const i = models.findIndex((m) => m.name === elegido); if (i >= 0) select(i); } else paintInfo();
      setTimeout(() => { const th = host.querySelector(`.vt-th[data-i="${idx}"]`); if (B.screen === 'vitrina' && th) B.focus(th); });
    },
    get crumb() { return ['Mi colección', 'Vitrina']; },
    hints: () => (!models.length ? [['A', 'Abrir carpeta'], ['B', 'Volver']]
      : admira ? [['◀ ▶', 'Modelo'], ['L', 'Mover'], ['R', 'Girar'], ['LT RT', 'Zoom'], ['X', 'Centrar'], ['B', 'Salir']]
      : [['▲', 'Admirar'], ['▼', 'Ver todos'], ['◀ ▶', 'Modelo'], ...(grupos.length > 1 ? [['LB RB', 'Saga']] : []), ...(innerWidth < 1200 ? [] : [['R', 'Girar']]), ['LT RT', 'Zoom'], ...(owned(models[idx]) && gameOf(models[idx] || {}) ? [['A', 'Ficha']] : []), ...(innerWidth < 1200 ? [] : [['X', 'Carpeta']]), ['B', 'Volver']]), // en ventanas estrechas no caben todas
    onAction: (a) => {
      if (!models.length) return false;
      // En el modo admirar, el stick izquierdo mueve la cámara: que no cambie de modelo ni salga (eso lo hace la cruceta).
      if (admira && ['left', 'right', 'up', 'down'].includes(a)) { const s = palanca(); if (s.x || s.y) { quieto = 0; return true; } }
      if ((a === 'prev' || a === 'next') && !admira) { const k = (gi + (a === 'next' ? 1 : -1) + grupos.length) % grupos.length; if (grupos.length > 1) { select(primero(k)); B.play('move'); } return true; }
      if (a === 'left' || a === 'right' || a === 'prev' || a === 'next') { select(idx + (a === 'right' || a === 'next' ? 1 : -1)); B.play('move'); return true; }
      quieto = 0;
      if (a === 'up' || (admira && (a === 'down' || a === 'back' || a === 'accept'))) { ponAdmira(a === 'up'); return true; }
      if (a === 'down') { if (models.length > 1) { B.play('accept'); B.openScreen('vitrina-todo'); } return true; }
      if (admira && (a === 'menu' || a === 'profile')) { ponAdmira(false); return false; }
      if (admira && a === 'mark') { centra(); view.tPitch = 0; view.lastInput = performance.now(); B.play('move'); return true; }
      if (a === 'pagePrev' || a === 'pageNext') { zoomPulse(a === 'pageNext' ? 1 : -1); return true; }
      if (a === 'accept' && !owned(models[idx])) { B.toast('Aún no lo tienes: te puede tocar en un sobre'); return true; }
      if (a === 'accept') { const g = gameOf(models[idx]); if (g) { B.play('accept'); B.openGame(g); } else B.toast('Este modelo no está relacionado con ningún juego del archivo. Llámalo «Nombre - Juego»'); return true; }
      if (a === 'mark') { if (api.vitrinaOpenDir) api.vitrinaOpenDir(); return true; }
      return false;
    },
  });

  // ---------- Todos los objetos de un vistazo, por sagas (▼ en la Vitrina). A lo sube al pedestal ----------
  function pintaTodo(host) {
    host.classList.add('vt-todo');
    const cuenta = (g) => { const n = g.modelos.filter(owned).length; return n === g.modelos.length ? n : `${n} de ${g.modelos.length}`; };
    put(host, `<div class="vt-tcab"><h1>Vitrina</h1><p>${models.filter(owned).length} de ${models.length} modelos desbloqueados</p></div>
      <div class="vt-muro">${grupos.map((g, k) => `<section><h2>${esc(g.nombre)}<small>${cuenta(g)}</small></h2><div>${g.modelos.map((m, i) => thHtml(m, primero(k) + i)).join('')}</div></section>`).join('')}</div>
      <div class="vt-tnom"></div>`);
    const nom = host.querySelector('.vt-tnom');
    host.querySelectorAll('.vt-th').forEach((b) => {
      const m = models[+b.dataset.i];
      b.onclick = () => { elegido = m.name; B.play('accept'); B.back(); };
      b.onmousemove = (e) => { if ((e.movementX || e.movementY) && B.focused !== b) B.focus(b); }; // solo si se mueve: con el ratón quieto encima, al abrir manda el que estaba en el pedestal
      b.addEventListener('bs-focus', () => { const g = gameOf(m); put(nom, owned(m) ? `<b>${esc(m.title)}</b><span>${esc(g ? nice(g.title) : m.gameName)}</span>` : '<b>???</b><span>Te puede tocar en un sobre</span>'); });
    });
    setTimeout(() => { if (B.screen === 'vitrina-todo') B.focus(host.querySelector(`.vt-th[data-i="${idx}"]`)); });
  }
  B.registerScreen('vitrina-todo', {
    render: (host) => pintaTodo(host), // siempre se llega desde la Vitrina, con la lista ya leída y ordenada
    onShow: () => B.setBackground('vt-todo', '', '#05060a'), // fondo liso: aquí mandan los objetos
    get crumb() { return ['Mi colección', 'Vitrina', 'Todos']; },
    hints: () => [['▲ ▼ ◀ ▶', 'Elegir'], ['A', 'Ver en el pedestal'], ['B', 'Volver']],
    onAction: (a) => { if (a === 'accept' && B.focused) { B.focused.click(); return true; } return false; },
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
  // 4.17.2 (Juanjo: «siempre sale la insignia Franklin»): la miniatura de la Vitrina va cambiando entre los objetos que tienes, barajados
  // y sin repetir hasta que han salido todos. Cambia al entrar y, si te quedas, cada pocos segundos (se quita en el Editor de tema).
  // Sin ninguno desbloqueado, son las siluetas las que cambian.
  const CADA = 6000;
  let turno = '', saco = [], tTurno = 0, relojT = 0; // por nombre: la lista de modelos se vuelve a leer a menudo
  const conFoto = () => { const l = models.filter((m) => thumbOf(m)), mios = l.filter(owned); return mios.length ? mios : l; };
  function otroTurno() {
    const l = conFoto(); saco = saco.filter((n) => l.some((m) => m.name === n));
    if (!saco.length) {
      saco = l.map((m) => m.name); for (let i = saco.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [saco[i], saco[j]] = [saco[j], saco[i]]; }
      if (saco.length > 1 && saco[saco.length - 1] === turno) saco.unshift(saco.pop());
    }
    turno = saco.pop() || ''; tTurno = Date.now(); return l.find((m) => m.name === turno) || null;
  }
  // La pantalla se pinta a veces dos veces seguidas al entrar: si acaba de cambiar, sigue el mismo.
  function miniTurno() {
    clearTimeout(relojT); relojT = setTimeout(pasaTurno, CADA);
    return (Date.now() - tTurno < 1500 && conFoto().find((m) => m.name === turno)) || otroTurno();
  }
  const miniHtml = (m) => `<img src="${esc(thumbOf(m))}" alt=""${owned(m) ? '' : ' class="vt-sil"'}>`;
  async function pasaTurno() {
    const box = [...document.querySelectorAll('.col-vt-prev')].find((b) => b.checkVisibility({ visibilityProperty: true, opacityProperty: true })); if (!box) return; // en otra pantalla no hace nada: al volver se pone en marcha otra vez
    clearTimeout(relojT); relojT = setTimeout(pasaTurno, CADA);
    const old = box.querySelector('img'); if (!old && conFoto().length) { put(box, miniHtml(otroTurno())); return; } // entraste antes de que hubiera ninguna foto
    if (!old || document.hidden || reduce() || opt().cambia === false || conFoto().length < 2) return;
    const d = document.createElement('div'); put(d, miniHtml(otroTurno())); const im = d.firstChild;
    try { await im.decode(); } catch (e) { return; }
    if (!old.isConnected || !box.contains(old)) return;
    im.classList.add('vt-llega'); old.classList.add('vt-sale'); old.after(im); setTimeout(() => old.remove(), 900);
  }
  function paintColPreview() {
    const box = colEl && colEl.isConnected && colEl.querySelector('.col-vt-prev'); if (!box) return;
    const m = miniTurno(); put(box, m ? miniHtml(m) : '<div class="col-ped"><i></i><b></b></div>');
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
    tonoDe, // el color de una carátula, también para la ficha y Música (color-juego.js)
    thumbOfName: (name) => { const m = models.find((x) => x.name === name); return m ? thumbOf(m) : ''; },
    // 1.14.0: miniatura para el panel «Vitrina 3D» de Mi colección (uno de los que tengas; si no, una silueta). 4.17.2: cada vez otro.
    previewThumb: () => { const m = miniTurno(); return m ? { src: thumbOf(m), locked: !owned(m) } : null; },
    // 3.8.0: para «Tu setup» (renderer/setup/cosas.js): tus modelos ya desbloqueados y cómo se cargan.
    lista: () => ensureList(), mios: () => models.filter((m) => owned(m) && !m.broken).map((m) => ({ name: m.name, title: m.title, gameName: m.gameName, cm: m.cm || 0, thumb: thumbOf(m) })),
    carga: async (name) => { const m = models.find((x) => x.name === name); if (!m) throw new Error('ese modelo ya no está'); return loadModel(m); },
    open: (name) => ensureList().then(() => { const i = models.findIndex((x) => x.name === name); if (i >= 0) elegido = name; B.openScreen('vitrina'); }),
  };
  // Las miniaturas que falten se hacen al rato de arrancar, sin prisa, para que las cartas tengan su imagen.
  // Al arrancar solo se hacen las miniaturas de modelos normales; uno muy pesado se hace cuando lo eliges en la Vitrina.
  const AUTO_THUMB_MAX = 60 * 1024 * 1024;
  loadList().then(() => setTimeout(() => { models.forEach((m) => { if (!thumbOf(m) && !(m.size > AUTO_THUMB_MAX)) makeThumb(m); }); }, 15000));
})();
