// relicario 2.5 — RetroAchievements y «Jugar» (lo de la ventana; lo demás está en retro.js).
//  · Pestaña «Logros» en la ficha (detrás de Música): cuadrícula de insignias con el logro elegido en grande (eligió A).
//    Solo sale si tienes cuenta de RetroAchievements puesta y el juego tiene logros allí.
//  · Botón «Jugar» al lado de «Ver en 3D» (ficha de Pestañas) cuando relicario encuentra tu ROM.
//  · En el perfil: tarjeta de RetroAchievements y tus últimos logros de RA junto a los de relicario (profile.js usa window.RelicarioRA).
//  · Ajustes → Jugar y RetroAchievements → «Emuladores y ROMs».
(function () {
  const B = window.Boxshelf, api = window.boxshelf;
  if (!B || !api || !api.retro) return;
  const esc = (s) => B.esc(s);
  const R = (m, ...a) => api.retro(m, ...a).catch((e) => ({ error: e.message }));
  const nf = (n) => Number(n || 0).toLocaleString('es', { useGrouping: 'always' });
  const fmtDate = (d) => { const x = new Date(String(d).replace(' ', 'T')); return isNaN(x) ? '' : x.toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' }); };
  const NAMES = { nes: 'NES', snes: 'Super Nintendo', n64: 'Nintendo 64', gb: 'Game Boy', gbc: 'Game Boy Color', gba: 'Game Boy Advance', nds: 'Nintendo DS',
    gc: 'GameCube', wii: 'Wii', ps1: 'PlayStation', ps2: 'PlayStation 2', psp: 'PSP', dc: 'Dreamcast', md: 'Mega Drive', sms: 'Master System', gg: 'Game Gear', saturn: 'Saturn', pce: 'PC Engine', neogeo: 'Neo Geo' };
  const platName = (id) => ((B.library.platforms || []).find((p) => p.id === id) || {}).name || NAMES[id] || id;

  // ---------- Qué juego de RA es cada ficha ----------
  // Por título (lista de juegos con logros de cada consola) y, si tienes la ROM, por su huella (más fiable).
  const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
  const keysOf = (t) => {
    const a = String(t || '').replace(/\s*[([][^)\]]*[)\]]/g, '').replace(/\s*~[^~]*~\s*/g, ' ');
    const the = a.replace(/^(.*?),\s*the\b/i, 'the $1').replace(/^(.*?),\s*the(\s*[:\-–])/i, 'the $1$2');
    return [...new Set([a, the, the.replace(/^the\s+/i, '')].map(norm).filter((k) => k.length > 1))];
  };
  let ready = false, index = {}, curVersion = null;
  const byKey = new Map(); // consola → Map(clave → juego RA)
  const romMatch = new Map(); // id de la ficha → id de RA por huella
  async function loadIndex() {
    ready = !!(await R('ready'));
    if (!ready) { index = {}; byKey.clear(); return; }
    const plats = (B.library.platforms || []).map((p) => p.id);
    index = (await R('index', plats)) || {};
    byKey.clear(); fichas.clear();
    for (const [p, list] of Object.entries(index)) {
      if (!Array.isArray(list)) continue;
      const m = new Map();
      for (const [id, title, n, pts, icon, rom] of list) {
        if (!n) continue;
        if (rom) { m.set(rom, { id, title, n, pts, icon }); continue; } // 5.23.0: Neo Geo, por el nombre corto de la ROM
        for (const part of String(title).split(/\s+\|\s+/)) for (const k of keysOf(part)) if (!m.has(k)) m.set(k, { id, title, n, pts, icon });
      }
      byKey.set(p, m);
    }
  }
  function raOf(g) {
    if (!ready || !g) return null;
    const m = byKey.get(g.platform);
    if (!m) return null;
    const rid = romMatch.get(g.id);
    if (rid) { for (const x of m.values()) if (x.id === rid) return x; }
    for (const t of [...(g.platform === 'neogeo' ? [] : [g.title]), ...(g.versions || []).map((v) => v.name)]) for (const k of keysOf(t)) { const x = m.get(k); if (x) return x; }
    return null;
  }
  // 5.23.0: en la recreativa, los logros de un juego de Neo Geo son los de su ficha.
  const raDe = (g) => (g.ficha && raOf((B.library.games || []).find((x) => x.id === g.ficha))) || raOf(g);
  const gameArg = (g) => {
    const vs = g.versions || [];
    const pref = (B.game === g && curVersion && vs.includes(curVersion) && curVersion) || (B.elegida && B.elegida(g)) || vs.find((v) => v.preferred) || vs[0] || {};
    return { id: g.id, platform: g.platform, title: g.title, prefer: pref.name || '', versions: vs.map((v) => v.name).filter(Boolean) };
  };

  // ---------- Pestaña «Logros» ----------
  const progress = new Map(); // id de RA → datos
  let sel = 0;
  function header(d, ra) {
    const pct = d.total ? Math.round((d.got / d.total) * 100) : 0;
    const totPts = d.achs.reduce((s, a) => s + a.pts, 0), gotPts = d.achs.filter((a) => a.date).reduce((s, a) => s + a.pts, 0);
    const pill = d.award === 'mastered' ? 'DOMINADO' : d.award === 'completed' ? 'COMPLETADO' : d.award === 'beaten-hardcore' ? 'TERMINADO' : d.gotHard && d.gotHard >= d.got ? 'HARDCORE' : '';
    return `<div class="ra-head"><img src="${esc(d.icon || ra.icon)}" alt=""><div><b>RetroAchievements</b>
        <small>${nf(d.got)} de ${nf(d.total)} logros · ${nf(gotPts)} / ${nf(totPts)} puntos</small></div>${pill ? `<span class="ra-pill">${pill}</span>` : ''}</div>
      <div class="ra-bar"><i style="width:${pct}%"></i></div>
      <div class="ra-barl"><span>${pct} %</span><span>${nf(d.players)} jugadores lo han probado</span></div>`;
  }
  function card(a, d) {
    const pct = d.players ? (a.awarded / d.players) * 100 : 0;
    const rare = pct ? `${a.date ? 'lo tiene' : 'solo lo tiene'} el ${pct.toLocaleString('es', { maximumFractionDigits: 1 })} %` : '';
    return `<img src="${esc(a.date ? a.badge : a.lock)}" alt=""><div><b>${esc(a.title)}</b><p>${esc(a.desc)}</p>
      <small>${[`${a.pts} ${a.pts === 1 ? 'punto' : 'puntos'}`, rare, a.date ? `conseguido el ${fmtDate(a.date)}` : 'aún no conseguido'].filter(Boolean).join(' · ')}</small></div>`;
  }
  function paintTab(box, g, d, ra) {
    if (!d.achs.length) { box.innerHTML = `${header(d, ra)}<p class="hint-small">Este juego aún no tiene logros publicados.</p>`; return; }
    // Primero el siguiente que te falta (o el primero si los tienes todos).
    if (sel >= d.achs.length) sel = 0;
    box.innerHTML = `${header(d, ra)}<div class="ra-sel">${card(d.achs[sel], d)}</div>
      <div class="ra-grid">${d.achs.map((a, i) => `<button type="button" class="ra-b${a.date ? '' : ' lk'}" data-nav data-i="${i}" title="${esc(a.title)}"><img src="${esc(a.date ? a.badge : a.lock)}" alt="" loading="lazy"></button>`).join('')}</div>
      <p class="ra-foot">Los logros se ganan jugando con la sesión de RetroAchievements iniciada en tu emulador.</p>`;
    const selEl = box.querySelector('.ra-sel');
    const pick = (i) => { sel = i; selEl.innerHTML = card(d.achs[i], d); box.querySelectorAll('.ra-b.on').forEach((x) => x.classList.remove('on')); const b = box.querySelector(`.ra-b[data-i="${i}"]`); if (b) b.classList.add('on'); };
    box.querySelectorAll('.ra-b').forEach((b) => {
      b.addEventListener('bs-focus', () => pick(+b.dataset.i));
      b.onmouseenter = () => pick(+b.dataset.i);
      b.onclick = () => { pick(+b.dataset.i); B.focus(b); };
    });
    pick(sel);
    // Al entrar en la pestaña, el foco va al logro elegido (el siguiente que te falta), no al primero.
    const f = B.focused;
    if (B.tab === 'logros' && (!f || !f.isConnected || box.contains(f) || f.closest('#tabs'))) { const b = box.querySelector(`.ra-b[data-i="${sel}"]`); if (b) B.focus(b); }
  }
  async function wireTab(body, g, force) {
    const box = body.querySelector('.ra-tab');
    const ra = raOf(g);
    if (!box || !ra) return;
    const d = await R('game', ra.id, !!force);
    if (!box.isConnected || B.game !== g) return;
    if (!d || d.error) { box.innerHTML = `<p class="hint-small">No se pudo hablar con RetroAchievements${d && d.error ? `: ${esc(d.error)}` : ''}.</p>`; return; }
    progress.set(ra.id, d);
    if (!force) { const i = d.achs.findIndex((a) => !a.date); sel = i < 0 ? 0 : i; }
    paintTab(box, g, d, ra);
  }
  B.registerTab({
    id: 'logros', label: 'Logros', after: 'musica',
    show: (g) => !!raOf(g),
    render: () => '<div class="ra-tab"><p class="hint-small">Preguntando a RetroAchievements…</p></div>',
    wire: (body, g) => wireTab(body, g),
  });

  // ---------- Botón «Jugar» ----------
  const WHY = {
    norom: 'No encuentro la ROM de este juego en tu carpeta.', nodir: 'Elige tu carpeta de ROMs en Ajustes → Jugar y RetroAchievements.',
    noretroarch: 'No encuentro RetroArch. Elígelo en Ajustes → Jugar y RetroAchievements → Emuladores y ROMs.',
    nocore: 'Falta el núcleo en RetroArch: ábrelo y ve a Actualizador en línea → Descargar núcleos.',
    noexe: 'Elige el programa del emulador en Ajustes → Jugar y RetroAchievements → Emuladores y ROMs.', noemu: 'Esta consola aún no tiene emulador en relicario.',
  };
  let playing = null; // { g, before }
  async function play(g, modo) {
    if (playing) { B.toast('Ya hay un juego abierto. Ciérralo para abrir otro.'); return false; }
    B.play('accept');
    const r = await R('launch', gameArg(g), modo);
    if (!r || !r.ok) { B.toast((r && (r.error || WHY[r.why])) || 'No se pudo abrir el juego'); return false; }
    const ra = raDe(g);
    playing = { g, before: ra && progress.get(ra.id) ? progress.get(ra.id).got : null };
    if (window.Music) Music.duck(true);
    if (window.Ambient) Ambient.duck(true);
    document.querySelectorAll('video').forEach((v) => { if (!v.paused) { v.dataset.raPaused = '1'; v.pause(); } });
    if (modo === 'escena') return r;
    B.toast(`Abriendo ${g.title} en ${r.emu.name}${r.emu.sub ? ' · ' + r.emu.sub : ''}…`);
    return true;
  }
  if (api.onJugarCerrado) api.onJugarCerrado(async (res) => {
    const p = playing; playing = null;
    if (window.Music) Music.duck(false);
    if (window.Ambient) Ambient.duck(false);
    document.querySelectorAll('video[data-ra-paused]').forEach((v) => { delete v.dataset.raPaused; v.play().catch(() => {}); });
    if (res && res.error) { B.toast('El emulador no se pudo abrir: ' + res.error); return; }
    if (!p) return;
    const ra = raDe(p.g);
    if (!ra) return;
    const d = await R('game', ra.id, true);
    if (!d || d.error) return;
    progress.set(ra.id, d);
    const nuevos = p.before == null ? 0 : d.got - p.before;
    if (nuevos > 0) B.toast(`🏆 ${nuevos} ${nuevos === 1 ? 'logro nuevo' : 'logros nuevos'} en ${p.g.title} · llevas ${d.got} de ${d.total}`);
    const body = document.querySelector('#tab-body');
    if (B.game === p.g && body && body.dataset.tab === 'logros') wireTab(body, p.g, true);
    loadProfile(true); if (nuevos > 0) R('ganados', true); // 5.9.0: que ya estén en la pared
  });
  let lastPlan = 0;
  async function addPlayButton(g) {
    document.querySelectorAll('.ra-play, .ra-playcap').forEach((x) => x.remove());
    const art = document.querySelector('.ficha-pestanas .fe-art');
    if (!art) return;
    const my = ++lastPlan;
    const p = await R('plan', gameArg(g));
    if (my !== lastPlan || B.game !== g || !art.isConnected || !p || !p.rom) return;
    ponBoton(art, 'Jugar', `<b>${esc(p.emu.name)}${p.emu.sub ? ' · ' + esc(p.emu.sub) : ''}</b><span>${esc(p.romName)}${raOf(g) ? ' · con logros' : ''}</span>`, () => play(g));
  }
  // El botón y su texto, al lado de «Ver en 3D». Lo usa también steam-jugar.js (4.18.0).
  function ponBoton(art, texto, capHtml, alPulsar) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'ra-play'; b.setAttribute('data-nav', '');
    b.innerHTML = `<svg viewBox="0 0 24 24" width="1em" height="1em"><path d="M6 4l14 8-14 8z" fill="currentColor"/></svg><span>${esc(texto)}</span>`;
    const cap = document.createElement('div');
    cap.className = 'ra-playcap';
    cap.innerHTML = capHtml;
    b.onclick = alPulsar;
    art.append(b, cap);
    const place = () => {
      const b3 = art.querySelector('.fe-3d');
      if (!b.isConnected) return;
      const W = Math.min(innerWidth, innerHeight * 1.7778); // = 100 * --vw
      const left = b3 ? b3.offsetLeft + b3.offsetWidth + Math.round(W * 0.008) : Math.round(W * 0.06);
      const bottom = b3 ? art.clientHeight - b3.offsetTop - (b3.offsetHeight + b.offsetHeight) / 2 : W * 0.02; // 4.18.0: a la misma altura que «Ver en 3D»
      b.style.left = left + 'px'; b.style.bottom = bottom + 'px';
      cap.style.left = left + b.offsetWidth + Math.round(W * 0.01) + 'px';
      cap.style.bottom = bottom + (b.offsetHeight - cap.offsetHeight) / 2 + 'px';
    };
    requestAnimationFrame(place); setTimeout(place, 450);
    addEventListener('resize', place);
    return { b, cap, place };
  }
  B.on('game-open', (g) => { sel = 0; curVersion = null; matchByRom(g); setTimeout(() => addPlayButton(g), 0); });
  B.on('version', (v, g) => { curVersion = v; setTimeout(() => addPlayButton(g), 0); });
  // Si tienes la ROM, su huella dice el juego exacto de RA (p. ej. una versión que se llama distinto).
  async function matchByRom(g) {
    if (!ready || romMatch.has(g.id) || !byKey.has(g.platform)) return;
    romMatch.set(g.id, 0);
    const id = await R('matchRom', gameArg(g));
    if (!id || typeof id !== 'number') return;
    const had = raOf(g);
    romMatch.set(g.id, id);
    if (B.game === g && (!had || had.id !== id)) B.refresh();
  }

  // ---------- Perfil ----------
  let prof = null;
  const fichas = new Map(); // id de juego en RA → ficha de relicario
  async function loadProfile(force) {
    if (!ready) { prof = null; return; }
    const p = await R('profile', !!force);
    prof = p && !p.error ? p : prof;
    if (window.Profile && Profile.repinta) Profile.repinta();
  }
  window.RelicarioRA = {
    get abierto() { return !!playing || !!(window.RelicarioSteam && window.RelicarioSteam.abierto); }, // 4.18.0: también con uno de Steam
    get emulador() { return !!playing; },
    ponBoton,
    plan: (g) => R('plan', gameArg(g)),
    jugar: (g, modo) => play(g, modo), // modo (3.6.1): 'escena', 'completa' o 'ventana'; sin él, como esté tu emulador. 3.6.0: desde la estantería 3D; devuelve true si el emulador se ha abierto
    statHtml() {
      if (!prof || !prof.user) return '';
      return `<div class="pf-stat ra-pf"><img src="${esc(prof.pic)}" alt=""><span class="ra-pf-u"><small>RetroAchievements</small>${esc(prof.user)}</span>
        <span class="ra-pf-n"><b>${nf(prof.points)}</b><span>Puntos</span></span><span class="ra-pf-n"><b>${nf(prof.mastered)}</b><span>Dominados</span></span>
        ${prof.rank ? `<span class="ra-pf-n"><b>#${nf(prof.rank)}</b><span>Ranking</span></span>` : ''}</div>`;
    },
    // 5.9.0: la pared de Logros (profile.js)
    get lista() { return ready; },
    get perfil() { return prof; },
    ganados: (force) => R('ganados', !!force),
    // De un logro ganado, la ficha de su juego en relicario (o null)
    ficha(gameId) {
      if (fichas.has(gameId)) return fichas.get(gameId);
      let g = null;
      for (const [p, m] of byKey) {
        if (![...m.values()].some((x) => x.id === gameId)) continue;
        g = (B.library.games || []).find((y) => y.platform === p && (raOf(y) || {}).id === gameId) || null;
        if (g) break;
      }
      if (g) fichas.set(gameId, g); // si no está, puede llegar luego a la biblioteca
      return g;
    },
    recent(n = 3) { return prof && prof.recent ? prof.recent.slice(0, n) : []; },
    chipsHtml(n = 3) {
      return this.recent(n).map((a) => `<div class="pf-chip ra-chip"><img class="ra-chip-b" src="${esc(a.badge)}" alt=""><span><b>${esc(a.title)}</b>${esc(a.game)} · ${a.pts} pts</span></div>`).join('');
    },
  };

  // ---------- Ajustes ----------
  B.registerSetting({ label: 'RetroAchievements', section: 'jugar',
    value: () => (ready ? (prof && prof.user ? `${prof.user} · ${nf(prof.points)} puntos` : 'conectado') : 'pon tu usuario y tu clave en Cuentas'),
    accept: async () => { if (!ready) { B.openScreen('cuentas'); return; } B.toast('RetroAchievements: actualizando…'); await loadIndex(); await loadProfile(true); B.toast('RetroAchievements al día'); B.refresh(); } });
  B.registerSetting({ label: 'Emuladores y ROMs', section: 'jugar', value: () => 'carpeta de ROMs, RetroArch y emulador de cada consola', accept: () => B.openScreen('jugar') });

  // ---------- Pantalla Emuladores y ROMs ----------
  let ov = null;
  async function renderJugar(el, focusSel) {
    const plats = [...new Set([...(B.library.platforms || []).map((p) => p.id), 'arcade'])]; // 4.17.0: y las recreativas de Tu setup
    ov = await R('overview', plats);
    if (!ov || ov.error) { el.innerHTML = `<p class="empty">${esc((ov && ov.error) || 'No disponible')}</p>`; return; }
    el.innerHTML = `<div class="ju">
      <h1 class="settings-title">Emuladores y ROMs</h1>
      <div class="ju-cards">
        <button type="button" class="ju-c" data-nav data-act="cuentas"><span class="ju-ic">🏆</span><span><small>RetroAchievements</small><b>${esc(ov.user || 'Sin cuenta')}</b></span>
          <em class="${ov.ready ? 'ok' : ''}">${ov.ready ? '✓ Conectada' : 'Poner en Cuentas ›'}</em></button>
        <button type="button" class="ju-c" data-nav data-act="retroarch"><span class="ju-ic">👾</span><span><small>RetroArch</small><b>${esc(ov.retroarch || 'No encontrado')}</b></span>
          <em class="${ov.retroarch ? 'ok' : ''}">${ov.retroarch ? '✓ Encontrado' : 'Elegir ›'}</em></button>
      </div>
      <button type="button" class="ju-root" data-nav data-act="root"><span>Carpeta de tus ROMs</span><b>${esc(ov.romRoot || 'Sin elegir')}</b><small>con una subcarpeta por consola, como la de Skraper</small></button>
      <div class="ju-tb"><div class="ju-r ju-h"><span>Consola</span><span>Emulador</span><span>Carpeta de tus ROMs</span><span>Encontradas</span></div>
        ${ov.rows.map((r) => `<button type="button" class="ju-r" data-nav data-p="${esc(r.platform)}"><span>${esc(r.platform === 'arcade' ? 'Recreativas' : platName(r.platform))}${r.ach ? ' <i title="Con logros de RetroAchievements">🏆</i>' : ''}</span>
          <span>${esc(r.emuName)}${r.emuSub ? ` <small>· ${esc(r.emuSub)}</small>` : ''}${r.emuName !== 'RetroArch' && !r.exe ? ' <small class="warn">· elige el programa</small>' : ''}</span>
          <span class="ju-path">${esc(r.dir || '— sin elegir —')}</span><span class="ju-n${r.n ? '' : ' z'}">${nf(r.n)}</span></button>`).join('')}
      </div>
      <p class="ju-note">Los emuladores y las ROMs los pones tú: relicario solo los encuentra y los abre. Los logros se ganan con la sesión de RetroAchievements iniciada en el emulador.</p></div>`;
    el.querySelectorAll('[data-act]').forEach((b) => (b.onclick = () => act(el, b, 'accept')));
    el.querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => act(el, b, 'accept')));
    const f = (focusSel && el.querySelector(focusSel)) || el.querySelector('[data-nav]');
    if (f) B.focus(f);
    B.hints();
  }
  async function act(el, b, a) {
    const sel = b.dataset.p ? `[data-p="${b.dataset.p}"]` : `[data-act="${b.dataset.act}"]`;
    if (b.dataset.act === 'cuentas') { B.openScreen('cuentas'); return true; }
    if (b.dataset.act === 'retroarch' && a === 'accept') { if (await R('pick', 'retroarch')) { await renderJugar(el, sel); } return true; }
    if (b.dataset.act === 'root' && a === 'accept') { if (await R('pick', 'root')) { B.toast('Buscando tus ROMs…'); await loadIndex(); await renderJugar(el, sel); } return true; }
    const p = b.dataset.p;
    if (!p) return false;
    const row = ov.rows.find((r) => r.platform === p);
    if (a === 'accept') { if (await R('pick', 'dir', p)) await renderJugar(el, sel); return true; }
    if (a === 'mark' || a === 'left' || a === 'right') {
      const i = row.options.findIndex((o) => o.id === row.emu), d = a === 'left' ? -1 : 1;
      const next = row.options[(i + d + row.options.length) % row.options.length];
      await R('setEmu', p, next.id);
      B.play('move');
      await renderJugar(el, sel);
      const nr = ov.rows.find((r) => r.platform === p);
      if (nr && nr.emuName !== 'RetroArch' && !nr.exe) { B.toast(`Elige el programa de ${nr.emuName}`); if (await R('pick', 'exe', p)) await renderJugar(el, sel); }
      return true;
    }
    if (a === 'music' && row.own) { await R('pick', 'cleardir', p); await renderJugar(el, sel); return true; }
    return false;
  }
  B.registerScreen('jugar', {
    crumb: ['Ajustes', 'Emuladores y ROMs'],
    render(el) { el.classList.add('ju-screen'); renderJugar(el); },
    onAction(a) {
      const f = B.focused, el = document.querySelector('.screen.active.ju-screen') || document.querySelector('[data-screen="jugar"]');
      if (!f || !el || !el.contains(f)) return false;
      if (['accept', 'mark', 'music'].includes(a) || (f.dataset.p && (a === 'left' || a === 'right'))) { act(el, f, a); return true; }
      return false;
    },
    get hints() {
      const f = B.focused;
      if (f && f.dataset.p) return [['A', 'Cambiar carpeta'], ['◀ ▶', 'Cambiar emulador'], ['B', 'Volver']];
      return [['A', 'Elegir'], ['B', 'Volver']];
    },
  });

  // ---------- Arranque ----------
  setTimeout(async () => { await loadIndex(); if (ready) { loadProfile(false); if (B.game && B.screen === 'detail' && raOf(B.game)) B.refresh(); } }, 1500);
})();
