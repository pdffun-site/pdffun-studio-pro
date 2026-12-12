#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
: "${ANDROID_HOME:?Set ANDROID_HOME to the installed Android SDK}"
platform=$(find "$ANDROID_HOME/platforms" -maxdepth 2 -name android.jar | sort -V | tail -1)
aapt=$(find "$ANDROID_HOME/build-tools" -maxdepth 2 -name aapt2 | sort -V | tail -1)
if [[ -z "$platform" || -z "$aapt" ]]; then
  echo 'Android SDK platform and build-tools are required.' >&2
  exit 1
fi
tools=$(dirname "$aapt")
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

# Build a self-contained copy with no identity UI or public discovery files.
node scripts/build.mjs --private
mkdir -p "$tmp/assets/site" "$tmp/res/drawable" "$tmp/classes" "$tmp/dex" dist-android
cp -a dist/. "$tmp/assets/site/"
rm -f "$tmp/assets/site/sw.js"
printf '%s\n' '/* The APK serves its bundled assets offline. */' > "$tmp/assets/site/install-app.js"
cp dist/icon-maskable.png "$tmp/res/drawable/pdffun_icon.png"
test ! -e "$tmp/assets/site/ads.txt"
test ! -e "$tmp/assets/site/sitemap.xml"
test ! -e "$tmp/assets/site/usage-catalog.json"

"$aapt" compile --dir "$tmp/res" -o "$tmp/res.zip"
"$aapt" link -I "$platform" --manifest android/AndroidManifest.xml \
  --min-sdk-version 26 --target-sdk-version 34 --version-code 600 --version-name 6.0.0-test \
  -A "$tmp/assets" -o "$tmp/unsigned.apk" "$tmp/res.zip"

javac --release 8 -classpath "$platform" -d "$tmp/classes" android/MainActivity.java
jar --create --file "$tmp/classes.jar" -C "$tmp/classes" .
"$tools/d8" --lib "$platform" --min-api 26 --output "$tmp/dex" "$tmp/classes.jar"
zip -jq "$tmp/unsigned.apk" "$tmp/dex/classes.dex"
"$tools/zipalign" -f 4 "$tmp/unsigned.apk" "$tmp/aligned.apk"

# CI emits a disposable test key. Never use it to sign a distributed release.
keytool -genkeypair -keystore "$tmp/test-key.jks" -storetype JKS \
  -storepass android -keypass android -alias pdffun-test -keyalg RSA -keysize 2048 \
  -validity 30 -dname 'CN=PDFFun Offline QA'
apk=dist-android/pdffun-offline-test.apk
"$tools/apksigner" sign --ks "$tmp/test-key.jks" --ks-pass pass:android --key-pass pass:android \
  --out "$apk" "$tmp/aligned.apk"
rm -f "$apk.idsig"
"$tools/apksigner" verify --verbose "$apk"
"$tools/zipalign" -c 4 "$apk"
"$aapt" dump badging "$apk" > "$tmp/badging.txt"
grep -F "package: name='link.pdffun.offlinetest'" "$tmp/badging.txt"
if grep -Fq "android.permission.INTERNET" "$tmp/badging.txt"; then
  echo 'Unexpected Internet permission in the offline APK.' >&2
  exit 1
fi
unzip -tq "$apk"
unzip -Z1 "$apk" > "$tmp/apk-files.txt"
test "$(grep -Ec '^assets/site/.*\.html$' "$tmp/apk-files.txt")" -eq 111
grep -Fx 'assets/site/vendor/libraries.js' "$tmp/apk-files.txt"
if grep -Eq '^assets/site/(sw\.js|ads\.txt|sitemap\.xml|usage-catalog\.json)$' "$tmp/apk-files.txt"; then
  echo 'Unexpected web-only files in the offline APK.' >&2
  exit 1
fi
sha256sum "$apk" > "$apk.sha256"
cat "$apk.sha256"

if [[ "${PDFFUN_ANDROID_INSTRUMENTATION:-0}" == 1 ]]; then
  qa=dist-android/pdffun-emulator-qa.apk
  mkdir -p "$tmp/qa-classes" "$tmp/qa-dex"
  "$aapt" link -I "$platform" --manifest android/AndroidTestManifest.xml \
    --min-sdk-version 26 --target-sdk-version 34 -o "$tmp/qa-unsigned.apk"
  javac --release 8 -classpath "$platform" -d "$tmp/qa-classes" android/DocumentFlow.java
  jar --create --file "$tmp/qa-classes.jar" -C "$tmp/qa-classes" .
  "$tools/d8" --lib "$platform" --min-api 26 --output "$tmp/qa-dex" "$tmp/qa-classes.jar"
  zip -jq "$tmp/qa-unsigned.apk" "$tmp/qa-dex/classes.dex"
  "$tools/zipalign" -f 4 "$tmp/qa-unsigned.apk" "$tmp/qa-aligned.apk"
  "$tools/apksigner" sign --ks "$tmp/test-key.jks" --ks-pass pass:android --key-pass pass:android \
    --out "$qa" "$tmp/qa-aligned.apk"
fi
