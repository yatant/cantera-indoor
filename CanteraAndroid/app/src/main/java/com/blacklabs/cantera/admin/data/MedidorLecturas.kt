package com.blacklabs.cantera.admin.data

import android.util.Log
import com.blacklabs.cantera.admin.domain.Lecturas
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.QuerySnapshot

/**
 * Cuenta cuántas lecturas cobra Firestore (aprox.) por módulo mientras la app está abierta.
 * Cada escucha de los repositorios llama a [contar] con lo que le llega. Se ve en Logcat con la
 * etiqueta «Lecturas» (`adb logcat -s Lecturas`): cada respuesta y el acumulado por módulo.
 * Espejo de public/js/admin/comun/lecturas.js del panel (?medir → lecturasPanel()).
 */
object MedidorLecturas {
    private const val ETIQUETA = "Lecturas"
    private val medidor = Lecturas.Medidor()

    /** Si la respuesta anterior de cada escucha (por consulta o documento) venía de la copia local. */
    private val anteriores = mutableMapOf<Any, Boolean>()

    fun contar(modulo: String, snap: QuerySnapshot?) {
        snap ?: return
        val desdeCache = snap.metadata.isFromCache
        val anterior = synchronized(anteriores) { anteriores.put(snap.query, desdeCache) }
        anotar(modulo, Lecturas.de(desdeCache, true, anterior, snap.size(), snap.documentChanges.size))
    }

    fun contar(modulo: String, snap: DocumentSnapshot?) {
        snap ?: return
        anotar(modulo, Lecturas.de(snap.metadata.isFromCache, false))
    }

    /** Para lecturas sueltas (`get()`): [n] documentos que llegaron del servidor. */
    fun contarGet(modulo: String, desdeCache: Boolean, n: Int) = anotar(modulo, if (desdeCache) 0 else maxOf(1, n))

    fun resumen(): Map<String, Int> = medidor.resumen()

    private fun anotar(modulo: String, n: Int) {
        if (n <= 0) return
        medidor.sumar(modulo, n)
        runCatching { Log.d(ETIQUETA, "$modulo +$n · ${medidor.resumen()}") }
    }
}
