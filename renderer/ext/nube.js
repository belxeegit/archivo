// relicario 2.29.0 — la nube del móvil (parte de la ventana). Ajustes › Móvil › Nube del móvil: guía para crear la clave y
// ver si está al día. Lo demás, en nube.js (proceso principal).
(function () {
  const B = window.Boxshelf, api = window.boxshelf;
  if (!B || !api || !api.nube) return; // en la web no hay móvil
  const esc = B.esc, fmt = (n) => Number(n || 0).toLocaleString('es');
  const REPO_URL = 'https://github.com/new?name=relicario-nube&visibility=private&description=Mis+cosas+de+relicario';
  const CLAVE_URL = 'https://github.com/settings/personal-access-tokens/new?name=relicario&description=La+nube+de+relicario&expires_in=none&contents=write';
  let st = null, error = '';
  function hace(t) {
    const m = Math.round((Date.now() - t) / 60000);
    return m < 1 ? 'ahora mismo' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} días`;
  }
  function texto() {
    if (st.subida) return `Subiendo tus cartas: ${fmt(st.subida.hechas)} de ${fmt(st.subida.total)}`;
    if (st.problema) return st.problema;
    if (st.ocupada) return 'Poniéndose al día…';
    return st.at ? `Al día · ${hace(st.at)}` : 'Conectada';
  }
  function render(el) {
    el.classList.add('es-screen');
    if (!st || !st.activa) {
      el.innerHTML = `<div class="es-page nb-page"><div class="es-side">
        <h1 class="es-title">Nube del móvil</h1>
        <p class="es-lead">Para usar tus sobres y tu álbum en el móvil <b>con el PC apagado</b>. Se guardan en un repositorio privado de tu cuenta de GitHub: solo lo ves tú.</p>
        <ol class="nb-pasos">
          <li><div><b>Crea el repositorio</b><p>Se abre GitHub con todo puesto. Comprueba que pone «Private» y pulsa «Create repository».</p></div><button type="button" class="es-btn" data-nav data-act="repo">Abrir GitHub</button></li>
          <li><div><b>Crea la clave</b><p>En «Repository access» marca «Only select repositories» y elige <b>relicario-nube</b>. Baja, pulsa «Generate token» y copia la clave.</p></div><button type="button" class="es-btn" data-nav data-act="clave">Abrir GitHub</button></li>
          <li><div><b>Vuelve aquí con la clave copiada</b><p>relicario la coge del portapapeles y la guarda cifrada en este PC.</p></div><button type="button" class="es-btn" data-nav data-act="pegar">Pegar la clave</button></li>
        </ol>
        ${error ? `<p class="nb-error">${esc(error)}</p>` : ''}
      </div></div>`;
      el.querySelector('[data-act="repo"]').onclick = () => api.openExternal(REPO_URL);
      el.querySelector('[data-act="clave"]').onclick = () => api.openExternal(CLAVE_URL);
      el.querySelector('[data-act="pegar"]').onclick = async () => {
        const r = await api.nube('pegar'); error = r.error || ''; st = r;
        B.play(error ? 'back' : 'accept'); if (!error) B.toast('Nube conectada'); B.refresh();
      };
      return;
    }
    el.innerHTML = `<div class="es-page nb-page"><div class="es-side">
      <h1 class="es-title">Nube del móvil</h1>
      <div class="es-pills"><span class="es-pill"><i class="es-dot ${st.problema || st.subida || st.ocupada ? 'wait' : 'ok'}"></i><span id="nb-txt">${esc(texto())}</span></span><span class="es-pill es-dim">${esc(st.repo)} · privado</span></div>
      <p class="es-lead">Abre relicario en el móvil <b>una vez en casa</b>, con el escáner encendido, y la nube le llega sola. Desde entonces no necesita el PC.</p>
      <p class="es-note">Mientras relicario está abierto, sube tus cartas nuevas y suma los sobres que abras en el móvil. La primera subida puede tardar: déjalo abierto hasta que ponga «Al día».</p>
      <div class="es-actions"><button type="button" class="es-btn" data-nav data-act="sube">Ponerse al día ahora</button><button type="button" class="es-btn" data-nav data-act="pegar">Cambiar la clave</button><button type="button" class="es-btn" data-nav data-act="quitar">Desconectar</button></div>
      ${error ? `<p class="nb-error">${esc(error)}</p>` : ''}
    </div></div>`;
    el.querySelector('[data-act="sube"]').onclick = async () => { B.play('accept'); st = await api.nube('sube'); };
    el.querySelector('[data-act="pegar"]').onclick = async () => { const r = await api.nube('pegar'); error = r.error || ''; st = r; B.toast(error ? 'Copia antes la clave nueva en GitHub' : 'Clave cambiada'); B.refresh(); };
    el.querySelector('[data-act="quitar"]').onclick = async () => { st = await api.nube('quitar'); error = ''; B.play('back'); B.toast('Nube desconectada. Lo que ya está en GitHub sigue allí'); B.refresh(); };
  }
  B.registerScreen('nube-movil', { render, hints: [['A', 'Elegir'], ['B', 'Volver']], crumb: ['Ajustes', 'Móvil'] });
  B.registerSetting({
    label: 'Nube del móvil', section: 'movil',
    value: () => (st && st.activa ? (st.problema ? 'Con un problema' : 'Conectada') : 'Sin conectar'),
    accept: async () => { st = await api.nube('estado'); error = ''; B.openScreen('nube-movil'); },
  });
  api.onNubeEstado((s) => {
    const antes = st; st = s;
    if (B.screen !== 'nube-movil') return;
    if (!antes || antes.activa !== s.activa) return B.refresh();
    const t = document.getElementById('nb-txt'); if (t) { t.textContent = texto(); t.previousElementSibling.className = 'es-dot ' + (s.problema || s.subida || s.ocupada ? 'wait' : 'ok'); }
  });
  api.nube('estado').then((s) => { st = s; }).catch(() => {});
})();
