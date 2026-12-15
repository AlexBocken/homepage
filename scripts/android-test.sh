#!/usr/bin/env bash
# Runs the tests for the Android app's Kotlin code (src-tauri/android-tests) on this
# machine: no device, emulator or Tauri build needed. Arguments go to Gradle, e.g.
#   bash scripts/android-test.sh --tests '*Service*'
set -euo pipefail
cd "$(dirname "$0")/.."

export ANDROID_HOME="${ANDROID_HOME:-/opt/android-sdk}"
# Gradle 8 and Robolectric need 21; the system default may be newer.
export JAVA_HOME="${ANDROID_JAVA_HOME:-/usr/lib/jvm/java-21-openjdk}"

exec src-tauri/gen/android/gradlew -p src-tauri/android-tests testDebugUnitTest --console=plain "$@"
