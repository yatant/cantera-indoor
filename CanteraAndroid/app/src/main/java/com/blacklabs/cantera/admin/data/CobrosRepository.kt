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
import kotlinx.coroutines.withTimeoutOrNull

/**
 * Cobros de cuotas y rentas (`cobros`), rentas de cancha (`rentas`, `rentas_config`) y la bitácora
 * (`bitacora`). Ver COBROS.md en la raíz del repo.
 */
class CobrosRepository(private val db: FirebaseFirestore = Firebase.firestore) {
    private val cobrosRef get() = db.collection("cobros")
    private val rentasRef get() = db.collection("rentas")
    private val configRentasRef get() = db.collection("rentas_config").document("general")
    private val bitacoraRef get() = db.collection(Bitacora.COLECCION)

    private fun Query.comoCobros(): Flow<List<Cobro>> = callbackFlow {
        val reg = addSnapshotListener { snap, e ->
            MedidorLecturas.contar("cobros", snap)
            if (e != null) { close(e); return@addSnapshotListener }
            trySend(snap?.documents.orEmpty().map { cobroFrom(it.id, it.data.orEmpty()) }.sortedByDescending { it.fechaLocal })
        }
        awaitClose { reg.remove() }
    }

    // ---------- Cobros ----------

    /**
     * Registra un cobro y devuelve su id (para el recibo). Sin conexión queda guardado en el
     * dispositivo y se sube solo, como las ventas de la caja.
     */
    suspend fun registrarCobro(c: CobroNuevo): String {
        val ref = cobrosRef.document()
        val task = ref.set(c.toMap() + ("fecha" to FieldValue.serverTimestamp()))
        withTimeoutOrNull(CONFIRMACION_MS) { task.await() }
        return ref.id
    }

    /** Cobros de un torneo (todos sus equipos), en vivo. */
    fun cobrosDelTorneo(torneoId: String): Flow<List<Cobro>> = cobrosRef.whereEqualTo("torneoId", torneoId).comoCobros()

    /** Cobros de las rentas de [desde] a [hasta] (fecha de la renta, no del pago), en vivo. */
    fun cobrosDeRentas(desde: String, hasta: String): Flow<List<Cobro>> =
        cobrosRef.whereGreaterThanOrEqualTo("rentaFecha", desde).whereLessThanOrEqualTo("rentaFecha", hasta).comoCobros()

    /** Cobros registrados en un mes ("2026-11"), en vivo (historial y estado de resultados). */
    fun cobrosDelMes(mes: String): Flow<List<Cobro>> = cobrosRef.whereEqualTo("mes", mes).comoCobros()

    suspend fun leerCobrosDelMes(mes: String): List<Cobro> =
        cobrosRef.whereEqualTo("mes", mes).get().await().documents.map { cobroFrom(it.id, it.data.orEmpty()) }

    /** Cobros ligados a un turno de caja (para el corte). El cajero solo lee los suyos. */
    suspend fun cobrosDelTurno(turnoId: String, cajeroId: String): List<Cobro> =
        cobrosRef.whereEqualTo("turnoId", turnoId).whereEqualTo("cajeroId", cajeroId).get().await()
            .documents.map { cobroFrom(it.id, it.data.orEmpty()) }

    /** Los cobros no se borran: el admin los cancela (queda en la bitácora). */
    suspend fun cancelarCobro(c: Cobro, motivo: String, usuario: Usuario) {
        db.runBatch { b ->
            b.update(
                cobrosRef.document(c.id),
                mapOf(
                    "estado" to "cancelado", "canceladoPor" to usuario.uid,
                    "canceladoEn" to FieldValue.serverTimestamp(), "motivoCancelacion" to motivo.trim(),
                ),
            )
            Bitacora.en(
                b, db, usuario, AccionBitacora.CobroCancelado,
                "${c.concepto.label} de ${c.deQuien} por ${dinero(c.montoCent)} (folio ${c.folio})" +
                    motivo.trim().takeIf { it.isNotEmpty() }?.let { ". Motivo: $it" }.orEmpty(),
                "cobros/${c.id}",
            )
        }.await()
    }

    // ---------- Rentas ----------

    /** Rentas de todas las canchas de [desde] a [hasta], leídas una vez (para Cobros → Ocupación). */
    suspend fun leerRentas(desde: String, hasta: String): List<Renta> =
        rentasRef.whereGreaterThanOrEqualTo("fecha", desde).whereLessThanOrEqualTo("fecha", hasta).get().await()
            .documents.map { rentaFrom(it.id, it.data.orEmpty()) }

    /** Rentas de todas las canchas de [desde] a [hasta] ("2026-11-09"), en vivo. */
    fun rentas(desde: String, hasta: String): Flow<List<Renta>> = callbackFlow {
        val reg = rentasRef.whereGreaterThanOrEqualTo("fecha", desde).whereLessThanOrEqualTo("fecha", hasta)
            .addSnapshotListener { snap, e ->
                MedidorLecturas.contar("cobros", snap)
                if (e != null) { close(e); return@addSnapshotListener }
                trySend(snap?.documents.orEmpty().map { rentaFrom(it.id, it.data.orEmpty()) }.sortedWith(compareBy({ it.fecha }, { it.inicio })))
            }
        awaitClose { reg.remove() }
    }

    /** [r] con id vacío = renta nueva. Si cambia una renta existente queda en la bitácora. */
    suspend fun guardarRenta(r: Renta, usuario: Usuario, cambios: String = "") {
        val task = if (r.id.isEmpty()) {
            rentasRef.document().set(
                r.toMap() + mapOf(
                    "creadoPor" to usuario.uid, "creadoNombre" to usuario.nombreVisible,
                    "creado" to FieldValue.serverTimestamp(),
                ),
            )
        } else {
            db.runBatch { b ->
                b.update(rentasRef.document(r.id), r.toMap())
                Bitacora.en(b, db, usuario, AccionBitacora.RentaModificada, "${r.cliente} ${r.fecha} ${r.inicio}. $cambios", "rentas/${r.id}")
            }
        }
        withTimeoutOrNull(CONFIRMACION_MS) { task.await() }
    }

    suspend fun cancelarRenta(r: Renta, motivo: String, usuario: Usuario) {
        db.runBatch { b ->
            b.update(
                rentasRef.document(r.id),
                mapOf(
                    "estado" to "cancelada", "canceladoPor" to usuario.uid,
                    "canceladoEn" to FieldValue.serverTimestamp(), "motivoCancelacion" to motivo.trim(),
                ),
            )
            Bitacora.en(
                b, db, usuario, AccionBitacora.RentaCancelada,
                "${r.cliente} · ${r.cancha.corto} ${r.fecha} ${r.inicio}–${r.fin}" +
                    motivo.trim().takeIf { it.isNotEmpty() }?.let { ". Motivo: $it" }.orEmpty(),
                "rentas/${r.id}",
            )
        }.await()
    }

    fun configRentas(): Flow<ConfigRentas> = callbackFlow {
        val reg = configRentasRef.addSnapshotListener { snap, e ->
            MedidorLecturas.contar("cobros", snap)
            if (e != null) { close(e); return@addSnapshotListener }
            trySend(configRentasFrom(snap?.data))
        }
        awaitClose { reg.remove() }
    }

    suspend fun guardarConfigRentas(c: ConfigRentas) {
        configRentasRef.set(mapOf("precioHoraCent" to c.precioHoraCent)).await()
    }

    // ---------- Bitácora ----------

    /** Primera página de la bitácora (admin), en vivo, de la más reciente a la más vieja. */
    fun bitacora(n: Long = 100): Flow<List<EntradaBitacora>> = callbackFlow {
        val reg = bitacoraRef.orderBy("fecha", Query.Direction.DESCENDING).limit(n)
            .addSnapshotListener { snap, e ->
                MedidorLecturas.contar("cobros", snap)
                if (e != null) { close(e); return@addSnapshotListener }
                trySend(snap?.documents.orEmpty().map { entradaBitacoraFrom(it.id, it.data.orEmpty()) })
            }
        awaitClose { reg.remove() }
    }

    /**
     * Página anterior a [fecha] (una sola lectura por entrada, sin escucha: lo viejo no cambia).
     * Igual que bitacoraAntes del panel (admin/cuenta/datos.js).
     */
    suspend fun bitacoraAntes(fecha: java.util.Date, n: Long): List<EntradaBitacora> {
        val snap = bitacoraRef.orderBy("fecha", Query.Direction.DESCENDING)
            .startAfter(com.google.firebase.Timestamp(fecha)).limit(n).get().await()
        MedidorLecturas.contarGet("cobros", snap.metadata.isFromCache, snap.size())
        return snap.documents.map { entradaBitacoraFrom(it.id, it.data.orEmpty()) }
    }

    /** Entrada suelta (cuando la acción no se guarda en el mismo batch). */
    suspend fun registrarEnBitacora(usuario: Usuario, accion: AccionBitacora, detalle: String, ref: String = "") {
        val task = bitacoraRef.document().set(Bitacora.campos(usuario, accion, detalle, ref))
        withTimeoutOrNull(CONFIRMACION_MS) { task.await() }
    }

    companion object {
        private const val CONFIRMACION_MS = 4_000L
        val instance: CobrosRepository by lazy { CobrosRepository() }
    }
}
