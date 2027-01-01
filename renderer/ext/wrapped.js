// boxshelf — "Mi año": resumen animado del año (tipo Wrapped) a partir del Diario (diary.js).
// Se abre desde Ajustes → "Mi año en relicario". En diciembre y enero avisa al arrancar.
//
// Diapositivas que pasan solas (como historias): ◀ ▶ o A para moverse, LT/RT cambia de año,
// X guarda como imagen la que se esté viendo, B sale.
// 5.16.0 (Juanjo: «demasiado simple, le podemos meter muchos detalles»): cada diapositiva lleva su dato grande a la izquierda y el
// detalle a la derecha o debajo, con las carátulas enteras. Todo sale del Diario, los logros y las cartas: lo que no hay, no se enseña.
//
// Para el diseño (theme.json), todo opcional:
//   "wrapped": { "palette": ["#7cc4ff", "#ff7ab6", "#ffd166", "#8ef0b0", "#b18cff"], "slideSeconds": 11 }
// y en theme.css: .wrapped, .wr-slide[data-slide="consola"], .wr-big, .wr-bars… (wrapped.css)
(function () {
  const B = window.Boxshelf, D = window.Diary;
  if (!B || !D) return;
  const esc = B.esc;
  const PLAYED = new Set(['jugando', 'jugado', 'abandonado']);
  const DEFAULT_PALETTE = ['#4fd1cf', '#8b84ff', '#ff6a55', '#5cc45a', '#ffd35c', '#ff7ab6'];
  const opts = () => ({ palette: DEFAULT_PALETTE, slideSeconds: 11, ...((window.Theme && Theme.json.wrapped) || {}) });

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

  // Unas fichas traen el género en inglés y otras en español: aquí se juntan, para que no salga dos veces el mismo.
  const GENERO = { action: 'Acción', accion: 'Acción', adventure: 'Aventura', platform: 'Plataformas', platformer: 'Plataformas', plataforma: 'Plataformas', roleplayingrpg: 'Juego de rol', roleplaying: 'Juego de rol', rpg: 'Juego de rol', rol: 'Juego de rol',
    juegosderol: 'Juego de rol', puzzle: 'Puzle', racing: 'Carreras', racingdriving: 'Carreras', sports: 'Deportes', sport: 'Deportes', fighting: 'Lucha', shooter: 'Disparos', shooting: 'Disparos', strategy: 'Estrategia', simulation: 'Simulación', simulator: 'Simulación',
    music: 'Música', horror: 'Terror', party: 'Party game', arcade: 'Arcade', educational: 'Educativo', casino: 'Casino', turnbasedstrategytbs: 'Estrategia por turnos', visualnovel: 'Novela visual', pointandclick: 'Point and click' };
  const claveGen = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const generos = (t) => [...new Set(String(t || '').split(/\s*[\/,;|]\s*/).filter(Boolean).map((x) => GENERO[claveGen(x)] || x))];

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
        gens: generos(g.genre || e.genre), year: g.year || e.year, cover: D.coverOf(id, e, g), developer: [g.developer, e.developer].find((d) => d && !/\?\?/.test(d)) || '',
        finished: evs.some((h) => h.status === 'jugado'), dropped: evs[evs.length - 1].status === 'abandonado' && e.status === 'abandonado',
      });
    }
    const allComments = [];
    for (const [id, e] of Object.entries(D.data.games))
      for (const c of e.comments || []) if (inPeriod(c.date)) allComments.push({ ...c, id, e, g: games.get(id) || {} });

    const count = (arr) => { const m = new Map(); for (const k of arr) if (k) m.set(k, (m.get(k) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
    const platforms = count(list.map((x) => x.platform)).map(([id, n]) => ({ id, n, name: (plats.get(id) || {}).name || (id === 'pc' ? 'PC' : id), color: (plats.get(id) || {}).color || '#888' }));
    // "Acción / Aventura" cuenta para los dos géneros.
    const genres = count(list.flatMap((x) => x.gens));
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
    const extra = masDatos(list, allComments, year, month);
    const avgYear = byRelease.length ? Math.round(byRelease.reduce((s, x) => s + x.year, 0) / byRelease.length) : null;
    return {
      ...extra, year, month, list, platforms, genres, decades, months, byRelease, top, quote, avgYear,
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

  // ---------- Más datos del periodo (5.16.0) ----------
  const nf = (n) => Number(n).toLocaleString('es', { useGrouping: 'always' });
  const pl = (n, uno, mas) => `${nf(n)} ${n === 1 ? uno : mas}`;
  const cuenta = (l) => { const m = new Map(); for (const k of l) if (k) m.set(k, (m.get(k) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
  const minutosDe = (x) => (x.e.verified && x.e.verified.minutes) || 0;
  const SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const nombreMes = (m) => D.MONTHS[m][0].toUpperCase() + D.MONTHS[m].slice(1);
  const diaMes = (s) => { const d = D.parse(s); return `${d.getDate()} de ${D.MONTHS[d.getMonth()]}`; };
  function masDatos(list, comentarios, year, month) {
    const pre = month == null ? `${year}-` : `${year}-${String(month + 1).padStart(2, '0')}-`, dentro = (d) => String(d || '').startsWith(pre);
    const orden = list.slice().sort((a, b) => a.first.localeCompare(b.first));
    const dias = cuenta(list.map((x) => x.first)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const semana = cuenta(list.map((x) => SEMANA[D.parse(x.first).getDay()]));
    const conHoras = list.filter((x) => minutosDe(x) >= 1).sort((a, b) => minutosDe(b) - minutosDe(a));
    const notas = list.filter((x) => x.e.rating), porNota = [0, 0, 0, 0, 0];
    for (const x of notas) porNota[Math.max(1, Math.ceil(x.e.rating / 2)) - 1]++;
    // Sagas: las de la app, con dos juegos tuyos o más.
    const sagas = new Map();
    for (const x of list) { let g = null; try { g = x.g.id && B.sagaOf ? B.sagaOf(x.g) : null; } catch (e) { /* aún sin calcular */ } if (g && g.name) { if (!sagas.has(g.key)) sagas.set(g.key, { name: g.name, list: [] }); sagas.get(g.key).list.push(x); } }
    const P = window.Profile, S = window.RelicarioSobres, u = (P && P.data.unlocked) || {};
    return {
      orden, dias, semana, conHoras, porNota, comentarios,
      minutos: conHoras.reduce((t, x) => t + minutosDe(x), 0),
      media: notas.length ? notas.reduce((t, x) => t + x.e.rating, 0) / notas.length / 2 : 0, notas: notas.length,
      favoritos: list.filter((x) => x.e.favorite).length,
      sagas: [...sagas.values()].filter((g) => g.list.length > 1).sort((a, b) => b.list.length - a.list.length),
      estudios: cuenta(list.map((x) => x.developer)),
      logros: P ? P.ACHIEVEMENTS.filter((a) => dentro(u[a.id])).sort((a, b) => String(u[b.id]).localeCompare(String(u[a.id]))) : [],
      cartas: S && S.nuevasEn ? S.nuevasEn(pre) : { n: 0, mias: [] },
    };
  }

  // ---------- Piezas ----------
  const bars = (items, max) => `<ol class="wr-bars">${items.map((it, i) => `
      <li style="--i:${i};--w:${it.n ? Math.max(4, (it.n / max) * 100) : 0}%;${it.color ? `--c:${it.color}` : ''}">
        <span class="wr-bar-label">${esc(it.label)}</span><span class="wr-bar"><i></i></span><b class="wr-bar-n">${it.txt || nf(it.n)}</b></li>`).join('')}</ol>`;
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
  // Una carátula entera, con su forma real. La altura la pone quien la usa (--h).
  const tapa = (x, i = 0, pie = '') => `<figure class="wr-t" style="--i:${Math.min(i, 30)}"><div class="wr-tapa">${D.coverInner(x).replace('loading="lazy"', '')}</div>${pie ? `<figcaption>${pie}</figcaption>` : ''}</figure>`;
  // Una fila de carátulas (encaja() quita las que no caben) y un muro que llena su hueco.
  const fila = (l, titulo = '', pie) => (l.length ? `<div class="wr-pa wr-fila-pa">${titulo ? `<h3>${titulo}</h3>` : ''}<div class="wr-fila">${l.slice(0, 24).map((x, i) => tapa(x, i, pie && pie(x))).join('')}</div></div>` : '');
  const muro = (l, n = 40) => `<div class="wr-muro">${l.slice(0, n).map((x, i) => tapa(x, i)).join('')}</div>`;
  const datos = (l, cls = '') => { const v = l.filter((d) => d && d[0]); return v.length ? `<dl class="wr-datos ${cls}">${v.map(([n, t], i) => `<div style="--i:${i}"><dd${Number.isInteger(n) ? ` data-count="${n}"` : ''}>${Number.isInteger(n) ? nf(n) : n}</dd><dt>${t}</dt></div>`).join('')}</dl>` : ''; };
  const largo = (t) => (String(t).length > 34 ? 'wr-l3' : String(t).length > 20 ? 'wr-l2' : Math.max(...String(t).split(/\s+/).map((w) => w.length)) > 11 ? 'wr-l2' : '');
  const titular = (kicker, t, sub = '') => `<div class="wr-kicker">${kicker}</div><div class="wr-title wr-xl ${largo(t)}">${esc(t)}</div>${sub ? `<p class="wr-sub">${sub}</p>` : ''}`;
  const pa = (titulo, html, cls = '') => `<section class="wr-pa ${cls}">${titulo ? `<h3>${titulo}</h3>` : ''}${html}</section>`;
  // El armazón: a la izquierda lo gordo, a la derecha el detalle y, si hay, una fila de carátulas debajo de todo.
  const marco = (izq, der, abajo = '', cls = '') => `<div class="wr-marco ${abajo ? 'con-fila' : ''} ${cls}"><div class="wr-izq">${izq}</div><div class="wr-der">${der}</div>${abajo}</div>`;
  const recorta = (t, n) => (t.length > n ? t.slice(0, n - 3).replace(/\s+\S*$/, '') + '…' : t);
  const mejores = (l) => l.slice().sort((a, b) => (b.e.favorite - a.e.favorite) || (b.e.rating || 0) - (a.e.rating || 0) || minutosDe(b) - minutosDe(a));
  const horas = (m) => (m >= 60 ? `${nf(Math.round(m / 60))} h` : `${Math.round(m)} min`);
  const platNombre = (id) => { const p = platformById().get(id); return p ? p.name : id === 'pc' ? 'PC' : id || ''; };
  // Cuántos juegos más o menos que en el periodo de antes (solo si de ese hay algo).
  function frenteA(s) {
    const y = s.month === 0 ? s.year - 1 : s.year, n = s.month == null ? stats(s.year - 1).list.length : stats(y, (s.month + 11) % 12).list.length;
    if (!n) return '';
    const d = s.list.length - n, cual = s.month == null ? s.year - 1 : D.MONTHS[(s.month + 11) % 12];
    const hoy = new Date(), enCurso = s.year === hoy.getFullYear() && (s.month == null || s.month === hoy.getMonth());
    if (enCurso && d < 0) return ''; // aún queda periodo por delante: «menos que» no viene a cuento
    return d ? `${nf(Math.abs(d))} ${d > 0 ? 'más' : 'menos'} que en ${cual}.` : `Los mismos que en ${cual}.`;
  }

  // ---------- Diapositivas (Mi año y Mi mes) ----------
  function slides(s) {
    const mes = s.month != null, n = s.list.length, out = [];
    const per = mes ? 'mes' : 'año', cuando = mes ? `${D.MONTHS[s.month]} de ${s.year}` : String(s.year), P = window.Profile;
    const conTapa = mejores(s.list).sort((a, b) => !!b.cover - !!a.cover);
    const [pTitle, pText] = persona(s);

    out.push({ id: 'intro', html: `
      <div class="wr-mosaic">${conTapa.filter((x) => x.cover).slice(0, 24).map((x, i) => `<img src="${esc(x.cover)}" alt="" style="--i:${i}">`).join('')}</div>
      <div class="wr-center">
        <div class="wr-kicker">Tu ${per} en relicario</div>
        <div class="wr-year ${mes ? 'wr-month' : ''}">${mes ? nombreMes(s.month) : s.year}</div>
        <p class="wr-sub">${[mes && s.year, pl(n, 'juego', 'juegos'), s.platforms.length && pl(s.platforms.length, 'consola', 'consolas')].filter(Boolean).join(' · ')}</p>
      </div>` });

    const dias = s.dias.length;
    out.push({ id: 'total', html: marco(
      `<div class="wr-kicker">${mes ? `En ${D.MONTHS[s.month]} has jugado` : 'Este año has jugado'}</div>
       <div class="wr-big"><span data-count="${n}">${nf(n)}</span><small>${n === 1 ? 'juego' : 'juegos'}</small></div>
       <p class="wr-sub">${frenteA(s)}</p>
       ${datos([[s.finished, s.finished === 1 ? 'terminado' : 'terminados'], [s.dropped, s.dropped === 1 ? 'abandonado' : 'abandonados'], [s.platforms.length, s.platforms.length === 1 ? 'consola' : 'consolas'],
         [s.estudios.length, s.estudios.length === 1 ? 'estudio' : 'estudios'], [dias, dias === 1 ? 'día anotado' : 'días anotados'],
         [s.favoritos, s.favoritos === 1 ? 'favorito' : 'favoritos'], [s.comments, s.comments === 1 ? 'comentario' : 'comentarios'], [s.words, 'palabras escritas']].filter((d) => d[0]).slice(0, 6))}`,
      muro(conTapa, mes ? 24 : 40), '', 'wr-ancho') });

    // Solo en el mes: el calendario, con lo de cada día en su día.
    if (mes) {
      const total = new Date(s.year, s.month + 1, 0).getDate(), hueco = (new Date(s.year, s.month, 1).getDay() + 6) % 7, por = new Map();
      for (const x of s.orden) { const d = D.parse(x.first).getDate(); if (!por.has(d)) por.set(d, []); por.get(d).push(x); }
      const filas = Math.ceil((hueco + total) / 7);
      out.push({ id: 'calendario', html: marco(
        titular('Día a día', nombreMes(s.month), `Has anotado algo ${pl(dias, 'día', 'días')} de ${total}.`)
        + datos([s.dias[0][1] > 1 && [`${D.parse(s.dias[0][0]).getDate()}`, `tu día más jugón, con ${pl(s.dias[0][1], 'juego', 'juegos')}`], n > 2 && [s.semana[0][1] > 1 && s.semana[0][0], 'el día de la semana que más anotas']].filter(Boolean), 'wr-uno'),
        `<div class="wr-cal" style="--filas:${filas}">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => `<b>${d}</b>`).join('')}${'<i></i>'.repeat(hueco)}${Array.from({ length: total }, (_, k) => {
          const l = mejores(por.get(k + 1) || []);
          return `<div class="${l.length ? 'con' : ''}" style="--i:${k}"><span>${k + 1}</span>${l.length ? `<div>${tapa(l[0])}</div>${l.length > 1 ? `<em>+${l.length - 1}</em>` : ''}` : ''}</div>`;
        }).join('')}</div>`, '', 'wr-ancho') });
    }

    // Un mes con uno o dos juegos no da para repartos: se pasa directo a lo suyo.
    const bastantes = !mes || n > 2;
    if (s.platforms.length && bastantes) {
      const p = s.platforms[0], info = platformById().get(p.id) || {}, suyos = conTapa.filter((x) => x.platform === p.id), pct = Math.round((p.n / n) * 100);
      out.push({ id: 'consola', style: `--pc:${legible(p.color)}`, html: marco(
        titular(`Tu consola del ${per}`, p.name, `${pl(p.n, 'juego', 'juegos')}${s.platforms.length > 1 ? `, el ${pct} % de tu ${per}` : ''}.`)
        + (info.photo ? `<img class="wr-consola" src="${esc(info.photo)}" alt="">` : ''),
        s.platforms.length > 1 ? pa(`Has pasado por ${s.platforms.length} consolas`, bars(s.platforms.slice(0, 7).map((x) => ({ label: x.name, n: x.n, color: legible(x.color) })), p.n)) : '',
        fila(suyos, `Lo que has jugado en ${esc(p.name)}`)) });
    }
    if (s.genres.length && bastantes) {
      const [g, k] = s.genres[0], suyos = conTapa.filter((x) => x.gens.includes(g)), mejor = suyos.filter((x) => x.e.rating).sort((a, b) => b.e.rating - a.e.rating)[0];
      out.push({ id: 'generos', html: marco(
        titular('Lo que más te ha tirado', g, `${pl(k, 'juego', 'juegos')}${s.genres.length > 1 ? `, y has tocado ${s.genres.length} géneros` : ''}.${mejor ? ` El que más te ha gustado, <b>${esc(mejor.title)}</b>.` : ''}`),
        s.genres.length > 1 ? pa('Tus géneros', bars(s.genres.slice(0, 7).map(([label, n]) => ({ label, n })), k)) : '',
        fila(suyos, `${esc(g)}: lo que has jugado`)) });
    }
    if (s.sagas.length) {
      const g = s.sagas[0], otras = s.sagas.slice(1, 6), est = s.estudios.filter((e) => e[1] > 1).slice(0, 5);
      const lista = (l) => `<ol class="wr-lista">${l.map(([t, k], i) => `<li style="--i:${i}"><span>${esc(t)}</span><b>${k}</b></li>`).join('')}</ol>`;
      out.push({ id: 'sagas', html: marco(
        titular(`Tu saga del ${per}`, g.name, `${pl(g.list.length, 'juego', 'juegos')}${new Set(g.list.map((x) => x.platform)).size > 1 ? ` en ${new Set(g.list.map((x) => x.platform)).size} consolas` : ''}.`),
        (otras.length ? pa('También te has liado con', lista(otras.map((o) => [o.name, o.list.length]))) : '') + (est.length ? pa('Los estudios que más has jugado', lista(est)) : ''),
        fila(g.list.slice().sort((a, b) => (a.year || 9999) - (b.year || 9999)), 'Por orden de salida', (x) => x.year || '&nbsp;'), 'wr-pares') });
    }
    if (s.byRelease.length && (!mes || s.byRelease.length > 2)) {
      const old = s.byRelease[0], neu = s.byRelease[s.byRelease.length - 1], dec = s.decades.slice().sort((a, b) => a[0] - b[0]);
      out.push({ id: 'decadas', html: marco(
        titular('Tu máquina del tiempo', decadeLabel(s.decades[0][0]), `${pl(s.decades[0][1], 'juego es', 'juegos son')} de esa década.`)
        + datos([[String(s.avgYear), 'año medio de tus juegos'], old !== neu && [String(old.year), `el más antiguo, ${esc(recorta(old.title, 44))}`], old !== neu && [String(neu.year), `el más nuevo, ${esc(recorta(neu.title, 44))}`]].filter(Boolean), 'wr-uno'),
        `<div class="wr-dec">${dec.map(([d, k], i) => `<div style="--i:${i}" class="${d === s.decades[0][0] ? 'best' : ''}"><div class="wr-muro">${conTapa.filter((x) => x.year && Math.floor(x.year / 10) * 10 === d).slice(0, 10).map((x, j) => tapa(x, j)).join('')}</div><b>${decadeLabel(d)}</b><span>${pl(k, 'juego', 'juegos')}</span></div>`).join('')}</div>`, '', 'wr-ancho') });
    }
    if (s.conHoras.length && s.minutos >= 60) {
      const l = s.conHoras, max = minutosDe(l[0]), h = s.minutos / 60;
      out.push({ id: 'horas', html: marco(
        `<div class="wr-kicker">Horas que llevas en total</div><div class="wr-big wr-big-h"><span data-count="${Math.round(h)}">${nf(Math.round(h))}</span><small>${Math.round(h) === 1 ? 'hora' : 'horas'}</small></div>
         <p class="wr-sub">${l.length > 1 ? `Detectadas desde siempre en los ${nf(l.length)} juegos de este ${per}` : `Detectadas desde siempre en ${esc(l[0].title)}`}${h >= 48 ? `. Son ${pl(Math.floor(h / 24), 'día', 'días')}${Math.round(h % 24) ? ` y ${pl(Math.round(h % 24), 'hora', 'horas')}` : ''} sin parar` : ''}.</p>`
        + datos([l.length > 1 && [horas(s.minutos / l.length), 'de media por juego'], l.length > 1 && l.filter((x) => minutosDe(x) >= 600).length && [l.filter((x) => minutosDe(x) >= 600).length, 'con más de 10 horas']].filter(Boolean)),
        pa('A lo que más horas le has echado', `<ol class="wr-horas">${l.slice(0, 5).map((x, i) => `<li style="--i:${i};--w:${Math.max(2, (minutosDe(x) / max) * 100)}%">${tapa(x)}<div><b>${esc(x.title)}</b><small>${esc(platNombre(x.platform))}</small><span class="wr-bar"><i></i></span></div><strong>${horas(minutosDe(x))}</strong></li>`).join('')}</ol>`), '') });
    }
    if (!mes && n >= 2) {
      const max = Math.max(...s.months), best = s.months.indexOf(max), suyos = conTapa.filter((x) => D.parse(x.first).getMonth() === best), sm = s.dias.filter(([d]) => +d.slice(5, 7) - 1 === best);
      const activos = s.months.filter(Boolean).length;
      out.push({ id: 'meses', html: marco(
        titular('Tu mes más jugón', nombreMes(best), `${pl(max, 'juego', 'juegos')}, el ${Math.round((max / n) * 100)} % de tu año.`)
        + datos([[String(D.parse(sm[0][0]).getDate()), sm[0][1] > 1 ? `de ${D.MONTHS[best]}, tu día más jugón: ${pl(sm[0][1], 'juego', 'juegos')}` : `de ${D.MONTHS[best]}, el primero del mes`], [`${activos}`, activos === 1 ? 'mes con algo anotado' : 'meses con algo anotado']], 'wr-uno'),
        pa('Mes a mes', `<div class="wr-months">${s.months.map((m, i) => `<div style="--i:${i};--h:${max ? (m / max) * 100 : 0}%" class="${i === best ? 'best' : m ? '' : 'nada'}"><p><em>${m || ''}</em><i></i></p><span>${nombreMes(i).slice(0, 3)}</span></div>`).join('')}</div>`),
        fila(suyos, `Lo de ${D.MONTHS[best]}`)) });
    }
    const top = s.top[0] || (mes && conTapa[0]);
    if (top) {
      const resto = s.top.slice(1, 5), c = (top.comments || []).slice().sort((a, b) => b.text.length - a.text.length)[0];
      const notas = s.notas > 1 ? pa(`Tus notas · ${s.media.toLocaleString('es', { maximumFractionDigits: 1 })} ★ de media`, bars([5, 4, 3, 2, 1].map((k) => ({ label: '★'.repeat(k), n: s.porNota[k - 1] })), Math.max(...s.porNota)), 'wr-notas') : '';
      out.push({ id: 'favoritos', html: `<div class="wr-marco wr-mejor ${resto.length || notas ? '' : 'solo'}">
        <div class="wr-mejor-t">${tapa(top)}</div>
        <div class="wr-mejor-x">${titular(s.top[0] ? `Lo mejor de tu ${per}` : `De tu ${per}`, top.title)}
          <p class="wr-sub wr-estrellas">${top.e.rating ? D.stars(top.e.rating) : ''}${top.e.favorite ? ' <span class="wr-heart">♥ Favorito</span>' : ''}</p>
          <p class="wr-sub">${[platNombre(top.platform), top.year, top.developer].filter(Boolean).map(esc).join(' · ')}</p>
          <p class="wr-sub">Anotado el ${diaMes(top.first)}${minutosDe(top) ? `. Llevas ${horas(minutosDe(top))} en total` : ''}.</p>
          ${c ? `<blockquote class="wr-quote wr-quote-sm">${esc(recorta(c.text, 190))}</blockquote>` : ''}</div>
        ${resto.length || notas ? `<div class="wr-mejor-r">${resto.length ? pa('Y también', `<ol class="wr-resto">${resto.map((x, i) => `<li style="--i:${i}">${tapa(x)}<div><b>${esc(x.title)}</b><span>${x.e.rating ? D.stars(x.e.rating) : ''}${x.e.favorite ? ' <i class="wr-heart">♥</i>' : ''}</span></div></li>`).join('')}</ol>`) : ''}${notas}</div>` : ''}
      </div>` });
    }
    const q = s.quote;
    if (q && !(top && q.id === top.id && s.comments === 1)) {
      const x = { title: q.g.title || q.e.title, platform: q.g.platform || q.e.platform, cover: D.coverOf(q.id, q.e, q.g), e: q.e }, otros = s.comentarios.filter((c) => c.text !== q.text).sort((a, b) => b.text.length - a.text.length).slice(0, 2);
      out.push({ id: 'comentario', html: `<div class="wr-marco wr-dicho ${otros.length ? '' : 'solo'}">
        <div class="wr-mejor-t">${tapa(x)}</div>
        <div class="wr-mejor-x"><div class="wr-kicker">Lo que dijiste</div><blockquote class="wr-quote ${q.text.length > 150 ? 'wr-quote-m' : ''}">${esc(recorta(q.text, 300))}</blockquote>
          <p class="wr-sub">Sobre <b>${esc(x.title)}</b>, el ${esc(mes ? diaMes(q.date) : D.fmtDateLong(q.date))}</p>
          ${datos([[s.comments, s.comments === 1 ? 'comentario' : 'comentarios'], [s.words, 'palabras escritas']])}</div>
        ${otros.length ? `<div class="wr-mejor-r">${otros.map((c) => pa('', `<blockquote>${esc(recorta(c.text, 170))}</blockquote><p><b>${esc(c.g.title || c.e.title || '')}</b>${esc(diaMes(c.date))}</p>`, 'wr-otro')).join('')}</div>` : ''}
      </div>` });
    }
    if (s.logros.length || s.cartas.n) {
      const L = s.logros, C = s.cartas, abanico = C.mias.slice(0, 5);
      out.push({ id: 'logros', html: marco(
        (L.length ? `<div class="wr-kicker">Has desbloqueado</div><div class="wr-big wr-big-h"><span data-count="${L.length}">${L.length}</span><small>${L.length === 1 ? 'logro' : 'logros'}</small></div>` : '')
        + (C.n ? (L.length ? `<p class="wr-sub">Y de los sobres, <b>${pl(C.n, 'carta nueva', 'cartas nuevas')}</b>.</p>` : `<div class="wr-kicker">De los sobres</div><div class="wr-big wr-big-h"><span data-count="${C.n}">${nf(C.n)}</span><small>${C.n === 1 ? 'carta nueva' : 'cartas nuevas'}</small></div>`) : '')
        + (abanico.length && L.length ? `<div class="wr-abanico" style="--n:${abanico.length}">${abanico.map((c, i) => `<img src="${esc(c.url)}" alt="" style="--k:${i - (abanico.length - 1) / 2}">`).join('')}</div>` : ''),
        L.length ? pa(L.length > 10 ? 'Los últimos' : 'Tus logros', `<div class="wr-logros">${L.slice(0, 10).map((a, i) => `<div style="--i:${i}">${P.avatarHtml(a.avatar.id, 'pf-avatar-sm')}<span><b>${esc(a.title)}</b><small>${esc(a.desc)}</small></span></div>`).join('')}</div>`)
          : `<div class="wr-abanico grande" style="--n:${abanico.length}">${abanico.map((c, i) => `<img src="${esc(c.url)}" alt="" style="--k:${i - (abanico.length - 1) / 2}">`).join('')}</div>`, '') });
    }
    const avatar = P && P.data.avatar ? P.avatarHtml(P.data.avatar, 'wr-av') : '';
    if (!mes) {
      const porque = [s.platforms[0] && ['Tu consola', s.platforms[0].name], s.genres[0] && ['Tu género', s.genres[0][0]], s.sagas[0] && ['Tu saga', s.sagas[0].name], s.estudios[0] && s.estudios[0][1] > 1 && ['Tu estudio', s.estudios[0][0]],
        s.avgYear && s.year - s.avgYear > 1 && ['Edad media de tus juegos', `${s.year - s.avgYear} años`], n > 3 && ['Tu día de la semana', s.semana[0][0][0].toUpperCase() + s.semana[0][0].slice(1)]].filter(Boolean);
      out.push({ id: 'perfil', html: `<div class="wr-perfil">${avatar}
        <div><div class="wr-kicker">Así has jugado en ${s.year}</div><div class="wr-title wr-xl wr-persona">${esc(pTitle)}</div><p class="wr-sub">${esc(pText)}</p></div>
        <dl class="wr-porque">${porque.map(([t, v], i) => `<div style="--i:${i}"><dt>${t}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></div>` });
    }
    const max = Math.max(...s.months);
    out.push({ id: 'resumen', final: true, html: `
      <div class="wr-card">
        <div class="wr-card-i">
          <header>${avatar}<span><b>${esc((P && P.data.name) || 'Mi ' + per)}</b>${mes ? '' : `<small>${esc(pTitle)}</small>`}</span></header>
          <b class="wr-card-year ${mes ? 'mes' : ''}">${mes ? nombreMes(s.month) : s.year}</b>
          ${datos([[n, n === 1 ? 'juego' : 'juegos'], [s.finished, s.finished === 1 ? 'terminado' : 'terminados'], [s.platforms.length, s.platforms.length === 1 ? 'consola' : 'consolas'],
            s.minutos >= 60 ? [horas(s.minutos), 'llevas en ellos'] : null, s.logros.length ? [s.logros.length, s.logros.length === 1 ? 'logro' : 'logros'] : null, s.media ? [`${s.media.toLocaleString('es', { maximumFractionDigits: 1 })} ★`, 'nota media'] : null].filter(Boolean))}
          <dl class="wr-card-f">${[s.platforms[0] && ['Consola', s.platforms[0].name], s.genres[0] && ['Género', s.genres[0][0]], s.sagas[0] && ['Saga', s.sagas[0].name], top && ['Lo mejor', top.title]].filter(Boolean).map(([t, v]) => `<div><dt>${t}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
          ${mes ? '' : `<div class="wr-card-m">${s.months.map((m, i) => `<div style="--h:${max ? (m / max) * 100 : 0}%"><i></i><span>${nombreMes(i)[0]}</span></div>`).join('')}</div>`}
          <footer>relicario<span>${mes ? cuando : ''}</span></footer>
        </div>
        ${muro(conTapa, mes ? 15 : 24)}
      </div>` });
    return out;
  }

  // ---------- Encajar las carátulas ----------
  // Cada una tiene su forma (DS casi cuadrada, PS2 alta, N64 apaisada). El muro prueba en cuántas filas llenan mejor su hueco sin
  // recortar ninguna; las filas sueltas se quedan con las que caben enteras.
  async function encaja(root) {
    const grupos = [...root.querySelectorAll('.wr-muro, .wr-fila')], de = root.firstElementChild;
    await Promise.all(grupos.map(async (g) => {
      const ns = [...g.children];
      await Promise.race([Promise.all(ns.map((n) => { const im = n.querySelector('img'); return im && im.decode().catch(() => {}); })), new Promise((ok) => setTimeout(ok, 6000))]);
      if (!g.isConnected || root.firstElementChild !== de || !g.clientHeight) return;
      const vw = parseFloat(getComputedStyle(g).columnGap) || 0, W = g.clientWidth, H = g.clientHeight;
      const forma = (n) => { const im = n.querySelector('img'); return im && im.naturalWidth && im.style.display !== 'none' ? Math.min(1.5, Math.max(.55, im.naturalWidth / im.naturalHeight)) : .75; };
      const f = ns.map(forma);
      if (g.classList.contains('wr-fila')) {
        const pie = ns[0] && ns[0].querySelector('figcaption') ? ns[0].querySelector('figcaption').offsetHeight : 0, h = H - pie;
        let x = 0, k = 0, fuera = 0; // si una no cabe se prueba con las siguientes, hasta que queda poco hueco
        ns.forEach((n, i) => { const w = f[i] * h; if (fuera > 8 || x + w > W + 1) { fuera++; n.remove(); return; } x += w + vw; k++; n.style.setProperty('--h', h + 'px'); n.style.setProperty('--r', f[i]); });
        if (!fuera) g.parentNode.style.justifySelf = 'start'; // pocas: la caja, a su medida
        if (fuera && k > 1) g.style.columnGap = Math.min(vw * 2.6, vw + (W - x + vw) / (k - 1)) + 'px';
      } else {
        let mejor = null;
        for (let k = 1; k <= 8; k++) for (let n = ns.length; n >= (ns.length <= 6 ? ns.length : Math.max(6, ns.length - 8)); n--) { // con pocas, salen todas
          if (n < k) continue;
          const total = f.slice(0, n).reduce((a, b) => a + b, 0), filas = []; let cur = [], s = 0, i = 0;
          for (; i < n; i++) { if (cur.length && filas.length < k - 1 && s + f[i] / 2 > total / k) { filas.push(cur); cur = []; s = 0; } cur.push(f[i]); s += f[i]; }
          filas.push(cur);
          const hs = filas.map((r) => (W - vw * (r.length - 1)) / r.reduce((a, b) => a + b, 0)), alto = hs.reduce((a, b) => a + b, 0) + vw * (filas.length - 1), z = Math.min(1, H / alto);
          const nota = z * Math.min(1, alto / H) - .25 * (Math.max(...hs) / Math.min(...hs) - 1) + .012 * n;
          if (!mejor || nota > mejor.nota) mejor = { nota, n, filas, hs, z };
        }
        if (!mejor) return;
        const { filas, hs, z } = mejor, alto = hs.reduce((a, b) => a + b * z, 0) + vw * z * (filas.length - 1); let i = 0, y = (H - alto) / 2;
        filas.forEach((r, k) => { const h = hs[k] * z; let x = (W - W * z) / 2; for (const a of r) { const n = ns[i++]; n.style.cssText += `;left:${x / W * 100}%;top:${y / H * 100}%;width:${a * h / W * 100}%;height:${h / H * 100}%`; x += a * h + vw * z; } y += h + vw * z; });
        ns.slice(i).forEach((n) => n.remove());
      }
      g.classList.add('lista');
    }));
  }
  const monthName = nombreMes;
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
    list = slides(s);
    el.innerHTML = `
      <div class="wr-progress">${list.map(() => '<i><b></b></i>').join('')}</div>
      <div class="wr-slides">${list.map((x, i) => `<section class="wr-slide" data-slide="${x.id}" style="--k:${i};${x.style || ''}">${x.html}</section>`).join('')}</div>`;
    go(0);
    encaja(el);
  }
  function go(i, igual) {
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
    if (!igual) countUp(el.querySelectorAll('.wr-slide')[cur]);
    clearTimeout(timer);
    if (!list[cur].final && !paused) timer = setTimeout(() => go(cur + 1), opts().slideSeconds * 1000);
  }
  function countUp(slide) {
    slide.querySelectorAll('[data-count]').forEach((n) => {
      const to = +n.dataset.count, t0 = performance.now(), dur = 1100;
      const step = (now) => {
        const k = Math.min(1, (now - t0) / dur), v = Math.round(to * (1 - Math.pow(1 - k, 3)));
        n.textContent = nf(v);
        if (k < 1 && slide.classList.contains('active')) requestAnimationFrame(step); else n.textContent = nf(to);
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
    if (!list.length || !B.saveScreenshot) return;
    const suf = list[cur].final ? '' : '-' + list[cur].id;
    clearTimeout(timer);
    el.classList.add('wr-capturing');
    await new Promise((r) => setTimeout(r, 80));
    try {
      const where = await B.saveScreenshot((month != null ? `resumen-${year}-${String(month + 1).padStart(2, '0')}` : `resumen-${year}`) + suf);
      D.toast(where ? `Imagen guardada en ${where}` : 'No se ha podido guardar la imagen');
    } catch (e) { D.toast('No se ha podido guardar la imagen'); }
    el.classList.remove('wr-capturing');
    if (B.screen === 'wrapped' && list[cur] && !list[cur].final) go(cur, true); // sigue pasando
  }

  // Recién arrancada la app, los logros y las cartas pueden estar aún leyéndose: se pinta ya y, cuando llegan, se repinta donde estabas.
  let leido = false;
  function abre(screenEl) {
    render(screenEl);
    if (leido) return;
    const P = window.Profile, S = window.RelicarioSobres;
    Promise.all([P && P.listo, S && S.leidas]).catch(() => {}).then(() => {
      if (leido) return;
      leido = true;
      if (B.screen !== 'wrapped' || !list.length || el.classList.contains('wr-capturing')) return;
      const id = list[cur].id;
      render(el);
      const i = list.findIndex((x) => x.id === id);
      if (i > 0) go(i, true);
    });
  }

  B.registerScreen('wrapped', {
    render: abre,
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

  window.Wrapped = { open, openMonth, stats, persona, legible };
})();
