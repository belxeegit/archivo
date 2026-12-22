// 2.1.0: paneles de los apartados personalizados (Descubrir, Leer y escuchar, Mi colección).
// Antes todos los paneles enseñaban un abanico de carátulas. Ahora cada uno se dibuja según lo que es, en tres estilos
// que se eligen en Ajustes → Pantalla y tema → «Paneles de los apartados» (config.ui.panelStyle):
//  · 'previa' (de serie): Vista previa. Lo que hay dentro, en pequeño: el buscador, la saga en su línea de años, el
//    calendario de hoy, la ruleta, el disco que suena, tus revistas, los titulares, un manual abierto…
//  · 'linea': Ilustración de línea. Un dibujo fino y sobrio sobre el color de la sección.
//  · 'sangre': Imagen a sangre. El panel entero es una imagen con un detalle propio.
//  · 'caratulas': como antes (las carátulas en abanico), sin tocar nada.
// Sobres, Álbum, Avatares y Vitrina ya tienen su propio dibujo y se quedan como estaban en los tres estilos.
// app.js llama a RelicarioPaneles.art(estilo, panel, ctx) desde hubArt() y a RelicarioPaneles.after(host) al pintar.
(() => {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const url = (s) => `url('${esc(s).replace(/'/g, '%27')}')`;
  const OWN = new Set(['sobres', 'album', 'avatares', 'vitrina', 'coleccion']); // ya tienen su dibujo
  // Color de cada sección (las del menú ya traen el suyo; este es el del trazo de color de la ilustración).
  const ACC = { buscar: '#8fb2ff', sagas: '#c7a6ff', estudios: '#9fdc9f', musica: '#ff9fd6', hoy: '#ffc06a', museo: '#a9c0ff', ruleta: '#ff8f86',
    quiz: '#f0c75e', cancion: '#8fd0ff', escuchar: '#7ee0a8', revistas: '#ffcf7a', noticias: '#ff8f86', manuales: '#c9df8a', estanterias: '#e8b98a', tiempo: '#ffc06a', tierlists: '#e3c178', captura: '#9fd3ff', bingo: '#7fd6c8', higherlower: '#ff9aa8' };
  const BASE = { quiz: '#8a6a1e', cancion: '#1e3f5a', escuchar: '#1f6b4a', revistas: '#7a5a2e', noticias: '#7a2e3a', captura: '#24405a', bingo: '#1e4a5a', higherlower: '#5a1e2e' };

  // ---------- Datos (siempre del archivo; si falta algo, se tira de otra cosa) ----------
  let C = null; // ctx de app.js
  const games = () => (C.lib.games || []);
  const shotOf = (g) => (g && ((g.screenshots && g.screenshots[0]) || g.cover)) || '';
  const platName = (id) => ((C.lib.platforms || []).find((p) => p.id === id) || {}).name || '';
  const bySize = (a, b) => b.games.filter((g) => g.cover).length - a.games.filter((g) => g.cover).length;
  // Lo famoso primero (como en el quiz): cuantas más versiones y más arte tiene un juego, más conocido suele ser.
  const fame = (g) => ((g.versions && g.versions.length) || 1) + ((g.art && g.art.length) || 0) / 4;
  let sagaTop = null, sagaLib = null;
  function topSagas() {
    if (sagaTop && sagaLib === C.lib) return sagaTop;
    try {
      const l = [...(C.sagas().list || [])].filter((s) => new Set(s.games.filter((g) => g.cover && g.year).map((g) => g.year)).size >= 3);
      const sc = new Map(l.map((s) => [s, s.games.reduce((n, g) => n + fame(g), 0)]));
      sagaTop = l.sort((a, b) => sc.get(b) - sc.get(a)); sagaLib = C.lib;
    } catch (e) { sagaTop = []; }
    return sagaTop;
  }
  // Tres entregas repartidas (la primera, una del medio y la última), con carátula y años distintos.
  function sagaPicks(s) {
    const gs = [], ys = new Set();
    for (const g of s.games) if (g.cover && g.year && !ys.has(g.year)) { ys.add(g.year); gs.push(g); }
    if (gs.length <= 3) return gs;
    return [gs[0], gs[Math.floor(gs.length / 2)], gs[gs.length - 1]];
  }
  function topEntity(kind) {
    try {
      const l = C.entityList(kind).map((e) => ({ e, gs: [...e.games].filter((g) => g.cover) })).filter((x) => x.gs.length >= 3);
      l.sort((a, b) => b.gs.length - a.gs.length);
      return l[0] || null;
    } catch (e) { return null; }
  }
  const short = (t) => String(t || '').replace(/\(.*?\)|\[.*?\]/g, '').split(/\s*:\s+|\s+[-–]\s+/)[0].trim();
  const decade = (y) => (y ? `Años ${String(Math.floor(y / 10) * 10).slice(2)}` : '');
  function todayPick() {
    try { const t = C.todayGames().filter((g) => g.cover); if (t.length) return t[Math.floor(t.length / 2)]; } catch (e) { /* nada */ }
    return null;
  }
  const nowMusic = () => { try { return window.MusicaPantalla && window.MusicaPantalla.nowInfo ? window.MusicaPantalla.nowInfo() : null; } catch (e) { return null; } };
  const ostGame = () => { const t = games().filter((g) => g.cover && g.soundtracks && g.soundtracks.length); return t[0] || null; };
  const mags = (n) => { try { return window.RelicarioRevistas ? window.RelicarioRevistas.covers(n) : []; } catch (e) { return []; } };
  const news = (n) => { try { return window.RelicarioNoticias ? window.RelicarioNoticias.top(n) : []; } catch (e) { return []; } };
  const manualGame = () => { const t = games().filter((g) => g.manualPages && g.manualPages.length); return t.length ? t[Math.floor(t.length / 3)] : null; };
  const pickGames = (seed, n, from) => { const srcs = C.pickCovers(seed, n, from); const m = new Map(games().map((g) => [g.cover, g])); return srcs.map((s) => m.get(s)).filter(Boolean); };
  const shelfPick = (n) => { try { const gs = C.shelves().flatMap(C.shelfGames).filter((g) => g.cover); return gs.length ? gs.slice(0, n) : pickGames('estanterias', n); } catch (e) { return pickGames('estanterias', n); } };
  // 2.2.1: Tierlists. Las filas de tu última tierlist; si aún no tienes ninguna, una de ejemplo con juegos conocidos.
  function tierRows() {
    try { const p = window.RelicarioTierlists && window.RelicarioTierlists.preview(); if (p && p.some((r) => r.covers.length)) return p; } catch (e) { /* nada */ }
    const T = (window.RelicarioTierlists && window.RelicarioTierlists.ROWS) || [{ label: 'S', color: '#e3c178' }, { label: 'A', color: '#c9d3e6' }, { label: 'B', color: '#9fb0cc' }];
    const cs = C.pickCovers('tierlists', 10);
    return [[0, 4], [4, 7], [7, 9]].map(([a, b], i) => ({ label: T[i].label, color: T[i].color, covers: cs.slice(a, b) }));
  }
  const photos = (n) => (C.lib.platforms || []).filter((p) => p.photo).slice(0, n);

  // ---------- A · Vista previa ----------
  const img = (src, cls = '', st = '') => (src ? `<img class="${cls}" src="${esc(src)}" alt="" decoding="async"${st ? ` style="${st}"` : ''}>` : `<i class="${cls} pn-empty"${st ? ` style="${st}"` : ''}></i>`);
  const LUPA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/></svg>';
  function wheel(srcs) {
    const n = srcs.length;
    const pt = (a) => { const r = (a - 90) * Math.PI / 180; return `${(50 + 75 * Math.cos(r)).toFixed(2)}% ${(50 + 75 * Math.sin(r)).toFixed(2)}%`; };
    return srcs.map((s, i) => { const a0 = i * 360 / n, a1 = (i + 1) * 360 / n; return `<i style="background-image:${url(s)};clip-path:polygon(50% 50%,${pt(a0)},${pt((a0 + a1) / 2)},${pt(a1)})"></i>`; }).join('');
  }
  const wave = (n, seed) => { let s = ''; let h = seed; for (let i = 0; i < n; i++) { h = (h * 9301 + 49297) % 233280; s += `<i style="height:${(18 + Math.abs(Math.sin(i * 0.55)) * 60 + (h / 233280) * 22).toFixed(1)}%"></i>`; } return s; };
  // 2.15.0: «Adivina la canción»: un vinilo negro con «?» y el aro de los seis tramos (1-2-4-7-11-16 s), dos ya oídos.
  const hqDisc = (acc) => { const R = 46, C = 2 * Math.PI * R, S = [1, 2, 4, 7, 11, 16];
    const arcs = S.map((t, i) => { const a = i ? S[i - 1] : 0; return `<circle r="${R}" fill="none" stroke="${i < 2 ? acc : 'rgba(255,255,255,.14)'}" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="${(((t - a) / 16) * C - 3).toFixed(1)} ${C.toFixed(1)}" stroke-dashoffset="${(-(a / 16) * C).toFixed(1)}"/>`; }).join('');
    return `<svg class="pa-hq" viewBox="-50 -50 100 100"><g transform="rotate(-90)">${arcs}</g><circle r="39" fill="#07080c" stroke="rgba(255,255,255,.12)"/>${[30, 26, 22, 34].map((r) => `<circle r="${r}" fill="none" stroke="rgba(255,255,255,.06)"/>`).join('')}<circle r="14" fill="#e9ecf2"/><text y="5.6" text-anchor="middle" font-size="16" font-weight="700" fill="#0a0c14" font-family="var(--bs-font-title, sans-serif)">?</text></svg>`; };
  const fit = (inner, w) => `<div class="pn-zone"><div class="pn-fit"${w ? ` style="width:calc(${w} * var(--vw))"` : ''}>${inner}</div></div>`;
  const PREVIA = {
    buscar() {
      const s = topSagas()[1] || topSagas()[0];
      const gs = s ? sagaPicks(s) : pickGames('buscar', 3), g = gs[0];
      const word = (s ? short(s.name) : short(g && g.title)).toLowerCase();
      const chips = [g && platName(g.platform), g && decade(g.year), s ? `${s.games.length} juegos` : ''].filter(Boolean);
      return fit(`<div class="pa-srch">${LUPA}<span>${esc(word)}<i class="pa-caret"></i></span></div>
        <div class="pa-chips">${chips.map((c) => `<span>${esc(c)}</span>`).join('')}</div>
        <div class="pa-res">${gs.slice(0, 3).map((x) => img(x.cover)).join('')}</div>`);
    },
    sagas() {
      const s = topSagas()[0]; if (!s) return '';
      const gs = sagaPicks(s);
      return fit(`<div class="pa-tl"></div>${gs.map((g, i) => `<div class="pa-sg" style="left:calc(${i * 6} * var(--vw))">${img(g.cover, '', `margin-bottom:calc(${i * 1.6} * var(--vw))`)}<b>${esc(g.year)}</b></div>`).join('')}
        <div class="pa-sgname">${esc(s.name)}</div>`);
    },
    estudios() {
      const t = topEntity('company'); if (!t) return '';
      return fit(`<div class="pa-who">${esc(t.e.name)}<small>${t.e.games.size.toLocaleString('es')} juegos en el archivo</small></div>
        <div class="pa-mini">${t.gs.slice(0, 4).map((g) => img(g.cover)).join('')}</div>`);
    },
    musica() {
      const t = topEntity('person'); if (!t) return '';
      const ts = [...new Set(t.gs.map((g) => short(g.title)))].slice(0, 3).join(' · ');
      return fit(`<div class="pa-who">${esc(t.e.name)}<small>${esc(ts)}</small></div><div class="pa-wave">${wave(44, 7)}</div>`);
    },
    hoy() {
      const d = new Date(), g = todayPick() || pickGames('hoy', 1)[0];
      return fit(`<div class="pa-cal"><span>${esc(C.MONTHS_ES[d.getMonth()])}</span><b>${d.getDate()}</b></div>
        ${g ? `${img(g.cover, 'pa-cv', 'left:calc(8.6 * var(--vw));top:calc(.6 * var(--vw));width:calc(8.6 * var(--vw));height:calc(6.6 * var(--vw));transform:rotate(3deg)')}${g.year && todayPick() ? `<span class="pa-year">${esc(g.year)}</span>` : ''}` : ''}`);
    },
    museo() {
      const ps = photos(2); if (!ps.length) return '';
      return fit(`<div class="pa-beam"></div><div class="pa-ped"></div>${ps.map((p, i) => `<img class="pa-cons pa-cons-${ps.length === 1 ? 'c' : i}" data-pn-photo="${esc(p.photo)}" src="${esc(p.photo)}" alt="">`).join('')}`);
    },
    ruleta() {
      const srcs = C.pickCovers('ruleta', 8); if (srcs.length < 3) return '';
      return fit(`<div class="pa-ptr"></div><div class="pa-wheel">${wheel(srcs)}</div>`);
    },
    quiz() {
      const src = C.pickCovers('quiz-' + new Date().toDateString(), 1)[0]; if (!src) return '';
      return fit(`<canvas class="pa-pix" data-pn-pix="${esc(src)}" width="16" height="12"></canvas><div class="pa-qm">?</div>
        <div class="pa-tries"><i class="u"></i><i class="u"></i><i></i><i></i><i></i></div>`);
    },
    // 2.19.0: «Higher or Lower»: dos carátulas cara a cara, la de la izquierda con su cifra y la otra con ▲ ▼.
    higherlower() {
      const cs = C.pickCovers('higherlower-' + new Date().toDateString(), 2); if (cs.length < 2) return '';
      return fit(`<div class="pa-hl">${img(cs[0])}<b>11,9 M</b></div><div class="pa-hl r">${img(cs[1])}<span><i>▲</i><i>▼</i></span></div><div class="pa-hl-vs">VS</div>`);
    },
    // 2.18.0: Bingo. La cuadrícula de 3 × 3 con algunas casillas ya puestas (las de tu cartón de hoy, si lo has empezado).
    bingo() {
      const pv = window.RelicarioBingo && window.RelicarioBingo.preview ? window.RelicarioBingo.preview() : null;
      const own = pv ? pv.covers : [];
      const fill = own.some(Boolean) ? own : (() => { const c = C.pickCovers('bingo-' + new Date().toDateString(), 4); return [c[0], '', c[1], '', c[2], '', '', c[3], ''].map((x) => x || ''); })();
      return fit(`<div class="pa-bn">${fill.map((src) => (src ? `<i style="background-image:${url(src)}"></i>` : '<i class="e"></i>')).join('')}</div>`);
    },
    cancion() {
      return fit(`${hqDisc('#8fd0ff')}<div class="pa-hq-s">${[1, 2, 4, 7, 11, 16].map((t, i) => `<i class="${i < 2 ? 'u' : ''}">${t}s</i>`).join('')}</div>`);
    },
    escuchar() {
      const m = nowMusic(), g = m ? null : ostGame();
      const cover = (m && m.cover) || (g && g.cover) || C.pickCovers('escuchar', 1)[0];
      const title = m ? m.title : g ? ((g.soundtracks[0] && g.soundtracks[0].title) || 'Banda sonora') : 'Tus canciones';
      const sub = m ? [m.game, (m.composers || [])[0]].filter(Boolean).join(' · ') : g ? short(g.title) : 'Bandas sonoras de tus juegos';
      let t = { t: 0, d: 0 }; try { t = window.Music && window.Music.time ? window.Music.time() : t; } catch (e) { /* nada */ }
      const pct = t.d ? Math.round((t.t / t.d) * 100) : 38;
      return fit(`<div class="pa-sleeve" style="background-image:${url(cover)}"></div><div class="pa-vinyl" style="--lab:${url(cover)}"></div>
        <div class="pa-np"><b>${esc(title)}</b><small>${esc(sub)}</small>${m ? `<div class="pa-bar"><i style="width:${pct}%"></i></div>` : ''}</div>`, 25);
    },
    revistas() {
      const ms = mags(3);
      if (ms.length) return fit(ms.map((src, i) => `<div class="pa-mag pa-mag-${i}"><img src="${esc(src)}" alt=""></div>`).join(''));
      const gs = pickGames('revistas', 3);
      return fit(gs.map((g, i) => `<div class="pa-mag pa-mag-${i} pa-mag-gen">${img(shotOf(g))}<b></b></div>`).join(''));
    },
    noticias() {
      const ns = news(2);
      const rows = ns.length ? ns.map((n) => ({ img: n.img, tag: [n.src, n.ago].filter(Boolean).join(' · '), title: n.title }))
        : pickGames('noticias', 2).map((g, i) => ({ img: shotOf(g), tag: i ? 'Medios en español e inglés' : 'Lo que pasa hoy', title: i ? 'Vandal, 3DJuegos, IGN, Eurogamer…' : 'Las noticias del día, con mando' }));
      return fit(rows.map((r, i) => `<div class="pa-nw" style="top:calc(${0.4 + i * 4.5} * var(--vw))${i ? ';opacity:.7' : ''}">${img(r.img)}<div><small>${esc(r.tag)}</small><b>${esc(r.title)}</b></div></div>`).join(''), 22);
    },
    manuales() {
      const g = manualGame() || pickGames('manuales', 1)[0]; if (!g) return '';
      const p = g.manualPages || [];
      if (p.length >= 2) return fit(`<div class="pa-book pa-book-real">${img(p[0])}${img(p[1])}</div>`);
      return fit(`<div class="pa-book"><div class="pa-pg"><h4>Cómo jugar</h4>${img(shotOf(g))}<i class="ln"></i><i class="ln" style="width:70%"></i></div>
        <div class="pa-pg"><h4>Controles</h4><i class="ln"></i><i class="ln" style="width:80%"></i><i class="ln"></i><i class="ln" style="width:60%"></i><i class="ln"></i><i class="ln" style="width:75%"></i></div></div>`);
    },
    // 2.17.0: «Adivina la captura»: una captura de un juego con los seis intentos debajo.
    captura() {
      const g = pickGames('captura-' + new Date().toDateString(), 6).find((x) => x.screenshots && x.screenshots.length); if (!g) return '';
      return fit(`<div class="pa-qc"><div class="pa-qc-shot" style="background-image:${url(shotOf(g))}"></div><div class="pa-qc-row">${[0, 1, 2, 3, 4, 5].map((i) => `<i class="${i < 2 ? 'u' : ''}"></i>`).join('')}</div></div>`);
    },
    tierlists() {
      const rows = tierRows(); if (!rows.some((r) => r.covers.length)) return '';
      return fit(`<div class="pa-tk">${rows.map((r) => `<div class="pa-tk-row" style="--c:${esc(r.color)}"><b>${esc(r.label)}</b>${r.covers.slice(0, 5).map((s) => img(s)).join('')}</div>`).join('')}</div>`);
    },
    estanterias() {
      const gs = shelfPick(9); if (!gs.length) return '';
      return fit(`<div class="pa-shelf"></div>${gs.map((g, i) => `<i class="pa-spine" style="left:calc(${0.6 + i * 1.8} * var(--vw));height:calc(${6.4 + ((i * 37) % 5) * 0.35} * var(--vw));background-image:${url(g.cover)}"></i>`).join('')}`);
    },
  };

  // ---------- B · Ilustración de línea ----------
  const st = 'fill="none" stroke="#f1ead8" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"';
  const ac = 'fill="none" stroke="var(--pn-acc)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"';
  const txt = (x, y, t, fill = '#f1ead8') => `<text x="${x}" y="${y}" text-anchor="middle" fill="${fill}" font-size="8" font-weight="700" font-family="Manrope, sans-serif">${esc(t)}</text>`;
  const SVG = {
    buscar: () => `<rect x="18" y="18" width="62" height="44" rx="3" ${st} opacity=".45"/><rect x="30" y="30" width="62" height="44" rx="3" ${st} opacity=".7"/><circle cx="96" cy="56" r="26" ${st}/><circle cx="96" cy="56" r="20" ${ac} opacity=".6"/><path d="M115 75l22 22" ${st} stroke-width="5"/>`,
    sagas: () => { const s = topSagas()[0], ys = s ? sagaPicks(s).map((g) => g.year) : ['', '', ''];
      return `<path d="M20 80H140" ${st} opacity=".4"/><rect x="18" y="52" width="30" height="22" rx="2" ${st}/><rect x="64" y="40" width="34" height="26" rx="2" ${st}/><rect x="112" y="26" width="38" height="30" rx="2" ${ac}/><circle cx="33" cy="80" r="3" fill="#f1ead8"/><circle cx="81" cy="80" r="3" fill="#f1ead8"/><circle cx="131" cy="80" r="3" fill="var(--pn-acc)"/><path d="M33 74v6M81 66v14M131 56v24" ${st}/>${txt(33, 98, ys[0] || '')}${txt(81, 98, ys[1] || '')}${txt(131, 98, ys[2] || '')}`; },
    estudios: () => `<path d="M22 96V50l30-16v62M52 96V24h44v72M96 96V44l40 14v38M14 96h132" ${st}/><path d="M62 36h8M78 36h8M62 50h8M78 50h8M62 64h8M78 64h8" ${st} opacity=".7"/><path d="M68 96V80h12v16" ${ac}/><path d="M106 62h6M120 66h6M106 76h6M120 80h6" ${st} opacity=".6"/>`,
    musica: () => `<path d="M10 34h140M10 46h140M10 58h140M10 70h140M10 82h140" ${st} opacity=".35"/><ellipse cx="40" cy="76" rx="8" ry="5.5" fill="var(--pn-acc)"/><path d="M48 76V34" ${ac}/><ellipse cx="78" cy="64" rx="8" ry="5.5" fill="#f1ead8"/><ellipse cx="112" cy="58" rx="8" ry="5.5" fill="#f1ead8"/><path d="M86 64V28l34-7v37" ${st}/><path d="M86 36l34-7" ${st} stroke-width="5"/>`,
    hoy: () => `<rect x="40" y="16" width="80" height="84" rx="6" ${st}/><path d="M40 36h80" ${st}/><path d="M58 10v12M102 10v12" ${st}/><text x="80" y="84" text-anchor="middle" fill="var(--pn-acc)" font-size="40" font-family="var(--bs-font-title, sans-serif)" font-weight="700">${new Date().getDate()}</text>`,
    museo: () => `<path d="M80 10l62 26H18z" ${st}/><path d="M24 42h112M24 98h112M18 104h124" ${st}/><path d="M34 48v44M56 48v44M104 48v44M126 48v44" ${st} opacity=".7"/><rect x="66" y="64" width="28" height="16" rx="4" ${ac}/><circle cx="73" cy="72" r="2" fill="var(--pn-acc)"/><path d="M86 69v6M83 72h6" ${ac}/>`,
    ruleta: () => { const P = (a, r) => `${(80 + r * Math.cos(a)).toFixed(1)} ${(58 + r * Math.sin(a)).toFixed(1)}`;
      return `<circle cx="80" cy="58" r="44" ${st}/><circle cx="80" cy="58" r="6" ${st}/>${Array.from({ length: 8 }, (_, i) => `<path d="M${P(i * Math.PI / 4, 6)}L${P(i * Math.PI / 4, 44)}" ${st} opacity=".6"/>`).join('')}<path d="M80 58L${P(-1.96, 44)}A44 44 0 0 1 ${P(-1.18, 44)}Z" fill="var(--pn-acc)" opacity=".35"/><path d="M72 4h16l-8 12z" fill="var(--pn-acc)"/>`; },
    quiz: () => `<rect x="26" y="14" width="108" height="82" rx="4" ${st} opacity=".5"/>${[[42, 26], [54, 26], [42, 38], [66, 50], [90, 62], [102, 74], [114, 26], [114, 38]].map(([x, y]) => `<rect x="${x}" y="${y}" width="12" height="12" fill="#f1ead8" opacity=".18"/>`).join('')}<path d="M66 44c0-10 6-16 15-16s15 6 15 14c0 10-14 11-14 22" ${ac} stroke-width="5"/><circle cx="82" cy="80" r="3.5" fill="var(--pn-acc)"/>`,
    cancion: () => { const R = 40, Cc = 2 * Math.PI * R, S = [1, 2, 4, 7, 11, 16];
      return `<g transform="translate(62 56) rotate(-90)">${S.map((t, i) => { const a = i ? S[i - 1] : 0; return `<circle r="${R}" ${i < 2 ? ac : st} opacity="${i < 2 ? 1 : 0.35}" stroke-dasharray="${(((t - a) / 16) * Cc - 4).toFixed(1)} ${Cc.toFixed(1)}" stroke-dashoffset="${(-(a / 16) * Cc).toFixed(1)}"/>`; }).join('')}</g><circle cx="62" cy="56" r="30" ${st}/><circle cx="62" cy="56" r="20" ${st} opacity=".35"/><circle cx="62" cy="56" r="10" ${ac}/><path d="M118 22v40" ${st}/><ellipse cx="112" cy="64" rx="7" ry="5" fill="var(--pn-acc)"/><path d="M118 22l18 6" ${st}/>`; },
    escuchar: () => `<circle cx="70" cy="58" r="44" ${st}/><circle cx="70" cy="58" r="32" ${st} opacity=".35"/><circle cx="70" cy="58" r="22" ${st} opacity=".35"/><circle cx="70" cy="58" r="12" ${ac}/><circle cx="70" cy="58" r="2" fill="var(--pn-acc)"/><path d="M146 12v14l-28 50" ${st}/><rect x="110" y="72" width="12" height="8" rx="2" ${st} transform="rotate(-60 116 76)"/><circle cx="146" cy="12" r="5" ${st}/>`,
    revistas: () => `<rect x="30" y="20" width="56" height="78" rx="2" ${st} transform="rotate(-8 58 59)" opacity=".55"/><rect x="66" y="12" width="60" height="84" rx="2" ${st}/><path d="M66 30h60" ${ac}/><path d="M74 22h30" ${ac} stroke-width="4"/><rect x="74" y="38" width="44" height="30" ${st} opacity=".6"/><path d="M74 76h36M74 84h26" ${st} opacity=".6"/>`,
    noticias: () => `<path d="M80 52v46M66 98h28" ${st}/><path d="M80 52l-14 46M80 52l14 46" ${st} opacity=".5"/><circle cx="80" cy="46" r="6" ${ac} fill="var(--pn-acc)"/><path d="M62 28a26 26 0 0 0 0 36M98 28a26 26 0 0 1 0 36" ${st}/><path d="M48 16a44 44 0 0 0 0 60M112 16a44 44 0 0 1 0 60" ${st} opacity=".5"/>`,
    manuales: () => `<path d="M80 24c-16-10-40-10-60-4v74c20-6 44-6 60 4 16-10 40-10 60-4V20c-20-6-44-6-60 4z" ${st}/><path d="M80 24v74" ${st}/><path d="M32 40c12-3 26-3 36 1M32 52c12-3 26-3 36 1M32 64c12-3 26-3 36 1" ${st} opacity=".5"/><rect x="92" y="36" width="36" height="24" rx="2" ${ac}/><path d="M92 70c12-3 26-3 36 1" ${st} opacity=".5"/>`,
    estanterias: () => `<path d="M14 98h132M14 56h132" ${st}/><path d="M22 98V66h10v32M34 98V62h12v36M48 98V68h8v30" ${st}/><path d="M60 98V64l10-2 6 36" ${ac}/><path d="M86 98V70h14v28M102 98V66h10v32" ${st}/><path d="M22 56V26h12v30M36 56V30h10v26M96 56V22h12v34M110 56V28h14v28" ${st} opacity=".6"/>`,
    captura: () => `<rect x="30" y="12" width="100" height="66" rx="4" ${st}/><path d="M42 66l18-20 14 12 12-16 22 24" ${st} opacity=".6"/><circle cx="104" cy="30" r="6" ${ac}/>${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${30 + i * 17.6}" y="86" width="13" height="10" rx="2" ${i < 2 ? ac : st}${i < 2 ? '' : ' opacity=".5"'}/>`).join('')}`,
    tierlists: () => [['S', 26, 4], ['A', 56, 3], ['B', 86, 2]].map(([l, y, n], i) => `<rect x="14" y="${y - 12}" width="132" height="24" rx="3" ${st} opacity=".35"/><path d="M16 ${y - 9}v18" ${i ? st : ac} stroke-width="4"/>${txt(30, y + 4, l, i ? '#f1ead8' : 'var(--pn-acc)').replace('font-size="8"', 'font-size="15"')}${Array.from({ length: n }, (_, k) => `<rect x="${46 + k * 22}" y="${y - 8}" width="16" height="16" rx="2" ${i || k ? st : ac}${i ? ' opacity=".7"' : ''}/>`).join('')}`).join(''),
    bingo: () => `${[0, 1, 2].map((r) => [0, 1, 2].map((c) => `<rect x="${44 + c * 26}" y="${16 + r * 30}" width="22" height="26" rx="2" ${(r === 1 && c === 1) ? ac : st}${(r + c) % 2 ? ' opacity=".45"' : ''}/>`).join('')).join('')}${[0, 1, 2].map((r) => `<circle cx="30" cy="${29 + r * 30}" r="5" ${st} opacity=".6"/>`).join('')}<path d="M117 69l4 4 8-9" ${ac}/>`,
    tiempo: () => `<circle cx="80" cy="58" r="40" ${st}/><path d="M80 30v28l18 12" ${ac}/>`,
    higherlower: () => `<rect x="14" y="20" width="56" height="44" rx="3" ${st}/><rect x="90" y="20" width="56" height="44" rx="3" ${st}/><path d="M80 8v96" ${st} opacity=".35"/><circle cx="80" cy="42" r="11" ${st}/><path d="M24 80h36" ${st} stroke-width="5"/><path d="M108 82l10-10 10 10" ${ac}/><path d="M108 92l10 10 10-10" ${st} opacity=".6"/>`,
  };
  function linea(x) {
    const f = SVG[x.id]; if (!f) return '';
    const bg = C.coversFor(x.id, 1)[0] || '';
    const col = x.color || BASE[x.id] || '#3b4a6b';
    return `<div class="pb-bg" style="--pn-c:${esc(col)}">${bg ? `<i class="pb-tex" style="background-image:${url(bg)}"></i>` : ''}</div>
      <div class="pn-zone pb-zone" style="--pn-acc:${ACC[x.id] || '#f1ead8'}"><svg viewBox="0 0 160 110" class="pb-ill">${f()}</svg></div>`;
  }

  // ---------- C · Imagen a sangre ----------
  const full = (src, cls = '', stl = '') => (src ? `<div class="pc-full ${cls}" style="background-image:${url(src)}${stl ? ';' + stl : ''}"></div>` : '');
  const SANGRE = {
    buscar() {
      const gs = C.pickCovers('buscar-muro', 36); if (gs.length < 8) return '';
      return `<div class="pc-wall">${gs.map((s, i) => `<img src="${esc(s)}" alt=""${i === 14 ? ' class="hit"' : ''} decoding="async">`).join('')}</div>`;
    },
    sagas() {
      const s = topSagas()[0]; if (!s) return '';
      return `<div class="pc-trip">${sagaPicks(s).map((g) => `<div style="background-image:${url(g.cover)}"><b>${esc(g.year)}</b></div>`).join('')}</div>`;
    },
    estudios() {
      const t = topEntity('company'); if (!t) return '';
      return `${full(shotOf(t.gs[0]), 'pc-duo')}<div class="pc-tint" style="--pn-c:#2f7a3a"></div>${fit(`<div class="pc-wm" style="font-size:calc(${Math.min(3, 19 / Math.max(4, t.e.name.length)).toFixed(2)} * var(--vw))">${esc(t.e.name)}</div>`)}`;
    },
    musica() {
      const t = topEntity('person'); if (!t) return '';
      return `${full(shotOf(t.gs[0]))}<div class="pc-tint" style="--pn-c:#8a2c74;opacity:.75"></div><div class="pc-eq">${wave(30, 5)}</div>${fit(`<div class="pc-name">${esc(t.e.name)}</div>`)}`;
    },
    hoy() {
      const d = new Date(), g = todayPick();
      const bg = g ? shotOf(g) : C.pickCovers('hoy', 1)[0];
      return `${full(bg, '', 'filter:brightness(.5) saturate(1.1)')}${fit(`<div class="pc-num">${d.getDate()}</div><div class="pc-mon">${esc(C.MONTHS_ES[d.getMonth()])}${g ? `<small>${esc(g.year)} · ${esc(short(g.title))}</small>` : ''}</div>`)}`;
    },
    museo() {
      const p = photos(3)[1] || photos(1)[0]; if (!p) return '';
      return `<div class="pc-spot" style="--pn-c:${esc(x0.color || '#3b4a6b')}"></div>${fit(`<img class="pc-cons" data-pn-photo="${esc(p.photo)}" src="${esc(p.photo)}" alt="">`)}`;
    },
    ruleta() {
      const srcs = C.pickCovers('ruleta', 10); if (srcs.length < 3) return '';
      return `${full(srcs[0], '', 'filter:blur(calc(1.4 * var(--vw))) brightness(.5) saturate(1.4);inset:-10%')}${fit(`<div class="pa-ptr"></div><div class="pa-wheel pc-wheel">${wheel(srcs)}</div>`)}`;
    },
    quiz() {
      const src = C.pickCovers('quiz-' + new Date().toDateString(), 1)[0]; if (!src) return '';
      return `<canvas class="pc-pix" data-pn-pix="${esc(src)}" width="20" height="14"></canvas>${fit('<div class="pc-q">?</div>')}`;
    },
    higherlower() {
      const cs = C.pickCovers('higherlower-' + new Date().toDateString(), 2); if (cs.length < 2) return '';
      return `<div class="pc-hl">${cs.map((c) => `<div style="background-image:${url(c)}"></div>`).join('')}</div>${fit('<div class="pa-hl-vs pc-hl-vs">VS</div>')}`;
    },
    bingo() {
      const c = C.pickCovers('bingo-' + new Date().toDateString(), 6); if (c.length < 3) return '';
      return `${full(c[0], '', 'filter:blur(calc(1.4 * var(--vw))) brightness(.4) saturate(1.3);inset:-10%')}${fit(`<div class="pa-bn pc-bn">${[c[1], '', c[2], c[3], c[4], '', '', c[5], ''].map((src) => (src ? `<i style="background-image:${url(src)}"></i>` : '<i class="e"></i>')).join('')}</div>`)}`;
    },
    cancion() {
      const src = C.pickCovers('cancion-' + new Date().toDateString(), 1)[0];
      return `${src ? full(src, '', 'filter:blur(calc(1.6 * var(--vw))) brightness(.35) saturate(1.2);inset:-10%') : ''}${fit(hqDisc('#8fd0ff'), 10)}`;
    },
    escuchar() {
      const m = nowMusic(), g = m ? null : ostGame();
      const cover = (m && m.cover) || (g && g.cover) || C.pickCovers('escuchar', 1)[0]; if (!cover) return '';
      const title = m ? m.title : g ? short(g.title) : '';
      return `${full(cover, '', 'filter:blur(calc(1.6 * var(--vw))) brightness(.45) saturate(1.3);inset:-10%')}${fit(`<div class="pa-sleeve pc-sleeve" style="background-image:${url(cover)}"></div><div class="pa-vinyl pc-vinyl" style="--lab:${url(cover)}"></div>${title ? `<div class="pc-song">${esc(title)}${m && m.game ? `<small>${esc(m.game)}</small>` : ''}</div>` : ''}`, 25)}`;
    },
    revistas() {
      const ms = mags(1);
      if (ms.length) return `${full(ms[0], '', 'filter:blur(calc(1.4 * var(--vw))) brightness(.45);inset:-10%')}${fit(`<div class="pc-mag"><img src="${esc(ms[0])}" alt=""></div>`)}`;
      const g = pickGames('revistas', 1)[0];
      return `${full(shotOf(g), 'pc-pxl')}`;
    },
    noticias() {
      const n = news(1)[0], g = n ? null : pickGames('noticias', 1)[0];
      const bg = n ? n.img : shotOf(g);
      return `${full(bg, n ? '' : 'pc-pxl')}<div class="pc-tick"><b>${n ? 'HOY' : 'NOTICIAS'}</b>${esc(n ? n.title : 'Lo que pasa hoy en todo el mundo del videojuego')}</div>`;
    },
    manuales() {
      const g = manualGame() || pickGames('manuales', 1)[0]; if (!g) return '';
      const p = (g.manualPages || [])[0];
      if (p) return `${full(p, '', 'filter:brightness(.4) blur(calc(.3 * var(--vw)));inset:-6%')}${fit(`<div class="pc-page-real">${img(p)}</div>`)}`;
      return `<div class="pc-full" style="background:#1d2410"></div><div class="pc-page">${img(shotOf(g))}<div><h4>Cómo jugar</h4><i class="ln"></i><i class="ln" style="width:80%"></i><i class="ln"></i><i class="ln" style="width:60%"></i><i class="ln"></i></div></div>`;
    },
    captura() {
      const g = pickGames('captura-' + new Date().toDateString(), 6).find((x) => x.screenshots && x.screenshots.length); if (!g) return '';
      return `${full(shotOf(g), 'pc-pxl', 'filter:brightness(.55) saturate(1.1)')}${fit('<div class="pc-q">?</div>')}`;
    },
    tierlists() {
      const r = tierRows()[0]; if (!r || !r.covers.length) return '';
      return `<div class="pc-tk" style="--c:${esc(r.color)}"><b>${esc(r.label)}</b>${r.covers.slice(0, 3).map((s) => `<div style="background-image:${url(s)}"></div>`).join('')}</div>`;
    },
    estanterias() {
      const gs = shelfPick(7); if (!gs.length) return '';
      return `<div class="pc-spines">${gs.map((g) => `<i style="background-image:${url(g.cover)}"></i>`).join('')}</div>`;
    },
  };
  let x0 = {};

  // ---------- Entrada desde app.js ----------
  function art(style, x, ctx) {
    C = ctx; x0 = x || {};
    if (!x || OWN.has(x.id)) return '';
    const col = esc(x.color || BASE[x.id] || '#3b4a6b');
    if (style === 'previa') { const f = PREVIA[x.id]; const h = f ? f() : ''; return h ? `<div class="pn pn-previa" style="--pn-c:${col}">${h}</div>` : ''; }
    if (style === 'linea') { const h = linea(x); return h ? `<div class="pn pn-linea">${h}</div>` : ''; }
    if (style === 'sangre') { const f = SANGRE[x.id]; const h = f ? f() : ''; return h ? `<div class="pn pn-sangre" style="--pn-c:${col}">${h}</div>` : ''; }
    return '';
  }
  // Cada dibujo se hizo para una caja de 17,4 × 9,6 vw y se escala para caber justo encima del título del panel,
  // tenga el título una línea o dos y sea el panel ancho o estrecho. Así nunca pisa el nombre ni la cifra.
  function layout(host) {
    const vw = Math.min(window.innerWidth / 100, window.innerHeight * 0.017778); // = --vw
    host.querySelectorAll('.mg-panel').forEach((p) => {
      const tx = p.querySelector('.mg-tx');
      p.querySelectorAll('.pn-zone').forEach((z) => {
        if (tx) z.style.bottom = Math.max(0, p.clientHeight - tx.offsetTop + 0.7 * vw) + 'px';
        const f = z.querySelector('.pn-fit'); if (!f) return;
        const k = Math.min(z.clientWidth / f.offsetWidth, z.clientHeight / f.offsetHeight, 1.9);
        f.style.setProperty('--k', k > 0 ? k.toFixed(3) : 1);
      });
      if (tx) fitOwn(p, tx, vw);
    });
  }
  // 2.25.2: los paneles con dibujo propio (Sobres, Álbum, Avatares, Vitrina y las carátulas de antes) no se
  // ajustaban a la altura del panel: en ventana pisaban el título o se cortaban por arriba. Si el dibujo no cabe entre el borde
  // de arriba y el título, se encoge y se centra en ese hueco; si cabe, se queda exactamente como estaba.
  const OWN_ART = [['.mg-cards', '.col-card > *'], ['.mg-avs', ':scope > *'], ['.mg-pack', '.mg-pack-in > *'], ['.mg-dorsos', 'i'],
    ['.mg-fanp', '.mg-c'], ['.mg-day', ':scope > *'], ['.mg-vt', '.col-ped > *']];
  function fitOwn(p, tx, vw) {
    const top = 1.1 * vw, end = tx.offsetTop - 0.7 * vw, room = end - top;
    if (room <= 0) return;
    // Medidas sin el aumento del panel elegido (scale 1,02).
    const pr = p.getBoundingClientRect(), z = pr.width / p.offsetWidth || 1;
    const span = (els) => {
      let a = Infinity, b = -Infinity;
      els.forEach((e) => { const r = e.getBoundingClientRect(); if (r.height) { a = Math.min(a, r.top); b = Math.max(b, r.bottom); } });
      return b > a ? { a: (a - pr.top) / z, b: (b - pr.top) / z } : null;
    };
    // Las fotos se ajustan solas a su caja: basta con que la caja acabe encima del título.
    p.querySelectorAll('.mg-photos, .mg-vt').forEach((el) => {
      el.style.height = '';
      if (el.offsetTop + el.offsetHeight > end) el.style.height = (end - el.offsetTop) + 'px';
    });
    OWN_ART.forEach(([sel, kids]) => p.querySelectorAll(sel).forEach((el) => {
      el.style.transform = ''; el.classList.remove('mg-fit');
      const s = span(el.querySelectorAll(kids)); if (!s) return;
      // El sobre, siempre con aire arriba; los demás solo se tocan si de verdad se salen o pisan el título.
      if (sel === '.mg-pack' ? s.a >= top - 1 && s.b <= end + 1 : s.a >= 0 && s.b <= tx.offsetTop) return;
      const k = Math.min(1, room / (s.b - s.a));
      // Se encoge alrededor del centro del dibujo y se lleva al centro del hueco (sin moverlo de lado).
      const mid = (s.a + s.b) / 2;
      el.style.transformOrigin = `50% ${(mid - el.offsetTop).toFixed(1)}px`;
      el.style.transform = `translateY(${((top + end) / 2 - mid).toFixed(1)}px) scale(${k.toFixed(3)})`;
      el.classList.add('mg-fit');
    }));
    // La cuenta atrás va a la derecha, donde no hay título: si no cabe encima, usa el alto entero del panel.
    const t = p.querySelector('.mg-timer');
    if (t) {
      t.classList.remove('mg-tall');
      const s = span(t.querySelectorAll(':scope > *'));
      const tall = !!s && (s.a < top || s.b > end);
      t.classList.toggle('mg-tall', tall); p.classList.toggle('mg-side', tall);
    }
  }
  let resizeOn = false, lastHost = null;
  function after(host) {
    lastHost = host;
    // Carátula pixelada del quiz: se dibuja pequeñita y se amplía sin suavizar.
    host.querySelectorAll('canvas[data-pn-pix]').forEach((cv) => {
      const im = new Image();
      im.onload = () => { try { const x = cv.getContext('2d'); x.imageSmoothingEnabled = true; x.drawImage(im, 0, 0, cv.width, cv.height); } catch (e) { /* nada */ } };
      im.src = cv.dataset.pnPix;
    });
    // Fotos de consolas sin el fondo blanco (como en el Museo).
    host.querySelectorAll('img[data-pn-photo]').forEach((im) => { if (C && C.cleanPhoto) C.cleanPhoto(im.dataset.pnPhoto).then((u) => { if (u && im.isConnected) im.src = u; }); });
    layout(host);
    requestAnimationFrame(() => layout(host));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => layout(host));
    if (!resizeOn) { resizeOn = true; window.addEventListener('resize', () => { if (lastHost && lastHost.isConnected) layout(lastHost); }); }
  }
  window.RelicarioPaneles = { art, after, OWN };
})();
