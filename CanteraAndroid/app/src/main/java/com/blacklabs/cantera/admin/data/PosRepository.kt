package com.blacklabs.cantera.admin.data

import com.google.firebase.Firebase
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.MetadataChanges
import com.google.firebase.firestore.SetOptions
import com.google.firebase.firestore.firestore
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withTimeoutOrNull

/**
 * Lecturas y escrituras del punto de venta (colecciones `pos_*`, ver POS.md en la raíz del repo).
 * La caja solo lee el catálogo y registra ventas; catálogo, inventario y estadísticas se manejan en la web.
 */
class PosRepository(private val db: FirebaseFirestore = Firebase.firestore) {
    private val productosRef get() = db.collection("pos_productos")
    private val ventasRef get() = db.collection("pos_ventas")
    private fun resumenDiarioRef(dia: String) = db.collection("pos_resumen_diario").document(dia)
    private fun resumenMensualRef(mes: String) = db.collection("pos_resumen_mensual").document(mes)

    /** Catálogo para la caja. [delServidor] es false mientras viene de la copia local (sin conexión). */
    data class Catalogo(val productos: List<Producto>, val delServidor: Boolean)

    /**
     * Productos activos, ordenados por nombre. Se escucha en vivo para ver al momento los cambios de
     * precio hechos en la web: la primera carga cuesta una lectura por producto y después solo se cobran
     * los productos que cambian. Sin conexión sale de la copia local del dispositivo.
     */
    fun catalogo(): Flow<Catalogo> = callbackFlow {
        val registration = productosRef.whereEqualTo("activo", true)
            .addSnapshotListener(MetadataChanges.INCLUDE) { snap, error ->
                if (error != null) {
                    close(error)
                    return@addSnapshotListener
                }
                val lista = snap?.documents.orEmpty()
                    .map { productoFrom(it.id, it.data.orEmpty()) }
                    .sortedBy { it.nombre.lowercase() }
                trySend(Catalogo(lista, delServidor = snap?.metadata?.isFromCache == false))
            }
        awaitClose { registration.remove() }
    }

    /**
     * Registra la venta en un solo batch (todo o nada): el ticket, lo que suma a los resúmenes del
     * día y del mes, y el stock de cada producto. Funciona sin conexión: Firestore la guarda en el
     * dispositivo y la sube sola al volver la conexión.
     *
     * Devuelve true si el servidor ya la confirmó y false si quedó guardada para subirse después.
     * Si el servidor la rechaza más tarde (p. ej. le quitaron el permiso al cajero), se llama [onRechazoTardio].
     */
    suspend fun registrarVenta(venta: VentaNueva, onRechazoTardio: (Exception) -> Unit): Boolean {
        val ventaRef = ventasRef.document()
        val batch = db.batch()
        batch.set(ventaRef, venta.toMap() + ("fecha" to FieldValue.serverTimestamp()))
        // `ultimaVenta` liga cada resumen con este ticket: las reglas no aceptan uno sin el otro.
        batch.set(
            resumenDiarioRef(venta.dia),
            incrementos(ResumenPos.diario(venta)) + ("ultimaVenta" to ventaRef.id),
            SetOptions.merge(),
        )
        batch.set(
            resumenMensualRef(venta.mes),
            incrementos(ResumenPos.mensual(venta)) + ("ultimaVenta" to ventaRef.id),
            SetOptions.merge(),
        )
        venta.items.groupBy { it.productoId }.forEach { (id, items) ->
            batch.update(productosRef.document(id), "stock", FieldValue.increment(-items.sumOf { it.cantidad }))
        }

        val task = batch.commit()
        val confirmada = withTimeoutOrNull(CONFIRMACION_MS) { task.await(); true } ?: false
        if (!confirmada) task.addOnFailureListener(onRechazoTardio)
        return confirmada
    }

    companion object {
        /** Cuánto se espera al servidor antes de dar la venta por "guardada sin conexión". */
        private const val CONFIRMACION_MS = 4_000L

        val instance: PosRepository by lazy { PosRepository() }

        /** Cambia los números por `FieldValue.increment` (también dentro de mapas); los textos se quedan igual. */
        fun incrementos(m: Map<String, Any>): Map<String, Any> = m.mapValues { (_, v) ->
            when (v) {
                is Map<*, *> -> @Suppress("UNCHECKED_CAST") incrementos(v as Map<String, Any>)
                is Long -> FieldValue.increment(v)
                is Int -> FieldValue.increment(v.toLong())
                else -> v
            }
        }
    }
}
