package com.blacklabs.cantera.admin.data

import com.google.firebase.Firebase
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.firestore
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import java.time.LocalDate
import java.time.LocalDateTime

/**
 * Proveedores, compras y cuentas por pagar (admin). Mismas escrituras que la web
 * (public/js/admin/tienda/datos.js → «Proveedores, compras y cuentas por pagar»). Ver POS.md.
 */
class ComprasRepository(private val db: FirebaseFirestore = Firebase.firestore) {
    private val proveedoresRef get() = db.collection("pos_proveedores")
    private val comprasRef get() = db.collection("pos_compras")
    private val pagosRef get() = db.collection("pos_pagos_proveedor")
    private val productosRef get() = db.collection("pos_productos")
    private val movimientosRef get() = db.collection("pos_movimientos")

    private fun <T> Query.escuchar(map: (String, Map<String, Any?>) -> T): Flow<List<T>> = callbackFlow {
        val registration = addSnapshotListener { snap, error ->
            MedidorLecturas.contar("tienda", snap)
            if (error != null) {
                close(error)
                return@addSnapshotListener
            }
            trySend(snap?.documents.orEmpty().map { map(it.id, it.data.orEmpty()) })
        }
        awaitClose { registration.remove() }
    }

    // ---------- Proveedores ----------

    fun proveedores(): Flow<List<Proveedor>> = proveedoresRef.escuchar(::proveedorFrom)

    /** [p] con id vacío = proveedor nuevo. No se borran: se desactivan. */
    suspend fun guardarProveedor(p: Proveedor) {
        val ref = if (p.id.isEmpty()) proveedoresRef.document() else proveedoresRef.document(p.id)
        ref.set(p.toMap() + ("actualizado" to FieldValue.serverTimestamp())).await()
    }

    // ---------- Compras ----------

    fun comprasDelMes(mes: String): Flow<List<Compra>> = comprasRef.whereEqualTo("mes", mes).escuchar(::compraFrom)

    /** Compras de un mes, leídas una vez (para el libro del contador en Resultados). */
    suspend fun leerComprasDelMes(mes: String): List<Compra> =
        comprasRef.whereEqualTo("mes", mes).get().await().documents.map { compraFrom(it.id, it.data.orEmpty()) }

    /** Compras a crédito con saldo: las cuentas por pagar. */
    fun comprasPendientes(): Flow<List<Compra>> = comprasRef.whereEqualTo("estado", EstadoCompra.Pendiente.value).escuchar(::compraFrom)

    suspend fun pagosDeCompra(compraId: String): List<PagoProveedor> =
        pagosRef.whereEqualTo("compraId", compraId).get().await().documents
            .map { pagoProveedorFrom(it.id, it.data.orEmpty()) }.sortedBy { it.fechaLocal }

    /** Pagos del cajón de un turno (para el corte). El cajero solo puede leer los de sus turnos. */
    suspend fun pagosDelTurno(turnoId: String, cajeroId: String): List<PagoProveedor> =
        pagosRef.whereEqualTo("turnoId", turnoId).whereEqualTo("cajeroId", cajeroId).get().await().documents
            .map { pagoProveedorFrom(it.id, it.data.orEmpty()) }

    private fun datosPago(
        compraId: String, proveedorId: String, proveedorNombre: String, folio: String,
        montoCent: Long, pago: PagoGasto, turno: Turno?, dia: LocalDate, usuario: Usuario,
    ) = buildMap<String, Any> {
        put("compraId", compraId); put("proveedorId", proveedorId); put("proveedorNombre", proveedorNombre); put("folio", folio)
        put("montoCent", montoCent); put("pago", pago.value)
        put("fecha", FieldValue.serverTimestamp()); put("fechaLocal", LocalDateTime.now().withNano(0).toString())
        put("dia", dia.toString()); put("mes", dia.toString().take(7))
        put("registradoPor", usuario.uid); put("registradoNombre", usuario.nombreVisible); put("estado", "ok")
        if (pago == PagoGasto.Caja && turno != null) { put("turnoId", turno.id); put("cajeroId", turno.cajeroId) }
    }

    private fun movimiento(
        productoId: String, nombre: String, tipo: TipoMovimiento, cantidad: Long, antes: Long, nota: String, usuario: Usuario,
        costoCent: Long?, compraId: String, puntoId: String, puntoNombre: String,
    ) =
        buildMap<String, Any> {
            put("productoId", productoId); put("nombre", nombre); put("tipo", tipo.value); put("cantidad", cantidad)
            put("puntoId", puntoId); put("puntoNombre", puntoNombre)
            put("stockAntes", antes); put("stockDespues", antes + cantidad); put("nota", nota)
            costoCent?.let { put("costoCent", it) }
            put("usuarioId", usuario.uid); put("usuarioNombre", usuario.nombreVisible); put("fecha", FieldValue.serverTimestamp())
            put("compraId", compraId)
        }

    /**
     * Registra la compra en una transacción: la compra, la entrada de cada producto (sube el stock,
     * actualiza su costo y queda en el historial de inventario) y, si es de contado, su pago.
     * [c] ya validada con [ComprasCalc.errorCompra].
     */
    suspend fun registrarCompra(c: CompraNueva, usuario: Usuario): String {
        val p = requireNotNull(c.proveedor)
        val ref = comprasRef.document()
        val total = ComprasCalc.total(c.items)
        val folio = c.folio.trim()
        db.runTransaction { tx ->
            val snaps = c.items.map { tx.get(productosRef.document(it.productoId)) }
            if (snaps.any { !it.exists() }) error("Un producto de la compra ya no existe")
            val items = c.items.mapIndexed { k, i -> i.copy(nombre = snaps[k].getString("nombre") ?: i.nombre) }
            tx.set(
                ref,
                mapOf(
                    "proveedorId" to p.id, "proveedorNombre" to p.nombre, "proveedorRfc" to p.rfc,
                    "folio" to folio, "nota" to c.nota.trim(), "items" to items.map { it.toMap() }, "totalCent" to total,
                    "fecha" to FieldValue.serverTimestamp(), "fechaLocal" to LocalDateTime.now().withNano(0).toString(),
                    "dia" to c.dia.toString(), "mes" to c.dia.toString().take(7),
                    "credito" to c.credito, "vence" to (if (c.credito) c.vence ?: c.dia else c.dia).toString(),
                    "pagadoCent" to (if (c.credito) 0L else total),
                    "estado" to (if (c.credito) EstadoCompra.Pendiente else EstadoCompra.Pagada).value,
                    "registradoPor" to usuario.uid, "registradoNombre" to usuario.nombreVisible,
                    "puntoId" to c.punto.id, "puntoNombre" to c.punto.nombre,
                ),
            )
            val nota = "Compra a ${p.nombre}" + if (folio.isNotEmpty()) " · $folio" else ""
            // Existencias de cada producto (si se repite en la compra, se acumula)
            val prods = snaps.associate { it.id to productoFrom(it.id, it.data.orEmpty()) }.toMutableMap()
            items.forEach { i ->
                val prod = prods.getValue(i.productoId)
                val antes = Existencias.en(prod, c.punto.id)
                val existencias = Existencias.con(prod, c.punto.id, i.cantidad)
                prods[i.productoId] = prod.copy(existencias = existencias, deAntes = false)
                tx.update(productosRef.document(i.productoId), mapOf("existencias" to existencias, "costoCent" to i.costoCent, "actualizado" to FieldValue.serverTimestamp()))
                tx.set(movimientosRef.document(), movimiento(i.productoId, i.nombre, TipoMovimiento.Entrada, i.cantidad, antes, nota, usuario, i.costoCent, ref.id, c.punto.id, c.punto.nombre))
            }
            if (!c.credito) tx.set(pagosRef.document(), datosPago(ref.id, p.id, p.nombre, folio, total, c.pago, c.turno, c.dia, usuario))
        }.await()
        return ref.id
    }

    /** Abono a una compra a crédito: el pago y lo pagado de la compra, juntos. */
    suspend fun abonar(compra: Compra, montoCent: Long, pago: PagoGasto, turno: Turno?, usuario: Usuario) {
        val ref = comprasRef.document(compra.id)
        db.runTransaction { tx ->
            val snap = tx.get(ref)
            if (!snap.exists()) error("La compra ya no existe")
            if (snap.getString("estado") != EstadoCompra.Pendiente.value) error("Esta compra ya no tiene saldo")
            val total = snap.getLong("totalCent") ?: 0
            val pagado = (snap.getLong("pagadoCent") ?: 0) + montoCent
            if (pagado > total) error("El abono es mayor que lo que se debe")
            tx.update(ref, mapOf("pagadoCent" to pagado, "estado" to ComprasCalc.estadoConPagado(total, pagado).value))
            tx.set(
                pagosRef.document(),
                datosPago(compra.id, snap.getString("proveedorId").orEmpty(), compra.proveedorNombre, compra.folio, montoCent, pago, turno, LocalDate.now(), usuario),
            )
        }.await()
    }

    /** Cancela un abono mal registrado: la compra vuelve a deber ese monto. Un corte ya hecho no cambia. */
    suspend fun cancelarPago(p: PagoProveedor, motivo: String, usuario: Usuario) {
        val ref = pagosRef.document(p.id)
        val compraRef = comprasRef.document(p.compraId)
        db.runTransaction { tx ->
            val ps = tx.get(ref)
            val cs = tx.get(compraRef)
            if (!ps.exists() || ps.getString("estado") != "ok") error("Este pago ya estaba cancelado")
            if (!cs.exists() || cs.getString("estado") == EstadoCompra.Cancelada.value) error("La compra está cancelada")
            val pagado = ((cs.getLong("pagadoCent") ?: 0) - p.montoCent).coerceAtLeast(0)
            tx.update(ref, mapOf("estado" to "cancelado", "canceladoPor" to usuario.uid, "canceladoEn" to FieldValue.serverTimestamp(), "motivoCancelacion" to motivo.trim()))
            tx.update(compraRef, mapOf("pagadoCent" to pagado, "estado" to ComprasCalc.estadoConPagado(cs.getLong("totalCent") ?: 0, pagado).value))
            Bitacora.en(
                tx, db, usuario, AccionBitacora.PagoProveedorCancelado,
                "Pago de ${dinero(p.montoCent)} a ${p.proveedorNombre}" + (if (p.folio.isNotEmpty()) " (${p.folio})" else "") +
                    motivo.trim().takeIf { it.isNotEmpty() }?.let { ". Motivo: $it" }.orEmpty(),
                "pos_pagos_proveedor/${p.id}",
            )
        }.await()
    }

    /**
     * Cancela una compra registrada por error: regresa el stock que entró (queda en el historial),
     * cancela sus pagos y deja de contar en lo que se debe. El costo de los productos no cambia.
     */
    suspend fun cancelarCompra(compra: Compra, motivo: String, usuario: Usuario) {
        val ref = comprasRef.document(compra.id)
        val pagos = pagosDeCompra(compra.id).filterNot { it.cancelado }
        db.runTransaction { tx ->
            val snap = tx.get(ref)
            if (!snap.exists()) error("La compra ya no existe")
            val c = compraFrom(snap.id, snap.data.orEmpty())
            if (c.estado == EstadoCompra.Cancelada) error("Esta compra ya estaba cancelada")
            val prods = c.items.map { tx.get(productosRef.document(it.productoId)) }
            val pagoSnaps = pagos.map { tx.get(pagosRef.document(it.id)) }

            tx.update(ref, mapOf("estado" to EstadoCompra.Cancelada.value, "canceladoPor" to usuario.uid, "canceladoEn" to FieldValue.serverTimestamp(), "motivoCancelacion" to motivo.trim()))
            // El stock sale del punto al que entró la compra (las de antes, del principal)
            val puntoId = c.puntoId ?: PuntosVenta.PRINCIPAL
            val puntoNombre = c.puntoNombre.ifBlank { if (c.puntoId == null) PuntosVenta.NOMBRE_PRINCIPAL else puntoId }
            val actuales = prods.filter { it.exists() }.associate { it.id to productoFrom(it.id, it.data.orEmpty()) }.toMutableMap()
            c.items.forEach { i ->
                val prod = actuales[i.productoId] ?: return@forEach
                val antes = Existencias.en(prod, puntoId)
                val existencias = Existencias.con(prod, puntoId, -i.cantidad)
                actuales[i.productoId] = prod.copy(existencias = existencias, deAntes = false)
                tx.update(productosRef.document(i.productoId), mapOf("existencias" to existencias, "actualizado" to FieldValue.serverTimestamp()))
                tx.set(movimientosRef.document(), movimiento(i.productoId, i.nombre, TipoMovimiento.CompraCancelada, -i.cantidad, antes, "Compra a ${c.proveedorNombre} cancelada", usuario, null, c.id, puntoId, puntoNombre))
            }
            pagoSnaps.filter { it.exists() && it.getString("estado") == "ok" }.forEach {
                tx.update(it.reference, mapOf("estado" to "cancelado", "canceladoPor" to usuario.uid, "canceladoEn" to FieldValue.serverTimestamp(), "motivoCancelacion" to "Compra cancelada"))
            }
            Bitacora.en(
                tx, db, usuario, AccionBitacora.CompraCancelada,
                "Compra a ${c.proveedorNombre}" + (if (c.folio.isNotEmpty()) " (${c.folio})" else "") + " por ${dinero(c.totalCent)} del ${c.dia}" +
                    motivo.trim().takeIf { it.isNotEmpty() }?.let { ". Motivo: $it" }.orEmpty(),
                "pos_compras/${c.id}",
            )
        }.await()
    }

    companion object {
        val instance: ComprasRepository by lazy { ComprasRepository() }
    }
}
