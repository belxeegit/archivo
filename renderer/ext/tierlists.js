// 2.2.0: Tierlists y Top 10 (Explorar → Descubrir). Idea de Juanjo, tal cual las maquetas que aprobó el 11-dic:
//   · Mis tierlists: las guardadas y cuatro formas de empezar una nueva (en blanco, de una saga, de una consola o
//     un año, de bandas sonoras: en esas cada carátula suena al pasar por encima).
//   · Tierlist S-A-B-C-D: A coge una carátula, la cruceta la mueve (también entre filas y a la bandeja) y A la suelta.
//     Con el ratón, se arrastra o se pulsa para coger y otra vez para soltar. Y cambia el nombre de una fila.
//   · Top 10: el nº 1 grande, el 2 y el 3 algo menores y del 4 al 10 en lista. Cada puesto puede llevar una nota.
//   · Exportar: vista previa de la imagen (panorámica, vertical para el móvil o cuadrada) que se guarda como JPEG
//     en Relicario-datos/tierlists/ y abre la carpeta.
// Datos en Relicario-datos/usuario/tierlists.json. Cada juego se guarda con su id, título y consola, así se
// vuelve a encontrar aunque el catálogo cambie de ids.
(function () {
  const B = window.Boxshelf; if (!B) return;
  const api = window.boxshelf || {};
  const esc = (s) => B.esc(s);

  const TIERS = [
    { label: 'S', name: 'Obras maestras', color: '#e3c178' },
    { label: 'A', name: 'Imprescindibles', color: '#c9d3e6' },
    { label: 'B', name: 'Muy buenos', color: '#9fb0cc' },
    { label: 'C', name: 'Cumplen', color: '#7d8aa3' },
    { label: 'D', name: 'No son para mí', color: '#5d6880' },
  ];
  const TRAY_START = 60; // en la bandeja entran de primeras los 60 más conocidos; el resto, con «Añadir más»
  const NAME_HINTS = [['A', 'Escribir'], ['X', 'Borrar'], ['Y', 'Espacio'], ['Start', 'Guardar'], ['B', 'Cancelar']];
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

  // ---------- Datos guardados ----------
  let D = { lists: [] }, readOk = false, saveTimer = 0;
  const ready = Promise.resolve(B.store.get('tierlists')).then((d) => { if (d && Array.isArray(d.lists)) D = { ...D, ...d }; readOk = true; })
    .catch((e) => { console.warn('tierlists: no se pudo leer usuario/tierlists.json', e); });
  const save = () => {
    if (!readOk) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { try { Promise.resolve(B.store.set('tierlists', D)).catch(() => {}); } catch (e) { /* sin disco */ } }, 250);
  };
  const touch = (l) => { l.updated = Date.now(); save(); };

  // ---------- Juegos ----------
  const cleanTitle = (t) => String(t || '').replace(/\s*[([].*?[)\]]/g, '').trim();
  const tkey = (t) => B.norm(cleanTitle(t)).replace(/[^a-z0-9ñ]+/g, ' ').trim();
  const platName = (id) => { const p = (B.library.platforms || []).find((x) => x.id === id); return (p && (p.short || p.name)) || id || ''; };
  const platLong = (id) => { const p = (B.library.platforms || []).find((x) => x.id === id); return (p && p.name) || id || ''; };
  const coverOf = (g) => (g && (g.cover || ((g.art || []).find((a) => a.type === 'box_front') || {}).src)) || '';
  const hasOst = (g) => !!((g.soundtracks || []).length || (g.soundtrack || []).length);
  let idMap = null, keyMap = null, mapSize = -1;
  function maps() {
    const games = B.library.games || [];
    if (idMap && mapSize === games.length) return;
    mapSize = games.length; idMap = new Map(); keyMap = new Map();
    for (const g of games) { idMap.set(g.id, g); const k = tkey(g.title) + '|' + g.platform; if (!keyMap.has(k)) keyMap.set(k, g); }
  }
  const ref = (g) => ({ id: g.id, t: cleanTitle(g.title), p: g.platform });
  function gameOf(r) {
    if (!r) return null;
    maps();
    const g = idMap.get(r.id);
    if (g && tkey(g.title) === tkey(r.t)) return g;
    return keyMap.get(tkey(r.t) + '|' + r.p) || g || null;
  }
  const sameRef = (a, b) => !!a && !!b && a.id === b.id && a.p === b.p;
  // Lo conocido que es un juego: regiones, carátulas y lo documentado que está (para ordenar la bandeja).
  function fame(g) {
    let s = 1;
    s += Math.min(6, (g.versions || []).length) * 0.6;
    s += Math.min(8, (g.art || []).filter((a) => a.type === 'box_front').length) * 0.5;
    if (g.description) s += 1;
    if ((g.screenshots || []).length) s += 0.5;
    if ((g.manualPages || []).length || g.manualUrl) s += 0.7;
    if (hasOst(g)) s += 0.7;
    if (g.developer) s += 0.3;
    return s;
  }
  const JUNK = /\b(demo|beta|proto(type)?|sample|kiosk|test ?cart|bios|unl|pirate|hack|homebrew)\b/i;
  // Juegos de un origen, sin repetir título en la misma consola y con carátula, de más a menos conocido.
  // 4.10.2: con el archivo entero, mirarlos todos cada vez dejaba parada la pantalla. Se preparan una vez, a ratos
  // (B.preparado, app.js), ya puestos de más a menos conocidos, y de ahí sale cada origen. Lo mismo para los tres
  // dibujos de «Empezar una nueva».
  const lista = B.preparado(() => (B.library.games || []).length, function* () {
    const todos = []; let n = 0, ost = 0;
    for (const g of B.library.games || []) {
      if (++n % 100 === 0) yield;
      if (!coverOf(g)) continue;
      if (hasOst(g)) ost++;
      if (!JUNK.test(g.title || '')) todos.push({ g, f: fame(g), k: tkey(g.title) + '|' + g.platform });
    }
    yield;
    todos.sort((a, b) => b.f - a.f);
    yield;
    const sinRep = distintos(todos);
    let saga = null, max = -1;
    for (const s of B.sagas().list) { if (++n % 20 === 0) yield; const f = s.games.reduce((m, g) => m + fame(g), 0); if (f > max) { max = f; saga = s; } }
    return { todos, blank: sinRep, ost, sagaDeco: saga ? deSaga(saga) : [] };
  });
  function distintos(l) { const seen = new Set(), res = []; for (const x of l) { if (seen.has(x.k)) continue; seen.add(x.k); res.push(x.g); } return res; }
  const deSaga = (s) => distintos(s.games.filter((g) => coverOf(g)).map((g) => ({ g, f: fame(g), k: tkey(g.title) + '|' + g.platform })).sort((a, b) => b.f - a.f));
  function sourceGames(src) {
    const t = src ? src.type : 'blank';
    if (t === 'saga') { const s = B.sagas().byKey.get(src.value); return s ? deSaga(s) : []; }
    const L = lista.ya();
    if (t === 'plat') return distintos(L.todos.filter((x) => x.g.platform === src.value));
    if (t === 'year') return distintos(L.todos.filter((x) => String(x.g.year) === String(src.value)));
    if (t === 'ost') return distintos(L.todos.filter((x) => hasOst(x.g)));
    return L.blank.slice();
  }
  const ostCount = () => lista.ya().ost;

  // ---------- Listas ----------
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  function srcLabel(src) {
    if (!src || src.type === 'blank') return '';
    if (src.type === 'saga') { const s = B.sagas().byKey.get(src.value); return s ? s.name : ''; }
    if (src.type === 'plat') return platLong(src.value);
    if (src.type === 'year') return String(src.value);
    if (src.type === 'ost') return 'Bandas sonoras';
    return '';
  }
  function newList(kind, src) {
    const name = srcLabel(src);
    const title = kind === 'top'
      ? (src.type === 'ost' ? 'Mis 10 bandas sonoras' : name ? `Mi top 10 de ${name}` : 'Mi top 10')
      : (src.type === 'ost' ? 'Mejores bandas sonoras' : src.type === 'saga' ? `${name}, de mejor a peor` : name ? `Lo mejor de ${name}` : 'Mi tierlist');
    const pool = sourceGames(src);
    const l = { id: uid(), kind, title, sub: name, src: { type: src.type, value: src.value ?? null }, music: src.type === 'ost', created: Date.now(), updated: Date.now() };
    if (kind === 'top') l.top = Array.from({ length: 10 }, () => null);
    else { l.rows = TIERS.map((t) => ({ ...t, items: [] })); l.tray = (src.type === 'blank' ? [] : pool.slice(0, TRAY_START)).map(ref); }
    D.lists.unshift(l); save();
    return l;
  }
  const allRefs = (l) => (l.kind === 'top' ? l.top.filter(Boolean).map((x) => x.r) : [...l.rows.flatMap((r) => r.items), ...l.tray]);
  const placed = (l) => (l.kind === 'top' ? l.top.filter(Boolean).length : l.rows.reduce((n, r) => n + r.items.length, 0));
  const inList = (l, g) => allRefs(l).some((r) => r.id === g.id && r.p === g.platform);
  const fuera = (l, juegos) => { const de = new Map(); for (const r of allRefs(l)) (de.get(r.id) || de.set(r.id, []).get(r.id)).push(r.p); return juegos.filter((g) => !(de.get(g.id) || []).includes(g.platform)); }; // los que no están en la lista
  const firstCover = (l) => { for (const r of allRefs(l)) { const g = gameOf(r); if (coverOf(g)) return coverOf(g); } return ''; };
  const kindLabel = (l) => (l.kind === 'top' ? 'Top 10' : 'Tierlist');
  const kicker = (l) => [l.kind === 'top' ? 'Top 10' : 'Tierlist', l.sub].filter(Boolean).join(' · ');
  function ago(t) {
    const d = new Date(t), now = new Date();
    const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const n = Math.round((day(now) - day(d)) / 864e5);
    return n <= 0 ? 'hoy' : n === 1 ? 'ayer' : n < 7 ? `hace ${n} días` : `${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()}`;
  }
  const longDate = (t) => { const d = new Date(t); return `${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()}`; };

  // ---------- Estado de la pantalla ----------
  let root = null, view = 'home', cur = null, hold = null, picker = null, chooser = null, backTo = 'home', exp = null, delArm = 0, musicTimer = 0, lastMusic = '';
  const mine = () => root && B.screen === 'tierlists';
  const hintsNow = () => B.hints();

  function paint(focusSel) {
    if (!root) return;
    root.classList.add('tk-screen');
    if (view === 'home') paintHome();
    else if (view === 'tier') paintTier();
    else if (view === 'top') paintTop();
    else if (view === 'export') paintExport();
    if (picker) paintPicker(); else if (chooser) paintChooser();
    root.classList.toggle('tk-has-ov', !!(picker || chooser));
    const t = (focusSel && root.querySelector(focusSel)) || root.querySelector('.tk-ov [data-nav]') || root.querySelector('[data-nav]');
    if (t) B.focus(t);
    hintsNow();
  }

  // ---------- Mis tierlists ----------
  function mini(l) {
    if (l.kind === 'top') {
      const g = l.top.map((x) => (x ? gameOf(x.r) : null));
      if (l.music && g[0]) {
        const al = (g[0].soundtracks || [])[0], tr = al && (al.tracks || [])[0];
        return `<div class="tk-th-ost">${[g[0], g[1]].filter(Boolean).map((x) => `<img src="${esc(coverOf(x))}" alt="">`).join('')}</div>
          ${tr ? `<div class="tk-th-play"><i>▶</i><b>${esc(tr.title || '')}</b><span>· ${esc(cleanTitle(g[0].title))}</span></div>` : ''}`;
      }
      if (!g[0]) return '<div class="tk-th-empty">Aún sin juegos</div>';
      return `<div class="tk-th-top"><div class="tk-th-one"><img src="${esc(coverOf(g[0]))}" alt=""><em>Nº 1</em></div>
        <div class="tk-th-two">${[g[1], g[2]].map((x) => (x ? `<img src="${esc(coverOf(x))}" alt="">` : '<i></i>')).join('')}</div></div>`;
    }
    return `<div class="tk-th-tier">${l.rows.map((r) => `<div class="tk-th-row" style="--c:${esc(r.color)}"><b>${esc(r.label)}</b>${r.items.slice(0, 6).map((x) => { const g = gameOf(x); return g ? `<img src="${esc(coverOf(g))}" alt="">` : ''; }).join('')}</div>`).join('')}</div>`;
  }
  function subLine(l) {
    if (l.kind === 'top') return `${l.music ? 'Top 10 de música · suena al pasar' : 'Top 10'} · ${placed(l)} de 10 · ${ago(l.updated)}`;
    const n = placed(l), all = n + l.tray.length;
    return `${l.music ? 'Tierlist de música' : l.src.type === 'saga' ? 'Tierlist de saga' : 'Tierlist'} · ${n} de ${all} ${all === 1 ? 'juego' : 'juegos'} · ${ago(l.updated)}`;
  }
  function paintHome() {
    const n = D.lists.length, oc = ostCount();
    const saved = n ? D.lists.map((l, i) => `<button type="button" class="tk-card" data-nav data-list="${i}"><div class="tk-th">${mini(l)}</div><div class="tk-nm">${esc(l.title)}</div><div class="tk-sb">${esc(subLine(l))}</div></button>`).join('')
      : '<div class="tk-none">Aún no has hecho ninguna. Empieza una aquí abajo.</div>';
    const deco = (games) => `<div class="tk-new-cv">${games.slice(0, 3).map((g) => `<img src="${esc(coverOf(g))}" alt="">`).join('')}</div>`;
    const pickTop = (arr) => arr.slice(0, 3);
    const { sagaDeco } = lista.ya();
    const NEW = [
      { id: 'blank', ic: '+', name: 'En blanco', text: 'Tú eliges qué juegos meter, con el buscador.', deco: [] },
      { id: 'saga', ic: '≡', name: 'De una saga', text: 'Elige Zelda, Mario, Final Fantasy… y la bandeja se llena sola.', deco: pickTop(sagaDeco) },
      { id: 'platyear', ic: '▣', name: 'De una consola o un año', text: 'Todos los de una consola, o todos los de un año.', deco: pickTop(sourceGames({ type: 'blank' })) },
      { id: 'ost', ic: '♪', name: 'De bandas sonoras', text: oc ? 'Cada carátula suena al pasar por encima.' : 'Aún no hay bandas sonoras en tu archivo.', deco: oc ? pickTop(sourceGames({ type: 'ost' })) : [], off: !oc },
    ];
    const news = NEW.map((x) => `<${x.off ? 'div' : 'button type="button" data-nav'} class="tk-card tk-new${x.off ? ' off' : ''}" data-new="${x.id}"><div class="tk-th">${deco(x.deco)}<div class="tk-new-tx"><i>${x.ic}</i><span>${esc(x.text)}</span></div></div><div class="tk-nm">${esc(x.name)}</div></${x.off ? 'div' : 'button'}>`).join('');
    root.innerHTML = `<div class="tk tk-home">
      <div class="tk-head"><div><div class="tk-kick">Rankings y tierlists</div><h1 class="tk-h1">Mis tierlists</h1></div>
        <div class="tk-meta">${n ? `<b>${n}</b> ${n === 1 ? 'guardada' : 'guardadas'}` : ''}</div></div>
      <div class="tk-sec">Guardadas</div><div class="tk-strip">${saved}</div>
      <div class="tk-sec">Empezar una nueva</div><div class="tk-strip tk-strip-new">${news}</div></div>`;
    root.querySelectorAll('[data-list]').forEach((b) => {
      b.onclick = () => openList(D.lists[+b.dataset.list]);
      b.addEventListener('bs-focus', () => { const l = D.lists[+b.dataset.list]; B.setBackground('tl:' + l.id, firstCover(l), '#151a28'); delArm = 0; });
    });
    root.querySelectorAll('button[data-new]').forEach((b) => (b.onclick = () => startNew(b.dataset.new)));
    if (!n) B.setBackground('tk', NEW[2].deco[0] ? coverOf(NEW[2].deco[0]) : '', '#151a28');
  }
  function openList(l) {
    cur = l; hold = null; view = l.kind === 'top' ? 'top' : 'tier'; backTo = 'home';
    B.play('accept');
    paint(view === 'top' ? '[data-slot="0"]' : firstItemSel());
  }
  const firstItemSel = () => { if (!cur) return null; const r = cur.rows.findIndex((x) => x.items.length); return r >= 0 ? `[data-item="${r}:0"]` : cur.tray.length ? `[data-item="t:0"]` : '[data-act="add"]'; };

  // Empezar una nueva: primero de dónde salen los juegos y luego si es tierlist o top 10.
  function startNew(id) {
    B.play('accept');
    if (id === 'blank') return askKind({ type: 'blank' });
    if (id === 'ost') return askKind({ type: 'ost' });
    if (id === 'saga') {
      const list = B.sagas().list.filter((s) => s.games.some(coverOf)).sort((a, b) => b.games.length - a.games.length);
      chooser = { title: 'Elige una saga', groups: [{ name: `${list.length} sagas, de más a menos juegos`, items: list.map((s) => ({ label: s.name, n: s.games.length, src: { type: 'saga', value: s.key } })) }] };
    } else {
      const plats = (B.library.platforms || []).map((p) => ({ p, n: sourceGames({ type: 'plat', value: p.id }).length })).filter((x) => x.n);
      const years = new Map(); for (const g of B.library.games || []) if (g.year && coverOf(g)) years.set(g.year, (years.get(g.year) || 0) + 1);
      chooser = { title: 'Elige una consola o un año', groups: [
        { name: 'Consolas', items: plats.map((x) => ({ label: x.p.name, n: x.n, src: { type: 'plat', value: x.p.id } })) },
        { name: 'Años', items: [...years.entries()].sort((a, b) => a[0] - b[0]).map(([y, n]) => ({ label: String(y), n, src: { type: 'year', value: y } })) }] };
    }
    paint();
  }
  function askKind(src) {
    chooser = { title: '¿Qué quieres hacer?', kind: src, prev: chooser && !chooser.kind ? chooser : null };
    paint();
  }
  function paintChooser() {
    let ov = root.querySelector('.tk-ov'); if (!ov) { ov = document.createElement('div'); root.appendChild(ov); }
    ov.className = 'tk-ov nav-trap';
    if (chooser.kind) {
      const n = chooser.kind.type === 'blank' ? 0 : sourceGames(chooser.kind).length;
      ov.innerHTML = `<div class="tk-ov-box tk-kind"><div class="tk-kick">${esc(srcLabel(chooser.kind) || 'En blanco')}${n ? ` · ${n} ${n === 1 ? 'juego' : 'juegos'}` : ''}</div><h2 class="tk-h2">${esc(chooser.title)}</h2>
        <div class="tk-kinds"><button type="button" class="tk-kindbtn" data-nav data-kind="tier"><b>S A B C D</b><span>Tierlist</span><small>Reparte los juegos en filas, de obras maestras a los que no son para ti.</small></button>
        <button type="button" class="tk-kindbtn" data-nav data-kind="top"><b>1 · 10</b><span>Top 10</span><small>Tus diez favoritos en orden, con el nº 1 bien grande.</small></button></div></div>`;
      ov.querySelectorAll('[data-kind]').forEach((b) => (b.onclick = () => { const l = newList(b.dataset.kind, chooser.kind); chooser = null; openList(l); }));
      return;
    }
    ov.innerHTML = `<div class="tk-ov-box tk-choose"><h2 class="tk-h2">${esc(chooser.title)}</h2><div class="tk-choose-list">${chooser.groups.map((g, gi) => `<div class="tk-sec">${esc(g.name)}</div><div class="tk-chips">${g.items.map((x, i) => `<button type="button" class="tk-chip" data-nav data-ch="${gi}:${i}"><b>${esc(x.label)}</b><span>${x.n}</span></button>`).join('')}</div>`).join('')}</div></div>`;
    ov.querySelectorAll('[data-ch]').forEach((b) => (b.onclick = () => { const [gi, i] = b.dataset.ch.split(':').map(Number); askKind(chooser.groups[gi].items[i].src); }));
  }

  // ---------- Tierlist ----------
  // Dónde está cada juego: { row: índice o 't' (bandeja), idx }
  const rowArr = (row) => (row === 't' ? cur.tray : cur.rows[row].items);
  function metaTier() {
    if (hold) { const g = gameOf(hold.r); return `Moviendo <b>${esc(cleanTitle(g ? g.title : hold.r.t))}</b> · ${esc([platName(hold.r.p), g && g.year].filter(Boolean).join(' · '))}<br><b>${placed(cur)}</b> colocados · <b>${cur.tray.length}</b> en la bandeja`; }
    return `<b>${placed(cur)}</b> colocados · <b>${cur.tray.length}</b> en la bandeja<br>Creada el ${longDate(cur.created)}`;
  }
  function itemHtml(r, row, idx) {
    const g = gameOf(r), held = hold && hold.at.row === row && hold.at.idx === idx;
    const src = coverOf(g);
    return `<button type="button" class="tk-item${held ? ' lift' : ''}" data-nav data-item="${row}:${idx}" draggable="true" title="${esc(cleanTitle(g ? g.title : r.t))}">${src ? `<img src="${esc(src)}" alt="" draggable="false">` : `<span class="tk-noimg">${esc(r.t)}</span>`}</button>`;
  }
  function paintTier() {
    const l = cur;
    const more = fuera(l, sourceGames(l.src)).length;
    const rows = l.rows.map((r, i) => `<div class="tk-row${hold && hold.at.row === i ? ' on' : ''}" data-row="${i}" style="--c:${esc(r.color)}">
      <button type="button" class="tk-lab" data-nav data-lab="${i}"><b>${esc(r.label)}</b><span>${esc(r.name)}</span></button>
      <div class="tk-items">${r.items.map((x, j) => itemHtml(x, i, j)).join('')}${i === 0 && !placed(l) && l.tray.length && !hold ? '<span class="tk-hint">Coge una carátula de la bandeja con A y súbela a su fila (o arrástrala con el ratón)</span>' : ''}</div></div>`).join('');
    const addLabel = l.src.type === 'blank' && !l.tray.length ? 'Añadir juegos' : more ? `Añadir más <em>${more}</em>` : 'Buscar más';
    root.innerHTML = `<div class="tk tk-edit">
      <div class="tk-head"><div><div class="tk-kick">${esc(kicker(l))}</div><h1 class="tk-h1"><button type="button" class="tk-title" data-nav data-act="title">${esc(l.title)}</button></h1></div>
        <div class="tk-meta">${metaTier()}</div></div>
      <div class="tk-rows">${rows}</div>
      <div class="tk-row tk-tray${hold && hold.at.row === 't' ? ' on' : ''}" data-row="t"><div class="tk-tray-t">Bandeja<b>${l.tray.length}</b></div>
        <div class="tk-items"><button type="button" class="tk-add" data-nav data-act="add">＋ ${addLabel}</button>${l.tray.map((x, j) => itemHtml(x, 't', j)).join('')}</div></div></div>`;
    wireTier();
  }
  function wireTier() {
    root.querySelector('[data-act="title"]').onclick = () => renameTitle();
    root.querySelector('[data-act="add"]').onclick = () => { if (hold) return dropAtEnd('t'); openPicker('add'); };
    root.querySelectorAll('[data-lab]').forEach((b) => (b.onclick = () => (hold ? dropAtEnd(+b.dataset.lab) : renameRow(+b.dataset.lab))));
    root.querySelectorAll('[data-item]').forEach((b) => {
      const [row, idx] = parseAt(b.dataset.item);
      b.onclick = () => {
        if (!hold) return pick(row, idx);
        if (hold.at.row === row && hold.at.idx === idx) return drop();
        moveHeldTo(row, idx); drop();
      };
      b.addEventListener('bs-focus', () => focusGame(rowArr(row)[idx]));
      // Arrastrar con el ratón
      b.addEventListener('dragstart', (e) => { if (hold) cancelHold(true); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', b.dataset.item); drag = { row, idx }; b.classList.add('dragging'); });
      b.addEventListener('dragend', () => { drag = null; root.querySelectorAll('.tk-row.drop').forEach((x) => x.classList.remove('drop')); const m = root.querySelector('.tk-mark'); if (m) m.remove(); });
    });
    root.querySelectorAll('.tk-row[data-row]').forEach((rw) => {
      const row = rw.dataset.row === 't' ? 't' : +rw.dataset.row;
      rw.addEventListener('dragover', (e) => { if (!drag) return; e.preventDefault(); rw.classList.add('drop'); showMark(rw, dropIndex(rw, e.clientX)); });
      rw.addEventListener('dragleave', (e) => { if (!rw.contains(e.relatedTarget)) { rw.classList.remove('drop'); const m = rw.querySelector('.tk-mark'); if (m) m.remove(); } });
      rw.addEventListener('drop', (e) => { if (!drag) return; e.preventDefault(); const to = dropIndex(rw, e.clientX); moveItem(drag.row, drag.idx, row, to); drag = null; B.play('accept'); touch(cur); paint(`[data-item="${row}:${Math.min(to, rowArr(row).length - 1)}"]`); });
      // Con algo cogido, pulsar en el hueco de una fila lo suelta al final de esa fila.
      rw.addEventListener('click', (e) => { if (hold && !e.target.closest('button')) dropAtEnd(row); });
    });
  }
  let drag = null;
  const parseAt = (s) => { const [a, b] = s.split(':'); return [a === 't' ? 't' : +a, +b]; };
  function dropIndex(rw, x) {
    const its = [...rw.querySelectorAll('.tk-item')].filter((b) => !b.classList.contains('dragging'));
    let i = 0; for (const b of its) { const r = b.getBoundingClientRect(); if (x > r.left + r.width / 2) i++; }
    // El índice cuenta sin el que se arrastra si es de la misma fila y estaba antes.
    return i;
  }
  function showMark(rw, i) {
    let m = rw.querySelector('.tk-mark'); const box = rw.querySelector('.tk-items');
    if (!m) { m = document.createElement('i'); m.className = 'tk-mark'; }
    const its = [...box.querySelectorAll('.tk-item')].filter((b) => !b.classList.contains('dragging'));
    const ref_ = its[i] || null;
    if (m.nextSibling !== ref_ || m.parentNode !== box) box.insertBefore(m, ref_);
  }
  function moveItem(fr, fi, tr, ti) {
    const a = rowArr(fr), [r] = a.splice(fi, 1);
    const b = rowArr(tr); b.splice(Math.max(0, Math.min(ti, b.length)), 0, r);
  }
  function pick(row, idx) {
    const a = rowArr(row); if (!a[idx]) return;
    hold = { r: a[idx], from: { row, idx }, at: { row, idx }, snap: JSON.stringify({ rows: cur.rows.map((x) => x.items), tray: cur.tray }) };
    B.play('accept'); paint(`[data-item="${row}:${idx}"]`);
  }
  function moveHeldTo(row, idx) {
    const a = rowArr(hold.at.row); a.splice(hold.at.idx, 1);
    const b = rowArr(row); const i = Math.max(0, Math.min(idx, b.length)); b.splice(i, 0, hold.r);
    hold.at = { row, idx: i };
  }
  function drop() { const at = hold.at; hold = null; B.play('accept'); touch(cur); paint(`[data-item="${at.row}:${at.idx}"]`); }
  function dropAtEnd(row) { moveHeldTo(row, rowArr(row).length); drop(); }
  function cancelHold(silent) {
    if (!hold) return;
    const s = JSON.parse(hold.snap); cur.rows.forEach((r, i) => (r.items = s.rows[i])); cur.tray = s.tray;
    const f = hold.from; hold = null;
    if (!silent) { B.play('back'); paint(`[data-item="${f.row}:${f.idx}"]`); }
  }
  function removeHeld() {
    const at = hold.at; rowArr(at.row).splice(at.idx, 1); hold = null; B.play('back'); touch(cur);
    const a = rowArr(at.row);
    paint(a.length ? `[data-item="${at.row}:${Math.min(at.idx, a.length - 1)}"]` : at.row === 't' ? '[data-act="add"]' : `[data-lab="${at.row}"]`);
    B.toast('Quitado de la lista');
  }
  // La cruceta con algo cogido: izquierda/derecha dentro de la fila, arriba/abajo cambia de fila (la bandeja es la última).
  function holdMove(a) {
    const order = [...cur.rows.keys(), 't'];
    let { row, idx } = hold.at;
    if (a === 'left') idx = Math.max(0, idx - 1);
    else if (a === 'right') idx = Math.min(rowArr(row).length - 1, idx + 1);
    else {
      const k = order.indexOf(row) + (a === 'down' ? 1 : -1);
      if (k < 0 || k >= order.length) return true;
      const nr = order[k];
      // Se queda más o menos a la misma altura de la fila: el hueco más cercano por la posición en pantalla.
      const el = root.querySelector(`[data-item="${row}:${idx}"]`), box = root.querySelector(`.tk-row[data-row="${nr}"]`);
      idx = el && box ? dropIndex(box, el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2) : 0;
      row = nr;
      moveHeldTo(row, idx); B.play('move'); paint(`[data-item="${row}:${hold.at.idx}"]`); return true;
    }
    if (idx === hold.at.idx) return true;
    moveHeldTo(row, idx); B.play('move'); paint(`[data-item="${row}:${hold.at.idx}"]`);
    return true;
  }
  function focusGame(r) {
    const g = gameOf(r); if (!g) return;
    B.setBackground('tk-g:' + g.id, coverOf(g), '#151a28');
    if (cur && cur.music) {
      clearTimeout(musicTimer);
      musicTimer = setTimeout(() => { if (mine() && lastMusic !== g.id && B.playSoundtrack(g)) lastMusic = g.id; }, 650);
    }
  }
  function renameRow(i) {
    const r = cur.rows[i];
    B.nameEditor(root, { label: `Nombre de la fila ${r.label}`, value: r.name }, (v) => { r.name = v; touch(cur); paint(`[data-lab="${i}"]`); });
    hintsNow();
  }
  function renameTitle() {
    B.nameEditor(root, { label: 'Nombre de la lista', value: cur.title }, (v) => { cur.title = v; touch(cur); paint('[data-act="title"]'); });
    hintsNow();
  }

  // ---------- Top 10 ----------
  function paintTop() {
    const l = cur, t = l.top;
    const slot = (i, cls) => {
      const x = t[i], g = x && gameOf(x.r), held = hold && hold.at === i;
      const meta = g ? [platName(g.platform), g.year].filter(Boolean).join(' · ') : '';
      const art = g ? `<img src="${esc(coverOf(g))}" alt="">` : `<span class="tk-empty">＋ Elegir el nº ${i + 1}</span>`;
      if (cls === 'one') return `<button type="button" class="tk-one${held ? ' lift' : ''}${g ? '' : ' void'}" data-nav data-slot="0"><div class="tk-one-art">${art}</div></button>
        <div class="tk-one-cap"><b class="tk-n tk-n1">1</b><div><div class="tk-one-t">${g ? esc(cleanTitle(g.title)) : 'Vacío'}</div><div class="tk-one-s">${esc(meta)}${x && x.note ? ` · «${esc(x.note)}»` : ''}</div></div></div>`;
      if (cls === 'pod') return `<div class="tk-pod"><button type="button" class="tk-pod-art${held ? ' lift' : ''}${g ? '' : ' void'}" data-nav data-slot="${i}">${art}</button>
        <div class="tk-pod-r"><b class="tk-n tk-n${i + 1}">${i + 1}</b><div><div class="tk-pod-t">${g ? esc(cleanTitle(g.title)) : 'Vacío'}</div><div class="tk-pod-s">${esc(meta)}${x && x.note ? ` · «${esc(x.note)}»` : ''}</div></div></div></div>`;
      return `<button type="button" class="tk-li${held ? ' lift' : ''}" data-nav data-slot="${i}"><b class="tk-n">${i + 1}</b>${g ? `<span class="tk-li-cv"><img src="${esc(coverOf(g))}" alt=""></span>` : '<span class="tk-li-cv void">＋</span>'}
        <span class="tk-li-t">${g ? esc(cleanTitle(g.title)) : `Elegir el nº ${i + 1}`}${x && x.note ? `<small>«${esc(x.note)}»</small>` : ''}</span><span class="tk-li-s">${esc(meta)}</span></button>`;
    };
    const n = placed(l);
    const meta = hold ? (() => { const g = gameOf(t[hold.at].r); return `Moviendo <b>${esc(cleanTitle(g ? g.title : t[hold.at].r.t))}</b> · puesto ${hold.at + 1}`; })() : `<b>${n}</b> de 10 puestos`;
    root.innerHTML = `<div class="tk tk-top">
      <div class="tk-head"><div><div class="tk-kick">${esc(kicker(l))}</div><h1 class="tk-h1"><button type="button" class="tk-title" data-nav data-act="title">${esc(l.title)}</button></h1></div><div class="tk-meta">${meta}</div></div>
      <div class="tk-top-grid"><div class="tk-top-l">${slot(0, 'one')}</div>
        <div class="tk-top-r"><div class="tk-pods">${slot(1, 'pod')}${slot(2, 'pod')}</div><div class="tk-list">${[3, 4, 5, 6, 7, 8, 9].map((i) => slot(i, 'li')).join('')}</div></div></div></div>`;
    root.querySelector('[data-act="title"]').onclick = () => renameTitle();
    root.querySelectorAll('[data-slot]').forEach((b) => {
      const i = +b.dataset.slot;
      b.onclick = () => {
        if (hold) { if (hold.at !== i) topMoveTo(i); return topDrop(); }
        if (!t[i]) return openPicker('slot', i);
        hold = { at: i, from: i, snap: JSON.stringify(t) }; B.play('accept'); paint(`[data-slot="${i}"]`);
      };
      b.addEventListener('bs-focus', () => { if (t[i]) focusGame(t[i].r); });
    });
    fitOne();
    const g0 = t[0] && gameOf(t[0].r);
    if (g0 && !(B.focused && B.focused.dataset && B.focused.dataset.slot)) B.setBackground('tk-g:' + g0.id, coverOf(g0), '#151a28');
  }
  // El nº 1 ocupa todo el sitio que hay a la izquierda (sin deformarse) y su título va justo debajo.
  function fitOne() {
    const col = root.querySelector('.tk-top-l'), img = root.querySelector('.tk-one-art img'), cap = root.querySelector('.tk-one-cap');
    if (!col || !img) return;
    const go = () => {
      if (!img.naturalWidth || !img.isConnected) return;
      const W = col.clientWidth, H = col.clientHeight - (cap ? cap.offsetHeight + parseFloat(getComputedStyle(cap).marginTop) : 0) - 12;
      const ar = img.naturalWidth / img.naturalHeight; let w = W - 12, h = w / ar; if (h > H) { h = H; w = h * ar; }
      img.style.width = Math.floor(w) + 'px'; img.style.height = Math.floor(h) + 'px';
    };
    if (img.complete) go(); else img.addEventListener('load', go, { once: true });
  }
  function topMoveTo(i) {
    const t = cur.top, [x] = t.splice(hold.at, 1); t.splice(i, 0, x); hold.at = i;
  }
  function topDrop() { const i = hold.at; hold = null; B.play('accept'); touch(cur); paint(`[data-slot="${i}"]`); }
  function topCancel() { cur.top = JSON.parse(hold.snap); const f = hold.from; hold = null; B.play('back'); paint(`[data-slot="${f}"]`); }
  function topRemove() { const i = hold.at; cur.top[i] = null; hold = null; B.play('back'); touch(cur); paint(`[data-slot="${i}"]`); B.toast('Puesto vacío'); }
  function topNote(i) {
    const x = cur.top[i]; if (!x) return;
    const g = gameOf(x.r);
    B.nameEditor(root, { label: `Nota para ${cleanTitle(g ? g.title : x.r.t)}`, value: x.note || '', extra: x.note ? [{ label: 'Quitar la nota', run: () => { delete x.note; touch(cur); paint(`[data-slot="${i}"]`); } }] : [] },
      (v) => { x.note = v; touch(cur); paint(`[data-slot="${i}"]`); });
    hintsNow();
  }

  // ---------- Elegir juegos (bandeja o puesto del top) ----------
  function openPicker(mode, slot) {
    picker = { mode, slot, q: '', added: 0 };
    B.play('accept'); paint();
  }
  function pickerResults() {
    const q = B.norm(picker.q).trim(), words = q.split(/\s+/).filter(Boolean);
    // Sin buscar: los del origen de la lista. Buscando: en todo el archivo.
    const base = words.length ? sourceGames({ type: 'blank' }) : sourceGames(cur.src);
    const hit = words.length ? base.filter((g) => { const n = B.norm(g.title); return words.every((w) => n.includes(w)); }) : base;
    return fuera(cur, hit).slice(0, 60);
  }
  function paintPicker() {
    let ov = root.querySelector('.tk-ov'); if (!ov) { ov = document.createElement('div'); root.appendChild(ov); }
    ov.className = 'tk-ov nav-trap';
    const res = pickerResults();
    picker.res = res;
    const title = picker.mode === 'slot' ? `Elige el nº ${picker.slot + 1}` : 'Añadir juegos a la bandeja';
    const sub = picker.q ? `Buscando «${esc(picker.q)}» en todo el archivo` : cur.src.type === 'blank' ? 'Los más conocidos de tu archivo' : `De ${esc(srcLabel(cur.src))}, de más a menos conocido`;
    ov.innerHTML = `<div class="tk-ov-box tk-pick"><div class="tk-pick-head"><div><h2 class="tk-h2">${title}</h2><div class="tk-pick-sub">${sub}${picker.added ? ` · <b>${picker.added}</b> ${picker.added === 1 ? 'añadido' : 'añadidos'}` : ''}</div></div>
      <button type="button" class="tk-search" data-nav data-act="search">⌕ ${picker.q ? esc(picker.q) : 'Buscar por nombre'}</button></div>
      <div class="tk-pick-grid">${res.map((g, i) => `<button type="button" class="tk-pick-it" data-nav data-pk="${i}"><span class="tk-pick-cv"><img src="${esc(coverOf(g))}" alt="" loading="lazy"></span><b>${esc(cleanTitle(g.title))}</b><small>${esc([platName(g.platform), g.year].filter(Boolean).join(' · '))}</small></button>`).join('')
        || `<div class="tk-none">${picker.q ? 'Ningún juego se llama así (o ya están todos en la lista).' : 'Ya están todos en la lista. Busca por nombre para añadir otros.'}</div>`}</div></div>`;
    ov.querySelector('[data-act="search"]').onclick = () => {
      ov.hidden = true;
      B.nameEditor(root, { label: 'Buscar un juego', value: picker.q }, (v) => { picker.q = v; ov.hidden = false; paint('.tk-ov [data-pk="0"]'); });
      hintsNow();
    };
    ov.querySelectorAll('[data-pk]').forEach((b) => {
      b.onclick = () => {
        const g = picker.res[+b.dataset.pk]; if (!g) return;
        if (picker.mode === 'slot') { cur.top[picker.slot] = { r: ref(g) }; const s = picker.slot; picker = null; B.play('accept'); touch(cur); paint(`[data-slot="${s}"]`); return; }
        cur.tray.push(ref(g)); picker.added++; touch(cur); B.play('accept');
        const i = +b.dataset.pk; paint(`.tk-ov [data-pk="${Math.min(i, Math.max(0, picker.res.length - 2))}"]`);
      };
      b.addEventListener('bs-focus', () => { const g = picker.res[+b.dataset.pk]; if (g) B.setBackground('tk-g:' + g.id, coverOf(g), '#151a28'); });
    });
  }
  function closeOverlay() {
    const wasPicker = picker;
    picker = null; chooser = null;
    B.play('back');
    if (wasPicker && view === 'tier') paint(cur.tray.length ? `[data-item="t:${cur.tray.length - 1}"]` : '[data-act="add"]');
    else if (wasPicker && view === 'top') paint(`[data-slot="${wasPicker.slot}"]`);
    else paint('.tk-strip-new [data-new]');
  }

  // ---------- Exportar ----------
  const FORMATS = [{ id: 'wide', name: 'Panorámica', w: 2560, h: 1440 }, { id: 'tall', name: 'Vertical para el móvil', w: 1080, h: 1920 }, { id: 'square', name: 'Cuadrada', w: 1440, h: 1440 }];
  function openExport(l, from) {
    cur = l; hold = null; backTo = from; view = 'export';
    exp = exp && exp.listId === l.id ? exp : { listId: l.id, fmt: 'wide', names: false, rows: true, me: true, busy: false };
    B.play('accept'); paint('[data-act="save"]');
  }
  function paintExport() {
    const l = cur, f = FORMATS.find((x) => x.id === exp.fmt);
    const opt = (key, a, b, on, extra = '') => `<button type="button" class="tk-opt${on ? ' sel' : ''}" data-nav data-opt="${key}" ${extra}>${a}<span>${b}</span></button>`;
    root.innerHTML = `<div class="tk tk-exp">
      <div class="tk-head"><div><div class="tk-kick">Así quedará la imagen</div><h1 class="tk-h1">Exportar para compartir</h1></div><div class="tk-meta">${esc(l.title)}<br>${f.w} × ${f.h}</div></div>
      <div class="tk-exp-grid"><div class="tk-prev"><canvas class="tk-canvas"></canvas><div class="tk-prev-wait">Preparando la imagen…</div></div>
      <div class="tk-opts"><div class="tk-sec">Formato</div><div class="tk-ch">${FORMATS.map((x) => opt('fmt:' + x.id, x.name, `${x.w} × ${x.h}`, exp.fmt === x.id, 'data-radio')).join('')}</div>
        <div class="tk-sec">Detalles</div><div class="tk-ch">${opt('names', 'Nombres bajo las carátulas', exp.names ? 'Sí' : 'No', false)}${l.kind === 'tier' ? opt('rows', 'Nombres de las filas', exp.rows ? 'Sí' : 'No', false) : ''}${opt('me', 'Mi avatar y nombre', exp.me ? 'Sí' : 'No', false)}</div>
        <button type="button" class="tk-save" data-nav data-act="save">${exp.busy ? 'Guardando…' : 'Guardar imagen'}</button>
        <div class="tk-where">${api.tierlistSave ? 'Se guarda en <b>Relicario-datos\\tierlists\\</b> como JPEG y se abre la carpeta.' : 'Se descarga como JPEG.'}</div></div></div></div>`;
    root.querySelectorAll('[data-opt]').forEach((b) => (b.onclick = () => {
      const k = b.dataset.opt;
      if (k.startsWith('fmt:')) exp.fmt = k.slice(4); else exp[k] = !exp[k];
      B.play('move'); paint(`[data-opt="${k}"]`);
    }));
    root.querySelector('[data-act="save"]').onclick = () => saveImage();
    const fc = firstCover(l); B.setBackground('tk-exp:' + l.id, fc, '#151a28');
    drawPreview();
  }
  let drawGen = 0;
  async function drawPreview() {
    const gen = ++drawGen, c = root.querySelector('.tk-canvas'); if (!c) return;
    const f = FORMATS.find((x) => x.id === exp.fmt);
    const box = root.querySelector('.tk-prev');
    // La vista previa ocupa todo el sitio sin deformarse.
    const W = box.clientWidth, H = box.clientHeight, ar = f.w / f.h;
    let w = W, h = W / ar; if (h > H) { h = H; w = H * ar; }
    c.style.width = Math.floor(w) + 'px'; c.style.height = Math.floor(h) + 'px';
    try {
      await render(c, f, exp, cur);
      if (gen !== drawGen) return;
      const wt = root.querySelector('.tk-prev-wait'); if (wt) wt.remove();
    } catch (e) { console.error(e); const wt = root.querySelector('.tk-prev-wait'); if (wt) wt.textContent = 'No se pudo preparar la imagen'; }
  }
  async function saveImage() {
    if (exp.busy) return;
    exp.busy = true; paint('[data-act="save"]');
    try {
      const f = FORMATS.find((x) => x.id === exp.fmt), c = document.createElement('canvas');
      await render(c, f, exp, cur);
      const url = c.toDataURL('image/jpeg', 0.93);
      const d = new Date(), name = `${cur.title} ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
      if (api.tierlistSave) {
        const file = await api.tierlistSave(name, url);
        B.play('accept'); B.toast(file ? 'Imagen guardada en Relicario-datos\\tierlists' : 'No se pudo guardar la imagen');
      } else {
        const a = document.createElement('a'); a.href = url; a.download = name.replace(/[\\/:*?"<>|]+/g, '') + '.jpg'; a.click();
        B.play('accept'); B.toast('Imagen descargada');
      }
    } catch (e) { console.error(e); B.toast('No se pudo guardar la imagen'); }
    exp.busy = false; if (view === 'export' && mine()) paint('[data-act="save"]');
  }

  // Dibujo de la imagen (se usa para la vista previa y para guardarla, al tamaño real).
  const imgCache = new Map();
  function loadImg(src) {
    if (!src) return Promise.resolve(null);
    if (imgCache.has(src)) return imgCache.get(src);
    const p = new Promise((res) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
    imgCache.set(src, p); if (imgCache.size > 300) imgCache.delete(imgCache.keys().next().value);
    return p;
  }
  const cssVar = (n, d) => (getComputedStyle(document.body).getPropertyValue(n) || '').trim() || d;
  function rr(x, cx, cy, w, h, r) { x.beginPath(); x.roundRect(cx, cy, w, h, r); }
  function fitText(x, t, maxW) { if (x.measureText(t).width <= maxW) return t; let s = t; while (s.length > 1 && x.measureText(s + '…').width > maxW) s = s.slice(0, -1); return s + '…'; }
  function cover(x, im, cx, cy, w, h, r) {
    x.save(); rr(x, cx, cy, w, h, r); x.clip();
    if (im) { const s = Math.max(w / im.naturalWidth, h / im.naturalHeight), iw = im.naturalWidth * s, ih = im.naturalHeight * s; x.drawImage(im, cx + (w - iw) / 2, cy + (h - ih) / 2, iw, ih); }
    else { x.fillStyle = '#1a1f2c'; x.fillRect(cx, cy, w, h); }
    x.restore();
    x.save(); rr(x, cx + 0.5, cy + 0.5, w - 1, h - 1, r); x.strokeStyle = 'rgba(255,255,255,.10)'; x.lineWidth = 1; x.stroke(); x.restore();
  }
  async function render(c, f, o, l) {
    await document.fonts.ready;
    const W = f.w, H = f.h; c.width = W; c.height = H;
    const x = c.getContext('2d');
    const u = Math.min(W, H) / 1440; // unidad: 1 a 1440 px de lado corto
    const fTitle = cssVar('--bs-font-title', 'sans-serif'), fBody = cssVar('--bs-font-body', 'sans-serif');
    const accent = cssVar('--bs-color-accent', '#7cc4ff');
    const refs = l.kind === 'top' ? l.top.map((t) => (t ? t.r : null)) : null;
    const games = l.kind === 'top' ? refs.map((r) => (r ? gameOf(r) : null)) : null;
    const rowsG = l.kind === 'tier' ? l.rows.map((r) => r.items.map(gameOf).filter(Boolean)) : null;
    const all = l.kind === 'top' ? games.filter(Boolean) : rowsG.flat();
    const ims = new Map(await Promise.all(all.map(async (g) => [g.id, await loadImg(coverOf(g))])));
    const im = (g) => (g ? ims.get(g.id) : null);
    // Fondo: la primera carátula, muy desenfocada y oscura.
    x.fillStyle = '#07080d'; x.fillRect(0, 0, W, H);
    const bgI = im(all[0]);
    if (bgI) { x.save(); x.filter = `blur(${Math.round(60 * u)}px) brightness(.24) saturate(1.2)`; const s = Math.max(W / bgI.naturalWidth, H / bgI.naturalHeight) * 1.15; x.drawImage(bgI, (W - bgI.naturalWidth * s) / 2, (H - bgI.naturalHeight * s) / 2, bgI.naturalWidth * s, bgI.naturalHeight * s); x.restore(); }
    const g1 = x.createLinearGradient(0, 0, 0, H); g1.addColorStop(0, 'rgba(7,8,13,.55)'); g1.addColorStop(.3, 'rgba(7,8,13,0)'); g1.addColorStop(.75, 'rgba(7,8,13,0)'); g1.addColorStop(1, 'rgba(7,8,13,.8)');
    x.fillStyle = g1; x.fillRect(0, 0, W, H);
    const P = Math.round(70 * u), top = Math.round(56 * u);
    // Cabecera
    x.textBaseline = 'alphabetic';
    x.fillStyle = accent; x.font = `700 ${Math.round(17 * u)}px ${fBody}`; x.letterSpacing = `${Math.round(5 * u)}px`;
    x.fillText(kicker(l).toUpperCase(), P, top + 18 * u);
    x.letterSpacing = '0px';
    let meW = 0;
    if (o.me) {
      const name = (window.Profile && window.Profile.data && window.Profile.data.name) || 'Jugador';
      x.font = `700 ${Math.round(22 * u)}px ${fBody}`;
      const tw = x.measureText(name).width, r = 22 * u, cx = W - P - tw - r * 2 - 14 * u, cy = top + 30 * u;
      meW = tw + r * 2 + 34 * u;
      let av = null;
      try { const tmp = document.createElement('div'); tmp.innerHTML = window.Profile ? window.Profile.avatarHtml(window.Profile.data.avatar) : ''; const i = tmp.querySelector('img'); if (i) av = await loadImg(i.getAttribute('src')); } catch (e) { /* sin avatar */ }
      x.save(); x.beginPath(); x.arc(cx + r, cy, r, 0, Math.PI * 2); x.fillStyle = '#000'; x.fill(); x.clip();
      if (av) { const s = Math.max(2 * r / av.naturalWidth, 2 * r / av.naturalHeight); x.drawImage(av, cx + r - av.naturalWidth * s / 2, cy - av.naturalHeight * s / 2, av.naturalWidth * s, av.naturalHeight * s); }
      else { x.fillStyle = '#fff'; x.font = `700 ${Math.round(20 * u)}px ${fBody}`; x.textAlign = 'center'; x.fillText(name[0].toUpperCase(), cx + r, cy + 7 * u); x.textAlign = 'left'; }
      x.restore();
      x.beginPath(); x.arc(cx + r, cy, r, 0, Math.PI * 2); x.strokeStyle = 'rgba(255,255,255,.25)'; x.lineWidth = 2 * u; x.stroke();
      x.fillStyle = '#e6eaf3'; x.font = `700 ${Math.round(22 * u)}px ${fBody}`; x.fillText(name, cx + r * 2 + 14 * u, cy + 8 * u);
    }
    x.fillStyle = '#fff'; x.font = `700 ${Math.round(46 * u)}px ${fTitle}`;
    x.fillText(fitText(x, l.title, W - P * 2 - meW), P, top + 74 * u);
    const bodyTop = top + 110 * u, bodyBot = H - 70 * u;
    // Pie
    x.fillStyle = '#6f7a92'; x.font = `700 ${Math.round(14 * u)}px ${fBody}`; x.letterSpacing = `${Math.round(4 * u)}px`;
    x.fillText('RELICARIO · EL GRAN ARCHIVO DE LOS VIDEOJUEGOS', P, H - 32 * u);
    const d = new Date(), ds = `${String(d.getDate()).padStart(2, '0')} · ${String(d.getMonth() + 1).padStart(2, '0')} · ${d.getFullYear()}`;
    x.textAlign = 'right'; x.fillText(ds, W - P, H - 32 * u); x.textAlign = 'left'; x.letterSpacing = '0px';
    if (l.kind === 'tier') drawTier(x, l, rowsG, im, o, { P, top: bodyTop, bot: bodyBot, W, u, fTitle, fBody });
    else drawTop(x, l, games, im, o, { P, top: bodyTop, bot: bodyBot, W, H, u, fTitle, fBody });
  }
  function drawTier(x, l, rowsG, im, o, k) {
    const { P, u, fTitle, fBody } = k, n = l.rows.length, gap = 12 * u;
    const rowH = (k.bot - k.top - gap * (n - 1)) / n, labW = (o.rows ? 170 : 96) * u, inner = 12 * u;
    const nameH = o.names ? 22 * u : 0;
    const avW = k.W - 2 * P - labW - inner * 2, avH = rowH - inner * 2;
    const arsOf = (gs) => gs.map((g) => { const m = im(g); return m ? m.naturalWidth / m.naturalHeight : 0.72; });
    const fitsAt = (ars, per, h) => { for (let s = 0; s < ars.length; s += per) { const a = ars.slice(s, s + per); if (a.reduce((p, q) => p + q, 0) * h + (a.length - 1) * 8 * u > avW + 0.5) return false; } return true; };
    // Para cada fila, la carátula más grande que cabe (en 1, 2 o 3 líneas); y de todas, la menor.
    let commonH = Infinity;
    for (const gs of rowsG) {
      if (!gs.length) continue;
      const ars = arsOf(gs); let best = 0;
      for (let L = 1; L <= 3; L++) {
        const per = Math.ceil(gs.length / L); let h = (avH - (L - 1) * 8 * u) / L - nameH;
        for (let s = 0; s < gs.length; s += per) { const a = ars.slice(s, s + per).reduce((p, q) => p + q, 0); h = Math.min(h, (avW - (Math.min(per, gs.length - s) - 1) * 8 * u) / a); }
        best = Math.max(best, h);
      }
      commonH = Math.min(commonH, best);
    }
    l.rows.forEach((r, i) => {
      const y = k.top + i * (rowH + gap);
      x.save(); rr(x, P, y, k.W - 2 * P, rowH, 10 * u); x.fillStyle = 'rgba(14,17,28,.62)'; x.fill(); x.strokeStyle = 'rgba(255,255,255,.06)'; x.lineWidth = 1; x.stroke(); x.restore();
      x.fillStyle = r.color; x.fillRect(P, y + 14 * u, 4 * u, rowH - 28 * u);
      const bigF = Math.min(rowH * 0.5, 64 * u);
      x.font = `700 ${Math.round(bigF)}px ${fTitle}`; x.fillStyle = r.color;
      if (o.rows) {
        x.fillText(r.label, P + 26 * u, y + rowH / 2 + bigF * 0.25);
        x.font = `700 ${Math.round(Math.min(11 * u, rowH * .1))}px ${fBody}`; x.fillStyle = '#8e97ad'; x.letterSpacing = `${Math.round(2 * u)}px`;
        x.fillText(fitText(x, r.name.toUpperCase(), labW - 34 * u), P + 26 * u, y + rowH / 2 + bigF * 0.25 + 22 * u);
        x.letterSpacing = '0px';
      } else { x.textAlign = 'center'; x.fillText(r.label, P + labW / 2, y + rowH / 2 + bigF * 0.36); x.textAlign = 'left'; }
      x.fillStyle = 'rgba(255,255,255,.07)'; x.fillRect(P + labW, y, 1, rowH);
      // Carátulas: en 1, 2 o 3 líneas, las que dejen la carátula más grande.
      const gs = rowsG[i]; if (!gs.length) return;
      const ars = arsOf(gs);
      // La misma altura de carátula en todas las filas (la de la fila más llena); cada fila usa las líneas que necesite.
      const h = commonH;
      let per = gs.length;
      for (let L = 1; L <= 3; L++) { per = Math.ceil(gs.length / L); if (fitsAt(ars, per, h)) break; }
      const lines = Math.ceil(gs.length / per), blockH = lines * (h + nameH) + (lines - 1) * 8 * u;
      let yy = y + (rowH - blockH) / 2;
      for (let s = 0; s < gs.length; s += per) {
        let xx = P + labW + inner;
        gs.slice(s, s + per).forEach((g, j) => {
          const w = h * ars[s + j];
          cover(x, im(g), xx, yy, w, h, 5 * u);
          if (o.names) { x.font = `700 ${Math.round(Math.min(13 * u, nameH * .62))}px ${fBody}`; x.fillStyle = '#cfd5e3'; x.textAlign = 'center'; x.fillText(fitText(x, cleanTitle(g.title), w), xx + w / 2, yy + h + nameH * .78); x.textAlign = 'left'; }
          xx += w + 8 * u;
        });
        yy += h + nameH + 8 * u;
      }
    });
  }
  function drawTop(x, l, games, im, o, k) {
    const { P, u, fTitle, fBody, W } = k, top = k.top, bot = k.bot, tall = k.H > W;
    const gold = '#e3c178', COL = [gold, '#c9d3e6', '#c79a6b'];
    const fit = (m, w, h) => { const ar = m ? m.naturalWidth / m.naturalHeight : 0.72; let cw = w, ch = w / ar; if (ch > h) { ch = h; cw = h * ar; } return { cw, ch }; };
    const caption = (i, g, cx, cy, maxW, big) => {
      x.font = `700 ${Math.round((big ? 74 : 44) * u)}px ${fTitle}`; x.fillStyle = COL[i] || '#6f7a92';
      x.fillText(String(i + 1), cx, cy + (big ? 58 : 36) * u);
      const nx = cx + (big ? 78 : 46) * u + (i + 1 >= 10 ? 20 * u : 0);
      if (!g) return;
      x.fillStyle = '#fff'; x.font = `700 ${Math.round((big ? 26 : 18) * u)}px ${fBody}`; x.fillText(fitText(x, cleanTitle(g.title), maxW - (nx - cx)), nx, cy + (big ? 28 : 18) * u);
      const note = l.top[i] && l.top[i].note;
      x.fillStyle = '#aab2c8'; x.font = `400 ${Math.round((big ? 18 : 14) * u)}px ${fBody}`;
      x.fillText(fitText(x, [platName(g.platform), g.year].filter(Boolean).join(' · ') + (note ? ` · «${note}»` : ''), maxW - (nx - cx)), nx, cy + (big ? 56 : 38) * u);
    };
    const coverAt = (g, cx, cy, w, h, ring, ah = 'center', av = 'bottom') => { const m = im(g); const { cw, ch } = fit(m, w, h); const ox = cx + (ah === 'left' ? 0 : (w - cw) / 2), oy = cy + (av === 'top' ? 0 : h - ch); cover(x, m, ox, oy, cw, ch, 8 * u); if (ring) { x.save(); rr(x, ox - 2 * u, oy - 2 * u, cw + 4 * u, ch + 4 * u, 10 * u); x.strokeStyle = ring; x.lineWidth = 4 * u; x.stroke(); x.restore(); } return { ox, oy, cw, ch }; };
    let lx, ly, lw, lh;
    if (!tall) {
      const leftW = (W - 2 * P) * 0.55, capH = 80 * u;
      const r1 = games[0] ? coverAt(games[0], P, top, leftW, bot - top - capH, gold, 'left', 'top') : null;
      caption(0, games[0], P, (r1 ? r1.oy + r1.ch : top) + 18 * u, leftW, true);
      const rx = P + leftW + 50 * u, rw = W - P - rx, podH = (bot - top) * 0.36;
      [1, 2].forEach((i, j) => { const pw = (rw - 24 * u) / 2, px = rx + j * (pw + 24 * u); if (games[i]) coverAt(games[i], px, top, pw, podH, null); caption(i, games[i], px, top + podH + 12 * u, pw, false); });
      lx = rx; ly = top + podH + 80 * u; lw = rw; lh = bot - ly;
    } else {
      const oneH = (bot - top) * 0.36;
      const r1 = games[0] ? coverAt(games[0], P, top, W - 2 * P, oneH, gold, 'center', 'top') : null;
      caption(0, games[0], r1 ? r1.ox : P, (r1 ? r1.oy + r1.ch : top + oneH) + 16 * u, r1 ? r1.cw : W - 2 * P, true);
      const py = top + oneH + 100 * u, podH = (bot - top) * 0.17;
      [1, 2].forEach((i, j) => { const pw = (W - 2 * P - 24 * u) / 2, px = P + j * (pw + 24 * u); if (games[i]) coverAt(games[i], px, py, pw, podH, null); caption(i, games[i], px, py + podH + 10 * u, pw, false); });
      lx = P; ly = py + podH + 74 * u; lw = W - 2 * P; lh = bot - ly;
    }
    // Del 4 al 10, en lista
    const rowH = lh / 7;
    x.save(); rr(x, lx, ly, lw, lh, 12 * u); x.fillStyle = 'rgba(14,17,28,.62)'; x.fill(); x.restore();
    for (let i = 3; i < 10; i++) {
      const y = ly + (i - 3) * rowH, g = games[i];
      if (i > 3) { x.fillStyle = 'rgba(255,255,255,.06)'; x.fillRect(lx + 18 * u, y, lw - 36 * u, 1); }
      const fs = Math.min(26 * u, rowH * 0.5);
      x.font = `700 ${Math.round(fs)}px ${fTitle}`; x.fillStyle = '#6f7a92'; x.textAlign = 'right'; x.fillText(String(i + 1), lx + 58 * u, y + rowH / 2 + fs * 0.36); x.textAlign = 'left';
      if (!g) continue;
      const boxH = rowH - 12 * u, boxW = boxH * 1.45, m = im(g), f2 = fit(m, boxW, boxH);
      cover(x, m, lx + 74 * u + (boxW - f2.cw) / 2, y + 6 * u + (boxH - f2.ch) / 2, f2.cw, f2.ch, 4 * u);
      const tx = lx + 74 * u + boxW + 18 * u, ts = Math.min(18 * u, rowH * 0.34);
      const meta = [platName(g.platform), g.year].filter(Boolean).join(' · ');
      x.font = `400 ${Math.round(ts * .8)}px ${fBody}`; const mw = x.measureText(meta).width;
      x.fillStyle = '#8e97ad'; x.textAlign = 'right'; x.fillText(meta, lx + lw - 18 * u, y + rowH / 2 + ts * 0.3); x.textAlign = 'left';
      x.fillStyle = '#fff'; x.font = `700 ${Math.round(ts)}px ${fBody}`;
      const note = l.top[i] && l.top[i].note;
      x.fillText(fitText(x, cleanTitle(g.title) + (o.names && note ? ` · «${note}»` : ''), lx + lw - 36 * u - mw - tx), tx, y + rowH / 2 + ts * 0.35);
    }
  }

  // ---------- Borrar y duplicar ----------
  function dupList(i) {
    const l = JSON.parse(JSON.stringify(D.lists[i]));
    l.id = uid(); l.title = l.title + ' (copia)'; l.created = l.updated = Date.now();
    D.lists.splice(i, 0, l); save(); B.play('accept'); B.toast('Copia hecha'); paint(`[data-list="${i}"]`);
  }
  function delList(i) {
    if (!delArm || Date.now() - delArm > 4000) { delArm = Date.now(); B.toast('Pulsa Start otra vez para borrarla'); B.play('move'); return; }
    delArm = 0; const [l] = D.lists.splice(i, 1); save(); B.play('back'); B.toast(`«${l.title}» borrada`);
    paint(D.lists.length ? `[data-list="${Math.min(i, D.lists.length - 1)}"]` : '[data-new="blank"]');
  }

  // ---------- Registro ----------
  B.registerScreen('tierlists', {
    render: (el) => {
      root = el; view = 'home'; cur = null; hold = null; picker = null; chooser = null;
      el.innerHTML = '<div class="tk-none">Cargando…</div>';
      ready.then(() => lista.pronto()).then(() => { if (root === el) paint(); });
    },
    onShow: () => { if (root && mine() && lista.hecho()) paint(); },
    onResize: () => { if (root && view === 'export') drawPreview(); if (root && view === 'top') fitOne(); },
    get crumb() { return ['Explorar', 'Tierlists']; },
    hints: () => {
      if (B.nameEditorOpen()) return NAME_HINTS;
      const f = B.focused, d = (f && f.dataset) || {};
      if (picker) return [['A', d.act === 'search' ? 'Buscar' : picker.mode === 'slot' ? 'Elegir' : 'Añadir'], ['B', picker.mode === 'slot' ? 'Cancelar' : 'Terminar']];
      if (chooser) return [['A', 'Elegir'], ['B', 'Cancelar']];
      if (view === 'home') return d.list != null ? [['A', 'Abrir'], ['X', 'Exportar imagen'], ['Y', 'Duplicar'], ['Start', 'Borrar'], ['B', 'Volver']] : [['A', 'Empezar'], ['B', 'Volver']];
      if (view === 'tier') {
        if (hold) return [['A', 'Soltar aquí'], ['◀ ▶ ▲ ▼', 'Mover'], ['X', 'Quitar'], ['B', 'Cancelar']];
        if (d.item != null) return [['A', 'Coger'], ['X', 'Ver ficha'], ...(d.item.startsWith('t:') ? [] : [['Y', 'Renombrar fila']]), ['Start', 'Exportar imagen'], ['B', 'Volver']];
        if (d.lab != null) return [['A', 'Renombrar fila'], ['Start', 'Exportar imagen'], ['B', 'Volver']];
        if (d.act === 'title') return [['A', 'Cambiar nombre'], ['Start', 'Exportar imagen'], ['B', 'Volver']];
        return [['A', 'Añadir juegos'], ['Start', 'Exportar imagen'], ['B', 'Volver']];
      }
      if (view === 'top') {
        if (hold) return [['A', 'Soltar aquí'], ['▲ ▼', 'Mover'], ['X', 'Quitar'], ['B', 'Cancelar']];
        if (d.act === 'title') return [['A', 'Cambiar nombre'], ['Start', 'Exportar imagen'], ['B', 'Volver']];
        const x = d.slot != null && cur.top[+d.slot];
        return x ? [['A', 'Coger y mover'], ['X', 'Ver ficha'], ['Y', x.note ? 'Cambiar nota' : 'Escribir nota'], ['Start', 'Exportar imagen'], ['B', 'Volver']] : [['A', 'Elegir juego'], ['Start', 'Exportar imagen'], ['B', 'Volver']];
      }
      if (view === 'export') return [['A', 'Elegir'], ['B', backTo === 'home' ? 'Volver a la lista' : 'Volver']];
      return [['B', 'Volver']];
    },
    onAction(a) {
      if (!root) return false;
      if (B.nameEditorOpen()) {
        const r = B.nameEditorAction(a);
        if (a === 'back') { const ov = root.querySelector('.tk-ov'); if (ov && ov.hidden) { ov.hidden = false; const t = ov.querySelector('[data-act="search"]'); if (t) B.focus(t); } }
        hintsNow(); return r;
      }
      const f = B.focused, d = (f && f.dataset) || {};
      if (picker || chooser) {
        if (a === 'back') { if (chooser && chooser.kind && chooser.prev) { chooser = chooser.prev; paint(); return true; } closeOverlay(); return true; }
        if (['mark', 'menu', 'prev', 'next'].includes(a)) return true;
        return false;
      }
      if (view === 'home') {
        if (d.list != null) {
          const i = +d.list;
          if (a === 'mark') { openExport(D.lists[i], 'home'); return true; }
          if (a === 'music') { dupList(i); return true; }
          if (a === 'menu') { delList(i); return true; }
        }
        if (a === 'mark') return true;
        return false;
      }
      if (view === 'tier') {
        if (hold) {
          if (['up', 'down', 'left', 'right'].includes(a)) return holdMove(a);
          if (a === 'back') { cancelHold(); return true; }
          if (a === 'mark') { removeHeld(); return true; }
          if (a === 'accept') { drop(); return true; }
          return a !== 'music';
        }
        if (a === 'mark') { if (d.item != null) { const [r, i] = parseAt(d.item); const g = gameOf(rowArr(r)[i]); if (g) B.openGame(g); } return true; }
        if (a === 'music') { if (d.item != null && !d.item.startsWith('t:')) { renameRow(parseAt(d.item)[0]); return true; } return false; }
        if (a === 'menu') { openExport(cur, 'tier'); return true; }
        if (a === 'back') { view = 'home'; const i = D.lists.indexOf(cur); B.play('back'); paint(`[data-list="${Math.max(0, i)}"]`); return true; }
        return false;
      }
      if (view === 'top') {
        if (hold) {
          if (['up', 'left'].includes(a)) { if (hold.at > 0) { topMoveTo(hold.at - 1); B.play('move'); paint(`[data-slot="${hold.at}"]`); } return true; }
          if (['down', 'right'].includes(a)) { if (hold.at < 9) { topMoveTo(hold.at + 1); B.play('move'); paint(`[data-slot="${hold.at}"]`); } return true; }
          if (a === 'back') { topCancel(); return true; }
          if (a === 'mark') { topRemove(); return true; }
          if (a === 'accept') { topDrop(); return true; }
          return a !== 'music';
        }
        const x = d.slot != null ? cur.top[+d.slot] : null;
        if (a === 'mark') { if (x) { const g = gameOf(x.r); if (g) B.openGame(g); } return true; }
        if (a === 'music') { if (x) { topNote(+d.slot); return true; } return false; }
        if (a === 'menu') { openExport(cur, 'top'); return true; }
        if (a === 'back') { view = 'home'; const i = D.lists.indexOf(cur); B.play('back'); paint(`[data-list="${Math.max(0, i)}"]`); return true; }
        return false;
      }
      if (view === 'export') {
        if (a === 'back') { B.play('back'); if (backTo === 'home') { view = 'home'; paint(`[data-list="${Math.max(0, D.lists.indexOf(cur))}"]`); } else { view = backTo; paint(view === 'top' ? '[data-slot="0"]' : firstItemSel()); } return true; }
        if (['mark', 'menu', 'prev', 'next'].includes(a)) return true;
        return false;
      }
      return false;
    },
  });
  window.addEventListener('resize', () => { if (mine() && view === 'export') drawPreview(); if (mine() && view === 'top') fitOne(); });

  B.registerExplore({ id: 'tierlists', icon: 'S', name: 'Tierlists', color: '#4a3a1c', open: () => B.openScreen('tierlists'),
    meta: () => { const n = D.lists.length; return n ? `${n} ${n === 1 ? 'guardada' : 'guardadas'}` : 'Aún sin ninguna'; },
    text: () => 'Ordena tus juegos en filas S, A, B, C y D o haz tu top 10, y guárdalo en imagen para compartirlo.' });
  // Para el panel del menú (paneles.js): las tres primeras filas de la última tierlist que tocaste, con sus carátulas.
  function preview() {
    const l = [...D.lists].filter((x) => x.kind === 'tier').sort((a, b) => (b.updated || 0) - (a.updated || 0))
      .find((x) => x.rows.some((r) => r.items.length));
    if (!l) return null;
    return l.rows.slice(0, 3).map((r) => ({ label: r.label, color: r.color, covers: r.items.map(gameOf).map(coverOf).filter(Boolean).slice(0, 5) }));
  }
  window.RelicarioTierlists = { get lists() { return D.lists; }, preview, ROWS: TIERS };
})();
