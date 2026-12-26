// Al elegir un juego, su carátula crece desde la fila hasta su sitio en la ficha, y al volver encoge hasta su hueco.
// El logo hace el mismo viaje. Solo con la ficha «Pestañas laterales»; con las demás, el cambio es el de siempre.
// Las dos pantallas no se tocan: se mide dónde está la carátula en cada una y una copia va de un sitio al otro, por
// encima, solo con transform y opacity. Se quita en Ajustes → «La carátula se convierte en ficha».
(function () {
  const B = window.Boxshelf;
  if (!B) return;
  const root = document.documentElement;
  const $ = (s, r = document) => r.querySelector(s);
  const on = () => { try { return !(B.config.ui && B.config.ui.caratulaFicha === false); } catch (e) { return true; } };
  const usable = () => on() && !root.classList.contains('reduce-motion');
  const pestanas = () => root.classList.contains('ficha-pestanas'); // la clase se pone al abrir la primera ficha
  const DUR = 620, EASE = 'cubic-bezier(.3, .05, .1, 1)', OUT = 'cubic-bezier(.2, .8, .2, 1)';

  B.registerSetting({
    label: 'La carátula se convierte en ficha', section: 'pantalla',
    value: () => (on() ? 'Sí' : 'No'),
    change: () => { B.config.ui = B.config.ui || {}; B.config.ui.caratulaFicha = !on(); },
  });

  // Dónde se ve de verdad la imagen: su caja sin el relleno y sin el hueco que deja object-fit: contain.
  function visible(im) {
    if (!im || !im.naturalWidth || !im.offsetWidth) return null;
    const r = im.getBoundingClientRect(), cs = getComputedStyle(im), k = r.width / im.offsetWidth;
    const px = (v) => (parseFloat(v) || 0) * k;
    let x = r.left + px(cs.paddingLeft), y = r.top + px(cs.paddingTop);
    let w = r.width - px(cs.paddingLeft) - px(cs.paddingRight), h = r.height - px(cs.paddingTop) - px(cs.paddingBottom);
    if (cs.objectFit === 'contain') {
      const s = Math.min(w / im.naturalWidth, h / im.naturalHeight), [ox, oy] = cs.objectPosition.split(' ').map((v) => (parseFloat(v) || 0) / 100);
      const nw = im.naturalWidth * s, nh = im.naturalHeight * s;
      x += (w - nw) * ox; y += (h - nh) * oy; w = nw; h = nh;
    }
    if (w < 8 || h < 8 || x > innerWidth || y > innerHeight || x + w < 0 || y + h < 0) return null;
    return { x, y, w, h, radius: px(cs.borderTopLeftRadius) };
  }
  // El mismo cálculo para una imagen que todavía no ha terminado de cargar en su sitio.
  function fitIn(box, nw, nh, { left = false, grow = true } = {}) {
    const s = Math.min(box.w / nw, box.h / nh, grow ? Infinity : 1), w = nw * s, h = nh * s;
    return { x: box.x + (left ? 0 : (box.w - w) / 2), y: box.y + (box.h - h) / 2, w, h, radius: 0 };
  }
  function contentBox(el) {
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el), n = (v) => parseFloat(v) || 0;
    return { x: r.left + n(cs.paddingLeft), y: r.top + n(cs.paddingTop), w: r.width - n(cs.paddingLeft) - n(cs.paddingRight), h: r.height - n(cs.paddingTop) - n(cs.paddingBottom) };
  }
  const coverIn = (scr, src) => {
    const ok = (im) => im.getAttribute('src') === src && im.offsetWidth && im.naturalWidth;
    return [...scr.querySelectorAll('.focused img')].find(ok) || [...scr.querySelectorAll('img')].find(ok) || null;
  };

  let fly = null; // el viaje en marcha
  function stop() {
    if (!fly) return;
    const f = fly; fly = null;
    f.anims.forEach((a) => a.cancel());
    f.hidden.forEach((el) => el.classList.remove('cvf-oculta'));
    f.screens.forEach((el) => el.classList.remove('cvf-sale'));
    f.layer.remove();
  }
  const hide = (el) => { el.classList.add('cvf-oculta'); fly.hidden.add(el); };
  const unhide = (el) => { el.classList.remove('cvf-oculta'); fly.hidden.delete(el); };
  function anim(el, frames, opts) { const a = el.animate(frames, { fill: 'both', easing: OUT, ...opts }); fly.anims.push(a); return a; }

  // Una copia de la imagen, al tamaño del sitio más grande para que no se vea borrosa, que va de «a» hasta «b».
  function traveller(src, a, b, cls, ringFrom, ringTo) {
    const big = a.w >= b.w ? a : b, el = document.createElement('div');
    el.className = cls;
    el.style.width = big.w + 'px'; el.style.height = big.h + 'px';
    const im = document.createElement('img'); im.alt = ''; im.src = src; el.appendChild(im);
    fly.layer.appendChild(el);
    const at = (r) => { const s = r.w / big.w; return { transform: `translate(${r.x}px, ${r.y + (r.h - big.h * s) / 2}px) scale(${s})`, borderRadius: (r.radius || 0) / s + 'px' }; };
    const move = anim(el, [at(a), at(b)], { duration: DUR, easing: EASE });
    if (ringFrom || ringTo) {
      const small = a.w < b.w ? a : b, aro = document.createElement('div');
      aro.className = 'cvf-aro';
      aro.style.boxShadow = `0 0 0 ${innerWidth * .003 * big.w / small.w}px var(--bs-color-accent, #8af)`;
      el.appendChild(aro);
      anim(aro, [{ opacity: ringFrom }, { opacity: ringTo }], { duration: 240, delay: ringTo ? DUR - 240 : 0, easing: 'linear' });
    }
    return { el, move };
  }
  const now = (el, src) => { const r = el.getBoundingClientRect(); return { src, x: r.left, y: r.top, w: r.width, h: r.height, radius: 0 }; };

  // Cuando la copia llega, la imagen de verdad ya está debajo y la copia se desvanece: así no hay salto.
  function land(copy, real, fade) {
    const f = fly;
    return copy.move.finished.then(async () => {
      for (let t = 0; f === fly && t < 40 && !(real.complete && real.naturalWidth); t++) await new Promise((r) => setTimeout(r, 25));
      if (f !== fly) return;
      real.style.transition = 'none'; unhide(real); void real.offsetWidth;
      await anim(copy.el, [{ opacity: 1 }, { opacity: 0 }], { duration: fade, easing: 'linear' }).finished;
      real.style.transition = '';
    });
  }

  function start(from, to) {
    const layer = document.createElement('div');
    layer.id = 'cvf'; document.body.appendChild(layer);
    fly = { layer, anims: [], hidden: new Set(), screens: [from, to] };
    from.classList.add('cvf-sale');
    // La entrada de siempre de la pantalla nueva se da por terminada: la sustituye esta y descolocaría las medidas.
    to.getAnimations({ subtree: true }).forEach((a) => { if (a instanceof CSSAnimation && isFinite(a.effect.getComputedTiming().endTime)) a.finish(); });
  }
  function finish(list) {
    const f = fly;
    Promise.all([...list, ...f.anims.map((a) => a.finished)]).then(() => { if (fly === f) stop(); }).catch(() => {}); // cancelado: ya está recogido
  }
  const panelBits = (det) => [...$('.detail-panel', det).children].filter((el) => !el.hidden && !el.matches('.fe-logo'));
  const railBits = (scr, card) => [...scr.querySelectorAll('.rail-item')].filter((n) => n !== card).sort((a, b) => a.dataset.index - b.dataset.index);

  // ---------- Ida: de la fila a la ficha ----------
  function open(from, src, pic, logo) {
    const det = $('.screen[data-screen="detail"]'), d = $('.detail', det), art = $('.fe-art', det), big = $('.fe-art-big', det);
    if (!big || !det.classList.contains('active')) return;
    d.classList.toggle('fe-narrow', FichaEstilos.narrow(pic.nw, pic.nh)); // la columna ya con su ancho final antes de medir
    start(from, det);
    const vw = innerWidth / 100, card = pic.el && pic.el.closest('.rail-item');
    if (pic.el) hide(card || pic.el);
    const waits = [];

    // Lo de antes se aparta: las demás carátulas hacia la derecha, los textos se apagan.
    const rail = card ? railBits(from, card) : [];
    rail.forEach((n, i) => { const o = getComputedStyle(n).opacity; anim(n, [{ opacity: o, transform: 'none' }, { opacity: 0, transform: `translateX(${5 * vw}px)` }], { duration: 260, delay: Math.min(i, 6) * 14, easing: 'ease-in-out' }); });
    if (card) from.querySelectorAll('.hero, .rail-pos').forEach((n) => anim(n, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'linear' }));
    else anim(from, [{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'linear' });

    hide(big);
    const copy = traveller(src, pic, fitIn(contentBox(big), pic.nw, pic.nh), 'cvf-caja', card ? 1 : 0, 0);
    waits.push(land(copy, big, 180));
    anim(art, [{ opacity: 0 }, { opacity: 1 }], { duration: 480, delay: 60, easing: 'linear' });
    const b3 = $('.fe-3d', art);
    if (b3) anim(b3, [{ opacity: 0, transform: `translateY(${vw}px)` }, { opacity: 1, transform: 'none' }], { duration: 380, delay: 520 });

    const fl = $('.fe-logo', det), fi = fl && $('img', fl);
    if (fi) {
      if (logo && logo.src === fi.getAttribute('src')) {
        if (logo.el) hide(logo.el);
        hide(fi);
        waits.push(land(traveller(logo.src, logo, fitIn(contentBox(fl), logo.nw, logo.nh, { left: true, grow: false }), 'cvf-logo'), fi, 120));
      } else anim(fl, [{ opacity: 0 }, { opacity: 1 }], { duration: 380, delay: 180 });
    }
    panelBits(det).forEach((el, i) => anim(el, [{ opacity: 0, transform: `translateX(${2.2 * vw}px)` }, { opacity: 1, transform: 'none' }], { duration: 460, delay: 200 + i * 55 }));
    finish(waits);
  }

  // ---------- Vuelta: de la ficha a su hueco ----------
  function back(to, pic, logo) {
    const det = $('.screen[data-screen="detail"]'), g = B.game;
    const im = g && to.classList.contains('active') && coverIn(to, g.cover), spot = visible(im);
    if (!spot) return;
    start(det, to);
    const vw = innerWidth / 100, card = im.closest('.rail-item'), waits = [];
    if (pic.el) hide(pic.el);
    panelBits(det).forEach((el) => anim(el, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${1.6 * vw}px)` }], { duration: 200, easing: 'linear' }));
    const art = $('.fe-art', det);
    if (art) anim(art, [{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: 'linear' });

    const hidden = card || im;
    hide(hidden);
    const f = fly, copy = traveller(pic.src, pic, spot, 'cvf-caja', 0, card ? 1 : 0);
    waits.push(land(copy, im, 140));
    copy.move.finished.then(() => { if (fly === f) unhide(hidden); }).catch(() => {});

    if (card) {
      railBits(to, card).forEach((n, i) => { const o = getComputedStyle(n).opacity; anim(n, [{ opacity: 0, transform: `translateX(${5 * vw}px)` }, { opacity: o, transform: 'none' }], { duration: 420, delay: 200 + Math.min(i, 6) * 30 }); });
      to.querySelectorAll('.hero, .rail-pos').forEach((n) => anim(n, [{ opacity: 0 }, { opacity: 1 }], { duration: 320, delay: 200, easing: 'linear' }));
    } else anim(to, [{ opacity: 0 }, { opacity: 1 }], { duration: 320, delay: 120, easing: 'linear' });

    const fl = $('.fe-logo', det);
    const hl = $('.hero.has-logo .hero-logo', to), hs = logo && hl && hl.getAttribute('src') === logo.src && visible(hl);
    if (hs) {
      if (logo.el) hide(logo.el);
      hide(hl);
      waits.push(land(traveller(logo.src, logo, hs, 'cvf-logo'), hl, 120));
    } else if (fl) anim(fl, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'linear' });
    finish(waits);
  }

  // Antes de cada cambio de pantalla se mide lo que hay; cuando la nueva ya está montada, empieza el viaje. Si había
  // otro a medias (entrar y salir muy rápido), el nuevo sale de donde estuviera la copia.
  B.on('screen-change', (from, to, dir) => {
    const mid = fly && { pic: $('.cvf-caja', fly.layer), logo: $('.cvf-logo', fly.layer) };
    const grab = (el) => { if (!el) return null; const im = $('img', el); return { ...now(el, im.getAttribute('src')), nw: im.naturalWidth, nh: im.naturalHeight }; };
    const m = mid && { pic: grab(mid.pic), logo: grab(mid.logo) };
    stop();
    const g = B.game, scr = $('.screen.active');
    if (!usable() || !g || !scr || from === to) return;
    const measure = (im) => { const r = visible(im); return r && { ...r, el: im, src: im.getAttribute('src'), nw: im.naturalWidth, nh: im.naturalHeight }; };
    let pic = null, logo = null, go = null;
    if (to === 'detail' && dir === 'forward' && g.cover) {
      pic = measure(coverIn(scr, g.cover)); logo = measure($('.hero.has-logo .hero-logo', scr));
      go = () => open(scr, g.cover, pic, logo);
    } else if (from === 'detail' && dir === 'back') {
      pic = measure($('.fe-art-big', scr)); logo = measure($('.fe-logo img', scr));
      const dest = document.querySelector(`.screen[data-screen="${to}"]`);
      go = () => back(dest, pic, logo);
    }
    if (m && m.pic && pic && m.pic.src === pic.src) { Object.assign(pic, m.pic); if (logo && m.logo && m.logo.src === logo.src) Object.assign(logo, m.logo); }
    if (pic) queueMicrotask(() => { try { if (pestanas()) go(); } catch (e) { console.error(e); stop(); } });
  });
})();
