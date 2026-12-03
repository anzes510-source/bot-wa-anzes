#!/bin/sh
# Membuat mancing-di-kampas.apk dari apk/src tanpa Gradle.
# Butuh JDK 17 dan Android SDK (platform 34, build-tools 34.0.0) di tools/.
set -e
ROOT=$(pwd)
JDK="$ROOT/tools/jdk-17.0.21.1+2"
SDK="$ROOT/tools/sdk"
BT="$SDK/build-tools/34.0.0"
AJ="$SDK/platforms/android-34/android.jar"
export JAVA_HOME="$JDK"
export PATH="$JDK/bin:$PATH"

OUT="$ROOT/apk/build"
rm -rf "$OUT" && mkdir -p "$OUT/classes"

# 1. resource (ikon) lalu kerangka APK dari manifest
"$BT/aapt2" compile --dir "$ROOT/apk/res" -o "$OUT/res.zip"
"$BT/aapt2" link -o "$OUT/base.apk" -I "$AJ" -R "$OUT/res.zip" \
  --manifest "$ROOT/apk/src/AndroidManifest.xml" \
  --min-sdk-version 21 --target-sdk-version 34 --version-code 1 --version-name 1.0

# 2. compile Java
javac --release 8 -cp "$AJ" -d "$OUT/classes" \
  "$ROOT/apk/src/id/kiospanel/mancingpixel/MainActivity.java"

# 3. dex
"$BT/d8" --release --lib "$AJ" --min-api 21 --output "$OUT" \
  $(find "$OUT/classes" -name '*.class')

# 4. masukkan classes.dex ke APK
cp "$OUT/base.apk" "$OUT/unsigned.apk"
cd "$OUT" && zip -q -j unsigned.apk classes.dex && cd "$ROOT"

# 5. rata-kan lalu tanda tangan (kunci debug dibuat sekali)
"$BT/zipalign" -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"
KS="$ROOT/tools/mancing-pixel.keystore"
if [ ! -f "$KS" ]; then
  "$JDK/bin/keytool" -genkeypair -keystore "$KS" -storepass android -keypass android \
    -alias mancing -keyalg RSA -keysize 2048 -validity 20000 -dname "CN=Mancing Pixel"
fi
"$BT/apksigner" sign --ks "$KS" --ks-pass pass:android --ks-key-alias mancing \
  --key-pass pass:android --out "$ROOT/mancing-di-kampas.apk" "$OUT/aligned.apk"

rm -rf "$OUT"
# cek struktur zip, gagal = jangan dipakai (Android: "problem parsing the package")
python3 -c "import zipfile,sys; sys.exit(0 if zipfile.ZipFile(sys.argv[1]).testzip() is None else 1)" "$ROOT/mancing-di-kampas.apk" || { echo "APK RUSAK"; exit 1; }
ls -l "$ROOT/mancing-di-kampas.apk"
