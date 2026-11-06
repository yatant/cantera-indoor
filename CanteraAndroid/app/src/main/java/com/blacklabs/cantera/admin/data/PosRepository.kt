package com.blacklabs.cantera.admin.data

import com.google.firebase.Firebase
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldPath
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.MetadataChanges
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.SetOptions
import com.google.firebase.firestore.firestore
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.shareIn
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withTimeoutOrNull

/**
 * Lecturas y escrituras del punto de venta (colecciones `pos_*`, ver POS.md en la raíz del repo).
 * Lo usan la caja (catálogo y cobro) y la sección Tienda de los administradores
 * (estadísticas, ventas, catálogo e inventario), igual que la web /pos.
 */
class PosRepository(private val db: FirebaseFirestore = Firebase.firestore) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val productosRef get() = db.collection("pos_productos")
    private val ventasRef get() = db.collection("pos_ventas")
    private val movimientosRef get() = db.collection("pos_movimientos")
    private fun resumenDiarioRef(dia: String) = db.collection("pos_resumen_diario").document(dia)
    private fun resumenMensualRef(mes: String) = db.collection("pos_resumen_mensual").document(mes)

    /** Catálogo completo (también inactivos). [delServidor] es false mientras viene de la copia local. */
    data class Catalogo(val productos: List<Producto>, val delServidor: Boolean)

    /**
     * Todos los productos, ordenados por nombre, en vivo. Es un solo listener compartido por la caja,
     * el catálogo, el inventario y las estadísticas: la primera carga cuesta una lectura por producto y
     * después solo se cobran los que cambian. Sin conexión sale de la copia local del dispositivo.
     */
    val catalogo: SharedFlow<Catalogo> = callbackFlow {
        val registration = productosRef.addSnapshotListener(MetadataChanges.INCLUDE) { snap, error ->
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
    }.shareIn(scope, SharingStarted.WhileSubscribed(5_000), replay = 1)

    // ---------- Caja ----------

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

    // ---------- Catálogo (admin) ----------

    private fun productoCampos(p: Producto) = mapOf(
        "nombre" to p.nombre.trim(),
        "codigo" to p.codigo.trim(),
        "categoria" to p.categoria.trim().ifBlank { SIN_CATEGORIA },
        "precioCent" to p.precioCent,
        "costoCent" to p.costoCent,
        "stockMinimo" to p.stockMinimo,
        "activo" to p.activo,
        "actualizado" to FieldValue.serverTimestamp(),
    )

    /** Alta de producto. Si trae stock inicial, queda también en el historial de inventario. */
    suspend fun crearProducto(p: Producto, usuario: Usuario) {
        val ref = productosRef.document()
        db.runBatch { b ->
            b.set(ref, productoCampos(p) + mapOf("stock" to p.stock, "creado" to FieldValue.serverTimestamp()))
            if (p.stock > 0) {
                b.set(movimientosRef.document(), movimientoCampos(ref.id, p.nombre.trim(), TipoMovimiento.Inicial, p.stock, 0, p.stock, "", usuario, null))
            }
        }.await()
    }

    /** Edita los datos del producto. El stock no: ese cambia con ventas y movimientos de inventario. */
    suspend fun guardarProducto(p: Producto) {
        productosRef.document(p.id).update(productoCampos(p)).await()
    }

    // ---------- Inventario (admin) ----------

    private fun movimientoCampos(
        productoId: String, nombre: String, tipo: TipoMovimiento, cantidad: Long,
        antes: Long, despues: Long, nota: String, usuario: Usuario, costoCent: Long?,
    ) = buildMap {
        put("productoId", productoId); put("nombre", nombre); put("tipo", tipo.value)
        put("cantidad", cantidad); put("stockAntes", antes); put("stockDespues", despues); put("nota", nota)
        costoCent?.let { put("costoCent", it) }
        put("usuarioId", usuario.uid); put("usuarioNombre", usuario.nombreVisible)
        put("fecha", FieldValue.serverTimestamp())
    }

    /**
     * Entrada (compra), merma o ajuste por conteo físico, en una transacción junto con su movimiento.
     * - Entrada: suma [cantidad]; con [costoCent] actualiza el costo del producto.
     * - Merma: resta [cantidad].
     * - Ajuste: deja el stock en [cantidad] (lo que se contó).
     */
    suspend fun moverInventario(productoId: String, tipo: TipoMovimiento, cantidad: Long, nota: String, usuario: Usuario, costoCent: Long? = null) {
        val ref = productosRef.document(productoId)
        db.runTransaction { tx ->
            val snap = tx.get(ref)
            if (!snap.exists()) error("El producto ya no existe")
            val antes = snap.getLong("stock") ?: 0
            val delta = when (tipo) {
                TipoMovimiento.Entrada, TipoMovimiento.Inicial -> cantidad
                TipoMovimiento.Merma -> -cantidad
                TipoMovimiento.Ajuste -> cantidad - antes
            }
            if (delta == 0L) error("El stock ya es $antes; no hay nada que ajustar")
            val cambios = mutableMapOf<String, Any>("stock" to FieldValue.increment(delta), "actualizado" to FieldValue.serverTimestamp())
            if (tipo == TipoMovimiento.Entrada && costoCent != null) cambios["costoCent"] = costoCent
            tx.update(ref, cambios)
            tx.set(movimientosRef.document(), movimientoCampos(productoId, snap.getString("nombre").orEmpty(), tipo, delta, antes, antes + delta, nota, usuario, costoCent))
        }.await()
    }

    fun movimientos(n: Long = 40): Flow<List<Movimiento>> = callbackFlow {
        val registration = movimientosRef.orderBy("fecha", Query.Direction.DESCENDING).limit(n)
            .addSnapshotListener { snap, error ->
                if (error != null) {
                    close(error)
                    return@addSnapshotListener
                }
                trySend(snap?.documents.orEmpty().map { movimientoFrom(it.id, it.data.orEmpty()) })
            }
        awaitClose { registration.remove() }
    }

    // ---------- Ventas (admin) ----------

    data class PaginaVentas(val ventas: List<VentaGuardada>, val ultimo: DocumentSnapshot?, val hayMas: Boolean)

    /** Ventas de un día, de la más reciente a la más antigua, de [n] en [n]. */
    suspend fun ventasDelDia(dia: String, despuesDe: DocumentSnapshot? = null, n: Long = 40): PaginaVentas {
        var q = ventasRef.whereEqualTo("dia", dia).orderBy("fecha", Query.Direction.DESCENDING)
        if (despuesDe != null) q = q.startAfter(despuesDe)
        val snap = q.limit(n).get().await()
        return PaginaVentas(
            ventas = snap.documents.map { ventaFrom(it.id, it.data.orEmpty()) },
            ultimo = snap.documents.lastOrNull(),
            hayMas = snap.size().toLong() == n,
        )
    }

    /**
     * Cancela una venta en una transacción: la marca como cancelada (no se borra), resta de los resúmenes
     * de su día y su mes exactamente lo que sumó, cuenta la cancelación y regresa el stock.
     */
    suspend fun cancelarVenta(ventaId: String, motivo: String, usuario: Usuario) {
        val ref = ventasRef.document(ventaId)
        db.runTransaction { tx ->
            val snap = tx.get(ref)
            if (!snap.exists()) error("La venta no existe")
            val v = ventaFrom(snap.id, snap.data.orEmpty())
            if (v.cancelada) error("Esta venta ya estaba cancelada")

            tx.update(
                ref,
                mapOf(
                    "estado" to "cancelada", "canceladaPor" to usuario.uid,
                    "canceladaEn" to FieldValue.serverTimestamp(), "motivoCancelacion" to motivo.trim(),
                ),
            )
            val cancelacion = mapOf("cancelaciones" to mapOf("tickets" to 1L, "cent" to v.totalCent))
            tx.set(resumenDiarioRef(v.dia), incrementos(ResumenPos.diario(v, -1) + cancelacion), SetOptions.merge())
            tx.set(resumenMensualRef(v.mes), incrementos(ResumenPos.mensual(v, -1) + cancelacion), SetOptions.merge())
            v.items.groupBy { it.productoId }.forEach { (id, items) ->
                tx.update(productosRef.document(id), "stock", FieldValue.increment(items.sumOf { it.cantidad }))
            }
        }.await()
    }

    // ---------- Resúmenes (estadísticas) ----------

    /** Un resumen leído: id ("2026-11-06" o "2026-11") y sus datos. */
    data class Resumen(val id: String, val datos: Map<String, Any?>)

    /** Resúmenes de [desde] a [hasta]. Un día o un mes = 1 lectura; una semana = 7; un año = 12. */
    suspend fun leerResumenes(mensual: Boolean, desde: String, hasta: String): List<Resumen> {
        val col = db.collection(if (mensual) "pos_resumen_mensual" else "pos_resumen_diario")
        if (desde == hasta) {
            val s = col.document(desde).get().await()
            return listOfNotNull(s.data?.let { Resumen(s.id, it) })
        }
        val snap = col.whereGreaterThanOrEqualTo(FieldPath.documentId(), desde)
            .whereLessThanOrEqualTo(FieldPath.documentId(), hasta).get().await()
        return snap.documents.map { Resumen(it.id, it.data.orEmpty()) }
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
