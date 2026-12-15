// Tests for the app's own Kotlin code (tracking, workout notification, bridge).
//
// A project of its own rather than src/test in gen/android: that one only resolves
// after a full `tauri android build`, and the build script may delete and regenerate
// it. This compiles the same source files, without Tauri and Rust.
//
//   pnpm test:android
pluginManagement {
    repositories { google(); mavenCentral(); gradlePluginPortal() }
}
dependencyResolutionManagement {
    repositories { google(); mavenCentral() }
}
rootProject.name = "bocken-android-tests"
