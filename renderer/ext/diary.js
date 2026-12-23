// boxshelf — Diario: marcar juegos como jugados, fecha, nota, favorito y comentarios.
// Extensión: usa la API window.Boxshelf de app.js. Los datos van a Relicario-datos/usuario/diary.json:
//
// { "version": 1,
//   "games": { "<id del juego>": {
//       "title", "platform", "genre", "year", "developer",   copia de la ficha, por si la biblioteca cambia
//       "status": "" | "pendiente" | "jugando" | "jugado" | "abandonado",
//       "date": "2026-12-03",          fecha del estado actual
//       "rating": 0-10,                medias estrellas (7 = 3,5 estrellas)
//       "favorite": true|false,
//       "history": [ { "status", "date" } ],   cada cambio de estado (para el Wrapped de cada año)
//       "comments": [ { "date", "text" } ],
//       "mod": { "s", "n" } } },            3.3.0: cuándo se cambió aquí el estado y la nota (para juntarlo con el móvil)
//   "wrappedSeen": { "2026": true } }
(function () {
  const B = window.Boxshelf;
  if (!B) return;
  const esc = B.esc || ((s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));

  // ---------- Datos ----------
  let data = { version: 1, games: {}, wrappedSeen: {} };
  let saveTimer = null;
  // Quien quiera enterarse de cambios (logros del perfil) se apunta con Diary.onChange(fn).
  const changeFns = [];
  const changed = () => changeFns.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
  const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => { saveTimer = null; B.store.set('diary', data); changed(); }, 250); };
  const flush = () => { clearTimeout(saveTimer); saveTimer = null; changed(); return B.store.set('diary', data); };
  window.addEventListener('beforeunload', () => { if (saveTimer) flush(); });

  const STATUS = [
    ['', 'Sin marcar'], ['pendiente', 'Pendiente'], ['jugando', 'Jugando'], ['jugado', 'Jugado'], ['abandonado', 'Abandonado'],
  ];
  const statusLabel = (s) => (STATUS.find(([id]) => id === s) || STATUS[0])[1];
  const BADGE = { pendiente: '◷', jugando: '▶', jugado: '✓', abandonado: '✕' };

  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => iso(new Date());
  const parse = (s) => { const [y, m, d] = (s || today()).split('-').map(Number); return new Date(y, m - 1, d); };
  const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const fmtDate = (s) => { const d = parse(s); return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`; };
  const fmtDateLong = (s) => { const d = parse(s); return `${d.getDate()} de ${MONTHS[d.getMonth()]} de ${d.getFullYear()}`; };

  const entry = (id) => data.games[id];
  function ensure(g) {
    let e = data.games[g.id];
    if (!e) e = data.games[g.id] = { status: '', date: '', rating: 0, favorite: false, history: [], comments: [] };
    // Copia de lo básico de la ficha: así el Wrapped funciona aunque la biblioteca cambie.
    Object.assign(e, { title: g.title, platform: g.platform, genre: g.genre || '', year: g.year || null, developer: g.developer || '' });
    return e;
  }
  const toca = (e, k) => { e.mod = { ...(e.mod || {}), [k]: Date.now() }; }; // k: 's' (estado y fecha) o 'n' (nota)
  function setStatus(g, status, date) {
    const e = ensure(g);
    if (e.status === status) return e;
    toca(e, 's');
    e.status = status;
    e.date = status ? date || today() : '';
    if (status) e.history.push({ status, date: e.date });
    save();
    return e;
  }
  // Cambiar la fecha del estado actual también corrige su anotación en el historial.
  function setDate(g, date) {
    const e = ensure(g);
    if (!e.status) return;
    toca(e, 's');
    const last = [...e.history].reverse().find((h) => h.status === e.status && h.date === e.date);
    e.date = date;
    if (last) last.date = date; else e.history.push({ status: e.status, date });
    save();
  }
  function prune(id) {
    const e = data.games[id];
    if (e && !e.status && !e.rating && !e.favorite && !e.comments.length && !e.history.length) delete data.games[id];
  }

  // ---------- Estrellas (medias) ----------
  const stars = (v, cls = '') => `<span class="diary-stars ${cls}" style="--v:${(v || 0) / 2}" aria-label="${(v || 0) / 2} de 5"><i>★★★★★</i><i>★★★★★</i></span>`;

  // ---------- Pestaña "Diario" en la ficha ----------
  let tabGame = null, dirty = false; // dirty: hay que repintar las marcas de la fila al salir de la ficha
  // Estado elegido con ◀ ▶ pero aún sin aplicar: solo se guarda al pulsar A (moverse por las opciones no cambia nada).
  let pending = null;
  const rows = [
    { id: 'status', label: 'Estado', html: true,
      value: (e) => (pending != null && pending !== (e.status || '')
        ? `<span class="diary-pend" title="Pulsa A para aplicar">${esc(statusLabel(pending))}</span>`
        : esc(statusLabel(e.status))),
      change: (g, d) => {
        const e = entry(g.id) || blank;
        const cur = pending != null ? pending : e.status || '';
        const i = STATUS.findIndex(([s]) => s === cur);
        pending = STATUS[(i + d + STATUS.length) % STATUS.length][0];
        return false;
      },
      apply: (g) => {
        const e = entry(g.id) || blank;
        if (pending == null || pending === (e.status || '')) { pending = null; return null; }
        setStatus(g, pending); pending = null; return true;
      } },
    { id: 'date', label: 'Fecha', when: (e) => !!e.status, value: (e) => fmtDate(e.date),
      change: (g, d, unit) => {
        const dt = parse(ensure(g).date);
        if (unit === 'month') dt.setMonth(dt.getMonth() + d); else dt.setDate(dt.getDate() + d);
        if (dt > new Date()) return false;
        setDate(g, iso(dt)); return false; // no hace falta repintar toda la pestaña
      } },
    { id: 'rating', label: 'Nota', value: (e) => (e.rating ? stars(e.rating) + `<span class="diary-num">${(e.rating / 2).toLocaleString('es')}</span>` : '<span class="diary-dim">Sin nota</span>'), html: true,
      change: (g, d) => { const e = ensure(g); e.rating = Math.max(0, Math.min(10, (e.rating || 0) + d)); toca(e, 'n'); save(); return false; } },
    { id: 'favorite', label: 'Favorito', value: (e) => (e.favorite ? '♥ Sí' : 'No'),
      change: (g) => { const e = ensure(g); e.favorite = !e.favorite; save(); return true; } },
  ];
  const blank = { status: '', date: '', rating: 0, favorite: false, comments: [] };

  // Lo que ha detectado tracker.js (Steam, RetroArch, emuladores). Solo eso cuenta para los logros.
  const fmtMin = (m) => (m >= 60 ? `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, '0')} min` : `${Math.round(m)} min`);
  function verifiedHtml(e) {
    const v = e && e.verified;
    if (v) return `<div class="diary-verified"><b>⚡ Detectado</b><span>${fmtMin(v.minutes)} en ${esc(v.emulator || v.source)} · última vez el ${esc(fmtDateLong(v.last))}</span></div>`;
    if (!B.detector) return '';
    return '<div class="diary-verified off"><b>Sin detectar</b><span>Cuenta para tu diario y Mi año, pero no para los logros. Si lo juegas en Steam o en un emulador, se detecta solo.</span></div>';
  }
  function renderTab(g) {
    if (tabGame !== g) pending = null;
    tabGame = g;
    const e = entry(g.id) || blank;
    const rowHtml = rows.filter((r) => !r.when || r.when(e)).map((r) => `
      <div class="diary-row" data-nav data-row="${r.id}">
        <span class="diary-label">${r.label}</span>
        <span class="diary-value"><b class="diary-arrow">‹</b><span class="diary-v">${r.html ? r.value(e) : esc(r.value(e))}</span><b class="diary-arrow">›</b></span>
      </div>`).join('');
    const comments = [...(e.comments || [])].map((c, i) => ({ ...c, i })).reverse();
    return `<div class="diary" data-status="${esc(e.status)}">
      <div class="diary-rows">${rowHtml}${verifiedHtml(e)}</div>
      <div class="diary-comments">
        <button type="button" class="btn diary-new" data-nav data-act="new">✎ Escribir comentario</button>
        ${comments.length ? comments.map((c) => `
          <article class="diary-comment" data-nav data-c="${c.i}">
            <time>${esc(fmtDateLong(c.date))}</time><p>${esc(c.text)}</p>
          </article>`).join('') : '<p class="empty diary-empty">Aquí irán tus comentarios: qué te pareció, con quién lo jugaste, en qué parte te atascaste…</p>'}
      </div>
    </div>`;
  }
  function wireTab(body, g) {
    body.querySelectorAll('.diary-row').forEach((el) => {
      el.onclick = (ev) => {
        const arrows = el.querySelectorAll('.diary-arrow');
        if (el.dataset.row === 'status' && pending != null && ev.target !== arrows[0] && ev.target !== arrows[1]) { rowAction(el, 'accept'); return; }
        rowAction(el, ev.target === arrows[0] ? 'left' : 'right');
      };
    });
    const nw = body.querySelector('[data-act="new"]');
    if (nw) nw.onclick = () => Editor.open(g, -1);
    body.querySelectorAll('.diary-comment').forEach((el) => (el.onclick = () => Editor.open(g, +el.dataset.c)));
  }
  function rowAction(el, action) {
    const g = tabGame, r = rows.find((x) => x.id === el.dataset.row);
    if (!g || !r) return false;
    let full;
    if (action === 'left' || action === 'right') full = r.change(g, action === 'left' ? -1 : 1);
    else if (action === 'pagePrev' || action === 'pageNext') {
      if (r.id !== 'date') return false;
      full = r.change(g, action === 'pagePrev' ? -1 : 1, 'month');
    } else if (action === 'accept') {
      if (r.id === 'status') { full = r.apply(g); if (full == null) return true; if (window.Theme) Theme.play('accept'); }
      else if (r.id === 'date') { setDate(g, today()); full = false; }
      else full = r.change(g, 1);
    } else return false;
    prune(g.id);
    if (window.Theme && action !== 'accept') Theme.play('move');
    if (full) repaintTab(el.dataset.row);
    else {
      const e = entry(g.id) || blank;
      el.querySelector('.diary-v').innerHTML = r.html ? r.value(e) : esc(r.value(e));
      el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
    }
    dirty = true;
    return true;
  }
  function repaintTab(focusRow, focusSel) {
    pending = null;
    const body = document.querySelector('#tab-body');
    if (!body || body.dataset.tab !== 'diario' || !tabGame) { B.refresh(); return; }
    body.innerHTML = renderTab(tabGame);
    wireTab(body, tabGame);
    const target = (focusSel && body.querySelector(focusSel)) || (focusRow && body.querySelector(`[data-row="${focusRow}"]`)) || body.querySelector('[data-nav]');
    if (target && B.focus) B.focus(target);
  }

  B.registerTab({
    id: 'diario', label: 'Diario',
    render: (g) => renderTab(g),
    wire: (body, g) => wireTab(body, g),
    hints: () => {
      const f = B.focused;
      if (f && f.classList.contains('diary-row'))
        return f.dataset.row === 'date' ? [['◀ ▶', 'Día'], ['LT RT', 'Mes'], ['A', 'Hoy'], ['B', 'Volver']]
          : f.dataset.row === 'status' ? [['◀ ▶', 'Elegir'], ['A', 'Aplicar'], ['X', 'Jugado'], ['B', 'Volver']]
          : [['◀ ▶', 'Cambiar'], ['X', 'Jugado'], ['B', 'Volver']];
      return [['A', f && f.classList.contains('diary-comment') ? 'Editar' : 'Escribir'], ['X', 'Jugado'], ['LB RB', 'Pestaña'], ['B', 'Volver']];
    },
    onAction: (action, g) => {
      const f = B.focused;
      // Si se sale de la fila de estado sin pulsar A, se descarta lo elegido.
      if (pending != null && !(f && f.dataset.row === 'status' && ['left', 'right', 'accept'].includes(action))) {
        pending = null;
        const st = document.querySelector('#tab-body .diary-row[data-row="status"] .diary-v'), e = tabGame && (entry(tabGame.id) || blank);
        if (st && e) st.textContent = statusLabel(e.status);
      }
      if (f && f.classList.contains('diary-row') && ['left', 'right', 'accept', 'pagePrev', 'pageNext'].includes(action)) return rowAction(f, action);
      return false;
    },
  });

  // ---------- Marcas sobre la carátula ----------
  B.registerBadge((g) => {
    const e = entry(g.id);
    if (!e) return '';
    return `${e.status ? `<span class="badge badge-diary badge-${e.status}" title="${esc(statusLabel(e.status))}">${BADGE[e.status]}</span>` : ''}${e.favorite ? '<span class="badge badge-diary badge-fav">♥</span>' : ''}`;
  });

  // ---------- X / □ (o tecla J): marcar como jugado desde la fila o la ficha ----------
  let selected = null;
  B.on('game-select', (g) => (selected = g));
  B.on('game-open', (g) => (selected = g));
  B.on('action', (action, screen) => {
    if (action === 'back' && screen === 'detail' && dirty) { dirty = false; setTimeout(() => B.refresh(), 0); }
    if (action !== 'mark') return false;
    const g = screen === 'detail' ? B.game || selected : screen === 'games' ? selected : null;
    if (!g) return false;
    const e = ensure(g);
    if (e.status === 'jugado') { setStatus(g, ''); prune(g.id); toast(`${g.title}: sin marcar`); }
    else { setStatus(g, 'jugado'); toast(`✓ ${g.title}: jugado hoy`); }
    if (window.Theme) Theme.play('accept');
    if (screen === 'detail' && document.querySelector('#tab-body')?.dataset.tab === 'diario') repaintTab('status');
    else B.refresh();
    return true;
  });

  // ---------- Aviso breve ----------
  let toastEl = null;
  function toast(text) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.id = 'diary-toast'; document.body.appendChild(toastEl); }
    toastEl.textContent = text;
    toastEl.classList.remove('show'); void toastEl.offsetWidth; toastEl.classList.add('show');
  }

  // ---------- Editor de comentarios con teclado en pantalla ----------
  // Con teclado físico se escribe directamente en el cuadro de texto. Con mando, el teclado en
  // pantalla: A escribe, X borra, Y espacio, LT mayúsculas, LB/RB mueven el cursor, Start guarda, B sale.
  const KEYS = [
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
    ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
    ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'ñ'],
    ['z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '?'],
    ['¿', '¡', '!', 'á', 'é', 'í', 'ó', 'ú', 'ü', '-'],
  ];
  const PHRASES = ['Obra maestra', 'Lo terminé', 'Lo dejé a medias', 'Con amigos', 'Mejor de lo que recordaba', 'Peor de lo que recordaba', 'Banda sonora increíble', 'Me atasqué en'];
  const drafts = {};
  const Editor = {
    g: null, index: -1, shift: false, el: null, ta: null,
    // Texto libre (p. ej. el nombre del perfil): { kicker, title, initial, max, onSave(text) }
    openText(cfg) {
      this.cfg = cfg; this.g = { title: cfg.title }; this.index = -1;
      this.initial = cfg.initial || '';
      B.openScreen('diario-editor');
    },
    open(g, index) {
      this.cfg = null;
      this.g = g; this.index = index;
      const e = entry(g.id);
      this.initial = index >= 0 && e ? e.comments[index].text : drafts[g.id] || '';
      B.openScreen('diario-editor');
    },
    render(el) {
      this.el = el;
      const g = this.g;
      el.innerHTML = `<div class="osk">
        <div class="osk-head"><div class="detail-kicker">${this.cfg ? esc(this.cfg.kicker || '') : this.index >= 0 ? 'Editar comentario' : 'Nuevo comentario'}</div><h1 class="osk-title">${esc(g.title)}</h1></div>
        <textarea class="osk-text${this.cfg ? ' osk-short' : ''}" maxlength="${this.cfg ? this.cfg.max || 40 : 4000}" spellcheck="${this.cfg ? 'false' : 'true'}" placeholder="${this.cfg ? '' : '¿Qué te pareció?'}"></textarea>
        <div class="osk-phrases">${this.cfg ? '' : PHRASES.map((p) => `<button type="button" class="osk-chip" data-nav data-phrase="${esc(p)}">${esc(p)}</button>`).join('')}</div>
        <div class="osk-keys">${KEYS.map((row) => `<div class="osk-row">${row.map((k) => `<button type="button" class="osk-key" data-nav data-k="${esc(k)}">${esc(k)}</button>`).join('')}</div>`).join('')}
          <div class="osk-row osk-row-actions">
            <button type="button" class="osk-key osk-wide" data-nav data-do="shift">⇧ Mayús</button>
            <button type="button" class="osk-key osk-space" data-nav data-do="space">Espacio</button>
            <button type="button" class="osk-key osk-wide" data-nav data-do="del">⌫ Borrar</button>
            ${this.index >= 0 ? '<button type="button" class="osk-key osk-wide osk-danger" data-nav data-do="remove">Eliminar</button>' : ''}
            <button type="button" class="osk-key osk-wide osk-ok" data-nav data-do="save">✓ Guardar</button>
          </div>
        </div>
      </div>`;
      const ta = (this.ta = el.querySelector('.osk-text'));
      ta.value = this.initial;
      this.shift = !ta.value;
      this.paintShift();
      // Las teclas del teclado físico van al cuadro de texto, no a la navegación de la app.
      ta.addEventListener('keydown', (ev) => {
        ev.stopPropagation();
        if (ev.key === 'Escape') { ev.preventDefault(); this.cancel(); }
        else if (ev.key === 'Enter' && (this.cfg || ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); this.save(); }
      });
      ta.addEventListener('input', () => { this.shift = false; this.paintShift(); });
      el.querySelectorAll('button').forEach((b) => {
        b.addEventListener('mousedown', (ev) => ev.preventDefault()); // que el cursor no salga del cuadro de texto
        b.onclick = () => {
          if (b.dataset.k) this.type(b.dataset.k);
          else if (b.dataset.phrase) this.phrase(b.dataset.phrase);
          else this.do(b.dataset.do);
        };
      });
      setTimeout(() => { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }, 30);
      const first = el.querySelector('[data-k="q"]');
      if (first && B.focus) setTimeout(() => B.focus(first), 0);
    },
    // Frase rápida: en minúscula si va en mitad de una frase.
    phrase(p) {
      const before = this.ta.value.slice(0, this.ta.selectionStart);
      const midSentence = /\S/.test(before) && !/[.!?¡¿]\s*$/.test(before);
      if (midSentence) p = p[0].toLowerCase() + p.slice(1);
      this.type((this.needsSpace() ? ' ' : '') + p, true);
      this.shift = false; this.paintShift();
    },
    needsSpace() { const ta = this.ta, c = ta.value.slice(0, ta.selectionStart); return c && !/\s$/.test(c); },
    insert(text) {
      const ta = this.ta, s = ta.selectionStart, e = ta.selectionEnd;
      ta.setRangeText(text, s, e, 'end');
      ta.focus();
      ta.scrollTop = ta.scrollHeight;
    },
    type(k, raw) {
      let t = k;
      if (!raw && this.shift) t = k.toUpperCase();
      this.insert(t);
      if (this.shift && !raw) { this.shift = false; this.paintShift(); }
      // Mayúscula automática después de punto, interrogación o exclamación.
      if (/[.?!]$/.test(t)) { this.shift = true; this.paintShift(); }
    },
    paintShift() {
      if (!this.el) return;
      this.el.classList.toggle('osk-upper', this.shift);
      this.el.querySelectorAll('.osk-key[data-k]').forEach((b) => (b.textContent = this.shift ? b.dataset.k.toUpperCase() : b.dataset.k));
    },
    do(what) {
      const ta = this.ta;
      if (what === 'space') this.insert(' ');
      else if (what === 'del') {
        const s = ta.selectionStart, e = ta.selectionEnd;
        if (s !== e) ta.setRangeText('', s, e, 'end');
        else if (s > 0) { const n = /[\uDC00-\uDFFF]/.test(ta.value[s - 1]) ? 2 : 1; ta.setRangeText('', s - n, s, 'end'); }
        ta.focus();
      } else if (what === 'shift') { this.shift = !this.shift; this.paintShift(); }
      else if (what === 'save') this.save();
      else if (what === 'remove') this.remove();
    },
    caret(d) {
      const ta = this.ta, p = Math.max(0, Math.min(ta.value.length, ta.selectionStart + d));
      ta.focus(); ta.setSelectionRange(p, p);
    },
    save() {
      if (this.cfg) {
        const t = this.ta.value.replace(/\s+/g, ' ').trim(), cfg = this.cfg;
        this.ta.blur(); B.back();
        cfg.onSave(t);
        return;
      }
      const g = this.g, text = this.ta.value.trim();
      const e = ensure(g);
      if (this.index >= 0) {
        if (text) e.comments[this.index].text = text; else e.comments.splice(this.index, 1);
      } else if (text) e.comments.push({ date: today(), text });
      delete drafts[g.id];
      prune(g.id); flush();
      this.close(text ? 'Comentario guardado' : '');
    },
    remove() {
      const e = entry(this.g.id);
      if (e && this.index >= 0) e.comments.splice(this.index, 1);
      prune(this.g.id); flush();
      this.close('Comentario eliminado');
    },
    cancel() {
      if (this.cfg) { this.ta.blur(); B.back(); return; }
      // Lo escrito se guarda como borrador hasta que vuelvas a abrir "Escribir comentario".
      if (this.index < 0 && this.ta && this.ta.value.trim()) drafts[this.g.id] = this.ta.value;
      this.close('');
    },
    close(msg) {
      if (this.ta) this.ta.blur();
      B.back();
      setTimeout(() => repaintTab(null, '.diary-new'), 0);
      if (msg) toast(msg);
    },
    onAction(action) {
      if (action === 'mark') { this.do('del'); return true; }
      if (action === 'music') { this.do('space'); return true; }
      if (action === 'menu') { this.save(); return true; }
      if (action === 'pagePrev' || action === 'pageNext') { this.do('shift'); return true; }
      if (action === 'prev' || action === 'next') { this.caret(action === 'prev' ? -1 : 1); return true; }
      if (action === 'back') { this.cancel(); return true; }
      return false;
    },
  };
  B.registerScreen('diario-editor', {
    render: (el) => Editor.render(el),
    onAction: (a) => Editor.onAction(a),
    hints: [['A', 'Escribir'], ['X', 'Borrar'], ['Y', 'Espacio'], ['LT', 'Mayús'], ['LB RB', 'Cursor'], ['Start', 'Guardar'], ['B', 'Salir']],
    get crumb() { return Editor.cfg ? [Editor.cfg.title || '', Editor.cfg.kicker || ''] : ['Diario', Editor.g ? Editor.g.title : '']; },
  });

  // ---------- Carga ----------
  const ready = Promise.resolve(B.store.get('diary')).then((d) => {
    if (d && typeof d === 'object' && d.games) data = { version: 1, wrappedSeen: {}, ...d };
    B.refresh();
    relinkSoon();
  }).catch(() => {});
  // 1.10.1: el catálogo del 7-dic renumeró juegos de GBA, PS1, PS2, DS, Wii, PS3 y Xbox 360, y lo anotado quedó en otro
  // juego. Cada anotación guarda su título y consola: si el juego de ese número ya no se llama así, vuelve al suyo.
  const tkey = (platform, title) => String(platform || '') + '|' + B.norm(title).replace(/[^a-z0-9]+/g, ' ').trim();
  function relink() {
    const gs = B.library.games || []; if (!gs.length) return false;
    const byId = new Map(gs.map((g) => [String(g.id), g])), byKey = new Map();
    for (const g of gs) { const k = tkey(g.platform, g.title); if (!byKey.has(k)) byKey.set(k, g); }
    const out = {}, fixed = []; let moved = 0;
    for (const [id, e] of Object.entries(data.games || {})) {
      let dest = id;
      const g = byId.get(id);
      if (e && e.title && !(g && tkey(g.platform, g.title) === tkey(e.platform, e.title))) {
        const t = byKey.get(tkey(e.platform, e.title));
        if (t && String(t.id) !== id) { dest = String(t.id); moved++; }
      }
      if (dest !== id && (data.games[dest] || out[dest])) { const o = out[dest] || data.games[dest], og = byId.get(dest); if (og && o.title && tkey(og.platform, og.title) === tkey(o.platform, o.title)) { dest = id; moved--; } }
      if (out[dest]) { if (!out[id]) out[id] = e; continue; } // nunca se pierde nada
      out[dest] = e;
    }
    if (moved) { data.games = out; save(); B.refresh(); }
    return true;
  }
  let relinkN = 0, relinkLen = -1;
  function relinkSoon() { // cuando la biblioteca ya está cargada (y otra vez si cambia de tamaño al llegar más consolas)
    const n = (B.library.games || []).length;
    if (n && n !== relinkLen) { relinkLen = n; relink(); }
    if (++relinkN < 40) setTimeout(relinkSoon, 3000);
  }

  // ---------- Carátulas ----------
  // La de la ficha; si el juego viene de Steam y no tiene, la de la tienda de Steam; si no, un marcador con color de consola.
  const STEAM_CDN = 'https://cdn.cloudflare.steamstatic.com/steam/apps/';
  function steamId(id, e) {
    const m = /(?:^|:)steam:(\d+)$/.exec(String(id || ''));
    if (m) return m[1];
    for (const k of Object.keys((e && e.verified && e.verified.bySource) || {})) { const n = /^steam:(\d+)$/.exec(k); if (n) return n[1]; }
    return '';
  }
  const coverOf = (id, e, g) => (g && g.cover) || (steamId(id, e) ? `${STEAM_CDN}${steamId(id, e)}/library_600x900.jpg` : '');
  const heroOf = (id, e) => (steamId(id, e) ? `${STEAM_CDN}${steamId(id, e)}/library_hero.jpg` : '');
  function platInfo(pid) {
    const p = (B.library.platforms || []).find((x) => x.id === pid);
    if (p) return { name: p.name, color: p.color || '#3b4a6b' };
    if (pid === 'pc') return { name: 'PC', color: '#2a475e' };
    return { name: pid || '', color: '#3b4a6b' };
  }
  // x: {title, platform, cover}. Devuelve lo de dentro de una caja de carátula (la caja pone el tamaño).
  function coverInner(x) {
    const p = platInfo(x.platform);
    // Letra más pequeña si hay una palabra larga, para que no se parta a la mitad ("DELTARU-NE").
    const longest = Math.max(4, ...String(x.title || '').split(/\s+/).map((w) => w.length));
    const fs = Math.min(12.5, 78 / longest).toFixed(1);
    return `<div class="bs-ph" style="--c:${esc(p.color)};--fs:${fs}cqw"><div class="bs-ph-in"><small>${esc(p.name)}</small><b>${esc(x.title || '')}</b></div></div>`
      + (x.cover ? `<img class="bs-cov" src="${esc(x.cover)}" alt="" loading="lazy">` : '');
  }
  // Si la carátula vertical de Steam no existe (juegos antiguos), se usa la cabecera; si tampoco, queda el marcador.
  document.addEventListener('error', (ev) => {
    const im = ev.target;
    if (!(im instanceof HTMLImageElement)) return;
    const src = im.getAttribute('src') || '';
    if (src.startsWith(STEAM_CDN) && src.endsWith('/library_600x900.jpg')) { im.classList.add('bs-wide'); im.src = src.replace('library_600x900.jpg', 'header.jpg'); return; }
    if (im.classList.contains('bs-cov') || src.startsWith(STEAM_CDN)) im.style.display = 'none';
  }, true);

  // Lo que necesita el Wrapped (wrapped.js).
  // ---------- Con el móvil (3.3.0) ----------
  // Lo que ve el móvil: { id: { t, p, pn, y, s: estado, d: fecha, n: nota, f, c: [[fecha, texto]] } }
  const juegoDe = (id) => { const l = B.library; if (juegoDe.de !== l.games) { juegoDe.de = l.games; juegoDe.m = new Map(l.games.map((g) => [String(g.id), g])); } return juegoDe.m.get(String(id)) || null; };
  async function movilEstado() {
    await ready;
    const out = {};
    for (const [id, e] of Object.entries(data.games)) {
      if (!e.status && !e.rating && !(e.comments || []).length) continue;
      out[id] = { t: e.title || '', p: e.platform || '', pn: platInfo(e.platform).name, y: e.year || 0, s: e.status || '', d: e.date || '', n: e.rating || 0, f: e.favorite ? 1 : 0, c: (e.comments || []).map((c) => [c.date, c.text]) };
    }
    return out;
  }
  // Algo apuntado en el móvil. El estado y la nota valen si aquí no se han cambiado después; los comentarios y el historial
  // se suman. Repetirlo no cambia nada.
  const FECHA = /^\d{4}-\d\d-\d\d$/;
  async function movilAplicar(ev) {
    await ready;
    const id = String(ev.g || ''); if (!id || ['__proto__', 'constructor', 'prototype'].includes(id)) return;
    const g = juegoDe(id), dia = FECHA.test(ev.dia) ? ev.dia : today(), at = Math.min(+ev.at || 0, Date.now());
    const e = g ? ensure(g) : entry(id) || ensure({ id, title: String(ev.t || ''), platform: String(ev.p || ''), year: +ev.y || null });
    const m = e.mod || {};
    if (ev.s !== undefined && STATUS.some(([s]) => s === ev.s)) {
      const esta = (d) => e.history.some((h) => h.status === ev.s && h.date === d);
      if (at >= (m.s || 0)) {
        if (ev.s && ev.s === e.status) { const h = [...e.history].reverse().find((x) => x.status === e.status && x.date === e.date); if (h) h.date = dia; else e.history.push({ status: ev.s, date: dia }); }
        else if (ev.s && !esta(dia)) e.history.push({ status: ev.s, date: dia });
        e.status = ev.s; e.date = ev.s ? dia : ''; e.mod = { ...m, s: at };
      } else if (ev.s && !esta(dia)) e.history.push({ status: ev.s, date: dia });
    }
    if (ev.n !== undefined && at >= (m.n || 0)) { e.rating = Math.max(0, Math.min(10, Math.round(+ev.n) || 0)); e.mod = { ...(e.mod || {}), n: at }; }
    const c = String(ev.c || '').trim().slice(0, 4000);
    if (c && !e.comments.some((x) => x.date === dia && x.text === c)) e.comments.push({ date: dia, text: c });
    prune(id);
    await flush();
    toast(`Desde el móvil · ${e.title}`);
    const body = document.querySelector('#tab-body');
    if (body && body.dataset.tab === 'diario' && tabGame && String(tabGame.id) === id && B.screen === 'detail') repaintTab(B.focused && B.focused.dataset.row);
    else if (B.screen === 'historia') B.refresh();
  }
  // Todos los juegos, para buscarlos en el móvil: [id, título, consola (posición), año, carátulas].
  function movilFichas() {
    const ps = [], pi = new Map(), pos = (l, m, x) => { if (!m.has(x)) { m.set(x, l.length); l.push(x); } return m.get(x); };
    const j = B.library.games.filter((g) => g.id && g.title).map((g) => {
      // Sus carátulas: movil.js pone la primera que tenga dirección de internet (las del disco no le sirven al móvil).
      const cs = [coverOf(g.id, null, g), ...(g.art || []).filter((a) => a.type === 'box_front').slice(0, 3).map((a) => a.src)];
      return [String(g.id), g.title, pos(ps, pi, g.platform || ''), +g.year || 0, [...new Set(cs.filter(Boolean))]];
    });
    return { v: 1, ps: ps.map((p) => [p, platInfo(p).name]), j };
  }
  const movilPortada = (id) => coverOf(id, entry(id), juegoDe(id));

  window.Diary = {
    toca, movil: { estado: movilEstado, aplicar: movilAplicar, fichas: movilFichas, portada: movilPortada },
    coverOf, heroOf, coverInner, steamId,
    ready, get data() { return data; }, editText: (cfg) => Editor.openText(cfg), onChange: (fn) => changeFns.push(fn), ensure, setStatus, setDate, prune, save, flush, toast, stars, statusLabel, parse, iso, today, MONTHS, fmtDateLong,
  };
})();
