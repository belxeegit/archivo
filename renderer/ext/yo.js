// relicario 5.9.0 — menú «Mi perfil» (pantalla «yo»): una lista y, detrás, una ilustración a pantalla completa que cambia con
// cada opción (Juanjo eligió esta entre tres). Abajo, lo tuyo de esa opción: portadas de tus juegos o tus avatares.
// 5.10.0 (Juanjo): qué sale a la derecha se elige en Ajustes → «Fondo del menú Mi perfil» (config.ui.yoArte):
//  · mezcla (de serie): tu avatar y tu último logro en las dos primeras; en las demás, la ilustración de su juego.
//  · tuyo: cada opción con lo suyo (avatar, último logro, juego del año, lo último que jugaste…) sobre sus colores.
//  · favoritos: ilustraciones de tus juegos favoritos.   · setup: tu cuarto, como lo dejaste.
//  · cartas (5.9.0): las ilustraciones de las cartas que ya tienes (las que aún no te han tocado no se enseñan); si no hay, el arte del juego.
// Cambia cada día. Mi perfil (profile.js) usa las cartas y, con la distribución «Portada», una ilustración distinta cada vez que entras.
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
  // La ilustración de un juego: la suya (Skraper, ScreenScraper o IGDB) y, si no tiene, la de una carta tuya de ese juego.
  async function ilustraDe(juegos, usadas) {
    const I = window.RelicarioIgdb; let tapa = null;
    for (const x of juegos.slice(0, 6)) {
      if (x.g) {
        const suyas = [x.g.background, ...(x.g.art || []).filter((a) => a.type === 'fanart' || a.type === 'artwork').map((a) => a.src)].filter(Boolean);
        for (const de of [() => suyas, () => (I ? Promise.race([I.ilustraciones(x.g), new Promise((ok) => setTimeout(() => ok([]), 6000))]) : [])]) {
          for (const s of gira([...new Set(await de())], dia()).slice(0, 4)) { if (usadas.has(s)) continue; const im = await mide(s); if (im && im.w >= 1100 && im.w > im.h * 1.25) return im; }
        }
      }
      const a = await arteDe([x], usadas);
      if (a && !a.tapa) return a;
      tapa = tapa || a;
    }
    return tapa;
  }
  // 5.26.1 (Juanjo: «siempre me sale arte d earthbound»): la franja de la distribución «Portada» elegía una al día entre tus 8 primeros
  // juegos, y si casi ninguno tenía ilustración salía siempre la misma. Ahora, otra en cada entrada, entre todo lo que has jugado: primero lo
  // que aún no ha salido (se recuerda al cerrar) y, cuando ya han salido todas, las que hace más que no ves.
  const VISTAS = 'rel-perfil-arte'; let siguiente = null;
  const sinArte = new Set(); // juegos en los que ya se ha mirado y no hay nada que valga
  const baraja = (l) => { const o = l.slice(); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };
  const vistas = () => { try { const v = JSON.parse(localStorage.getItem(VISTAS) || '[]'); return Array.isArray(v) ? v.filter((x) => Array.isArray(x)) : []; } catch (e) { return []; } }; // [juego, imagen], la última al final
  const apunta = (a) => { try { localStorage.setItem(VISTAS, JSON.stringify([...vistas().filter((x) => x[1] !== a.src), [a.id, a.src]].slice(-300))); } catch (e) { /* nada */ } };
  async function otra() {
    const S = window.RelicarioSobres, I = window.RelicarioIgdb, cartas = S && S.mias ? S.mias() : [], v = vistas();
    const orden = new Map(v.map((x, i) => [x[0], i])), img = new Map(v.map((x, i) => [x[1], i]));
    const js = jugados().filter((x) => !sinArte.has(x.id)), ya = js.filter((x) => orden.has(x.id)).sort((a, b) => orden.get(a.id) - orden.get(b.id)), mitad = Math.ceil(ya.length / 2);
    const ancha = (im) => im.w >= 1100 && im.w > im.h * 1.25, alta = (im) => im.h >= 1000;
    // De las imágenes de un juego, una que no haya salido; si han salido todas, la más antigua.
    const una = async (srcs, vale) => {
      const l = baraja([...new Set(srcs.filter(Boolean))]).sort((a, b) => (img.has(a) ? img.get(a) : -1) - (img.has(b) ? img.get(b) : -1));
      for (const s of l) { const im = await mide(s); if (im && vale(im)) return im; }
      return null;
    };
    let pedidos = 0; const t0 = Date.now();
    for (const x of [...baraja(js.filter((y) => !orden.has(y.id))), ...baraja(ya.slice(0, mitad)), ...ya.slice(mitad)]) {
      let im = null, mirado = true;
      const suyas = x.g ? [x.g.background, ...(x.g.art || []).filter((a) => a.type === 'fanart' || a.type === 'artwork').map((a) => a.src)] : [], mias = cartasDe(x.title, cartas).map((c) => c.url);
      im = await una([...suyas, ...mias], ancha);
      if (!im && x.g && I) {
        if (pedidos < 12 && Date.now() - t0 < 12000) { pedidos++; im = await una(await Promise.race([I.ilustraciones(x.g), new Promise((ok) => setTimeout(() => { mirado = false; ok([]); }, 6000))]), ancha); } else mirado = false;
      }
      im = im || await una(mias, alta);
      if (im) return { ...im, id: x.id };
      if (mirado) sinArte.add(x.id);
    }
    return null;
  }
  // «Lo tuyo»: qué es de cada opción. x: el juego, si es un juego.
  const notaDe = (e) => (e.rating ? `${(e.rating / 2).toLocaleString('es')} ★` : '');
  const fecha = (f) => (/^\d{4}-\d\d-\d\d/.test(f || '') ? D.fmtDateLong(String(f).slice(0, 10)) : '');
  function loTuyo(label, valor, l, js) {
    const P = window.Profile, juego = (x, arriba, abajo) => (x ? { x, src: x.cover, pieza: x.cover ? `<img class="yo-tapa" src="${esc(x.cover)}" alt="">` : '', arriba, titulo: x.title, abajo } : null);
    const consola = (p, arriba, abajo) => (p && (p.photo || p.logo) ? { src: p.photo || p.logo, pieza: `<img class="yo-tapa yo-con" src="${esc(p.photo || p.logo)}" alt="">`, arriba, titulo: p.name, abajo } : null);
    const avatar = (id) => { const t = document.createElement('template'); t.innerHTML = P.avatarHtml(id, 'yo-av'); const im = t.content.querySelector('img'); return { src: im ? im.getAttribute('src') || im.dataset.stillOf : '', pieza: t.innerHTML }; };
    if (label === 'Mi perfil' && P) { const av = personaje(); if (av) return { ...avatar(av.id), arriba: '', titulo: av.name, abajo: P.frase(av.id) ? `«${P.frase(av.id)}»` : av.from || '' }; }
    if (label === 'Logros y avatares' && P) {
      const u = P.data.unlocked || {}, a = P.ACHIEVEMENTS.filter((q) => u[q.id]).sort((p, q) => String(u[q.id]).localeCompare(String(u[p.id])))[0];
      const R = window.RelicarioRA, r = R && R.recent ? R.recent(1)[0] : null;
      if (r && (!a || String(r.date) > String(u[a.id]))) return { src: r.badge, pieza: `<img class="yo-ra" src="${esc(r.badge)}" alt="">`, arriba: 'Tu último logro', titulo: r.title, abajo: r.game };
      if (a) return { ...avatar(a.avatar.id), arriba: 'Tu último logro', titulo: a.title, abajo: a.desc };
    }
    if (label === 'Mi año en relicario' && l[0]) return juego(l[0], `Tu juego de ${(/\d{4}/.exec(valor) || [new Date().getFullYear()])[0]}`, notaDe(l[0].e));
    if (label === 'Mi historia' && js.length) { const x = js.reduce((a, b) => (String(b.fechas[0] || '9') < String(a.fechas[0] || '9') ? b : a)); return juego(x, 'El primero de tu diario', fecha(x.fechas[0])); }
    if (label === 'Tu vida jugona' && js.length) {
      const n = new Map(); for (const x of js) if (x.g) n.set(x.g.platform, (n.get(x.g.platform) || 0) + 1);
      const m = [...n].sort((a, b) => b[1] - a[1])[0], c = m && consola(B.platformOf ? B.platformOf({ platform: m[0] }) : (B.library.platforms || []).find((p) => p.id === m[0]), 'Tu consola más jugada', `${m[1]} ${m[1] === 1 ? 'juego' : 'juegos'}`);
      if (c) return c;
    }
    if (label === 'Mi mes' || label === 'Tu vida jugona') return juego(l[0] && label === 'Mi mes' ? l[0] : js[0], 'Lo último que jugaste', js.length ? fecha((l[0] && label === 'Mi mes' ? l[0] : js[0]).ult) : '');
    const f = nota(js)[0]; return f && juego(f, f.e.favorite ? 'Tu favorito' : 'El de mejor nota', notaDe(f.e));
  }
  // De la foto del cuarto se guarda una dirección por sesión: la anterior se suelta al hacer otra.
  let cuartoUrl = '';
  async function cuarto() {
    const S = window.RelicarioSetup, f = S && S.fotoGrande && S.hay() ? await S.fotoGrande().catch(() => null) : null;
    if (!f) return null;
    if (typeof f === 'string') return { src: f, w: 800, h: 450 };
    const vieja = cuartoUrl; cuartoUrl = URL.createObjectURL(f); if (vieja) setTimeout(() => URL.revokeObjectURL(vieja), 5000);
    return { src: cuartoUrl, w: 1600, h: 900 };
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
    if (art && art.pieza != null) {
      const im = new Image(); im.src = art.src || ''; capa.classList.add('tuyo');
      try { await im.decode(); } catch (e) { /* sin imagen: solo el texto */ }
      if (bg._t !== t) return;
      if (im.naturalWidth) capa.append(suave(im));
      const r = document.createElement('div'); r.className = 'yo-r';
      r.innerHTML = `${art.pieza}${art.arriba ? `<small>${esc(art.arriba)}</small>` : ''}<b>${esc(art.titulo)}</b>${art.abajo ? `<span>${esc(art.abajo)}</span>` : ''}`;
      capa.append(r);
    } else if (art) {
      const im = new Image(); im.src = art.src; im.alt = '';
      try { await im.decode(); } catch (e) { return; }
      if (bg._t !== t) return;
      if (art.tapa) capa.classList.add('tapa'); else if (art.w <= art.h * 1.25) capa.classList.add('alto');
      capa.append(suave(im), im);
    }
    bg.classList.toggle('con-tuyo', !!art && art.pieza != null);
    bg.append(capa); void capa.offsetWidth; capa.classList.add('on');
    bg.querySelectorAll('.yo-capa').forEach((c) => { if (c !== capa) { c.classList.remove('on'); setTimeout(() => c.remove(), 650); } });
  }

  const modo = () => { const m = ((B.config && B.config.ui) || {}).yoArte; return ['tuyo', 'favoritos', 'setup', 'cartas'].includes(m) ? m : 'mezcla'; };

  // ---------- Qué lleva cada opción (se calcula al abrir el menú) ----------
  let plan = null; // etiqueta → { arte, tira }
  const personaje = () => { const P = window.Profile; return P && P.data && P.data.avatar ? P.avatarById(P.data.avatar) : null; };
  function prepara() {
    const js = jugados(), usadas = new Set(), out = new Map();
    const sobres = window.RelicarioSobres && RelicarioSobres.ready ? RelicarioSobres.ready().catch(() => {}) : Promise.resolve();
    const m = modo(), favs = nota(js).filter((x) => x.e.favorite), fav = gira(favs.length ? favs.slice(0, 12) : nota(js).slice(0, 8), dia());
    const foto = m === 'setup' ? cuarto() : null; // una para todas
    const yaDe = new Set(m === 'mezcla' ? B.yoItems().map((x) => { const q = x.s.label, v = (() => { try { return x.s.value() || ''; } catch (e) { return ''; } })(); return ['Mi año en relicario', 'Mi mes', 'Mi historia'].includes(q) ? (loTuyo(q, v, deOpcion(q, v, js), js) || {}).x : null; }).filter(Boolean) : []); // los que ya salen en su opción
    let cadena = sobres, turno = 0;
    for (const x of B.yoItems()) {
      const label = x.s.label; let v = ''; try { v = x.s.value() || ''; } catch (e) { /* sin dato */ }
      const l = deOpcion(label, v, js);
      const k = turno++, cartas = () => arteDe(l.length ? l : nota(js), usadas, label === 'Mi perfil' ? personaje() : null);
      const arte = cadena = cadena.then(async () => {
        const saca = async () => {
          if (m === 'cartas') return cartas();
          if (m === 'favoritos') return (fav.length && await ilustraDe(gira(fav, k), usadas)) || cartas();
          if (m === 'setup') { const f = await foto; if (f) return f; } // sin foto del cuarto todavía: la mezcla
          const t = loTuyo(label, v, l, js);
          if (t && (m === 'tuyo' || !t.x && k < 2)) return t;
          return (await ilustraDe((t && t.x && /^Mi /.test(label) ? [...new Set([t.x, ...l, ...nota(js)])] : [...l, ...nota(js)].filter((x) => !yaDe.has(x))), usadas)) || cartas();
        };
        const a = await saca().catch((e) => { console.warn('yo:', e); return null; });
        if (a && a.pieza == null) usadas.add(a.src);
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
  // 5.12.0: con la distribución «Portada», el menú y Mi perfil son una sola pantalla (profile.js).
  const enPortada = () => !!(window.Profile && Profile.portada && Profile.portada());
  function render(el) {
    if (enPortada()) { el.classList.remove('yo-screen'); Profile.pantalla.render(el); return; }
    el.classList.remove('pf-screen', 'pf-portada', 'pf-tarjeta'); el.classList.add('yo-screen');
    plan = prepara(); puesta = '';
    const val = (s) => { try { return s.value() || ''; } catch (e) { return ''; } };
    const items = B.yoItems();
    el.innerHTML = `<div class="yo-bg"></div><div class="yo-l">${items.map((x, i) => `<button type="button" class="yo-o" data-entra data-nav data-yo="${i}"><b data-titulo>${esc(x.s.label)}</b><small>${esc(val(x.s) || x.text)}</small></button>`).join('')}</div><div class="yo-t"></div>`;
    el.querySelectorAll('[data-yo]').forEach((b) => {
      const x = items[+b.dataset.yo];
      b.addEventListener('bs-focus', () => elige(el, x.s.label));
      // Solo si el ratón se mueve de verdad: al crecer la opción elegida, las de abajo pasan solas por debajo de él.
      b.addEventListener('mousemove', (ev) => { if ((ev.movementX || ev.movementY) && B.focused !== b) B.focus(b); });
      b.onclick = async () => { if (window.Theme) Theme.play('accept'); await x.s.accept(); };
    });
  }
  const MODOS = [['mezcla', 'Mezcla'], ['tuyo', 'Cada opción con lo suyo'], ['favoritos', 'Tus favoritos'], ['setup', 'Tu setup'], ['cartas', 'Tus cartas']];
  B.registerSetting({
    label: 'Fondo del menú Mi perfil', section: 'pantalla',
    value: () => MODOS.find((q) => q[0] === modo())[1],
    change: (d) => { const i = MODOS.findIndex((q) => q[0] === modo()); B.config.ui.yoArte = MODOS[(i + (d || 1) + MODOS.length) % MODOS.length][0]; },
  });
  B.registerScreen('yo', {
    crumb: ['Mi perfil'],
    render,
    // Al volver de una de sus pantallas puede haber cambiado algo (nombre, avatar, diario).
    onAction: (a) => enPortada() && Profile.pantalla.onAction(a),
    onShow: (el) => { if (enPortada()) { Profile.pantalla.onShow(el); return; } if (!el.querySelector('.yo-o')) { if (el.classList.contains('pf-screen')) render(el); return; } const i = B.focused && B.focused.dataset ? B.focused.dataset.yo : ''; render(el); const b = el.querySelector(`[data-yo="${i || 0}"]`); if (b) setTimeout(() => B.focus(el.querySelector('.yo-o.focused') || b), 0); },
    get hints() { return enPortada() ? Profile.pantalla.hints : [['A', 'Abrir'], ['Select', 'Cerrar'], ['B', 'Volver']]; },
  });
  window.RelicarioYo = {
    // Las portadas de lo tuyo en una opción del menú, la suya primero.
    cosas(label) {
      const js = jugados(), q = B.yoItems().find((x) => x.s.label === label); let v = ''; try { v = (q && q.s.value()) || ''; } catch (e) { /* sin dato */ }
      const l = deOpcion(label, v, js), t = loTuyo(label, v, l, js);
      return [...new Set([t && t.x, ...(label === 'Mi historia' ? nota(js) : l)].filter((x) => x && x.cover).map((x) => x.cover))];
    },
    // portada: la franja de arriba, con una ilustración distinta cada vez.
    async pinta(bg, portada) {
      const S = window.RelicarioSobres;
      if (S && S.ready) await S.ready().catch(() => {});
      let a = null;
      if (portada) {
        const lista = siguiente; siguiente = null;
        a = await (lista || otra()).catch(() => null);
        if (a && a.id) apunta(a);
        setTimeout(() => { siguiente = siguiente || otra(); siguiente.catch(() => {}); }, 1500); // la próxima, ya buscada: al entrar sale enseguida
      }
      a = a || await arteDe(nota(jugados()), new Set(), personaje()).catch(() => null);
      if (a) pon(bg, a);
    },
  };
})();
