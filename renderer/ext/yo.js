// relicario 5.9.0 — menú «Mi perfil» (pantalla «yo»): una lista y, detrás, una ilustración a pantalla completa que cambia con
// cada opción (Juanjo eligió esta entre tres). Abajo, lo tuyo de esa opción: portadas de tus juegos o tus avatares.
// El arte sale de las cartas que ya tienes (las que aún no te han tocado no se enseñan) de los juegos de esa opción; si no hay
// ninguna, del arte del propio juego. Cambia cada día. Lo usa también Mi perfil (profile.js).
(function () {
  const B = window.Boxshelf, D = window.Diary;
  if (!B || !D || !B.yoItems) return;
  const esc = B.esc;
  const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^the /, '').replace(/, the\b/, '').replace(/[^a-z0-9]/g, '');
  const JUGADO = new Set(['jugado', 'jugando', 'abandonado']);
  const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

  // ---------- Los juegos de cada opción ----------
  // Cada juego con las fechas en que lo jugaste, del último al primero.
  function jugados() {
    const fichas = new Map((B.library.games || []).map((g) => [g.id, g])), out = [];
    for (const [id, e] of Object.entries(D.data.games)) {
      const f = (e.history || []).filter((h) => JUGADO.has(h.status)).map((h) => h.date);
      if (!f.length && JUGADO.has(e.status)) f.push(e.date || '');
      if (!f.length) continue;
      f.sort();
      const g = fichas.get(id) || null;
      out.push({ id, e, g, title: (g && g.title) || e.title || '', fechas: f, ult: f[f.length - 1], cover: D.coverOf(id, e, g || {}) });
    }
    return out.sort((a, b) => String(b.ult).localeCompare(String(a.ult)));
  }
  const nota = (l) => l.slice().sort((a, b) => (b.e.favorite - a.e.favorite) || (b.e.rating || 0) - (a.e.rating || 0));
  function deOpcion(label, valor, js) {
    const en = (pre) => js.filter((x) => x.fechas.some((f) => String(f).startsWith(pre)));
    if (label === 'Mi año en relicario') return nota(en((/\d{4}/.exec(valor) || [new Date().getFullYear()])[0]));
    if (label === 'Mi mes') {
      const m = MES.findIndex((x) => valor.toLowerCase().startsWith(x)), y = (/\d{4}/.exec(valor) || [])[0];
      return m >= 0 && y ? en(`${y}-${String(m + 1).padStart(2, '0')}`) : [];
    }
    if (label === 'Mi historia') return js;
    if (label === 'Tu vida jugona') return js.slice().sort((a, b) => String(a.fechas[0]).localeCompare(String(b.fechas[0])));
    return nota(js); // Mi perfil, Logros y Tarjeta: tus favoritos
  }

  // ---------- El arte ----------
  const medidas = new Map();
  const mide = (src) => {
    if (!medidas.has(src)) medidas.set(src, new Promise((ok) => { const im = new Image(); im.onload = () => ok({ src, w: im.naturalWidth, h: im.naturalHeight }); im.onerror = () => ok(null); im.src = src; }));
    return medidas.get(src);
  };
  const dia = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);
  const gira = (l, n) => (l.length ? [...l.slice(n % l.length), ...l.slice(0, n % l.length)] : l);
  function cartasDe(titulo, cartas) {
    const t = norm(titulo); if (!t) return [];
    return cartas.filter((c) => { const g = norm(c.game); return g && (g === t || (Math.min(g.length, t.length) > 7 && (g.includes(t) || t.includes(g)))); });
  }
  // Una imagen grande para estos juegos, sin repetir las ya usadas. Primero apaisadas; si no hay, la vertical más grande.
  async function arteDe(juegos, usadas, personaje) {
    const S = window.RelicarioSobres, cartas = S && S.mias ? S.mias() : [], d = dia(), cand = [];
    if (personaje && personaje.name) {
      const n = norm(personaje.name);
      if (n.length > 2) cand.push(...gira(cartas.filter((c) => norm(c.title).includes(n) && (!personaje.from || cartasDe(personaje.from, [c]).length)), d));
    }
    const quien = cand.length, porJuego = [];
    for (const x of gira(juegos.slice(0, 6), d)) {
      const cs = gira(cartasDe(x.title, cartas), d), anuncio = (c) => c.key.startsWith('a:'); // los de Arte (anuncios, pósters con letras), los últimos
      porJuego.push([...cs.filter((c) => !anuncio(c)), ...cs.filter(anuncio)].slice(0, 4));
    }
    for (const a of [false, true]) for (let i = 0; i < 4; i++) for (const l of porJuego) if (l[i] && l[i].key.startsWith('a:') === a) cand.push(l[i]);
    const ims = (await Promise.all(cand.slice(0, 18).map((c) => mide(c.url)))).map((im, i) => im && { ...im, p: i < quien });
    const vale = ims.filter((im) => im && im.h >= 600 && !usadas.has(im.src));
    const el = vale.find((im) => im.p) || vale.find((im) => im.w > im.h * 1.25 && im.w >= 1100) || vale.find((im) => im.h >= 1000) || vale[0];
    if (el) return el;
    for (const x of juegos.slice(0, 8)) {
      if (!x.g) continue;
      const b = B.backdropOf(x.g);
      if (!b.src || b.kind !== 'art' || usadas.has(b.src)) continue;
      const im = await mide(b.src);
      if (im && im.w >= 1000) return im;
    }
    // Sin ninguna ilustración grande: la portada entera, sobre sus mismos colores
    for (const x of juegos.slice(0, 12)) if (x.cover && !usadas.has(x.cover)) { const im = await mide(x.cover); if (im) return { ...im, tapa: true }; }
    return null;
  }
  // El mismo dibujo, pequeño y desenfocado una sola vez (no un filtro en cada fotograma).
  function suave(im) {
    const c = document.createElement('canvas'); c.width = 160; c.height = 90;
    const x = c.getContext('2d'), k = Math.max(190 / im.naturalWidth, 120 / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k;
    x.filter = 'blur(7px)'; x.drawImage(im, (160 - w) / 2, (90 - h) / 2, w, h);
    return c;
  }
  async function pon(bg, art) {
    if (!bg) return;
    const t = (bg._t = (bg._t || 0) + 1);
    const capa = document.createElement('div'); capa.className = 'yo-capa';
    if (art) {
      const im = new Image(); im.src = art.src; im.alt = '';
      try { await im.decode(); } catch (e) { return; }
      if (bg._t !== t) return;
      if (art.tapa) capa.classList.add('tapa'); else if (art.w <= art.h * 1.25) capa.classList.add('alto');
      capa.append(suave(im), im);
    }
    bg.append(capa); void capa.offsetWidth; capa.classList.add('on');
    bg.querySelectorAll('.yo-capa').forEach((c) => { if (c !== capa) { c.classList.remove('on'); setTimeout(() => c.remove(), 650); } });
  }

  // ---------- Qué lleva cada opción (se calcula al abrir el menú) ----------
  let plan = null; // etiqueta → { arte, tira }
  const personaje = () => { const P = window.Profile; return P && P.data && P.data.avatar ? P.avatarById(P.data.avatar) : null; };
  function prepara() {
    const js = jugados(), usadas = new Set(), out = new Map();
    const sobres = window.RelicarioSobres && RelicarioSobres.ready ? RelicarioSobres.ready().catch(() => {}) : Promise.resolve();
    let cadena = sobres;
    for (const x of B.yoItems()) {
      const label = x.s.label; let v = ''; try { v = x.s.value() || ''; } catch (e) { /* sin dato */ }
      const l = deOpcion(label, v, js);
      const arte = cadena = cadena.then(async () => {
        const a = await arteDe(l.length ? l : nota(js), usadas, label === 'Mi perfil' ? personaje() : null).catch((e) => { console.warn('yo:', e); return null; });
        if (a) usadas.add(a.src);
        return a;
      });
      out.set(label, { arte, tira: l.filter((y) => y.cover).slice(0, 6) });
    }
    return out;
  }
  function tira(label) {
    const P = window.Profile;
    if (label === 'Logros y avatares' && P) {
      const u = P.data.unlocked || {};
      return P.ACHIEVEMENTS.filter((a) => u[a.id]).sort((a, b) => String(u[b.id]).localeCompare(String(u[a.id]))).slice(0, 6).map((a) => P.avatarHtml(a.avatar.id)).join('');
    }
    return plan.get(label).tira.map((x) => `<img src="${esc(x.cover)}" alt="${esc(x.title)}">`).join('');
  }
  let puesta = '';
  async function elige(el, label) {
    if (puesta === label || !plan || !plan.has(label)) return;
    puesta = label;
    el.querySelector('.yo-t').innerHTML = tira(label);
    const a = await plan.get(label).arte;
    if (puesta === label && el.isConnected) pon(el.querySelector('.yo-bg'), a);
  }
  function render(el) {
    el.classList.add('yo-screen');
    plan = prepara(); puesta = '';
    const val = (s) => { try { return s.value() || ''; } catch (e) { return ''; } };
    const items = B.yoItems();
    el.innerHTML = `<div class="yo-bg"></div><div class="yo-l">${items.map((x, i) => `<button type="button" class="yo-o" data-nav data-yo="${i}"><b>${esc(x.s.label)}</b><small>${esc(val(x.s) || x.text)}</small></button>`).join('')}</div><div class="yo-t"></div>`;
    el.querySelectorAll('[data-yo]').forEach((b) => {
      const x = items[+b.dataset.yo];
      b.addEventListener('bs-focus', () => elige(el, x.s.label));
      // Solo si el ratón se mueve de verdad: al crecer la opción elegida, las de abajo pasan solas por debajo de él.
      b.addEventListener('mousemove', (ev) => { if ((ev.movementX || ev.movementY) && B.focused !== b) B.focus(b); });
      b.onclick = async () => { if (window.Theme) Theme.play('accept'); await x.s.accept(); };
    });
  }
  B.registerScreen('yo', {
    crumb: ['Mi perfil'],
    render,
    // Al volver de una de sus pantallas puede haber cambiado algo (nombre, avatar, diario).
    onShow: (el) => { if (!el.querySelector('.yo-o')) return; const i = B.focused && B.focused.dataset ? B.focused.dataset.yo : ''; render(el); const b = el.querySelector(`[data-yo="${i || 0}"]`); if (b) setTimeout(() => B.focus(el.querySelector('.yo-o.focused') || b), 0); },
    hints: [['A', 'Abrir'], ['Select', 'Cerrar'], ['B', 'Volver']],
  });
  window.RelicarioYo = {
    async pinta(bg) {
      const S = window.RelicarioSobres;
      if (S && S.ready) await S.ready().catch(() => {});
      const a = await arteDe(nota(jugados()), new Set(), personaje()).catch(() => null);
      if (a) pon(bg, a);
    },
  };
})();
