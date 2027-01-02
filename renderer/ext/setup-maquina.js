// relicario 5.23.0 — Eligiendo juego en la recreativa de tu cuarto: detrás de la máquina, la portada del juego y, en cuanto carga, su vídeo.
//  · La máquina se queda donde está y el cuarto se funde: va transparente y detrás, en la página, está el arte del juego.
//  · La ficha es la de Neo Geo por el nombre corto de la ROM; en las demás recreativas, la del juego que se llame igual en otra consola. Sin ficha, se ve tu cuarto.
//  · El vídeo va sin sonido: sigue sonando tu música.
(() => {
  const B = window.Boxshelf; if (!B) return;
  const CAPA = 7, norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ''), vale = (g) => !!(g && g.video && !/youtu\.?be/.test(g.video));
  const portada = (g) => g.cover || ((g.art || []).find((a) => /^(box_front|flyer|title_screen|screenshot)$/.test(a.type)) || {}).src || (g.screenshots || [])[0] || '';
  // Qué ficha es cada juego de la recreativa.
  let titulos = null, lib = null;
  function ficha(j) {
    const l = B.library.games || []; if (j.ficha) { const g = l.find((x) => x.id === j.ficha); if (g) return g; }
    if (lib !== l || !titulos) { lib = l; titulos = new Map(); for (const g of l) if (g.platform !== 'steam') { const k = norm(g.title), a = titulos.get(k); if (!a || (!vale(a) && (vale(g) || (!portada(a) && portada(g))))) titulos.set(k, g); } }
    return titulos.get(norm(j.title)) || null;
  }
  function crea(T) {
    let caja = null, g = null, puesta = null, k = 0, sube = false, espera = 0, maq = null, velo = null;
    const quita = (e) => { if (!e) return; e.classList.remove('on'); const v = e.querySelector('video'); if (v) { clearTimeout(e.t); v.onplaying = v.onerror = null; } setTimeout(() => { if (v) { v.pause(); v.removeAttribute('src'); v.load(); } e.remove(); }, 750); };
    // host: la pantalla; x: la ficha, o null para volver al cuarto.
    function pon(host, x, c) {
      if (x && !(portada(x) || vale(x))) x = null; if (!host || !x) { g = null; sube = false; clearTimeout(espera); return; }
      maq = c; const pie = host.querySelector('.e3-stage'); if (!pie) return; if (!caja || caja.parentNode !== pie) { if (caja) caja.remove(); caja = document.createElement('div'); caja.className = 'e3-fondo'; pie.prepend(caja); puesta = null; }
      if (g === x) return; g = x; clearTimeout(espera); espera = setTimeout(() => muestra(x), puesta ? 120 : 0); // pasando rápido, solo el último
    }
    function muestra(x) {
      if (g !== x || !caja) return; const e = document.createElement('div'), src = portada(x), ya = () => { if (g !== x || puesta === e) return; quita(puesta); puesta = e; e.classList.add('on'); sube = true; }; e.className = 'e3-f'; caja.append(e);
      for (const o of [...caja.children]) if (o !== e && o !== puesta && !o.classList.contains('on')) o.remove();
      const img = new Image(); if (src) { const b = document.createElement('div'); b.className = 'e3-fb'; b.style.backgroundImage = `url("${String(src).replace(/["\\\n]/g, encodeURIComponent)}")`; img.className = 'e3-fp'; img.alt = ''; img.onload = () => { void e.offsetWidth; ya(); }; img.onerror = () => { if (g !== x) return; b.remove(); img.remove(); if (!vale(x)) { quita(puesta); puesta = null; sube = false; } }; e.append(b, img); img.src = src; }
      if (vale(x)) e.t = setTimeout(() => {
        if (g !== x || !e.isConnected) return; const v = document.createElement('video'); Object.assign(v, { muted: true, loop: true, playsInline: true, preload: 'auto' });
        v.onplaying = () => { if (!v.videoWidth) return v.onerror(); ya(); void v.offsetWidth; e.classList.add('video'); }; v.onerror = () => { v.onerror = null; v.remove(); }; e.append(v); v.src = x.video; v.play().catch(() => {});
      }, src ? 500 : 0);
    }
    function cada(dt, quieto) { const a = k; k = quieto ? +sube : Math.max(0, Math.min(1, k + (sube ? dt : -dt) / 0.6)); if (a > 0 && k === 0 && !g) { if (caja) caja.remove(); caja = puesta = null; } }
    // Con el cuarto ya dibujado (o sin él, cuando no queda nada que ver), lo desvanece y vuelve a dibujar la máquina encima.
    function pinta(r, sc, cam, plana) {
      if (!k || !maq || !maq.g) return;
      if (!velo) { const m = new T.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: T.CustomBlending, blendSrc: T.ZeroFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { k: { value: 0 } }, vertexShader: 'void main() { gl_Position = vec4( position.xy, 0., 1. ); }', fragmentShader: 'uniform float k; void main() { gl_FragColor = vec4( 0., 0., 0., k ); }' }), q = new T.Mesh(new T.PlaneGeometry(2, 2), m); q.frustumCulled = false; velo = { sc: new T.Scene(), m }; velo.sc.add(q); }
      if (k < 1) { velo.m.uniforms.k.value = k * k * (3 - 2 * k); r.render(velo.sc, plana); r.clearDepth(); } else { r.setClearColor(0x000000, 0); r.clear(); }
      sc.traverse((o) => { if (o.isLight) o.layers.enable(CAPA); }); maq.g.traverse((o) => o.layers.enable(CAPA)); const antes = cam.layers.mask; cam.layers.set(CAPA); r.shadowMap.needsUpdate = false; try { r.render(sc, cam); } finally { cam.layers.mask = antes; }
    }
    return { pon, cada, pinta, get lleno() { return k >= 1; }, get hay() { return sube; } };
  }
  window.RelicarioMaquina = { ficha, crea };
})();
