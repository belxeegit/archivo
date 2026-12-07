// boxshelf — "Mi año": resumen animado del año (tipo Wrapped) a partir del Diario (diary.js).
// Se abre desde Ajustes → "Mi año en relicario". En diciembre y enero avisa al arrancar.
//
// Diapositivas que pasan solas (como historias): ◀ ▶ o A para moverse, LT/RT cambia de año,
// X guarda la tarjeta final como imagen, B sale.
//
// Para el diseño (theme.json), todo opcional:
//   "wrapped": { "palette": ["#7cc4ff", "#ff7ab6", "#ffd166", "#8ef0b0", "#b18cff"], "slideSeconds": 7 }
// y en theme.css: .wrapped, .wr-slide[data-slide="consola"], .wr-big, .wr-bars…
(function () {
  const B = window.Boxshelf, D = window.Diary;
  if (!B || !D) return;
  const esc = B.esc;
  const PLAYED = new Set(['jugando', 'jugado', 'abandonado']);
  const DEFAULT_PALETTE = ['#4fd1cf', '#8b84ff', '#ff6a55', '#5cc45a', '#ffd35c', '#ff7ab6'];
  const opts = () => ({ palette: DEFAULT_PALETTE, slideSeconds: 7, ...((window.Theme && Theme.json.wrapped) || {}) });

  const gameById = () => new Map((B.library.games || []).map((g) => [g.id, g]));
  const platformById = () => new Map((B.library.platforms || []).map((p) => [p.id, p]));
  const yearOf = (s) => +String(s || '').slice(0, 4);

  // Años con algo anotado (estado o comentario), del más reciente al más antiguo.
  function years() {
    const ys = new Set();
    for (const e of Object.values(D.data.games)) {
      for (const h of e.history || []) if (PLAYED.has(h.status)) ys.add(yearOf(h.date));
      for (const c of e.comments || []) ys.add(yearOf(c.date));
    }
    return [...ys].filter(Boolean).sort((a, b) => b - a);
  }
  function defaultYear() {
    const now = new Date();
    return now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear(); // en enero, el año que acaba de terminar
  }

  // ---------- Estadísticas de un año ----------
  // month (0-11) es opcional: sin él, el año entero; con él, solo ese mes (resumen mensual).
  function stats(year, month) {
    const games = gameById(), plats = platformById();
    const inPeriod = (d) => yearOf(d) === year && (month == null || +String(d).slice(5, 7) - 1 === month);
    const list = [];
    for (const [id, e] of Object.entries(D.data.games)) {
      const evs = (e.history || []).filter((h) => PLAYED.has(h.status) && inPeriod(h.date));
      const comments = (e.comments || []).filter((c) => inPeriod(c.date));
      if (!evs.length) continue;
      const g = games.get(id) || {};
      const first = evs.map((h) => h.date).sort()[0];
      list.push({
        id, e, g, first, comments,
        title: g.title || e.title, platform: g.platform || e.platform, genre: g.genre || e.genre,
        year: g.year || e.year, cover: D.coverOf(id, e, g), developer: g.developer || e.developer,
        finished: evs.some((h) => h.status === 'jugado'), dropped: evs[evs.length - 1].status === 'abandonado' && e.status === 'abandonado',
      });
    }
    const allComments = [];
    for (const [id, e] of Object.entries(D.data.games))
      for (const c of e.comments || []) if (inPeriod(c.date)) allComments.push({ ...c, id, e, g: games.get(id) || {} });

    const count = (arr) => { const m = new Map(); for (const k of arr) if (k) m.set(k, (m.get(k) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
    const platforms = count(list.map((x) => x.platform)).map(([id, n]) => ({ id, n, name: (plats.get(id) || {}).name || (id === 'pc' ? 'PC' : id), color: (plats.get(id) || {}).color || '#888' }));
    // "Acción / Aventura" cuenta para los dos géneros.
    const genres = count(list.flatMap((x) => String(x.genre || '').split(/\s*[\/,;|]\s*/).filter(Boolean)));
    const decades = count(list.filter((x) => x.year).map((x) => Math.floor(x.year / 10) * 10));
    const months = Array(12).fill(0);
    for (const x of list) months[D.parse(x.first).getMonth()]++;
    const byRelease = list.filter((x) => x.year).sort((a, b) => a.year - b.year);
    const rated = list.filter((x) => x.e.rating).sort((a, b) => b.e.rating - a.e.rating || (b.e.favorite - a.e.favorite));
    const favs = list.filter((x) => x.e.favorite);
    const top = [...new Map([...rated, ...favs].map((x) => [x.id, x])).values()]
      .sort((a, b) => (b.e.rating || 0) + (b.e.favorite ? 1 : 0) - ((a.e.rating || 0) + (a.e.favorite ? 1 : 0))).slice(0, 5);
    // Comentario destacado: el del juego mejor puntuado; si empatan, el más largo.
    const quote = [...allComments].sort((a, b) => (b.e.rating || 0) - (a.e.rating || 0) || b.text.length - a.text.length)[0];
    const avgYear = byRelease.length ? Math.round(byRelease.reduce((s, x) => s + x.year, 0) / byRelease.length) : null;
    return {
      year, month, list, platforms, genres, decades, months, byRelease, top, quote, avgYear,
      finished: list.filter((x) => x.finished).length, dropped: list.filter((x) => x.dropped).length,
      comments: allComments.length, words: allComments.reduce((s, c) => s + c.text.split(/\s+/).filter(Boolean).length, 0),
    };
  }

  // Un "perfil" con gracia según lo jugado. Son reglas sencillas: cámbialas a tu gusto.
  function persona(s) {
    const decadeName = (d) => (d < 2000 ? `los ${String(d).slice(2)}` : `los ${d}`);
    if (s.platforms.length >= 5) return ['Nómada de consolas', `Has pasado por ${s.platforms.length} consolas distintas. Ninguna te ata.`];
    if (s.avgYear && s.avgYear < 1996) return ['Arqueólogo del cartucho', `Tus juegos son, de media, de ${s.avgYear}. Soplar el cartucho es tu cardio.`];
    if (s.dropped >= 3 && s.dropped * 2 > s.finished) return ['Catador exigente', `Has dejado ${s.dropped} juegos a medias. La vida es corta para juegos flojos.`];
    if (s.finished >= 15) return ['Completista imparable', `${s.finished} juegos terminados. Los créditos finales ya te saludan por tu nombre.`];
    if (s.comments >= 10) return ['Crítico de cabecera', `${s.comments} comentarios escritos. Tu diario ya es una revista.`];
    if (s.genres[0]) return [`Fan de ${s.genres[0][0].toLowerCase()}`, `Tu género del año, sin discusión.`];
    if (s.decades[0]) return [`Viajero a ${decadeName(s.decades[0][0])}`, 'Tu máquina del tiempo tiene un destino favorito.'];
    return ['Explorador del archivo', 'Cada juego, una visita a otra época.'];
  }

  // ---------- Diapositivas ----------
  const coverHtml = (x, cls = '') => `<div class="wr-cover ${cls}">${D.coverInner(x)}</div>`;
  const bars = (items, max) => `<ol class="wr-bars">${items.map((it, i) => `
      <li style="--i:${i};--w:${Math.max(6, (it.n / max) * 100)}%;${it.color ? `--c:${it.color}` : ''}">
        <span class="wr-bar-label">${esc(it.label)}</span><span class="wr-bar"><i></i></span><b class="wr-bar-n">${it.n}</b></li>`).join('')}</ol>`;
  // Colores de consola muy oscuros (PS3 #212121, PS2 azul marino…) no se leen sobre el fondo gris oscuro:
  // se aclaran mezclándolos con blanco hasta que se lean. Los claros se quedan como están.
  const legibleCache = new Map();
  function legible(c) {
    if (!c) return c;
    if (legibleCache.has(c)) return legibleCache.get(c);
    let out = c;
    try {
      const cx = document.createElement('canvas').getContext('2d');
      cx.fillStyle = '#000'; cx.fillStyle = c;
      const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(cx.fillStyle);
      if (m) {
        const rgb = m.slice(1).map((h) => parseInt(h, 16));
        const lum = (v) => v.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); })
          .reduce((a, x, i) => a + x * [0.2126, 0.7152, 0.0722][i], 0);
        let t = 0, mix = rgb;
        while (lum(mix) < 0.36 && t < 0.9) { t += 0.05; mix = rgb.map((x) => Math.round(x + (255 - x) * t)); }
        if (t) out = '#' + mix.map((x) => x.toString(16).padStart(2, '0')).join('');
      }
    } catch (e) {}
    legibleCache.set(c, out);
    return out;
  }
  const decadeLabel = (d) => (d < 2000 ? `Los ${String(d).slice(2)}` : `Los ${d}`);

  function slides(s) {
    const out = [];
    const n = s.list.length;
    const covers = s.list.filter((x) => x.cover).slice(0, 24);
    out.push({ id: 'intro', html: `
      <div class="wr-mosaic">${covers.map((x, i) => `<img src="${esc(x.cover)}" alt="" style="--i:${i}">`).join('')}</div>
      <div class="wr-center">
        <div class="wr-kicker">Tu año en relicario</div>
        <div class="wr-year">${s.year}</div>
        <p class="wr-sub">Repasamos lo que has jugado. Pulsa A para avanzar.</p>
      </div>` });
    out.push({ id: 'total', html: `
      <div class="wr-center">
        <div class="wr-kicker">Este año has jugado</div>
        <div class="wr-big"><span data-count="${n}">${n}</span></div>
        <div class="wr-title">${n === 1 ? 'juego' : 'juegos'}</div>
        <div class="wr-pills">
          ${s.finished ? `<span style="--i:0"><b data-count="${s.finished}">${s.finished}</b> terminados</span>` : ''}
          ${s.dropped ? `<span style="--i:1"><b>${s.dropped}</b> abandonados</span>` : ''}
          ${s.comments ? `<span style="--i:2"><b data-count="${s.comments}">${s.comments}</b> comentarios</span>` : ''}
          ${s.words ? `<span style="--i:3"><b data-count="${s.words}">${s.words}</b> palabras escritas</span>` : ''}
        </div>
      </div>` });
    if (s.platforms.length) {
      const p = s.platforms[0];
      out.push({ id: 'consola', style: `--pc:${legible(p.color)}`, html: `
        <div class="wr-split">
          <div>
            <div class="wr-kicker">Tu consola del año</div>
            <div class="wr-title wr-xl">${esc(p.name)}</div>
            <p class="wr-sub">${p.n} ${p.n === 1 ? 'juego' : 'juegos'}${n > 1 ? `, el ${Math.round((p.n / n) * 100)}% de tu año` : ''}.</p>
          </div>
          ${s.platforms.length > 1 ? bars(s.platforms.slice(0, 6).map((x) => ({ label: x.name, n: x.n, color: legible(x.color) })), p.n) : ''}
        </div>` });
    }
    if (s.genres.length) {
      out.push({ id: 'generos', html: `
        <div class="wr-split">
          <div>
            <div class="wr-kicker">Lo que más te ha tirado</div>
            <div class="wr-title wr-xl">${esc(s.genres[0][0])}</div>
            <p class="wr-sub">Tu género del año.</p>
          </div>
          ${bars(s.genres.slice(0, 6).map(([label, n]) => ({ label, n })), s.genres[0][1])}
        </div>` });
    }
    if (s.byRelease.length) {
      const old = s.byRelease[0], neu = s.byRelease[s.byRelease.length - 1];
      const min = Math.min(old.year, 1980), max = Math.max(neu.year, s.year);
      const pos = (y) => ((y - min) / Math.max(1, max - min)) * 100;
      out.push({ id: 'decadas', html: `
        <div class="wr-center">
          <div class="wr-kicker">Tu máquina del tiempo</div>
          <div class="wr-title wr-xl">${decadeLabel(s.decades[0][0])}</div>
          <p class="wr-sub">${s.decades[0][1]} de tus juegos son de esa década${s.avgYear ? `. Año medio: ${s.avgYear}` : ''}.</p>
          <div class="wr-timeline">
            <div class="wr-axis"></div>
            ${s.byRelease.map((x, i) => `<i class="wr-dot" style="--i:${i};--x:${pos(x.year)}%" title="${esc(x.title)}"></i>`).join('')}
            ${Array.from({ length: Math.floor(max / 10) - Math.floor(min / 10) + 1 }, (_, k) => Math.floor(min / 10) * 10 + k * 10).filter((d) => d >= min)
              .map((d) => `<span class="wr-tick" style="--x:${pos(d)}%">${d}</span>`).join('')}
          </div>
          ${old !== neu ? `<div class="wr-extremes">
            <div>${coverHtml(old, 'wr-sm')}<span>El más antiguo<b>${esc(old.title)}</b>${old.year}</span></div>
            <div>${coverHtml(neu, 'wr-sm')}<span>El más nuevo<b>${esc(neu.title)}</b>${neu.year}</span></div>
          </div>` : ''}
        </div>` });
    }
    if (n >= 2) {
      const max = Math.max(...s.months), best = s.months.indexOf(max);
      out.push({ id: 'meses', html: `
        <div class="wr-center">
          <div class="wr-kicker">Tu mes más jugón</div>
          <div class="wr-title wr-xl">${D.MONTHS[best][0].toUpperCase() + D.MONTHS[best].slice(1)}</div>
          <div class="wr-months">${s.months.map((m, i) => `<div style="--i:${i};--h:${max ? (m / max) * 100 : 0}%" class="${i === best ? 'best' : ''}"><i></i><span>${D.MONTHS[i].slice(0, 1).toUpperCase()}</span></div>`).join('')}</div>
        </div>` });
    }
    if (s.top.length) {
      out.push({ id: 'favoritos', html: `
        <div class="wr-center">
          <div class="wr-kicker">Lo mejor de tu año</div>
          <div class="wr-podium">${s.top.map((x, i) => `
            <figure style="--i:${i}" class="${i === 0 ? 'first' : ''}">${coverHtml(x)}
              <figcaption><b>${esc(x.title)}</b>${x.e.rating ? D.stars(x.e.rating) : ''}${x.e.favorite ? '<span class="wr-heart">♥</span>' : ''}</figcaption></figure>`).join('')}</div>
        </div>` });
    }
    if (s.quote) {
      const q = s.quote, title = q.g.title || q.e.title;
      const text = q.text.length > 320 ? q.text.slice(0, 317).replace(/\s+\S*$/, '') + '…' : q.text;
      out.push({ id: 'comentario', html: `
        <div class="wr-center">
          <div class="wr-kicker">Lo que dijiste</div>
          <blockquote class="wr-quote">${esc(text)}</blockquote>
          <div class="wr-sub">Sobre <b>${esc(title)}</b>, el ${esc(D.fmtDateLong(q.date))}</div>
        </div>` });
    }
    const [pTitle, pText] = persona(s);
    out.push({ id: 'perfil', html: `
      <div class="wr-center">
        <div class="wr-kicker">Tu perfil de ${s.year}</div>
        <div class="wr-title wr-xl wr-persona">${esc(pTitle)}</div>
        <p class="wr-sub">${esc(pText)}</p>
      </div>` });
    out.push({ id: 'resumen', final: true, html: `
      <div class="wr-card">
        <header><span class="wr-kicker">relicario</span><b class="wr-card-year">${s.year}</b></header>
        <div class="wr-card-covers">${s.list.slice().sort((a, b) => (b.e.rating || 0) - (a.e.rating || 0)).slice(0, 9).map((x, i) => `<div style="--i:${i}">${coverHtml(x)}</div>`).join('')}</div>
        <dl class="wr-card-stats">
          <div><dt>Juegos</dt><dd>${n}</dd></div>
          <div><dt>Terminados</dt><dd>${s.finished}</dd></div>
          ${s.platforms[0] ? `<div><dt>Consola</dt><dd>${esc(s.platforms[0].name)}</dd></div>` : ''}
          ${s.genres[0] ? `<div><dt>Género</dt><dd>${esc(s.genres[0][0])}</dd></div>` : ''}
        </dl>
        <footer>${esc(pTitle)}</footer>
      </div>` });
    return out;
  }

  // ---------- Resumen mensual: 4 diapositivas cortas ----------
  const monthName = (m) => D.MONTHS[m][0].toUpperCase() + D.MONTHS[m].slice(1);
  function monthSlides(s) {
    const out = [], n = s.list.length, mn = monthName(s.month);
    const covers = s.list.filter((x) => x.cover).slice(0, 24);
    out.push({ id: 'intro', html: `
      <div class="wr-mosaic">${covers.map((x, i) => `<img src="${esc(x.cover)}" alt="" style="--i:${i}">`).join('')}</div>
      <div class="wr-center">
        <div class="wr-kicker">Tu mes en relicario</div>
        <div class="wr-year wr-month">${mn}</div>
        <p class="wr-sub">${s.year}</p>
      </div>` });
    out.push({ id: 'total', html: `
      <div class="wr-center">
        <div class="wr-kicker">En ${D.MONTHS[s.month]} has jugado</div>
        <div class="wr-big"><span data-count="${n}">${n}</span></div>
        <div class="wr-title">${n === 1 ? 'juego' : 'juegos'}</div>
        <div class="wr-pills">
          ${s.finished ? `<span style="--i:0"><b>${s.finished}</b> terminados</span>` : ''}
          ${s.comments ? `<span style="--i:1"><b>${s.comments}</b> comentarios</span>` : ''}
          ${s.platforms[0] ? `<span style="--i:2">Sobre todo en <b>${esc(s.platforms[0].name)}</b></span>` : ''}
          ${s.genres[0] ? `<span style="--i:3">Mucho <b>${esc(s.genres[0][0].toLowerCase())}</b></span>` : ''}
        </div>
      </div>` });
    const best = s.top[0] || s.list[0];
    const quote = s.quote;
    out.push({ id: 'favoritos', html: `
      <div class="wr-split wr-month-best">
        <div class="wr-month-cover">${coverHtml(best, 'wr-lg')}</div>
        <div>
          <div class="wr-kicker">Lo mejor del mes</div>
          <div class="wr-title wr-xl">${esc(best.title)}</div>
          <p class="wr-sub">${best.e.rating ? D.stars(best.e.rating) : ''}${best.e.favorite ? ' <span class="wr-heart">♥</span>' : ''}</p>
          ${quote ? `<blockquote class="wr-quote wr-quote-sm">${esc(quote.text.length > 200 ? quote.text.slice(0, 197).replace(/\s+\S*$/, '') + '…' : quote.text)}</blockquote>` : ''}
        </div>
      </div>` });
    out.push({ id: 'resumen', final: true, html: `
      <div class="wr-card wr-card-month">
        <header><span class="wr-kicker">relicario</span><b class="wr-card-year">${mn.slice(0, 3)} ${String(s.year).slice(2)}</b></header>
        <div class="wr-card-covers">${s.list.slice().sort((a, b) => (b.e.rating || 0) - (a.e.rating || 0)).slice(0, 6).map((x, i) => `<div style="--i:${i}">${coverHtml(x)}</div>`).join('')}</div>
        <dl class="wr-card-stats">
          <div><dt>Juegos</dt><dd>${n}</dd></div>
          <div><dt>Terminados</dt><dd>${s.finished}</dd></div>
          ${s.platforms[0] ? `<div><dt>Consola</dt><dd>${esc(s.platforms[0].name)}</dd></div>` : ''}
          <div><dt>Lo mejor</dt><dd>${esc(best.title)}</dd></div>
        </dl>
        <footer>${mn} de ${s.year}</footer>
      </div>` });
    return out;
  }
  // Meses con algo anotado, como "2026-11".
  function monthsWithData() {
    const ms = new Set();
    for (const e of Object.values(D.data.games)) {
      for (const h of e.history || []) if (PLAYED.has(h.status) && h.date) ms.add(h.date.slice(0, 7));
      for (const c of e.comments || []) if (c.date) ms.add(c.date.slice(0, 7));
    }
    return [...ms].sort();
  }
  function defaultMonth() {
    const now = new Date(), key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const ms = monthsWithData();
    // El mes en curso si ya tiene algo; si no, el último con datos.
    const k = ms.includes(key) || !ms.length ? key : ms[ms.length - 1];
    return { year: +k.slice(0, 4), month: +k.slice(5, 7) - 1 };
  }

  // ---------- Pantalla ----------
  let el = null, year = defaultYear(), month = null, list = [], cur = 0, timer = null, paused = false;
  function render(screenEl) {
    el = screenEl;
    clearTimeout(timer);
    const s = stats(year, month);
    const ys = years();
    el.classList.toggle('wr-monthly', month != null);
    const pal = opts().palette;
    el.classList.add('wrapped');
    el.style.setProperty('--wr-dur', opts().slideSeconds + 's');
    pal.forEach((c, i) => el.style.setProperty(`--wr-c${i + 1}`, c));
    if (!s.list.length && month != null) {
      list = [];
      el.innerHTML = `<div class="wr-slides"><section class="wr-slide active" data-slide="vacio"><div class="wr-center">
        <div class="wr-kicker">Tu mes en relicario</div><div class="wr-year wr-month">${monthName(month)}</div>
        <p class="wr-sub">No has marcado ningún juego en ${D.MONTHS[month]} de ${year}.</p>
        <p class="wr-help">Cambia de mes con <kbd>LT</kbd> <kbd>RT</kbd>, o marca juegos con <kbd>X</kbd> desde la fila de juegos.</p>
      </div></section></div>`;
      return;
    }
    if (!s.list.length) {
      list = [];
      el.innerHTML = `<div class="wr-slides"><section class="wr-slide active" data-slide="vacio"><div class="wr-center">
        <div class="wr-kicker">Tu año en relicario</div><div class="wr-year">${year}</div>
        <p class="wr-sub">Aún no has marcado ningún juego como jugado en ${year}.</p>
        <p class="wr-help">En la ficha de cualquier juego, pestaña <b>Diario</b>, marca el estado, ponle nota y escribe comentarios.
        Desde la fila de juegos también puedes pulsar <kbd>X</kbd> para marcarlo como jugado hoy.</p>
        ${ys.length ? `<p class="wr-help">Tienes datos de ${ys.join(', ')}: cambia de año con <kbd>LT</kbd> <kbd>RT</kbd>.</p>` : ''}
      </div></section></div>`;
      return;
    }
    list = month != null ? monthSlides(s) : slides(s);
    el.innerHTML = `
      <div class="wr-progress">${list.map(() => '<i><b></b></i>').join('')}</div>
      <div class="wr-slides">${list.map((x, i) => `<section class="wr-slide" data-slide="${x.id}" style="--k:${i};${x.style || ''}">${x.html}</section>`).join('')}</div>`;
    go(0);
  }
  function go(i) {
    if (!list.length) return;
    cur = Math.max(0, Math.min(list.length - 1, i));
    el.querySelectorAll('.wr-slide').forEach((s, k) => {
      s.classList.toggle('active', k === cur);
      s.classList.toggle('past', k < cur);
    });
    el.querySelectorAll('.wr-progress i').forEach((p, k) => {
      p.className = k < cur ? 'done' : k === cur ? 'now' : '';
      p.firstChild.style.animation = 'none'; void p.offsetWidth; p.firstChild.style.animation = '';
    });
    el.dataset.cur = list[cur].id;
    countUp(el.querySelectorAll('.wr-slide')[cur]);
    clearTimeout(timer);
    if (!list[cur].final && !paused) timer = setTimeout(() => go(cur + 1), opts().slideSeconds * 1000);
  }
  function countUp(slide) {
    slide.querySelectorAll('[data-count]').forEach((n) => {
      const to = +n.dataset.count, t0 = performance.now(), dur = 1100;
      const step = (now) => {
        const k = Math.min(1, (now - t0) / dur), v = Math.round(to * (1 - Math.pow(1 - k, 3)));
        n.textContent = v.toLocaleString('es');
        if (k < 1 && slide.classList.contains('active')) requestAnimationFrame(step); else n.textContent = to.toLocaleString('es');
      };
      requestAnimationFrame(step);
    });
  }
  function changeMonth(d) {
    const ms = monthsWithData(), now = new Date();
    const dt = new Date(year, month + d, 1);
    const first = ms[0] ? new Date(+ms[0].slice(0, 4), +ms[0].slice(5, 7) - 1, 1) : now;
    if (dt > now || dt < first) return;
    year = dt.getFullYear(); month = dt.getMonth();
    render(el);
    if (window.Theme) Theme.play('move');
  }
  function changeYear(d) {
    if (month != null) return changeMonth(d);
    const ys = years();
    if (!ys.includes(year)) ys.push(year);
    ys.sort((a, b) => a - b);
    const i = ys.indexOf(year) + d;
    if (i < 0 || i >= ys.length) return;
    year = ys[i];
    render(el);
    if (window.Theme) Theme.play('move');
  }
  async function saveImage() {
    if (!list.length || !list[cur].final || !B.saveScreenshot) return;
    el.classList.add('wr-capturing');
    await new Promise((r) => setTimeout(r, 80));
    try {
      const where = await B.saveScreenshot(month != null ? `resumen-${year}-${String(month + 1).padStart(2, '0')}` : `resumen-${year}`);
      D.toast(where ? `Imagen guardada en ${where}` : 'No se ha podido guardar la imagen');
    } catch (e) { D.toast('No se ha podido guardar la imagen'); }
    el.classList.remove('wr-capturing');
  }

  B.registerScreen('wrapped', {
    render,
    onAction(action) {
      if (action === 'right' || action === 'next' || action === 'accept') {
        if (list.length && cur < list.length - 1) { go(cur + 1); if (window.Theme) Theme.play('move'); }
        return true;
      }
      if (action === 'left' || action === 'prev') { go(cur - 1); if (window.Theme) Theme.play('move'); return true; }
      if (action === 'pagePrev' || action === 'pageNext') { changeYear(action === 'pagePrev' ? -1 : 1); return true; }
      if (action === 'mark') { saveImage(); return true; }
      if (action === 'up' || action === 'down') return true;
      if (action === 'back') { clearTimeout(timer); return false; }
      return false;
    },
    get hints() { return [['◀ ▶', 'Anterior / siguiente'], ['LT RT', month != null ? 'Mes' : 'Año'], ['X', 'Guardar imagen'], ['B', 'Salir']]; },
    get crumb() { return month != null ? ['Mi mes', `${monthName(month)} ${year}`] : ['Mi año', String(year)]; },
  });

  function openMonth() {
    ({ year, month } = defaultMonth());
    B.openScreen('wrapped');
  }
  function open(y) {
    month = null;
    year = y || defaultYear();
    D.data.wrappedSeen = { ...(D.data.wrappedSeen || {}), [year]: true };
    D.save();
    B.openScreen('wrapped');
  }
  B.registerSetting({ label: 'Mi año en relicario', value: () => `Resumen de ${defaultYear()}`, accept: () => open() });
  B.registerSetting({ label: 'Mi mes', value: () => { const m = defaultMonth(); return `${monthName(m.month)} ${m.year}`; }, accept: () => openMonth() });

  // En diciembre y enero, un aviso al arrancar si el resumen del año está listo y no lo has visto.
  D.ready.then(() => {
    const y = defaultYear(), m = new Date().getMonth();
    if ((m === 11 || m === 0) && !(D.data.wrappedSeen || {})[y] && stats(y).list.length >= 3)
      setTimeout(() => D.toast(`Tu ${y} en relicario está listo · Ajustes → Mi año`), 2500);
  });

  window.Wrapped = { open, openMonth, stats, persona };
})();
