package com.blacklabs.cantera.admin

import com.google.firebase.appcheck.AppCheckProviderFactory
import com.google.firebase.appcheck.playintegrity.PlayIntegrityAppCheckProviderFactory

/**
 * Versión firmada (release): Play Integrity confirma que es la app original, sin modificar
 * y en un teléfono real. Requiere la huella SHA-256 de la llave de firma en Firebase Console.
 */
internal val appCheckProveedor: AppCheckProviderFactory = PlayIntegrityAppCheckProviderFactory.getInstance()
