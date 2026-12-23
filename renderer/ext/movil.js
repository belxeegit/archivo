// relicario 2.27.0 — sobres y álbum en el móvil (parte de la ventana). Contesta a lo que pide movil.js (proceso principal).
(function () {
  const api = window.boxshelf;
  if (!api || !api.onMovilPide) return; // en la web no hay móvil
  const ANCHO = 720, ALTO = 1008, ANCHO_AVATAR = 400; // la carta es 5:7; se guarda la imagen entera, sin recortar

  // La imagen de una carta en WebP y a tamaño de móvil. De un GIF o un vídeo, un fotograma.
  async function cuadro(url, vid) {
    if (!vid) return createImageBitmap(await (await fetch(url)).blob());
    const v = document.createElement('video');
    v.crossOrigin = 'anonymous'; v.muted = true; v.preload = 'auto';
    try {
      await new Promise((ok, mal) => { v.onloadeddata = ok; v.onerror = () => mal(new Error('vídeo ilegible')); setTimeout(() => mal(new Error('vídeo muy lento')), 15000); v.src = url; });
      const t = Math.min(1, (v.duration || 0) / 3);
      if (t > 0) await new Promise((ok) => { v.onseeked = ok; setTimeout(ok, 4000); v.currentTime = t; });
      return await createImageBitmap(v);
    } finally { v.removeAttribute('src'); v.load(); }
  }
  async function carta({ url, r, vid, ancho }) {
    if (ancho) return caratula(url, ancho);
    const im = await cuadro(url, vid), w = r === 'skin' ? ANCHO_AVATAR : ANCHO, h = r === 'skin' ? ANCHO_AVATAR : ALTO;
    const k = Math.min(1, Math.max(w / im.width, h / im.height));
    const cw = Math.max(1, Math.round(im.width * k)), ch = Math.max(1, Math.round(im.height * k));
    const c = new OffscreenCanvas(cw, ch), x = c.getContext('2d');
    x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, cw, ch); im.close();
    return (await c.convertToBlob({ type: 'image/webp', quality: 0.84 })).arrayBuffer();
  }

  // 3.1.0: la carátula de un reto, entera y con el ancho que se pida.
  async function caratula(url, ancho) {
    const im = await cuadro(url), k = Math.min(1, ancho / im.width), w = Math.max(1, Math.round(im.width * k)), h = Math.max(1, Math.round(im.height * k));
    const c = new OffscreenCanvas(w, h), x = c.getContext('2d');
    x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, w, h); im.close();
    return (await c.convertToBlob({ type: 'image/webp', quality: 0.82 })).arrayBuffer();
  }

  api.onMovilPide(async ({ id, que, datos }) => {
    try {
      if (que === 'carta') return api.movilResponde(id, await carta(datos));
      if (que === 'musica') return api.movilResponde(id, window.MusicaPantalla ? await window.MusicaPantalla.movil() : null); // 3.2.0
      if (que === 'bingo') return api.movilResponde(id, window.RelicarioBingo ? await window.RelicarioBingo.paraMovil(365) : null); // 3.4.0
      if (que === 'fichas') return api.movilResponde(id, window.Diary && window.Boxshelf.library ? window.Diary.movil.fichas() : null); // 3.3.0
      if (que === 'portada') { const u = window.Diary ? window.Diary.movil.portada(datos) : ''; return api.movilResponde(id, u ? await caratula(u, 420) : null); }
      if (que === 'retos') {
        const Z = window.RelicarioQuiz, q = Z ? await Z.retos(365, 12000) : null;
        return api.movilResponde(id, q && { ...q, hl: window.RelicarioHigher ? await window.RelicarioHigher.datos() : [] });
      }
      const M = window.RelicarioSobres && window.RelicarioSobres.movil;
      if (!M) throw new Error('relicario aún está arrancando');
      const hechos = await M.aplicar(datos);
      api.movilResponde(id, { hechos, estado: await M.estado() });
    } catch (e) { api.movilResponde(id, { error: e.message || 'No se pudo' }); }
  });
})();
