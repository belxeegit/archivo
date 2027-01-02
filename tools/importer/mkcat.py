"""Empaqueta los games.json de cada consola (export-json --platform <id>) en <id>.json.gz + index.json.

python mkcat.py --db biblioteca/boxshelf.db --src out --out catalogo snes n64 ...

Si un catálogo no ha cambiado (mismo sha256) conserva su fecha «updated» del index.json anterior.
"""
import argparse, datetime, gzip, hashlib, json, os, sqlite3

ap = argparse.ArgumentParser()
ap.add_argument("--db", required=True)
ap.add_argument("--src", required=True, help="carpeta con <id>.json")
ap.add_argument("--out", required=True, help="carpeta del catálogo publicado (con su index.json anterior)")
ap.add_argument("platforms", nargs="+")
a = ap.parse_args()

os.makedirs(a.out, exist_ok=True)
db = sqlite3.connect(a.db)
purl = {(s, k): u for s, k, u in db.execute(
    "SELECT p.slug, m.kind, m.url FROM platform_media m JOIN platform p ON p.id=m.platform_id")}
now = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat()
try:
    old = {c["id"]: c for c in json.load(open(os.path.join(a.out, "index.json")))["catalogs"]}
except (OSError, ValueError, KeyError):
    old = {}

index, changed = [], []
for p in a.platforms:
    d = json.load(open(os.path.join(a.src, f"{p}.json")))
    for pl in d["platforms"]:
        pl["iconUrl"] = purl.get((p, "icon")) or pl.get("iconUrl", "")
        pl["iconMonoUrl"] = purl.get((p, "icon_mono")) or pl.get("iconMonoUrl", "")
        pl["logoUrl"] = purl.get((p, "logo"), "")
        pl["photoUrl"] = pl.get("photoUrl") or purl.get((p, "photo"), "")
        if pl["photoUrl"]:
            pl["photo"] = ""  # la foto no se publica con el catálogo: la app la baja de photoUrl
    g = d["games"]
    # El catálogo publicado no lleva archivos: lo que no tenga URL no se puede descargar, así que se quita
    for x in g:
        for o in [x] + x.get("versions", []):
            o["art"] = [a for a in o.get("art", []) if a.get("url")]
            for k in ("cover", "logo"):
                if o.get(k) and not o.get(k + "Url"):
                    o[k] = ""
        x["screenshots"] = [u for u in x.get("screenshots", []) if any(a["src"] == u for a in x["art"])]
        if x.get("background") and not any(a["src"] == x["background"] for a in x["art"]):
            x["background"] = ""
    raw = json.dumps(d, ensure_ascii=False, separators=(",", ":")).encode()
    gz = gzip.compress(raw, 9, mtime=0)
    sha = hashlib.sha256(gz).hexdigest()
    fn = f"{p}.json.gz"
    prev = old.get(p)
    if prev and prev.get("sha256") == sha:
        updated = prev["updated"]
    else:
        updated = now
        changed.append(p)
        with open(os.path.join(a.out, fn), "wb") as f:
            f.write(gz)
    pl = d["platforms"][0]
    index.append({"id": p, "name": pl["name"], "maker": pl.get("maker"), "year": pl.get("year"), "games": len(g),
                  "covers": sum(1 for x in g if x.get("coverUrl")), "updated": updated, "bytes": len(gz),
                  "rawBytes": len(raw), "sha256": sha, "file": fn})
    print(p, len(g), "juegos,", len(gz) // 1024, "KB", "(cambiado)" if p in changed else "(igual)")

# conserva en el índice las consolas que no se han regenerado esta vez
ids = {c["id"] for c in index}
index += [c for k, c in old.items() if k not in ids]
if changed or len(index) != len(old):
    json.dump({"version": 1, "updated": max(c["updated"] for c in index), "catalogs": index},
              open(os.path.join(a.out, "index.json"), "w"), ensure_ascii=False, indent=1)
print("Cambiados:", " ".join(changed) or "ninguno")
