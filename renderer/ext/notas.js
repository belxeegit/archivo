// relicario 2.6.0 — Notas y duración arriba del Info de la ficha (maqueta A que eligió Juanjo).
// Chips pequeños: nota de la crítica (IGDB aggregated_rating, parecida a Metacritic), nota de los jugadores de IGDB y
// horas para terminarlo (historia · extras · 100 %, como HowLongToBeat). Debajo, dos botones que abren el juego en
// Metacritic y en HowLongToBeat en el navegador (no tienen API: solo se enlaza la búsqueda). Las notas necesitan las
// claves de IGDB (Ajustes → Cuentas); sin ellas solo salen los botones. Se guardan en Relicario-datos/igdb-notas.json.
(() => {
  const B = window.Boxshelf, api = window.boxshelf;
  if (!B || !api) return;
  const esc = (s) => B.esc(s);
  const mem = new Map(); // id del juego → datos (o null) en esta sesión
  const col = (n) => (n >= 75 ? 'hi' : n >= 50 ? 'mid' : 'lo');
  const hrs = (h) => String(h).replace('.', ',') + ' h';
  const clean = (t) => String(t || '').replace(/\(.*?\)|\[.*?\]/g, '').replace(/\s+-\s+/g, ': ').replace(/\s+/g, ' ').trim();
  const arg = (g) => ({ id: g.id, title: g.title, platform: g.platform, igdbId: (g.igdb && g.igdb.id) || 0 });

  function chips(d) {
    if (!d) return '';
    const out = [];
    if (d.critics) out.push(`<span class="nq-chip"><span class="nq-sq ${col(d.critics)}">${d.critics}</span>Crítica${d.criticsCount ? ` <small>${d.criticsCount} ${d.criticsCount === 1 ? 'reseña' : 'reseñas'}</small>` : ''}</span>`);
    if (d.users) out.push(`<span class="nq-chip"><span class="nq-sq us">${d.users}</span>Jugadores</span>`);
    const t = [[d.main, 'Historia'], [d.extras, 'Extras'], [d.full, '100 %']].filter((x) => x[0]);
    if (t.length) out.push(`<span class="nq-chip"><span class="nq-ico">⏱</span>${t.map(([h, l]) => `${hrs(h)} <small>${l}</small>`).join('<i>·</i>')}</span>`);
    return out.length ? `<div class="nq-row">${out.join('')}</div>` : '';
  }

  function paint(g) {
    const body = document.querySelector('#tab-body');
    if (!body || B.game !== g || B.tab !== 'info') return;
    const d = mem.get(g.id);
    let box = body.querySelector('.nq-box');
    if (box) { box.querySelector('.nq-chips').innerHTML = chips(d); return; } // solo cambian las notas: el foco no se pierde
    box = document.createElement('div');
    box.className = 'nq-box';
    const q = encodeURIComponent(clean((d && d.name) || g.title));
    box.innerHTML = `<div class="nq-chips">${chips(d)}</div><div class="nq-row nq-links">
      <button type="button" class="nq-link" data-nav data-url="https://www.metacritic.com/search/${q}/?category=13">Metacritic ↗</button>
      <button type="button" class="nq-link" data-nav data-url="https://howlongtobeat.com/?q=${q}">HowLongToBeat ↗</button></div>`;
    box.querySelectorAll('.nq-link').forEach((b) => (b.onclick = () => { B.play('accept'); B.openExternal(b.dataset.url); }));
    body.insertBefore(box, body.firstChild);
  }

  async function load(g) {
    if (!g || mem.has(g.id) || !api.igdbScores) return;
    mem.set(g.id, null);
    const r = await api.igdbScores(arg(g)).catch(() => null);
    if (r && r.ok && r.data) { mem.set(g.id, r.data); paint(g); }
    else if (r && r.nokeys) mem.delete(g.id); // al meter las claves, se vuelve a pedir
  }

  const show = (g) => { if (!g || B.tab !== 'info') return; paint(g); load(g); };
  B.on('tab', (id, g) => show(g));
  B.on('game-open', (g) => show(g));
  B.on('version', (v, g) => show(g));
})();
