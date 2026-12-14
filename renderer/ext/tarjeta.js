// boxshelf — Tarjeta de jugador para compartir: avatar, nombre, consola, cifras, 6 favoritos y los logros más raros.
// X guarda la imagen en Relicario-datos/usuario/tarjeta.png. Se abre desde Ajustes y desde Mi perfil.
(() => {
  const B = window.Boxshelf, D = window.Diary;
  if (!B || !D) return;
  const esc = (s) => B.esc(s);
  let el = null;

  // Rareza: oro > plata > secretos > lo que más cuesta (meta más alta).
  function rarest(P) {
    return P.ACHIEVEMENTS.filter((a) => P.data.unlocked[a.id])
      .map((a) => ({ a, score: P.tierOf(a) * 100 + (a.secret ? 60 : 0) + Math.min(50, a.goal) }))
      .sort((x, y) => y.score - x.score).slice(0, 3).map((x) => x.a);
  }

  function render(root) {
    el = root;
    const P = window.Profile;
    if (!P) { root.innerHTML = '<p class="empty">Falta la extensión del perfil.</p>'; return; }
    const prof = P.data, t = P.totals(), av = P.avatarById(prof.avatar), pc = P.favConsole();
    let persona = '';
    try { const W = window.Wrapped, ys = W && W.stats(new Date().getFullYear()); if (ys && ys.list.length) persona = W.persona(ys)[0]; } catch (e) {}
    const minutes = Object.values(D.data.games).reduce((s, e) => s + ((e.verified && e.verified.minutes) || 0), 0);
    const hours = Math.round(minutes / 60);
    const favs = t.played.filter((x) => x.e.favorite || x.e.rating)
      .sort((a, b) => (b.e.favorite - a.e.favorite) || (b.e.rating || 0) - (a.e.rating || 0)).slice(0, 6);
    const rare = rarest(P);
    const done = P.ACHIEVEMENTS.filter((a) => prof.unlocked[a.id]).length;
    const stat = (v, l) => `<div><b>${v}</b><span>${l}</span></div>`;
    const since = P.startDate();
    root.innerHTML = `<div class="tj-wrap"><div class="tj" style="--pf-c:${av ? av.color : 'var(--bs-color-accent, #7cc4ff)'}">
      <div class="tj-glow"></div>
      <header class="tj-top">
        ${P.avatarHtml(prof.avatar, 'tj-avatar')}
        <div class="tj-id">
          <span class="tj-kicker">Tarjeta de jugador · relicario</span>
          <h1>${esc(prof.name || 'Jugador')}</h1>
          <span class="tj-sub">${[av && `${av.name} · ${av.from}`, persona].filter(Boolean).map(esc).join(' · ')}</span>
        </div>
        ${pc ? `<div class="tj-console">${pc.logo ? `<img src="${esc(pc.logo)}" alt="">` : ''}<span>Consola favorita<b>${esc(pc.name)}</b></span></div>` : ''}
      </header>
      <div class="tj-stats">
        ${stat(t.n.played, 'Jugados')}${stat(t.n.finished, 'Terminados')}${stat(hours ? hours + ' h' : '—', 'Detectadas ⚡')}
        ${stat(`${done}<small>/${P.ACHIEVEMENTS.length}</small>`, 'Logros')}${stat(t.n.consoles, 'Consolas')}
      </div>
      <div class="tj-body">
        <section><h2>Favoritos</h2>
          <div class="tj-favs">${Array.from({ length: 6 }, (_, i) => favs[i]).map((x, i) => x
            ? `<div class="tj-cover" style="--i:${i}">${D.coverInner(x)}</div>`
            : `<div class="tj-cover tj-empty" style="--i:${i}"></div>`).join('')}</div></section>
        <section><h2>Logros más raros</h2>
          <div class="tj-rare">${rare.length ? rare.map((a) => { const k = P.tierOf(a), tiered = P.tierGoals(a); return `<div class="tj-ach" style="--av:${a.avatar.color}">
              ${P.avatarHtml(a.avatar.id, 'pf-avatar-sm')}<span><b>${esc(a.title)}</b><small>${esc(a.ref || a.desc)}</small></span>
              ${tiered ? `<i class="tj-medal">${P.TIER_ICONS[k]}</i>` : a.secret ? '<i class="tj-medal">🤫</i>' : ''}</div>`; }).join('')
            : '<p class="tj-none">Todavía ninguno. ¡A jugar!</p>'}</div></section>
      </div>
      <footer class="tj-foot">${since ? `Jugando desde ${esc(D.fmtDateLong(since))}` : ''}<span>relicario</span></footer>
    </div></div>`;
  }

  async function saveImage() {
    if (!B.saveScreenshot) return;
    el.classList.add('wr-capturing');
    // 2.12.0: en la imagen, un avatar animado (.gif) sale quieto, con su primer fotograma.
    let undo = () => {};
    try { if (window.Profile && window.Profile.freezeAvatars) undo = await window.Profile.freezeAvatars(el); } catch (e) { /* tal cual */ }
    await new Promise((r) => setTimeout(r, 120));
    try {
      const where = await B.saveScreenshot('tarjeta');
      D.toast(where ? `Imagen guardada en ${where}` : 'No se ha podido guardar la imagen');
    } catch (e) { D.toast('No se ha podido guardar la imagen'); }
    undo();
    el.classList.remove('wr-capturing');
  }

  B.registerScreen('tarjeta', {
    render: async (root) => { render(root); if (window.Profile) { await window.Profile.loadImages(); render(root); } },
    onAction(a) {
      if (a === 'mark' || a === 'accept') { saveImage(); return true; }
      if (['up', 'down', 'left', 'right'].includes(a)) return true;
      return false;
    },
    hints: [['X', 'Guardar imagen'], ['B', 'Volver']],
    crumb: ['Mi perfil', 'Tarjeta'],
  });
  B.registerSetting({ label: 'Tarjeta de jugador', value: () => '', accept: () => B.openScreen('tarjeta') });
})();
