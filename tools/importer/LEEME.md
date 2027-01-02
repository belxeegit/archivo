# Importador de catálogos

Genera los catálogos de consolas que la app descarga de la rama `catalogos` (`catalogo/index.json` y `<consola>.json.gz`).
Solo usa la biblioteca estándar de Python. Las imágenes no se descargan: se comprueba que existen y se guarda su URL.

- `boxshelf_import.py`: importador (libretro, ScreenScraper, IGDB, VGMdb...). `python3 boxshelf_import.py -h`.
- `mkcat.py`: empaqueta cada `games.json` en `.json.gz` y escribe `index.json` (conserva la fecha si no cambió).
- `actualizar.sh <biblioteca> <catalogo>`: todo el proceso; `CONSOLAS="snes n64"` para limitarlo.
- Neo Geo va aparte: su lista sale de `tools/neogeo/generar.py` y está en `tools/neogeo/neogeo.json`; `actualizar.sh` la añade a las demás.

La Action `.github/workflows/catalogos.yml` lo ejecuta cada lunes y publica solo si algo cambió.
Guarda la base de datos entre ejecuciones en la release `catalogos-db`.
