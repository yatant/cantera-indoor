package com.blacklabs.cantera.admin.data

import com.blacklabs.cantera.admin.domain.ErrorWebDia
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Query
import kotlinx.coroutines.tasks.await

/** Errores de la web, la TV y el panel (`errores_web`). Solo admin. Igual que leerErroresWeb y quitarErroresWeb en la web. */
class ErroresWebRepository(private val db: FirebaseFirestore = FirebaseFirestore.getInstance()) {
    private val ref get() = db.collection("errores_web")

    /** Los últimos 200 documentos (un documento por error y día). */
    suspend fun leer(): List<ErrorWebDia> {
        val s = ref.orderBy("ultima", Query.Direction.DESCENDING).limit(200).get().await()
        MedidorLecturas.contarGet("cuenta", s.metadata.isFromCache, s.size())
        return s.documents.map { ErrorWebDia.de(it.id, it.data.orEmpty()) }
    }

    /** Borra un error ya arreglado (todos sus días). */
    suspend fun quitar(ids: List<String>) {
        val b = db.batch()
        ids.forEach { b.delete(ref.document(it)) }
        b.commit().await()
    }

    companion object {
        val instance: ErroresWebRepository by lazy { ErroresWebRepository() }
    }
}
