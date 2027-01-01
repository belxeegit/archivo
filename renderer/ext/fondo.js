// relicario 5.7.0 — El fondo desenfocado, hecho una sola vez.
// El arte de detrás se mueve despacio todo el rato y la gráfica lo desenfocaba entero en cada fotograma. Ahora se desenfoca una vez, en un
// dibujo aparte con el mismo filtro que diga el tema, y lo que se mueve es ese dibujo: se ve igual y cuesta muy poco.
//  · El filtro cambia con la pantalla y con el tema: se lee del CSS con una capa de prueba que no se ve. Al cambiar, el de siempre hace el fundido y luego se repite el dibujo.
(() => {
  const B = window.Boxshelf, bg = document.querySelector('#bg'); if (!B || !bg) return;
  const capas = [...bg.querySelectorAll('.bg-layer')], sonda = document.createElement('div'); sonda.className = 'bg-layer act'; sonda.style.cssText = 'display:none;transition:none'; bg.append(sonda);
  const puesto = new WeakMap(), hechos = new Map(), TOPE = 6; let espera = 0, turno = 0; // capa → lo que lleva { url, f, kind, cv }; los últimos dibujos, por si vuelves
  const filtro = (kind) => { if (sonda.dataset.kind !== kind) sonda.dataset.kind = kind; return getComputedStyle(sonda).filter; };
  const radio = (f) => { const m = /blur\(([\d.]+)px\)/.exec(f); return m ? +m[1] : 0; };

  async function cuece(url, kind, vez = 0) {
    try {
      const f = filtro(kind), R = radio(f), W = bg.clientWidth && capas[0].offsetWidth, H = capas[0].offsetHeight; if (!(R >= 2) || !W || !H) return null;
      const clave = [url, f, W, H].join('|'), ya = hechos.get(clave); if (ya) { hechos.delete(clave); hechos.set(clave, ya); return ya; }
      const im = new Image(); im.src = url;
      if (await Promise.race([im.decode(), new Promise((si) => setTimeout(si, 700, 'tarde'))]) === 'tarde') { clearTimeout(espera); espera = setTimeout(repite, 2500); return null; } // no se hace esperar al fondo: va como siempre y luego se repite
      if (!im.naturalWidth) return null; if (filtro(kind) !== f || capas[0].offsetWidth !== W || capas[0].offsetHeight !== H) return vez < 3 ? cuece(url, kind, vez + 1) : null; // ha cambiado el tema o la ventana mientras llegaba
      // Tan borroso como va a quedar, no hacen falta más puntos que estos.
      const k = Math.min(window.devicePixelRatio || 1, 5 / R), w = Math.ceil(W * k), h = Math.ceil(H * k), a = document.createElement('canvas'), cv = document.createElement('canvas'); a.width = cv.width = w; a.height = cv.height = h;
      const e = Math.max(w / im.naturalWidth, h / im.naturalHeight), x = a.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, (w - im.naturalWidth * e) / 2, (h - im.naturalHeight * e) / 2, im.naturalWidth * e, im.naturalHeight * e); // «cover», centrado
      const y = cv.getContext('2d'); y.filter = f.replace(/blur\([\d.]+px\)/, `blur(${(R * k).toFixed(3)}px)`); y.drawImage(a, 0, 0); cv.className = 'bg-hecho';
      const o = { url, kind, f, cv, clave, W, H }; hechos.set(clave, o); for (const c of hechos.keys()) { if (hechos.size <= TOPE) break; hechos.delete(c); } return o;
    } catch (e) { return null; } // sin imagen o sin permiso: como siempre
  }
  // Deja la capa con ese dibujo (o sin ninguno). Solo el fundido de opacidad sigue como estaba; el filtro no se anima.
  function pon(capa, o) {
    const antes = puesto.get(capa); if (antes === o) return;
    if (o && o.cv.parentNode && o.cv.parentNode !== capa) { const c = document.createElement('canvas'); c.width = o.cv.width; c.height = o.cv.height; c.className = 'bg-hecho'; c.getContext('2d').drawImage(o.cv, 0, 0); o = { ...o, cv: c }; } // la otra capa aún se está yendo con el suyo
    if (antes && antes.cv.parentNode === capa) antes.cv.remove(); capa.style.transitionProperty = 'opacity';
    if (o) { puesto.set(capa, o); capa.append(o.cv); capa.classList.add('hecha'); } else { puesto.delete(capa); capa.classList.remove('hecha'); }
  }
  const acaba = (capa) => { void capa.offsetWidth; capa.style.transitionProperty = ''; };

  // Cambia la pantalla, el tema o el tamaño de la ventana.
  function revisa() {
    for (const capa of capas) { const o = puesto.get(capa); if (!o) continue; const f = filtro(o.kind); if (f === o.f && capa.offsetWidth === o.W && capa.offsetHeight === o.H) continue; pon(capa, null); capa.style.filter = o.f; acaba(capa); capa.style.filter = ''; } // desde el de antes, el fundido de siempre
    clearTimeout(espera); espera = setTimeout(repite, 950);
  }
  async function repite() {
    const mio = ++turno, capa = capas.find((c) => c.classList.contains('act')); if (!capa || capa.classList.contains('is-color') || puesto.get(capa)) return;
    const art = capa.style.getPropertyValue('--art'), m = /^url\("(.*)"\)$/.exec(art.trim()); if (!m) return; const o = await cuece(m[1], capa.dataset.kind);
    if (!o || mio !== turno || puesto.get(capa) || capa.style.getPropertyValue('--art') !== art || filtro(o.kind) !== o.f) return; pon(capa, o); acaba(capa);
  }
  new MutationObserver(revisa).observe(document.body, { attributes: true, attributeFilter: ['data-screen', 'class'] });
  new MutationObserver(revisa).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style'] });
  addEventListener('resize', revisa); window.RelicarioFondo = { cuece, pon, acaba, _t: { puesto, hechos, revisa, repite, capas } };
})();
