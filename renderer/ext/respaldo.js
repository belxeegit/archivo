// relicario 2.24.0 — «Copia de seguridad» (Ajustes → Cuentas y datos): dónde se guarda, hacerla ahora y restaurarla.
// El trabajo lo hace respaldo.js en el proceso principal. Una sola pantalla con cuatro vistas; B vuelve a la anterior.
(function () {
  const B = window.Boxshelf, api = window.boxshelf;
  if (!B || !api || !api.respaldo) return;
  const esc = B.esc, n = (x) => (+x || 0).toLocaleString('es');
  let st = {}, view = 'inicio', host = null, pick = null, from = ''; // from: carpeta elegida a mano para restaurar ('' = la de siempre)

  const plural = (x, uno, varios) => `${n(x)} ${+x === 1 ? uno : varios}`;
  function when(iso) {
    const d = new Date(iso), t = new Date(), day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const ago = Math.round((day(t) - day(d)) / 864e5), h = d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
    if (ago === 0) return `hoy, ${h}`;
    if (ago === 1) return `ayer, ${h}`;
    return d.toLocaleDateString('es', { day: 'numeric', month: 'long', ...(d.getFullYear() !== t.getFullYear() ? { year: 'numeric' } : {}) }) + `, ${h}`;
  }
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const resumen = (r) => [plural(r.diario, 'juego en el diario', 'juegos en el diario'), plural(r.cartas, 'carta', 'cartas'), plural(r.logros, 'logro', 'logros'), plural(r.tierlists, 'tierlist', 'tierlists')].join(' · ');
  const gb = (b) => (b / 1073741824).toLocaleString('es', { maximumFractionDigits: b < 1e10 ? 1 : 0 }) + ' GB libres';
  const row = (id, label, value = '', small = '') => `<button type="button" class="setting" data-nav data-r="${esc(id)}"><span class="setting-label">${esc(label)}${small ? `<small>${esc(small)}</small>` : ''}</span><span class="setting-value">${esc(value)}</span></button>`;
  const onoff = (v) => `‹ ${v ? 'Sí' : 'No'} ›`;

  function stateText() {
    if (st.busy) return st.progress || 'Copiando…';
    if (!st.dest) return 'Aún no hay ninguna copia';
    if (!st.connected) return 'No encuentro la carpeta de las copias. ¿Está conectado el disco?';
    return st.last ? `Última copia: ${when(st.last.at)}` : 'Aún no hay ninguna copia aquí';
  }
  function paintState() {
    const a = host && host.querySelector('.rs-estado'); if (!a) return;
    a.querySelector('b').textContent = stateText();
    a.querySelector('span').textContent = !st.busy && st.last && st.dest ? resumen(st.last.resumen || {}) : '';
    const er = a.querySelector('em'); er.textContent = !st.busy && st.connected && st.error ? st.error : ''; er.hidden = !er.textContent;
    a.classList.toggle('mal', !st.busy && !!st.dest && (!st.connected || !!st.error));
  }
  const head = (title, help) => `<h1 class="settings-title">${esc(title)}</h1><p class="acc-help">${esc(help)}</p>`;

  async function show(v, focusId) {
    view = v;
    const el = host; if (!el) return;
    let html = '', first = focusId;
    if (v === 'inicio') {
      html = head('Copia de seguridad', 'Tu diario, tus cartas, tus logros, tus tierlists, los minijuegos, los ajustes y los temas, a salvo en otro sitio. Se hace sola mientras usas relicario y al cerrarlo, y guarda varias fechas por si quieres volver atrás.')
        + `<div class="rs-estado"><b></b><span></span><em hidden></em></div><div class="acc-list">`
        + row('destino', 'Dónde se guarda', st.dest ? st.name + '  ›' : 'Elegir  ›')
        + (st.dest ? row('auto', 'Copia automática', onoff(st.auto)) + row('images', 'Copiar también las imágenes', onoff(st.images), 'cartas, avatares y vitrina') + row('ahora', 'Hacer una copia ahora', '›') : '')
        + row('restaurar', 'Restaurar una copia', '›')
        + (st.dest ? row('abrir', 'Abrir la carpeta de las copias', '›') : '') + '</div>'
        + '<p class="acc-help rs-pie">Las claves de Cuentas no se copian: solo funcionan en este Windows. Tampoco se copian la biblioteca de juegos, tu música, tus revistas ni tus vídeos, porque ocupan mucho.</p>';
    } else if (v === 'destino') {
      const list = (await api.respaldo('places')) || [];
      if (view !== v || host !== el) return;
      html = head('Dónde se guarda', 'Lo mejor es un sitio que no sea el disco donde están tus datos.') + '<div class="acc-list">'
        + list.map((p) => row('dir:' + p.dir, p.name, p.free === null ? '' : gb(p.free), p.kind === 'onedrive' ? 'se sube solo a la nube' : '')).join('')
        + row('elegir', 'Otra carpeta', '›') + '</div>';
    } else if (v === 'restaurar') {
      const list = (await api.respaldo('list', from)) || [];
      if (view !== v || host !== el) return;
      html = head('Restaurar una copia', list.length ? 'Elige a qué momento quieres volver.' : from ? 'En esa carpeta no hay copias de relicario.' : 'Aquí todavía no hay copias.') + '<div class="acc-list rs-copias">'
        + list.map((c) => row('copia:' + c.id, cap(when(c.at)), resumen(c.resumen), c.why === 'antes de restaurar' ? 'antes de restaurar' : '')).join('')
        + row('otra', 'Buscar copias en otra carpeta', '›') + '</div>';
      el._copias = list;
    } else if (v === 'confirmar') {
      html = head(`¿Volver a la copia de ${when(pick.at)}?`, 'Tu diario, cartas, logros, tierlists, minijuegos, ajustes y temas quedarán como estaban entonces. Antes se guarda otra copia de cómo está todo ahora, por si te arrepientes. relicario se reinicia al acabar.')
        + `<div class="rs-estado"><b></b><span></span><em hidden></em></div><div class="acc-list">` + row('no', 'Cancelar') + row('si', 'Restaurar esta copia', resumen(pick.resumen)) + '</div>';
      first = 'no';
    }
    el.innerHTML = html;
    paintState();
    if (v === 'confirmar') { const b = el.querySelector('.rs-estado'); b.hidden = true; }
    el.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => act(b.dataset.r)));
    const f = [...el.querySelectorAll('[data-r]')].find((b) => b.dataset.r === first) || el.querySelector('[data-r]');
    if (f) B.focus(f, true);
    B.hints();
  }
  async function act(id) {
    if (st.busy) { B.toast('Espera a que termine'); return; }
    if (id === 'destino') return show('destino');
    if (id === 'restaurar') { from = ''; if (!st.dest) return act('otra'); return show('restaurar'); }
    if (id === 'auto' || id === 'images') { st = await api.respaldo('configure', { [id]: !st[id] }); return show('inicio', id); }
    if (id === 'ahora') return copy();
    if (id === 'abrir') return api.respaldo('open');
    if (id === 'elegir' || id.startsWith('dir:')) {
      const r = await api.respaldo(...(id === 'elegir' ? ['elegirDestino'] : ['setDest', id.slice(4)]));
      if (!r || r.cancel) return;
      if (!r.ok) { B.toast(r.error || 'No se pudo'); return; }
      if (r.sameDisk) B.toast('Ojo: es el mismo disco que tus datos. Si se rompe, pierdes las dos cosas');
      st = await api.respaldo('status');
      await show('inicio', 'ahora');
      return copy(r.sameDisk);
    }
    if (id === 'otra') {
      const r = await api.respaldo('elegirCopias'); if (!r || r.cancel) return;
      from = r.dir; return show('restaurar');
    }
    if (id.startsWith('copia:')) { pick = (host._copias || []).find((c) => c.id === id.slice(6)); if (pick) return show('confirmar'); return; }
    if (id === 'no') return show('restaurar', 'copia:' + pick.id);
    if (id === 'si') {
      const b = host.querySelector('.rs-estado'); if (b) b.hidden = false;
      const r = await api.respaldo('restore', pick.id, from);
      if (r && !r.ok) { B.toast('No se ha restaurado: ' + r.error); if (b) b.hidden = true; }
    }
  }
  async function copy(quiet) {
    const r = await api.respaldo('run');
    st = await api.respaldo('status');
    paintState();
    if (!r || !r.ok) B.toast('No se ha hecho la copia: ' + ((r && r.error) || ''));
    else if (!quiet && !r.error) B.toast('Copia hecha' + (r.images ? ` · ${plural(r.images, 'imagen nueva', 'imágenes nuevas')}` : ''));
  }

  api.onRespaldo((s) => { st = s; if (B.screen === 'respaldo') paintState(); });
  api.onRespaldoAviso((t) => B.toast(t));
  api.respaldo('status').then((s) => { st = s || {}; });

  B.registerSetting({ label: 'Copia de seguridad', section: 'cuentas',
    value: () => (st.busy ? 'copiando…' : !st.dest ? 'sin poner' : !st.connected ? 'no encuentro el disco' : st.last ? `${when(st.last.at)} · ${st.name}` : st.name),
    accept: () => B.openScreen('respaldo') });
  B.registerScreen('respaldo', {
    crumb: ['Ajustes', 'Copia de seguridad'],
    render(el) { host = el; from = ''; show('inicio'); api.respaldo('status').then((s) => { st = s || {}; if (view === 'inicio') show('inicio'); }); },
    hints: () => [['A', view === 'restaurar' ? 'Elegir' : 'Aceptar'], ['B', 'Volver']],
    onAction(a) {
      const f = B.focused && B.focused.dataset ? B.focused.dataset.r : '';
      if ((a === 'left' || a === 'right') && (f === 'auto' || f === 'images')) { act(f); return true; }
      if (a !== 'back') return false;
      if (st.busy === 'restaurar') { B.toast('Espera a que termine de restaurar'); return true; }
      if (view === 'destino') { show('inicio', 'destino'); return true; }
      if (view === 'restaurar') { show('inicio', 'restaurar'); return true; }
      if (view === 'confirmar') { show('restaurar', 'copia:' + pick.id); return true; }
      return false;
    },
  });
})();
