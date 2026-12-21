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
    value: () => (info && info.on ? (info.current ? 'descargando…' : 'en marcha') : 'sin Skraper, todas las consolas'),
    accept: () => B.openScreen('descargar-ss') });

  const MODES = { esencial: ['Lo esencial', 'caja por delante y por detrás, lomo, logo, cartucho o disco y manual'],
    todo: ['Todo', 'lo esencial y además caja 3D, caja desplegada, pegatina, pantalla de título, captura, fondo, marquesina, Steam Grid, mapa, mezcla y vídeo'] };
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
  function paintStatus(el) {
    const s = info; if (!s) return;
    const box = el.querySelector('.ssdl-estado'); if (!box) return;
    const [cls, text] = stateLine(s);
    const pct = s.limit ? Math.min(100, Math.round((s.today / s.limit) * 100)) : 0;
    box.className = 'ssdl-estado ' + cls;
    box.innerHTML = `<div class="ssdl-linea"><span class="ssdl-punto"></span><span class="ssdl-texto">${esc(text)}</span></div>
      <div class="ssdl-barra"><i style="width:${pct}%"></i></div>
      <div class="ssdl-cupo">${n(s.today)} de ${n(s.limit)} peticiones hoy · ${n(s.total)} en total${s.user ? '' : ' · sin tu usuario (solo claves de desarrollador)'}</div>`;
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
    const nums = c ? `${n(c.pending)} por bajar · ${n(c.done)} completos${c.nf ? ` · ${n(c.nf)} no están` : ''}` : '';
    return `${esc(nums)}<span class="ssdl-check${on ? ' on' : ''}">${on ? '✓' : ''}</span>`;
  }
  async function render(el) {
    el.innerHTML = `<h1 class="settings-title">Descargar de ScreenScraper</h1>
      <p class="acc-help">relicario baja solo, sin Skraper, lo que le falta a cada juego: de uno en uno, en segundo plano y sin pasarse del límite del día. Si cierras relicario, sigue donde lo dejó. Lo que ya tienes (lo de Skraper también) no se toca. Lo nuevo se ve al volver a abrir relicario.</p>
      <div class="ssdl-estado"></div>
      <div class="acc-list">
        <button type="button" class="setting" data-nav data-ssdl="go"><span class="setting-label">Empezar a descargar</span><span class="setting-value">›</span></button>
        <button type="button" class="setting" data-nav data-ssdl="mode"><span class="setting-label">Qué bajar</span><span class="setting-value"></span></button>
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
    el.querySelector('[data-ssdl="mode"]').onclick = () => setMode(el);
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
  async function setMode(el) {
    B.play('move');
    info = { ...info, ...(await api.ssdlConfig({ mode: info.mode === 'todo' ? 'esencial' : 'todo' })) };
    paintMode(el);
    const r = await api.ssdlInfo(); if (r && r.ok) { info = r; paintStatus(el); }
  }
  async function toggleRun(el) {
    B.play('accept');
    if (info.on) { info = { ...info, ...(await api.ssdlPause()) }; B.toast('Descarga en pausa'); }
    else {
      if (!info.platforms.length) { B.toast('Elige antes alguna consola (o «Todas»)'); return; }
      const r = await api.ssdlStart({ platforms: info.platforms, mode: info.mode });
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
      if ((a === 'left' || a === 'right') && f && f.dataset && f.dataset.ssdl === 'mode' && el && info) { setMode(el); return true; }
      if (a === 'back') { live = false; if (dirtyLib) B.toast('Lo bajado se verá al volver a abrir relicario'); dirtyLib = false; }
      return false;
    },
  });
})();
