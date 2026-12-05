#!/usr/bin/env bash
# Compila relicario para Android (.apk) sin Android Studio ni Gradle, con las herramientas de Ubuntu/Debian:
#   sudo apt-get install aapt apksigner zipalign dalvik-exchange android-sdk-platform-23 openjdk-17-jdk-headless
# Uso: android/build-apk.sh [almacén-de-claves.jks]
#   La clave de firma debe ser SIEMPRE la misma para que el móvil acepte las actualizaciones encima.
#   Si no se da, usa android/relicario.jks (o la crea la primera vez). No la subas al repositorio.
#   Contraseña: variable RELICARIO_KEY_PASS (por defecto «relicario»).
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"
SDK="${ANDROID_SDK:-/usr/lib/android-sdk}"
JAR="$SDK/platforms/android-23/android.jar"
KS="${1:-$HERE/relicario.jks}"
PASS="${RELICARIO_KEY_PASS:-relicario}"
OUT="$HERE/build"
# Versión: la de la app de PC + número de entrega de Android (android/version.json, súbelo en CADA entrega)
BASE_VERSION="$(node -p "require('$ROOT/package.json').version")"
BUILD="$(node -p "require('$HERE/version.json').build")"
VERSION="$BASE_VERSION-a$BUILD"
# Código de versión: 0.22.0 entrega 2 → 220002; 1.3.12 entrega 5 → 1031205 (siempre crece)
CODE="$(node -p "const [a,b,c]=('$BASE_VERSION').split('.').map(Number); (a*10000+b*100+c)*100+$BUILD")"

rm -rf "$OUT/gen" "$OUT/classes" "$OUT/dex" "$OUT"/*.apk
mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex"

node "$HERE/build.js"

sed -e "s/@VERSION_CODE@/$CODE/" -e "s/@VERSION_NAME@/$VERSION/" "$HERE/app/AndroidManifest.xml" > "$OUT/AndroidManifest.xml"

# 1) Recursos y manifiesto → R.java y un apk sin código, con la interfaz en assets/www
rm -rf "$OUT/assets-root"; mkdir -p "$OUT/assets-root"; cp -r "$OUT/www" "$OUT/assets-root/www"
aapt package -f -m -J "$OUT/gen" -M "$OUT/AndroidManifest.xml" -S "$HERE/app/res" -I "$JAR" \
  -A "$OUT/assets-root" -F "$OUT/relicario.unsigned.apk" --min-sdk-version 24 --target-sdk-version 34 \
  -0 mp3 -0 ogg -0 png -0 jpg -0 woff2

# 2) Java → .class → classes.dex
javac --release 8 -nowarn -encoding UTF-8 -d "$OUT/classes" -classpath "$JAR" \
  "$OUT"/gen/com/relicario/app/R.java $(find "$HERE/app/src" -name '*.java') 2>&1 | grep -v "^warning\|^Note\|^[0-9] warning" || true
test -f "$OUT/classes/com/relicario/app/MainActivity.class"
dalvik-exchange --dex --min-sdk-version=24 --output="$OUT/dex/classes.dex" "$OUT/classes"
(cd "$OUT/dex" && zip -q -j "$OUT/relicario.unsigned.apk" classes.dex)

# 3) Alinear y firmar
zipalign -f -p 4 "$OUT/relicario.unsigned.apk" "$OUT/relicario.aligned.apk"
if [ ! -f "$KS" ]; then
  keytool -genkeypair -keystore "$KS" -alias relicario -keyalg RSA -keysize 2048 -validity 36500 \
    -storepass "$PASS" -keypass "$PASS" -dname "CN=relicario" 2>/dev/null
  echo "Clave nueva creada en $KS (guárdala: sin ella no se puede actualizar la app instalada)"
fi
apksigner sign --ks "$KS" --ks-key-alias relicario --ks-pass "pass:$PASS" --key-pass "pass:$PASS" \
  --min-sdk-version 24 --out "$OUT/Relicario-$VERSION.apk" "$OUT/relicario.aligned.apk"
rm -f "$OUT/relicario.unsigned.apk" "$OUT/relicario.aligned.apk"
apksigner verify "$OUT/Relicario-$VERSION.apk"
echo "Listo: $OUT/Relicario-$VERSION.apk ($(du -h "$OUT/Relicario-$VERSION.apk" | cut -f1))"
