package com.blacklabs.cantera.admin

import android.app.Application
import com.blacklabs.cantera.admin.data.AccesoHuella
import com.blacklabs.cantera.admin.data.Conexion
import com.blacklabs.cantera.admin.data.FirebaseConfig
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.crashlytics.FirebaseCrashlytics

class CanteraApp : Application() {
    override fun onCreate() {
        super.onCreate()
        // Si hay google-services.json, Firebase ya se inicializó solo.
        if (FirebaseApp.getApps(this).isEmpty()) {
            FirebaseApp.initializeApp(this, FirebaseConfig.options)
        }
        // Estado de la red para el aviso «Sin conexión» y el marcador
        Conexion.iniciar(this)
        AccesoHuella.iniciar(this)
        // Liga cada reporte de Crashlytics a la cuenta (uid) para saber en qué teléfono pasó.
        // Solo el uid: el correo y el nombre no se mandan.
        val crashlytics = FirebaseCrashlytics.getInstance()
        FirebaseAuth.getInstance().addAuthStateListener { auth ->
            crashlytics.setUserId(auth.currentUser?.uid.orEmpty())
        }
    }
}
