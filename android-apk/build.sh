#!/usr/bin/env bash
# Builds a signed, installable IELTS Prep BD APK without Gradle.
# Requires: Android SDK build-tools + platform, and a JDK 17+.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
JAVA_HOME="${JAVA_HOME:-$HOME/tools/jdk21}"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}}"
BUILD_TOOLS="${BUILD_TOOLS:-$SDK/build-tools/36.0.0}"
PLATFORM="${PLATFORM:-$SDK/platforms/android-36/android.jar}"
OUT="$HERE/build"
KEYSTORE="${KEYSTORE:-$HOME/.android/debug.keystore}"

export PATH="$JAVA_HOME/bin:$PATH"

for tool in aapt d8 zipalign apksigner; do
  if [[ ! -x "$BUILD_TOOLS/$tool" ]]; then
    echo "Missing $BUILD_TOOLS/$tool" >&2
    exit 1
  fi
done
if [[ ! -f "$PLATFORM" ]]; then
  echo "Missing platform jar: $PLATFORM" >&2
  exit 1
fi

rm -rf "$OUT"
mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex"

echo "1/6 compiling resources"
"$BUILD_TOOLS/aapt" package -f -m \
  -J "$OUT/gen" \
  -M "$HERE/AndroidManifest.xml" \
  -S "$HERE/res" \
  -I "$PLATFORM" \
  -F "$OUT/app-unsigned.apk"

echo "2/6 compiling Java"
find "$HERE/java" "$OUT/gen" -name '*.java' > "$OUT/sources.txt"
javac -source 17 -target 17 -Xlint:-options \
  -classpath "$PLATFORM" \
  -d "$OUT/classes" \
  @"$OUT/sources.txt"

echo "3/6 dexing"
find "$OUT/classes" -name '*.class' > "$OUT/classes.txt"
"$BUILD_TOOLS/d8" --lib "$PLATFORM" --min-api 24 --output "$OUT/dex" @"$OUT/classes.txt"
cp "$OUT/dex/classes.dex" "$OUT/classes.dex"

echo "4/6 packaging"
(cd "$OUT" && "$BUILD_TOOLS/aapt" add app-unsigned.apk classes.dex)

echo "5/6 aligning"
"$BUILD_TOOLS/zipalign" -f 4 "$OUT/app-unsigned.apk" "$OUT/app-aligned.apk"

if [[ ! -f "$KEYSTORE" ]]; then
  echo "Creating debug keystore at $KEYSTORE"
  mkdir -p "$(dirname "$KEYSTORE")"
  keytool -genkeypair -v \
    -keystore "$KEYSTORE" \
    -storepass android -keypass android \
    -alias androiddebugkey \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=Android Debug,O=Android,C=US"
fi

echo "6/6 signing"
"$BUILD_TOOLS/apksigner" sign \
  --ks "$KEYSTORE" \
  --ks-key-alias androiddebugkey \
  --ks-pass pass:android \
  --key-pass pass:android \
  --out "$HERE/ielts-prep-bd.apk" \
  "$OUT/app-aligned.apk"

"$BUILD_TOOLS/apksigner" verify --print-certs "$HERE/ielts-prep-bd.apk" | head -5
ls -lh "$HERE/ielts-prep-bd.apk"
