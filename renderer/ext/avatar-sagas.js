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
})();
