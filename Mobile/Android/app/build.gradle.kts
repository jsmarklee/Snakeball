import java.util.Properties
import java.io.FileInputStream

plugins {
    alias(libs.plugins.android.application)
}

// Load release signing credentials from ../keystore.properties (gitignored).
// Uploadable bundles fail closed when it is absent. CI/devs may opt into a clearly
// non-uploadable R8 validation build with -PallowDebugReleaseSigning=true.
val keystorePropertiesFile = rootProject.file("keystore.properties")
val keystoreProperties = Properties().apply {
    if (keystorePropertiesFile.exists()) {
        load(FileInputStream(keystorePropertiesFile))
    }
}
val allowDebugReleaseSigning = providers.gradleProperty("allowDebugReleaseSigning").orNull == "true"

android {
    namespace = "studio.hodgepodge.snakeball"
    compileSdk = 36

    defaultConfig {
        applicationId = "studio.hodgepodge.snakeball"
        minSdk = 24
        targetSdk = 36
        versionCode = 1
        versionName = "1.0.0"

        // AdMob app ID injected into AndroidManifest via ${admobAppId}.
        // Default (debug) = Google's official TEST app id so QA builds never touch a
        // real account. The release buildType below overrides it.
        // Keep this consistent with the ad UNIT ids gated by BuildConfig.DEBUG in MainActivity.
        manifestPlaceholders["admobAppId"] = "ca-app-pub-3940256099942544~3347511713"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    signingConfigs {
        create("release") {
            if (keystorePropertiesFile.exists()) {
                val props = keystoreProperties
                val storeFilePath = props["storeFile"] as? String
                if (storeFilePath != null) {
                    storeFile = rootProject.file(storeFilePath)
                }
                storePassword = props["storePassword"] as? String
                keyAlias = props["keyAlias"] as? String
                keyPassword = props["keyPassword"] as? String
            }
        }
    }

    buildTypes {
        release {
            // Real AdMob app id (Snakeball Android). Debug default stays Google's test id.
            manifestPlaceholders["admobAppId"] = "ca-app-pub-1020671244071695~8130410068"
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            // The task gate below prevents a normal bundleRelease from using this debug
            // fallback. It exists only for explicit local R8 validation builds.
            signingConfig = if (keystorePropertiesFile.exists()) {
                signingConfigs.getByName("release")
            } else {
                signingConfigs.getByName("debug")
            }
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        buildConfig = true
    }
}

// Never produce an upload-looking AAB with the debug key by accident. Local release/R8
// validation can opt in explicitly with -PallowDebugReleaseSigning=true.
tasks.matching { it.name == "bundleRelease" }.configureEach {
    doFirst {
        if (!keystorePropertiesFile.exists() && !allowDebugReleaseSigning) {
            throw GradleException(
                "Release signing is not configured. Create Mobile/Android/keystore.properties " +
                    "or pass -PallowDebugReleaseSigning=true for a non-uploadable validation build."
            )
        }
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.activity)
    implementation(libs.androidx.webkit)
    implementation(libs.billing.ktx)
    implementation(libs.play.services.ads)
    implementation(libs.play.services.games.v2)
    testImplementation(libs.junit)
    androidTestImplementation(libs.androidx.junit)
    androidTestImplementation(libs.androidx.espresso.core)
}
