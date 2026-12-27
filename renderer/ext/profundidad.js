// relicario — cartas con profundidad (Juanjo). En algunas cartas suyas el personaje está separado del fondo, y al
// inclinar la carta se mueve cada cosa según lo lejos que está, como si hubiera un mundo dentro.
//  · Las capas ya vienen hechas, en Relicario-datos\cartas\profundidad\<nombre de la carta>\:
//      fondo.webp           el dibujo sin el personaje (con el hueco relleno)
//      capa1.webp, capa2…   lo recortado, de delante a atrás, con transparencia
//      p0.png, p1.png…      lo cerca que está cada punto (blanco = cerca): p0 es la del fondo, p1 la de capa1…
//      datos.json           { capas, foco, fondo }: foco = distancia que no se mueve; fondo = cuánto se mueve lo demás
//  · Sin carpeta, la carta sale como siempre. La imagen de la carta no se toca.
//  · Hay un solo lienzo: se pone en la carta que se está inclinando (ext/sobres.js) y se quita al soltarla.
// Se apaga en Editor de tema → «Cartas: con profundidad».
(() => {
  const api = window.boxshelf || {};
  // ext/sobres.js la relee con el resto de cartas (al arrancar y al entrar en Sobres o en el álbum).
  const listas = new Map(); // nombre simplificado → { url de cada archivo, datos }
  // Solo letras y números sin acentos ni signos: vale aunque el .zip se descomprima con los acentos cambiados.
  const llave = (n) => String(n).normalize('NFC').replace(/\.(jpe?g|png|webp|gif|avif)$/i, '').replace(/[^A-Za-z0-9]/g, '').toLowerCase();
  const lee = async () => {
    const l = api.profundidadList ? await api.profundidadList() : [];
    listas.clear();
    for (const c of l || []) listas.set(llave(c.name), c);
  };
  const activo = () => !(window.Theme && Theme.json && Theme.json.cardDepth === false);
  const de = (k) => (/^[epa]:/.test(k || '') ? listas.get(llave(String(k).slice(2))) : null);

  const VS = `#version 300 es
in vec2 a; out vec2 p; void main() { p = vec2(a.x * .5 + .5, .5 - a.y * .5); gl_Position = vec4(a, 0., 1.); }`;
  // Para cada punto de la carta busca qué punto del dibujo cae ahí tras moverse según su distancia.
  const FS = `#version 300 es
precision highp float;
in vec2 p; out vec4 o;
uniform sampler2D c0, c1, c2, z0, z1, z2;
uniform vec2 mueve, origen, escala; uniform float foco, capas;
vec2 enDibujo(vec2 q) { return origen + q * escala; }
vec2 busca(sampler2D z) { vec2 q = p; for (int i = 0; i < 7; i++) q = mix(q, p - (texture(z, enDibujo(q)).r - foco) * mueve, .8); return enDibujo(q); }
void main() {
  vec3 c = texture(c0, busca(z0), -.6).rgb; vec4 l; // -.6: un punto más nítido, que la carta va inclinada
  if (capas > 1.5) { l = texture(c2, busca(z2), -.6); c = mix(c, l.rgb, l.a); }
  l = texture(c1, busca(z1), -.6); c = mix(c, l.rgb, l.a);
  o = vec4(c, 1.);
}`;
  const NOMBRES = ['c0', 'c1', 'c2', 'z0', 'z1', 'z2'], GUARDA = 4;
  let cv = null, gl = null, U = {}, roto = false;
  const cache = new Map(); // carta → { tex, w, h } (las últimas GUARDA)
  function prepara() {
    if (gl || roto) return !!gl;
    cv = document.createElement('canvas'); cv.className = 'sb-prof';
    gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) { roto = true; return false; }
    // Si la gráfica se reinicia, se vuelve a la imagen normal y la próxima vez se empieza de cero.
    cv.addEventListener('webglcontextlost', () => { cv.remove(); cache.clear(); gl = null; actual = null; }, { once: true });
    const P = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(P, h); }
    gl.linkProgram(P);
    if (!gl.getProgramParameter(P, gl.LINK_STATUS)) { console.warn('profundidad:', gl.getProgramInfoLog(P)); roto = true; gl = null; return false; }
    gl.useProgram(P);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(P, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    U = {}; for (const n of ['mueve', 'origen', 'escala', 'foco', 'capas']) U[n] = gl.getUniformLocation(P, n);
    NOMBRES.forEach((n, i) => gl.uniform1i(gl.getUniformLocation(P, n), i));
    return true;
  }
  const imagen = async (u) => {
    const r = await fetch(u); if (!r.ok) throw new Error('falta ' + u);
    return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  };
  function carga(c) {
    let e = cache.get(c.name);
    if (e) { cache.delete(c.name); cache.set(c.name, e); return e; }
    e = { listo: false, tex: {} }; cache.set(c.name, e);
    const dos = c.capas > 1, u = { c0: c.fondoUrl, c1: c.capaUrls[0], z0: c.pUrls[0], z1: c.pUrls[1], ...(dos ? { c2: c.capaUrls[1], z2: c.pUrls[2] } : {}) };
    const contexto = gl;
    Promise.all(Object.entries(u).map(async ([n, x]) => [n, await imagen(x)])).then((l) => {
      if (gl !== contexto || cache.get(c.name) !== e) { l.forEach(([, b]) => b.close()); return; }
      for (const [n, b] of l) {
        if (n === 'c0') { e.w = b.width; e.h = b.height; }
        const t = e.tex[n] = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + NOMBRES.indexOf(n)); gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, b); gl.generateMipmap(gl.TEXTURE_2D); b.close();
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        const w = n === 'c0' ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE; // lo que asoma más allá del borde del fondo, en espejo
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w);
      }
      e.listo = true;
    }).catch((err) => { e.mal = true; console.warn('profundidad:', c.name, err.message || err); });
    for (const [n, x] of cache) { if (cache.size <= GUARDA) break; Object.values(x.tex).forEach((t) => gl.deleteTexture(t)); cache.delete(n); }
    return e;
  }
  let actual = null, desde = 0;
  function suelta() { if (cv && cv.parentNode) cv.remove(); actual = null; }
  // Cada fotograma, con la carta que se inclina, su clave y sus grados.
  function pinta(el, k, rx, ry, grande) {
    const c = !roto && activo() ? de(k) : null, caja = c && el.querySelector('.sb-fim');
    if (!caja || !prepara()) { suelta(); return; }
    const e = carga(c);
    if (!e.listo) { if (cv.parentNode) suelta(); return; }
    if (cv.parentNode !== caja || actual !== e) { const im = caja.querySelector('img'); if (!im) { suelta(); return; } im.after(cv); actual = e; desde = performance.now(); }
    // Empieza igual que la imagen y coge profundidad poco a poco: no hay salto al elegir la carta.
    const s = Math.min(1, (performance.now() - desde) / 450), f = s * s * (3 - 2 * s);
    const esc = Math.min((window.devicePixelRatio || 1) * 1.5, 2.6), w = Math.round(caja.clientWidth * esc), h = Math.round(caja.clientHeight * esc);
    if (!w || !h) return;
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    NOMBRES.forEach((n, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, e.tex[n] || e.tex[n[0] + '1']); });
    const r = w / h, z = 1 + 0.04 * f; let x = 1, y = 1; // como object-fit: cover, con un pelín de margen
    if (e.w / e.h > r) x = (r * e.h) / e.w; else y = e.w / e.h / r;
    x /= z; y /= z;
    const t = (g) => Math.max(-0.55, Math.min(0.55, Math.tan((g * Math.PI) / 180) * (grande ? 1 : 1.5))) * c.fondo * f; // en pequeño se inclina menos: se nota más
    gl.viewport(0, 0, w, h);
    gl.uniform2f(U.escala, x, y); gl.uniform2f(U.origen, (1 - x) / 2, (1 - y) / 2);
    gl.uniform2f(U.mueve, t(ry), -t(rx) * r); gl.uniform1f(U.foco, c.foco); gl.uniform1f(U.capas, c.capas);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  window.RelicarioProfundidad = { pinta, suelta, tiene: (k) => !!de(k), lee, cuantas: () => listas.size };
})();
