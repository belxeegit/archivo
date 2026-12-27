// 2.19.0: «Higher or Lower» (Explorar → Descubrir). Idea de Juanjo: sale un juego con su dato a la vista y hay que
// decir si el siguiente tiene más o menos. Racha hasta fallar. Pantalla «cara a cara» (la A de las maquetas):
// partida en dos, con la carátula grande de cada juego y su fondo desenfocado detrás.
//   · Cuatro preguntas, mezcladas: ventas (millones de copias en su consola), año de salida (antes / después), nota de
//     la crítica (Metacritic; si no, la media de la prensa de IGDB) y horas para terminar la historia (IGDB, con las
//     claves de Ajustes → Cuentas). 2.19.6: + nota de los jugadores, horas al 100 %, en cuántas consolas salió y
//     juegos de su saga (todas de IGDB). En Ajustes → «Higher or Lower» se puede dejar fija una sola.
//   · Los datos NO están en el catálogo (allí solo hay año en uno de cada cinco juegos): vienen de
//     higherlower-datos.js, sacado de las listas de más vendidos de cada consola en Wikipedia. Solo salen los
//     juegos que además están en tu archivo con carátula.
//   · Si los dos tienen el mismo dato, vale cualquier respuesta.
//   · Premio: llegar a 10 seguidas da 1 sobre de cartas, una vez al día.
// Datos en Relicario-datos/usuario/higherlower.json.
(function () {
  const B = window.Boxshelf; if (!B) return;
  const api = window.boxshelf || {};
  const esc = (s) => B.esc(s);
  const PRIZE_AT = 10;
  const CATS = {
    ventas: { label: 'Ventas en todo el mundo', kick: 'Vendió', up: 'Más', down: 'Menos', val: (e) => e.d.s,
      fmt: (v) => (v >= 10 ? v.toFixed(1) : v.toFixed(2).replace(/0$/, '')).replace('.', ',') + ' M', unit: (e) => `de copias en ${platName(e.g)}` },
    anyo: { label: 'Año de salida', kick: 'Salió', up: 'Después', down: 'Antes', val: (e) => e.d.y,
      fmt: (v) => String(v), unit: (e) => `en ${platName(e.g)}` },
    nota: { label: 'Nota de la crítica', kick: 'Su nota', up: 'Más alta', down: 'Más baja', val: (e) => e.d.mc || (igdb.get(e.id) || {}).c || null,
      fmt: (v) => String(v), unit: (e) => (e.d.mc ? 'de 100 en Metacritic' : 'de 100, media de la prensa (IGDB)') },
    horas: { label: 'Horas para terminarlo', kick: 'Se tarda', up: 'Más horas', down: 'Menos horas', val: (e) => (igdb.get(e.id) || {}).h || null,
      fmt: (v) => String(v).replace('.', ',') + ' h', unit: () => 'en terminar la historia (IGDB)' },
    // 2.19.6: cuatro más, también de IGDB.
    jugadores: { label: 'Nota de los jugadores', kick: 'Los jugadores le dan', up: 'Más alta', down: 'Más baja', val: (e) => (igdb.get(e.id) || {}).u || null,
      fmt: (v) => String(v), unit: () => 'de 100, votos de jugadores (IGDB)' },
    completo: { label: 'Horas al 100 %', kick: 'Al 100 % se tarda', up: 'Más horas', down: 'Menos horas', val: (e) => (igdb.get(e.id) || {}).f || null,
      fmt: (v) => String(v).replace('.', ',') + ' h', unit: () => 'para sacarlo todo (IGDB)' },
    consolas: { label: 'En cuántas consolas salió', kick: 'Salió en', up: 'Más', down: 'Menos', val: (e) => (igdb.get(e.id) || {}).p || null,
      fmt: (v) => String(v), unit: (e) => ((igdb.get(e.id) || {}).p === 1 ? 'consola' : 'consolas') + ' (IGDB)' },
    saga: { label: 'Juegos de su saga', kick: 'Su saga tiene', up: 'Más', down: 'Menos', val: (e) => (igdb.get(e.id) || {}).s || null,
      fmt: (v) => String(v), unit: (e) => `juegos en «${(igdb.get(e.id) || {}).sn || 'su saga'}» (IGDB)` },
  };
  const CAT_IDS = Object.keys(CATS);

  // ---------- Datos guardados ----------
  let Q = { best: 0, played: 0, prize: '', seen: [] };
  let readOk = false;
  const ready = Promise.resolve(B.store.get('higherlower')).then((d) => { if (d && typeof d === 'object') Q = { ...Q, ...d }; readOk = true; })
    .catch((e) => { console.warn('higherlower: no se pudo leer usuario/higherlower.json', e); });
  const save = () => { if (!readOk) return; try { Promise.resolve(B.store.set('higherlower', Q)).catch(() => {}); } catch (e) { /* sin disco */ } };
  const catPref = () => { const c = B.config || {}; return (c.ui && c.ui.higherMode) || 'mix'; };
  // Si la pregunta elegida aún tiene pocos juegos (las de IGDB se van llenando poco a poco), se mezclan todas.
  const usePref = () => { const p = catPref(); return CATS[p] && build().filter((e) => has(e, p)).length >= 12 ? p : 'mix'; };
  const iso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  // ---------- Juegos ----------
  const platName = (g) => { const p = (B.library.platforms || []).find((x) => x.id === g.platform); return (p && (p.short || p.name)) || g.platform || ''; };
  const cleanTitle = (t) => String(t || '').replace(/\s*[([].*?[)\]]/g, '').trim();
  // Clave para unir los títulos de Wikipedia con los del catálogo («Legend of Zelda, The - …» = «The Legend of Zelda: …»).
  const key = (t) => ' ' + B.norm(cleanTitle(t)).replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ') + ' ';
  const tidy = (k) => k.replace(/ (the|a|an) /g, ' ').replace(/\s+/g, ' ').trim();
  // 4.10.2: se prepara a ratos (B.preparado, app.js); build() lo deja hecho ya si aún no lo está.
  const lista = B.preparado(() => B.library.games.length, function* () {
    const lib = B.library, src = window.RELICARIO_HIGHERLOWER || [];
    const idx = new Map(); let n = 0;
    for (const g of lib.games) {
      if (++n % 100 === 0) yield;
      if (!g.cover || /nocover|placeholder/i.test(g.cover)) continue;
      const k = g.platform + '|' + tidy(key(g.title));
      const o = idx.get(k);
      if (!o || (g.versions || []).length > (o.versions || []).length) idx.set(k, g);
    }
    const pool = [];
    for (const d of src) {
      if (++n % 100 === 0) yield;
      const g = idx.get(d.p + '|' + tidy(key(d.ct || d.t)));
      if (g) pool.push({ d, g, id: d.p + '|' + d.t });
    }
    return pool;
  });
  const build = () => lista.ya();
  const has = (e, c) => CATS[c].val(e) != null;

  // ---------- IGDB (nota de la prensa y horas) ----------
  // Se piden de uno en uno mientras la pantalla está abierta. igdb.js los guarda 30 días en igdb-notas.json, así que
  // la segunda vez salen al momento. Sin claves no se pide nada y esas preguntas no salen.
  const igdb = new Map();
  let igdbRun = false, igdbOff = false;
  async function igdbFill(siempre) {
    const ask = api.igdbScoresQuiet || api.igdbScores;
    if (igdbRun || igdbOff || !ask) return;
    igdbRun = true;
    try {
      const list = build().filter((e) => !igdb.has(e.id)).sort(() => Math.random() - 0.5);
      for (const e of list) {
        if (!siempre && B.screen !== 'higherlower') break;
        const g = e.g;
        const r = await ask({ id: g.id, title: g.title, platform: g.platform, igdbId: (g.igdb && g.igdb.id) || 0 }).catch(() => null);
        if (r && r.nokeys) { igdbOff = true; break; }
        if (!r || !r.ok) { await new Promise((ok) => setTimeout(ok, 2000)); continue; }
        const d = r.data || {};
        igdb.set(e.id, { c: d.critics && (d.criticsCount || 0) >= 3 ? d.critics : 0, h: d.main || 0,
          u: d.users && (d.usersCount || 0) >= 5 ? d.users : 0, f: d.full || 0, p: d.platforms || 0,
          s: (d.saga && d.saga.games) || 0, sn: (d.saga && d.saga.name) || '' });
        await new Promise((ok) => setTimeout(ok, 120));
      }
    } finally { igdbRun = false; }
  }
  const catsFor = (a, b) => CAT_IDS.filter((c) => has(a, c) && has(b, c));

  // ---------- Partida ----------
  // G: { left, right, cat, streak, state: 'ask' | 'right' | 'wrong', said: 'up' | 'down' }
  let G = null, root = null, timer = null, recent = [];
  const rnd = (n) => Math.floor(Math.random() * n);
  function nextRight(left) {
    const p = build(), pref = usePref();
    const avoid = new Set([left.id, ...recent.slice(-30)]);
    for (let tries = 0; tries < 400; tries++) {
      const e = p[rnd(p.length)];
      if (avoid.has(e.id) && tries < 300) continue;
      if (e.id === left.id) continue;
      let cs = catsFor(left, e);
      if (CATS[pref]) cs = cs.filter((c) => c === pref);
      // Sin empates en ventas y notas (en el año sí: vale cualquier respuesta).
      cs = cs.filter((c) => c === 'anyo' || CATS[c].val(left) !== CATS[c].val(e));
      if (!cs.length) continue;
      return { e, cat: cs[rnd(cs.length)] };
    }
    return null;
  }
  function newGame() {
    const p = build(); if (p.length < 2) return null;
    const pref = usePref();
    const firsts = CATS[pref] ? p.filter((e) => has(e, pref)) : p;
    if (firsts.length < 2) return null;
    const left = firsts[rnd(firsts.length)];
    const n = nextRight(left); if (!n) return null;
    recent.push(left.id, n.e.id);
    return { left, right: n.e, cat: n.cat, streak: 0, state: 'ask', said: '' };
  }
  function answer(dir) {
    if (!G || G.state !== 'ask') return;
    const c = CATS[G.cat], a = c.val(G.left), b = c.val(G.right);
    const ok = a === b || (dir === 'up' ? b > a : b < a);
    G.said = dir;
    G.state = ok ? 'right' : 'wrong';
    if (ok) {
      G.streak++;
      if (G.streak > (Q.best || 0)) Q.best = G.streak;
      if (G.streak === PRIZE_AT && Q.prize !== iso() && window.RelicarioSobres && window.RelicarioSobres.grant) {
        Q.prize = iso(); (Q.premios = Q.premios || {})[Q.prize] = 1; G.prized = true;
        try { window.RelicarioSobres.grant(1); } catch (e) { /* nada */ }
      }
      B.play('accept');
    } else {
      Q.played = (Q.played || 0) + 1;
      B.play('back');
    }
    save();
    paint(true);
    if (ok) {
      clearTimeout(timer);
      timer = setTimeout(advance, G.prized ? 2600 : 1500);
    }
  }
  function advance() {
    if (!G || G.state !== 'right' || !root || !root.isConnected) return;
    const left = G.right, n = nextRight(left);
    if (!n) { G.state = 'wrong'; paint(); return; }
    recent.push(n.e.id);
    G = { ...G, left, right: n.e, cat: n.cat, state: 'ask', said: '', prized: false };
    paint(); focusMain();
  }

  // ---------- Pantalla ----------
  // hideYear: en la pregunta de año, ninguno de los dos pone el año junto a la consola (ya sale grande abajo,
  // y en el de la derecha daría la respuesta).
  function side(e, cls, inner, long, hideYear) {
    const g = e.g, d = e.d;
    return `<section class="hl-half ${cls}"><div class="hl-bg" style="background-image:url('${esc(g.cover).replace(/'/g, '%27')}')"></div>
      <div class="hl-col"><div class="hl-cov"><img src="${esc(g.cover)}" alt="" decoding="async"></div>
      <h2 class="hl-t${long ? ' long' : ''}">${esc(d.t)}</h2><div class="hl-m">${esc([platName(g), hideYear ? '' : d.y].filter(Boolean).join(' · '))}</div>${inner}</div></section>`;
  }
  function paint(reveal) {
    const el = root; if (!el || !G) return;
    const c = CATS[G.cat], L = G.left, R = G.right;
    const shown = (e, extra = '') => `<div class="hl-kick">${esc(c.kick)}</div><div class="hl-big${extra}" data-v="${c.val(e)}">${esc(c.fmt(c.val(e)))}</div><div class="hl-unit">${esc(c.unit(e))}</div>`;
    // Si un título es muy largo, los dos van en letra más pequeña (así las cifras quedan a la misma altura).
    const long = L.d.t.length > 36 || R.d.t.length > 36;
    let right;
    if (G.state === 'ask') {
      right = `<div class="hl-kick">${esc(c.kick)}…</div><div class="hl-btns">
        <button type="button" class="hl-btn" data-nav data-dir="up"><em>▲</em>${esc(c.up)}</button>
        <button type="button" class="hl-btn" data-nav data-dir="down"><em>▼</em>${esc(c.down)}</button></div>
        <div class="hl-than">…que ${esc(L.d.t)}</div>`;
    } else {
      const ok = G.state === 'right';
      right = shown(R, ok ? ' ok' : ' bad');
      if (!ok) right = right.replace(/<\/div>$/, ` · dijiste «${esc(G.said === 'up' ? c.up : c.down)}»</div>`);
    }
    const mid = G.state === 'ask' ? '<div class="hl-vs">VS</div>' : G.state === 'right' ? '<div class="hl-vs ok">✓</div>' : '<div class="hl-vs bad">✕</div>';
    const dot = G.state === 'wrong' ? ' bad' : '';
    let foot = '';
    if (G.state === 'wrong') {
      const msg = G.streak >= PRIZE_AT && Q.prize === iso() ? 'Hoy ya has ganado tu sobre. ¡A por un récord!'
        : Q.prize === iso() ? 'Hoy ya has ganado tu sobre. Mañana, otro si llegas a 10 seguidas.'
          : `Llega a ${PRIZE_AT} seguidas para ganar un sobre de cartas.`;
      foot = `<div class="hl-end"><div><div class="hl-sec">Racha</div><b>${G.streak}</b></div><div><div class="hl-sec">Mejor</div><b>${Q.best || 0}</b></div>
        <p>${esc(msg)}</p><button type="button" class="btn hl-again" data-nav data-act="again">Otra</button></div>`;
    } else if (G.prized) {
      foot = '<div class="hl-end hl-prize"><div class="hl-pack"></div><p><b>¡10 seguidas! Un sobre de cartas</b><span>Ya lo tienes en Mi colección → Sobres</span></p></div>';
    }
    el.innerHTML = `<div class="hl">${side(L, 'hl-l', shown(L), long, G.cat === 'anyo')}${side(R, 'hl-r', right, long, G.cat === 'anyo')}<div class="hl-line"></div>${mid}
      <div class="hl-chip"><i class="${dot}"></i>${esc(c.label)}</div><div class="hl-streak">Racha <b>${G.streak}</b></div>${foot}</div>`;
    B.setBackground('higherlower', '', '#0a0c14');
    el.querySelectorAll('[data-dir]').forEach((b) => (b.onclick = () => answer(b.dataset.dir)));
    const ag = el.querySelector('[data-act="again"]'); if (ag) ag.onclick = restart;
    if (reveal) countUp(el.querySelector('.hl-r .hl-big'), c);
    if (G.state === 'wrong') B.focus(ag);
    B.hints();
  }
  // La cifra del de la derecha sube desde cero, como en la tele.
  function countUp(box, c) {
    if (!box) return;
    const to = +box.dataset.v, from = G.cat === 'anyo' ? Math.max(1970, to - 25) : 0, t0 = performance.now(), dur = 700;
    const step = (t) => {
      if (!box.isConnected) return;
      const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      const v = from + (to - from) * e;
      box.textContent = c.fmt(G.cat === 'ventas' ? Math.round(v * 100) / 100 : (G.cat === 'horas' || G.cat === 'completo') ? Math.round(v * 2) / 2 : Math.round(v));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function restart() { clearTimeout(timer); const g = newGame(); if (g) { G = g; paint(); focusMain(); } }
  function focusMain() {
    if (!root || !G) return;
    const t = G.state === 'ask' ? root.querySelector('[data-dir="up"]') : root.querySelector('[data-act="again"]');
    if (t) B.focus(t);
  }

  // ---------- En el móvil (3.1.0, ext/movil.js) ----------
  window.RelicarioHigher = {
    // Cada juego con todas sus cifras, para jugar sin el PC.
    async datos() {
      await ready; const l = build(); if (l.length < 20) return [];
      await Promise.race([igdbFill(true), new Promise((r) => setTimeout(r, 120000))]); // con las claves de IGDB, también notas y horas
      return l.map((e) => ({ id: e.id, t: e.d.t, p: platName(e.g), y: e.d.y, url: e.g.cover, v: Object.fromEntries(CAT_IDS.filter((c) => has(e, c)).map((c) => [c, [CATS[c].val(e), CATS[c].unit(e)]])) }));
    },
    async estado() { await ready; return { best: Q.best || 0, prize: Q.prize || '' }; },
    // Una racha del móvil. Devuelve true si trae el sobre de ese día.
    async aplicar(ev) {
      await ready; if (!readOk) throw new Error('No se pudo leer Higher or Lower');
      Q.best = Math.max(Q.best || 0, Math.min(1000, Math.floor(+ev.racha) || 0)); if (ev.fin) Q.played = (Q.played || 0) + 1;
      const dia = String(ev.dia), dado = Q.premios || (Q.premios = {}), si = !!ev.premio && /^\d{4}-\d{2}-\d{2}$/.test(dia) && Q.prize !== dia && !dado[dia];
      if (si) { dado[dia] = 1; if (dia > (Q.prize || '')) Q.prize = dia; for (const d of Object.keys(dado).sort().slice(0, -60)) delete dado[d]; }
      await B.store.set('higherlower', Q);
      return si;
    },
  };

  // ---------- Registro ----------
  B.registerScreen('higherlower', {
    render: (el) => {
      root = el; clearTimeout(timer);
      el.classList.add('hl-screen');
      el.innerHTML = '<div class="hl-loading">Preparando la partida…</div>';
      ready.then(() => lista.pronto()).then(() => {
        if (root !== el) return;
        G = newGame();
        if (!G) { el.innerHTML = '<div class="hl-loading">Hacen falta juegos famosos con carátula en tu archivo (los de las listas de más vendidos).</div>'; return; }
        paint(); focusMain();
        igdbFill();
      });
    },
    onShow: () => { if (root && G && B.screen === 'higherlower') { paint(); focusMain(); igdbFill(); } },
    get crumb() { return ['Explorar', 'Higher or Lower']; },
    hints: () => {
      if (!G) return [['B', 'Volver']];
      if (G.state === 'ask') return [['A', 'Elegir'], ['▲▼', `${CATS[G.cat].up} / ${CATS[G.cat].down}`], ['B', 'Volver']];
      if (G.state === 'wrong') return [['A', 'Otra partida'], ['X', 'Ver la ficha'], ['B', 'Volver']];
      return [['B', 'Volver']];
    },
    onAction(a) {
      if (!G || !root) return false;
      if (G.state === 'right') return a !== 'back';
      if (G.state === 'wrong' && a === 'mark') { B.openGame(G.right.g); return true; }
      if (G.state === 'wrong' && ['up', 'down', 'left', 'right'].includes(a)) return true;
      return false;
    },
  });

  B.registerSetting({
    label: 'Higher or Lower', section: 'pantalla',
    value: () => ({ mix: 'Mezcla de preguntas', ventas: 'Solo ventas', anyo: 'Solo año de salida', nota: 'Solo nota de la crítica', horas: 'Solo horas para terminarlo',
      jugadores: 'Solo nota de los jugadores', completo: 'Solo horas al 100 %', consolas: 'Solo en cuántas consolas salió', saga: 'Solo juegos de su saga' }[catPref()] || 'Mezcla de preguntas'),
    change: (d) => {
      const c = B.config; c.ui = c.ui || {};
      const all = ['mix', ...CAT_IDS], i = Math.max(0, all.indexOf(catPref()));
      c.ui.higherMode = all[(i + d + all.length) % all.length];
    },
  });

  B.registerExplore({ id: 'higherlower', icon: '▲', name: 'Higher or Lower', color: '#5a1e2e', open: () => B.openScreen('higherlower'),
    meta: () => (Q.best ? `Tu mejor racha: ${Q.best}` : 'Sin jugar todavía'),
    text: () => 'Dos juegos cara a cara: ¿vendió más, salió antes, tiene mejor nota o se tarda más? Racha hasta que falles, y un sobre si llegas a 10.' });
})();
