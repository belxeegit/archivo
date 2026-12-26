// Cargas sin huecos: mientras llega una carátula se ve su propio color, difuminado y con su forma, y la imagen se enfoca
// encima. La primera vez que se ve una carátula se guarda un retrato minúsculo de ella (4×5 colores y su proporción) en
// usuario/colores.json; antes de tenerlo se usa el color de la consola. Se quita en Ajustes → «Cargas sin huecos».
(function () {
  const B = window.Boxshelf;
  if (!B) return;
  const root = document.documentElement, W = 4, H = 5, TOPE = 6000;
  const on = () => { try { return !(B.config.ui && B.config.ui.cargasColor === false); } catch (e) { return true; } };
  let retratos = {}, guardar = 0;
  B.store.get('colores').then((d) => { retratos = { ...(d || {}), ...retratos }; }).catch(() => {});

  // La clave no lleva la carpeta de datos: si se mueve a otro disco, los retratos siguen valiendo.
  const clave = (src) => { let s = src; try { s = decodeURIComponent(src); } catch (e) { /* tal cual */ } return s.replace(/\\/g, '/').split('/').slice(-3).join('/'); };
  const lienzo = document.createElement('canvas'), x = lienzo.getContext('2d', { willReadFrequently: true });
  function fondo(r) { // los 20 colores, como imagen que el navegador estira y suaviza él solo
    lienzo.width = W; lienzo.height = H;
    const d = x.createImageData(W, H);
    for (let i = 0; i < W * H; i++) { for (let c = 0; c < 3; c++) d.data[i * 4 + c] = parseInt(r.slice(i * 6 + c * 2, i * 6 + c * 2 + 2), 16); d.data[i * 4 + 3] = 255; }
    x.putImageData(d, 0, 0);
    return `url(${lienzo.toDataURL()})`;
  }

  // Los retratos se sacan de uno en uno y cuando no hay nada que hacer. Hace falta otra copia de la imagen, con permiso de lectura.
  const cola = []; let sacando = false;
  async function saca() {
    if (sacando) return; sacando = true;
    while (cola.length) {
      const src = cola.shift(), k = clave(src);
      if (retratos[k]) continue;
      await new Promise((r) => requestIdleCallback(r, { timeout: 3000 }));
      try {
        const im = new Image(); im.crossOrigin = 'anonymous'; im.src = src; await im.decode();
        lienzo.width = W; lienzo.height = H; x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, W, H);
        const d = x.getImageData(0, 0, W, H).data; let s = '';
        for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) s += d[i + c].toString(16).padStart(2, '0');
        retratos[k] = [s, +(im.naturalWidth / im.naturalHeight).toFixed(3)];
        clearTimeout(guardar); guardar = setTimeout(guarda, 4000);
      } catch (e) { /* no se deja leer: se queda con el color de la consola */ }
    }
    sacando = false;
  }
  function guarda() {
    const ks = Object.keys(retratos);
    for (const k of ks.slice(0, Math.max(0, ks.length - TOPE))) delete retratos[k];
    B.store.set('colores', retratos);
  }

  function prepara(im) {
    const cov = im.parentElement, src = im.getAttribute('src');
    if (!src || im.classList.contains('ld') || cov.querySelector(':scope > .cg')) return;
    const r = retratos[clave(src)], capa = document.createElement('i'), hueco = cov.clientWidth / cov.clientHeight || 0.75;
    capa.className = 'cg';
    if (r) {
      // Con la forma de la carátula: apoyada abajo y sin salirse de su hueco, como se verá al llegar.
      capa.style.backgroundImage = fondo(r[0]);
      if (r[1] > hueco) capa.style.top = `${100 - (hueco / r[1]) * 100}%`;
      else capa.style.left = capa.style.right = `${(1 - r[1] / hueco) * 50}%`;
    } else capa.style.background = `linear-gradient(160deg, color-mix(in srgb, ${(B.platform && B.platform.color) || '#3a4568'} 55%, #1a1e2b), #11141f)`;
    cov.prepend(capa); cov.classList.add('cg-espera');
    const t0 = performance.now();
    const fin = () => {
      if (performance.now() - t0 < 80) { capa.remove(); cov.classList.remove('cg-espera'); return; } // estaba en memoria: sin teatro
      cov.classList.add('cg-llega');
      setTimeout(() => { capa.remove(); cov.classList.remove('cg-espera', 'cg-llega'); }, 700);
    };
    im.addEventListener('load', () => { fin(); cola.push(src); saca(); }, { once: true });
    im.addEventListener('error', () => { capa.remove(); cov.classList.remove('cg-espera'); }, { once: true });
  }
  const SEL = '.cover > img:not(.cover-logo):not(.cover-plat)';
  new MutationObserver((ms) => {
    if (!on() || root.classList.contains('reduce-motion')) return;
    for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.matches(SEL)) prepara(n); else n.querySelectorAll(SEL).forEach(prepara); }
  }).observe(document.body, { childList: true, subtree: true });

  B.registerSetting({
    label: 'Cargas sin huecos', section: 'pantalla',
    value: () => (on() ? 'Sí' : 'No'),
    change: () => { B.config.ui = B.config.ui || {}; B.config.ui.cargasColor = !on(); },
  });
})();
