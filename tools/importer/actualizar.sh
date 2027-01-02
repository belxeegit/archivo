#!/usr/bin/env bash
# Regenera los catálogos de consolas (rama «catalogos», carpeta catalogo/).
# Uso: tools/importer/actualizar.sh <carpeta-biblioteca> <carpeta-catalogo>
# La biblioteca guarda la base de datos entre ejecuciones: solo se comprueban las imágenes nuevas
# (y las que fallaron por red la vez anterior).
set -euo pipefail
LIB=$1; OUT=$2
HERE=$(cd "$(dirname "$0")" && pwd)
IMP=(python3 "$HERE/boxshelf_import.py" --lib "$LIB")
read -r -a CONSOLAS <<< "${CONSOLAS:-snes n64 nes ps1 gb gba ps2 gc dc wii nds 3ds ps3 x360 gbc md xbox}"

for p in "${CONSOLAS[@]}"; do "${IMP[@]}" libretro "$p"; done
"${IMP[@]}" platform-logos || true
args=(); for p in "${CONSOLAS[@]}"; do args+=(--platform "$p"); done
"${IMP[@]}" extra-covers "${args[@]}" || true
"${IMP[@]}" media --verify-only --retry-errors --all-releases --limit 10000000 --workers 16 --delay 0 "${args[@]}"

TMP=$(mktemp -d)
for p in "${CONSOLAS[@]}"; do "${IMP[@]}" export-json --platform "$p" --out "$TMP/$p.json"; done
# Neo Geo no sale de libretro: su catálogo lo hace tools/neogeo/generar.py y va en el repo.
cp "$HERE/../neogeo/neogeo.json" "$TMP/neogeo.json"; CONSOLAS+=(neogeo)
python3 "$HERE/mkcat.py" --db "$LIB/boxshelf.db" --src "$TMP" --out "$OUT" "${CONSOLAS[@]}"
