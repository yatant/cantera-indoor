package com.blacklabs.cantera.admin.data

import com.google.firebase.FirebaseOptions

/**
 * Misma configuración que public/js/firebase-config.js.
 * Si registras la app Android en la consola de Firebase, puedes poner
 * google-services.json en app/ y esta configuración dejará de usarse.
 */
object FirebaseConfig {
    val options: FirebaseOptions = FirebaseOptions.Builder()
        .setApiKey("AIzaSyAHGDLrxRd4OxWk-ixOyN-wwvOra40mPMQ")
        .setApplicationId("1:671705256156:web:7a2a499fe19f39c0c8e419")
        .setProjectId("cantera-indoor")
        .setStorageBucket("cantera-indoor.firebasestorage.app")
        .setGcmSenderId("671705256156")
        .setDatabaseUrl("https://cantera-indoor-default-rtdb.firebaseio.com/")
        .build()
}
