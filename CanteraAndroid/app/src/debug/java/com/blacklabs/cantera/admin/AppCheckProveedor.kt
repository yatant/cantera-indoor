package com.blacklabs.cantera.admin

import com.google.firebase.appcheck.AppCheckProviderFactory
import com.google.firebase.appcheck.debug.DebugAppCheckProviderFactory

/**
 * APK de prueba (debug): Play Integrity no reconoce apps instaladas a mano, así que se usa un
 * token de depuración. Cada teléfono genera el suyo la primera vez y lo imprime en logcat:
 *   adb logcat -d | grep "debug secret"
 * Regístralo en Firebase Console → App Check → Cantera Admin → Administrar tokens de depuración.
 */
internal val appCheckProveedor: AppCheckProviderFactory = DebugAppCheckProviderFactory.getInstance()
