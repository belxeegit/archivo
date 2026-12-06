// relicario 1.0.3 — Creadores y estudios, con foto.
// · Pestaña «Creadores» en la ficha: quién dirigió, produjo, diseñó, escribió y puso música al juego, y qué estudios
//   lo hicieron, con su foto o su logo (de Wikidata y Wikimedia Commons; la app los baja una vez y los guarda).
// · Pantalla del creador: su foto, quién es y todos sus juegos que hay en el archivo, en grande, con su papel en cada uno.
// · Estudios (Explorar): cada estudio con su logo.
// Tus propias fotos van en Relicario-datos/fotos-creadores/ con el nombre de la persona o del estudio
// (por ejemplo «shigeru-miyamoto.jpg» o «nintendo.png») y mandan sobre las de Wikipedia.
// Se apaga en Ajustes → «Creadores y fotos de Wikipedia».
(() => {
  const B = window.Boxshelf;
  if (!B || !B.wiki) return;
  const esc = (s) => B.esc(s);
  const KEY = 'rel-wiki-creadores';
  const enabled = () => localStorage.getItem(KEY) !== 'no';
  const ROLE = { director: 'Dirige', producer: 'Produce', designer: 'Diseña', writer: 'Guion', composer: 'Música', developer: 'Desarrolla', publisher: 'Distribuye' };
  const ROLE_ORDER = ['director', 'producer', 'designer', 'writer', 'composer', 'developer', 'publisher'];
  const roleText = (rs) => ROLE_ORDER.filter((r) => rs.includes(r)).map((r, i) => (i ? ROLE[r].toLowerCase() : ROLE[r])).join(', ').replace(/, ([^,]*)$/, ' y $1');
  const initials = (n) => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const hue = (s) => { let h = 11; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
  const avatar = (x, cls = '') => `<span class="cr-photo ${cls}" data-photo="${esc(x.qid || '')}" style="--h:${hue(x.name)}"><i>${esc(initials(x.name))}</i></span>`;

  // ---------- Juegos del archivo por título ----------
  const normT = (t) => B.norm(t).replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/\bthe\b/g, ' ').replace(/\s+/g, ' ').trim();
  let byTitle = null;
  function index() {
    if (byTitle) return byTitle;
    byTitle = new Map();
    for (const g of B.library.games || []) {
      for (const t of new Set([g.title, ...(g.versions || []).map((v) => v.title)])) {
        const k = normT(t); if (!k) continue;
        const a = byTitle.get(k) || []; if (!a.includes(g)) a.push(g); byTitle.set(k, a);
      }
    }
    return byTitle;
  }
  // Un juego de Wikidata → los del archivo con ese título (en sus consolas, si Wikidata las dice).
  function matchWork(w) {
    const idx = index();
    let gs = [...new Set([w.title, w.alt].filter(Boolean).flatMap((t) => idx.get(normT(t)) || []))];
    // Si Wikidata dice sus consolas, solo esas. Si no coincide ninguna, solo los del mismo año (±1): así el remake de
    // 2010 de un estudio no se lleva el juego de 1997 que tiene el mismo nombre.
    const on = (w.platforms || []).length ? gs.filter((g) => w.platforms.includes(g.platform)) : [];
    if (on.length) return on;
    return gs.filter((g) => !w.year || !g.year || Math.abs(g.year - w.year) <= 1);
  }

  // ---------- Fotos ----------
  const photos = new Map();
  function photoUrl(x) {
    const file = x.image || x.logo;
    const k = (x.qid || '') + '|' + x.name;
    if (!photos.has(k)) photos.set(k, B.wiki.photo(x.qid || '', file || '', x.name).then((r) => (r && r.ok ? r.v : '')).catch(() => ''));
    return photos.get(k);
  }
  function paintPhoto(el, x) {
    if (!el) return;
    photoUrl(x).then((u) => {
      if (!u || !el.isConnected) return;
      const im = new Image();
      im.onload = () => { el.classList.add('has-img', x.image ? 'is-photo' : 'is-logo'); el.prepend(im); };
      im.src = u;
    });
  }

  // ---------- Pestaña «Creadores» en la ficha ----------
  const gameInfo = new Map();
  const infoOf = (g) => { if (!gameInfo.has(g.id)) gameInfo.set(g.id, B.wiki.game(g).then((r) => (r && r.ok ? r.v : null)).catch(() => null)); return gameInfo.get(g.id); };
  function card(x, i, kind) {
    const local = kind === 'studio' ? B.studioOf(x.name) : null;
    return `<button type="button" class="cr-card" data-nav data-kind="${kind}" data-i="${i}">${avatar(x, kind === 'studio' ? 'is-studio' : '')}
      <span class="cr-text"><small>${esc(roleText(x.roles))}</small><b>${esc(x.name)}</b>${x.desc ? `<em>${esc(x.desc)}</em>` : ''}</span>
      ${local && local.games.size ? `<span class="cr-n">${local.games.size}</span>` : ''}</button>`;
  }
  B.registerTab({
    id: 'creadores', label: 'Creadores',
    show: () => enabled(),
    render: () => '<div class="cr-tab"><p class="hint-small">Buscando quién hizo este juego…</p></div>',
    wire: async (body, g) => {
      const box = body.querySelector('.cr-tab');
      const info = await infoOf(g);
      if (!box.isConnected || B.game !== g) return;
      // Si Wikidata no trae estudios, se ponen los que dice el archivo (y se busca su logo).
      const own = [];
      if (!info || !info.studios.length) {
        for (const [field, role] of [['developer', 'developer'], ['publisher', 'publisher']]) {
          for (const n of String(g[field] || '').split(/\s*(?:\/|;)\s*/).map((x) => x.replace(/[?？�]+/g, '').trim()).filter(Boolean)) {
            const cur = own.find((x) => B.norm(x.name) === B.norm(n));
            if (cur) { if (!cur.roles.includes(role)) cur.roles.push(role); } else own.push({ name: n, roles: [role], desc: '', local: true });
          }
        }
      }
      const studios = info && info.studios.length ? info.studios : own;
      if (!(info && info.people.length) && !studios.length) {
        box.innerHTML = `<p class="hint-small">No hemos encontrado a sus creadores en Wikipedia${info ? '' : ' (o no hay internet)'}.</p>`;
        return;
      }
      const people = info ? info.people.slice().sort((a, b) => ROLE_ORDER.indexOf(a.roles[0]) - ROLE_ORDER.indexOf(b.roles[0])) : [];
      box.innerHTML = `${people.length ? `<h3 class="cr-h">Personas</h3><div class="cr-grid">${people.map((x, i) => card(x, i, 'person')).join('')}</div>` : ''}
        ${studios.length ? `<h3 class="cr-h">Estudios</h3><div class="cr-grid">${studios.map((x, i) => card(x, i, 'studio')).join('')}</div>` : ''}
        <p class="cr-src">${info ? 'Datos de Wikidata · fotos de Wikimedia Commons' : 'Estudios según el archivo · logos de Wikimedia Commons'}</p>`;
      box.querySelectorAll('.cr-card').forEach((c) => {
        const x = (c.dataset.kind === 'person' ? people : studios)[+c.dataset.i];
        c.onclick = () => { B.play('accept'); openCreator({ ...x, kind: c.dataset.kind }); };
        if (x.local) {
          // Estudio que solo viene del archivo: se busca en Wikidata para el logo y la descripción.
          studioOf(x.name).then((s) => {
            if (!c.isConnected) return;
            if (!s) { paintPhoto(c.querySelector('.cr-photo'), x); return; }
            Object.assign(x, { qid: s.qid, logo: s.logo, image: s.logo ? '' : s.image, desc: s.desc });
            const t = c.querySelector('.cr-text'); if (s.desc && t && !t.querySelector('em')) t.insertAdjacentHTML('beforeend', `<em>${esc(s.desc)}</em>`);
            paintPhoto(c.querySelector('.cr-photo'), x);
          });
          return;
        }
        paintPhoto(c.querySelector('.cr-photo'), x);
      });
      if (document.querySelector('#tab-body') && B.focused && !B.focused.isConnected) B.focus(box.querySelector('[data-nav]'));
    },
    hints: [['A', 'Ver sus juegos'], ['LB RB', 'Pestaña'], ['B', 'Volver']],
  });

  // ---------- Pantalla del creador / estudio ----------
  let who = null, data = null, roleFilter = 'all', root = null, token = 0;
  function openCreator(x) {
    who = x; data = null; roleFilter = 'all';
    B.openScreen('creador');
    const my = ++token;
    if (x.kind === 'person' || x.qid) {
      B.wiki.person(x.qid).then((r) => {
        if (my !== token) return;
        data = r && r.ok ? r.v : { works: [] };
        if (B.screen === 'creador') { paint(); }
      });
    }
  }
  // Juegos del archivo: los de Wikidata que encontramos y, si es un estudio, los que ya tiene en el archivo.
  function gamesOf() {
    const out = new Map(); // juego → papeles
    for (const w of (data && data.works) || []) for (const g of matchWork(w)) { const r = out.get(g) || new Set(); w.roles.forEach((x) => r.add(x)); out.set(g, r); }
    if (who.kind === 'studio') {
      const e = B.studioOf(who.name);
      if (e) for (const g of e.games) { const r = out.get(g) || new Set(); (e.roles || []).forEach((x) => r.add(x)); out.set(g, r); }
    }
    return [...out].map(([g, r]) => ({ g, roles: [...r] }))
      .sort((a, b) => (a.g.year || 9999) - (b.g.year || 9999) || a.g.title.localeCompare(b.g.title, 'es'));
  }
  // Un solo juego por título (el mismo en varias regiones o consolas sale una vez, con todas sus consolas).
  function merged(list) {
    const m = new Map();
    for (const x of list) {
      const k = normT(x.g.title);
      const cur = m.get(k);
      if (!cur) m.set(k, { ...x, plats: new Set([x.g.platform]) });
      else { cur.plats.add(x.g.platform); x.roles.forEach((r) => cur.roles.includes(r) || cur.roles.push(r)); if (!cur.g.cover && x.g.cover) cur.g = x.g; }
    }
    return [...m.values()];
  }
  const platName = (id) => ((B.library.platforms || []).find((p) => p.id === id) || {}).name || id;
  let shown = [];
  function paint() {
    if (!root) return;
    const all = merged(gamesOf());
    const roles = ROLE_ORDER.filter((r) => all.some((x) => x.roles.includes(r)));
    if (roleFilter !== 'all' && !roles.includes(roleFilter)) roleFilter = 'all';
    shown = all.filter((x) => roleFilter === 'all' || x.roles.includes(roleFilter));
    const d = data || {};
    const desc = d.desc || who.desc || '';
    const years = all.map((x) => x.g.year).filter(Boolean);
    const plats = new Set(all.flatMap((x) => [...x.plats]));
    const total = (d.works || []).length;
    const kick = [who.kind === 'studio' ? 'Estudio' : 'Creador', d.born ? `Nació en ${d.born}` : d.founded ? `Desde ${d.founded}` : '', years.length ? `${Math.min(...years)} – ${Math.max(...years)} en el archivo` : ''].filter(Boolean).join(' · ');
    root.innerHTML = `<div class="cr-page">
      <header class="cr-head">${avatar({ ...who, ...d, name: who.name }, 'cr-big' + (who.kind === 'studio' ? ' is-studio' : ''))}
        <div class="cr-who"><div class="cr-kick">${esc(kick)}</div><h1 class="cr-name">${esc(d.name || who.name)}</h1>${desc ? `<p class="cr-desc">${esc(desc)}</p>` : ''}</div>
        <div class="cr-stats"><div><b>${all.length}</b><span>En el archivo</span></div><div><b>${plats.size}</b><span>Consolas</span></div>${total ? `<div><b>${total}</b><span>En total</span></div>` : ''}</div>
      </header>
      <nav class="cr-roles">${['all', ...roles].map((r) => `<span class="${r === roleFilter ? 'on' : ''}">${r === 'all' ? 'Todos' : ROLE[r]} · ${r === 'all' ? all.length : all.filter((x) => x.roles.includes(r)).length}</span>`).join('')}</nav>
      <div class="cr-rail">${shown.map((x, i) => `<button type="button" class="cr-game" data-nav data-i="${i}"><span class="cr-cover">${x.g.cover ? `<img src="${esc(x.g.cover)}" alt="" loading="lazy">` : `<i>${esc(x.g.title)}</i>`}</span>
        <small>${esc(roleText(x.roles))}</small><em>${esc([x.g.year, [...x.plats].map(platName).join(' · ')].filter(Boolean).join(' · '))}</em></button>`).join('')
        || `<p class="hint-small">${data ? 'No hay juegos suyos en el archivo.' : 'Buscando sus juegos…'}</p>`}</div>
      <footer class="cr-foot"><div class="cr-logo"></div><div><b class="cr-title"></b><p class="cr-sub"></p></div></footer>
    </div>`;
    paintPhoto(root.querySelector('.cr-photo'), { ...who, ...d, name: who.name });
    root.querySelectorAll('.cr-game').forEach((b) => {
      const x = shown[+b.dataset.i];
      b.onclick = () => { B.play('accept'); B.openGame(x.g); };
      b.addEventListener('bs-focus', () => { foot(x); b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); });
    });
    const first = root.querySelector('.cr-game');
    if (first && B.screen === 'creador') B.focus(first);
  }
  function foot(x) {
    if (!root) return;
    const lg = B.logoOf(x.g);
    root.querySelector('.cr-logo').innerHTML = lg ? `<img src="${esc(lg)}" alt="">` : '';
    root.querySelector('.cr-title').textContent = x.g.title;
    root.querySelector('.cr-sub').textContent = [roleText(x.roles), x.g.year, [...x.plats].map(platName).join(' · ')].filter(Boolean).join(' · ') + '. Pulsa A para ver la ficha.';
    const bd = B.backdropOf(x.g);
    if (bd && bd.src) B.setBackground('cr-' + x.g.id, bd.src);
  }
  B.registerScreen('creador', {
    render: (el) => { root = el; el.classList.add('cr-screen'); paint(); },
    onAction(a) {
      if (a === 'prev' || a === 'next') {
        const all = merged(gamesOf());
        const roles = ['all', ...ROLE_ORDER.filter((r) => all.some((x) => x.roles.includes(r)))];
        const i = (roles.indexOf(roleFilter) + (a === 'next' ? 1 : -1) + roles.length) % roles.length;
        if (roles[i] !== roleFilter) { roleFilter = roles[i]; B.play('move'); paint(); }
        return true;
      }
      return false;
    },
    hints: [['◀ ▶', 'Juegos'], ['LB RB', 'Papel'], ['A', 'Ver ficha'], ['B', 'Volver']],
    get crumb() { return ['Creadores', who ? who.name : '']; },
  });

  // ---------- Logos en la pantalla de Estudios ----------
  const studioInfo = new Map();
  const studioOf = (name) => { if (!studioInfo.has(name)) studioInfo.set(name, B.wiki.studio(name).then((r) => (r && r.ok ? r.v : null)).catch(() => null)); return studioInfo.get(name); };
  const seen = new WeakSet();
  const io = new IntersectionObserver((entries) => {
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      const p = en.target; io.unobserve(p);
      const name = (p.querySelector('.person-text b') || {}).textContent;
      if (!name || p.querySelector('img')) continue;
      studioOf(name).then((s) => {
        if (!s || !(s.logo || s.image) || !p.isConnected) return;
        photoUrl({ ...s, name, image: s.logo ? '' : s.image }).then((u) => {
          if (!u || !p.isConnected || p.querySelector('img')) return;
          const im = new Image(); im.className = 'cr-studio-logo';
          // «ld»: sin esa clase, las imágenes de .person se quedan invisibles (base.css) y el hueco salía vacío.
          im.onload = () => { im.classList.add('ld'); const ini = p.querySelector('.person-initial'); if (ini) ini.replaceWith(im); };
          im.src = u;
        });
      });
    }
  }, { rootMargin: '200px' });
  new MutationObserver(() => {
    if (!enabled()) return;
    const scr = document.querySelector('.screen[data-screen="people"]');
    if (!scr || !scr.querySelector('.people-tabs [data-kind="company"].on')) return;
    scr.querySelectorAll('.person').forEach((p) => { if (!seen.has(p)) { seen.add(p); io.observe(p); } });
  }).observe(document.body, { childList: true, subtree: true });

  B.registerSetting({
    label: 'Creadores y fotos de Wikipedia',
    value: () => (enabled() ? 'Sí' : 'No'),
    change: () => { localStorage.setItem(KEY, enabled() ? 'no' : 'si'); B.refresh(); },
    accept: () => { localStorage.setItem(KEY, enabled() ? 'no' : 'si'); B.refresh(); },
  });

  window.Creadores = { open: openCreator, normT, index, infoOf };
})();
