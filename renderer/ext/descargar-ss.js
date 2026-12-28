// relicario 2.22.0 — «Descargar de ScreenScraper» (Ajustes → Biblioteca): relicario baja solo, sin Skraper, el arte y
// los datos que les faltan a tus juegos. El trabajo lo hace descargador-ss.js en el proceso principal; aquí solo se
// eligen las consolas y qué bajar, y se ve cómo va.
(function () {
  const B = window.Boxshelf, api = window.boxshelf;
  if (!B || !api || !api.ssdlInfo) return;
  const esc = B.esc;
  const n = (x) => (+x || 0).toLocaleString('es');
  let info = null, all = [], dirtyLib = false, live = false;

  B.registerSetting({ label: 'Descargar de ScreenScraper', section: 'biblioteca',
    value: () => (info && info.on ? (info.current ? 'descargando…' : 'en marcha') + (info.avance ? ' ' + info.avance.texto : '') : 'sin Skraper, todas las consolas'),
    accept: () => B.openScreen('descargar-ss') });

  const MODES = { esencial: ['Lo esencial', 'caja por delante y por detrás, lomo, logo, cartucho o disco, manual y mejores portadas'],
    todo: ['Todo', 'lo esencial y además caja 3D, caja desplegada, pegatina, pantalla de título, captura, fondo, marquesina, Steam Grid, mapa, mezcla y vídeo'],
    elegir: ['A mi gusto', 'marca debajo, uno a uno, lo que quieres'],
    // 2.26.5: portadas pequeñas del catálogo por otra mejor
    portadas: ['Solo mejores portadas', 'cambia las pequeñas del catálogo por otra más grande del mismo país, si la hay'] };
  const MODE_ORDER = ['esencial', 'todo', 'elegir', 'portadas'];
  // 2.22.2: los tipos que se pueden marcar en «A mi gusto» (mismo orden que EVERYTHING de descargador-ss.js).
  const KINDS = [['box_front', 'Portada (si falta)'], ['cover_hd', 'Mejor portada (si la que hay es pequeña)'], ['box_back', 'Contraportada'], ['box_spine', 'Lomo'], ['logo', 'Logo (si falta)'],
    ['media', 'Cartucho o disco'], ['manual', 'Manual'], ['box_full', 'Caja desplegada'], ['box_3d', 'Caja 3D'],
    ['media_label', 'Pegatina del cartucho o disco'], ['title_screen', 'Pantalla de título'], ['screenshot', 'Captura'],
    ['fanart', 'Fondo'], ['video', 'Vídeo'], ['marquee', 'Marquesina'], ['steamgrid', 'Steam Grid'], ['map', 'Mapa'], ['mix', 'Mezcla']];
  const SHORT = { launchbox: 'cajas de LaunchBox', saga: 'arte de su saga por revisar', cover_hd: 'portadas por mirar', box_front: 'portada', box_back: 'contraportada', box_spine: 'lomo', logo: 'logo', media: 'cartucho o disco', manual: 'manual',
    box_full: 'caja desplegada', box_3d: 'caja 3D', media_label: 'pegatina', title_screen: 'pantalla de título', screenshot: 'captura',
    fanart: 'fondo', video: 'vídeo', marquee: 'marquesina', steamgrid: 'Steam Grid', map: 'mapa', mix: 'mezcla' };
  const hhmm = (t) => new Date(t).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });

  function stateLine(s) {
    if (s.error && !s.on) return ['parado', s.error];
    if (s.sleepUntil) return ['espera', `${s.error || 'En espera'} · ${hhmm(s.sleepUntil)}`];
    if (s.running && s.current) {
      const p = all.find((x) => x.id === s.current.platform);
      return ['activo', `Descargando · ${p ? p.name : s.current.platform} · ${s.current.title}`];
    }
    if (s.running) return ['activo', 'Mirando qué le falta a cada juego…'];
    if (s.on) return ['activo', 'En marcha'];
    return ['pausa', 'En pausa'];
  }
  // 4.14.0: en PS4 y Switch van primero los tuyos y los conocidos; cuántos van y cuánto falta para tenerlos.
  const bestLine = (b) => (b.hechos >= b.games
    ? `<b>Los tuyos y los conocidos ya están</b> · los ${n(b.games)} de PS4 y Switch. Puedes pausar cuando quieras.`
    : `<b>Primero, los tuyos y los conocidos</b> · ${n(b.hechos)} de ${n(b.games)}${b.texto ? ' · ' + esc(b.texto) : ''}`);
  function paintStatus(el) {
    const s = info; if (!s) return;
    const box = el.querySelector('.ssdl-estado'); if (!box) return;
    const [cls, text] = stateLine(s);
    const av = s.avance; // 3.4.4: la barra es lo que va de las consolas elegidas (antes, las peticiones de hoy)
    box.className = 'ssdl-estado ' + cls;
    box.innerHTML = `<div class="ssdl-linea"><span class="ssdl-punto"></span><span class="ssdl-texto">${esc(text)}</span></div>
      ${av ? `<div class="ssdl-barra"><i style="width:${av.pct}%"></i></div>
      <div class="ssdl-avance"><b>${esc(av.texto)}</b> · ${n(av.hechos)} de ${n(av.games)} juegos</div>` : ''}
      ${av && av.best ? `<div class="ssdl-buenos">${bestLine(av.best)}</div>` : ''}
      <div class="ssdl-cupo">${n(s.today)} de ${n(s.limit)} peticiones hoy · ${n(s.total)} en total${s.on && s.threads > 1 ? ` · ${n(s.threads)} juegos a la vez` : ''}</div>
      ${s.noUser || !s.user ? `<div class="ssdl-cupo">${s.noUser ? 'Sin tu usuario de ScreenScraper' : 'ScreenScraper no acepta tu usuario o tu contraseña'}: baja de uno en uno. Tus hilos van con tu usuario (Ajustes → Cuentas).</div>` : ''}`;
    const go = el.querySelector('[data-ssdl="go"] .setting-value');
    if (go) go.textContent = s.on ? 'Pausar ›' : (s.platforms.length ? 'Empezar ›' : 'Elige antes alguna consola');
    const go2 = el.querySelector('[data-ssdl="go"] .setting-label');
    if (go2) go2.textContent = s.on ? 'Pausar la descarga' : 'Empezar a descargar';
    for (const p of all) {
      const row = el.querySelector(`[data-ssdl-p="${p.id}"] .setting-value`);
      if (row) row.innerHTML = consoleText(p);
    }
  }
  function consoleText(p) {
    const c = (info && info.counts && info.counts[p.id]) || null, on = info && info.platforms.includes(p.id);
    const nums = c ? `${n(c.pending)} por bajar · ${n(c.done)} completos${c.nf ? ` · ${n(c.nf)} no están` : ''}${c.better ? ` · ${n(c.better)} ${c.better === 1 ? 'portada mejorada' : 'portadas mejoradas'}` : ''}` : '';
    // 2.22.4: qué es lo que falta (lo que más, primero), para ver de dónde sale el «por bajar».
    const miss = c && c.pending && c.miss ? Object.entries(c.miss).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])
      .map(([k, v]) => `${SHORT[k] || k} ${n(v)}`).join(' · ') : '';
    const best = c && c.best && c.best.games ? `<small class="ssdl-falta">los tuyos y los conocidos: ${n(c.best.games - c.best.pending)} de ${n(c.best.games)}</small>` : '';
    return `<span class="ssdl-fila"><span>${esc(nums)}</span><span class="ssdl-check${on ? ' on' : ''}">${on ? '✓' : ''}</span></span>${miss ? `<small class="ssdl-falta">falta: ${esc(miss)}</small>` : ''}${best}`;
  }
  async function render(el) {
    el.innerHTML = `<h1 class="settings-title">Descargar de ScreenScraper</h1>
      <p class="acc-help">relicario baja solo, sin Skraper, lo que le falta a cada juego: en segundo plano, con los hilos que tenga tu cuenta y sin pasarse del límite del día. Si cierras relicario, sigue donde lo dejó. Lo que ya tienes (lo de Skraper también) no se toca; solo las portadas pequeñas del catálogo se cambian por otra mejor. En PS4 y Switch, que son enormes, empieza por tus juegos y los más conocidos, indies buenos incluidos, y deja los raros para el final. Lo nuevo se ve al volver a abrir relicario.</p>
      <div class="ssdl-estado"></div>
      <div class="acc-list">
        <button type="button" class="setting" data-nav data-ssdl="go"><span class="setting-label">Empezar a descargar</span><span class="setting-value">›</span></button>
        <button type="button" class="setting" data-nav data-ssdl="mode"><span class="setting-label">Qué bajar</span><span class="setting-value"></span></button>
        <div class="ssdl-tipos" hidden></div>
        <h2 class="acc-group">Consolas <small>A para incluirla o quitarla; van en este orden</small></h2>
        <button type="button" class="setting" data-nav data-ssdl="all"><span class="setting-label">Todas</span><span class="setting-value"></span></button>
        <div class="ssdl-consolas"><p class="acc-help">Mirando tu biblioteca…</p></div>
      </div>`;
    const r = await api.ssdlInfo();
    if (!r || !r.ok) { el.querySelector('.ssdl-consolas').innerHTML = `<p class="acc-help">${esc((r && r.error) || 'No se pudo')}</p>`; return; }
    info = r; all = r.all || [];
    all.sort((a, b) => (+a.year || 9999) - (+b.year || 9999));
    el.querySelector('.ssdl-consolas').innerHTML = all.map((p) => `<button type="button" class="setting" data-nav data-ssdl-p="${esc(p.id)}">
      <span class="setting-label">${esc(p.name)}${p.year ? ` <small>${p.year}</small>` : ''}</span><span class="setting-value"></span></button>`).join('');
    paintMode(el); paintAll(el); paintStatus(el);
    el.querySelector('[data-ssdl="go"]').onclick = () => toggleRun(el);
    el.querySelector('[data-ssdl="mode"]').onclick = () => setMode(el, 1);
    el.querySelector('[data-ssdl="all"]').onclick = () => setPlatforms(el, info.platforms.length === all.length ? [] : all.map((p) => p.id));
    el.querySelectorAll('[data-ssdl-p]').forEach((b) => (b.onclick = () => {
      const id = b.dataset.ssdlP, cur = info.platforms;
      setPlatforms(el, cur.includes(id) ? cur.filter((x) => x !== id) : all.map((p) => p.id).filter((x) => x === id || cur.includes(x)));
    }));
    B.focus(el.querySelector('[data-ssdl="go"]'));
  }
  function paintMode(el) {
    const v = el.querySelector('[data-ssdl="mode"] .setting-value'); const m = MODES[info.mode] || MODES.esencial;
    if (v) v.innerHTML = `‹ ${esc(m[0])} ›<small class="ssdl-sub">${esc(m[1])}</small>`;
    const box = el.querySelector('.ssdl-tipos'); if (!box) return;
    box.hidden = info.mode !== 'elegir';
    if (box.hidden) { box.innerHTML = ''; return; }
    const on = new Set(info.kinds || []);
    if (!box.children.length) {
      box.innerHTML = KINDS.map(([k, label]) => `<button type="button" class="setting" data-nav data-ssdl-k="${k}"><span class="setting-label">${esc(label)}</span><span class="setting-value"></span></button>`).join('');
      box.querySelectorAll('[data-ssdl-k]').forEach((b) => (b.onclick = () => toggleKind(el, b.dataset.ssdlK)));
    }
    box.querySelectorAll('[data-ssdl-k]').forEach((b) => {
      b.querySelector('.setting-value').innerHTML = `<span class="ssdl-check${on.has(b.dataset.ssdlK) ? ' on' : ''}">${on.has(b.dataset.ssdlK) ? '✓' : ''}</span>`;
    });
  }
  async function toggleKind(el, k) {
    B.play('move');
    const cur = info.kinds || [];
    const kinds = cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k];
    info = { ...info, ...(await api.ssdlConfig({ kinds })) };
    paintMode(el);
    const r = await api.ssdlInfo(); if (r && r.ok) { info = r; paintStatus(el); }
  }
  function paintAll(el) {
    const v = el.querySelector('[data-ssdl="all"] .setting-value');
    if (v) v.innerHTML = `${n(info.platforms.length)} de ${n(all.length)}<span class="ssdl-check${info.platforms.length === all.length ? ' on' : ''}">${info.platforms.length === all.length ? '✓' : ''}</span>`;
  }
  async function setPlatforms(el, list) {
    B.play('move');
    info = { ...info, ...(await api.ssdlConfig({ platforms: list })) };
    paintAll(el); paintStatus(el);
    if (info.on) await api.ssdlStart({ platforms: list });
  }
  async function setMode(el, dir) {
    B.play('move');
    const i = MODE_ORDER.indexOf(info.mode), d = typeof dir === 'number' ? dir : 1;
    info = { ...info, ...(await api.ssdlConfig({ mode: MODE_ORDER[(Math.max(0, i) + d + MODE_ORDER.length) % MODE_ORDER.length] })) };
    paintMode(el);
    const r = await api.ssdlInfo(); if (r && r.ok) { info = r; paintStatus(el); }
  }
  async function toggleRun(el) {
    B.play('accept');
    if (info.on) { info = { ...info, ...(await api.ssdlPause()) }; B.toast('Descarga en pausa'); }
    else {
      if (!info.platforms.length) { B.toast('Elige antes alguna consola (o «Todas»)'); return; }
      if (info.mode === 'elegir' && !(info.kinds || []).length) { B.toast('Marca antes algo que bajar'); return; }
      const r = await api.ssdlStart({ platforms: info.platforms, mode: info.mode, kinds: info.kinds });
      if (r && r.nokeys) { B.toast('Faltan el ID y la contraseña de desarrollador de ScreenScraper (Ajustes → Cuentas)'); return; }
      info = { ...info, ...r }; dirtyLib = true;
      B.toast('Descargando de ScreenScraper en segundo plano');
    }
    paintStatus(el);
  }

  if (api.onSsdlStatus) api.onSsdlStatus((s) => {
    const prev = info; info = { ...(info || {}), ...s };
    if (s.counts && prev && prev.counts && JSON.stringify(s.counts) !== JSON.stringify(prev.counts)) dirtyLib = true;
    if (live) { const el = document.querySelector('[data-screen="descargar-ss"]'); if (el) paintStatus(el); }
  });

  B.registerScreen('descargar-ss', {
    crumb: ['Ajustes', 'ScreenScraper'],
    render(el) { live = true; render(el); },
    hints: () => [['A', 'Elegir'], ['◀ ▶', 'Qué bajar'], ['B', 'Volver']],
    onAction(a) {
      const el = document.querySelector('[data-screen="descargar-ss"]');
      const f = B.focused;
      if ((a === 'left' || a === 'right') && f && f.dataset && f.dataset.ssdl === 'mode' && el && info) { setMode(el, a === 'left' ? -1 : 1); return true; }
      if (a === 'back') { live = false; if (dirtyLib) B.toast('Lo bajado se verá al volver a abrir relicario'); dirtyLib = false; }
      return false;
    },
  });
})();
