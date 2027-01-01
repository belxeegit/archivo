// relicario 3.16.2 — Que el 3D se vea en alta definición sin pedirle más al equipo.
//  · medidor(): vigila si los fotogramas llegan a tiempo y, solo si de verdad no llegan, baja la nitidez un escalón. No cuentan los tirones
//    sueltos (cargar una textura, abrir la pantalla), y si bajarla no arregla nada, la devuelve a su sitio.
//  · quieta(): con la escena parada, la repite al doble de resolución por trozos, uno por fotograma, y la deja puesta sin volver a dibujarla.
//    Así los pósters, las cajas y los bordes salen nítidos hasta en un equipo justo.
(() => {
  const llena = () => Math.min(2, window.devicePixelRatio || 1), VENTANA = 30, LENTO = 19; // 5.7.0: lo que se busca son 60 fotogramas por segundo (antes se daba por bueno con 43)

  function medidor() {
    let base = llena(), nivel = 0, ms = [], malas = 0, antes = 0, fijo = false;
    const escalones = () => { const l = []; for (const v of [base, base * 0.8, Math.max(0.8, base * 0.64), 0.8]) if (!l.length || v < l[l.length - 1] - 0.01) l.push(v); return l; };
    const limpia = () => { ms = []; malas = 0; };
    const api = {
      media: 0, get valor() { const l = escalones(); return l[Math.min(nivel, l.length - 1)]; },
      limpia, // lo medido hasta ahora no vale: se estaba cargando algo
      abre() { limpia(); fijo = false; nivel = Math.max(0, nivel - 1); }, // al volver a entrar se prueba con un poco más
      // Un fotograma. Devuelve true si la nitidez ha cambiado.
      mide(t) {
        if (base !== llena()) { base = llena(); nivel = 0; fijo = false; limpia(); return true; }
        if (fijo || !(t > 0) || t > 250) return false; ms.push(t); if (ms.length < VENTANA) return false;
        ms.sort((a, b) => a - b); const n0 = VENTANA - 2, p = ms.slice(0, n0).reduce((a, b) => a + b, 0) / n0, fijos = p < 23 && ms[n0 - 1] - ms[2] < 1.5; ms = []; api.media = p; // la media, sin los dos peores
        if (p <= LENTO || fijos) { malas = 0; return false; } // fijos: todos iguales, es que la pantalla va a 50
        if (++malas < 2) return false; malas = 0; const n = escalones().length - 1; if (nivel === 0) antes = p;
        if (nivel < n) { nivel++; return true; }
        fijo = true; if (antes && p > antes * 0.88) { nivel = 0; return n > 0; } return false; // igual de lento con menos: no era cosa de la gráfica
      },
    };
    return api;
  }

  // Trozos de 2 × 2: cada uno se dibuja del tamaño de la pantalla y se guarda a la mitad en su cuarto.
  const N = 2;
  function quieta(T, r) {
    const rt = (samples) => { const o = new T.WebGLRenderTarget(4, 4, { samples, depthBuffer: samples > 0, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false }); o.texture.colorSpace = T.SRGBColorSpace; o.texture.internalFormat = 'RGBA8'; o.isXRRenderTarget = true; return o; };
    // isXRRenderTarget: three dibuja en ellos con el mismo tono y los mismos colores que en la pantalla; si no, al pararse cambiaría la luz.
    let trozo = null, foto = null, clara = null, total = N * N, sumar = null; const c2 = new T.PerspectiveCamera(), v = new T.Vector4(), cam0 = new T.OrthographicCamera(-1, 1, 1, -1, -1, 1), sc = new T.Scene();
    const mat = new T.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: null } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'varying vec2 u; uniform sampler2D t; void main() { gl_FragColor = vec4(texture2D(t, u).rgb, 1.0); }' });
    const q = new T.Mesh(new T.PlaneGeometry(2, 2), mat); q.frustumCulled = false; sc.add(q);
    // 5.19.0: una luz que cambia sin parar (la de la tele). «foto» se hace sin ella y «clara» con ella en blanco; lo que va de una a otra, en luz
    // de verdad (deshaciendo el tono de la pantalla), se suma del color que toque. Sale lo mismo que dibujar el cuarto entero, sin dibujarlo.
    const TONO = `varying vec2 u; uniform sampler2D t, t2; uniform vec3 c;
const mat3 E = mat3( .59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777 ), F = mat3( 1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602 );
vec3 lin( vec3 v ) { return mix( v / 12.92, pow( ( v + .055 ) / 1.055, vec3( 2.4 ) ), step( .04045, v ) ); }
vec3 pan( vec3 v ) { return mix( v * 12.92, 1.055 * pow( v, vec3( 1. / 2.4 ) ) - .055, step( .0031308, v ) ); }
vec3 ida( vec3 v ) { v = E * v; v = ( v * ( v + .0245786 ) - .000090537 ) / ( v * ( .983729 * v + .4329510 ) + .238081 ); return pan( clamp( F * v, 0., 1. ) ); }
vec3 vuelta( vec3 v ) { v = clamp( inverse( F ) * lin( v ), 0., .995 ); vec3 a = 1. - .983729 * v, b = .0245786 - .4329510 * v, d = - .000090537 - .238081 * v; return max( inverse( E ) * ( ( - b + sqrt( max( b * b - 4. * a * d, 0. ) ) ) / ( 2. * a ) ), 0. ); }
void main() { vec3 a = texture2D( t, u ).rgb, b = texture2D( t2, u ).rgb; vec3 l = vuelta( a ); gl_FragColor = vec4( a + ida( l + max( vuelta( b ) - l, 0. ) * c ) - ida( l ), 1. ); }`;
    let paso = 0, w = 0, h = 0; const vieja = { p: new T.Vector3(), q: new T.Quaternion(), m: new T.Matrix4(), s: '' };
    const copia = (tex, a) => { mat.uniforms.t.value = tex; const x = r.autoClear; r.autoClear = false; r.setRenderTarget(a); r.render(sc, cam0); r.autoClear = x; };
    const api = {
      get lista() { return paso === total; },
      // ¿Sigue todo igual que en el último fotograma dibujado? «senal»: lo que puede cambiar sin que se mueva la cámara.
      igual(cam, senal) {
        const d = vieja.s === senal && vieja.p.distanceToSquared(cam.position) < 0.0025 && 1 - Math.abs(vieja.q.dot(cam.quaternion)) < 2e-9 && cam.projectionMatrix.elements.every((x, i) => Math.abs(x - vieja.m.elements[i]) < 2e-5);
        if (!d) { vieja.s = senal; vieja.p.copy(cam.position); vieja.q.copy(cam.quaternion); vieja.m.copy(cam.projectionMatrix); paso = 0; } return d;
      },
      repite() { paso = 0; }, // ha cambiado un pelo la luz: se rehace sin quitar la que hay
      // El siguiente trozo. ancho y alto: los de la foto, en puntos de la pantalla.
      // foco(si, f): si hay una luz que cambia, hace f con ella en blanco o apagada. Entonces son el doble de trozos.
      dibuja(escena, cam, ancho, alto, foco) {
        if (paso >= total) return true;
        if (!paso) { total = N * N * (foco ? 2 : 1); // la cámara de ahora vale para los cuatro trozos
          w = ancho; h = alto; if (!trozo) { trozo = rt(4); foto = rt(0); } if (trozo.width !== w || trozo.height !== h) { trozo.setSize(w, h); foto.setSize(w, h); }
          if (foco) { if (!clara) clara = rt(0); if (clara.width !== w || clara.height !== h) clara.setSize(w, h); }
          c2.copy(cam, false); c2.matrixAutoUpdate = false; c2.matrixWorldAutoUpdate = false; c2.matrixWorld.copy(cam.matrixWorld); c2.matrixWorldInverse.copy(cam.matrixWorldInverse);
          const o = cam.view && cam.view.enabled ? cam.view : { fullWidth: 1000 * cam.aspect, fullHeight: 1000, offsetX: 0, offsetY: 0, width: 1000 * cam.aspect, height: 1000 }; api.v = { ...o };
        }
        const i = paso % N, j = Math.floor(paso / N) % N, o = api.v, da = paso < N * N ? foto : clara; c2.setViewOffset(o.fullWidth, o.fullHeight, o.offsetX + (i * o.width) / N, o.offsetY + (j * o.height) / N, o.width / N, o.height / N);
        const x = r.autoClear; r.autoClear = false; r.setRenderTarget(trozo); r.clear(); if (foco) foco(da === clara, () => r.render(escena, c2)); else r.render(escena, c2); r.autoClear = x;
        const x0 = Math.round((i * w) / N), x1 = Math.round(((i + 1) * w) / N), y1 = h - Math.round((j * h) / N), y0 = h - Math.round(((j + 1) * h) / N);
        da.viewport.set(x0, y0, x1 - x0, y1 - y0); da.scissor.copy(da.viewport); da.scissorTest = true; copia(trozo.texture, da); r.setRenderTarget(null); return ++paso === total;
      },
      tinte(x, y, z) { if (!sumar) sumar = new T.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: null }, t2: { value: null }, c: { value: new T.Vector3() } }, vertexShader: mat.vertexShader, fragmentShader: TONO }); sumar.uniforms.c.value.set(x, y, z); }, // de qué color y con qué fuerza está ahora
      pinta() { if (total === N * N) return copia(foto.texture, null); sumar.uniforms.t.value = foto.texture; sumar.uniforms.t2.value = clara.texture; q.material = sumar; copia(foto.texture, null); q.material = mat; },
    };
    return api;
  }
  // 5.7.0: lo mismo en pantalla con menos trabajo para la gráfica.
  //  · aligera(T): cada punto se salta las cuentas de las luces apagadas y de las que le dan por detrás, con su sombra incluida.
  //  · deCerca(r): lo opaco se dibuja de cerca a lejos, para no pintar lo que luego queda tapado.
  const ligeros = new WeakSet();
  function aligera(T) {
    const C = T.ShaderChunk; if (ligeros.has(C)) return; ligeros.add(C); let s = C.lights_fragment_begin, n = 0; const fin = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
    const da = '\n#ifdef USE_CLEARCOAT\nif ( directLight.color != vec3( 0.0 ) && ( dot( geometryNormal, directLight.direction ) > 0.0 || dot( geometryClearcoatNormal, directLight.direction ) > 0.0 ) ) {\n#else\nif ( directLight.color != vec3( 0.0 ) && dot( geometryNormal, directLight.direction ) > 0.0 ) {\n#endif\n';
    for (const marca of ['getPointLightInfo( pointLight, geometryPosition, directLight );', '#undef SPOT_LIGHT_MAP_INDEX\n', 'getDirectionalLightInfo( directionalLight, directLight );']) { // después de leer el dibujo de la ventana, que necesita a sus vecinos
      const i = s.lastIndexOf(marca), j = i < 0 ? -1 : s.indexOf(fin, i); if (j < 0) continue; const k = i + marca.length; s = s.slice(0, k) + da + s.slice(k, j) + fin + '\n}' + s.slice(j + fin.length); n++;
    }
    if (n === 3) C.lights_fragment_begin = s; else console.warn('nitidez: otra versión de three, se queda como viene');
    // 5.11.1: con la exposición por debajo de cero (ver crudo), el color sale tal cual, sin pasar a la pantalla.
    C.tonemapping_fragment = C.tonemapping_fragment.replace('gl_FragColor.rgb = toneMapping', 'if ( toneMappingExposure >= 0. ) gl_FragColor.rgb = toneMapping');
    C.colorspace_fragment = '\n#if defined( TONE_MAPPING ) || defined( CRUDO )\nif ( toneMappingExposure >= 0. )\n#endif\n' + C.colorspace_fragment;
    C.colorspace_pars_fragment = '\n#if defined( CRUDO ) && ! defined( TONE_MAPPING )\nuniform float toneMappingExposure;\n#endif\n' + C.colorspace_pars_fragment;
  }
  // 5.11.1: dibujar en una textura con los colores de verdad (más claros que el blanco), sin que three vuelva a preparar todos los materiales
  // para ella: eso eran varios segundos parado la primera vez. Los de toneMapped: false necesitan además defines: { CRUDO: '' }.
  function crudo(T, r, rt, f) {
    if (rt && !rt.isXRRenderTarget) { rt.isXRRenderTarget = true; rt.texture.colorSpace = T.SRGBColorSpace; } const e = r.toneMappingExposure; r.toneMappingExposure = -1; r.setRenderTarget(rt); try { f(); } finally { r.toneMappingExposure = e; r.setRenderTarget(null); }
  }
  const deCerca = (r) => r.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || a.z - b.z || a.id - b.id);

  // Tamaño y nitidez del lienzo, sin volver a crearlo si ya está así (crearlo de nuevo es un tirón). Devuelve true si ha cambiado.
  function mide(r, w, h, pr) {
    let c = false; if (r.getPixelRatio() !== pr) { r.setPixelRatio(pr); c = true; } const e = r.domElement; if (e.width !== Math.floor(w * pr) || e.height !== Math.floor(h * pr)) { r.setSize(w, h, false); c = true; } return c;
  }

  // Un dibujo diminuto con todo dentro, sombras incluidas. La gráfica deja cosas a medio preparar hasta que se usan, y ese tirón caía al entrar en el cuarto.
  let taza = null;
  function calienta(T, r, sc, cam) {
    if (!taza) { taza = new T.WebGLRenderTarget(32, 18, { generateMipmaps: false, samples: r.getContext().getContextAttributes().antialias ? 4 : 0 }); /* como la pantalla: hay gráficas que preparan cada material otra vez si cambia */ taza.texture.colorSpace = T.SRGBColorSpace; taza.texture.internalFormat = 'RGBA8'; taza.isXRRenderTarget = true; } // isXRRenderTarget: con los mismos materiales que en la pantalla (ver quieta)
    const l = []; sc.traverse((o) => { if (o.frustumCulled) { l.push(o); o.frustumCulled = false; } }); const x = r.autoClear;
    try { r.autoClear = true; r.shadowMap.needsUpdate = true; r.setRenderTarget(taza); r.render(sc, cam); } finally { r.setRenderTarget(null); r.autoClear = x; for (const o of l) o.frustumCulled = true; }
  }

  window.RelicarioNitidez = { calienta, crudo, llena, medidor, quieta, aligera, deCerca, mide };
})();
