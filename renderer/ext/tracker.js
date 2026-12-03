// boxshelf — une lo que detecta detector.js (Steam, RetroArch y ventanas de emuladores) con el archivo
// y el Diario. Cada minuto pregunta al proceso principal y:
//  - busca la ficha del juego por título (y consola, si se sabe);
//  - si llevas al menos los minutos mínimos (Ajustes), lo apunta en el diario como "Jugando" con un
//    sello de verificado (e.verified). Si el juego no está en el archivo (p. ej. uno de Steam), lo
//    apunta igual con su nombre, para tu año y tus logros.
// Los logros (profile.js) solo cuentan juegos verificados; marcar a mano vale para el diario y Mi año.
(function () {
  const B = window.Boxshelf, D = window.Diary;
  if (!B || !D) return;
  const call = (m, ...a) => (B.detector ? Promise.resolve(B.detector(m, ...a)).catch(() => null) : Promise.resolve(null));

  // ---------- Títulos ----------
  // "Super Metroid (Japan, USA) (En,Ja)" → "super metroid"; "Final Fantasy VII" → "final fantasy 7"
  const ROMAN = { ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12, xiii: 13 };
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/[™®©]/g, '').replace(/&/g, ' and ')
    .replace(/\b(ii|iii|iv|vi|vii|viii|ix|xi|xii|xiii|v|x)\b/g, (m) => ROMAN[m]).replace(/^the\s+|,\s*the\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ').trim();
  let index = null;
  function buildIndex() {
    index = new Map();
    for (const g of B.library.games || []) {
      const k = norm(g.title);
      if (!index.has(k)) index.set(k, []);
      index.get(k).push(g);
    }
  }
  function match(title, platform) {
    if (!index) buildIndex();
    const k = norm(title);
    if (!k) return null;
    const pick = (list) => (list && list.length ? list.find((g) => g.platform === platform) || list[0] : null);
    let g = pick(index.get(k));
    if (g) return g;
    // Títulos con subtítulo de más o de menos: "Zelda: Ocarina of Time" ↔ "The Legend of Zelda: Ocarina of Time"
    if (k.length < 6) return null;
    let best = null, bestScore = 0;
    for (const [key, list] of index) {
      if (key.length < 6) continue;
      if (key.endsWith(k) || k.endsWith(key) || key.startsWith(k + ' ') || k.startsWith(key + ' ')) {
        const score = Math.min(key.length, k.length) / Math.max(key.length, k.length) + (list.some((x) => x.platform === platform) ? 0.5 : 0);
        if (score > bestScore) { bestScore = score; best = pick(list); }
      }
    }
    return bestScore >= 0.6 ? best : null;
  }

  // ---------- Apuntar en el diario ----------
  let lastResult = null;
  function apply(res) {
    lastResult = res;
    if (!res || !res.enabled) return;
    const min = res.minMinutes || 10;
    let changed = false;
    for (const s of res.sessions) {
      if (s.minutes < min) continue;
      const g = match(s.title, s.platform);
      // Si no hay ficha, una entrada propia: "det:steam:1145360"
      const target = g || { id: 'det:' + s.key, title: s.title, platform: s.platform || 'pc', genre: '', year: null, developer: '' };
      const e = D.ensure(target);
      const prev = e.verified || {};
      const v = { source: s.source, emulator: s.emulator, minutes: Math.round(s.minutes), first: s.first, last: s.last };
      if (prev.minutes === v.minutes && prev.last === v.last) continue;
      // Si hay varias fuentes para el mismo juego, se suman los minutos de cada una.
      const bySource = { ...(prev.bySource || {}), [s.key]: v.minutes };
      e.verified = { ...v, minutes: Object.values(bySource).reduce((a, b) => a + b, 0), first: prev.first && prev.first < v.first ? prev.first : v.first, bySource };
      if (!e.status) D.setStatus(target, 'jugando', s.last || D.today());
      else if (!(e.history || []).length) e.history = [{ status: e.status, date: s.last || D.today() }];
      changed = true;
    }
    if (changed) { D.save(); B.refresh(); }
  }
  async function tick() {
    const res = await call('poll');
    if (res) apply(res);
  }

  // ---------- Ajustes ----------
  let cfg = { enabled: true, minMinutes: 10, steamPath: '', retroarchPath: '' };
  const short = (p) => (p ? (p.length > 34 ? '…' + p.slice(-33) : p) : 'automática');
  B.registerSetting({ label: 'Detectar a qué juego', value: () => (cfg.enabled ? 'Sí' : 'No'),
    change: async () => { cfg = (await call('setConfig', { enabled: !cfg.enabled })) || { ...cfg, enabled: !cfg.enabled }; tick(); } });
  B.registerSetting({ label: 'Minutos para darlo por jugado', value: () => `${cfg.minMinutes} min`,
    change: async (d) => {
      const steps = [1, 5, 10, 15, 20, 30, 45, 60, 90, 120];
      const i = Math.max(0, steps.findIndex((x) => x >= (cfg.minMinutes || 10)));
      const m = steps[Math.max(0, Math.min(steps.length - 1, i + d))];
      cfg = (await call('setConfig', { minMinutes: m })) || { ...cfg, minMinutes: m };
    } });
  B.registerSetting({ label: 'Carpeta de Steam', value: () => short(cfg.steamPath), accept: async () => { cfg = (await call('pickFolder', 'steam')) || cfg; tick(); } });
  B.registerSetting({ label: 'Carpeta de RetroArch', value: () => short(cfg.retroarchPath), accept: async () => { cfg = (await call('pickFolder', 'retroarch')) || cfg; tick(); } });
  B.registerSetting({ label: 'Jugando ahora', value: () => {
    const r = lastResult && lastResult.running && lastResult.running[0];
    if (!B.detector) return 'Solo en el programa de PC';
    if (!lastResult || !lastResult.enabled) return '—';
    const src = lastResult.sources || {};
    return r ? `${r.title} (${r.emulator})` : `Nada · Steam ${src.steam ? 'sí' : 'no'} · RetroArch ${src.retroarch ? 'sí' : 'no'}`;
  } });

  // ---------- Marca de detectado sobre la carátula ----------
  B.registerBadge((g) => {
    const e = D.data.games[g.id];
    return e && e.verified ? '<span class="badge badge-diary badge-verified" title="Detectado">⚡</span>' : '';
  });
  // ---------- Arranque ----------
  D.ready.then(async () => {
    cfg = (await call('getConfig')) || cfg;
    await tick();
    setInterval(tick, 60000);
  });
  window.Detect = { match, norm, get last() { return lastResult; }, tick };
})();
