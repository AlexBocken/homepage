plugins {
    // Same versions as gen/android/build.gradle.kts
    id("com.android.library") version "8.11.0"
    id("org.jetbrains.kotlin.android") version "1.9.25"
}

val app = "../gen/android/app/src/main"

android {
    namespace = "org.bocken.app"
    compileSdk = 36
    defaultConfig { minSdk = 24 }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_1_8
        targetCompatibility = JavaVersion.VERSION_1_8
    }
    kotlinOptions { jvmTarget = "1.8" }
    sourceSets["main"].apply {
        // Everything but MainActivity, which needs Tauri; src/main has a stand-in.
        java.srcDir("$app/java")
        kotlin.srcDir("$app/java")
        res.srcDir("$app/res")
    }
    testOptions {
        unitTests.isIncludeAndroidResources = true
        unitTests.all { it.testLogging { events("failed"); exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL } }
    }
}

tasks.withType<org.jetbrains.kotlin.gradle.tasks.KotlinCompile>().configureEach {
    exclude { it.file.path.contains("gen/android") && (it.name == "MainActivity.kt" || it.path.contains("generated")) }
}

dependencies {
    implementation("androidx.appcompat:appcompat:1.7.1")
    implementation("androidx.webkit:webkit:1.14.0")
    implementation("com.google.android.material:material:1.12.0")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.18.1")
    testImplementation("androidx.test:core:1.6.1")
}
