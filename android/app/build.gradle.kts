plugins {
    id("com.android.application")
}

// Khoá ký truyền từ ngoài (-PleoStoreFile=... hoặc ~/.gradle/gradle.properties); không để trong repo.
val storePath = providers.gradleProperty("leoStoreFile").orNull

android {
    namespace = "com.leotv.app"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.leotv.app"
        minSdk = 23
        targetSdk = 36
        versionCode = 2
        versionName = "1.0.1"
    }

    signingConfigs {
        if (storePath != null) create("release") {
            storeFile = file(storePath)
            storePassword = providers.gradleProperty("leoStorePassword").orNull
            keyAlias = providers.gradleProperty("leoKeyAlias").orNull
            keyPassword = providers.gradleProperty("leoKeyPassword").orNull
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.findByName("release")
        }
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

// Chặn việc đóng gói ra app trắng khi chưa build giao diện web (npm run build:android).
val webIndex = layout.projectDirectory.file("src/main/assets/www/index.html").asFile
val checkWebAssets = tasks.register("checkWebAssets") {
    val index = webIndex
    doLast {
        if (!index.isFile) throw GradleException("Thiếu $index — chạy npm run build:android trước.")
    }
}
tasks.named("preBuild") { dependsOn(checkWebAssets) }

dependencies {
    val media3 = "1.11.2"
    implementation("androidx.media3:media3-exoplayer:$media3")
    implementation("androidx.media3:media3-exoplayer-hls:$media3")
    implementation("androidx.media3:media3-exoplayer-dash:$media3")
    implementation("androidx.media3:media3-datasource:$media3")
    implementation("androidx.webkit:webkit:1.15.0")
}
