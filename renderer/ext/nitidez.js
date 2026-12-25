// relicario 3.16.2 — Que el 3D se vea en alta definición sin pedirle más al equipo.
//  · medidor(): vigila si los fotogramas llegan a tiempo y, solo si de verdad no llegan, baja la nitidez un escalón. No cuentan los tirones
//    sueltos (cargar una textura, abrir la pantalla), y si bajarla no arregla nada, la devuelve a su sitio.
//  · quieta(): con la escena parada, la repite al doble de resolución por trozos, uno por fotograma, y la deja puesta sin volver a dibujarla.
//    Así los pósters, las cajas y los bordes salen nítidos hasta en un equipo justo.
(() => {
  const llena = () => Math.min(2, window.devicePixelRatio || 1), VENTANA = 45, LENTO = 23;

  function medidor() {
    let base = llena(), nivel = 0, ms = [], malas = 0, antes = 0, fijo = false;
    const escalones = () => { const l = []; for (const v of [base, base * 0.8, Math.max(0.8, base * 0.64), 0.8]) if (!l.length || v < l[l.length - 1] - 0.01) l.push(v); return l; };
    const limpia = () => { ms = []; malas = 0; };
    return {
      get valor() { const l = escalones(); return l[Math.min(nivel, l.length - 1)]; },
      limpia, // lo medido hasta ahora no vale: se estaba cargando algo
      abre() { limpia(); fijo = false; nivel = Math.max(0, nivel - 1); }, // al volver a entrar se prueba con un poco más
      // Un fotograma. Devuelve true si la nitidez ha cambiado.
      mide(t) {
        if (base !== llena()) { base = llena(); nivel = 0; fijo = false; limpia(); return true; }
        if (fijo || !(t > 0) || t > 250) return false; ms.push(t); if (ms.length < VENTANA) return false;
        const p = ms.sort((a, b) => a - b)[Math.floor(VENTANA * 0.7)]; ms = []; if (p <= LENTO) { malas = 0; return false; }
        if (++malas < 2) return false; malas = 0; const n = escalones().length - 1; if (nivel === 0) antes = p;
        if (nivel < n) { nivel++; return true; }
        fijo = true; if (antes && p > antes * 0.88) { nivel = 0; return n > 0; } return false; // igual de lento con menos: no era cosa de la gráfica
      },
    };
  }

  // Trozos de 2 × 2: cada uno se dibuja del tamaño de la pantalla y se guarda a la mitad en su cuarto.
  const N = 2;
  function quieta(T, r) {
    const rt = (samples) => { const o = new T.WebGLRenderTarget(4, 4, { samples, depthBuffer: samples > 0, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false }); o.texture.colorSpace = T.SRGBColorSpace; o.texture.internalFormat = 'RGBA8'; o.isXRRenderTarget = true; return o; };
    // isXRRenderTarget: three dibuja en ellos con el mismo tono y los mismos colores que en la pantalla; si no, al pararse cambiaría la luz.
    let trozo = null, foto = null; const c2 = new T.PerspectiveCamera(), v = new T.Vector4(), cam0 = new T.OrthographicCamera(-1, 1, 1, -1, -1, 1), sc = new T.Scene();
    const mat = new T.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: null } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'varying vec2 u; uniform sampler2D t; void main() { gl_FragColor = vec4(texture2D(t, u).rgb, 1.0); }' });
    const q = new T.Mesh(new T.PlaneGeometry(2, 2), mat); q.frustumCulled = false; sc.add(q);
    let paso = 0, w = 0, h = 0; const vieja = { p: new T.Vector3(), q: new T.Quaternion(), m: new T.Matrix4(), s: '' };
    const copia = (tex, a) => { mat.uniforms.t.value = tex; const x = r.autoClear; r.autoClear = false; r.setRenderTarget(a); r.render(sc, cam0); r.autoClear = x; };
    const api = {
      get lista() { return paso === N * N; },
      // ¿Sigue todo igual que en el último fotograma dibujado? «senal»: lo que puede cambiar sin que se mueva la cámara.
      igual(cam, senal) {
        const d = vieja.s === senal && vieja.p.distanceToSquared(cam.position) < 0.0025 && 1 - Math.abs(vieja.q.dot(cam.quaternion)) < 2e-9 && cam.projectionMatrix.elements.every((x, i) => Math.abs(x - vieja.m.elements[i]) < 2e-5);
        if (!d) { vieja.s = senal; vieja.p.copy(cam.position); vieja.q.copy(cam.quaternion); vieja.m.copy(cam.projectionMatrix); paso = 0; } return d;
      },
      repite() { paso = 0; }, // ha cambiado un pelo la luz: se rehace sin quitar la que hay
      // El siguiente trozo. ancho y alto: los de la foto, en puntos de la pantalla.
      dibuja(escena, cam, ancho, alto) {
        if (paso >= N * N) return true;
        if (!paso) { // la cámara de ahora vale para los cuatro trozos
          w = ancho; h = alto; if (!trozo) { trozo = rt(4); foto = rt(0); } if (trozo.width !== w || trozo.height !== h) { trozo.setSize(w, h); foto.setSize(w, h); }
          c2.copy(cam, false); c2.matrixAutoUpdate = false; c2.matrixWorldAutoUpdate = false; c2.matrixWorld.copy(cam.matrixWorld); c2.matrixWorldInverse.copy(cam.matrixWorldInverse);
          const o = cam.view && cam.view.enabled ? cam.view : { fullWidth: 1000 * cam.aspect, fullHeight: 1000, offsetX: 0, offsetY: 0, width: 1000 * cam.aspect, height: 1000 }; api.v = { ...o };
        }
        const i = paso % N, j = Math.floor(paso / N), o = api.v; c2.setViewOffset(o.fullWidth, o.fullHeight, o.offsetX + (i * o.width) / N, o.offsetY + (j * o.height) / N, o.width / N, o.height / N);
        const x = r.autoClear; r.autoClear = false; r.setRenderTarget(trozo); r.clear(); r.render(escena, c2); r.autoClear = x;
        const x0 = Math.round((i * w) / N), x1 = Math.round(((i + 1) * w) / N), y1 = h - Math.round((j * h) / N), y0 = h - Math.round(((j + 1) * h) / N);
        foto.viewport.set(x0, y0, x1 - x0, y1 - y0); foto.scissor.copy(foto.viewport); foto.scissorTest = true; copia(trozo.texture, foto); r.setRenderTarget(null); return ++paso === N * N;
      },
      pinta() { copia(foto.texture, null); },
    };
    return api;
  }
  window.RelicarioNitidez = { llena, medidor, quieta };
})();
