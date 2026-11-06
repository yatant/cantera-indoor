package com.blacklabs.cantera.admin.data

import com.google.firebase.FirebaseOptions

/**
 * Mismo proyecto que public/js/firebase-config.js, pero con el id de la app Android
 * registrada ("Cantera Admin"): Crashlytics necesita un id de Android, no el de la web.
 * Si pones google-services.json en app/, esta configuración deja de usarse.
 */
object FirebaseConfig {
    val options: FirebaseOptions = FirebaseOptions.Builder()
        .setApiKey("AIzaSyAHGDLrxRd4OxWk-ixOyN-wwvOra40mPMQ")
        .setApplicationId("1:671705256156:android:3d5bb68409cd7f64c8e419")
        .setProjectId("cantera-indoor")
        .setStorageBucket("cantera-indoor.firebasestorage.app")
        .setGcmSenderId("671705256156")
        .setDatabaseUrl("https://cantera-indoor-default-rtdb.firebaseio.com/")
        .build()
}
