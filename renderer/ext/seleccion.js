// Selección con peso: un solo marco que se desliza de un elemento al siguiente (en vez de apagarse en uno y encenderse
// en otro) y el elegido se levanta con su sombra. En las filas, la fila entera llega con inercia: las tarjetas ya están
// en su sitio final y lo que se mueve es la fila, así no se recoloca cada una en cada fotograma.
// Solo en las filas de consolas y juegos, los paneles de Descubrir y Biblioteca; lo demás sigue con su marco de siempre.
// Se quita en Ajustes → «Selección con peso». El aspecto está en seleccion.css.
(function () {
  const B = window.Boxshelf;
  if (!B) return;
  const root = document.documentElement;
  const on = () => { try { return !(B.config.ui && B.config.ui.seleccionPeso === false); } catch (e) { return true; } };
  const usable = () => on() && !root.classList.contains('reduce-motion') && !root.classList.contains('strong-focus');
  const CON_MARCO = '#game-rail .rail-item, #platform-rail .rail-item, .bib-c, .mg-panel';

  const marco = document.createElement('div');
  marco.id = 'marco'; marco.hidden = true;
  document.body.appendChild(marco);

  // Muelle: vuelve a 0 desde donde esté, conservando la velocidad si llega otro empujón a medias.
  const muelle = (k, z) => ({ x: 0, v: 0, paso(dt) { this.v += (-k * this.x - 2 * z * Math.sqrt(k) * this.v) * dt; this.x += this.v * dt; }, quieto() { if (Math.abs(this.x) > 0.15 || Math.abs(this.v) > 4) return false; this.x = this.v = 0; return true; } });
  const FILA = [150, 1], MARCO = [420, 0.82];
  const lados = ['x', 'y', 'w', 'h'].map(() => muelle(...MARCO));
  const filas = ['game-rail', 'platform-rail'].map((id) => ({ el: document.getElementById(id), sel: null, m: muelle(...FILA) }));

  // El rectángulo que rodea el marco: en una carátula, la imagen de verdad y no su hueco.
  function caja(el) {
    const espera = el.querySelector(':scope > .cover.cg-espera:not(.cg-llega) > .cg'); // aún no ha llegado: el hueco con su forma (cargas.js)
    const im = espera || el.matches('.game-card') && el.querySelector('.cover > img.ld:not(.cover-logo)');
    const t = im && !document.body.classList.contains('cover-crop') ? im : el.querySelector(':scope > .cover') || el;
    const r = t.getBoundingClientRect();
    if (r.width < 4) return null;
    return { v: [r.left, r.top, r.width, r.height], radio: (parseFloat(getComputedStyle(t).borderTopLeftRadius) || 0) * (t.offsetWidth ? r.width / t.offsetWidth : 1) };
  }
  function elegido() {
    const el = B.focused;
    if (!usable() || !el || !el.isConnected || !el.matches(CON_MARCO) || !el.closest('.screen.active')) return null;
    return document.getElementById('cvf') || el.classList.contains('cvf-oculta') ? null : el; // la carátula que viaja a la ficha lleva su propio marco
  }

  let actual = null, puesto = null, raf = 0, antes = 0, calma = 0, salto = true;
  // El borde blanco de siempre pasa a ser sombra de golpe: fundiéndose de uno a otra se vería un resplandor blanco.
  function relevo(el, pon) {
    if (root.classList.contains('marco-puesto') === pon) return;
    root.classList.toggle('marco-puesto', pon);
    if (el) el.getAnimations({ subtree: true }).forEach((a) => { if (a.transitionProperty === 'box-shadow') a.finish(); });
  }
  function esconder() { marco.hidden = true; relevo(actual, false); actual = puesto = null; }
  function cuadro(t) {
    raf = 0;
    const dt = Math.min(0.05, Math.max(0.001, (t - antes) / 1000)), n = Math.ceil(dt / 0.006); antes = t;
    let quieto = true;
    for (const f of filas) {
      if (!f.m.x && !f.m.v) continue;
      for (let i = 0; i < n; i++) f.m.paso(dt / n);
      quieto = f.m.quieto() && quieto;
      f.el.style.translate = f.m.x ? `${f.m.x}px 0` : '';
    }
    const el = elegido(), c = el && caja(el);
    if (!c) { esconder(); if (!quieto) pedir(); return; }
    if (el !== actual) {
      // El marco sigue donde estaba y la diferencia la recorre el muelle. Al llegar a otra pantalla aparece ya puesto.
      if (puesto && !salto) lados.forEach((m, i) => { m.x = puesto[i] - c.v[i]; });
      else lados.forEach((m) => { m.x = m.v = 0; });
      actual = el; salto = false;
    }
    for (let i = 0; i < n; i++) lados.forEach((m) => m.paso(dt / n));
    lados.forEach((m) => { quieto = m.quieto() && quieto; });
    const p = c.v.map((v, i) => v + lados[i].x);
    calma = quieto && puesto && p.every((v, i) => Math.abs(v - puesto[i]) < 0.05) ? calma + 1 : 0;
    puesto = p;
    marco.style.transform = `translate(${p[0]}px, ${p[1]}px)`;
    marco.style.width = p[2] + 'px'; marco.style.height = p[3] + 'px';
    marco.style.borderRadius = c.radio + 'px';
    if (marco.hidden) { marco.hidden = false; marco.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' }); }
    relevo(el, true);
    if (calma < 12) pedir(); // ya no se mueve nada: se para hasta el próximo cambio
  }
  function pedir() { if (!raf) raf = requestAnimationFrame(cuadro); }
  function despierta() { if (!raf) antes = performance.now(); calma = 0; pedir(); }

  const enFila = (f) => getComputedStyle(f.el).transformStyle === 'flat' && ((Theme.json || {}).layout || {}).railAxis !== 'y' && f.el.dataset.mode === 'rail';
  // La fila acaba de recolocarse: se la devuelve a donde se veía y el muelle la trae.
  function filaMovida(f) {
    const sel = +f.el.style.getPropertyValue('--sel'), d = f.sel == null ? 0 : sel - f.sel;
    f.sel = sel;
    f.el.classList.toggle('con-peso', usable() && enFila(f));
    if (d && !salto && usable() && enFila(f)) {
      const x = [...f.el.children].map((n) => n.offsetLeft).sort((a, b) => a - b), paso = x.length > 1 ? x[1] - x[0] : 0;
      f.m.x = Math.max(-3 * paso, Math.min(3 * paso, f.m.x + d * paso));
      f.el.style.translate = `${f.m.x}px 0`;
    }
    despierta();
  }
  filas.forEach((f) => new MutationObserver(() => { if (+f.el.style.getPropertyValue('--sel') !== f.sel) filaMovida(f); else if (!f.m.x) despierta(); }).observe(f.el, { attributes: true, attributeFilter: ['style'] }));

  B.on('screen-change', () => {
    salto = true; esconder();
    filas.forEach((f) => { f.m.x = f.m.v = 0; f.el.style.translate = ''; f.sel = null; });
    despierta();
  });
  document.addEventListener('bs-focus', despierta, true);
  document.addEventListener('scroll', despierta, true);
  document.addEventListener('load', (e) => { if (actual && actual.contains(e.target)) despierta(); }, true);
  addEventListener('resize', despierta);
  // Lo que no avisa (un diálogo que se cierra, un cambio de tema): se mira de vez en cuando.
  setInterval(() => { if (!raf && !document.hidden && elegido() !== actual) despierta(); }, 250);

  const pinta = () => root.classList.toggle('seleccion-peso', on());
  B.registerSetting({
    label: 'Selección con peso', section: 'pantalla',
    value: () => (on() ? 'Sí' : 'No'),
    change: () => { B.config.ui = B.config.ui || {}; B.config.ui.seleccionPeso = !on(); pinta(); despierta(); },
  });
  pinta(); B.on('screen-change', pinta); // la configuración puede llegar después de cargar este archivo
})();
