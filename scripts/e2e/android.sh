#!/usr/bin/env bash
# Tests of the real Android app in an emulator (tests/android). Arguments go to
# Playwright, e.g. `pnpm test:android:e2e -g killed`.
#
#   SHOW=1            # with the phone's window on the desktop
#   KEEP_UP=1         # leave the phone and the stack running afterwards
#   E2E_REUSE_BUILD=1 # test the last site build and the last APK again
#
# Needs the packages android-emulator and android-google-apis-x86-64-system-image.
set -euo pipefail
cd "$(dirname "$0")/../.."

export ANDROID_HOME="${ANDROID_HOME:-/opt/android-sdk}"
export NDK_HOME="${NDK_HOME:-$ANDROID_HOME/ndk/27.0.12077973}"
export JAVA_HOME="${ANDROID_JAVA_HOME:-/usr/lib/jvm/java-21-openjdk}"
export ANDROID_SERIAL=emulator-5580
AVD=bocken-e2e
ADB="$ANDROID_HOME/platform-tools/adb"
EMULATOR="$ANDROID_HOME/emulator/emulator"
APK=src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk
COMPOSE="docker compose -f docker-compose.test.yml"

if ! "$EMULATOR" -list-avds 2>/dev/null | grep -qx "$AVD"; then
	image=$(cd "$ANDROID_HOME/system-images" 2>/dev/null && ls -d android-*/google_apis/x86_64 2>/dev/null | sort -V | tail -1 || true)
	[[ -n "$image" ]] || { echo "❌ No system image. Install android-google-apis-x86-64-system-image." >&2; exit 1; }
	echo "📱 Creating the test phone ($image)…"
	echo no | "$ANDROID_HOME/cmdline-tools/latest/bin/avdmanager" create avd -n "$AVD" \
		-k "system-images;${image//\//;}" -d pixel_9a > /dev/null
fi

bash scripts/e2e/build.sh

if [[ "${E2E_REUSE_BUILD:-0}" != "1" || ! -f $APK ]]; then
	echo "📦 Building the app for the test server…"
	# Only what the emulator runs, and pointed at localhost: never deployed.
	log=$(mktemp)
	pnpm tauri android build --debug --apk --target x86_64 --config src-tauri/tauri.e2e.conf.json > "$log" 2>&1 \
		|| { tail -40 "$log"; exit 1; }
	rm "$log"
fi

cleanup() {
	[[ "${KEEP_UP:-0}" == "1" ]] && return
	echo "🧹 Stopping the phone and the test stack…"
	"$ADB" emu kill > /dev/null 2>&1 || true
	$COMPOSE down -v > /dev/null 2>&1
}
trap cleanup EXIT

set -a; # shellcheck disable=SC1091
source .env.test; set +a
echo "🐳 Starting the test stack…"
$COMPOSE up -d --wait > /dev/null 2>&1
node scripts/e2e/provision-authentik.mjs > /dev/null
node scripts/e2e/clone-dev.mjs > /dev/null
node scripts/e2e/seed.mjs > /dev/null

if ! timeout 5 "$ADB" get-state > /dev/null 2>&1; then
	echo "📱 Starting the phone…"
	# No DNS: the app must not reach the real bocken.org. It gets to the test server
	# through `adb reverse`.
	args=(-avd "$AVD" -port 5580 -no-audio -no-boot-anim -no-snapshot -dns-server 127.0.0.1 -memory 3072)
	if [[ "${SHOW:-0}" == "1" ]]; then args+=(-gpu host); else args+=(-no-window -gpu swiftshader_indirect); fi
	setsid "$EMULATOR" "${args[@]}" > "${TMPDIR:-/tmp}/bocken-e2e-emulator.log" 2>&1 < /dev/null &
	for _ in $(seq 90); do
		[[ "$(timeout 4 "$ADB" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" == "1" ]] && break
		sleep 2
	done
fi
if timeout 10 "$ADB" shell ping -c1 -W2 bocken.org > /dev/null 2>&1; then
	echo "❌ This phone reaches the real bocken.org. Close it and run again." >&2
	exit 1
fi
"$ADB" shell svc power stayon true
"$ADB" reverse tcp:4173 tcp:4173 > /dev/null
"$ADB" install -r -g "$APK" > /dev/null

echo "🤖 Running the tests…"
pnpm exec playwright test -c playwright.android.config.ts "$@"
