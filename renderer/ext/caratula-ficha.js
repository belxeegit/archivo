// Al elegir un juego, su carátula crece desde la fila hasta su sitio en la ficha, y al volver encoge hasta su hueco.
// El logo no viaja (a Juanjo se le hacía raro): se apaga en un sitio y aparece ya puesto en el otro. Solo con la ficha «Pestañas laterales»; con las demás, el cambio es el de siempre.
// Las dos pantallas no se tocan: se mide dónde está la carátula en cada una y una copia va de un sitio al otro, por
// encima, solo con transform y opacity. Más abajo, lo mismo en Música: la carátula de un juego crece hasta su lista y el disco
// hasta el reproductor. La consola que crece hasta su lista, no: a Juanjo no le gustó. Se quita en Ajustes → «Transiciones entre pantallas».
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
    f.screens.forEach((el) => el.classList.remove('cvf-sale'));
    if (f.elegida) f.elegida.classList.remove('focused');
    f.layer.remove(); if (f.extra) f.extra.remove();
  }
  const hide = (el) => { el.classList.add('cvf-oculta'); fly.hidden.add(el); };
  const unhide = (el) => { el.classList.remove('cvf-oculta'); fly.hidden.delete(el); };
  function anim(el, frames, opts) { const a = el.animate(frames, { fill: 'both', easing: OUT, ...opts }); fly.anims.push(a); return a; }

  // Un nodo ya puesto en la capa, con el tamaño «big», que va de «a» hasta «b».
  function travel(el, big, a, b, dur = DUR) {
    el.style.width = big.w + 'px'; el.style.height = big.h + 'px';
    const at = (r) => { const s = r.w / big.w; return { transform: `translate(${r.x}px, ${r.y + (r.h - big.h * s) / 2}px) scale(${s})`, borderRadius: (r.radius || 0) / s + 'px' }; };
    return anim(el, [at(a), at(b)], { duration: dur, easing: EASE });
  }
  // Una copia de la imagen, al tamaño del sitio más grande para que no se vea borrosa, que va de «a» hasta «b».
  function traveller(src, a, b, ringFrom, ringTo) {
    const big = a.w >= b.w ? a : b, el = document.createElement('div');
    el.className = 'cvf-caja';
    const im = document.createElement('img'); im.alt = ''; im.src = src; el.appendChild(im);
    fly.layer.appendChild(el);
    const move = travel(el, big, a, b);
    if (ringFrom || ringTo) {
      const small = a.w < b.w ? a : b, aro = document.createElement('div');
      aro.className = 'cvf-aro';
      // El mismo marco que lleva la carátula elegida en la fila, según el acabado (seleccion.css).
      const [ancho, color] = root.classList.contains('acabado-fino') ? [2, '#fff'] : root.classList.contains('acabado-limpio') ? [1, 'rgba(255, 255, 255, .4)'] : [innerWidth * .003, 'var(--bs-color-accent, #7cc4ff)'];
      aro.style.boxShadow = `0 0 0 ${ancho * big.w / small.w}px ${color}`;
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

  function start(from, to) {
    const layer = document.createElement('div');
    layer.id = 'cvf'; document.body.appendChild(layer);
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
    copy.move.finished.then(() => { // de golpe, debajo de la copia: con su fundido de siempre se vería oscurecerse
      if (fly !== f) return;
      hidden.style.transition = 'none'; unhide(hidden); void hidden.offsetWidth; hidden.style.transition = '';
    }).catch(() => {});

    if (card) {
      railBits(to, card).forEach((n, i) => { const o = getComputedStyle(n).opacity; anim(n, [{ opacity: 0, transform: `translateX(${5 * vw}px)` }, { opacity: o, transform: 'none' }], { duration: 420, delay: 200 + Math.min(i, 6) * 30 }); });
      to.querySelectorAll('.hero, .rail-pos').forEach((n) => anim(n, [{ opacity: 0 }, { opacity: 1 }], { duration: 320, delay: 200, easing: 'linear' }));
    } else anim(to, [{ opacity: 0 }, { opacity: 1 }], { duration: 320, delay: 120, easing: 'linear' });

    const fl = $('.fe-logo', det);
    if (fl) anim(fl, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'linear' });
    finish(waits);
  }

  // ---------- Del inicio a lo que se abre desde su menú, y vuelta ----------
  // Como acercarse: el inicio se abre y se apaga mientras las tarjetas de la otra pantalla (las consolas de la Biblioteca,
  // los paneles de un apartado) llegan desde un poco más atrás, en onda a partir de la elegida. Las que no tienen tarjetas
  // llegan enteras. Al volver, al revés. El nombre está escrito en las dos pantallas y va de un sitio al otro: con un fundido se veía doble. «desde» = lo que se veía de la pantalla que se va, si había otro cambio a medias.
  // Lo que abre el menú del inicio. Una consola abierta desde la fila («Consolas en fila») no: ahí se queda el cambio de siempre.
  const delMenu = (s) => ['biblioteca', 'apartado', 'estanteria3d', 'jugar'].includes(s) || (s === 'games' && !!(B.platform && B.platform.games));
  const en3D = (scr) => scr.classList.contains('e3-screen'); // va a sangre: encogida se le verían los bordes
  // 5.12.0 (Juanjo): también en Mi perfil y en lo que se abre desde él. Estas pantallas traen su propio fondo: entra con ellas.
  const propio = (scr) => ['yo', 'perfil', 'logros', 'tarjeta', 'wrapped', 'linea'].includes(scr.dataset.screen);
  function letras(el) { // dónde están las letras, sin el hueco que sobra a la derecha
    const t = document.createRange(); t.selectNodeContents(el);
    const r = t.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, radius: 0 };
  }
  function titulo(from, to) {
    const T = (r) => $('.mg-h1', r) || $('.hero-title', r) || $('.ach-head h1', r), de = fly.elegida && $('[data-titulo]', fly.elegida); // data-titulo: el nombre, en lo elegido en Mi perfil
    const a = de || $('.hero-title', from) || T(from), b = (!de && fly.hacia && $('[data-titulo]', fly.hacia)) || T(to);
    if (!a || !b || a.textContent !== b.textContent) return null;
    const ra = letras(a), rb = letras(b); if (ra.w < 8 || rb.w < 8) return null; // en mosaico no hay título arriba
    const [g, big] = ra.w > rb.w ? [a, ra] : [b, rb], cs = getComputedStyle(g), el = document.createElement('div');
    el.textContent = g.textContent;
    for (const k of ['fontFamily', 'fontSize', 'fontWeight', 'letterSpacing', 'textTransform', 'color', 'textShadow']) el.style[k] = cs[k];
    el.style.whiteSpace = 'nowrap'; el.style.lineHeight = big.h + 'px';
    fly.layer.appendChild(el); hide(a); hide(b);
    return land({ el, move: travel(el, big, ra, rb, 460) }, b, 60);
  }
  function entraMenu(from, to, desde, elegida) {
    start(from, to);
    if (elegida) { elegida.classList.add('focused'); fly.elegida = elegida; } // que no pierda el marco antes de irse
    const t = titulo(from, to), head = $('.bib-head, .mg-head', to), cards = [...to.querySelectorAll('.bib-c, .mg-grid > .mg-panel, [data-entra], .ach-item:nth-child(-n+56)')], sel = cards.find((c) => c.classList.contains('focused')) || cards[0];
    anim(from, [{ opacity: desde, scale: 1 }, { opacity: 0, scale: 1.05 }], { duration: 190, easing: 'cubic-bezier(.4, 0, .8, .7)' });
    if (propio(to)) anim(to, [{ opacity: 0 }, { opacity: 1 }], { duration: 240, delay: 90, easing: 'linear' });
    if (!cards.length) {
      anim(to, [{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: 130, easing: 'linear' });
      if (!en3D(to)) anim(to, [{ scale: .95 }, { scale: 1 }], { duration: 480, delay: 130 });
      return finish(t ? [t] : []);
    }
    if (head) anim(head, [{ opacity: 0 }, { opacity: 1 }], { duration: 240, delay: 160, easing: 'linear' });
    const centro = (el) => [el.offsetLeft + el.offsetWidth / 2, el.offsetTop + el.offsetHeight / 2], [sx, sy] = sel ? centro(sel) : [0, 0];
    cards.forEach((el) => {
      const [x, y] = centro(el), delay = 110 + Math.hypot(x - sx, y - sy) / innerWidth * 120;
      anim(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 220, delay, easing: 'linear' });
      anim(el, [{ scale: .9 }, { scale: 1 }], { duration: 480, delay });
    });
    finish(t ? [t] : []);
  }
  function saleMenu(from, to, desde) {
    start(from, to); fly.hacia = $('.focused', to);
    const t = titulo(from, to);
    anim(from, [{ opacity: desde, scale: 1 }, { opacity: 0, scale: en3D(from) ? 1 : .95 }], { duration: 180, easing: 'cubic-bezier(.4, 0, .8, .7)' });
    anim(to, [{ opacity: 0 }, { opacity: 1 }], { duration: 240, delay: 130, easing: 'linear' });
    anim(to, [{ scale: 1.05 }, { scale: 1 }], { duration: 480, delay: 130 });
    finish(t ? [t] : []);
  }

  // ---------- Música: el disco crece hasta el reproductor, y la carátula de un juego hasta su lista ----------
  function box(el) { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, radius: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0 }; }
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

  // Antes de cada cambio de pantalla se mide lo que hay; cuando la nueva ya está montada, empieza el viaje. Si había
  // otro a medias (entrar y salir muy rápido), el nuevo sale de donde estuviera la copia.
  B.on('screen-change', (from, to, dir) => {
    const el = fly && $('.cvf-caja', fly.layer), im = el && $('img', el);
    const mid = el && { ...now(el, im.getAttribute('src')), nw: im.naturalWidth, nh: im.naturalHeight };
    const g = B.game, scr = $('.screen.active');
    const visto = fly && scr ? +getComputedStyle(scr).opacity * +getComputedStyle($('.bib-c.focused, .mg-panel.focused', scr) || scr).opacity : 1;
    stop();
    if (!usable() || !scr || from === to) return;
    const after = (fn) => queueMicrotask(() => { try { fn(); } catch (e) { console.error(e); stop(); } });
    const dest = document.querySelector(`.screen[data-screen="${to}"]`);
    const measure = (im) => { const r = visible(im); return r && { ...r, el: im, src: im.getAttribute('src'), nw: im.naturalWidth, nh: im.naturalHeight }; };
    let pic = null, go = null;
    if (from === 'musica' && to === 'musica-ahora') { const m = $('.mu-player .mu-cov', scr), r = m && box(m); if (r) after(() => openPlayer(scr, dest, m, r)); return; }
    if (from === 'musica-ahora' && to === 'musica') { const m = $('.mu-cov.huge', scr), r = m && box(m); if (r) after(() => closePlayer(scr, dest, m, r)); return; }
    if (from === 'platforms' && dir === 'forward' && delMenu(to)) { const e = $('.focused', scr); after(() => entraMenu(scr, dest, visto, e)); return; }
    if (to === 'platforms' && dir === 'back' && delMenu(from)) { after(() => saleMenu(scr, dest, visto)); return; }
    if (dir === 'forward' && (to === 'yo' || from === 'yo' || (from === 'perfil' && propio(dest)))) { const e = $('.focused', scr); after(() => entraMenu(scr, dest, visto, e)); return; }
    if (dir === 'back' && (from === 'yo' || to === 'yo' || (to === 'perfil' && propio(scr)))) { after(() => saleMenu(scr, dest, visto)); return; }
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
