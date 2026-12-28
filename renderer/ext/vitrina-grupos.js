// relicario 5.0.0 — Orden de la Vitrina: a qué saga pertenece cada objeto y en qué orden salen.
// Se mira el nombre del juego que lleva el archivo («Nombre - Juego»), así vale también para los juegos que no están en el archivo.
// Lo que no sale en la lista va con la saga que le dé la app (Explorar → Sagas); las sagas con un solo objeto se juntan en «Más juegos».
(() => {
  const SAGAS = [
    ['Zelda', /zelda/], ['Donkey Kong', /donkey kong/], ['Mario', /mario|luigi|yoshi|wario/],
    ['Souls', /dark souls|demon s souls|bloodborne|elden ring|sekiro/], ['Metroid', /metroid/], ['Pokémon', /pokemon/],
    ['Final Fantasy', /final fantasy/], ['Metal Gear', /metal gear/], ['Portal', /portal|orange box|half life/], ['Fallout', /fallout/],
    ['Ace Attorney y Layton', /ace attorney|layton/], ['Ori', /^ori /], ['Crash Bandicoot', /crash/], ['Sonic', /sonic/], ['Spyro', /spyro/],
    ['Kingdom Hearts', /kingdom hearts/], ['Resident Evil', /resident evil|biohazard/], ['Silent Hill', /silent hill/], ['God of War', /god of war/],
    ['Kirby', /kirby/], ['Fire Emblem', /fire emblem/], ['Xenoblade', /xenoblade/], ['Dragon Quest', /dragon quest/], ['Hollow Knight', /hollow knight/],
    ['Halo', /^halo/], ['Star Fox', /star fox|lylat/], ['F-Zero', /f zero/], ['Pikmin', /pikmin/], ['Animal Crossing', /animal crossing/], ['Splatoon', /splatoon/],
    ['Persona', /persona/], ['Castlevania', /castlevania/], ['Mega Man', /mega man/], ['Street Fighter', /street fighter/], ['Monster Hunter', /monster hunter/],
    ['Uncharted', /uncharted/], ['The Last of Us', /last of us/], ['Ratchet & Clank', /ratchet/], ['Jak and Daxter', /^jak |daxter/], ['Assassin\'s Creed', /assassin s creed/],
    ['Tomb Raider', /tomb raider/], ['Devil May Cry', /devil may cry/], ['Banjo-Kazooie', /banjo/], ['EarthBound', /earthbound|mother 3/], ['BioShock', /bioshock/],
    ['Digimon', /digimon/], ['League of Legends', /league of legends/], ['Harvest Moon', /harvest moon|story of seasons/], ['Grand Theft Auto', /grand theft auto|^gta /],
  ];
  const RESTO = 'Más juegos';
  const plano = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const B = window.Boxshelf;
  function sagaDe(m, juego) {
    const n = plano(m.gameName), s = SAGAS.find(([, re]) => re.test(n)); if (s) return s[0];
    const x = juego && B && B.sagaOf && B.sagaOf(juego); return (x && x.name) || m.gameName || RESTO;
  }
  // Devuelve [{ nombre, modelos }]: primero las sagas con más objetos y al final las que solo tienen uno, juntas.
  // Dentro de cada una, por juego (del más antiguo al más nuevo) y por nombre; los que aún no tienes, al final.
  function agrupa(modelos, juegoDe, tengo) {
    const g = new Map();
    for (const m of modelos) { const k = sagaDe(m, juegoDe(m)); if (!g.has(k)) g.set(k, []); g.get(k).push(m); }
    const sueltos = []; for (const [k, l] of [...g]) if (k === RESTO || l.length < 2) { sueltos.push(...l); g.delete(k); }
    const anio = (m) => { const j = juegoDe(m); return (j && +j.year) || 9999; };
    const orden = (a, b) => tengo(b) - tengo(a) || anio(a) - anio(b) || a.gameName.localeCompare(b.gameName, 'es') || a.title.localeCompare(b.title, 'es');
    const out = [...g].map(([nombre, l]) => ({ nombre, modelos: l.sort(orden) })).sort((a, b) => b.modelos.length - a.modelos.length || a.nombre.localeCompare(b.nombre, 'es'));
    if (sueltos.length) out.push({ nombre: RESTO, modelos: sueltos.sort(orden) });
    return out;
  }
  window.RelicarioVitrinaGrupos = { agrupa };
})();
