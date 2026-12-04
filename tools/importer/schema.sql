-- boxshelf: base de datos local (SQLite)
-- Modelo: una "obra" (work) es el juego abstracto ("Super Mario World").
-- Cada obra tiene "ediciones" (release) por región/variante ("Super Mario World (USA)"),
-- y cada edición puede tener una o más huellas de ROM/disco (rom) para reconocer copias del usuario.
-- Todo dato externo guarda su fuente para poder refrescarlo o sustituirlo.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value TEXT
);

CREATE TABLE IF NOT EXISTS platform (
  id            INTEGER PRIMARY KEY,
  slug          TEXT NOT NULL UNIQUE,        -- 'snes'
  name          TEXT NOT NULL,               -- 'Super Nintendo'
  maker         TEXT,                        -- 'Nintendo'
  libretro_name TEXT,                        -- 'Nintendo - Super Nintendo Entertainment System'
  ss_id         INTEGER,                     -- id de sistema en ScreenScraper
  igdb_id       INTEGER,                     -- id de plataforma en IGDB
  tgdb_id       INTEGER                      -- id de plataforma en TheGamesDB
);

CREATE TABLE IF NOT EXISTS work (
  id            INTEGER PRIMARY KEY,
  platform_id   INTEGER NOT NULL REFERENCES platform(id),
  title         TEXT NOT NULL,               -- título canónico sin etiquetas de región
  sort_title    TEXT NOT NULL,
  year          INTEGER,
  month         INTEGER,                     -- mes y día de salida (libretro), si se saben
  day           INTEGER,
  developer     TEXT,
  publisher     TEXT,
  genre         TEXT,
  franchise     TEXT,
  players       INTEGER,
  rating        REAL,                        -- 0..1 si alguna fuente lo da
  favorite      INTEGER NOT NULL DEFAULT 0,  -- datos del usuario
  owned         INTEGER NOT NULL DEFAULT 0,
  user_notes    TEXT,
  updated_at    TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (platform_id, title)
);

CREATE TABLE IF NOT EXISTS release (
  id            INTEGER PRIMARY KEY,
  work_id       INTEGER NOT NULL REFERENCES work(id) ON DELETE CASCADE,
  platform_id   INTEGER NOT NULL REFERENCES platform(id),
  name          TEXT NOT NULL,               -- nombre No-Intro/Redump sin '(Disc N)', ej. 'Super Mario World (USA)'
  region        TEXT,
  serial        TEXT,                        -- 'SCUS-94163' (discos)
  flags         TEXT,                        -- '(Rev 1) (Beta) ...'
  is_preferred  INTEGER NOT NULL DEFAULT 0,  -- edición que se muestra por defecto
  UNIQUE (platform_id, name)
);

CREATE TABLE IF NOT EXISTS rom (
  id            INTEGER PRIMARY KEY,
  release_id    INTEGER NOT NULL REFERENCES release(id) ON DELETE CASCADE,
  disc          INTEGER,                     -- 1, 2, 3... en juegos multidisco
  file_name     TEXT,
  size          INTEGER,
  crc32         TEXT,
  md5           TEXT,
  sha1          TEXT,
  local_path    TEXT                         -- si el usuario tiene esta copia
);
CREATE INDEX IF NOT EXISTS rom_crc  ON rom(crc32);
CREATE INDEX IF NOT EXISTS rom_sha1 ON rom(sha1);
CREATE UNIQUE INDEX IF NOT EXISTS rom_uniq ON rom(release_id, ifnull(disc,0), ifnull(sha1,''), ifnull(crc32,''));

-- Textos traducibles (sinopsis, etc.), uno por idioma y fuente
CREATE TABLE IF NOT EXISTS work_text (
  work_id   INTEGER NOT NULL REFERENCES work(id) ON DELETE CASCADE,
  kind      TEXT NOT NULL,                   -- 'synopsis'
  lang      TEXT NOT NULL,                   -- 'es', 'en'...
  source    TEXT NOT NULL,                   -- 'screenscraper', 'igdb'...
  text      TEXT NOT NULL,
  PRIMARY KEY (work_id, kind, lang, source)
);

-- Ids en fuentes externas, para refrescar sin volver a buscar por nombre
CREATE TABLE IF NOT EXISTS external_id (
  work_id   INTEGER NOT NULL REFERENCES work(id) ON DELETE CASCADE,
  source    TEXT NOT NULL,
  source_id TEXT NOT NULL,
  match     TEXT,                            -- 'hash', 'name', 'manual'
  PRIMARY KEY (work_id, source)
);

-- Arte y documentos. kind: box_front, box_back, box_3d, cart, disc, logo, screenshot,
-- title_screen, fanart, video, manual
CREATE TABLE IF NOT EXISTS media (
  id          INTEGER PRIMARY KEY,
  work_id     INTEGER NOT NULL REFERENCES work(id) ON DELETE CASCADE,
  release_id  INTEGER REFERENCES release(id) ON DELETE SET NULL,
  kind        TEXT NOT NULL,
  region      TEXT,
  lang        TEXT,
  source      TEXT NOT NULL,
  url         TEXT,                          -- sin credenciales (ScreenScraper las mete en la URL: se añaden al descargar)
  local_path  TEXT,                          -- relativo a la carpeta de la biblioteca
  status      TEXT NOT NULL DEFAULT 'pending', -- pending | ok | missing | error | dup (misma imagen que otra fila de la ficha)
  bytes       INTEGER,
  sha1        TEXT,
  user_pick   INTEGER NOT NULL DEFAULT 0,    -- el usuario la eligió como principal
  UNIQUE (work_id, kind, source, url)
);
CREATE INDEX IF NOT EXISTS media_status ON media(status);
CREATE INDEX IF NOT EXISTS media_release ON media(release_id, kind, source);

-- Búsqueda rápida para el menú
CREATE VIRTUAL TABLE IF NOT EXISTS work_fts USING fts5(title, developer, publisher, genre, content='work', content_rowid='id');
CREATE TRIGGER IF NOT EXISTS work_ai AFTER INSERT ON work BEGIN
  INSERT INTO work_fts(rowid, title, developer, publisher, genre) VALUES (new.id, new.title, new.developer, new.publisher, new.genre);
END;
CREATE TRIGGER IF NOT EXISTS work_au AFTER UPDATE ON work BEGIN
  INSERT INTO work_fts(work_fts, rowid, title, developer, publisher, genre) VALUES ('delete', old.id, old.title, old.developer, old.publisher, old.genre);
  INSERT INTO work_fts(rowid, title, developer, publisher, genre) VALUES (new.id, new.title, new.developer, new.publisher, new.genre);
END;
CREATE TRIGGER IF NOT EXISTS work_ad AFTER DELETE ON work BEGIN
  INSERT INTO work_fts(work_fts, rowid, title, developer, publisher, genre) VALUES ('delete', old.id, old.title, old.developer, old.publisher, old.genre);
END;

-- Bandas sonoras: álbumes oficiales (VGMdb/MusicBrainz) y ripeos de la música del juego (SPC, NSF, VGM...)
CREATE TABLE IF NOT EXISTS soundtrack (
  id            INTEGER PRIMARY KEY,
  work_id       INTEGER NOT NULL REFERENCES work(id) ON DELETE CASCADE,
  kind          TEXT NOT NULL,               -- 'album' (CD/vinilo/digital oficial) | 'rip' (música extraída del juego) | 'local'
  title         TEXT NOT NULL,
  source        TEXT NOT NULL,               -- 'vgmdb', 'musicbrainz', 'local'...
  source_id     TEXT,
  catalog       TEXT,                        -- número de catálogo, ej. 'PSCN-5021'
  release_date  TEXT,
  composers     TEXT,
  cover_path    TEXT,                        -- portada del álbum, relativa a la biblioteca
  local_dir     TEXT,                        -- carpeta con los audios, si los hay
  url           TEXT,                        -- ficha en la fuente
  UNIQUE (work_id, source, source_id)
);

CREATE TABLE IF NOT EXISTS soundtrack_track (
  id            INTEGER PRIMARY KEY,
  soundtrack_id INTEGER NOT NULL REFERENCES soundtrack(id) ON DELETE CASCADE,
  disc          INTEGER NOT NULL DEFAULT 1,
  track         INTEGER,
  title         TEXT NOT NULL,
  duration_s    INTEGER,
  local_path    TEXT,                        -- audio, relativo a la biblioteca o absoluto
  UNIQUE (soundtrack_id, disc, track, title)
);

-- Logos e iconos de consolas
CREATE TABLE IF NOT EXISTS platform_media (
  id          INTEGER PRIMARY KEY,
  platform_id INTEGER NOT NULL REFERENCES platform(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL,                 -- 'icon' (color), 'icon_mono', 'logo'
  source      TEXT NOT NULL,                 -- 'retroarch-assets' (CC BY 4.0), 'igdb', 'screenscraper'
  url         TEXT NOT NULL,
  local_path  TEXT,
  status      TEXT NOT NULL DEFAULT 'pending',
  UNIQUE (platform_id, kind, source)
);

-- Fichas de estudios, editoras y personas (compositores, arreglistas...), enlazadas a juegos y álbumes
CREATE TABLE IF NOT EXISTS entity (
  id          INTEGER PRIMARY KEY,
  kind        TEXT NOT NULL,                 -- 'company' | 'person'
  name        TEXT NOT NULL,
  key         TEXT NOT NULL,                 -- nombre normalizado para no duplicar ('nintendoead')
  country     TEXT,
  description TEXT,
  image_path  TEXT,
  UNIQUE (kind, key)
);

CREATE TABLE IF NOT EXISTS entity_source (   -- ids en cada fuente: igdb company 70, vgmdb artist/77...
  entity_id   INTEGER NOT NULL REFERENCES entity(id) ON DELETE CASCADE,
  source      TEXT NOT NULL,
  source_id   TEXT NOT NULL,
  PRIMARY KEY (source, source_id)
);

CREATE TABLE IF NOT EXISTS credit (
  entity_id     INTEGER NOT NULL REFERENCES entity(id) ON DELETE CASCADE,
  work_id       INTEGER NOT NULL REFERENCES work(id) ON DELETE CASCADE,
  soundtrack_id INTEGER REFERENCES soundtrack(id) ON DELETE CASCADE,
  role          TEXT NOT NULL,               -- developer, publisher, porting, supporting, composer, arranger, performer, lyricist
  source        TEXT NOT NULL,
  UNIQUE (entity_id, work_id, soundtrack_id, role)
);
CREATE INDEX IF NOT EXISTS credit_work ON credit(work_id);
CREATE INDEX IF NOT EXISTS credit_entity ON credit(entity_id);
