package com.blacklabs.cantera.admin.data

import com.blacklabs.cantera.admin.domain.ApartadoPadel
import com.blacklabs.cantera.admin.domain.CanchaPadel
import com.blacklabs.cantera.admin.domain.ConfigPadel
import com.blacklabs.cantera.admin.domain.Padel
import com.google.firebase.Firebase
import com.google.firebase.firestore.FieldPath
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.SetOptions
import com.google.firebase.firestore.firestore
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await

/**
 * Rentas de pádel (solo admin): `padel_config/general` (horario de lunes a domingo y precio por hora) y
 * `padel_apartados/{AAAA-MM}` (un documento por mes con todos los apartados). Mismo formato que
 * public/js/admin/cobros/padel-datos.js del panel web. Ver COBROS.md → «Rentas de pádel».
 */
class PadelRepository(private val db: FirebaseFirestore = Firebase.firestore) {
    private val configRef get() = db.collection("padel_config").document("general")
    private fun mesRef(mes: String) = db.collection("padel_apartados").document(mes)

    /** Una sola lectura de la configuración y del mes (para Cobros → Ocupación). */
    suspend fun leerConfig(): ConfigPadel = Padel.config(configRef.get().await().takeIf { it.exists() }?.data)
    suspend fun leerApartados(mes: String): List<ApartadoPadel> = Padel.apartados(mesRef(mes).get().await().takeIf { it.exists() }?.data)

    fun config(): Flow<ConfigPadel> = callbackFlow {
        val reg = configRef.addSnapshotListener { snap, e ->
            MedidorLecturas.contar("cobros", snap)
            if (e != null) { close(e); return@addSnapshotListener }
            trySend(Padel.config(snap?.takeIf { it.exists() }?.data))
        }
        awaitClose { reg.remove() }
    }

    suspend fun guardarConfig(c: ConfigPadel) {
        configRef.set(c.toMap() + ("actualizado" to FieldValue.serverTimestamp())).await()
    }

    /** Apartados del mes ("2026-11"), en vivo. */
    fun apartados(mes: String): Flow<List<ApartadoPadel>> = callbackFlow {
        val reg = mesRef(mes).addSnapshotListener { snap, e ->
            MedidorLecturas.contar("cobros", snap)
            if (e != null) { close(e); return@addSnapshotListener }
            trySend(Padel.apartados(snap?.takeIf { it.exists() }?.data))
        }
        awaitClose { reg.remove() }
    }

    /**
     * Aparta una hora en una cancha. Va en transacción: si alguien la apartó antes, falla con un mensaje claro
     * (el id es fecha + hora + cancha, así que no puede haber dos).
     */
    suspend fun apartar(cancha: CanchaPadel, fecha: String, inicio: String, nombre: String, telefono: String, precioCent: Long, usuario: Usuario) {
        val mes = Padel.mesDe(fecha)
        val id = Padel.idApartado(fecha, inicio, cancha.id)
        val ref = mesRef(mes)
        db.runTransaction { tx ->
            val s = tx.get(ref)
            if ((s.get("apartados") as? Map<*, *>)?.containsKey(id) == true) {
                throw FirebaseFirestoreException(
                    "La cancha ${cancha.nombre} ya está apartada el $fecha a las $inicio.",
                    FirebaseFirestoreException.Code.ALREADY_EXISTS,
                )
            }
            tx.set(
                ref,
                mapOf(
                    "mes" to mes,
                    "actualizado" to FieldValue.serverTimestamp(),
                    "apartados" to mapOf(
                        id to mapOf(
                            "cancha" to cancha.id, "fecha" to fecha, "inicio" to inicio, "minutos" to Padel.DURACION_MIN,
                            "nombre" to nombre.trim().take(60), "telefono" to Padel.limpiarTelefono(telefono).take(15),
                            "precioCent" to precioCent, "clave" to Padel.nuevaClave(), "creadoPor" to usuario.uid, "creadoNombre" to usuario.nombreVisible.take(60),
                            "creado" to FieldValue.serverTimestamp(),
                        ),
                    ),
                ),
                SetOptions.merge(),
            )
        }.await()
    }

    /** Libera la hora (quita el apartado del documento del mes) y lo anota en la bitácora. */
    suspend fun cancelar(a: ApartadoPadel, motivo: String, usuario: Usuario) {
        val mes = Padel.mesDe(a.fecha)
        db.runBatch { b ->
            b.update(mesRef(mes), FieldPath.of("apartados", a.id), FieldValue.delete(), "actualizado", FieldValue.serverTimestamp())
            Bitacora.en(
                b, db, usuario, AccionBitacora.PadelCancelado,
                "${a.nombre} (${a.telefono}) · Pádel ${a.nombreCancha} ${a.fecha} ${a.inicio}" +
                    motivo.trim().takeIf { it.isNotEmpty() }?.let { ". Motivo: $it" }.orEmpty(),
                "padel_apartados/$mes",
            )
        }.await()
    }

    companion object {
        val instance: PadelRepository by lazy { PadelRepository() }
    }
}
