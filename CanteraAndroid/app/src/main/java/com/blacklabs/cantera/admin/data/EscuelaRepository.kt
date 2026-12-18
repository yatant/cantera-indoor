package com.blacklabs.cantera.admin.data

import com.google.firebase.Firebase
import com.google.firebase.firestore.FieldPath
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.SetOptions
import com.google.firebase.firestore.firestore
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import java.time.YearMonth

/**
 * Escuelita de fútbol (ver ESCUELA.md). Los pagos van en un documento por mes, así que saber quién
 * pagó un mes cuesta 1 lectura, y los adeudos de todo un año, 12.
 */
class EscuelaRepository(private val db: FirebaseFirestore = Firebase.firestore) {
    private val alumnosRef get() = db.collection("escuela_alumnos")
    private val pagosRef get() = db.collection("escuela_pagos")
    private val configRef get() = db.collection("escuela_config").document("general")

    fun alumnos(): Flow<List<Alumno>> = callbackFlow {
        val reg = alumnosRef.addSnapshotListener { snap, e ->
            MedidorLecturas.contar("escuela", snap)
            if (e != null) { close(e); return@addSnapshotListener }
            trySend(snap?.documents.orEmpty().map { alumnoFrom(it.id, it.data.orEmpty()) }.sortedBy { normalizarNombre(it.nombre) })
        }
        awaitClose { reg.remove() }
    }

    /** Pagos de los meses de [desde] a [hasta] (incluidos): mes → (alumnoId → pago). */
    fun pagos(desde: YearMonth, hasta: YearMonth): Flow<Map<String, Map<String, PagoMes>>> = callbackFlow {
        val reg = pagosRef
            .whereGreaterThanOrEqualTo(FieldPath.documentId(), desde.toString())
            .whereLessThanOrEqualTo(FieldPath.documentId(), hasta.toString())
            .addSnapshotListener { snap, e ->
                MedidorLecturas.contar("escuela", snap)
                if (e != null) { close(e); return@addSnapshotListener }
                trySend(snap?.documents.orEmpty().associate { it.id to pagosFrom(it.data) })
            }
        awaitClose { reg.remove() }
    }

    /** Pagos de un mes (1 lectura), para el estado de resultados. */
    suspend fun leerPagos(mes: YearMonth): Map<String, PagoMes> = pagosFrom(pagosRef.document(mes.toString()).get().await().data)

    fun config(): Flow<ConfigEscuela> = callbackFlow {
        val reg = configRef.addSnapshotListener { snap, e ->
            MedidorLecturas.contar("escuela", snap)
            if (e != null) { close(e); return@addSnapshotListener }
            trySend(configEscuelaFrom(snap?.data))
        }
        awaitClose { reg.remove() }
    }

    suspend fun guardarConfig(c: ConfigEscuela) {
        configRef.set(mapOf("cuotaCent" to c.cuotaCent, "diaLimite" to c.diaLimite)).await()
    }

    /** [a] con id vacío = alumno nuevo. */
    suspend fun guardarAlumno(a: Alumno) {
        val campos = mapOf(
            "nombre" to a.nombre.trim(),
            "anioNacimiento" to a.anioNacimiento,
            "mesAlta" to a.mesAlta,
            "tutor" to a.tutor.trim(),
            "telefono" to a.telefono.trim(),
            "activo" to a.activo,
            "actualizado" to FieldValue.serverTimestamp(),
        )
        if (a.id.isEmpty()) alumnosRef.add(campos + ("creado" to FieldValue.serverTimestamp())).await()
        else alumnosRef.document(a.id).set(campos, SetOptions.merge()).await()
    }

    suspend fun registrarPago(mes: YearMonth, alumnoId: String, pago: PagoMes) {
        pagosRef.document(mes.toString()).set(mapOf("pagos" to mapOf(alumnoId to pago.toMap())), SetOptions.merge()).await()
    }

    /** Quita un pago registrado por error; queda en la bitácora con el monto y el alumno. */
    suspend fun quitarPago(mes: YearMonth, alumno: Alumno, pago: PagoMes?, usuario: Usuario) {
        db.runBatch { b ->
            b.update(pagosRef.document(mes.toString()), FieldPath.of("pagos", alumno.id), FieldValue.delete())
            Bitacora.en(
                b, db, usuario, AccionBitacora.PagoEscuelaQuitado,
                "${alumno.nombre}, mes $mes" + pago?.let { " (${dinero(it.montoCent)}, ${it.fecha})" }.orEmpty(),
                "escuela_pagos/$mes",
            )
        }.await()
    }

    companion object {
        val instance: EscuelaRepository by lazy { EscuelaRepository() }
    }
}
