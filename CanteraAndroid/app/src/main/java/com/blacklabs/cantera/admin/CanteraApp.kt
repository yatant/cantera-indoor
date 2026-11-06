package com.blacklabs.cantera.admin

import android.app.Application
import com.blacklabs.cantera.admin.data.FirebaseConfig
import com.google.firebase.FirebaseApp
import com.google.firebase.appcheck.FirebaseAppCheck
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.crashlytics.FirebaseCrashlytics

class CanteraApp : Application() {
    override fun onCreate() {
        super.onCreate()
        // Si hay google-services.json, Firebase ya se inicializó solo.
        if (FirebaseApp.getApps(this).isEmpty()) {
            FirebaseApp.initializeApp(this, FirebaseConfig.options)
        }
        // App Check: antes de cualquier lectura, para que todas lleven su "pase".
        FirebaseAppCheck.getInstance().installAppCheckProviderFactory(appCheckProveedor)
        // Liga cada reporte de Crashlytics a la cuenta (uid) para saber en qué teléfono pasó.
        // Solo el uid: el correo y el nombre no se mandan.
        val crashlytics = FirebaseCrashlytics.getInstance()
        FirebaseAuth.getInstance().addAuthStateListener { auth ->
            crashlytics.setUserId(auth.currentUser?.uid.orEmpty())
        }
    }
}
