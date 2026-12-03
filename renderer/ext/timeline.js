// boxshelf — Línea del tiempo de tu vida jugona.
// Carátulas grandes en fila, mes a mes (antiguo a la izquierda, ahora a la derecha). El juego elegido
// llena el fondo con su arte (fanart, capturas…) que va rotando, y abajo se cuenta qué pasó.
// Datos: los del diario (window.Diary). Se abre desde Ajustes y desde Mi perfil.
(() => {
  const B = window.Boxshelf, D = window.Diary;
  if (!B || !D) return;
  const esc = (s) => B.esc(s);
  const EVT = { jugado: ['✓', 'Terminado'], jugando: ['▶', 'Empezado'], abandonado: ['✕', 'Abandonado'], pendiente: ['◷', 'Pendiente'], comment: ['✎', 'Comentario'] };
  const mkey = (d) => String(d).slice(0, 7); // 2026-11
  const monthIndex = (k) => +k.slice(0, 4) * 12 + (+k.slice(5, 7) - 1);
  const keyOf = (i) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
  const ROTATE_MS = 7000;

  // Agrupa todo lo que pasó por mes y, dentro del mes, por juego.
  function build() {
    const games = new Map((B.library.games || []).map((g) => [g.id, g]));
    const months = new Map();
    const add = (id, e, date, ev) => {
      if (!date || !/^\d{4}-\d{2}/.test(date)) return null;
      const k = mkey(date);
      if (!months.has(k)) months.set(k, new Map());
      const m = months.get(k);
      if (!m.has(id)) {
        const g = games.get(id) || {};
        m.set(id, { id, e, g, title: g.title || e.title || id, cover: D.coverOf(id, e, g), hero: D.heroOf(id, e), platform: g.platform || e.platform || '', events: [], comments: [], last: '' });
      }
      const x = m.get(id);
      x.events.push({ ev, date });
      if (date > x.last) x.last = date;
      return x;
    };
    for (const [id, e] of Object.entries(D.data.games)) {
      const hist = e.history && e.history.length ? e.history : e.status && e.date ? [{ status: e.status, date: e.date }] : [];
      for (const h of hist) if (EVT[h.status]) add(id, e, h.date, h.status);
      for (const c of e.comments || []) { const x = add(id, e, c.date, 'comment'); if (x) x.comments.push(c); }
    }
    const keys = [...months.keys()].sort();
    if (!keys.length) return [];
    // Del primer mes al actual; los huecos sin nada se juntan en un solo marcador.
    const out = [], first = monthIndex(keys[0]), last = Math.max(monthIndex(keys[keys.length - 1]), monthIndex(mkey(D.today())));
    let gap = 0;
    for (let i = first; i <= last; i++) {
      const k = keyOf(i), m = months.get(k);
      if (!m) { gap++; continue; }
      if (gap) { out.push({ gap }); gap = 0; }
      out.push({ key: k, y: +k.slice(0, 4), m: +k.slice(5, 7) - 1, items: [...m.values()].sort((a, b) => a.last.localeCompare(b.last)) });
    }
    if (gap) out.push({ gap, now: true });
    return out;
  }

  // Todo el arte que tenga el juego, del más vistoso al menos; la carátula como último recurso.
  function artOf(x) {
    const g = x.g || {}, out = [];
    if (g.background) out.push(g.background);
    for (const t of ['fanart', 'artwork', 'screenshot', 'title_screen']) for (const a of g.art || []) if (a.type === t && a.src) out.push(a.src);
    for (const s of g.screenshots || []) out.push(s);
    if (x.hero) out.push(x.hero);
    const uniq = [...new Set(out)];
    return uniq.length ? { list: uniq, kind: 'art' } : { list: x.cover ? [x.cover] : [], kind: 'cover' };
  }
  const logoOf = (g) => (g && (g.logo || ((g.art || []).find((a) => a.type === 'logo') || {}).src)) || '';
  const platName = (id) => { const p = (B.library.platforms || []).find((x) => x.id === id); return p ? p.name : id === 'pc' ? 'PC' : ''; };

  let el = null, items = [], bgTimer = 0, bgList = [], bgIdx = 0, bgKey = '', bgFlip = 0;

  // ---------- Fondo: dos capas que se funden; el arte del juego elegido va rotando ----------
  async function showBg(src, kind) {
    const layers = el && el.querySelectorAll('.tl-bg-layer');
    if (!layers || !layers.length) return;
    if (src) {
      const im = new Image(); im.src = src;
      const ok = await Promise.race([im.decode().then(() => true, () => false), new Promise((r) => setTimeout(() => r(true), 900))]);
      if (!ok) return; // no existe (p. ej. un juego de Steam sin arte grande): se queda el fondo anterior
    }
    bgFlip ^= 1;
    const l = layers[bgFlip];
    l.style.backgroundImage = src ? `url("${src}")` : 'none';
    l.dataset.kind = kind;
    l.classList.remove('on'); void l.offsetWidth; l.classList.add('on');
    layers[bgFlip ^ 1].classList.remove('on');
  }
  function setBgFor(x) {
    clearInterval(bgTimer);
    const a = artOf(x);
    if (bgKey === x.id) return;
    if (!a.list.length) return; // sin arte: se queda el fondo anterior
    bgKey = x.id; bgList = a.list; bgIdx = 0;
    showBg(bgList[0], a.kind);
    if (bgList.length > 1) bgTimer = setInterval(() => { if (!el || !el.isConnected || B.screen !== 'linea') return clearInterval(bgTimer); bgIdx = (bgIdx + 1) % bgList.length; showBg(bgList[bgIdx], a.kind); }, ROTATE_MS);
  }

  // ---------- Panel de abajo: qué pasó con el juego elegido ----------
  function detail(x) {
    const box = el.querySelector('.tl-detail');
    if (!box) return;
    const ev = x.events.slice().sort((a, b) => a.date.localeCompare(b.date));
    const c = x.comments[x.comments.length - 1];
    const logo = logoOf(x.g);
    const mm = D.MONTHS[+x.last.slice(5, 7) - 1];
    box.innerHTML = `<div class="tl-d-in">
      <span class="tl-d-kicker">${esc([platName(x.platform), x.g.year, `${mm} de ${x.last.slice(0, 4)}`].filter(Boolean).join(' · '))}${x.e.verified ? ' · <b class="tl-d-ver">⚡ Detectado</b>' : ''}</span>
      ${logo ? `<img class="tl-d-logo" src="${esc(logo)}" alt="${esc(x.title)}">` : `<h2 class="tl-d-title">${esc(x.title)}</h2>`}
      <div class="tl-d-row">
        ${ev.map((v) => `<span class="tl-ev tl-ev-${v.ev}"><i>${EVT[v.ev][0]}</i>${EVT[v.ev][1]} el ${+v.date.slice(8, 10)}</span>`).join('')}
        ${x.e.rating ? D.stars(x.e.rating, 'tl-d-stars') : ''}${x.e.favorite ? '<span class="tl-d-fav">♥ Favorito</span>' : ''}
      </div>
      ${c ? `<q class="tl-d-quote">${esc(c.text)}</q>` : ''}
    </div>`;
  }

  function onFocus(n) {
    const x = items[+n.dataset.i];
    if (!x) return;
    // Centra la carátula elegida (un poco a la izquierda, para ver lo que viene).
    const track = el.querySelector('.tl-track');
    const tr = track.getBoundingClientRect(), r = n.getBoundingClientRect();
    track.scrollTo({ left: Math.max(0, track.scrollLeft + (r.left + r.width / 2) - tr.left - track.clientWidth * 0.4), behavior: 'smooth' });
    el.querySelectorAll('.tl-month.cur').forEach((m) => m.classList.remove('cur'));
    n.closest('.tl-month').classList.add('cur');
    const y = el.querySelector('.tl-yearmark');
    if (y && y.textContent !== x.last.slice(0, 4)) { y.textContent = x.last.slice(0, 4); y.classList.remove('pop'); void y.offsetWidth; y.classList.add('pop'); }
    detail(x);
    setBgFor(x);
  }

  function render(root) {
    el = root; bgKey = ''; items = [];
    root.classList.add('tl-screen');
    const tl = build();
    const nMonths = tl.filter((x) => x.key).length;
    const nGames = new Set(tl.flatMap((x) => (x.items || []).map((i) => i.id))).size;
    let prevY = null;
    const track = tl.map((x) => {
      if (x.gap) return `<div class="tl-gap"><span>${x.now ? 'hasta hoy<br>' : ''}${x.gap} ${x.gap === 1 ? 'mes' : 'meses'}<br>sin jugar</span></div>`;
      const newYear = x.y !== prevY; prevY = x.y;
      return `<section class="tl-month ${newYear ? 'new-year' : ''}" data-key="${x.key}">
        <h3><b>${D.MONTHS[x.m]}</b>${newYear ? `<small>${x.y}</small>` : ''}</h3>
        <div class="tl-covers">${x.items.map((it) => { const i = items.push(it) - 1; return `
          <button type="button" class="tl-card" data-nav data-i="${i}" style="--i:${Math.min(i, 24)}">
            ${D.coverInner(it)}
            <span class="tl-marks">${it.e.verified ? '<i class="tl-ver">⚡</i>' : ''}${it.e.favorite ? '<i class="tl-fav">♥</i>' : ''}</span>
            <span class="tl-ev-dot tl-ev-${it.events.slice().sort((a, b) => b.date.localeCompare(a.date))[0].ev}">${EVT[it.events.slice().sort((a, b) => b.date.localeCompare(a.date))[0].ev][0]}</span>
          </button>`; }).join('')}</div>
        <div class="tl-rail"><i></i></div>
      </section>`;
    }).join('');
    root.innerHTML = `<div class="tl-bg"><div class="tl-bg-layer"></div><div class="tl-bg-layer"></div><div class="tl-bg-shade"></div></div>
      <div class="tl">
        <header class="tl-head"><h1>Tu vida jugona</h1>
          <span>${nMonths ? `${nGames} ${nGames === 1 ? 'juego' : 'juegos'} · ${nMonths} ${nMonths === 1 ? 'mes' : 'meses'} con actividad` : ''}</span>
          <b class="tl-yearmark"></b></header>
        ${tl.length ? `<div class="tl-track">${track}<div class="tl-end"></div></div><div class="tl-detail"></div>`
          : '<p class="empty tl-empty">Aquí irá tu historia: cada juego que marques o que se detecte, mes a mes. Marca tu primer juego con X en la fila de juegos.</p>'}
      </div>`;
    root.querySelectorAll('.tl-card').forEach((n) => {
      n.onclick = () => openGame(items[+n.dataset.i].id);
      n.addEventListener('bs-focus', () => onFocus(n));
    });
    // Empieza en lo más reciente.
    const cards = root.querySelectorAll('.tl-card');
    if (cards.length) setTimeout(() => { B.focus(cards[cards.length - 1]); }, 30);
  }
  function openGame(id) {
    const g = (B.library.games || []).find((x) => x.id === id);
    if (g && B.openGame) { clearInterval(bgTimer); B.openGame(g); return; }
    D.toast(g ? 'Abre la ficha desde la biblioteca' : 'Este juego no está en la biblioteca');
  }
  // LT/RT: salta al año anterior / siguiente.
  function jumpYear(d) {
    const f = B.focused, months = [...el.querySelectorAll('.tl-month')];
    if (!months.length) return;
    const curY = f && f.closest('.tl-month') ? +f.closest('.tl-month').dataset.key.slice(0, 4) : null;
    const years = [...new Set(months.map((m) => +m.dataset.key.slice(0, 4)))];
    const ty = years[Math.max(0, Math.min(years.length - 1, years.indexOf(curY) + d))];
    const target = el.querySelector(`.tl-month[data-key^="${ty}-"] .tl-card`);
    if (target && target !== f) { B.focus(target); if (window.Theme) Theme.play('move'); }
  }

  B.registerScreen('linea', {
    render,
    onAction(a) {
      if (a === 'pagePrev' || a === 'pageNext') { jumpYear(a === 'pagePrev' ? -1 : 1); return true; }
      if (a === 'up' || a === 'down') return true;
      if (a === 'back') clearInterval(bgTimer);
      return false;
    },
    get hints() { return [['◀ ▶', 'Moverse'], ['LT RT', 'Año'], ['A', 'Abrir ficha'], ['B', 'Volver']]; },
    crumb: ['Mi perfil', 'Tu vida jugona'],
  });
  B.registerSetting({ label: 'Tu vida jugona', value: () => '', accept: () => B.openScreen('linea') });
  window.Timeline = { build, open: () => B.openScreen('linea') };
})();
