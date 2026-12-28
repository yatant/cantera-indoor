plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
    // Crashlytics: reporta a Firebase cuando la app se cierra sola (consola → Crashlytics).
    alias(libs.plugins.firebase.crashlytics)
}

// Si colocas tu google-services.json (descargado de la consola de Firebase) en esta carpeta,
// se usará automáticamente. Si no, la app usa la configuración de FirebaseConfig.kt.
if (file("google-services.json").exists()) {
    apply(plugin = "com.google.gms.google-services")
}

android {
    namespace = "com.blacklabs.cantera.admin"
    compileSdk {
        version = release(37)
    }

    defaultConfig {
        applicationId = "com.blacklabs.cantera.admin"
        minSdk = 26
        targetSdk = 36
        versionCode = 3
        versionName = "1.2.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        compose = true
    }

    // Las pruebas de UI (Compose) corren en la JVM con Robolectric: no necesitan emulador y van en CI.
    testOptions {
        unitTests.isIncludeAndroidResources = true
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.core.splashscreen)
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    // Instala el perfil de arranque (src/main/baseline-prof.txt y los de Compose) aunque la app no venga de Play:
    // el código que más se usa llega ya compilado y la app abre y se desplaza sin trabarse.
    implementation(libs.androidx.profileinstaller)

    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.ui.graphics)
    implementation(libs.androidx.compose.ui.tooling.preview)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.material3.navigation.suite)
    implementation(libs.androidx.compose.material3.adaptive)
    implementation(libs.androidx.compose.material3.adaptive.layout)
    implementation(libs.androidx.compose.material3.adaptive.navigation)
    implementation(libs.androidx.compose.material.icons.extended)
    debugImplementation(libs.androidx.compose.ui.tooling)

    implementation(platform(libs.firebase.bom))
    implementation(libs.firebase.auth)
    implementation(libs.firebase.firestore)
    // Marcador en vivo (en_vivo/{cancha}): Realtime Database no cobra por lectura (ver EnVivoRepository).
    implementation(libs.firebase.database)
    implementation(libs.firebase.crashlytics)
    implementation(libs.kotlinx.coroutines.play.services)

    // Fotos de los productos (catálogo y caja), con caché en disco para verlas sin conexión
    implementation(libs.coil.compose)
    implementation(libs.coil.network.okhttp)

    // Leer códigos de barras con la cámara (caja y catálogo): lo hace Google Play Services, sin pedir permiso de cámara.
    implementation(libs.play.services.code.scanner)

    // Transmisión en vivo a Facebook, YouTube u otro servidor RTMP (ui/transmision/): cámara, micrófono y envío.
    implementation(libs.rootencoder.library)

    testImplementation(libs.junit)
    testImplementation(libs.robolectric)
    testImplementation(libs.androidx.test.ext.junit)
    testImplementation(platform(libs.androidx.compose.bom))
    testImplementation(libs.androidx.compose.ui.test.junit4)
    debugImplementation(libs.androidx.compose.ui.test.manifest)
}
