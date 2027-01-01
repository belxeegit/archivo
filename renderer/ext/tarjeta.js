// boxshelf — Tarjeta de jugador para compartir: avatar, nombre, consola, cifras, 6 favoritos y los logros más raros.
// 5.16.0 (Juanjo: «se ve muy en miniatura»): ocupa todo el hueco, con tu avatar en grande y sin casillas vacías: si tienes pocos favoritos,
// siguen los juegos a los que más horas les has echado y los últimos que has jugado, y debajo de cada uno dice por qué está.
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
    let persona = '', sagas = [];
    // Tu perfil, el de este año; recién empezado el año, el del anterior.
    try { const W = window.Wrapped, hoy = new Date().getFullYear(); let ys = W && W.stats(hoy); if (ys && ys.list.length < 5) { const ant = W.stats(hoy - 1); if (ant.list.length > ys.list.length) ys = ant; } if (ys && ys.list.length) persona = W.persona(ys)[0]; } catch (e) { /* sin datos */ }
    try { const m = new Map(); for (const x of t.played) { const g = x.g.id && B.sagaOf(x.g); if (g && g.name) m.set(g.name, (m.get(g.name) || 0) + 1); } sagas = [...m].sort((a, b) => b[1] - a[1]); } catch (e) { /* aún sin calcular */ }
    const min = (x) => (x.e.verified && x.e.verified.minutes) || 0, ult = (x) => (x.e.history || []).map((h) => h.date).concat(x.e.date || '').sort().pop() || '';
    const horas = (m) => (m >= 60 ? `${Math.round(m / 60).toLocaleString('es')} h` : `${Math.round(m)} min`);
    const hours = Math.round(t.played.reduce((s, x) => s + min(x), 0) / 60);
    const nota = (x) => (x.e.rating ? `${(x.e.rating / 2).toLocaleString('es')} ★` : '');
    const favs = t.played.filter((x) => x.e.favorite || x.e.rating).sort((a, b) => (b.e.favorite - a.e.favorite) || (b.e.rating || 0) - (a.e.rating || 0)).slice(0, 6)
      .map((x) => [x, x.e.favorite ? `♥${x.e.rating ? ' ' + nota(x) : ' Favorito'}` : nota(x)]);
    const resto = (l, pie) => { for (const x of l) { if (favs.length >= 6) break; if (!favs.some(([y]) => y.id === x.id)) favs.push([x, pie(x)]); } };
    const soloFavs = favs.length >= 6;
    resto(t.played.filter((x) => min(x) >= 60).sort((a, b) => min(b) - min(a)), (x) => horas(min(x)));
    resto(t.played.filter((x) => ult(x)).sort((a, b) => ult(b).localeCompare(ult(a)) || !!b.cover - !!a.cover), (x) => { const d = D.parse(ult(x)); return `${D.MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`; });
    const rare = rarest(P), S = window.RelicarioSobres;
    const done = P.ACHIEVEMENTS.filter((a) => prof.unlocked[a.id]).length;
    const stat = (v, l) => `<div><b>${v}</b><span>${l}</span></div>`;
    const since = P.startDate(), frase = av && P.frase ? P.frase(av.id) : '';
    const quien = av ? [...new Set([av.name, av.from].filter(Boolean))] : []; // «Profesor Layton · Profesor Layton» no
    const plats = new Map((B.library.platforms || []).map((p) => [p.id, p])), tot = t.plats.reduce((s, [, n]) => s + n, 0), cons = t.plats.slice(0, 6), otras = tot - cons.reduce((s, [, n]) => s + n, 0);
    const color = (id) => { const c = (plats.get(id) || {}).color || '#8a93a8'; return esc(window.Wrapped && window.Wrapped.legible ? window.Wrapped.legible(c) : c); };
    const reparto = [...cons.map(([id, n]) => [(plats.get(id) || {}).name || (id === 'pc' ? 'PC' : id), n, color(id)]), ...(otras ? [['Otras', otras, '#6c7180']] : [])];
    root.innerHTML = `<div class="tj-wrap"><div class="tj" style="--pf-c:${av ? av.color : 'var(--bs-color-accent, #7cc4ff)'}">
      <div class="tj-glow"></div>
      <aside class="tj-yo">
        ${P.avatarHtml(prof.avatar, 'tj-avatar')}
        <h1 class="${String(prof.name || '').length > 12 ? 'largo' : ''}">${esc(prof.name || 'Jugador')}</h1>
        <span class="tj-sub">${quien.map(esc).join(' · ')}</span>
        ${frase ? `<span class="av-frase tj-frase">${esc(frase)}</span>` : ''}
        ${persona ? `<b class="tj-persona">${esc(persona)}</b>` : ''}
        ${pc ? `<div class="tj-console"><span>Consola favorita</span>${pc.logo ? `<img src="${esc(pc.logo)}" alt="${esc(pc.name)}">` : `<b>${esc(pc.name)}</b>`}</div>` : ''}
        <span class="tj-foot">${since ? `Jugando desde el ${esc(D.fmtDateLong(since))}` : ''}</span>
      </aside>
      <div class="tj-main">
        <div class="tj-stats">
          ${stat(t.n.played, 'jugados')}${stat(t.n.finished, 'terminados')}${hours ? stat(`${hours.toLocaleString('es')} h`, 'detectadas') : stat(t.n.comments, 'comentarios')}
          ${stat(`${done}<small>/${P.ACHIEVEMENTS.length}</small>`, 'logros')}${stat(t.n.consoles, 'consolas')}${t.avg ? stat(`${t.avg.toLocaleString('es', { maximumFractionDigits: 1 })} ★`, 'nota media') : stat(sagas.filter((g) => g[1] > 1).length, 'sagas')}
        </div>
        ${favs.length ? `<section class="tj-pa tj-juegos"><h2>${soloFavs ? 'Mis favoritos' : 'Mis juegos'}</h2><div class="tj-favs">${favs.map(([x, pie], i) => `<figure style="--i:${i}"><div class="tj-cover">${D.coverInner(x).replace('loading="lazy"', '')}</div><figcaption>${esc(pie)}</figcaption></figure>`).join('')}</div></section>` : ''}
        ${tot ? `<section class="tj-pa tj-cons"><div class="tj-barra">${reparto.map(([, n, c]) => `<i style="flex:${n};background:${c}"></i>`).join('')}</div>
          <div class="tj-ley">${reparto.map(([n, k, c]) => `<span><i style="background:${c}"></i>${esc(n)} <b>${k}</b></span>`).join('')}</div></section>` : ''}
        <section class="tj-pa tj-log"><h2>Mis logros más raros</h2>
          <div class="tj-rare">${rare.length ? rare.map((a) => { const k = P.tierOf(a), tiered = P.tierGoals(a); return `<div class="tj-ach">${P.avatarHtml(a.avatar.id, 'pf-avatar-sm')}<span><b>${esc(a.title)}</b><small>${esc(a.ref || a.desc)}</small></span>
              ${tiered ? `<i class="tj-medal">${P.TIER_ICONS[k]}</i>` : a.secret ? '<i class="tj-medal">🤫</i>' : ''}</div>`; }).join('')
            : '<p class="tj-none">Todavía ninguno. ¡A jugar!</p>'}</div></section>
        ${S && S.expoHtml ? '<section class="tj-pa tj-cartas"><h2>Mis cartas</h2><div class="sb-expo"></div></section>' : ''}
      </div>
    </div></div>`;
    if (S && S.expoBind) { S.expoBind(root); const x = root.querySelector('.sb-expo'); if (x) x.onclick = null; }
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
