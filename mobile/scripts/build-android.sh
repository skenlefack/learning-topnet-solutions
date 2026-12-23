#!/usr/bin/env bash
# ============================================================================
# Topnet Academy — signed Android release, built on this machine (no Expo
# cloud: neither the code nor the upload key leaves the computer).
#
#   scripts/build-android.sh          # .aab for Google Play
#   scripts/build-android.sh --apk    # + .apk to install directly on a phone
#
# Needs Android Studio (its JDK) and the Android SDK, plus the TOPNET_UPLOAD_*
# properties in ~/.gradle/gradle.properties (README, "Build Android").
# Env: JAVA_HOME (default: Android Studio's JDK), ANDROID_HOME (default: the SDK
# Android Studio installs). Output: mobile/releases/.
# ============================================================================
set -euo pipefail

MOBILE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APK=false
[ "${1:-}" = --apk ] && APK=true

log()  { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
fail() { printf '\033[1;31mERROR: %s\033[0m\n' "$*" >&2; exit 1; }

export JAVA_HOME="${JAVA_HOME:-C:/Program Files/Android/Android Studio/jbr}"
export ANDROID_HOME="${ANDROID_HOME:-${LOCALAPPDATA:-$HOME/AppData/Local}/Android/Sdk}"
[ -x "$JAVA_HOME/bin/java" ] || [ -x "$JAVA_HOME/bin/java.exe" ] || fail "JDK not found in $JAVA_HOME"
[ -d "$ANDROID_HOME/platforms" ] || fail "Android SDK not found in $ANDROID_HOME"
KEYTOOL="$JAVA_HOME/bin/keytool"

PROPS="$HOME/.gradle/gradle.properties"
prop() { grep -E "^$1=" "$PROPS" 2>/dev/null | head -1 | cut -d= -f2-; }
STORE=$(prop TOPNET_UPLOAD_STORE_FILE)
[ -n "$STORE" ] || fail "TOPNET_UPLOAD_* missing from $PROPS: the build would not be accepted by Google Play"
[ -f "$STORE" ] || fail "upload key not found: $STORE"

cd "$MOBILE_DIR"
VERSION=$(node -p "require('./app.json').expo.version")
CODE=$(node -p "require('./app.json').expo.android.versionCode")
NAME="topnet-academy-$VERSION-$CODE"

# ---------------------------------------------------------------------------
# 1. Regenerate android/ from app.json (prebuild rewrites the npm scripts of
#    package.json: keep ours, the app runs in Expo Go during development)
# ---------------------------------------------------------------------------
log "Generating android/ ($VERSION, versionCode $CODE)"
cp package.json package.json.keep
trap 'mv -f package.json.keep package.json' EXIT
CI=1 npx expo prebuild --platform android --clean --no-install
mv -f package.json.keep package.json
trap - EXIT
grep -q TOPNET_UPLOAD_STORE_FILE android/app/build.gradle || fail "release signing not applied (plugins/with-release-signing.js)"

# ---------------------------------------------------------------------------
# 2. Build
# ---------------------------------------------------------------------------
TASKS=(app:bundleRelease)
$APK && TASKS+=(app:assembleRelease)
log "Building ${TASKS[*]}"
(cd android && ./gradlew --no-daemon "${TASKS[@]}")

# ---------------------------------------------------------------------------
# 3. Check the signature is the upload key's, then copy to releases/
# ---------------------------------------------------------------------------
fingerprint() { "$KEYTOOL" "$@" 2>/dev/null | grep -m1 'SHA256:' | awk '{print $2}'; }
EXPECTED=$(fingerprint -list -v -keystore "$STORE" -storepass "$(prop TOPNET_UPLOAD_STORE_PASSWORD)")
AAB=android/app/build/outputs/bundle/release/app-release.aab
GOT=$(fingerprint -printcert -jarfile "$AAB")
[ -n "$EXPECTED" ] && [ "$GOT" = "$EXPECTED" ] || fail "the .aab is not signed with the upload key ($GOT)"

mkdir -p releases
cp "$AAB" "releases/$NAME.aab"
$APK && cp android/app/build/outputs/apk/release/app-release.apk "releases/$NAME.apk"

log "Done: signed with the upload key ($EXPECTED)"
ls -l releases/"$NAME".*
