#!/usr/bin/env python3
"""boxshelf - importador de fichas, arte y manuales (prototipo v0.1).

Solo usa la biblioteca estándar de Python 3.10+, para que luego sea fácil
empaquetarlo dentro del .exe (PyInstaller) o reescribirlo en otro lenguaje.

Fuentes:
  libretro    catálogo base (No-Intro/Redump) + desarrollador, editor, género, año... + carátulas,
              capturas y pantallas de título. Sin clave. Probado.
  screenscraper  sinopsis en español, carátula 3D, logo, vídeo y MANUALES (PDF). Cuenta gratuita
              + credenciales de desarrollador. Escrito según la API v2, sin probar.
  igdb        catálogo de consolas modernas (Switch, PS4/PS5, Xbox One/Series, Wii U) que
              No-Intro/Redump no cubren, + sinopsis y arte. Cuenta de Twitch. Sin probar.
  manuals-dir PDFs que el usuario ya tenga en una carpeta.

Uso rápido:
  python boxshelf_import.py --lib ./biblioteca init
  python boxshelf_import.py --lib ./biblioteca libretro snes
  python boxshelf_import.py --lib ./biblioteca media --limit 50
  python boxshelf_import.py --lib ./biblioteca scan-roms D:/roms/snes snes
  python boxshelf_import.py --lib ./biblioteca stats
"""
from __future__ import annotations

import argparse
import difflib
import hashlib
import json
import os
import re
import sqlite3
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import zlib
from pathlib import Path

USER_AGENT = "boxshelf-importer/0.1"
HERE = Path(__file__).resolve().parent

# slug, nombre, fabricante, nombre libretro, carpeta DAT libretro, id ScreenScraper, id IGDB
# SUPOSICIÓN: los ids de ScreenScraper e IGDB son de memoria; verificar con
# systemesListe.php (ScreenScraper) y el endpoint /platforms (IGDB) antes de la v1.
PLATFORMS = [
    ("nes",    "NES",              "Nintendo",  "Nintendo - Nintendo Entertainment System",  "no-intro", 3,   18),
    ("snes",   "Super Nintendo",   "Nintendo",  "Nintendo - Super Nintendo Entertainment System", "no-intro", 4, 19),
    ("n64",    "Nintendo 64",      "Nintendo",  "Nintendo - Nintendo 64",                    "no-intro", 14,  4),
    ("gc",     "GameCube",         "Nintendo",  "Nintendo - GameCube",                       "redump",   13,  21),
    ("wii",    "Wii",              "Nintendo",  "Nintendo - Wii",                            "redump",   16,  5),
    ("wiiu",   "Wii U",            "Nintendo",  None,                                        None,       18,  41),
    ("switch", "Switch",           "Nintendo",  None,                                        None,       225, 130),
    ("gb",     "Game Boy",         "Nintendo",  "Nintendo - Game Boy",                       "no-intro", 9,   33),
    ("gbc",    "Game Boy Color",   "Nintendo",  "Nintendo - Game Boy Color",                 "no-intro", 10,  22),
    ("gba",    "Game Boy Advance", "Nintendo",  "Nintendo - Game Boy Advance",               "no-intro", 12,  24),
    ("nds",    "Nintendo DS",      "Nintendo",  "Nintendo - Nintendo DS",                    "no-intro", 15,  20),
    ("3ds",    "Nintendo 3DS",     "Nintendo",  "Nintendo - Nintendo 3DS",                   "no-intro", 17,  37),
    ("sms",    "Master System",    "Sega",      "Sega - Master System - Mark III",           "no-intro", 2,   64),
    ("md",     "Mega Drive",       "Sega",      "Sega - Mega Drive - Genesis",               "no-intro", 1,   29),
    ("saturn", "Saturn",           "Sega",      "Sega - Saturn",                             "redump",   22,  32),
    ("dc",     "Dreamcast",        "Sega",      "Sega - Dreamcast",                          "redump",   23,  23),
    ("ps1",    "PlayStation",      "Sony",      "Sony - PlayStation",                        "redump",   57,  7),
    ("ps2",    "PlayStation 2",    "Sony",      "Sony - PlayStation 2",                      "redump",   58,  8),
    ("ps3",    "PlayStation 3",    "Sony",      "Sony - PlayStation 3",                      "redump",   59,  9),
    ("ps4",    "PlayStation 4",    "Sony",      None,                                        None,       None, 48),
    ("ps5",    "PlayStation 5",    "Sony",      None,                                        None,       None, 167),
    ("psp",    "PSP",              "Sony",      "Sony - PlayStation Portable",               "redump",   61,  38),
    ("xbox",   "Xbox",             "Microsoft", "Microsoft - Xbox",                          "redump",   32,  11),
    ("x360",   "Xbox 360",         "Microsoft", "Microsoft - Xbox 360",                      "redump",   33,  12),
    ("xone",   "Xbox One",         "Microsoft", None,                                        None,       None, 49),
    ("xsx",    "Xbox Series X|S",  "Microsoft", None,                                        None,       None, 169),
]

PLATFORM_YEAR = {"nes": 1983, "snes": 1990, "n64": 1996, "gc": 2001, "wii": 2006, "wiiu": 2012, "switch": 2017,
                 "gb": 1989, "gbc": 1998, "gba": 2001, "nds": 2004, "3ds": 2011, "sms": 1985, "md": 1988,
                 "saturn": 1994, "dc": 1998, "ps1": 1994, "ps2": 2000, "ps3": 2006, "ps4": 2013, "ps5": 2020,
                 "psp": 2004, "xbox": 2001, "x360": 2005, "xone": 2013, "xsx": 2020}

LIBRETRO_DB = "https://raw.githubusercontent.com/libretro/libretro-database/master/metadat"
# En el PC de Juanjo también vale https://thumbnails.libretro.com/<plataforma>/<carpeta>/<nombre>.png
LIBRETRO_THUMBS = "https://raw.githubusercontent.com/libretro-thumbnails/{repo}/master/{folder}/{name}.png"
LIBRETRO_META = ["developer", "publisher", "genre", "releaseyear", "releasemonth", "releaseday", "franchise", "maxusers"]
LIBRETRO_FOLDERS = {"box_front": "Named_Boxarts", "screenshot": "Named_Snaps", "title_screen": "Named_Titles",
                    "logo": "Named_Logos"}  # Named_Logos solo existe en algunas consolas
# Iconos de consola de RetroArch (licencia CC BY 4.0: hay que citar a libretro en la app)
RA_ICON = "https://raw.githubusercontent.com/libretro/retroarch-assets/master/xmb/{style}/png/{name}.png"
# Fotos de consola de Evan-Amos en Wikimedia Commons (publicadas como dominio público; confirmar en la ficha).
# Desde el entorno de pruebas Wikimedia no es accesible: se descargan en el PC del usuario.
WIKI_THUMB = "https://upload.wikimedia.org/wikipedia/commons/thumb/{h1}/{h2}/{name}/1280px-{name}"
PLATFORM_PHOTOS = {
    "snes": [("SNES-Mod1-Console-Set.png", "Super Nintendo (modelo americano) · Evan-Amos, Wikimedia Commons, dominio público")],
    "n64": [("Nintendo-64-Console-FL.png", "Nintendo 64 · Evan-Amos, Wikimedia Commons, dominio público")],
}
# Anuncios de época: solo ids de YouTube comprobados en artículos de prensa (Nintendo Life, 2016)
PLATFORM_TRAILERS = {
    "snes": [("https://www.youtube.com/watch?v=FsON9PJRR4g", "Anuncio británico de Nintendo con Rik Mayall"),
             ("https://www.youtube.com/watch?v=ZStIeaCGzqE", "Recopilación de anuncios de Super Nintendo de varios países")],
}


def wiki_thumb(name: str) -> str:
    h = hashlib.md5(name.encode()).hexdigest()
    return WIKI_THUMB.format(h1=h[0], h2=h[:2], name=name)


RA_NAME_EXTRA = {"wiiu": "Nintendo - Wii U", "switch": "Nintendo - Switch", "ps4": "Sony - PlayStation 4",
                 "ps5": "Sony - PlayStation 5", "xone": "Microsoft - Xbox One", "xsx": "Microsoft - Xbox Series X"}

# Preferencia de región al elegir la edición por defecto (Juanjo está en España)
REGION_PREF = ["Spain", "Europe", "World", "USA", "Japan"]

TAG_RE = re.compile(r"\s*[\(\[][^\)\]]*[\)\]]")


# --------------------------------------------------------------------------- utilidades

def http_get(url: str, headers: dict | None = None, data: bytes | None = None, retries: int = 3) -> bytes:
    req = urllib.request.Request(url, data=data, headers={"User-Agent": USER_AGENT, **(headers or {})})
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (404, 400, 401, 403):
                raise
            if attempt == retries - 1:
                raise
        except urllib.error.URLError:
            if attempt == retries - 1:
                raise
        time.sleep(2 ** attempt)
    raise RuntimeError("unreachable")


class Probed:
    """Resultado de http_probe: el archivo existe pero no se ha bajado (solo se sabe su tamaño)."""
    __slots__ = ("size",)

    def __init__(self, size: int):
        self.size = size

    def __len__(self):
        return self.size


def http_probe(url: str):
    """Comprueba que una imagen existe sin descargarla (HEAD). Los archivos pequeños (enlaces simbólicos
    de libretro-thumbnails) sí se descargan para poder seguirlos."""
    req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": USER_AGENT})
    size = 0
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                size = int(r.headers.get("Content-Length") or 0)
            break
        except urllib.error.HTTPError as e:
            if e.code in (404, 400, 401, 403) or attempt == 2:
                raise
        except urllib.error.URLError:
            if attempt == 2:
                raise
        time.sleep(2 ** attempt)
    if size < 300:
        return http_get(url)
    return Probed(size)


def env(*names: str) -> str | None:
    """Primera variable de entorno definida (la app usa SCREENSCRAPER_* e IGDB_*)."""
    return next((os.environ[n] for n in names if os.environ.get(n)), None)


def base_title(name: str) -> str:
    """'Legend of Zelda, The - A Link to the Past (USA) (Rev 1)' -> 'The Legend of Zelda - A Link to the Past'"""
    t = TAG_RE.sub("", name).strip()
    # No-Intro pone el artículo al final: 'Legend of Zelda, The - ...'
    m = re.match(r"^(.*?), (The|A|An|El|La|Los|Las|Le|Les|Der|Die|Das)( - .*)?$", t)
    if m:
        t = f"{m.group(2)} {m.group(1)}{m.group(3) or ''}"
    return t


def sort_title(title: str) -> str:
    return re.sub(r"^(The|A|An|El|La|Los|Las) ", "", title, flags=re.I).lower()


def thumb_name(name: str) -> str:
    """Regla de libretro-thumbnails: estos caracteres se sustituyen por '_'."""
    return re.sub(r'[&*/:`<>?\\|"]', "_", name)


def parse_dat(text: str):
    """Parser mínimo del formato clrmamepro. Devuelve una lista de dicts por bloque game ( ... )."""
    games = []
    for block in re.finditer(r"^game \($(.*?)^\)$", text, re.M | re.S):
        body = block.group(1)
        g: dict = {"roms": []}
        for line in body.splitlines():
            line = line.strip()
            if line.startswith("rom ("):
                rom = dict(re.findall(r'(\w+) ("[^"]*"|\S+)', line[5:-1]))
                g["roms"].append({k: v.strip('"') for k, v in rom.items()})
            else:
                m = re.match(r'(\w+) (?:"(.*)"|(\S+))$', line)
                if m:
                    g[m.group(1)] = m.group(2) if m.group(2) is not None else m.group(3)
        games.append(g)
    return games


# --------------------------------------------------------------------------- base de datos

class Library:
    def __init__(self, root: Path):
        self.root = root
        self.root.mkdir(parents=True, exist_ok=True)
        (self.root / "media").mkdir(exist_ok=True)
        self.db = sqlite3.connect(self.root / "boxshelf.db")
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA foreign_keys = ON")
        self.db.execute("PRAGMA journal_mode = WAL")

    def init(self):
        self.db.executescript((HERE / "schema.sql").read_text(encoding="utf-8"))
        for slug, name, maker, lr, _folder, ss, igdb in PLATFORMS:
            self.db.execute(
                """INSERT INTO platform(slug, name, maker, libretro_name, ss_id, igdb_id) VALUES (?,?,?,?,?,?)
                   ON CONFLICT(slug) DO UPDATE SET name=excluded.name, maker=excluded.maker,
                   libretro_name=excluded.libretro_name, ss_id=excluded.ss_id, igdb_id=excluded.igdb_id""",
                (slug, name, maker, lr, ss, igdb))
        # Migraciones sencillas para bibliotecas creadas con versiones anteriores
        self.db.execute("""DELETE FROM credit WHERE rowid NOT IN (SELECT min(rowid) FROM credit
                           GROUP BY entity_id, work_id, ifnull(soundtrack_id, 0), role)""")  # duplicados antiguos
        cols = {r[1] for r in self.db.execute("PRAGMA table_info(release)")}
        if "languages" not in cols:
            self.db.execute("ALTER TABLE release ADD COLUMN languages TEXT")
        if "title" not in cols:
            self.db.execute("ALTER TABLE release ADD COLUMN title TEXT")
        wcols = {r[1] for r in self.db.execute("PRAGMA table_info(work)")}
        for c in ("month", "day"):  # fecha de salida (para «un día como hoy»)
            if c not in wcols:
                self.db.execute(f"ALTER TABLE work ADD COLUMN {c} INTEGER")
        self.db.execute("INSERT OR REPLACE INTO meta VALUES ('schema_version', '2')")
        self.db.commit()

    def platform(self, slug: str) -> sqlite3.Row:
        row = self.db.execute("SELECT * FROM platform WHERE slug=?", (slug,)).fetchone()
        if not row:
            sys.exit(f"Plataforma desconocida: {slug}. Opciones: {', '.join(p[0] for p in PLATFORMS)}")
        return row

    def upsert_work(self, platform_id: int, title: str, **fields) -> int:
        row = self.db.execute("SELECT id FROM work WHERE platform_id=? AND title=?", (platform_id, title)).fetchone()
        if row:
            wid = row["id"]
        else:
            wid = self.db.execute("INSERT INTO work(platform_id, title, sort_title) VALUES (?,?,?)",
                                  (platform_id, title, sort_title(title))).lastrowid
        fields = {k: v for k, v in fields.items() if v not in (None, "")}
        if fields:
            # Solo rellena huecos: no pisa lo que ya haya (p. ej. ediciones del usuario)
            sets = ", ".join(f"{k}=COALESCE({k}, ?)" for k in fields)
            self.db.execute(f"UPDATE work SET {sets}, updated_at=datetime('now') WHERE id=?", (*fields.values(), wid))
        return wid

    def add_media(self, work_id: int, kind: str, source: str, url: str, release_id=None, region=None, lang=None):
        if release_id is not None and self.db.execute(
                "SELECT 1 FROM media WHERE release_id=? AND kind=? AND source=?", (release_id, kind, source)).fetchone():
            return  # ya está (quizá con la URL corregida al descargar): no duplicar al reimportar
        self.db.execute(
            """INSERT OR IGNORE INTO media(work_id, release_id, kind, region, lang, source, url)
               VALUES (?,?,?,?,?,?,?)""", (work_id, release_id, kind, region, lang, source, url))


# --------------------------------------------------------------------------- versiones (agrupar regiones)

# En Nintendo, el código de producto identifica el juego y la última letra la región:
# NZSE / NZSJ / NZSP = Majora's Mask USA / Japón / Europa. DL-DOL-GALE-USA = GameCube.
NINTENDO_CODE = {"n64", "snes", "gb", "gbc", "gba", "nds", "3ds", "gc", "wii"}


def game_code(serial: str | None) -> str | None:
    if not serial:
        return None
    m = re.search(r"(?:^|-)([A-Z0-9]{3})[A-Z](?:-|$|\d{2}$)", serial)
    return m.group(1) if m else None


def merge_works(lib: Library, keep: int, drop: int):
    """Une dos fichas del mismo juego. Los datos de 'keep' mandan; 'drop' solo rellena huecos."""
    if keep == drop:
        return
    d = lib.db.execute("SELECT * FROM work WHERE id=?", (drop,)).fetchone()
    if not d:
        return
    for col in ("year", "developer", "publisher", "genre", "franchise", "players", "rating", "user_notes"):
        lib.db.execute(f"UPDATE work SET {col}=COALESCE({col}, ?) WHERE id=?", (d[col], keep))
    lib.db.execute("UPDATE work SET favorite=max(favorite, ?), owned=max(owned, ?) WHERE id=?",
                   (d["favorite"], d["owned"], keep))
    for table in ("release", "media", "soundtrack"):
        lib.db.execute(f"UPDATE OR IGNORE {table} SET work_id=? WHERE work_id=?", (keep, drop))
    for table in ("work_text", "external_id", "credit"):
        lib.db.execute(f"UPDATE OR IGNORE {table} SET work_id=? WHERE work_id=?", (keep, drop))
    lib.db.execute("DELETE FROM work WHERE id=?", (drop,))


def group_by_game_code(lib: Library, platform_id: int, slug: str):
    if slug not in NINTENDO_CODE:
        return  # Sony, Sega y Microsoft cambian de código por región: se agrupan con ScreenScraper
    groups: dict[str, set[int]] = {}
    for r in lib.db.execute("SELECT work_id, serial FROM release WHERE platform_id=?", (platform_id,)):
        code = game_code(r["serial"])
        if code:
            groups.setdefault(code, set()).add(r["work_id"])
    merged = 0
    for works in groups.values():
        if len(works) > 1:
            keep = min(works, key=lambda w: _western_rank(lib, w))
            for w in works - {keep}:
                merge_works(lib, keep, w)
                merged += 1
    if merged:
        print(f"  {merged} fichas unidas por código de juego (versiones de otras regiones).")


def _western_rank(lib: Library, work_id: int) -> tuple:
    rows = lib.db.execute("SELECT region FROM release WHERE work_id=?", (work_id,)).fetchall()
    best = min((min((REGION_PREF.index(x) for x in (r[0] or "").split(", ") if x in REGION_PREF),
                    default=len(REGION_PREF)) for r in rows), default=len(REGION_PREF))
    return (best, work_id)


def retitle_works(lib: Library, platform_id: int):
    """El título de la ficha es el de su versión preferida (Majora's Mask, no Mujura no Kamen)."""
    for r in lib.db.execute("""SELECT w.id, w.title, r.name FROM work w JOIN release r ON r.work_id=w.id
                               AND r.is_preferred=1 WHERE w.platform_id=?""", (platform_id,)).fetchall():
        t = base_title(r["name"])
        if t != r["title"] and not lib.db.execute("SELECT 1 FROM work WHERE platform_id=? AND title=?",
                                                  (platform_id, t)).fetchone():
            lib.db.execute("UPDATE work SET title=?, sort_title=? WHERE id=?", (t, sort_title(t), r["id"]))


# --------------------------------------------------------------------------- estudios y personas

COMPANY_SUFFIX = re.compile(r"[,.]?\s+(co\.?,?\s*ltd\.?|ltd\.?|inc\.?|corp(oration)?\.?|llc|gmbh|s\.?a\.?|k\.?k\.?)$", re.I)


def entity_key(name: str, kind: str) -> str:
    n = name.strip()
    if kind == "company":
        n = COMPANY_SUFFIX.sub("", n)
    return re.sub(r"[^a-z0-9\u3040-\u30ff\u4e00-\u9fff]", "", n.lower())


def get_entity(lib: Library, kind: str, name: str, source: str | None = None, source_id: str | None = None) -> int | None:
    name = (name or "").strip()
    if not name:
        return None
    if source and source_id:
        r = lib.db.execute("SELECT entity_id FROM entity_source WHERE source=? AND source_id=?",
                           (source, source_id)).fetchone()
        if r:
            return r[0]
    key = entity_key(name, kind)
    if not key:
        return None
    eid = lib.db.execute("""INSERT INTO entity(kind, name, key) VALUES (?,?,?)
                            ON CONFLICT(kind, key) DO UPDATE SET name=entity.name RETURNING id""",
                         (kind, name, key)).fetchone()[0]
    if source and source_id:
        lib.db.execute("INSERT OR IGNORE INTO entity_source VALUES (?,?,?)", (eid, source, source_id))
    return eid


def add_credit(lib: Library, work_id: int, role: str, source: str, eid: int | None, soundtrack_id: int | None = None):
    if eid and not lib.db.execute(  # el UNIQUE no evita duplicados con soundtrack_id NULL (NULL != NULL)
            "SELECT 1 FROM credit WHERE entity_id=? AND work_id=? AND soundtrack_id IS ? AND role=?",
            (eid, work_id, soundtrack_id, role)).fetchone():
        lib.db.execute("INSERT INTO credit(entity_id, work_id, soundtrack_id, role, source) VALUES (?,?,?,?,?)",
                       (eid, work_id, soundtrack_id, role, source))


def credits_from_fields(lib: Library, platform_id: int | None = None):
    """Convierte los textos 'developer' y 'publisher' de cada ficha en créditos enlazados a estudios.
       libretro separa varios estudios con ' / ' (p. ej. 'Nintendo R&D1 / Intelligent Systems')."""
    q = "SELECT id, developer, publisher FROM work"
    args: tuple = ()
    if platform_id:
        q += " WHERE platform_id=?"
        args = (platform_id,)
    for w in lib.db.execute(q, args).fetchall():
        for role in ("developer", "publisher"):
            for name in re.split(r"\s+/\s+|;\s*", w[role] or ""):
                add_credit(lib, w["id"], role, "fields", get_entity(lib, "company", name))
    lib.db.commit()


# --------------------------------------------------------------------------- libretro

def import_libretro(lib: Library, slug: str):
    p = lib.platform(slug)
    folder = next(x[4] for x in PLATFORMS if x[0] == slug)
    if not p["libretro_name"]:
        sys.exit(f"{p['name']} no está en No-Intro/Redump: usa 'igdb-catalog {slug}'.")
    name_q = urllib.parse.quote(p["libretro_name"])
    print(f"Descargando DAT {folder}/{p['libretro_name']} ...")
    games = parse_dat(http_get(f"{LIBRETRO_DB}/{folder}/{name_q}.dat").decode("utf-8", "replace"))

    # Metadatos extra, indexados por CRC de la ROM (o por nombre si no hay CRC)
    extra: dict[str, dict] = {}
    for field in LIBRETRO_META:
        try:
            data = http_get(f"{LIBRETRO_DB}/{field}/{name_q}.dat").decode("utf-8", "replace")
        except urllib.error.HTTPError:
            continue
        for g in parse_dat(data):
            key = (g["roms"][0].get("crc") if g["roms"] else None) or g.get("comment")
            val = g.get(field) or g.get("users")
            if key and val:
                extra.setdefault(key.upper() if len(key) == 8 else key, {})[field] = val

    repo = p["libretro_name"].replace(" ", "_")
    n_rel = 0
    seen: set[int] = set()
    for g in games:
        name = g.get("name")
        if not name or re.search(r"\((Pirate|Beta|Proto|Demo|Sample|Program|Test Program|Kiosk|Debug)\b|Sampler|Previews|Demo Disc", name):
            continue  # SUPOSICIÓN: fuera piratas, betas y demos del catálogo por defecto
        crc = (g["roms"][0].get("crc", "") if g["roms"] else "").upper()
        ex = extra.get(crc) or extra.get(name) or {}
        title = base_title(name)
        wid = lib.upsert_work(
            p["id"], title,
            developer=ex.get("developer"), publisher=ex.get("publisher"), genre=ex.get("genre"),
            franchise=ex.get("franchise"),
            year=int(ex["releaseyear"]) if ex.get("releaseyear", "").isdigit() else None,
            month=int(ex["releasemonth"]) if ex.get("releasemonth", "").isdigit() and 1 <= int(ex["releasemonth"]) <= 12 else None,
            day=int(ex["releaseday"]) if ex.get("releaseday", "").isdigit() and 1 <= int(ex["releaseday"]) <= 31 else None,
            players=int(ex["maxusers"]) if ex.get("maxusers", "").isdigit() else None)
        disc_m = re.search(r" \(Disc (\d+)\)", name)
        rel_name = name.replace(disc_m.group(0), "") if disc_m else name
        flags = " ".join(re.findall(r"\([^\)]*\)", rel_name)[1:]) or None
        # Si la edición ya existía se respeta su juego (puede haberse agrupado con otras regiones)
        rid, wid = lib.db.execute(
            """INSERT INTO release(work_id, platform_id, name, title, region, languages, serial, flags)
               VALUES (?,?,?,?,?,?,?,?)
               ON CONFLICT(platform_id, name) DO UPDATE SET title=excluded.title,
               languages=COALESCE(excluded.languages, release.languages),
               serial=COALESCE(release.serial, excluded.serial) RETURNING id, work_id""",
            (wid, p["id"], rel_name, title, g.get("region"), g.get("language"), g.get("serial"), flags)).fetchone()
        if rid not in seen:
            seen.add(rid)
            n_rel += 1
            for kind, f in LIBRETRO_FOLDERS.items():
                url = LIBRETRO_THUMBS.format(repo=repo, folder=f, name=urllib.parse.quote(thumb_name(rel_name)))
                lib.add_media(wid, kind, "libretro", url, release_id=rid, region=g.get("region"))
        for r in g["roms"]:
            lib.db.execute("""INSERT OR IGNORE INTO rom(release_id, disc, file_name, size, crc32, md5, sha1)
                              VALUES (?,?,?,?,?,?,?)""",
                           (rid, int(disc_m.group(1)) if disc_m else None, r.get("name"),
                            int(r["size"]) if r.get("size", "").isdigit() else None,
                            r.get("crc", "").upper() or None, r.get("md5", "").upper() or None,
                            r.get("sha1", "").upper() or None))
    group_by_game_code(lib, p["id"], slug)
    pick_preferred_releases(lib, p["id"])
    retitle_works(lib, p["id"])
    credits_from_fields(lib, p["id"])
    # Obras que se han quedado sin ediciones (renombradas en el DAT) se borran si no tienen datos del usuario
    lib.db.execute("""DELETE FROM work WHERE platform_id=? AND favorite=0 AND owned=0 AND user_notes IS NULL
                      AND id NOT IN (SELECT work_id FROM release)
                      AND id NOT IN (SELECT work_id FROM external_id WHERE source='igdb')""", (p["id"],))
    lib.db.commit()
    n_work = lib.db.execute("SELECT count(*) FROM work WHERE platform_id=?", (p["id"],)).fetchone()[0]
    print(f"{p['name']}: {n_work} juegos, {n_rel} ediciones importadas.")


def pick_preferred_releases(lib: Library, platform_id: int):
    rows = lib.db.execute("""SELECT r.id, r.work_id, r.region, r.flags FROM release r JOIN work w ON w.id=r.work_id
                             WHERE w.platform_id=?""", (platform_id,)).fetchall()
    best: dict[int, tuple] = {}
    for r in rows:
        regions = (r["region"] or "").split(", ")
        rank = min((REGION_PREF.index(x) for x in regions if x in REGION_PREF), default=len(REGION_PREF))
        score = (rank, 1 if r["flags"] else 0, r["id"])
        if r["work_id"] not in best or score < best[r["work_id"]]:
            best[r["work_id"]] = score
    lib.db.execute("UPDATE release SET is_preferred=0 WHERE work_id IN (SELECT id FROM work WHERE platform_id=?)",
                   (platform_id,))
    lib.db.executemany("UPDATE release SET is_preferred=1 WHERE id=?", [(s[2],) for s in best.values()])


# --------------------------------------------------------------------------- descarga de media

def libretro_variants(url: str) -> list[str]:
    """libretro-thumbnails a veces usa nombres No-Intro antiguos: sin '(En)' o sin las etiquetas finales.
       'Rockman World (Japan) (En).png' -> 'Rockman World (Japan).png'."""
    base, fname = url.rsplit("/", 1)
    name = urllib.parse.unquote(fname)[:-4]
    out = []
    no_lang = re.sub(r" \((?:[A-Z][a-z])(?:,[A-Z][a-z])*\)", "", name)
    if no_lang != name:
        out.append(no_lang)
    region_only = re.match(r"^(.*?\([^)]*\))", name)
    if region_only and region_only.group(1) not in (name, no_lang):
        out.append(region_only.group(1))
    return [f"{base}/{urllib.parse.quote(v)}.png" for v in out]


def relink_libretro(lib: Library, platforms: list[str] | None, workers: int = 16):
    """Corrige URLs guardadas que apuntan a un enlace simbólico de libretro-thumbnails (archivo de texto
    con el nombre del destino) para que apunten a la imagen real. Solo hace HEAD salvo en los enlaces."""
    q = """SELECT m.id, m.url FROM media m JOIN work w ON w.id=m.work_id JOIN platform p ON p.id=w.platform_id
           WHERE m.source='libretro' AND m.status='ok' AND m.url IS NOT NULL"""
    args: list = []
    if platforms:
        q += f" AND p.slug IN ({','.join('?' * len(platforms))})"
        args += platforms
    rows = lib.db.execute(q, args).fetchall()

    def resolve(url):
        for _ in range(4):  # un enlace puede apuntar a otro enlace (hasta 3 saltos)
            data = http_probe(url)
            if isinstance(data, Probed) or not data.rstrip().endswith(b".png"):
                return url
            url = url.rsplit("/", 1)[0] + "/" + urllib.parse.quote(data.decode("utf-8", "replace").strip())
        raise ValueError("demasiados saltos")

    def check(r):
        """Devuelve (id, url nueva o None, error, ya no existe)."""
        try:
            try:
                url = resolve(r["url"])
            except urllib.error.HTTPError as e:
                if e.code != 404:
                    raise
                for alt in libretro_variants(r["url"]):  # nombres antiguos de libretro-thumbnails
                    try:
                        url = resolve(alt)
                        break
                    except urllib.error.HTTPError as e2:
                        if e2.code != 404:
                            raise  # error temporal: no se marca como desaparecida
                        continue
                else:
                    return r["id"], None, None, True
            return r["id"], (url if url != r["url"] else None), None, False
        except Exception as e:
            return r["id"], None, str(e), False

    from concurrent.futures import ThreadPoolExecutor
    fixed = failed = missing = 0
    with ThreadPoolExecutor(max_workers=max(1, workers)) as pool:
        for i, (mid, new, err, gone) in enumerate(pool.map(check, rows), 1):
            if gone:
                row = lib.db.execute("SELECT local_path FROM media WHERE id=?", (mid,)).fetchone()
                if row["local_path"] and (lib.root / row["local_path"]).exists():
                    # la copia local sigue valiendo para esta biblioteca; solo se olvida la URL muerta
                    lib.db.execute("UPDATE media SET url=NULL WHERE id=? AND status='ok'", (mid,))
                else:
                    lib.db.execute("UPDATE media SET status='missing' WHERE id=? AND status='ok'", (mid,))
                missing += 1
            if err:
                failed += 1
                if failed <= 20:
                    print(f"  sin comprobar (media {mid}): {err}", flush=True)
            if new:
                if not lib.db.execute("UPDATE OR IGNORE media SET url=? WHERE id=?", (new, mid)).rowcount:
                    # la misma imagen ya está en la ficha (otra región enlaza a ella): se marca para no repetirla
                    lib.db.execute("UPDATE media SET status='dup' WHERE id=?", (mid,))
                fixed += 1
            if i % 2000 == 0:
                lib.db.commit()
                print(f"  {i}/{len(rows)}... {fixed} corregidas", flush=True)
    lib.db.commit()
    print(f"Enlaces de libretro: {fixed} URLs corregidas y {missing} que ya no existen, de {len(rows)};"
          f" {failed} no se pudieron comprobar.")
    return failed


# Carátulas de consolas que libretro-thumbnails apenas cubre (repositorios públicos de GitHub, sin clave)
PS3_COVERS = "https://raw.githubusercontent.com/aldostools/Resources/main/COV/{serial}.JPG"  # webMAN MOD
X360_DB = "https://raw.githubusercontent.com/xenia-manager/x360db/main/games.json"
X360_ART = "https://raw.githubusercontent.com/xenia-manager/x360db/main/titles/{tid}/artwork/{kind}.jpg"


def x360_title_id(serial: str) -> str | None:
    """Serie de Redump 'AV-2079' -> Title ID '4156081F' (2 letras en ASCII + número en hexadecimal)."""
    m = re.match(r"^([A-Z0-9]{2})-?(\d{4})", serial.strip())
    return "%02X%02X%04X" % (ord(m[1][0]), ord(m[1][1]), int(m[2])) if m else None


def extra_covers(lib: Library, slugs: list[str]):
    """Añade carátulas de PS3 (por número de serie) y Xbox 360 (por Title ID) como media pendiente de comprobar."""
    added = 0
    if "ps3" in slugs:
        p = lib.platform("ps3")
        for r in lib.db.execute("SELECT id, work_id, serial, region FROM release WHERE platform_id=? AND serial IS NOT NULL",
                                (p["id"],)).fetchall():
            for ser in re.split(r"[,;\s]+", r["serial"]):
                ser = ser.replace("-", "").upper()
                if re.match(r"^[A-Z]{4}\d{5}$", ser):
                    lib.add_media(r["work_id"], "box_front", "aldostools", PS3_COVERS.format(serial=ser), r["id"], r["region"])
                    added += 1
                    break
        lib.db.commit()
    if "x360" in slugs:
        try:
            known = {g["id"] for g in json.loads(http_get(X360_DB))}
        except (urllib.error.URLError, ValueError) as e:
            print(f"Sin índice de x360db ({e}); se deja Xbox 360 para la próxima vez.")
            known = set()
        p = lib.platform("x360")
        for r in lib.db.execute("SELECT id, work_id, serial, region FROM release WHERE platform_id=? AND serial IS NOT NULL",
                                (p["id"],)).fetchall():
            tid = next((t for t in map(x360_title_id, re.split(r"[,;]+", r["serial"])) if t in known), None)
            if tid:
                for kind, art in (("box_front", "boxart"), ("fanart", "background"), ("banner", "banner")):
                    lib.add_media(r["work_id"], kind, "x360db", X360_ART.format(tid=tid, kind=art), r["id"], r["region"])
                added += 1
    lib.db.commit()
    print(f"Carátulas extra: {added} ediciones con fuente nueva (pendientes de comprobar).")


def download_media(lib: Library, limit: int, only_preferred: bool, kinds: list[str] | None, delay: float,
                   workers: int = 1, platforms: list[str] | None = None, verify_only: bool = False,
                   retry_errors: bool = False):
    """verify_only: solo comprueba que cada imagen existe y guarda su URL final (para catálogos que
    la app descarga bajo demanda); no escribe archivos."""
    get = http_probe if verify_only else http_get
    statuses = "'pending','error'" if retry_errors else "'pending'"
    q = f"""SELECT m.*, p.slug FROM media m JOIN work w ON w.id=m.work_id JOIN platform p ON p.id=w.platform_id
           LEFT JOIN release r ON r.id=m.release_id WHERE m.status IN ({statuses})"""
    args: list = []
    if only_preferred:
        q += " AND (m.release_id IS NULL OR r.is_preferred=1)"
    if kinds:
        q += f" AND m.kind IN ({','.join('?' * len(kinds))})"
        args += kinds
    if platforms:
        q += f" AND p.slug IN ({','.join('?' * len(platforms))})"
        args += platforms
    q += " ORDER BY w.sort_title LIMIT ?"
    args.append(limit)
    rows = lib.db.execute(q, args).fetchall()
    ss = ScreenScraper.from_env() if any(m["source"] == "screenscraper" for m in rows) else None

    def fetch(m):
        """Descarga en un hilo; devuelve (id, estado, ruta, bytes). La BD solo se toca en el hilo principal."""
        url = ss.sign(m["url"]) if m["source"] == "screenscraper" else m["url"]
        ext = Path(urllib.parse.urlparse(m["url"]).path).suffix or (".pdf" if m["kind"] == "manual" else ".png")
        if len(ext) > 5 or not re.match(r"^\.\w+$", ext):
            ext = ".pdf" if m["kind"] == "manual" else ".png"
        rel = Path("media") / m["slug"] / m["kind"] / f"{m['work_id']}_{m['id']}{ext}"
        try:
            try:
                data = get(url)
            except urllib.error.HTTPError as e:
                if e.code != 404 or m["source"] != "libretro":
                    raise
                data = None
                for alt in libretro_variants(url):  # nombres antiguos de libretro-thumbnails
                    try:
                        data = get(alt)
                        url = alt
                        break
                    except urllib.error.HTTPError:
                        continue
                if data is None:
                    raise
            if m["source"] == "libretro":
                # libretro-thumbnails usa enlaces simbólicos (a veces encadenados): el archivo contiene el
                # nombre del destino. Se guarda la URL del destino, que es la que la app tiene que descargar.
                for _ in range(3):
                    if isinstance(data, Probed) or len(data) >= 300 or not data.rstrip().endswith(b".png"):
                        break
                    url = url.rsplit("/", 1)[0] + "/" + urllib.parse.quote(data.decode("utf-8", "replace").strip())
                    data = get(url)
            if len(data) < 100:  # ScreenScraper devuelve textos cortos tipo 'NOMEDIA'
                return m["id"], "missing", None, None, None
            if not verify_only:
                (lib.root / rel).parent.mkdir(parents=True, exist_ok=True)
                (lib.root / rel).write_bytes(data)
            time.sleep(delay)
            return m["id"], "ok", rel.as_posix(), data, (url if m["source"] == "libretro" else m["url"])
        except urllib.error.HTTPError as e:
            return m["id"], "missing" if e.code == 404 else "error", None, None, None
        except Exception:
            return m["id"], "error", None, None, None

    from concurrent.futures import ThreadPoolExecutor
    ok = miss = err = 0
    with ThreadPoolExecutor(max_workers=max(1, workers)) as pool:
        for i, (mid, status, relp, data, final_url) in enumerate(pool.map(fetch, rows), 1):
            if status == "ok" and final_url and not lib.db.execute(
                    "UPDATE OR IGNORE media SET url=? WHERE id=?", (final_url, mid)).rowcount:
                # la misma imagen ya está en la ficha (otra región enlaza a ella): se marca para no repetirla
                lib.db.execute("UPDATE media SET status='dup' WHERE id=?", (mid,))
            elif status == "ok":
                lib.db.execute("UPDATE media SET status='ok', local_path=?, bytes=?, sha1=? WHERE id=?",
                               (relp, len(data), None if verify_only else hashlib.sha1(data).hexdigest(), mid))
                ok += 1
            else:
                lib.db.execute("UPDATE media SET status=? WHERE id=?", (status, mid))
                miss += status == "missing"
                err += status == "error"
            if i % 200 == 0:
                lib.db.commit()
                print(f"  {i}/{len(rows)}...", flush=True)
    lib.db.commit()
    print(f"Media: {ok} descargadas, {miss} no existen en la fuente, {err} errores (de {len(rows)}).")


# --------------------------------------------------------------------------- ScreenScraper (sin probar)

class ScreenScraper:
    """API v2 de ScreenScraper. Requiere:
       BOXSHELF_SS_DEVID / BOXSHELF_SS_DEVPASSWORD  -> credenciales de desarrollador (se piden en su foro)
       BOXSHELF_SS_USER  / BOXSHELF_SS_PASSWORD     -> cuenta gratuita del usuario (cuota ~20.000 peticiones/día)
    """
    BASE = "https://api.screenscraper.fr/api2/"
    MEDIA_MAP = {  # tipo ScreenScraper -> kind boxshelf
        "box-2D": "box_front", "box-2D-back": "box_back", "box-2D-side": "box_spine", "box-3D": "box_3d",
        "box-texture": "box_full", "wheel": "logo", "wheel-hd": "logo", "ss": "screenshot",
        "sstitle": "title_screen", "fanart": "fanart", "support-2D": "media", "support-texture": "media_scan",
        "screenmarquee": "marquee", "flyer": "flyer", "video-normalized": "video", "manuel": "manual",
        "maps": "map",
    }
    LANG_PREF = ["es", "en"]
    REGION_PREF = ["sp", "eu", "wor", "us", "jp", "ss"]

    def __init__(self, devid, devpassword, user, password):
        self.auth = {"devid": devid, "devpassword": devpassword, "softname": "boxshelf",
                     "ssid": user or "", "sspassword": password or ""}

    @classmethod
    def from_env(cls):
        devid = env("BOXSHELF_SS_DEVID", "SCREENSCRAPER_DEVID")
        if not devid:
            sys.exit("Faltan credenciales de ScreenScraper (BOXSHELF_SS_DEVID, ...).")
        return cls(devid, env("BOXSHELF_SS_DEVPASSWORD", "SCREENSCRAPER_DEVPASSWORD"),
                   env("BOXSHELF_SS_USER", "SCREENSCRAPER_USER"), env("BOXSHELF_SS_PASSWORD", "SCREENSCRAPER_PASSWORD"))

    def sign(self, url: str) -> str:
        """Las URLs de media llevan credenciales: en la BD se guardan sin ellas y se firman al descargar."""
        sep = "&" if "?" in url else "?"
        return url + sep + urllib.parse.urlencode(self.auth)

    def game_info(self, system_id: int, rom: sqlite3.Row | None, name: str) -> dict | None:
        params = {"output": "json", "systemeid": system_id, "romtype": "rom", "romnom": name}
        if rom is not None:
            params.update({k: v for k, v in {"crc": rom["crc32"], "md5": rom["md5"], "sha1": rom["sha1"],
                                             "romtaille": rom["size"], "romnom": rom["file_name"]}.items() if v})
        url = self.BASE + "jeuInfos.php?" + urllib.parse.urlencode({**self.auth, **params})
        try:
            return json.loads(http_get(url))["response"]["jeu"]
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            raise

    def pick(self, items: list[dict], key: str, prefs: list[str]):
        items = items or []
        for p in prefs:
            for it in items:
                if it.get(key) == p:
                    return it
        return items[0] if items else None


def enrich_screenscraper(lib: Library, slug: str, limit: int, delay: float):
    ss = ScreenScraper.from_env()
    p = lib.platform(slug)
    if not p["ss_id"]:
        sys.exit(f"{p['name']} no tiene id de ScreenScraper.")
    works = lib.db.execute(
        """SELECT w.id, w.title, r.name AS rname, r.id AS rid FROM work w
           JOIN release r ON r.work_id=w.id AND r.is_preferred=1
           WHERE w.platform_id=? AND w.id NOT IN (SELECT work_id FROM external_id WHERE source='screenscraper')
           ORDER BY w.sort_title LIMIT ?""", (p["id"], limit)).fetchall()
    for w in works:
        rom = lib.db.execute("SELECT * FROM rom WHERE release_id=? ORDER BY disc LIMIT 1", (w["rid"],)).fetchone()
        jeu = ss.game_info(p["ss_id"], rom, w["rname"])
        time.sleep(delay)
        if not jeu:
            print(f"  sin resultado: {w['title']}")
            continue
        other = lib.db.execute("""SELECT e.work_id FROM external_id e JOIN work x ON x.id=e.work_id
                                  WHERE e.source='screenscraper' AND e.source_id=? AND x.platform_id=?
                                  AND e.work_id<>?""", (str(jeu["id"]), p["id"], w["id"])).fetchone()
        if other:  # mismo juego en otra región (p. ej. versión japonesa de un juego de PlayStation)
            keep = min((other[0], w["id"]), key=lambda x: _western_rank(lib, x))
            merge_works(lib, keep, w["id"] if keep == other[0] else other[0])
            pick_preferred_releases(lib, p["id"])
            lib.db.commit()
            print(f"  unido a otra región: {w['title']}")
            continue
        lib.db.execute("INSERT OR REPLACE INTO external_id VALUES (?,?,?,?)",
                       (w["id"], "screenscraper", str(jeu["id"]), "hash" if rom else "name"))
        for syn in jeu.get("synopsis", []):
            if syn.get("langue") in ("es", "en"):
                lib.db.execute("INSERT OR REPLACE INTO work_text VALUES (?,?,?,?,?)",
                               (w["id"], "synopsis", syn["langue"], "screenscraper", syn["text"]))
        lib.upsert_work(p["id"], w["title"],
                        developer=(jeu.get("developpeur") or {}).get("text"),
                        publisher=(jeu.get("editeur") or {}).get("text"),
                        players=int(jeu["joueurs"]["text"]) if str((jeu.get("joueurs") or {}).get("text", "")).isdigit() else None)
        by_type: dict[str, list] = {}
        for m in jeu.get("medias", []):
            by_type.setdefault(m.get("type"), []).append(m)
        # Modo archivo: se guardan TODAS las variantes (cada región), no solo la mejor
        for ss_type, kind in ScreenScraper.MEDIA_MAP.items():
            for m in by_type.get(ss_type, []):
                u = urllib.parse.urlparse(m["url"])  # sin credenciales en la BD
                qs = {k: v for k, v in urllib.parse.parse_qsl(u.query)
                      if k not in ("devid", "devpassword", "ssid", "sspassword", "softname")}
                clean = u._replace(query=urllib.parse.urlencode(qs)).geturl()
                lib.add_media(w["id"], kind, "screenscraper", clean, region=m.get("region"))
        lib.db.commit()
        print(f"  ok: {w['title']}")


# --------------------------------------------------------------------------- IGDB (sin probar)

class IGDB:
    """Requiere BOXSHELF_IGDB_CLIENT_ID y BOXSHELF_IGDB_CLIENT_SECRET (app de Twitch, 2FA obligatorio).
       Límite: 4 peticiones/segundo."""
    IMG = "https://images.igdb.com/igdb/image/upload/{size}/{id}.jpg"
    FIELDS = ("name, summary, first_release_date, total_rating, cover.image_id, screenshots.image_id, "
              "artworks.image_id, genres.name, franchises.name, involved_companies.company.name, "
              "involved_companies.company.id, involved_companies.company.country, involved_companies.developer, "
              "involved_companies.publisher, involved_companies.porting, involved_companies.supporting, game_modes.name, videos.video_id, videos.name")

    def __init__(self):
        cid = env("BOXSHELF_IGDB_CLIENT_ID", "IGDB_CLIENT_ID")
        secret = env("BOXSHELF_IGDB_CLIENT_SECRET", "IGDB_CLIENT_SECRET")
        if not cid:
            sys.exit("Faltan BOXSHELF_IGDB_CLIENT_ID / BOXSHELF_IGDB_CLIENT_SECRET.")
        tok = json.loads(http_get("https://id.twitch.tv/oauth2/token?" + urllib.parse.urlencode(
            {"client_id": cid, "client_secret": secret, "grant_type": "client_credentials"}), data=b""))
        self.headers = {"Client-ID": cid, "Authorization": f"Bearer {tok['access_token']}"}

    def query(self, endpoint: str, body: str) -> list:
        time.sleep(0.26)
        return json.loads(http_get(f"https://api.igdb.com/v4/{endpoint}", self.headers, body.encode()))


def _store_igdb_game(lib: Library, platform_id: int, g: dict, wid: int | None = None):
    devs = [c["company"]["name"] for c in g.get("involved_companies", []) if c.get("developer")]
    pubs = [c["company"]["name"] for c in g.get("involved_companies", []) if c.get("publisher")]
    year = time.gmtime(g["first_release_date"]).tm_year if g.get("first_release_date") else None
    title = g["name"]
    if wid is not None:
        title = lib.db.execute("SELECT title FROM work WHERE id=?", (wid,)).fetchone()[0]
    wid = lib.upsert_work(platform_id, title, year=year, developer=" / ".join(devs[:3]) or None,
                          publisher=" / ".join(pubs[:3]) or None,
                          genre=", ".join(x["name"] for x in g.get("genres", [])[:2]) or None,
                          franchise=(g.get("franchises") or [{}])[0].get("name"),
                          rating=round(g["total_rating"] / 100, 3) if g.get("total_rating") else None)
    lib.db.execute("INSERT OR REPLACE INTO external_id VALUES (?,?,?,?)", (wid, "igdb", str(g["id"]), "name"))
    for ic in g.get("involved_companies", []):
        comp = ic.get("company") or {}
        eid = get_entity(lib, "company", comp.get("name"), "igdb", str(comp.get("id")) if comp.get("id") else None)
        for role in ("developer", "publisher", "porting", "supporting"):
            if ic.get(role):
                add_credit(lib, wid, role, "igdb", eid)
    if g.get("summary"):
        lib.db.execute("INSERT OR REPLACE INTO work_text VALUES (?,?,?,?,?)",
                       (wid, "synopsis", "en", "igdb", g["summary"]))
    if g.get("cover"):
        lib.add_media(wid, "box_front", "igdb", IGDB.IMG.format(size="t_cover_big_2x", id=g["cover"]["image_id"]))
    for s in g.get("screenshots", []):
        lib.add_media(wid, "screenshot", "igdb", IGDB.IMG.format(size="t_1080p", id=s["image_id"]))
    for v in g.get("videos", []):
        # Tráilers de YouTube: se guarda el enlace, no el vídeo (descargar de YouTube va contra sus condiciones)
        lib.db.execute("""INSERT OR IGNORE INTO media(work_id, kind, lang, source, url, status)
                          VALUES (?,?,?,?,?,'link')""",
                       (wid, "trailer", v.get("name"), "igdb", f"https://www.youtube.com/watch?v={v['video_id']}"))
    for a in g.get("artworks", []):
        lib.add_media(wid, "artwork", "igdb", IGDB.IMG.format(size="t_1080p", id=a["image_id"]))


def igdb_catalog(lib: Library, slug: str, max_games: int):
    """Catálogo completo de una plataforma desde IGDB (para consolas sin DAT: Switch, PS4, PS5...)."""
    p = lib.platform(slug)
    api = IGDB()
    offset = 0
    while offset < max_games:
        # category 0 = juego principal (excluye DLC, expansiones, bundles). SUPOSICIÓN: revisar
        # si IGDB ha renombrado 'category' a 'game_type' en la versión actual de la API.
        batch = api.query("games", f"fields {IGDB.FIELDS}; where platforms = ({p['igdb_id']}) & category = 0; "
                                   f"sort id asc; limit 500; offset {offset};")
        if not batch:
            break
        for g in batch:
            _store_igdb_game(lib, p["id"], g)
        lib.db.commit()
        offset += len(batch)
        print(f"  {offset} juegos...")
    print(f"{p['name']}: catálogo IGDB importado.")


def enrich_igdb(lib: Library, slug: str, limit: int):
    p = lib.platform(slug)
    api = IGDB()
    works = lib.db.execute("""SELECT id, title FROM work WHERE platform_id=? AND id NOT IN
                              (SELECT work_id FROM external_id WHERE source='igdb') ORDER BY sort_title LIMIT ?""",
                           (p["id"], limit)).fetchall()
    for w in works:
        safe = w["title"].replace('"', '\\"')
        res = api.query("games", f'search "{safe}"; fields {IGDB.FIELDS}; where platforms = ({p["igdb_id"]}); limit 5;')
        norm = lambda s: re.sub(r"[^a-z0-9]", "", s.lower())
        scored = sorted(((difflib.SequenceMatcher(None, norm(w["title"]), norm(g["name"])).ratio(), g) for g in res),
                        key=lambda x: -x[0])
        if scored and scored[0][0] >= 0.85:  # SUPOSICIÓN: umbral a ajustar; por debajo se deja para revisión manual
            _store_igdb_game(lib, p["id"], scored[0][1], wid=w["id"])
            print(f"  ok: {w['title']} -> {scored[0][1]['name']}")
        else:
            print(f"  dudoso, sin asignar: {w['title']}")
        lib.db.commit()


# --------------------------------------------------------------------------- archivos locales

def crc32_file(path: Path) -> tuple[str, str]:
    crc, sha = 0, hashlib.sha1()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            crc = zlib.crc32(chunk, crc)
            sha.update(chunk)
    return f"{crc & 0xFFFFFFFF:08X}", sha.hexdigest().upper()


def scan_roms(lib: Library, folder: Path, slug: str):
    """Marca como 'en propiedad' los juegos cuyos archivos coinciden por CRC/SHA1 (zip sin descomprimir: CRC del zip interno)."""
    import zipfile
    p = lib.platform(slug)
    found = 0
    for path in folder.rglob("*"):
        if not path.is_file():
            continue
        crcs = []
        if path.suffix.lower() == ".zip":
            with zipfile.ZipFile(path) as z:
                crcs = [(f"{i.CRC:08X}", None) for i in z.infolist()]
        elif path.stat().st_size < 1 << 30:
            crcs = [crc32_file(path)]
        for crc, sha in crcs:
            row = lib.db.execute("""SELECT rom.id, r.work_id FROM rom JOIN release r ON r.id=rom.release_id
                                    JOIN work w ON w.id=r.work_id WHERE w.platform_id=? AND (rom.crc32=? OR rom.sha1=?)""",
                                 (p["id"], crc, sha)).fetchone()
            if row:
                lib.db.execute("UPDATE rom SET local_path=? WHERE id=?", (str(path), row["id"]))
                lib.db.execute("UPDATE work SET owned=1 WHERE id=?", (row["work_id"],))
                found += 1
                break
    lib.db.commit()
    print(f"{found} archivos reconocidos en {folder}.")


def import_manuals_dir(lib: Library, folder: Path, slug: str):
    """Asocia PDFs de una carpeta por nombre de archivo (mismo título, sin etiquetas)."""
    p = lib.platform(slug)
    titles = {base_title(r["title"]).lower(): r["id"] for r in
              lib.db.execute("SELECT id, title FROM work WHERE platform_id=?", (p["id"],))}
    n = 0
    for pdf in folder.rglob("*.pdf"):
        wid = titles.get(base_title(pdf.stem).lower())
        if wid:
            lib.db.execute("""INSERT OR IGNORE INTO media(work_id, kind, source, url, local_path, status)
                              VALUES (?,?,?,?,?,'ok')""", (wid, "manual", "local", pdf.resolve().as_uri(), str(pdf.resolve())))
            n += 1
    lib.db.commit()
    print(f"{n} manuales asociados.")


def stats(lib: Library):
    for r in lib.db.execute("""SELECT p.name, count(DISTINCT w.id) juegos, count(DISTINCT r.id) ediciones,
                                      sum(w.developer IS NOT NULL) / 1.0 / count(*) AS x
                               FROM work w JOIN platform p ON p.id=w.platform_id JOIN release r ON r.work_id=w.id
                               GROUP BY p.id"""):
        print(f"{r['name']}: {r['juegos']} juegos, {r['ediciones']} ediciones")
    for r in lib.db.execute("""SELECT p.name, count(*) n FROM work w JOIN platform p ON p.id=w.platform_id
                               WHERE w.id NOT IN (SELECT work_id FROM release) GROUP BY p.id"""):
        print(f"{r['name']}: {r['n']} juegos sin edición física conocida (solo IGDB)")
    for r in lib.db.execute("SELECT kind, status, count(*) n FROM media GROUP BY kind, status ORDER BY kind"):
        print(f"  media {r['kind']:<13} {r['status']:<8} {r['n']}")


# --------------------------------------------------------------------------- bandas sonoras

AUDIO_EXT = {".mp3", ".ogg", ".flac", ".m4a", ".opus", ".wav",
             # formatos de ripeo de consola: necesitan un reproductor tipo game-music-emu en la app
             ".spc", ".nsf", ".nsfe", ".gbs", ".vgm", ".vgz", ".psf", ".minipsf", ".psf2", ".minipsf2",
             ".usf", ".miniusf", ".gsf", ".minigsf", ".2sf", ".mini2sf", ".ssf", ".minissf", ".dsf", ".minidsf"}


def _track_no(name: str) -> int | None:
    m = re.match(r"^\s*(?:\d-)?(\d{1,3})\b", name)
    return int(m.group(1)) if m else None


def import_music_dir(lib: Library, folder: Path, slug: str):
    """Asocia carpetas de música a juegos por nombre: <carpeta>/<Título del juego>/*.mp3|*.spc|...
       Sirve para bandas sonoras que el usuario ya tenga (CD ripeados, packs SPC/NSF/VGM descomprimidos...)."""
    p = lib.platform(slug)
    titles = {norm_title(r["title"]): r["id"] for r in
              lib.db.execute("SELECT id, title FROM work WHERE platform_id=?", (p["id"],))}
    n_alb = n_trk = 0
    for d in sorted(x for x in folder.iterdir() if x.is_dir()):
        wid = titles.get(norm_title(base_title(d.name)))
        files = sorted(f for f in d.rglob("*") if f.suffix.lower() in AUDIO_EXT)
        if not wid or not files:
            continue
        kind = "rip" if files[0].suffix.lower() not in {".mp3", ".ogg", ".flac", ".m4a", ".opus", ".wav"} else "local"
        sid = lib.db.execute(
            """INSERT INTO soundtrack(work_id, kind, title, source, source_id, local_dir) VALUES (?,?,?,?,?,?)
               ON CONFLICT(work_id, source, source_id) DO UPDATE SET local_dir=excluded.local_dir RETURNING id""",
            (wid, kind, d.name, "local", str(d.resolve()), str(d.resolve()))).fetchone()[0]
        cover = next((f for f in d.iterdir() if f.suffix.lower() in (".jpg", ".jpeg", ".png", ".webp")), None)
        if cover:
            lib.db.execute("UPDATE soundtrack SET cover_path=? WHERE id=?", (str(cover.resolve()), sid))
        for i, f in enumerate(files, 1):
            lib.db.execute("""INSERT OR IGNORE INTO soundtrack_track(soundtrack_id, disc, track, title, local_path)
                              VALUES (?,?,?,?,?)""", (sid, 1, _track_no(f.stem) or i,
                                                       re.sub(r"^\s*(\d-)?\d{1,3}[\s._-]+", "", f.stem), str(f.resolve())))
            n_trk += 1
        n_alb += 1
    lib.db.commit()
    print(f"{n_alb} bandas sonoras y {n_trk} pistas asociadas.")


def norm_title(t: str) -> str:
    return re.sub(r"[^a-z0-9]", "", t.lower())


def enrich_vgmdb(lib: Library, slug: str, limit: int, delay: float):
    """Álbumes oficiales desde VGMdb (vía el proxy JSON no oficial vgmdb.info): título, catálogo, fecha,
       compositores, lista de pistas y portada. SIN PROBAR desde el entorno de pruebas (sin acceso a la web).
       VGMdb permite reutilizar listas de pistas y escaneos citando la fuente."""
    p = lib.platform(slug)
    works = lib.db.execute("""SELECT id, title FROM work WHERE platform_id=? AND id NOT IN
                              (SELECT work_id FROM soundtrack WHERE source='vgmdb') ORDER BY sort_title LIMIT ?""",
                           (p["id"], limit)).fetchall()
    for w in works:
        try:
            res = json.loads(http_get("https://vgmdb.info/search/albums/" +
                                      urllib.parse.quote(w["title"]) + "?format=json"))
        except urllib.error.HTTPError:
            continue
        time.sleep(delay)
        albums = (res.get("results") or {}).get("albums", [])
        # SUPOSICIÓN: nos quedamos con álbumes cuyo título contiene el del juego (los OST suelen llamarse
        # '<Juego> Original Soundtrack'); hay que revisar falsos positivos con títulos muy cortos.
        wanted = norm_title(w["title"])
        hits = [a for a in albums if wanted and wanted in norm_title(
            (a.get("titles") or {}).get("en") or next(iter((a.get("titles") or {}).values()), ""))]
        for a in hits[:5]:
            link = a.get("link", "")  # 'album/1234'
            try:
                alb = json.loads(http_get(f"https://vgmdb.info/{link}?format=json"))
            except urllib.error.HTTPError:
                continue
            time.sleep(delay)
            title = alb.get("name") or (alb.get("names") or {}).get("en") or link
            composers = ", ".join(c.get("names", {}).get("en", "") for c in alb.get("composers", [])[:4])
            sid = lib.db.execute(
                """INSERT INTO soundtrack(work_id, kind, title, source, source_id, catalog, release_date, composers, url)
                   VALUES (?,?,?,?,?,?,?,?,?)
                   ON CONFLICT(work_id, source, source_id) DO UPDATE SET title=excluded.title RETURNING id""",
                (w["id"], "album", title, "vgmdb", link, alb.get("catalog"), alb.get("release_date"),
                 composers or None, alb.get("vgmdb_link"))).fetchone()[0]
            for di, disc in enumerate(alb.get("discs", []), 1):
                for ti, tr in enumerate(disc.get("tracks", []), 1):
                    names = tr.get("names") or {}
                    t_title = names.get("English") or names.get("Romaji") or next(iter(names.values()), f"Pista {ti}")
                    dur = tr.get("track_length", "")
                    secs = None
                    if re.match(r"^\d+:\d\d$", dur or ""):
                        mm, ss = dur.split(":")
                        secs = int(mm) * 60 + int(ss)
                    lib.db.execute("""INSERT OR IGNORE INTO soundtrack_track(soundtrack_id, disc, track, title, duration_s)
                                      VALUES (?,?,?,?,?)""", (sid, di, ti, t_title, secs))
            for role, key in (("composer", "composers"), ("arranger", "arrangers"),
                              ("performer", "performers"), ("lyricist", "lyricists")):
                for person in alb.get(key, []) or []:
                    pname = (person.get("names") or {}).get("en") or next(iter((person.get("names") or {}).values()), "")
                    eid = get_entity(lib, "person", pname, "vgmdb", person.get("link"))
                    add_credit(lib, w["id"], role, "vgmdb", eid, soundtrack_id=sid)
            if alb.get("picture_full"):
                lib.add_media(w["id"], "ost_cover", "vgmdb", alb["picture_full"])
            for sc in alb.get("covers", []):  # escaneos del libreto/CD
                if sc.get("full"):
                    lib.add_media(w["id"], "ost_scan", "vgmdb", sc["full"])
            print(f"  ok: {w['title']} -> {title}")
        lib.db.commit()


# --------------------------------------------------------------------------- logos de consolas

def platform_logos(lib: Library, use_igdb: bool):
    """Iconos de RetroArch (CC BY 4.0, sin clave) y, con --igdb, el logo oficial de cada consola desde IGDB."""
    for pl in lib.db.execute("SELECT * FROM platform").fetchall():
        name = RA_NAME_EXTRA.get(pl["slug"]) or pl["libretro_name"]
        if name:
            for kind, style in (("icon", "systematic"), ("icon_mono", "monochrome")):
                lib.db.execute("INSERT OR IGNORE INTO platform_media(platform_id, kind, source, url) VALUES (?,?,?,?)",
                               (pl["id"], kind, "retroarch-assets",
                                RA_ICON.format(style=style, name=urllib.parse.quote(name))))
    for slug, photos in PLATFORM_PHOTOS.items():
        for i, (fname, credit) in enumerate(photos):
            lib.db.execute("""INSERT OR IGNORE INTO platform_media(platform_id, kind, source, url)
                              SELECT id, ?, 'wikimedia', ? FROM platform WHERE slug=?""",
                           ("photo" if i == 0 else f"photo{i + 1}", wiki_thumb(fname), slug))
    if use_igdb:
        api = IGDB()
        ids = [str(r["igdb_id"]) for r in lib.db.execute("SELECT igdb_id FROM platform WHERE igdb_id IS NOT NULL")]
        for pf in api.query("platforms", f"fields id, platform_logo.image_id; where id = ({','.join(ids)}); limit 100;"):
            if pf.get("platform_logo"):
                lib.db.execute("""INSERT OR IGNORE INTO platform_media(platform_id, kind, source, url)
                                  SELECT id, 'logo', 'igdb', ? FROM platform WHERE igdb_id=?""",
                               (IGDB.IMG.format(size="t_logo_med_2x", id=pf["platform_logo"]["image_id"]), pf["id"]))
    lib.db.commit()
    ok = miss = 0
    for m in lib.db.execute("""SELECT pm.*, p.slug FROM platform_media pm JOIN platform p ON p.id=pm.platform_id
                               WHERE pm.status='pending'""").fetchall():
        ext = ".jpg" if m["source"] == "igdb" else ".png"
        rel = Path("media") / "_platforms" / (f"{m['slug']}_photo.png" if m["kind"] == "photo" else
                                             f"{m['slug']}_{m['kind']}_{m['source']}{ext}")
        try:
            data = http_get(m["url"])
            (lib.root / rel).parent.mkdir(parents=True, exist_ok=True)
            (lib.root / rel).write_bytes(data)
            lib.db.execute("UPDATE platform_media SET status='ok', local_path=? WHERE id=?", (rel.as_posix(), m["id"]))
            ok += 1
        except urllib.error.HTTPError:
            lib.db.execute("UPDATE platform_media SET status='missing' WHERE id=?", (m["id"],))
            miss += 1
        except (urllib.error.URLError, OSError):
            miss += 1  # sin red hacia esa web: queda pendiente para el próximo intento
        lib.db.commit()
    print(f"Logos de consolas: {ok} descargados, {miss} no existen en la fuente.")


# --------------------------------------------------------------------------- Skraper (cuenta normal de ScreenScraper)

ROM_EXT = {"nes": ".nes", "snes": ".sfc", "n64": ".z64", "gb": ".gb", "gbc": ".gbc", "gba": ".gba", "nds": ".nds",
           "sms": ".sms", "md": ".md", "3ds": ".3ds", "gc": ".iso", "wii": ".iso", "ps1": ".cue", "ps2": ".iso",
           "psp": ".iso", "saturn": ".cue", "dc": ".gdi", "xbox": ".iso", "x360": ".iso", "ps3": ".iso"}

# Carpeta de Skraper (nombre en minúsculas) -> kind de boxshelf. Se busca por palabras clave.
SKRAPER_DIRS = [("box3d", "box_3d"), ("box-3d", "box_3d"), ("backcover", "box_back"), ("back", "box_back"),
                ("texture", "box_full"), ("box2d", "box_front"), ("box-2d", "box_front"), ("cover", "box_front"),
                ("box", "box_front"), ("wheel", "logo"), ("logo", "logo"), ("marquee", "logo"),
                ("titlescreen", "title_screen"), ("title", "title_screen"), ("screenshot", "screenshot"),
                ("snap", "screenshot"), ("fanart", "fanart"), ("manual", "manual"), ("video", "video"),
                ("map", "map"), ("support", "media"), ("cart", "media"), ("disc", "media"), ("image", "screenshot"),
                ("thumbnail", "box_front")]
SKRAPER_TAGS = {"image": "screenshot", "thumbnail": "box_front", "marquee": "logo", "video": "video",
                "manual": "manual", "map": "map", "fanart": "fanart", "boxart": "box_front", "wheel": "logo",
                "titleshot": "title_screen", "bezel": "bezel"}


def make_placeholders(lib: Library, folder: Path, slug: str, all_versions: bool):
    """Crea archivos VACÍOS (0 bytes) con el nombre No-Intro de cada versión, para que Skraper los reconozca
       por nombre sin necesitar ROMs. No contienen ningún juego."""
    p = lib.platform(slug)
    out = folder / slug
    out.mkdir(parents=True, exist_ok=True)
    q = "SELECT name FROM release WHERE platform_id=?" + ("" if all_versions else " AND is_preferred=1")
    n = 0
    for r in lib.db.execute(q, (p["id"],)):
        f = out / (re.sub(r'[<>:"/\\|?*]', "_", r["name"]) + ROM_EXT.get(slug, ".bin"))
        if not f.exists():
            f.touch()
            n += 1
    print(f"{n} archivos vacíos creados en {out}.")


def _skraper_kind(rel_path: str) -> str | None:
    parts = [x.lower() for x in Path(rel_path).parts[:-1]]
    for part in reversed(parts):
        for key, kind in SKRAPER_DIRS:
            if key in part:
                return kind
    return None


def import_skraper(lib: Library, folder: Path, slug: str, lang: str):
    """Lee una carpeta de Skraper: gamelist.xml (formato EmulationStation/Recalbox/Batocera) + carpetas de media.
       Empareja cada juego por el nombre de archivo (= nombre No-Intro de la versión) y copia los archivos a la
       biblioteca. Funciona con archivos vacíos creados por 'placeholders' o con ROMs reales."""
    import shutil
    import xml.etree.ElementTree as ET
    p = lib.platform(slug)
    releases = {norm_title(r["name"]): (r["id"], r["work_id"]) for r in
                lib.db.execute("SELECT id, work_id, name FROM release WHERE platform_id=?", (p["id"],))}
    gl = next((x for x in (folder / "gamelist.xml", folder / slug / "gamelist.xml") if x.exists()), None)
    if not gl:
        sys.exit(f"No encuentro gamelist.xml en {folder}")
    base = gl.parent
    files_by_stem: dict[str, list[Path]] = {}
    for f in base.rglob("*"):
        if f.is_file() and f.suffix.lower() in (".png", ".jpg", ".jpeg", ".webp", ".pdf", ".mp4", ".mkv", ".webm"):
            files_by_stem.setdefault(norm_title(f.stem), []).append(f)
    matched = media_n = 0
    unmatched = []
    for g in ET.parse(gl).getroot().iter("game"):
        stem = Path((g.findtext("path") or "").replace("\\", "/")).stem
        hit = releases.get(norm_title(stem))
        if not hit:
            unmatched.append(stem)
            continue
        rid, wid = hit
        matched += 1
        desc = (g.findtext("desc") or "").strip()
        if desc:
            lib.db.execute("INSERT OR REPLACE INTO work_text VALUES (?,?,?,?,?)", (wid, "synopsis", lang, "skraper", desc))
        date = (g.findtext("releasedate") or "")[:4]
        players = re.match(r"\d+", g.findtext("players") or "")
        title = lib.db.execute("SELECT title FROM work WHERE id=?", (wid,)).fetchone()[0]
        lib.upsert_work(p["id"], title, developer=g.findtext("developer"), publisher=g.findtext("publisher"),
                        genre=g.findtext("genre"), year=int(date) if date.isdigit() else None,
                        players=int(players.group(0)) if players else None,
                        rating=float(g.findtext("rating")) if re.match(r"^[0-9.]+$", g.findtext("rating") or "") else None)
        # Media: lo que cite el gamelist.xml + cualquier archivo con el mismo nombre en las carpetas de media
        found: dict[Path, str] = {}
        for tag, kind in SKRAPER_TAGS.items():
            for el in g.findall(tag):
                if el.text:
                    f = (base / el.text.replace("\\", "/")).resolve()
                    if f.exists():
                        found[f] = _skraper_kind(str(f.relative_to(base.resolve()))) or kind
        for f in files_by_stem.get(norm_title(stem), []):
            found.setdefault(f.resolve(), _skraper_kind(str(f.resolve().relative_to(base.resolve()))) or "screenshot")
        for f, kind in found.items():
            dest_rel = Path("media") / slug / kind / f"{wid}_sk{rid}_{f.stem[-40:]}{f.suffix.lower()}"
            dest_rel = Path(re.sub(r'[<>:"|?*]', "_", dest_rel.as_posix()))
            (lib.root / dest_rel).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(f, lib.root / dest_rel)
            lib.db.execute("""INSERT INTO media(work_id, release_id, kind, source, url, local_path, status, bytes)
                              VALUES (?,?,?,?,?,?,'ok',?)
                              ON CONFLICT(work_id, kind, source, url) DO UPDATE SET local_path=excluded.local_path,
                              status='ok', bytes=excluded.bytes""",
                           (wid, rid, kind, "skraper", f.as_uri(), dest_rel.as_posix(), f.stat().st_size))
            media_n += 1
    lib.db.commit()
    print(f"Skraper: {matched} juegos reconocidos, {media_n} archivos copiados, {len(unmatched)} sin emparejar.")
    if unmatched[:5]:
        print("  sin emparejar (ejemplos):", "; ".join(unmatched[:5]))


# --------------------------------------------------------------------------- exportar para la app

SOURCE_RANK = "CASE m.source WHEN 'local' THEN 0 WHEN 'screenscraper' THEN 1 WHEN 'libretro' THEN 2 ELSE 3 END"


def export_json(lib: Library, out: Path, platforms: list[str] | None, owned_only: bool, with_media_only: bool):
    """Escribe games.json en el formato que lee la app (rutas relativas a la carpeta de la biblioteca)."""
    def best(wid: int, kinds: tuple[str, ...], n: int = 1) -> list[str]:
        rows = lib.db.execute(
            f"""SELECT m.local_path FROM media m LEFT JOIN release r ON r.id=m.release_id
                WHERE m.work_id=? AND m.status='ok' AND m.kind IN ({','.join('?' * len(kinds))})
                ORDER BY m.user_pick DESC, ifnull(r.is_preferred, 1) DESC, {SOURCE_RANK}, m.id LIMIT ?""",
            (wid, *kinds, n)).fetchall()
        return [rel(r[0]) for r in rows]

    def best_url(wid: int, kind: str, src: str) -> str:
        r = lib.db.execute("SELECT url FROM media WHERE work_id=? AND local_path=?", (wid, src)).fetchone() if src else None
        return remote(r[0]) if r else ""

    def rel(path_s: str | None) -> str:
        if not path_s:
            return ""
        path = Path(path_s)
        if path.is_absolute():  # manuales o música en otra carpeta: relativa si se puede, si no absoluta
            try:
                path = path.relative_to(lib.root.resolve())
            except ValueError:
                pass
        return path.as_posix()

    def art(wid: int) -> list[dict]:
        rows = lib.db.execute(
            f"""SELECT m.kind, m.local_path, m.region, m.source, m.url FROM media m LEFT JOIN release r ON r.id=m.release_id
                WHERE m.work_id=? AND m.status='ok' AND m.kind NOT IN ('manual', 'video', 'trailer')
                ORDER BY m.kind, m.user_pick DESC, ifnull(r.is_preferred, 1) DESC, {SOURCE_RANK}, m.id""",
            (wid,)).fetchall()
        return [{"type": r["kind"], "src": rel(r["local_path"]), "url": remote(r["url"]),
                 "label": " · ".join(x for x in (r["region"], r["source"]) if x)} for r in rows]

    def remote(u: str | None) -> str:
        # URL de origen para que la app pueda descargar la imagen ella misma (ScreenScraper la firma aparte)
        return u if u and u.startswith("https://") and "screenscraper" not in u else ""

    def versions(wid: int) -> list[dict]:
        out_v = []
        for r in lib.db.execute("""SELECT * FROM release WHERE work_id=?
                                   ORDER BY is_preferred DESC, region, name""", (wid,)).fetchall():
            v_art = lib.db.execute("""SELECT kind, local_path, source, url FROM media WHERE release_id=? AND status='ok'
                                      ORDER BY kind, id""", (r["id"],)).fetchall()
            first, first_url = {}, {}
            for m in v_art:
                if m["kind"] not in first:
                    first[m["kind"]] = rel(m["local_path"])
                    first_url[m["kind"]] = remote(m["url"])
            out_v.append({
                "id": f"v{r['id']}", "name": r["name"], "title": r["title"] or base_title(r["name"]),
                "region": r["region"] or "", "languages": r["languages"] or "", "serial": r["serial"] or "",
                "flags": r["flags"] or "", "preferred": bool(r["is_preferred"]),
                "cover": first.get("box_front", ""), "logo": first.get("logo", ""),
                "coverUrl": first_url.get("box_front", ""), "logoUrl": first_url.get("logo", ""),
                "art": [{"type": m["kind"], "src": rel(m["local_path"]), "url": remote(m["url"]),
                         "label": m["source"]} for m in v_art]})
        return out_v

    def soundtracks(wid: int) -> tuple[list[dict], list[dict]]:
        playable, albums = [], []
        for s in lib.db.execute("SELECT * FROM soundtrack WHERE work_id=? ORDER BY kind, release_date", (wid,)):
            tracks = lib.db.execute("""SELECT * FROM soundtrack_track WHERE soundtrack_id=?
                                       ORDER BY disc, track""", (s["id"],)).fetchall()
            albums.append({
                "title": s["title"], "kind": s["kind"], "source": s["source"], "catalog": s["catalog"] or "",
                "date": s["release_date"] or "", "composers": s["composers"] or "", "cover": rel(s["cover_path"]),
                "url": s["url"] or "",
                "tracks": [{"disc": t["disc"], "track": t["track"], "title": t["title"],
                            "duration": t["duration_s"], "src": rel(t["local_path"])} for t in tracks]})
            playable += [{"title": t["title"], "src": rel(t["local_path"]), "track": t["track"], "album": s["title"]}
                         for t in tracks if t["local_path"]]
        return playable, albums

    q = "SELECT w.*, p.slug FROM work w JOIN platform p ON p.id=w.platform_id WHERE 1=1"
    args: list = []
    if platforms:
        q += f" AND p.slug IN ({','.join('?' * len(platforms))})"
        args += platforms
    if owned_only:
        q += " AND w.owned=1"
    q += " ORDER BY p.slug, w.sort_title"
    games, used = [], set()
    for w in lib.db.execute(q, args).fetchall():
        cover = best(w["id"], ("box_front",))
        if with_media_only and not cover:
            continue
        text = lib.db.execute("""SELECT text FROM work_text WHERE work_id=? AND kind='synopsis'
                                 ORDER BY CASE lang WHEN 'es' THEN 0 WHEN 'en' THEN 1 ELSE 2 END LIMIT 1""",
                              (w["id"],)).fetchone()
        region = lib.db.execute("SELECT region FROM release WHERE work_id=? AND is_preferred=1",
                                (w["id"],)).fetchone()
        games.append({
            "id": f"{w['slug']}-{w['id']}",
            "platform": w["slug"],
            "title": w["title"],
            "year": w["year"],
            "month": w["month"] if "month" in w.keys() else None,
            "day": w["day"] if "day" in w.keys() else None,
            "franchise": w["franchise"] or "",
            "developer": w["developer"] or "",
            "publisher": w["publisher"] or "",
            "genre": w["genre"] or "",
            "players": str(w["players"]) if w["players"] else "",
            "region": region[0] if region and region[0] else "",
            "description": text[0] if text else "",
            "cover": (cover or [""])[0],
            "background": (best(w["id"], ("fanart",)) or [""])[0],
            "manual": (best(w["id"], ("manual",)) or [""])[0],
            "screenshots": best(w["id"], ("screenshot", "title_screen"), 4),
            "art": art(w["id"]),
            "versions": versions(w["id"]),
            "credits": [{"entity": f"e{r['entity_id']}", "role": r["role"]} for r in lib.db.execute(
                """SELECT DISTINCT entity_id, role FROM credit WHERE work_id=?
                   ORDER BY CASE role WHEN 'developer' THEN 0 WHEN 'publisher' THEN 1 WHEN 'composer' THEN 2
                   ELSE 3 END, entity_id""", (w["id"],))],   # regiones, idiomas, revisiones y relanzamientos, cada una con su arte
            "logo": (logo_src := (best(w["id"], ("logo",)) or [""])[0]),
            "coverUrl": best_url(w["id"], "box_front", (cover or [""])[0]),
            "logoUrl": best_url(w["id"], "logo", logo_src),
            "video": (best(w["id"], ("video",)) or [""])[0],
            "trailers": [{"title": r["lang"] or "Tráiler", "url": r["url"], "provider": "youtube"}
                         for r in lib.db.execute("""SELECT lang, url FROM media WHERE work_id=? AND kind='trailer'
                                                    ORDER BY id""", (w["id"],))],
            "soundtrack": (st := soundtracks(w["id"]))[0],   # pistas con audio, listas para reproducir
            "soundtracks": st[1],                            # todos los álbumes, con o sin audio
            "owned": bool(w["owned"]),
            "favorite": bool(w["favorite"]),
        })
        used.add(w["slug"])
    def pmedia(pid: int, kind: str) -> str:
        r = lib.db.execute("""SELECT local_path FROM platform_media WHERE platform_id=? AND kind=? AND status='ok'
                              ORDER BY CASE source WHEN 'igdb' THEN 0 ELSE 1 END LIMIT 1""", (pid, kind)).fetchone()
        return r[0] if r else ""
    plats = [{"id": r["slug"], "name": r["name"], "maker": r["maker"], "year": PLATFORM_YEAR.get(r["slug"]),
              "logo": pmedia(r["id"], "logo"), "icon": pmedia(r["id"], "icon"), "iconMono": pmedia(r["id"], "icon_mono"),
              # photo vacío = aún sin descargar; photoUrl permite que la app lo baje en el PC del usuario
              "photo": pmedia(r["id"], "photo"),
              "photoUrl": wiki_thumb(PLATFORM_PHOTOS[r["slug"]][0][0]) if r["slug"] in PLATFORM_PHOTOS else "",
              "photoCredit": PLATFORM_PHOTOS[r["slug"]][0][1] if r["slug"] in PLATFORM_PHOTOS else "",
              "trailers": [{"url": u, "title": t} for u, t in PLATFORM_TRAILERS.get(r["slug"], [])]}
             for r in lib.db.execute("SELECT * FROM platform ORDER BY id") if r["slug"] in used]
    out.parent.mkdir(parents=True, exist_ok=True)
    game_ids = [int(g["id"].rsplit("-", 1)[1]) for g in games]
    entities = []
    if game_ids:
        lib.db.execute("CREATE TEMP TABLE IF NOT EXISTS _exp(id INTEGER PRIMARY KEY)")
        lib.db.execute("DELETE FROM _exp")
        lib.db.executemany("INSERT INTO _exp VALUES (?)", [(i,) for i in game_ids])
        for e in lib.db.execute("""SELECT e.*, group_concat(DISTINCT c.role) roles, count(DISTINCT c.work_id) n
                                   FROM entity e JOIN credit c ON c.entity_id=e.id JOIN _exp x ON x.id=c.work_id
                                   GROUP BY e.id ORDER BY e.name"""):
            entities.append({"id": f"e{e['id']}", "kind": e["kind"], "name": e["name"], "roles": e["roles"].split(","),
                             "games": e["n"], "country": e["country"] or "", "description": e["description"] or "",
                             "image": rel(e["image_path"])})
    out.write_text(json.dumps({"platforms": plats, "entities": entities, "games": games},
                              ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"{len(games)} juegos de {len(plats)} consolas exportados a {out}.")


# --------------------------------------------------------------------------- CLI

def main(argv=None):
    ap = argparse.ArgumentParser(description="Importador de boxshelf")
    ap.add_argument("--lib", type=Path, default=Path("biblioteca"), help="carpeta de la biblioteca")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("init")
    s = sub.add_parser("libretro"); s.add_argument("platform")
    s = sub.add_parser("media")
    s.add_argument("--limit", type=int, default=100)
    s.add_argument("--all-releases", action="store_true", help="también ediciones no preferidas")
    s.add_argument("--kind", action="append")
    s.add_argument("--delay", type=float, default=0.2)
    s.add_argument("--workers", type=int, default=4, help="descargas en paralelo")
    s.add_argument("--platform", action="append")
    s.add_argument("--verify-only", action="store_true", help="solo comprobar que existen y guardar la URL (sin descargar)")
    s.add_argument("--retry-errors", action="store_true", help="reintentar también las que fallaron por red")
    s = sub.add_parser("extra-covers"); s.add_argument("--platform", action="append", default=[])
    s = sub.add_parser("relink"); s.add_argument("--platform", action="append"); s.add_argument("--workers", type=int, default=16)
    s = sub.add_parser("screenscraper"); s.add_argument("platform"); s.add_argument("--limit", type=int, default=50)
    s.add_argument("--delay", type=float, default=1.2)
    s = sub.add_parser("igdb-catalog"); s.add_argument("platform"); s.add_argument("--max", type=int, default=20000)
    s = sub.add_parser("igdb"); s.add_argument("platform"); s.add_argument("--limit", type=int, default=50)
    s = sub.add_parser("scan-roms"); s.add_argument("folder", type=Path); s.add_argument("platform")
    s = sub.add_parser("manuals-dir"); s.add_argument("folder", type=Path); s.add_argument("platform")
    sub.add_parser("stats")
    s = sub.add_parser("placeholders", help="archivos vacíos con nombre No-Intro para Skraper")
    s.add_argument("folder", type=Path); s.add_argument("platform")
    s.add_argument("--all-versions", action="store_true", help="todas las versiones, no solo la principal")
    s = sub.add_parser("skraper", help="importa la carpeta de salida de Skraper")
    s.add_argument("folder", type=Path); s.add_argument("platform"); s.add_argument("--lang", default="es")
    sub.add_parser("credits", help="rehace los créditos de estudios a partir de las fichas")
    s = sub.add_parser("platform-logos", help="iconos y logos de consolas")
    s.add_argument("--igdb", action="store_true", help="también el logo oficial desde IGDB")
    s = sub.add_parser("music-dir", help="asocia carpetas de música <carpeta>/<juego>/")
    s.add_argument("folder", type=Path); s.add_argument("platform")
    s = sub.add_parser("vgmdb", help="álbumes oficiales y listas de pistas desde VGMdb")
    s.add_argument("platform"); s.add_argument("--limit", type=int, default=50)
    s.add_argument("--delay", type=float, default=1.0)
    s = sub.add_parser("export-json", help="games.json para la app")
    s.add_argument("--out", type=Path, help="por defecto <lib>/games.json")
    s.add_argument("--platform", action="append")
    s.add_argument("--owned", action="store_true", help="solo juegos que tienes")
    s.add_argument("--with-cover", action="store_true", help="solo juegos con carátula descargada")
    a = ap.parse_args(argv)

    lib = Library(a.lib)
    lib.init()
    if a.cmd == "libretro":
        import_libretro(lib, a.platform)
    elif a.cmd == "media":
        download_media(lib, a.limit, not a.all_releases, a.kind, a.delay, a.workers, a.platform, a.verify_only, a.retry_errors)
    elif a.cmd == "extra-covers":
        extra_covers(lib, a.platform)
    elif a.cmd == "relink":
        if relink_libretro(lib, a.platform, a.workers):
            sys.exit(1)  # quedan URLs sin comprobar: volver a ejecutar
    elif a.cmd == "screenscraper":
        enrich_screenscraper(lib, a.platform, a.limit, a.delay)
    elif a.cmd == "igdb-catalog":
        igdb_catalog(lib, a.platform, a.max)
    elif a.cmd == "igdb":
        enrich_igdb(lib, a.platform, a.limit)
    elif a.cmd == "scan-roms":
        scan_roms(lib, a.folder, a.platform)
    elif a.cmd == "manuals-dir":
        import_manuals_dir(lib, a.folder, a.platform)
    elif a.cmd == "stats":
        stats(lib)
    elif a.cmd == "placeholders":
        make_placeholders(lib, a.folder, a.platform, a.all_versions)
    elif a.cmd == "skraper":
        import_skraper(lib, a.folder, a.platform, a.lang)
    elif a.cmd == "credits":
        credits_from_fields(lib)
    elif a.cmd == "platform-logos":
        platform_logos(lib, a.igdb)
    elif a.cmd == "music-dir":
        import_music_dir(lib, a.folder, a.platform)
    elif a.cmd == "vgmdb":
        enrich_vgmdb(lib, a.platform, a.limit, a.delay)
    elif a.cmd == "export-json":
        export_json(lib, a.out or a.lib / "games.json", a.platform, a.owned, a.with_cover)


if __name__ == "__main__":
    main()
