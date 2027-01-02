// relicario 3.6.0 — Las consolas en 3D: cada una con sus piezas que se mueven, por dónde entra el juego y su piloto.
// Las usa «Meter en la consola» (meter-consola.js). Los modelos están en renderer/consolas3d (autores y licencias en CREDITOS.md);
// la tele plana está hecha a mano. 5.22.0: Dreamcast, Wii y PS3 Slim nuevas, y la NES con sus letras nítidas.
//
// Medidas en milímetros. La consola apoya en y = 0 y mira hacia +z. Cada una da:
//   R        el grupo entero               tipo     'tele' (de mesa) o 'mano' (portátil, con su propia pantalla)
//   asiento  dónde queda el juego metido   entra    por dónde llega (desde ahí hasta el asiento, en línea recta)
//   giro     cómo queda puesto el juego    escala   tamaño del juego respecto al de la caja
//   pon(o)   mueve las piezas; todo va de 0 a 1: mete, puerta, bandeja, tapa, pulsa, on, abre
(() => {
  const DEF = {
    snes: { esc: 118, c: [0, -0.29, 0], led: 0xff2a1a },
    n64: { esc: 257, c: [0.085, -0.238, -0.47], led: 0xff2a1a },
    ps1: { esc: 0.603, c: [0, 207.8, -8], led: 0x35ff6a, disco: 1 },
    gc: { esc: 2.8, c: [0.24, -10.77, 0.46], led: 0xff8a1a, disco: 1 },
    nes: { esc: 18.77, c: [0.066, 0.011, -0.25], led: 0xff2a1a },
    ps2: { esc: 0.718, c: [-188.2, 182.4, -281.8], gira: [0, Math.PI / 2, 0], led: 0x35ff6a, disco: 1 },
    wii: { esc: 1000, c: [0.004, 0, 0], gira: [0, -Math.PI / 2, 0], led: 0x39b8ff, disco: 1 },
    ps3: { esc: 751, c: [-0.001, -0.0409, -0.0089], gira: [0, Math.PI, 0], led: 0x35ff6a, disco: 1, plana: 1 },
    ps4: { esc: 6.47, c: [7.36, 0.065, 9.8], led: 0x4f8dff, disco: 1, plana: 1 },
    x360: { esc: 1, c: [-41.4, 154, -129], gira: [0, 0, Math.PI / 2], led: 0x7dff3a, disco: 1, plana: 1 },
    gb: { esc: 1000, c: [0, 0, 0], mano: 1, led: 0xff2a1a },
    gba: { esc: 10.16, c: [0, 1.13, 0], mano: 1, led: 0x57ff4a },
    nds: { esc: 1.19, c: [0.8, 10.5, 7.1], mano: 1, led: 0x57ff4a },
    '3ds': { esc: 561, c: [0, 0, 0.069], mano: 1, led: 0x4f8dff },
    switch: { esc: 58.3, c: [9.615, -0.302, 0.107], gira: [0, 0.166, 0], mano: 1, led: 0x57ff4a },
    dc: { esc: 71, c: [0, 0.002, -0.12], led: 0xff8a1a, disco: 1 },
    neogeo: { esc: 1, c: [0, 0, 0], led: 0xff2a1a },
    md: { esc: 10, c: [0, 0.012, 0.064], led: 0xff2a1a },
    gbc: { esc: 66.75, c: [0, 0, 0], mano: 1, led: 0xff2a1a },
    xbox: { esc: 47.86, c: [0, -1.22, 3.73], led: 0x6dff3a, disco: 1 },
  };
  const base = () => new URL('consolas3d/', document.baseURI).href;
  let T, Loader;
  async function glb(n) {
    const b = await fetch(`${base()}${n}.glb`).then((r) => { if (!r.ok && r.status) throw new Error(`falta ${n}.glb`); return r.arrayBuffer(); }), L = new Loader();
    // Las imágenes van dentro del archivo: se leen como <img> (blob:), que es lo que deja la política de la ventana.
    L.register((p) => { p.textureLoader = new T.TextureLoader(p.options.manager); return { name: 'RELICARIO_texturas' }; });
    return (await L.parseAsync(b, '')).scene;
  }
  const malla = (geo, o, sombra = true) => { const m = new T.Mesh(geo, new T.MeshStandardMaterial(o)); m.castShadow = sombra; m.receiveShadow = true; return m; };
  const caja = (w, h, d, o, sombra) => malla(new T.BoxGeometry(w, h, d), o, sombra);
  const matLed = (col) => new T.MeshStandardMaterial({ color: new T.Color(col).multiplyScalar(0.12), emissive: col, emissiveIntensity: 0, roughness: 0.3 });
  const V3 = (x, y, z) => new T.Vector3(x, y, z), giro = (x, y, z = 0) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z));

  // Hueco del disco: pared, fondo con la ranura del lector y el eje con sus bolitas. Origen en el borde de arriba.
  function hueco(r, h, col) {
    const G = new T.Group(), osc = { color: col, roughness: 0.55 };
    const pared = malla(new T.CylinderGeometry(r, r - 1.5, h, 96, 1, true), { ...osc, side: T.BackSide }, false); pared.position.y = -h / 2; G.add(pared);
    const fondo = malla(new T.CircleGeometry(r, 96), osc, false); fondo.rotation.x = -Math.PI / 2; fondo.position.y = -h; G.add(fondo);
    const carril = caja(r * 0.3, 0.5, r * 0.72, { color: 0x08080a, roughness: 0.8 }, false); carril.position.set(0, -h + 0.2, r * 0.55); G.add(carril);
    for (const s of [-1, 1]) { const v = malla(new T.CylinderGeometry(0.8, 0.8, r * 0.7, 12), { color: 0xc9ccd2, metalness: 1, roughness: 0.25 }, false); v.rotation.x = Math.PI / 2; v.position.set(s * r * 0.11, -h + 0.9, r * 0.55); G.add(v); }
    const lente = malla(new T.CylinderGeometry(r * 0.05, r * 0.06, 1.6, 32), { color: 0x25304e, metalness: 0.6, roughness: 0.08 }, false); lente.position.set(0, -h + 1.4, r * 0.48); G.add(lente);
    const plato = malla(new T.CylinderGeometry(r * 0.23, r * 0.24, h * 0.5, 48), { color: 0x1b1c20, roughness: 0.6 }); plato.position.y = -h * 0.75; G.add(plato);
    const eje = malla(new T.CylinderGeometry(6.3, 7, 4.5, 48), { color: 0x2c2e34, roughness: 0.35 }); eje.position.y = -h * 0.5 + 2.2; G.add(eje);
    for (let i = 0; i < 3; i++) { const b = malla(new T.SphereGeometry(1.1, 16, 12), { color: 0xd5d8de, metalness: 1, roughness: 0.2 }, false); b.position.set(Math.cos(i * 2.094) * 6.2, -h * 0.5 + 3, Math.sin(i * 2.094) * 6.2); G.add(b); }
    return G;
  }
  // No pinta lo que cumple la condición (GLSL con «p» = punto en mm de la consola): abre huecos en la carcasa sin tocar el modelo.
  function recorta(m, raiz, cond) {
    const inv = { value: new T.Matrix4() }, mats = [].concat(m.material).map((o) => { const k = o.clone(); k.onBeforeCompile = (s) => {
      s.uniforms.uInv = inv; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uInv; varying vec3 vH;').replace('#include <project_vertex>', '#include <project_vertex>\nvH = (uInv * modelMatrix * vec4(transformed, 1.0)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vH;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n{ vec3 p = vH; if (${cond}) discard; }`); };
      k.customProgramCacheKey = () => cond; return k; });
    m.onBeforeRender = () => inv.value.copy(raiz.matrixWorld).invert(); m.material = mats.length > 1 ? mats : mats[0];
  }
  const f2 = (n) => (+n).toFixed(2);
  const redondo = (x, z, r, y) => `p.y > ${f2(y)} && length(p.xz - vec2(${f2(x)}, ${f2(z)})) < ${f2(r)}`;
  const dentro = (a, b) => `all(greaterThan(p, vec3(${a.map(f2)}))) && all(lessThan(p, vec3(${b.map(f2)})))`;

  // Hacia dónde queda «arriba» en una pantalla echada hacia atrás (DS, 3DS), para que la imagen no salga estrecha.
  function inclinada(pan) {
    pan.updateWorldMatrix(true, false); const p = pan.geometry.attributes.position, v = V3(), a = V3(0, -1e9), b = V3(0, 1e9);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(pan.matrixWorld); if (v.y > a.y) a.copy(v); if (v.y < b.y) b.copy(v); }
    return a.sub(b).setX(0).normalize();
  }

  // Pantalla: lleva su propio dibujo (imagen, líneas o puntos, nieve y el encendido). tipo: 'tubo', 'plana' o 'lcd'.
  // hueco: lo que de verdad se ve si el marco tapa los bordes (izquierda, abajo, derecha, arriba; de 0 a 1). La imagen va solo ahí.
  function pantalla(pan, tipo, ejes, hueco) {
    // Coordenadas de imagen desde la forma de la propia pantalla (ejes: derecha y arriba, en el mundo del modelo).
    pan.updateWorldMatrix(true, false); const g = pan.geometry = pan.geometry.clone(), p = g.attributes.position, uv = new Float32Array(p.count * 2), v = V3(), [ex, ey] = ejes || [V3(1, 0, 0), tipo === 'lcd' ? inclinada(pan) : V3(0, 1, 0)], bx = new T.Box3(); let a = 1e9, b = -1e9, c = 1e9, d = -1e9; const q = [];
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(pan.matrixWorld); bx.expandByPoint(v); const x = v.dot(ex), y = v.dot(ey); q.push([x, y]); a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); }
    if (hueco) { const w = b - a, h = d - c, [x0, y0, x1, y1] = hueco; b = a + w * x1; a += w * x0; d = c + h * y1; c += h * y0; }
    q.forEach(([x, y], i) => { uv[i * 2] = (x - a) / (b - a); uv[i * 2 + 1] = (y - c) / (d - c); }); g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    const U = { map: { value: null }, on: { value: 0 }, nieve: { value: 0 }, t: { value: 0 }, asp: { value: (b - a) / (d - c) }, ima: { value: 4 / 3 }, tro: { value: new T.Vector4(0, 0, 1, 1) } };
    pan.castShadow = false; pan.material = new T.ShaderMaterial({ uniforms: U, side: T.DoubleSide, vertexShader: 'varying vec2 u; void main(){u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: `varying vec2 u; uniform sampler2D map; uniform float on,nieve,t,asp,ima; uniform vec4 tro;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      vec3 im(vec2 q){ // la imagen entera, sin deformarla: lo que sobra queda en negro
        vec2 k=asp>ima?vec2(asp/ima,1.):vec2(1.,ima/asp); if(abs(k.x-1.)<.13&&abs(k.y-1.)<.13)k=vec2(1.); q=(q-.5)*k+.5; vec2 f=step(vec2(0.),q)*step(q,vec2(1.));
        q=tro.xy+q*tro.zw; vec3 c=texture2D(map,q).rgb; ${tipo === 'tubo' ? 'c.r=mix(c.r,texture2D(map,vec2(clamp(q.x+.0012,0.,1.),q.y)).r,.7); c.b=mix(c.b,texture2D(map,vec2(clamp(q.x-.0012,0.,1.),q.y)).b,.7);' : ''} return pow(c,vec3(2.2))*f.x*f.y; }
      void main(){
      ${tipo === 'tubo' ? `vec2 q=(u-.5)/vec2(.935,.925)+.5; vec2 d=q-.5; q=.5+d*(1.+dot(d,d)*.035);
        float ab=smoothstep(.12,.55,on), an=smoothstep(0.,.16,on); vec2 e=.5+(q-.5)/vec2(max(an,.001),max(ab,.006));
        vec2 r=abs(q-.5); float esq=1.-smoothstep(.485,.502,max(r.x,r.y))-smoothstep(.0,.03,length(max(r-vec2(.47,.465),0.))-.03);
        float den=step(0.,e.x)*step(e.x,1.)*step(0.,e.y)*step(e.y,1.)*clamp(esq,0.,1.);
        vec3 c=im(clamp(e,.002,.998)); vec3 z=vec3(h(floor(q*vec2(320.,240.))+floor(t*30.)))*.55; c=mix(c,z,nieve);
        c+=vec3(.75,.85,1.)*1.6*(1.-smoothstep(.2,.95,on));
        float px=fwidth(q.y)*240.; float fina=1.-smoothstep(.35,.9,px); c*=mix(1.,.72+.42*sin(q.y*240.*6.2832)*.5+.21,fina);
        float mx=fwidth(q.x)*400.; vec3 m=vec3(.86)+.28*vec3(step(fract(q.x*400.),.34),step(abs(fract(q.x*400.)-.5),.17),step(.66,fract(q.x*400.))); c*=mix(vec3(1.),m,1.-smoothstep(.25,.6,mx));
        c*=1.-.35*dot(d,d)*2.; c*=1.+.012*sin(t*377.);` : `vec2 q=u; float den=smoothstep(0.,.9,on); vec3 c=im(q); c+=vec3(.5,.55,.6)*(1.-smoothstep(.1,.9,on))*step(.001,on);`}
        gl_FragColor=vec4(vec3(.004,.0045,.005)+c*1.25*den*step(.001,on),1.);
        #include <colorspace_fragment>
      }` });
    return { U, pan, centro: bx.getCenter(V3()), tam: [b - a, d - c], frente: bx.max.z };
  }

  // La lámina va pegada a la pantalla pintada: que gane siempre ella.
  const cerca = (pan) => { Object.assign(pan.material, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); };

  // ---------- Cada consola ----------
  async function carga(THREE, GLTFLoader, n) {
    T = THREE; Loader = GLTFLoader; const D = DEF[n]; if (!D) return null;
    const nada = { mete: 0, hunde: 0, puerta: 0, bandeja: 0, on: 0, pulsa: 0, tapa: 0, abre: 0 };
    const sc = await glb(n), R = new T.Group(), M = new T.Group(), O = new T.Group(); O.add(sc); M.add(O); R.add(M);
    if (D.gira) M.rotation.set(...D.gira); M.scale.setScalar(D.esc); O.position.set(-D.c[0], -D.c[1], -D.c[2]); R.updateMatrixWorld(true);
    const pz = {}; sc.traverse((o) => { const q = /^m(\d+)(x\d+)?$/.exec(o.name); if (q) { const l = o.isMesh ? [o] : o.children.filter((x) => x.isMesh); l.forEach((x, i) => { pz[+q[1] + i] = x; }); } if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    const mm = (x, y, z) => O.localToWorld(V3(x, y, z)); // de coordenadas del modelo a mm (R aún está en el origen)
    // Grupo con su bisagra en un punto; las piezas se mudan sin moverse.
    const grupo = (p, ...ids) => { const g = new T.Group(); g.position.copy(p); R.add(g); g.updateMatrixWorld(true); ids.forEach((i) => pz[i] && g.attach(pz[i])); return g; };
    const pon = (o, x, y, z) => { o.position.set(x, y, z); R.add(o); return o; };
    const C = { n, R, pz, tipo: D.mano ? 'mano' : 'tele', plana: !!D.plana, disco: !!D.disco, luz: matLed(D.led), entra: V3(0, 105, 0), giro: giro(D.disco ? -Math.PI / 2 : 0, 0), escala: 1, toca: 0.42 };
    const piloto = (geo, x, y, z) => { const l = new T.Mesh(geo, C.luz); C.ledObj = l; return pon(l, x, y, z); };
    // Parte la carcasa: lo que cae en la caja a–b pasa a una pieza que gira o sale (bisagra en «eje»); en lo demás se deja el hueco.
    const separa = (ids, eje, a, b) => { const g = grupo(eje), r = (v) => [v[0] - eje.x, v[1] - eje.y, v[2] - eje.z];
      for (const i of ids) { const m = pz[i], bx = m && new T.Box3().setFromObject(m); if (!m || !bx.intersectsBox(new T.Box3(V3(...a), V3(...b)))) continue; const k = m.clone(); m.parent.add(k); g.attach(k); recorta(k, g, `!(${dentro(r(a), r(b))})`); [].concat(k.material).forEach((x) => { x.side = T.DoubleSide; }); recorta(m, R, dentro(a, b)); } return g; };
    const delante = (x, y, l) => { const h = new T.Raycaster(V3(x, y, 400), V3(0, 0, -1)).intersectObjects(Object.values(l))[0]; return h ? h.point.z : 90; };
    // Lámina para la pantalla cuando en el modelo solo viene pintada: centro en mm, ancho, alto y cuánto mira hacia arriba (0 = de frente).
    // Detrás lleva un fondo negro (W × H) que tapa la pantalla blanca pintada; va pegado a ella, así que se mueve con la tapa.
    const lamina = (c, w, h, sube, W, H) => { const m = new T.Mesh(new T.PlaneGeometry(w, h)); m.rotation.x = -sube; m.position.set(c.x, c.y + Math.sin(sube) * 0.25, c.z + Math.cos(sube) * 0.25); R.add(m);
      const n = new T.Mesh(new T.PlaneGeometry(W, H), new T.MeshStandardMaterial({ color: 0x050506, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); n.position.z = -0.12; m.add(n); m.updateMatrixWorld(true); return m; };
    MECA[n](C, { D, pz, mm, grupo, pon, piloto, R, separa, delante, lamina });
    if (C.saca) { const g = R.children.find((o) => o.isGroup && o !== M); C.sigue = (o, v) => v.set(0, 0, C.saca * o.bandeja); C.pon = (o) => { g.position.z = C.saca * o.bandeja; }; }
    C.pon = C.pon || (() => {});
    C.cero = () => C.pon(nada); C.cero(); return C;
  }
  const MECA = {
    snes(C, { pz, mm, grupo, pon }) {
      const puerta = grupo(mm(0, 0.257, -0.277), 21), inte = grupo(V3(0, 0, 0), 24), eject = grupo(V3(0, 0, 0), 20), py = puerta.position.y;
      const sl = mm(0, 0.258, -0.187); pon(caja(143, 44, 25, { color: 0x0b0b0d, roughness: 0.9, side: T.BackSide }, false), sl.x, sl.y - 23.5, sl.z); pon(caja(100, 5, 9, { color: 0x1d1e22, roughness: 0.7 }, false), sl.x, sl.y - 42, sl.z);
      pz[11].material = C.luz; C.asiento = V3(sl.x, sl.y - 34, sl.z); C.apoya = true; C.alto = sl.y;
      C.pon = (o) => { puerta.rotation.x = o.puerta * 1.45; puerta.position.y = py - o.puerta * 2; inte.position.z = -o.on * 9; eject.position.y = -o.pulsa * 4; };
    },
    n64(C, { pz, mm, grupo, piloto, R }) {
      // Los dos botones de arriba son una sola malla: se separa el de encendido (el de la izquierda).
      const m = pz[13], g = m.geometry, p = g.attributes.position, ix = g.index.array, a = [], b = [], v = V3();
      for (let i = 0; i < ix.length; i += 3) { let x = 0; for (let j = 0; j < 3; j++) x += v.fromBufferAttribute(p, ix[i + j]).applyMatrix4(m.matrixWorld).x; (x < 0 ? a : b).push(ix[i], ix[i + 1], ix[i + 2]); }
      const g2 = g.clone(); g.setIndex(b); g2.setIndex(a); const e = new T.Mesh(g2, m.material); m.parent.add(e); e.position.copy(m.position); e.quaternion.copy(m.quaternion); e.scale.copy(m.scale); e.castShadow = e.receiveShadow = true; pz[99] = e; R.updateMatrixWorld(true);
      const inte = grupo(V3(0, 0, 0), 99), q = mm(0.085, -0.128, 0), h = new T.Raycaster(V3(q.x, q.y, 400), V3(0, 0, -1)).intersectObject(pz[19])[0]; piloto(new T.BoxGeometry(5, 1.6, 1), q.x, q.y, h ? h.point.z + 0.1 : 95);
      C.asiento = mm(0.0855, 0.238, -0.679); C.escala = 1.2; C.asiento.y -= 90; C.apoya = true; C.toca = 0.3; C.alto = mm(0, 0.06, 0).y;
      C.pon = (o) => { inte.position.z = -o.on * 7; };
    },
    ps1(C, { pz, mm, grupo, pon, piloto, R }) {
      const tapa = grupo(mm(0, 284, -147), 9), bot = grupo(V3(0, 0, 0), 7), abre = grupo(V3(0, 0, 0), 6), y = 47, r = 66;
      recorta(pz[4], R, redondo(0, 0, r, 22)); pon(hueco(r, 13, 0x55575c), 0, y, 0); pz[5].material = C.luz;
      // Forro de la tapa por dentro (el modelo solo trae la cara de fuera), con el anillo que sujeta el disco.
      const gris = { color: 0x8b8a84, roughness: 0.6 }, fy = mm(0, 279.5, 0).y, forro = malla(new T.CircleGeometry(80, 96), { ...gris, side: T.DoubleSide }, false); forro.rotation.x = Math.PI / 2; pon(forro, 0, fy, 0);
      const aro = malla(new T.CylinderGeometry(15, 15, 1.6, 64), { color: 0x3a3b40, roughness: 0.5 }, false); pon(aro, 0, fy - 0.6, 0); tapa.attach(forro); tapa.attach(aro);
      C.asiento = V3(0, y - 4.6, 0); C.entra.y = 120; C.alto = y; C.tapa = true;
      C.pon = (o) => { tapa.rotation.x = -o.tapa * 1.12; abre.position.y = -o.pulsa * 2.5; bot.position.y = -o.on * 1.2; };
    },
    gc(C, { pz, mm, grupo, pon, R }) {
      const ind = new T.Color(0x3a3470); for (const i in pz) { const k = pz[i].material; if (k.color && !k.map && k.color.b > k.color.g * 2.5) { k.color.copy(ind); k.roughness = 0.42; k.metalness = 0.05; } else if (k.color && k.color.r > 0.7 && k.color.b > 0.7) { k.color.set(0xb9bac0); k.roughness = 0.4; } }
      const tapa = grupo(mm(0.04, 25.6, -25.1), 6, 7, 8, 17, 18, 9), bot = grupo(V3(0, 0, 0), 5), y = mm(0, 24.9, 0).y, z = mm(0, 0, -0.35).z, r = 43;
      if (pz[9]) R.attach(pz[9]); // «OPEN / RESET / POWER» va pintado en la carcasa: se queda quieto
      const s = new T.Shape(); s.moveTo(-54, -62); s.lineTo(54, -62); s.lineTo(54, 66); s.lineTo(-54, 66); s.closePath(); const q = new T.Path(); q.absarc(0, -z, r, 0, Math.PI * 2, true); s.holes.push(q);
      pon(malla(new T.ShapeGeometry(s, 64), { color: 0x2b2c33, roughness: 0.5 }, false), 0, y, 0).rotation.x = -Math.PI / 2; pon(hueco(r, 10, 0x23242a), 0, y, z);
      pz[3].material = C.luz; C.asiento = V3(0, y - 3.2, z); C.entra.y = 120; C.escala = 2 / 3; C.alto = y; C.tapa = true; // el disco de GameCube mide 8 cm
      C.pon = (o) => { tapa.rotation.x = -o.tapa * 1.2; bot.position.y = -o.on * 2.5; };
    },
    nes(C, { pz, pon, grupo, separa, R }) {
      // La trampilla: el trozo de carcasa entre las ranuras, con la bisagra arriba. Dentro, el hueco y la bandeja.
      const eje = separa([2], V3(0, 85, 51.6), [-93.7, 53.6, 51.6], [53.3, 99, 120]), cart = grupo(V3(0, 0, 0));
      pon(caja(146, 34, 172, { color: 0x111216, roughness: 0.9, side: T.BackSide }, false), -20.2, 66, 4); pon(caja(128, 2, 130, { color: 0x24262c, roughness: 0.6 }, false), -20.2, 42, 14);
      const forro = caja(142, 1.2, 39, { color: 0xbdbcb8, roughness: 0.6 }, false); forro.position.set(-20.2, -1.6, 20); eje.add(forro);
      pz[3].material = C.luz; C.asiento = V3(-20.2, 67, 8); C.entra = V3(0, 0, 165); C.giro = giro(Math.PI / 2, 0).multiply(giro(0, Math.PI)); C.abre1 = 'puerta'; C.alto = 85;
      C.sigue = (o, v) => v.set(0, -13 * o.hunde, 0); C.pon = (o) => { eje.rotation.x = -o.puerta * 1.35; cart.visible = true; };
    },
    ps2(C, { pz, pon, grupo, piloto, R }) {
      const a = [-5.2, 45.4, 60], b = [122.6, 58.6, 120], cx = 58.7; recorta(pz[31], R, dentro(a, b));
      pon(caja(128, 13.2, 150, { color: 0x08080a, roughness: 0.9, side: T.BackSide }, false), cx, 52, 16);
      const g = grupo(V3(0, 0, 0), 24, 14, 15), ban = bandeja(122, 134, 0x1b1c20); ban.position.set(cx, 48.6, 23); g.add(ban);
      piloto(new T.BoxGeometry(5, 1, 0.6), 131, 66.2, 91.6); C.asiento = V3(cx, 50.4, 23); C.abre1 = 'bandeja'; C.saca = 126; C.alto = 70;
    },
    x360(C, { pz, separa, piloto, R, delante }) {
      const cx = -45, g = separa(Object.keys(pz).map(Number), V3(0, 0, 0), [-111, 52.4, 60], [22.6, 64.4, 200]), hz = delante(cx, 58, pz);
      const h = caja(133, 11.6, 150, { color: 0x050506, roughness: 0.9, side: T.BackSide }, false); h.position.set(cx, 58.4, hz - 77); R.add(h);
      const ban = bandeja(122, 134, 0x0d0d10); ban.position.set(cx, 54.4, hz - 70); g.add(ban);
      const an = new T.Mesh(new T.RingGeometry(13.6, 16, 40, 1, Math.PI / 2 + 0.12, Math.PI / 2 - 0.24), C.luz); an.position.set(76, 43, delante(76 - 11, 43 + 11, pz) + 0.4); R.add(an); C.ledObj = an;
      C.asiento = V3(cx, 56.2, hz - 70); C.abre1 = 'bandeja'; C.saca = 130; C.alto = 83;
    },
    // PS3 Slim: el disco entra por su ranura, encima del escalón de los botones.
    ps3(C, { pz, mm, pon, piloto }) {
      for (const i of [0, 1]) { const k = pz[i].material; k.color.set(0x0a0a0c); k.metalness = 0; }
      const p = mm(-0.0955, 0.0175, -0.1713), f = mm(0, 0, -0.1663).z; pon(caja(124, 1.9, 0.6, { color: 0x000000, roughness: 1 }, false), p.x, p.y, f + 0.3);
      const l = mm(-0.1655, 0.0119, -0.1925); piloto(new T.BoxGeometry(3.6, 0.5, 1), l.x, l.y, l.z); C.asiento = V3(p.x, p.y, p.z - 62); C.entra = V3(0, 0, 150); C.traga = true; C.alto = 67;
    },
    ps4(C, { pz, pon, delante }) {
      const cx = -66, y = 22.4, z = delante(cx, y, pz); pon(caja(122.5, 2.8, 1, { color: 0x000000, roughness: 1 }, false), cx, y, z - 0.1); pon(caja(124, 0.4, 1.2, { color: 0x2c2e34, roughness: 0.4 }, false), cx, y - 1.7, z);
      pz[1].material = C.luz; C.asiento = V3(cx, y, z - 62); C.entra = V3(0, 0, 165); C.traga = true; C.alto = 44;
    },
    // Wii: está echada hacia atrás en su peana, así que el disco entra con esa misma caída. La ranura del modelo es blanca: se oscurece, con la luz azul a los lados.
    wii(C, { mm, grupo, R }) {
      const p = mm(0.0946, 0.117, -0.0125), cae = 0.08, g = grupo(p); g.rotation.x = -Math.atan(cae);
      const l = new T.Mesh(new T.BoxGeometry(3.9, 127.4, 0.6), C.luz), n = caja(2.1, 125.6, 0.6, { color: 0x050506, roughness: 0.9 }, false); l.position.z = -2.4; n.position.z = -2; g.add(l, n); C.ledObj = l;
      C.asiento = V3(p.x, p.y - 62 * cae, p.z - 62); C.entra = V3(0, 150 * cae, 150); C.giro = giro(0, Math.PI / 2); C.traga = true; C.alto = 196;
    },
    // Dreamcast: la tapa con su bisagra, los dos botones y el triángulo que se enciende. El lector está algo inclinado hacia delante, y el disco con él.
    dc(C, { pz, mm, grupo }) {
      const tapa = grupo(mm(0, 1.0265, -1.3664), 12, 13), pow = grupo(V3(0, 0, 0), 1), abre = grupo(V3(0, 0, 0), 2);
      C.luz.color.set(0xc9a98a); pz[9].material = C.luz; C.asiento = mm(0, 0.9, -0.1518); C.giro = giro(-Math.PI / 2 + 0.0518, 0); C.entra.y = 120; C.alto = 79; C.tapa = true;
      C.pon = (o) => { tapa.rotation.x = -o.tapa * 1.1; abre.position.y = -o.pulsa * 2.2; pow.position.y = -o.on * 1.4; };
    },
    // Neo Geo AES: las dos puertas de la ranura ceden hacia abajo cuando el cartucho las empuja. Debajo, el hueco (el modelo es macizo).
    neogeo(C, { pz, grupo, pon, piloto }) {
      const at = grupo(V3(0, 47, -53.4), 3), de = grupo(V3(0, 47.2, -3.6), 4), pow = grupo(V3(0, 0, 0), 7); pon(caja(194, 46, 33, { color: 0x0a0a0c, roughness: 0.9, side: T.BackSide }, false), 0.4, 31, -28.8);
      pon(caja(150, 3, 9, { color: 0x1d1e22, roughness: 0.7 }, false), 0.4, 10, -28.8); piloto(new T.BoxGeometry(2.4, 2.4, 0.6), 38, 17.5, 118.7);
      C.asiento = V3(0.4, 12, -28.8); C.apoya = true; C.toca = 0.6; C.alto = 59; C.pon = (o) => { at.rotation.x = o.puerta * 1.56; de.rotation.x = -o.puerta * 1.56; pow.position.x = o.on * 6; };
    },
    // Mega Drive: la trampilla gris de la ranura cede hacia abajo; el interruptor corre a ON y se enciende la luz roja de la tira blanca.
    md(C, { separa, pon, piloto }) {
      const t = separa([0], V3(30, 49.6, -49.6), [-29.5, 48.6, -49.6], [88, 50.6, -30.4]);
      const q = separa([0], V3(0, 0, 0), [-78.6, 40, 44.4], [-59.6, 70, 56.2]); pon(caja(26.4, 9, 11.8, { color: 0x0a0a0b, roughness: 0.8, side: T.BackSide }, false), -72.2, 46.2, 50.3);
      pon(caja(121, 36, 21.4, { color: 0x0a0a0c, roughness: 0.9, side: T.BackSide }, false), 29.3, 31.5, -40); pon(caja(100, 3, 8, { color: 0x1d1e22, roughness: 0.7 }, false), 29.3, 15, -40);
      piloto(new T.SphereGeometry(2.1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), 28.4, 56.2, 56.4);
      C.asiento = V3(29.3, 37, -40); C.apoya = true; C.toca = 0.84; C.alto = 62; C.pon = (o) => { t.rotation.x = o.puerta * 1.5; q.position.x = -o.on * 6.4; };
    },
    // Game Boy Color: el cartucho entra por detrás y por arriba. La pantalla del modelo es un cristal con el logo: la imagen va en una lámina.
    gbc(C, { mm, lamina, piloto }) {
      const pan = lamina(mm(0, 0.52, 0.1722), 46.7, 42, 0, 47.6, 42.9); C.pantallas = [pantalla(pan, 'lcd')]; cerca(pan); piloto(new T.CircleGeometry(1.1, 24), -29, 41, 11.62);
      C.asiento = V3(0, 31, -6); C.entra = V3(0, 80, 0); C.giro = giro(0, Math.PI); C.poseMete = giro(-0.18, Math.PI); C.poseJuega = giro(-0.12, 0); C.radio = 80;
    },
    // Xbox: la bandeja va en la franja del logo, hasta la raya del centro. El botón grande la abre y el pequeño la enciende; la luz verde rodea al grande.
    xbox(C, { pz, separa, grupo, piloto, pon, delante }) {
      const cx = -64.6, a = -129.4, b = -0.4, hz = delante(cx - 50, 87.6, pz), hb = delante(14, 37, { a: pz[0], b: pz[1] }), plata = { metalness: 0.85, roughness: 0.34 }; for (const i of [2, 3, 5]) { const k = (pz[i].material = pz[i].material.clone()); k.color.set(i === 2 ? 0x9a9da3 : 0xc3c6cb); Object.assign(k, plata); }
      pz[0].material.roughness = pz[1].material.roughness = 0.62; pz[0].material.color.set(0x0b0b0c); pz[1].material.color.set(0x0b0b0c);
      pz[4].visible = false; const R0 = 47.9, h = 2.6, r = (R0 * R0 + h * h) / (2 * h), an = Math.asin(R0 / r); pon(malla(new T.SphereGeometry(r, 64, 12, 0, Math.PI * 2, 0, an), { color: 0x268c15, roughness: 0.3, emissive: 0x1d6a10, emissiveIntensity: 0.12 }, false), 0, 107.8 + h - r, 0.1);
      const g = separa([0, 1, 3], V3(0, 0, 0), [a, 80.6, 114], [b, 94.8, 200]), hu = caja(b - a, 14, 150, { color: 0x050506, roughness: 0.9, side: T.BackSide }, false); pon(hu, cx, 87.7, hz - 80);
      const ban = bandeja(122, 134, 0x121214); ban.position.set(cx, 83, hz - 76); g.add(ban); piloto(new T.RingGeometry(10.4, 12.6, 48), 0, 37, hb + 0.6);
      const bot = grupo(V3(0, 0, 119.4), 2); bot.scale.z = 0.3; bot.position.z = hb;
      C.asiento = V3(cx, 84.8, hz - 76); C.abre1 = 'bandeja'; C.saca = 130; C.alto = 112;
    },
    gb(C, { pz, grupo }) {
      pz[4].material = C.luz; C.pantallas = [pantalla(pz[14], 'lcd', null, [0.0395, 0.0356, 0.9629, 0.9539])]; C.asiento = V3(-1, 42.5, -13); C.entra = V3(0, 80, 0); C.giro = giro(0, Math.PI);
      C.poseMete = giro(-0.18, Math.PI); C.poseJuega = giro(-0.12, 0); C.radio = 80;
    },
    // Game Boy Advance SP: plegable, con la ranura delante y por debajo.
    gba(C, { pz, mm, grupo, pon, piloto, lamina }) {
      // El brillo del modelo dejaba plateado el marco negro de la pantalla al encenderse: plástico, con poco reflejo.
      const o = pz[0].material, k = new T.MeshPhysicalMaterial({ map: o.map, normalMap: o.normalMap, normalScale: o.normalScale, side: o.side, roughness: 0.42, specularIntensity: 0.3 }); for (const i in pz) pz[i].material = k;
      const pan = lamina(mm(-0.02, 3.514, -7.544), 67, 44.67, 1.2293, 67.4, 49.6), eje = grupo(mm(0, 1.66, -3.57), 2); eje.attach(pan); C.pantallas = [pantalla(pan, 'lcd')]; cerca(pan);
      const l = mm(4.1, 1.15, -2.45); piloto(new T.BoxGeometry(0.8, 1.6, 2.4), l.x, l.y, l.z); const p = mm(0, 0.45, 4.1);
      C.asiento = V3(0, p.y, p.z - 18.5); C.entra = V3(0, 0, 70); C.giro = giro(Math.PI / 2, 0); C.foco = V3(0, 16, -48);
      C.poseMete = giro(-Math.PI / 2 + 0.25, 0); C.poseJuega = giro(0.85, 0); C.radio = 80; C.concha = true; C.pon = (o) => { eje.rotation.x = (1 - o.abre) * 2.8; };
    },
    nds(C, { mm, grupo, pon, lamina }) {
      const a = lamina(mm(0.8, 42.92, -35.19), 61.8, 46.4, 0.6109, 63, 47.4), b = lamina(mm(0.8, 11.823, 10.74), 62.8, 48.8, Math.PI / 2, 64, 50), eje = grupo(mm(0, 16.57, -19.15), 1, 2), p = mm(0.8, 5.6, -23.1);
      eje.attach(a); C.pantallas = [pantalla(a, 'lcd'), pantalla(b, 'lcd', [V3(1, 0, 0), V3(0, 0, -1)], [0, 0.0304, 1, 1])]; cerca(a); cerca(b);
      pon(caja(35, 4.6, 1, { color: 0x020203, roughness: 1 }, false), 0, p.y, p.z); C.asiento = V3(0, p.y, p.z + 16.5); C.entra = V3(0, 0, -65); C.giro = giro(-Math.PI / 2, 0).multiply(giro(0, Math.PI));
      C.poseMete = giro(0, Math.PI).multiply(giro(Math.PI / 2 - 0.25, 0)); C.poseJuega = giro(0.62, 0); C.radio = 80; C.concha = true; C.pon = (o) => { eje.rotation.x = (1 - o.abre) * 2.18 - o.abre * 0.35; };
    },
    '3ds'(C, { pz, mm, grupo, pon }) {
      pz[15].visible = false; // (el cristal, que tapaba la pantalla)
      C.pantallas = [pantalla(pz[9], 'lcd', null, [0.013, 0.1003, 0.9876, 0.9936]), pantalla(pz[2], 'lcd', [V3(1, 0, 0), V3(0, 0, -1)])]; const eje = grupo(mm(0, 0.005, 0.006), 3, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18), p = mm(-0.062, -0.013, 0.14);
      pon(caja(36, 4.8, 1, { color: 0x020203, roughness: 1 }, false), p.x, p.y, p.z); C.asiento = V3(p.x, p.y, p.z - 16.5); C.entra = V3(0, 0, 65); C.giro = giro(Math.PI / 2, 0);
      C.poseMete = giro(-Math.PI / 2 + 0.25, 0); C.poseJuega = giro(0.75, 0); C.radio = 80; C.concha = true; C.pon = (o) => { eje.rotation.x = (1 - o.abre) * 2.79; };
    },
    switch(C, { pz, mm, grupo, pon }) {
      C.pantallas = [pantalla(pz[23], 'lcd')]; if (pz[24]) pz[24].visible = false; const p = mm(10.82, 0.57, 0.135), q = mm(10.63, 0.565, 0.1), tapa = grupo(q, 19);
      pon(caja(23, 0.8, 4.4, { color: 0x020203, roughness: 1 }, false), p.x, p.y - 0.8, p.z); C.asiento = V3(p.x, p.y - 17, p.z); C.entra = V3(0, 60, 0); C.poseMete = giro(0.5, -0.2); C.poseJuega = giro(-0.1, 0); C.radio = 125; C.abre1 = 'puerta';
      C.pon = (o) => { tapa.rotation.z = o.puerta * 1.9; };
    },
  };
  // Bandeja de disco: el hueco redondo rebajado y el borde. Origen en su base.
  function bandeja(w, d, col) {
    const G = new T.Group(), o = { color: col, roughness: 0.45 }, s = new T.Shape(), a = w / 2, b = d / 2, r = 7; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.absarc(a - r, -b + r, r, -Math.PI / 2, 0); s.lineTo(a, b); s.lineTo(-a, b); s.lineTo(-a, -b + r); s.absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5);
    const q = new T.Path(); q.absarc(0, 0, 60.8, 0, Math.PI * 2, true); s.holes.push(q); const g = new T.ExtrudeGeometry(s, { depth: 2.2, bevelEnabled: false, curveSegments: 64 }); g.rotateX(Math.PI / 2); g.translate(0, 2.8, 0); G.add(malla(g, o));
    const base = caja(w, 0.8, d, { color: new T.Color(col).multiplyScalar(0.6), roughness: 0.5 }); base.position.y = 0.4; G.add(base);
    const eje = malla(new T.CylinderGeometry(6.8, 7.4, 3, 40), o); eje.position.y = 1.5; G.add(eje); return G;
  }
  // [modelo, autor]: salen en Ajustes → Créditos; los enlaces están en consolas3d/CREDITOS.md.
  const creditos = [['Super Nintendo', 'quick_loop'], ['Nintendo 64', 'Ethanboor'], ['PlayStation', 'Smoggybeard'], ['PlayStation de la tienda', 'ecjhr0awipso'], ['GameCube', 'Siul'], ['NES', 'mjgriffis01'], ['PlayStation 2', 'temp0.crazy'], ['Wii', 'MacDrawz'], ['PlayStation 3 Slim', 'Vasily'], ['Dreamcast', 'Zerescas'], ['Neo Geo AES (Printables)', 'Tim Piatek'], ['PlayStation 4', 'impactra'], ['Xbox 360', 'Rob Bryant, Jr'], ['Nintendo Switch', 'gabrieljuan0322'], ['New Nintendo 3DS', 'Blueblaze97'], ['Nintendo DS Lite', 'Cianon'], ['Game Boy Advance SP', 'synthetic worlds'], ['Game Boy', 'lokeig'], ['Game Boy Color', 'willsilvaart'], ['Mega Drive', 'synthetic worlds'], ['Xbox', 'rubikreef'], ['Tele de tubo', 'Timothy Ahene'], ['Tocadiscos Philips', 'AleixoAlonso'], ['Altavoces Jamo S803', 'gorzi90']];
  window.RelicarioConsolas = { creditos, modelo: (p) => !!DEF[p], hay: (p) => !!DEF[p === 'n3ds' ? '3ds' : p === 'megadrive' ? 'md' : p], esMano: (p) => !!(DEF[p] && DEF[p].mano), usa(THREE) { T = THREE; }, carga, pantalla };
})();
