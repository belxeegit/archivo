// Al elegir un juego, su carátula crece desde la fila hasta su sitio en la ficha, y al volver encoge hasta su hueco.
// El logo no viaja (a Juanjo se le hacía raro): se apaga en un sitio y aparece ya puesto en el otro. Solo con la ficha «Pestañas laterales»; con las demás, el cambio es el de siempre.
// Las dos pantallas no se tocan: se mide dónde está la carátula en cada una y una copia va de un sitio al otro, por
// encima, solo con transform y opacity. Más abajo, lo mismo con el resto: la tarjeta de una consola (o de un apartado)
// crece hasta ser su pantalla, y el disco de Música hasta el reproductor. Se quita en Ajustes → «Transiciones entre pantallas».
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
    label: 'Transiciones entre pantallas', section: 'pantalla',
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
  function fitIn(box, nw, nh) {
    const s = Math.min(box.w / nw, box.h / nh), w = nw * s, h = nh * s;
    return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h, radius: 0 };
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
    f.screens.forEach((el) => el.classList.remove('cvf-sale', 'cvf-encima'));
    f.layer.remove(); if (f.extra) f.extra.remove();
  }
  const hide = (el) => { el.classList.add('cvf-oculta'); fly.hidden.add(el); };
  const unhide = (el) => { el.classList.remove('cvf-oculta'); fly.hidden.delete(el); };
  function anim(el, frames, opts) { const a = el.animate(frames, { fill: 'both', easing: OUT, ...opts }); fly.anims.push(a); return a; }

  // Un nodo ya puesto en la capa, con el tamaño «big», que va de «a» hasta «b».
  function travel(el, big, a, b) {
    el.style.width = big.w + 'px'; el.style.height = big.h + 'px';
    const at = (r) => { const s = r.w / big.w; return { transform: `translate(${r.x}px, ${r.y + (r.h - big.h * s) / 2}px) scale(${s})`, borderRadius: (r.radius || 0) / s + 'px' }; };
    return anim(el, [at(a), at(b)], { duration: DUR, easing: EASE });
  }
  // Una copia de la imagen, al tamaño del sitio más grande para que no se vea borrosa, que va de «a» hasta «b».
  function traveller(src, a, b, ringFrom, ringTo, cls = 'cvf-caja') {
    const big = a.w >= b.w ? a : b, el = document.createElement('div');
    el.className = cls;
    const im = document.createElement('img'); im.alt = ''; im.src = src; el.appendChild(im);
    fly.layer.appendChild(el);
    const move = travel(el, big, a, b);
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
      for (let t = 0; f === fly && t < 40 && real.tagName === 'IMG' && !(real.complete && real.naturalWidth); t++) await new Promise((r) => setTimeout(r, 25));
      if (f !== fly) return;
      real.style.transition = 'none'; unhide(real); void real.offsetWidth;
      await anim(copy.el, [{ opacity: 1 }, { opacity: 0 }], { duration: fade, easing: 'linear' }).finished;
      real.style.transition = '';
    });
  }

  function start(from, to, under) { // under: la pantalla «to» se pinta por encima de la capa
    const layer = document.createElement('div');
    layer.id = 'cvf'; document.body.appendChild(layer);
    if (under) { layer.className = 'debajo'; to.classList.add('cvf-encima'); }
    fly = { layer, anims: [], hidden: new Set(), screens: [from, to].filter(Boolean) };
    if (from) from.classList.add('cvf-sale');
    // Las entradas de siempre se dan por terminadas en las dos: en la nueva las sustituye esta, y en la que se va
    // volverían a empezar (al mostrarla otra vez) y sus textos y su logo parpadearían.
    fly.screens.forEach((scr) => scr.getAnimations({ subtree: true }).forEach((a) => {
      if (a instanceof CSSAnimation && isFinite(a.effect.getComputedTiming().endTime)) a.finish();
    }));
  }
  function finish(list) {
    const f = fly;
    Promise.all([...list, ...f.anims.map((a) => a.finished)]).then(() => { if (fly === f) stop(); }).catch(() => {}); // cancelado: ya está recogido
  }
  const panelBits = (det) => [...$('.detail-panel', det).children].filter((el) => !el.hidden && !el.matches('.fe-logo'));
  const railBits = (scr, card) => [...scr.querySelectorAll('.rail-item')].filter((n) => n !== card).sort((a, b) => a.dataset.index - b.dataset.index);

  // ---------- Ida: de la fila a la ficha ----------
  function open(from, src, pic) {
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
    const copy = traveller(src, pic, fitIn(contentBox(big), pic.nw, pic.nh), card ? 1 : 0, 0);
    waits.push(land(copy, big, 180));
    anim(art, [{ opacity: 0 }, { opacity: 1 }], { duration: 480, delay: 60, easing: 'linear' });
    const b3 = $('.fe-3d', art);
    if (b3) anim(b3, [{ opacity: 0, transform: `translateY(${vw}px)` }, { opacity: 1, transform: 'none' }], { duration: 380, delay: 520 });

    const fl = $('.fe-logo', det);
    if (fl) anim(fl, [{ opacity: 0 }, { opacity: 1 }], { duration: 420, delay: 240, easing: 'linear' });
    panelBits(det).forEach((el, i) => anim(el, [{ opacity: 0, transform: `translateX(${2.2 * vw}px)` }, { opacity: 1, transform: 'none' }], { duration: 460, delay: 200 + i * 55 }));
    finish(waits);
  }

  // ---------- Vuelta: de la ficha a su hueco ----------
  function back(to, pic) {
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
    const f = fly, copy = traveller(pic.src, pic, spot, 0, card ? 1 : 0);
    waits.push(land(copy, im, 140));
    copy.move.finished.then(() => { if (fly === f) unhide(hidden); }).catch(() => {});

    if (card) {
      railBits(to, card).forEach((n, i) => { const o = getComputedStyle(n).opacity; anim(n, [{ opacity: 0, transform: `translateX(${5 * vw}px)` }, { opacity: o, transform: 'none' }], { duration: 420, delay: 200 + Math.min(i, 6) * 30 }); });
      to.querySelectorAll('.hero, .rail-pos').forEach((n) => anim(n, [{ opacity: 0 }, { opacity: 1 }], { duration: 320, delay: 200, easing: 'linear' }));
    } else anim(to, [{ opacity: 0 }, { opacity: 1 }], { duration: 320, delay: 120, easing: 'linear' });

    const fl = $('.fe-logo', det);
    if (fl) anim(fl, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'linear' });
    finish(waits);
  }

  // ---------- Una tarjeta que se abre en su pantalla (consolas y apartados) ----------
  const CARD = '.bib-c, .platform-card, .mg-panel';
  const cardIn = (scr) => { const c = scr && scr.querySelector('.focused'); return c && c.closest(CARD); };
  const fotos = new Map(); // consola → su foto ya sin fondo, para la vuelta
  function box(el) { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, radius: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0 }; }
  const clip = (r) => `inset(${Math.max(0, r.y)}px ${Math.max(0, innerWidth - r.x - r.w)}px ${Math.max(0, innerHeight - r.y - r.h)}px ${Math.max(0, r.x)}px round ${r.radius || 0}px)`;
  const FULL = 'inset(0px 0px 0px 0px round 0px)';
  function panel(card) {
    const el = document.createElement('div'); el.className = 'cvf-panel';
    el.style.setProperty('--platform-color', getComputedStyle(card).getPropertyValue('--platform-color') || '#2b3148');
    fly.layer.appendChild(el); return el;
  }
  const centro = () => ({ x: innerWidth * .29, y: innerHeight * .16, w: innerWidth * .42, h: innerHeight * .46 });

  // Un apartado: la pantalla nueva se ve ya dentro de la tarjeta mientras crece (y, al volver, mientras encoge).
  function openSection(from, to, card, r) {
    start(from, to, true);
    const el = panel(card), grow = [{ clipPath: clip(r) }, { clipPath: FULL }];
    [el, to].forEach((n) => anim(n, grow, { duration: DUR, easing: EASE }));
    anim(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: 'linear' });
    anim(to, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 90, easing: 'linear' });
    anim(from, [{ opacity: 1 }, { opacity: 0 }], { duration: 300, delay: 120, easing: 'linear' });
    fly.anims.push(el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 360, delay: 360, fill: 'forwards', easing: 'linear' }));
    finish([]);
  }
  function closeSection(from, to, card, r) {
    start(to, from, true); // la que encoge es la de antes y va encima
    from.classList.add('cvf-sale'); to.classList.remove('cvf-sale');
    const el = panel(card), shrink = [{ clipPath: FULL }, { clipPath: clip(r) }];
    [el, from].forEach((n) => anim(n, shrink, { duration: DUR, easing: EASE }));
    anim(from, [{ opacity: 1 }, { opacity: 0 }], { duration: 300, delay: 60, easing: 'linear' });
    anim(to, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 120, easing: 'linear' });
    anim(el, [{ opacity: 0 }, { opacity: .9, offset: .4 }, { opacity: 0 }], { duration: DUR + 60, easing: 'linear' });
    finish([]);
  }
  function openCard(from, to, card, r, p, foto) {
    if (!p) return openSection(from, to, card, r);
    start(from, to);
    const vw = innerWidth / 100, el = panel(card), until = DUR + 280;
    anim(el, [{ clipPath: clip(r) }, { clipPath: FULL }], { duration: DUR, easing: EASE });
    anim(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'linear' });
    anim(from, [{ opacity: 1 }, { opacity: 0 }], { duration: 160, delay: 260, easing: 'linear' });
    const out = (n) => n.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, delay: until, fill: 'forwards', easing: 'linear' });
    fly.anims.push(out(el));
    if (foto) {
      const c = traveller(foto.src, foto, fitIn(centro(), foto.nw, foto.nh), 0, 0, 'cvf-foto');
      hide(foto.el); fly.anims.push(out(c.el));
    }
    if (p.logo) {
      const l = document.createElement('img'); l.className = 'cvf-logo'; l.src = p.logo; l.alt = '';
      if (!foto) l.classList.add('solo');
      const w = document.createElement('div'); w.className = 'cvf-logo-c'; w.appendChild(l); fly.layer.appendChild(w);
      anim(l, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 260, easing: 'linear' });
      fly.anims.push(out(w));
    }
    // La pantalla nueva sale de debajo, con sus carátulas subiendo un poco.
    anim(to, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: until, easing: 'linear' });
    [...to.querySelectorAll('.rail-item')].sort((a, b) => a.dataset.index - b.dataset.index)
      .forEach((n, i) => anim(n, [{ translate: `0 ${4 * vw}px` }, { translate: '0 0' }], { duration: 520, delay: until + 20 + Math.min(i, 8) * 35 }));
    fly.skip = true;
    finish([]);
  }
  function closeCard(from, to, p) {
    const card = cardIn(to);
    if (!card || !card.offsetWidth) return;
    if (!p) return closeSection(from, to, card, box(card));
    start(from, to);
    const r = box(card), el = panel(card), f = fly;
    anim(from, [{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: 'linear' });
    anim(to, [{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: 160, easing: 'linear' });
    anim(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'linear' });
    const move = anim(el, [{ clipPath: FULL }, { clipPath: clip(r) }], { duration: DUR, easing: EASE });
    const foto = fotos.get(p.id), im = foto && $('.bib-f, .platform-photo', card);
    let c = null;
    if (im) {
      const spot = visible(im) || fitIn(contentBox(im), foto.nw, foto.nh);
      c = traveller(foto.src, fitIn(centro(), foto.nw, foto.nh), spot, 0, 0, 'cvf-foto');
      anim(c.el, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'linear' });
      hide(im);
    }
    finish([move.finished.then(async () => {
      if (f !== fly) return;
      await anim(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: 'linear' }).finished;
      if (c && f === fly) { for (let t = 0; f === fly && t < 40 && !im.naturalWidth; t++) await new Promise((o) => setTimeout(o, 25)); }
    })]);
  }

  // ---------- Música: el disco crece hasta el reproductor, y la carátula de un juego hasta su lista ----------
  function disc(target, a, b, atBig) { // la copia es siempre la grande, que es la que tiene más detalle
    const el = atBig.cloneNode(true); el.classList.add('cvf-disco'); el.classList.remove('cvf-oculta');
    el.querySelectorAll('img').forEach((i) => { i.loading = 'eager'; });
    fly.layer.appendChild(el);
    hide(target);
    return land({ el, move: travel(el, a.w > b.w ? a : b, a, b) }, target, 160);
  }
  const rise = (list, delay) => list.forEach((n, i) => anim(n, [{ opacity: 0, transform: `translateY(${innerWidth * .012}px)` }, { opacity: 1, transform: 'none' }], { duration: 420, delay: delay + Math.min(i, 10) * 40 }));
  function openPlayer(from, to, mini, r) {
    start(from, to);
    const f = fly;
    if (mini) hide(mini);
    anim(from, [{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: 'linear' });
    setTimeout(() => { // «Ahora suena» se pinta justo después de mostrarse
      const big = $('.mu-ahora .mu-cov.huge', to);
      if (f !== fly) return;
      if (!big) return stop();
      rise([...$('.mu-ahora-info', to).children], 180);
      finish([disc(big, r, box(big), big)]);
    });
  }
  function closePlayer(from, to, big, r) {
    const mini = $('.mu-player .mu-cov', to);
    if (!mini) return;
    start(from, to);
    hide(big);
    anim(from, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'linear' });
    anim(to, [{ opacity: 0 }, { opacity: 1 }], { duration: 320, delay: 140, easing: 'linear' });
    finish([disc(mini, r, box(mini), big)]);
  }
  // Dentro de Música no se cambia de pantalla: musica.js avisa antes de repintar y, con lo que devuelve esto, después.
  function dentroDeMusica(root) {
    stop();
    const body = usable() && $('.mu-body', root); if (!body) return () => {};
    const src = $('.mu-album-head .mu-cov.big', body) || $('.focused .mu-cov', body); if (!src) return () => {};
    const a = box(src), was = src.cloneNode(true), ghost = body.cloneNode(true), br = body.getBoundingClientRect(), top = body.scrollTop;
    const at = [...body.querySelectorAll('.mu-cov')].indexOf(src);
    return () => {
      const dst = $('.mu-album-head .mu-cov.big', body) || $('.focused .mu-cov', body); if (!dst) return;
      start(null, null);
      ghost.classList.add('cvf-fantasma');
      Object.assign(ghost.style, { left: br.left + 'px', top: br.top + 'px', width: br.width + 'px', height: br.height + 'px' });
      ghost.querySelectorAll('img').forEach((i) => { i.loading = 'eager'; });
      ghost.querySelectorAll('.mu-cov')[at].style.visibility = 'hidden';
      root.appendChild(ghost); ghost.scrollTop = top; fly.extra = ghost;
      const b = box(dst);
      anim(ghost, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'linear' });
      const head = $('.mu-album-head > div', body);
      if (head) rise([...head.children, ...[...body.querySelectorAll('.mu-song')].slice(0, 12)], 160);
      else rise([...body.children], 160);
      finish([disc(dst, a, b, a.w > b.w ? was : dst)]);
    };
  }
  window.Transiciones = { musica: dentroDeMusica };

  // Un botón mientras se ve la consola en grande va directo a la lista.
  // Y solo se abre desde su tarjeta lo que se ha elegido en ella: Ajustes con Start o el perfil con Select, no.
  let elegida = 0; const abiertas = new Set(); // cuándo se eligió algo; pantallas que salieron de una tarjeta
  B.on('action', (a) => {
    elegida = a === 'accept' ? Date.now() : 0;
    if (fly && fly.skip) fly.anims.forEach((n) => n.finish());
    return false;
  });
  document.addEventListener('click', (e) => { if (e.isTrusted) elegida = e.target.closest(CARD) ? Date.now() : 0; }, true);

  // Antes de cada cambio de pantalla se mide lo que hay; cuando la nueva ya está montada, empieza el viaje. Si había
  // otro a medias (entrar y salir muy rápido), el nuevo sale de donde estuviera la copia.
  B.on('screen-change', (from, to, dir) => {
    const el = fly && $('.cvf-caja', fly.layer), im = el && $('img', el);
    const mid = el && { ...now(el, im.getAttribute('src')), nw: im.naturalWidth, nh: im.naturalHeight };
    stop();
    const g = B.game, scr = $('.screen.active');
    if (!usable() || !scr || from === to) return;
    const after = (fn) => queueMicrotask(() => { try { fn(); } catch (e) { console.error(e); stop(); } });
    const dest = document.querySelector(`.screen[data-screen="${to}"]`);
    const measure = (im) => { const r = visible(im); return r && { ...r, el: im, src: im.getAttribute('src'), nw: im.naturalWidth, nh: im.naturalHeight }; };
    let pic = null, go = null;
    if (from === 'musica' && to === 'musica-ahora') { const m = $('.mu-player .mu-cov', scr), r = m && box(m); if (r) after(() => openPlayer(scr, dest, m, r)); return; }
    if (from === 'musica-ahora' && to === 'musica') { const m = $('.mu-cov.huge', scr), r = m && box(m); if (r) after(() => closePlayer(scr, dest, m, r)); return; }
    if (to !== 'detail' && from !== 'detail') {
      const consola = (dir === 'back' ? from : to) === 'games', p = consola ? B.platform : null;
      if (dir === 'back') { if (abiertas.has(from)) after(() => closeCard(scr, dest, p)); return; }
      const card = Date.now() - elegida < 1000 && cardIn(scr);
      abiertas[card ? 'add' : 'delete'](to);
      if (!card) return;
      const r = box(card), im = consola && $('.bib-f, .platform-photo', card), foto = im && measure(im);
      after(() => {
        const q = consola ? B.platform : null, intro = document.getElementById('plat-intro');
        if (q && foto) fotos.set(q.id, foto);
        if (intro) intro.className = ''; // el logo de la consola ya sale en esta
        openCard(scr, dest, card, r, q, foto);
      });
      return;
    }
    if (!g) return;
    if (to === 'detail' && dir === 'forward' && g.cover) {
      pic = measure(coverIn(scr, g.cover));
      go = () => open(scr, g.cover, pic);
    } else if (from === 'detail' && dir === 'back') {
      pic = measure($('.fe-art-big', scr));
      go = () => back(dest, pic);
    }
    if (mid && pic && mid.src === pic.src) Object.assign(pic, mid);
    if (pic) after(() => { if (pestanas()) go(); });
  });
})();
