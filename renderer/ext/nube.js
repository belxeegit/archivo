// relicario 3.0.0 — tu cuenta (parte de la ventana). Ajustes › Cuentas y datos › «Entrar en relicario»: entrar con GitHub con
// un código, tu contraseña para las claves y ver si todo está al día. Lo demás, en nube.js, entrar.js y cuenta.js.
(function () {
  const B = window.Boxshelf, api = window.boxshelf;
  if (!B || !api || !api.nube) return; // en la web no hay
  const esc = B.esc, fmt = (n) => Number(n || 0).toLocaleString('es');
  const REPO_URL = 'https://github.com/new?name=relicario-nube&visibility=private&description=Mis+cosas+de+relicario';
  const APPS_URL = 'https://github.com/settings/installations';
  let st = null, error = '', cambiando = false, seguro = false, hay = null; // hay: cuánta música tienes (3.2.0)
  const peso = (n) => (n >= 1e9 ? (n / 1e9).toFixed(1).replace('.', ',') + ' GB' : Math.max(1, Math.round(n / 1e6)) + ' MB');
  const cuanta = (n, b) => `${fmt(n)} ${n === 1 ? 'canción' : 'canciones'} · ${peso(b)}`;
  function hace(t) {
    const m = Math.round((Date.now() - t) / 60000);
    return m < 1 ? 'ahora mismo' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} días`;
  }
  function texto() {
    const av = st.subida && st.subida.avance ? ' · ' + st.subida.avance : ''; // 3.4.4
    if (st.subida && st.subida.prepara) return `Preparando ${st.subida.prepara}…${av}`;
    if (st.subida) return `${st.subida.trae ? 'Trayendo tus cartas' : st.subida.musica ? 'Subiendo tu música' : st.subida.diario ? 'Subiendo las carátulas de tu diario' : st.subida.retos ? 'Subiendo los retos del móvil' : 'Subiendo tus cartas'}: ${fmt(st.subida.hechas)} de ${fmt(st.subida.total)}${av}`;
    if (st.problema) return st.problema;
    if (st.pendiente) return 'Hay cosas nuevas de tu otro PC';
    if (st.ocupada) return 'Poniéndose al día…';
    return st.at ? `Al día · ${hace(st.at)}` : 'Conectada';
  }
  const punto = () => (st.problema || st.subida || st.ocupada || st.pendiente ? 'wait' : 'ok');
  // Qué toca enseñar ahora mismo.
  function paso() {
    if (st.codigo) return 'codigo';
    if (!st.dentro) return 'entrar';
    if (st.falta) return 'repo';
    if (!st.activa) return 'espera';
    if (cambiando || st.contrasena === 'escribir') return 'contrasena';
    if (st.contrasena === 'crear') return 'crear';
    return st.at || st.contrasena === '' ? 'dentro' : 'espera';
  }
  const boton = (act, t, main) => `<button type="button" class="es-btn${main ? ' es-main' : ''}" data-nav data-act="${act}">${t}</button>`;
  const campo = (ph) => `<div class="nb-pass"><input class="acc-input" id="nb-pass" type="password" autocomplete="off" spellcheck="false" placeholder="${ph}">`;
  const VISTAS = {
    entrar: () => `<h1 class="es-title">Entrar en relicario</h1>
      <p class="es-lead">Entra con tu GitHub y tendrás lo tuyo en todos tus PCs y en el móvil: claves, diario, cartas, logros, minijuegos, ajustes y temas.</p>
      <p class="es-note">Se guarda en un repositorio privado de tu cuenta: solo lo ves tú. Tus claves van además cifradas con una contraseña tuya.</p>
      <div class="es-actions">${boton('entrar', 'Entrar con GitHub', 1)}</div>`,
    codigo: () => `<h1 class="es-title">Entrar en relicario</h1>
      <p class="es-lead">En el móvil o en cualquier navegador, abre <b>${esc(st.codigo.url.replace('https://', ''))}</b> y escribe este código:</p>
      <div class="es-code nb-codigo">${esc(st.codigo.codigo)}</div>
      <div class="es-pills"><span class="es-pill"><i class="es-dot wait"></i>Esperando a que lo confirmes…</span></div>
      <div class="es-actions">${boton('abrir', 'Copiar el código y abrir GitHub', 1)}${boton('cancelar', 'Cancelar')}</div>`,
    repo: () => `<h1 class="es-title">${st.falta === 'publico' ? 'El repositorio es público' : 'Falta el repositorio'}</h1>
      <p class="es-lead">${st.falta === 'publico' ? 'Cualquiera vería tus cosas. Ponlo en privado en GitHub, en Settings, y vuelve a probar.' : 'relicario no ve <b>relicario-nube</b> en tu cuenta. Créalo en privado y dale permiso a relicario en «Repository access».'}</p>
      <div class="es-actions">${st.falta === 'publico' ? '' : boton('crear-repo', 'Crear el repositorio', 1) + boton('permiso', 'Dar permiso')}${boton('conectar', 'Probar otra vez')}${boton('salir', 'Salir')}</div>`,
    espera: () => `<h1 class="es-title">Hola, ${esc(st.quien || 'otra vez')}</h1><div class="es-pills"><span class="es-pill"><i class="es-dot wait"></i><span id="nb-txt">${esc(st.problema || 'Mirando qué hay en tu nube…')}</span></span></div>
      <div class="es-actions">${boton('sube', 'Probar otra vez')}${boton('salir', 'Salir')}</div>`,
    contrasena: () => `<h1 class="es-title">${cambiando ? 'Contraseña nueva' : 'Hola otra vez'}</h1>
      <p class="es-lead">${cambiando ? 'Será la de todos tus PCs. En los demás te la pedirá una vez.' : 'Escribe tu contraseña de relicario y este PC se trae tus cosas.'}</p>
      ${campo('Tu contraseña de relicario')}${boton('contrasena', cambiando ? 'Guardar' : 'Traer mis cosas', 1)}</div>
      <div class="es-actions">${cambiando ? boton('dejar', 'Cancelar') : boton('sin', 'Seguir sin mis claves') + boton('olvidada', seguro ? '¿Seguro? Tendrás que volver a escribir las claves' : 'No me acuerdo')}</div>`,
    crear: () => `<h1 class="es-title">Elige una contraseña</h1>
      <p class="es-lead">Con ella se cifran tus claves (ScreenScraper, IGDB, Steam…) antes de subirlas. Te la pedirá una vez en cada PC nuevo.</p>
      ${campo('Al menos 8 letras o números')}${boton('contrasena', 'Guardar', 1)}</div>
      <p class="es-note">Si la olvidas no se puede recuperar, pero solo tendrías que volver a escribir las claves. Lo demás no depende de ella.</p>`,
    dentro: () => `<h1 class="es-title">Tu cuenta</h1>
      <div class="es-pills"><span class="es-pill"><i class="es-dot ${punto()}"></i><span id="nb-txt">${esc(texto())}</span></span><span class="es-pill es-dim">${esc(st.quien)} · repositorio privado</span></div>
      <p class="es-lead">En un PC nuevo o en el móvil, abre relicario y entra con GitHub: todo esto te espera allí.</p>
      <p class="es-note">Viajan tus claves, el diario, las cartas, los logros, los minijuegos, los ajustes y los temas. La biblioteca, los avatares y las cartas animadas se quedan en cada PC, porque pesan mucho. Las demás cartas llegan en tamaño de móvil.</p>
      ${hay && (hay.canciones || st.musica.on) ? `<p class="es-note">${st.musica.aviso ? esc(st.musica.aviso) + '. ' : ''}${st.musica.on ? `Tu música también va al móvil (${cuanta(hay.canciones, hay.bytes)}).` : `Tu música solo va al móvil si la subes. Son ${cuanta(hay.canciones, hay.bytes)}.`}</p>` : ''}
      <div class="es-actions">${boton('sube', st.pendiente ? 'Traerlo ahora' : 'Ponerse al día ahora', 1)}${hay && (hay.canciones || st.musica.on) ? boton(st.musica.on ? 'musica-no' : 'musica', st.musica.on ? 'Dejar de subir mi música' : 'Subir mi música para el móvil') : ''}${boton('cambiar', 'Cambiar la contraseña')}${boton('salir', 'Salir en este PC')}</div>`,
  };
  const HACE = {
    entrar: () => api.nube('entrar'), cancelar: () => api.nube('cancelar'), conectar: () => api.nube('conectar'), sube: () => api.nube('sube'), sin: () => api.nube('sin-contrasena'),
    abrir: async () => { const r = await api.nube('copiar'); if (r.codigo) api.openExternal(r.codigo.url); B.toast('Código copiado: pégalo en GitHub'); return r; },
    'crear-repo': () => { api.openExternal(REPO_URL); }, permiso: () => { api.openExternal(APPS_URL); },
    musica: () => api.nube('musica', true), 'musica-no': () => api.nube('musica', false),
    cambiar: () => { cambiando = true; }, dejar: () => { cambiando = false; },
    olvidada: () => { if (!seguro) { seguro = true; return; } seguro = false; cambiando = true; },
    contrasena: async () => {
      const i = document.getElementById('nb-pass'), r = await api.nube('contrasena', i.value, cambiando);
      if (!r.error) { cambiando = false; B.toast(r.claves ? `Contraseña correcta: ${r.claves} datos de tus cuentas` : 'Contraseña guardada'); }
      return r;
    },
    salir: async () => { const r = await api.nube('salir'); B.toast('Has salido. Tus cosas siguen en este PC y en tu nube'); return r; },
  };
  async function haz(act) {
    if (act !== 'olvidada') seguro = false;
    const r = await HACE[act](); error = (r && r.error) || ''; if (r) st = r;
    B.play(error ? 'back' : 'accept'); if (B.screen === 'cuenta') B.refresh();
  }
  function render(el) {
    el.classList.add('es-screen');
    if (!st) { el.innerHTML = ''; return; }
    const p = paso(); el.dataset.paso = p;
    if (p === 'dentro' && !hay) { hay = { canciones: 0, bytes: 0 }; api.nube('musica-info').then((r) => { hay = r.hay; if (B.screen === 'cuenta' && hay.canciones) B.refresh(); }).catch(() => {}); }
    el.innerHTML = `<div class="es-page nb-page"><div class="es-side">${VISTAS[p]()}${error || (p === 'entrar' && st.problema) ? `<p class="nb-error">${esc(error || st.problema)}</p>` : ''}</div></div>`;
    el.querySelectorAll('[data-act]').forEach((b) => { b.onclick = () => haz(b.dataset.act); });
    const i = el.querySelector('#nb-pass');
    if (i) { i.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); haz('contrasena'); } }; setTimeout(() => i.isConnected && i.focus(), 60); }
  }
  B.registerScreen('cuenta', { render, hints: [['A', 'Elegir'], ['B', 'Volver']], crumb: ['Ajustes', 'Tu cuenta'] });
  B.registerSetting({
    label: 'Entrar en relicario', section: 'cuentas',
    value: () => (!st || !st.disponible ? 'No disponible' : !st.dentro ? 'Sin entrar' : st.problema ? 'Con un problema' : st.quien || 'Dentro'),
    accept: async () => { st = await api.nube('estado'); hay = null; error = ''; cambiando = false; if (st.disponible) B.openScreen('cuenta'); },
  });
  api.onNubeEstado((s) => {
    const antes = st; st = s;
    if (B.screen !== 'cuenta') return;
    const el = document.querySelector('.screen[data-screen="cuenta"]');
    if (!antes || !el || el.dataset.paso !== paso() || antes.pendiente !== s.pendiente || antes.musica.on !== s.musica.on || antes.musica.aviso !== s.musica.aviso) return B.refresh();
    const t = document.getElementById('nb-txt'); if (t) { t.textContent = el.dataset.paso === 'espera' ? s.problema || 'Mirando qué hay en tu nube…' : texto(); t.previousElementSibling.className = 'es-dot ' + (el.dataset.paso === 'espera' ? 'wait' : punto()); }
  });
  api.nube('estado').then((s) => { st = s; }).catch(() => {});
})();
