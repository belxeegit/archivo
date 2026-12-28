// relicario 1.1 — Escáner de carátulas con el móvil (parte de la ventana). Lo del PC está en escaner.js.
// Ajustes › Móvil › Escáner de carátulas: enciende el escáner y enseña el QR / código para emparejar el móvil.
// Cuando el móvil pide abrir un juego, se abre su ficha (en la versión de la foto) con un aviso.
(function () {
  const B = window.Boxshelf, api = window.boxshelf;
  if (!B || !api || !api.escaner) return; // en la web y en Android no hay escáner
  const esc = B.esc;
  let st = null;
  const fmt = (n) => Number(n || 0).toLocaleString('es');
  const ago = (t) => {
    if (!t) return '';
    const m = Math.round((Date.now() - t) / 60000);
    return m < 1 ? 'ahora mismo' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} días`;
  };

  // Generador de QR (renderer/vendor/qrcode.js, MIT). Se carga la primera vez que hace falta.
  let qrLib = null;
  const loadQr = () => qrLib || (qrLib = new Promise((res) => {
    if (window.qrcode) return res(window.qrcode);
    const s = document.createElement('script'); s.src = 'vendor/qrcode.js';
    s.onload = () => res(window.qrcode); s.onerror = () => res(null); document.head.appendChild(s);
  }));
  async function paintQr(box, text) {
    const q = await loadQr(); if (!q || !box) return;
    const qr = q(0, 'M'); qr.addData(text); qr.make();
    box.innerHTML = qr.createSvgTag({ cellSize: 8, margin: 0, scalable: true });
  }

  function indexText(ix) {
    if (!ix) return '';
    const l = ix.local || {};
    if (l.total && l.done < l.total) return `Preparando tus carátulas: ${fmt(l.done)} de ${fmt(l.total)}${l.avance ? ' · ' + l.avance : ''} · ya reconoce ${fmt(ix.count)}`;
    return ix.count ? `${fmt(ix.count)} carátulas listas para reconocer` : 'Preparando las carátulas…';
  }

  // 1.5: el móvil está bajándose la copia ligera de alguna consola
  function copiaText(c) {
    if (!c || !c.job) return '';
    const q = c.queued && c.queued.length ? ` · faltan ${c.queued.length}` : '';
    return `Preparando la copia del móvil: ${c.job.name} ${fmt(c.job.done)} de ${fmt(c.job.total)}${q}${c.avance ? ' · ' + c.avance : ''}`;
  }

  function render(el) {
    el.classList.add('es-screen');
    if (!st || !st.running) {
      el.innerHTML = `<div class="es-page es-off">
        <div class="es-phone-ico" aria-hidden="true"><i></i></div>
        <h1 class="es-title">Escáner de carátulas</h1>
        <p class="es-lead">Hazle una foto a la caja de un juego con el móvil y su ficha se abre aquí.<br>El móvil y el PC tienen que estar en el mismo wifi; nada sale a internet.</p>
        <button type="button" class="es-btn es-main" data-nav data-act="on">Encender el escáner</button>
        <p class="es-note">La primera vez, Windows puede preguntar si dejas que relicario use la red: marca <b>Redes privadas</b> y pulsa <b>Permitir</b>.</p>
      </div>`;
      el.querySelector('[data-act="on"]').onclick = async () => { st = await api.escaner('start'); B.play('accept'); B.refresh(); };
      return;
    }
    const code = (st.code || '').split('').join(' ');
    const phones = st.phones || [];
    el.innerHTML = `<div class="es-page">
      <div class="es-qrcard"><div class="es-qr" id="es-qr"></div></div>
      <div class="es-side">
        <h1 class="es-title">Conectar móvil</h1>
        <p class="es-lead">Abre <b>relicario</b> en el móvil y apunta a este código.<br>O escribe el código a mano:</p>
        <div class="es-code">${esc(code)}</div>
        <div class="es-pills">
          <span class="es-pill"><i class="es-dot ${st.index && st.index.ready ? 'ok' : 'wait'}"></i>${esc(indexText(st.index))}</span>
          <span class="es-pill es-copia" ${copiaText(st.copia) ? '' : 'hidden'}><i class="es-dot wait"></i>${esc(copiaText(st.copia))}</span>
          <span class="es-pill es-dim">${esc(st.pc)} · ${esc((st.addresses || [])[0] || 'sin red')}${st.port ? ':' + st.port : ''}</span>
        </div>
        ${phones.length ? `<h2 class="es-h">Móviles emparejados</h2>
        <div class="es-phones">${phones.map((p) => `<button type="button" class="es-phone" data-nav data-forget="${esc(p.id)}">
          <i class="es-dot ${Date.now() - p.last < 5 * 60000 ? 'ok' : ''}"></i><b>${esc(p.name)}</b><em>${esc(ago(p.last))}</em><span>Olvidar</span></button>`).join('')}</div>` : ''}
        ${st.lastScan ? `<p class="es-note">Última foto: ${esc(st.lastScan.best || 'sin resultado')} · ${esc(ago(st.lastScan.at))}</p>` : ''}
        <div class="es-actions">
          <button type="button" class="es-btn" data-nav data-act="code">Código nuevo</button>
          <button type="button" class="es-btn" data-nav data-act="off">Apagar el escáner</button>
        </div>
        <p class="es-note">¿No conecta? Mira que el móvil esté en el mismo wifi y que Windows deje a relicario usar las redes privadas.</p>
      </div>
    </div>`;
    paintQr(el.querySelector('#es-qr'), st.qr);
    el.querySelector('[data-act="code"]').onclick = async () => { st = await api.escaner('new-code'); B.play('accept'); B.refresh(); };
    el.querySelector('[data-act="off"]').onclick = async () => { st = await api.escaner('stop'); B.play('back'); B.refresh(); };
    el.querySelectorAll('[data-forget]').forEach((b) => (b.onclick = async () => { st = await api.escaner('forget', b.dataset.forget); B.toast('Móvil olvidado: tendrá que emparejarse otra vez'); B.refresh(); }));
  }

  B.registerScreen('movil', {
    render: (el) => render(el),
    hints: [['A', 'Elegir'], ['B', 'Volver']],
    crumb: ['Ajustes', 'Móvil'],
  });
  B.registerSetting({
    label: 'Escáner de carátulas', section: 'movil',
    value: () => (st && st.running ? `Encendido${st.phones && st.phones.length ? ' · ' + st.phones.length + (st.phones.length > 1 ? ' móviles' : ' móvil') : ''}` : 'Apagado'),
    accept: async () => { st = await api.escaner('status'); B.openScreen('movil'); },
  });

  // Cambios del PC (móvil conectado, carátulas preparadas…): se repinta si estás mirando la pantalla.
  let repaint = 0, bigPending = false;
  api.onEscanerEstado((s) => {
    const before = st; st = s;
    if (B.screen !== 'movil') return;
    // Lo que cambia la pantalla (encendido, código, móviles) se repinta entera; el progreso de las carátulas, solo su
    // texto y como mucho cada 2 s (así no se pierde el foco).
    const sig = (x) => [x.running, x.code, (x.phones || []).map((p) => p.id + Math.floor((p.last || 0) / 60000)).join()].join('|');
    if (!before || sig(before) !== sig(s)) bigPending = true;
    clearTimeout(repaint);
    repaint = setTimeout(() => {
      const el = document.querySelector('.screen[data-screen="movil"]'); if (!el) return;
      if (bigPending) { bigPending = false; B.refresh(); return; }
      const cp = el.querySelector('.es-copia'); if (cp) { cp.hidden = !copiaText(s.copia); cp.innerHTML = `<i class="es-dot wait"></i>${esc(copiaText(s.copia))}`; }
      const pill = el.querySelector('.es-pill'); if (pill) pill.innerHTML = `<i class="es-dot ${s.index && s.index.ready ? 'ok' : 'wait'}"></i>${esc(indexText(s.index))}`;
    }, bigPending ? 50 : 2000);
  });

  // El móvil pide abrir un juego.
  api.onEscanerAbrir((o) => {
    const g = (B.library.games || []).find((x) => String(x.id) === String(o.id));
    if (!g && ((B.library.escondidos || {}).cuenta || {})[(/^igdb-(ps4|switch)-/.exec(String(o.id)) || [])[1]]) { B.toast('Ese juego está escondido. Para verlo: Ajustes → Biblioteca → «Juegos de PS4 y Switch»'); return; }
    if (!g) { B.toast('El móvil ha mandado un juego que no está en tu archivo'); return; }
    B.openGame(g, o.version || '');
    setTimeout(() => B.toast(`Desde el móvil · ${g.title}`), 400);
  });

  api.escaner('status').then((s) => { st = s; }).catch(() => {});
})();
