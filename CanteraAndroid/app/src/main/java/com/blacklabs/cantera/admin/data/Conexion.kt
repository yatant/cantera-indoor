package com.blacklabs.cantera.admin.data

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import com.google.firebase.FirebaseNetworkException
import com.google.firebase.firestore.FirebaseFirestoreException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Trabajo sin conexión. Firestore guarda las escrituras en el teléfono y las sube solas al volver internet;
 * aquí está el estado de la red para el aviso «Sin conexión» y para que el marcador guarde el resultado en
 * cuanto regresa. Igual que public/js/admin/comun/conexion.js del panel web. Ver README → «Sin conexión».
 */
object Conexion {
    /** Aviso fijo mientras no hay internet. Mismo texto que el panel web. */
    const val TEXTO_SIN_CONEXION = "Sin conexión. La caja y los cobros siguen funcionando y se suben solos al volver internet."

    private val _enLinea = MutableStateFlow(true)
    val enLinea: StateFlow<Boolean> = _enLinea.asStateFlow()

    private var iniciada = false

    /** Empieza a escuchar la red (una vez, desde CanteraApp). */
    fun iniciar(context: Context) {
        if (iniciada) return
        iniciada = true
        val cm = context.getSystemService(ConnectivityManager::class.java) ?: return
        _enLinea.value = cm.activeNetwork?.let { cm.getNetworkCapabilities(it) }?.tieneInternet() ?: false
        runCatching {
            cm.registerDefaultNetworkCallback(object : ConnectivityManager.NetworkCallback() {
                override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) { _enLinea.value = caps.tieneInternet() }
                override fun onLost(network: Network) { _enLinea.value = false }
            })
        }
    }

    private fun NetworkCapabilities.tieneInternet() = hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)

    /** ¿El error es de falta de conexión (se puede reintentar al volver internet)? */
    fun esSinConexion(e: Throwable): Boolean = when (e) {
        is FirebaseNetworkException -> true
        is FirebaseFirestoreException -> e.code == FirebaseFirestoreException.Code.UNAVAILABLE ||
            e.code == FirebaseFirestoreException.Code.DEADLINE_EXCEEDED
        else -> e.message?.contains("offline", ignoreCase = true) == true
    }
}
