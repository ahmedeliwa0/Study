#!/usr/bin/env bash
# Builds the signed مذاكرة APK on a machine that has the Android SDK:
# Capacitor sync, Gradle release build (minify off), zipalign, then apksigner with v1+v2+v3.
# The signing key is a repo secret and never lives in the repo:
#   MZAKRA_KEYSTORE       path to the .jks
#   MZAKRA_KEYSTORE_PASS  store password (also used for the key)
#   MZAKRA_KEY_ALIAS      key alias
set -euo pipefail
cd "$(dirname "$0")/.."

: "${ANDROID_HOME:?ANDROID_HOME is not set}"
: "${MZAKRA_KEYSTORE:?MZAKRA_KEYSTORE is not set}"
: "${MZAKRA_KEYSTORE_PASS:?MZAKRA_KEYSTORE_PASS is not set}"
: "${MZAKRA_KEY_ALIAS:?MZAKRA_KEY_ALIAS is not set}"
[ -f "$MZAKRA_KEYSTORE" ] || { echo "keystore not found at $MZAKRA_KEYSTORE" >&2; exit 1; }

node scripts/sync-web.mjs
VER="$(sed -n "s/.*APP_VER *= *['\"]\([0-9][0-9.]*\)['\"].*/\1/p" www/index.html | head -1)"
[ -n "$VER" ] || { echo "could not read APP_VER from www/index.html" >&2; exit 1; }
MAJ="${VER%%.*}"; REST="${VER#*.}"; MIN="${REST%%.*}"; PAT="0"
case "$REST" in *.*) PAT="${REST#*.}";; esac
VCODE=$(( MAJ * 10000 + MIN * 100 + PAT ))
echo "web version $VER -> versionName=$VER versionCode=$VCODE"

BT="$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)"
OUT="dist"; mkdir -p "$OUT"

npx cap sync android
rm -f android/app/src/main/assets/public/cordova.js android/app/src/main/assets/public/cordova_plugins.js
sed -i "s/versionName \"[^\"]*\"/versionName \"$VER\"/" android/app/build.gradle
sed -i "s/versionCode [0-9]\+/versionCode $VCODE/" android/app/build.gradle
grep -n 'versionName\|versionCode' android/app/build.gradle | head -4

(cd android && ./gradlew assembleRelease --no-daemon)

UNSIGNED=android/app/build/outputs/apk/release/app-release-unsigned.apk
"$BT/zipalign" -p -f 4 "$UNSIGNED" "$OUT/app-aligned.apk"
"$BT/apksigner" sign \
  --ks "$MZAKRA_KEYSTORE" \
  --ks-pass "pass:$MZAKRA_KEYSTORE_PASS" \
  --key-pass "pass:$MZAKRA_KEYSTORE_PASS" \
  --ks-key-alias "$MZAKRA_KEY_ALIAS" \
  --min-sdk-version 23 \
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true \
  --out "$OUT/mzakra.apk" "$OUT/app-aligned.apk"
rm -f "$OUT/app-aligned.apk"
"$BT/apksigner" verify --verbose --print-certs "$OUT/mzakra.apk"
cp "$OUT/mzakra.apk" "$OUT/mzakra-$VER.apk"

SIZE="$(stat -c%s "$OUT/mzakra.apk")"
SHA="$(sha256sum "$OUT/mzakra.apk" | cut -d' ' -f1)"
echo "APK: $OUT/mzakra.apk ($SIZE bytes) sha256 $SHA"
if [ -n "${GITHUB_OUTPUT:-}" ]; then
  { echo "version=$VER"; echo "version_code=$VCODE"; echo "sha256=$SHA"; echo "size=$SIZE"; echo "apk=dist/mzakra.apk"; } >> "$GITHUB_OUTPUT"
fi
