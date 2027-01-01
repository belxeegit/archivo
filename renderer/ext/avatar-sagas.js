// relicario 5.12.0 · La saga de cada avatar de sobre (los archivos dicen el juego: «Sheik - Ocarina of Time.png»).
// Sale en Logros y avatares y, en los que te faltan, es la pista. Cada línea: la saga y sus juegos tal como van en el nombre
// del archivo; si el archivo ya dice la saga («Arceus - Pokémon.png»), no hace falta ponerlo. Los números del final
// (Dark Souls III → Dark Souls) se quitan solos. Un juego que no esté aquí sale como juego suelto.
(function () {
  const SAGAS = {
    'The Legend of Zelda': 'Breath of the Wild|Tears of the Kingdom|Ocarina of Time|Majora\'s Mask|The Wind Waker|The Minish Cap|Skyward Sword|Twilight Princess|A Link Between Worlds',
    'Super Mario': 'Super Mario Galaxy|Mario Tennis|Captain Toad',
    Pokémon: 'Pokémon Mundo Misterioso|Pokémon Negro y Blanco|Pokémon Diamante y Perla|Pokkén Tournament|Detective Pikachu',
    'Ace Attorney': 'The Great Ace Attorney',
    'Profesor Layton': 'Layton\'s Mystery Journey',
    'Hollow Knight': 'Hollow Knight Silksong',
    Undertale: 'Deltarune',
    'Final Fantasy': 'Crisis Core',
    'Resident Evil': 'Resident Evil Village',
    'Metal Gear': 'Metal Gear Solid',
    'The Witcher': '', Portal: '', Hades: '', Ys: '', Uncharted: '', BioShock: 'BioShock Infinite', 'Half-Life': '', Dishonored: '', Danganronpa: '', Persona: '', Yakuza: 'Yakuza Like a Dragon',
    Warcraft: 'World of Warcraft', NieR: 'NieR Automata|NieR Replicant', 'Grand Theft Auto': 'GTA|GTA Vice City', 'Batman Arkham': '', 'Team Fortress': '',
    'Fire Emblem': 'Fire Emblem Three Houses', 'The Last of Us': 'The Last of Us Parte II', 'The Elder Scrolls': '', Fallout: 'Fallout New Vegas', 'Baldur\'s Gate': '',
    'Star Wars': 'Star Wars KOTOR', 'Silent Hill': '', 'Red Dead': 'Red Dead Redemption', 'Mass Effect': '', 'Xenoblade Chronicles': '', 'Spider-Man': 'Marvel\'s Spider-Man', 'Kid Icarus': 'Kid Icarus Uprising',
    'Sonic the Hedgehog': 'Sonic Adventure', 'Life is Strange': 'Life is Strange True Colors', Ori: 'Ori and the Blind Forest|Ori and the Will of the Wisps', 'Chrono': 'Chrono Trigger|Chrono Cross',
    'Assassin\'s Creed': 'Assassin\'s Creed Valhalla|Assassin\'s Creed Origins|Assassin\'s Creed Odyssey', Mother: 'EarthBound', Metroid: 'Metroid Prime', 'Donkey Kong': 'Donkey Kong Country',
    'Horizon': 'Horizon Zero Dawn', Ghost: 'Ghost of Tsushima|Ghost of Yotei', Wii: 'Wii Sports|Wii Fit', 'Trails': 'Trails of Cold Steel', Tales: 'Tales of Vesperia|Tales of Symphonia|Tales of Berseria',
    'Tony Hawk\'s': 'Tony Hawk\'s Pro Skater', 'Shin Megami Tensei': '', PaRappa: 'PaRappa the Rapper|Um Jammer Lammy', 'Jet Set Radio': '', Conker: 'Conker\'s Bad Fur Day', 'Dragon Quest': '',
    'Fatal Frame': '', 'Another Code': '', NiGHTS: 'NiGHTS into Dreams',
  };
  // Las que el archivo ya llama por su nombre.
  const SOLAS = 'Street Fighter|Kingdom Hearts|Tekken|Mortal Kombat|Dark Souls|Overwatch|Minecraft|Crash Bandicoot|Banjo-Kazooie|Animal Crossing|Zero Escape|StarCraft|Star Fox|Soulcalibur|Kirby|Inazuma Eleven|Guilty Gear|God of War|Devil May Cry|Call of Duty|The Walking Dead|The King of Fighters|Streets of Rage|Shantae|Ratchet & Clank|Pac-Man|Ni no Kuni|Little Nightmares|Killer Instinct|Jak and Daxter|Halo|Fatal Fury|Dragon Age|Disgaea|Diablo|Darkstalkers|Clock Tower|Bubble Bobble|Super Smash Bros.|Super Meat Boy|Strider|Splinter Cell|Space Channel 5|Sly Cooper|Slime Rancher|Serious Sam|Sakura Wars|Punch-Out!!|Poppy Playtime|Oddworld|Ninja Gaiden|Max Payne|LittleBigPlanet|Lemmings|Klonoa|Just Cause|Hitman|Gex|Gears of War|Five Nights at Freddy\'s|Final Fight|Earthworm Jim|Dota|Death Stranding|Croc|Captain Tsubasa|Bomberman|Bayonetta|Yooka-Laylee|ToeJam & Earl|Breath of Fire|The World Ends with You|Don\'t Starve'.split('|');
  const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const pelado = (t) => t.replace(/ (\d{1,2}|[ivx]{1,5})$/, '');
  const de = new Map();
  for (const s of SOLAS) de.set(norm(s), s);
  for (const [s, js] of Object.entries(SAGAS)) { de.set(norm(s), s); for (const j of js.split('|')) if (j) de.set(norm(j), s); }
  // Saga de un juego: { saga, juego }. Sin saga conocida, { saga: '', juego }; si el archivo solo dice la saga, { saga, juego: '' }.
  window.RelicarioSagas = (juego) => {
    const n = norm(juego); if (!n) return { saga: '', juego: '' };
    const saga = de.get(n) || de.get(pelado(n)) || '';
    return { saga, juego: saga && norm(saga) === n ? '' : juego };
  };
  // 5.15.0: la ficha de su juego en el archivo. Los archivos lo llaman corto («Ocarina of Time») y el catálogo, largo
  // («The Legend of Zelda - Ocarina of Time»): vale el título entero o lo que queda al quitarle la saga de delante.
  const OTRO = { 'star wars kotor': 'star wars knights of the old republic', 'resident evil 0': 'resident evil zero', 'pokemon mundo misterioso': 'pokemon mystery dungeon explorers of sky', 'another code': 'another code two memories',
    'the last of us parte ii': 'the last of us part ii', 'batman arkham': 'batman arkham asylum', 'captain toad': 'captain toad treasure tracker', 'crisis core': 'crisis core final fantasy vii', 'zero escape': 'nine hours nine persons nine doors' };
  // El de siempre de cada saga, para los archivos que solo dicen la saga y de la que no has jugado nada.
  const EMBLEMA = { 'super mario': 'super mario bros', 'street fighter': 'street fighter ii', 'sonic the hedgehog': 'sonic adventure', 'the king of fighters': 'the king of fighters 2002', uncharted: 'uncharted drake s fortune', 'ace attorney': 'phoenix wright ace attorney',
    'profesor layton': 'el profesor layton y la caja de pandora', halo: 'halo 3', hitman: 'hitman 2 silent assassin', 'sly cooper': 'sly raccoon', 'jak and daxter': 'jak and daxter the precursor legacy', disgaea: 'disgaea hour of darkness',
    oddworld: 'oddworld abe s oddysee', 'ni no kuni': 'ni no kuni wrath of the white witch', darkstalkers: 'darkstalkers the night warriors', 'the walking dead': 'the walking dead a telltale games series', 'splinter cell': 'tom clancy s splinter cell',
    'the elder scrolls': 'the elder scrolls v skyrim', 'dragon age': 'dragon age origins', 'call of duty': 'call of duty 4 modern warfare', 'sakura wars': 'sakura taisen', croc: 'croc legend of the gobbos', 'baldur s gate': 'baldur s gate dark alliance',
    'serious sam': 'serious sam hd', starcraft: 'starcraft 64', shantae: 'shantae and the pirate s curse', kirby: 'kirby s dream land', pokemon: 'pokemon blue version', portal: 'portal 2', minecraft: 'minecraft playstation 3 edition', 'marvel s spider man': 'spider man' };
  const MODERNO = new Set(['journey', 'portal', 'five nights at freddy s']); // en NES hay otros con el mismo título
  const limpio = (t) => norm(String(t || '').replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/^(.*), (the|a|an)\b/i, '$2 $1')).replace(/\bgta\b/, 'grand theft auto');
  const ROM = { 2: 'ii', 3: 'iii', 4: 'iv', 5: 'v', 6: 'vi', 7: 'vii', 8: 'viii', 9: 'ix', 10: 'x', 12: 'xii', 13: 'xiii' };
  let indice = null, deQuien = null;
  const busca = (games, n) => {
    if (deQuien !== games) { deQuien = games; indice = new Map(); for (const g of games) { const k = limpio(g.title); (indice.get(k) || indice.set(k, []).get(k)).push(g); } }
    return indice.get(n) || [];
  };
  // vale(g): cuánto interesa cada copia (jugado, nota…). Devuelve { g, suyo }: suyo = es su juego; si no, es otro de su saga que has jugado.
  window.RelicarioSagas.ficha = (from, games, vale) => {
    const { saga, juego } = window.RelicarioSagas(from), n = limpio(juego || saga), sg = limpio(saga); if (!n) return null;
    const mejor = (l) => l.slice().sort((a, b) => vale(b) - vale(a) || (!!b.cover - !!a.cover) || (a.year || 9999) - (b.year || 9999))[0];
    const rom = n.replace(/ (\d{1,2})$/, (t, x) => (ROM[x] ? ' ' + ROM[x] : t)), nombres = [...new Set([n, OTRO[n], rom].filter(Boolean))];
    for (const x of nombres) if (x !== 'sonic the hedgehog') for (const k of [x, `the ${x}`, sg && `${sg} ${x}`, sg && `the ${sg} ${x}`]) { const l = k ? busca(games, k).filter((g) => !(g.platform === 'nes' && MODERNO.has(x))) : []; if (l.length) return { g: mejor(l), suyo: true }; }
    // El título acaba igual («Phoenix Wright - Ace Attorney») si es de la saga, o sigue con un subtítulo («Ghost Trick - Phantom Detective»).
    busca(games, '');
    const junta = (ok) => { const l = []; for (const [k, gs] of indice) if (ok(k)) l.push(...gs); return l; };
    if (juego && n.length > 5) {
      const l = junta((k) => k.startsWith(n + ' ')).filter((g) => sg || limpio(String(g.title).split(/\s*:\s+|\s+[-–]\s+/)[0]) === n), m = l.length || !sg ? l : junta((k) => k.endsWith(' ' + n) && k.includes(sg));
      if (m.length) return { g: mejor(m), suyo: true };
    }
    // El archivo solo dice la saga: el que has jugado tú y, si no, el de siempre.
    if (!juego) {
      const js = junta((k) => k === sg || k.startsWith(sg + ' ') || k.includes(' ' + sg + ' ') || k.endsWith(' ' + sg)).filter((g) => vale(g) > 0), l = js.length ? js : EMBLEMA[sg] ? busca(games, EMBLEMA[sg]) : [];
      if (l.length) return { g: mejor(l), suyo: false };
    }
    return null;
  };
})();
