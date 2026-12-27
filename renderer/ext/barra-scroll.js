// 2.15.5 (Juanjo): barrita fina a la derecha de los menús que bajan (Descubrir y el resto), para que se vea
// que hay más contenido abajo. No toca ninguna pantalla: busca en la pantalla abierta las zonas grandes con
// scroll vertical oculto y les pone encima una barrita (position: fixed) que sigue el desplazamiento.
// Las zonas que ya enseñan su propia barra (Noticias) se dejan como están. Se quita en Ajustes → «Barra de scroll».
(function () {
  const B = window.Boxshelf;
  if (!B) return;
  const on = () => { try { return !(B.config.ui && B.config.ui.scrollBar === false); } catch (e) { return true; } };
  const bars = new Map(); // zona con scroll → { el, thumb }
  let idleT = null;

  B.registerSetting({
    label: 'Barra de scroll', section: 'pantalla',
    value: () => (on() ? 'Sí' : 'No'),
    change: () => { B.config.ui = B.config.ui || {}; B.config.ui.scrollBar = !on(); scan(); },
  });

  // ¿Esta zona baja de verdad y su barra está oculta? Solo zonas grandes (no listas pequeñas ni filas horizontales).
  function scrolls(el, vw, vh) {
    if (el.scrollHeight - el.clientHeight < 24) return false;
    if (el.clientHeight < vh * 0.3 || el.clientWidth < vw * 0.2) return false;
    const oy = getComputedStyle(el).overflowY;
    if (oy !== 'auto' && oy !== 'scroll') return false;
    return el.offsetWidth - el.clientWidth - (el.clientLeft * 2) <= 0; // ya tiene barra propia visible
  }

  function scan() {
    const found = new Set();
    if (on()) {
      const vw = innerWidth, vh = innerHeight;
      document.querySelectorAll('.screen.active').forEach((s) => {
        if (s.dataset.screen === 'viewer') return; // el visor de imágenes, a pantalla completa, sin nada encima
        if (scrolls(s, vw, vh)) found.add(s);
        // 4.10.2: lo de dentro de cada elemento que se elige (una carátula, una fila…) no se mira: ahí no hay zonas con
        // scroll, y en las pantallas con miles de ellos mirarlo todo cada segundo y medio daba tirones.
        (function mira(p) {
          for (let el = p.firstElementChild; el; el = el.nextElementSibling) {
            if (el.clientHeight >= vh * 0.3 && scrolls(el, vw, vh)) found.add(el);
            if (el.firstElementChild && !el.hasAttribute('data-nav')) mira(el);
          }
        })(s);
      });
      // Si una zona está dentro de otra que también baja, solo la de dentro (la que se mueve con el mando).
      found.forEach((el) => { found.forEach((o) => { if (o !== el && o.contains(el)) found.delete(o); }); });
    }
    bars.forEach((b, el) => { if (!found.has(el)) { b.el.remove(); bars.delete(el); } });
    found.forEach((el) => {
      if (!bars.has(el)) {
        const bar = document.createElement('div');
        bar.className = 'bscroll';
        bar.innerHTML = '<i></i>';
        document.body.appendChild(bar);
        bars.set(el, { el: bar, thumb: bar.firstChild });
      }
      place(el);
    });
  }

  function place(el) {
    const b = bars.get(el); if (!b) return;
    const r = el.getBoundingClientRect();
    const top = Math.max(r.top, 0) + 10, bottom = Math.min(r.bottom, innerHeight) - 10, h = bottom - top;
    if (h < 60 || r.width <= 0) { b.el.style.display = 'none'; return; }
    b.el.style.display = '';
    b.el.style.top = top + 'px';
    b.el.style.height = h + 'px';
    // 2.15.9 (Juanjo): pegada al borde derecho de la ventana, sin pisar los paneles. Una zona estrecha de la
    // izquierda (la lista de apartados del álbum) la lleva justo por fuera de su borde derecho.
    b.el.style.left = (r.right > innerWidth * 0.6 ? innerWidth - 14 : r.right + 10) + 'px';
    const ratio = el.clientHeight / el.scrollHeight;
    const th = Math.max(28, h * ratio), max = el.scrollHeight - el.clientHeight;
    const y = max > 0 ? (h - th) * (el.scrollTop / max) : 0;
    b.thumb.style.height = th + 'px';
    b.thumb.style.transform = `translateY(${y}px)`;
  }

  let raf = 0;
  const placeAll = () => { raf = 0; bars.forEach((b, el) => place(el)); };
  document.addEventListener('scroll', (e) => {
    const b = bars.get(e.target);
    if (!b) return;
    if (!raf) raf = requestAnimationFrame(placeAll);
    document.body.classList.add('bscroll-moving');
    clearTimeout(idleT);
    idleT = setTimeout(() => document.body.classList.remove('bscroll-moving'), 900);
  }, true);
  addEventListener('resize', () => setTimeout(scan, 60));
  // Al cambiar de pantalla, y de vez en cuando por si una lista se ha llenado después.
  let scanT = null;
  new MutationObserver((ms) => {
    if (!ms.some((m) => m.target.classList && m.target.classList.contains('screen'))) return;
    clearTimeout(scanT); scanT = setTimeout(scan, 80);
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
  setInterval(scan, 1500);
  setTimeout(scan, 500);
})();
