// 1.8.0: estilos de la ficha del juego. Se eligen en Ajustes → «Estilo de la ficha»:
//   Clásica (la de siempre, de serie), Caja física, Scroll de cine, Pestañas laterales y Carrusel de cartas.
// La ficha clásica no se toca: los demás estilos son una clase en <html> (ficha-caja, ficha-cine…) que cambia la
// colocación con CSS (ficha-estilos.css) y unas piezas que se añaden aquí (logo, mandos de la caja, cartas…).
// Las pestañas, LB/RB, el visor, las versiones y la caja 3D son las mismas en todos los estilos.
(function () {
  const B = window.Boxshelf;
  if (!B) return;
  const STYLES = [['clasica', 'Clásica'], ['caja', 'Caja física'], ['cine', 'Scroll de cine'], ['pestanas', 'Pestañas laterales'], ['carrusel', 'Carrusel de cartas']];
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => B.esc(s);
  const cfg = () => { try { return B.config.ui || {}; } catch (e) { return {}; } };
  const cur = () => { const v = cfg().fichaStyle; return STYLES.some((s) => s[0] === v) ? v : 'clasica'; };

  function apply() {
    const r = document.documentElement, st = cur();
    STYLES.forEach(([id]) => r.classList.toggle('ficha-' + id, id === st && id !== 'clasica'));
    let g = null; try { g = B.game; } catch (e) { g = null; }
    if (g) build(g); else clear();
  }
  window.FichaEstilos = { apply, styles: STYLES };

  B.registerSetting({
    label: 'Estilo de la ficha', section: 'pantalla',
    value: () => (STYLES.find((s) => s[0] === cur()) || STYLES[0])[1],
    change: (d) => {
      const i = STYLES.findIndex((s) => s[0] === cur());
      B.config.ui.fichaStyle = STYLES[(i + d + STYLES.length) % STYLES.length][0];
      apply();
    },
  });

  // ---------- Piezas comunes ----------
  const detail = () => $('[data-screen="detail"] .detail');
  function clear() {
    document.querySelectorAll('.fe-x').forEach((el) => el.remove());
    document.body.classList.remove('fe-sharp');
    const d = detail();
    if (d) d.classList.remove('fe-has-logo', 'fe-open', 'fe-hero-cover');
  }
  const artList = (g) => { try { return B.artOf(g) || []; } catch (e) { return []; } };
  const findArt = (g, ...types) => { const l = artList(g); for (const t of types) { const a = l.find((x) => x.type === t); if (a) return a.src; } return ''; };
  // Portada de la versión elegida (la que enseña la caja), si no la del juego.
  const coverNow = (g) => { const im = $('#detail-cover .b3-front img, #detail-cover img.dc-cover'); return (im && im.getAttribute('src')) || g.cover || ''; };

  function addLogo(g, d) {
    const logo = B.logoOf(g);
    if (!logo) return;
    const panel = $('.detail-panel', d);
    const box = document.createElement('div');
    box.className = 'fe-x fe-logo';
    box.innerHTML = `<img src="${esc(logo)}" alt="">`;
    const im = box.querySelector('img');
    im.onload = () => { im.classList.add('ld'); d.classList.add('fe-has-logo'); };
    im.onerror = () => { box.remove(); d.classList.remove('fe-has-logo'); };
    panel.insertBefore(box, panel.firstChild);
  }

  function build(g) {
    clear();
    const st = cur(), d = detail();
    if (st === 'clasica' || !d) return;
    // Margen de la pantalla según el tema, para que el arte pueda llegar hasta el borde.
    const cs = getComputedStyle(d.closest('.screen'));
    ['Top', 'Right', 'Bottom', 'Left'].forEach((k) => d.style.setProperty('--fe-p' + k[0].toLowerCase(), cs['padding' + k]));
    addLogo(g, d);
    if (st === 'caja') buildCaja(g, d);
    if (st === 'cine') buildCine(g, d);
    if (st === 'pestanas') buildPestanas(g, d);
    if (st === 'carrusel') { buildCarrusel(g, d); paintCards(g); }
  }

  // ---------- 2 · Caja física ----------
  // La caja en grande. Frente, Lomo y Trasera la colocan (el stick derecho la sigue girando); «Abrir caja» la aparta
  // y enseña lo que hay dentro: el cartucho o el disco (foto de Skraper «Cartucho / disco»; si no hay, uno dibujado
  // con la pegatina «Carátula del soporte» o la portada), el manual y el mapa.
  const CART = { n64: 'n64', snes: 'snes', sfc: 'sfc', nes: 'nes', famicom: 'fc', gb: 'gb', gbc: 'gb', gba: 'gba', md: 'md', megadrive: 'md',
    nds: 'ds', '3ds': 'ds', switch: 'sw', sms: 'md', gg: 'gb', ngp: 'gb', ws: 'gb', pce: 'gb', vb: 'gb', n3ds: 'ds' };
  const CART_NAME = { n64: 'Cartucho', snes: 'Cartucho', sfc: 'Cartucho', nes: 'Cartucho', fc: 'Cartucho', gb: 'Cartucho', gba: 'Cartucho', md: 'Cartucho', ds: 'Tarjeta', sw: 'Tarjeta' };
  function supportHtml(g) {
    const media = findArt(g, 'media', 'media_scan');
    const label = findArt(g, 'media_label') || coverNow(g);
    const kind = CART[g.platform];
    if (media) return { html: `<img class="fe-real" src="${esc(media)}" alt="">`, name: kind ? CART_NAME[kind] : 'Disco', src: media };
    if (kind) return { html: `<div class="fe-gcart k-${kind}"><div class="fe-lbl" style="background-image:url('${esc(label)}')"></div><i></i></div>`, name: CART_NAME[kind], src: findArt(g, 'media_label') };
    return { html: `<div class="fe-gdisc"><div class="fe-lbl" style="background-image:url('${esc(label)}')"></div><i></i></div>`, name: 'Disco', src: findArt(g, 'media_label') };
  }
  const POSES = { frente: () => ({ y: 0, x: -3 }), lomo: () => ($('#detail-cover .box3d.has-top-spine') ? { y: 0, x: -82 } : { y: 88, x: -3 }), trasera: () => ({ y: 180, x: -3 }) };
  function buildCaja(g, d) {
    const ui = document.createElement('div');
    ui.className = 'fe-x fe-caja';
    const sup = supportHtml(g);
    const man = g.manualPages && g.manualPages.length ? `<img src="${esc(g.manualPages[0])}" alt="">` : g.manualUrl ? `<div class="fe-booklet" style="background-image:url('${esc(coverNow(g))}')"></div>` : '';
    const map = findArt(g, 'map');
    const items = [
      `<figure class="fe-item fe-sup" data-nav data-src="${esc(sup.src || '')}">${sup.html}<figcaption>${esc(sup.name)}${sup.src ? '' : ' <small>(dibujado)</small>'}</figcaption></figure>`,
      man ? `<figure class="fe-item fe-man" data-nav data-manual="1"><div class="fe-man-box">${man}<b>MANUAL</b></div><figcaption>Manual</figcaption></figure>` : '',
      map ? `<figure class="fe-item fe-map" data-nav data-src="${esc(map)}"><img src="${esc(map)}" alt=""><figcaption>Mapa</figcaption></figure>` : '',
    ].join('');
    ui.innerHTML = `<div class="fe-inside">${items}</div>
      <div class="fe-poses">${[['frente', 'Frente'], ['lomo', 'Lomo'], ['trasera', 'Trasera'], ['abrir', 'Abrir caja']].map(([id, l]) => `<button type="button" class="fe-pose" data-nav data-pose="${id}">${l}</button>`).join('')}</div>
      <p class="fe-stick">Gira la caja con el stick derecho</p>`;
    d.appendChild(ui);
    const setOn = (id) => ui.querySelectorAll('.fe-pose').forEach((b) => b.classList.toggle('on', b.dataset.pose === id));
    ui.querySelectorAll('.fe-pose').forEach((b) => (b.onclick = () => {
      const id = b.dataset.pose;
      if (id === 'abrir') {
        const open = !d.classList.contains('fe-open');
        d.classList.toggle('fe-open', open);
        B.boxPose(open ? { y: 38, x: -6 } : null);
        b.textContent = open ? 'Cerrar caja' : 'Abrir caja';
        setOn(open ? 'abrir' : '');
        if (open) { const f = ui.querySelector('.fe-item'); if (f) setTimeout(() => B.focus(f), 380); }
        return;
      }
      d.classList.remove('fe-open'); ui.querySelector('[data-pose="abrir"]').textContent = 'Abrir caja';
      B.boxPose(POSES[id]()); setOn(id);
    }));
    ui.querySelectorAll('.fe-item').forEach((f) => (f.onclick = () => {
      if (f.dataset.manual) { d.classList.remove('fe-open'); B.boxPose(null); setOn(''); ui.querySelector('[data-pose="abrir"]').textContent = 'Abrir caja'; B.setTab('manual'); return; }
      if (f.dataset.src) B.openArt(f.dataset.src);
      else B.toast('Este cartucho está dibujado. Con Skraper («Cartucho / disco») sale la foto de verdad.');
    }));
  }

  // ---------- 3 · Scroll de cine ----------
  // Arriba, el arte a pantalla completa (sin desenfocar) con el logo; las pestañas pasan a ser un índice a la
  // derecha y al bajar con el mando aparece el contenido. Si el juego solo tiene carátula, la carátula va en grande
  // a la derecha y el fondo se queda desenfocado.
  function buildCine(g, d) {
    const art = g.background || findArt(g, 'fanart', 'artwork');
    d.scrollTop = 0;
    document.body.classList.toggle('fe-sharp', !!art);
    if (!art) {
      const c = coverNow(g);
      if (c) {
        const h = document.createElement('div');
        h.className = 'fe-x fe-hero-art';
        h.innerHTML = `<img src="${esc(c)}" alt="">`;
        const im = h.querySelector('img'); im.onload = () => im.classList.add('ld');
        d.insertBefore(h, d.firstChild);
        d.classList.add('fe-hero-cover');
      }
    }
    const sh = document.createElement('div');
    sh.className = 'fe-x fe-shade';
    d.insertBefore(sh, d.firstChild);
  }

  // ---------- 4 · Pestañas laterales ----------
  // Media pantalla de arte fijo a la izquierda (portada y, debajo, miniaturas del resto del arte: al elegir una cambia
  // la grande; A la abre en el visor) y las pestañas en columna junto al contenido.
  const BIG = ['box_front', 'fanart', 'artwork', 'box_back', 'box_full', 'media', 'media_label', 'title_screen', 'screenshot', 'flyer', 'map'];
  function buildPestanas(g, d) {
    const seen = new Set(), list = [];
    const add = (src, type) => { if (src && !seen.has(src) && list.length < 8) { seen.add(src); list.push({ src, type }); } };
    add(coverNow(g), 'box_front');
    const all = artList(g).filter((a) => a.type !== 'video' && a.type !== 'logo');
    for (const t of BIG) all.filter((a) => a.type === t).slice(0, t === 'box_front' ? 1 : 2).forEach((a) => add(a.src, a.type)); // de cada tipo, como mucho 2
    const a = document.createElement('div');
    a.className = 'fe-x fe-art';
    a.innerHTML = `<div class="fe-art-fill"></div><img class="fe-art-big" alt="">
      <div class="fe-thumbs">${list.map((x, i) => `<button type="button" class="fe-thumb" data-nav data-i="${i}" title="${esc(B.artLabel(x.type))}" style="background-image:url('${esc(x.src)}')"></button>`).join('')}</div>`;
    d.insertBefore(a, d.firstChild);
    const big = a.querySelector('.fe-art-big'), fill = a.querySelector('.fe-art-fill');
    const show = (i) => {
      const x = list[i]; if (!x) return;
      big.classList.remove('ld'); big.onload = () => big.classList.add('ld'); big.src = x.src;
      big.classList.toggle('pix', ['screenshot', 'title_screen'].includes(x.type));
      fill.style.backgroundImage = `url("${x.src}")`;
      a.querySelectorAll('.fe-thumb').forEach((t) => t.classList.toggle('on', +t.dataset.i === i));
    };
    a.querySelectorAll('.fe-thumb').forEach((t) => {
      t.addEventListener('bs-focus', () => show(+t.dataset.i));
      t.addEventListener('mouseenter', () => show(+t.dataset.i));
      t.onclick = () => B.openArt(list[+t.dataset.i].src);
    });
    big.onclick = () => { const on = a.querySelector('.fe-thumb.on'); B.openArt(list[on ? +on.dataset.i : 0].src); };
    show(0);
  }

  // ---------- 5 · Carrusel de cartas ----------
  // Cada pestaña es una carta grande en el centro; a los lados asoman las de antes y después, inclinadas. LB/RB pasa
  // de carta (como siempre). En la carta de Info va también la portada.
  const ICON = { info: 'ℹ', arte: '▣', musica: '♪', manual: '▤', papel: '▥', saga: '⑂', curiosidades: '✦', creadores: '☺', estanterias: '▥', diario: '✎', trailer: '▶', personajes: '☻' };
  let lastIdx = -1;
  function buildCarrusel(g, d) {
    const c = document.createElement('div');
    c.className = 'fe-x fe-cards';
    c.innerHTML = ['ll', 'l', 'r', 'rr'].map((p) => `<div class="fe-card fe-${p}"><h3></h3><div class="fe-prev"></div></div>`).join('');
    d.appendChild(c);
    c.querySelectorAll('.fe-card').forEach((el) => (el.onclick = () => { if (el.dataset.tab) B.setTab(el.dataset.tab); }));
    lastIdx = -1;
  }
  function preview(g, id) {
    if (id === 'arte') { const l = artList(g).filter((a) => a.type !== 'video' && a.type !== 'logo').slice(0, 3); return `<div class="fe-pv-art">${l.map((a) => `<i style="background-image:url('${esc(a.src)}')"></i>`).join('')}</div>`; }
    if (id === 'info') return `<p>${esc((g.description || [g.developer, g.year, g.genre].filter(Boolean).join(' · ')).slice(0, 220))}</p>`;
    if (id === 'manual' && g.manualPages && g.manualPages[0]) return `<div class="fe-pv-art"><i style="background-image:url('${esc(g.manualPages[0])}')"></i></div>`;
    return `<div class="fe-pv-ico">${ICON[id] || '◆'}</div>`;
  }
  function paintCards(g) {
    const c = $('.fe-cards');
    if (!c) return;
    const tabs = B.tabsWithLabels(), i = tabs.findIndex((t) => t.id === B.tab), n = tabs.length;
    if (i < 0 || !n) return;
    const at = (k) => tabs[((i + k) % n + n) % n];
    [['ll', -2], ['l', -1], ['r', 1], ['rr', 2]].forEach(([p, k]) => {
      const el = c.querySelector('.fe-' + p), t = at(k);
      el.hidden = n < (Math.abs(k) === 2 ? 5 : 2);
      el.dataset.tab = t.id;
      el.querySelector('h3').textContent = t.label;
      el.querySelector('.fe-prev').innerHTML = preview(g, t.id);
    });
    const body = $('#tab-body');
    if (body) {
      body.classList.remove('fe-from-l', 'fe-from-r');
      if (lastIdx >= 0 && lastIdx !== i) { void body.offsetWidth; body.classList.add((i - lastIdx + n) % n <= n / 2 ? 'fe-from-r' : 'fe-from-l'); }
      body.dataset.feLabel = tabs[i].label;
      if (B.tab === 'info' && !body.querySelector('.fe-info-cover')) {
        const cv = coverNow(g);
        if (cv) { const im = new Image(); im.className = 'fe-info-cover'; im.alt = ''; im.onload = () => im.classList.add('ld'); im.src = cv; body.insertBefore(im, body.firstChild); }
      }
    }
    lastIdx = i;
  }

  // ---------- Eventos ----------
  B.on('game-open', (g) => { apply(); build(g); });
  B.on('tab', (id, g) => {
    if (cur() === 'carrusel') paintCards(g);
    if (cur() === 'cine') { const d = detail(); if (d && id && d.scrollTop < 2 && d.dataset.feTabs) d.scrollTo({ top: innerHeight * 0.42, behavior: 'smooth' }); if (d) d.dataset.feTabs = '1'; }
  });
  B.on('version', (v, g) => { if (cur() === 'pestanas' || cur() === 'caja' || cur() === 'cine') build(g); });
})();
