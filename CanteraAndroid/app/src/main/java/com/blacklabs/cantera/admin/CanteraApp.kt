package com.blacklabs.cantera.admin

import android.app.Application
import com.blacklabs.cantera.admin.data.FirebaseConfig
import com.google.firebase.FirebaseApp

class CanteraApp : Application() {
    override fun onCreate() {
        super.onCreate()
        // Si hay google-services.json, Firebase ya se inicializó solo.
        if (FirebaseApp.getApps(this).isEmpty()) {
            FirebaseApp.initializeApp(this, FirebaseConfig.options)
        }
    }
}
