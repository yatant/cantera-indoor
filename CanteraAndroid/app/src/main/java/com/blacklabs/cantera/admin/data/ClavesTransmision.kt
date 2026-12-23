package com.blacklabs.cantera.admin.data

import com.blacklabs.cantera.admin.domain.Transmision
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import java.util.UUID

/** Una clave de transmisión que guardó el admin, con su descripción (p. ej. «Página de La Cantera»). */
data class ClaveGuardada(
    val id: String = "",
    val descripcion: String,
    val destino: Transmision.Destino,
    /** Solo para «Otro». */
    val servidor: String = "",
    val clave: String,
) {
    fun toMap(): Map<String, Any> =
        mapOf("id" to id, "descripcion" to descripcion, "destino" to destino.name, "servidor" to servidor, "clave" to clave)
}

/**
 * Claves de transmisión guardadas (Cuenta → Claves de transmisión). Funciones puras, espejo de
 * public/js/admin/comun/claves-transmision.js (pruebas: ClavesTransmisionTest ↔ scripts/claves-transmision.test.mjs).
 *
 * Todo vive en un documento, `transmision/claves` (`lista`, `actualizado`, `actualizadoPor`): lo leen admin y
 * árbitros (1 lectura al abrir la transmisión) y solo el admin lo cambia (1 escritura por cambio).
 */
object ClavesTransmision {
    const val MAX = 20
    const val MAX_DESCRIPCION = 60
    const val MAX_CLAVE = 300

    /** Lista limpia desde Firestore: sin entradas rotas, sin repetir id, a lo más [MAX]. */
    fun de(datos: Map<String, Any?>?): List<ClaveGuardada> {
        val vistos = mutableSetOf<String>()
        return (datos?.get("lista") as? List<*>).orEmpty().mapNotNull { x ->
            val c = x as? Map<*, *> ?: return@mapNotNull null
            val id = c["id"] as? String ?: ""
            val descripcion = (c["descripcion"] as? String)?.trim()?.take(MAX_DESCRIPCION).orEmpty()
            val destino = Transmision.Destino.entries.firstOrNull { it.name == c["destino"] } ?: return@mapNotNull null
            val clave = (c["clave"] as? String)?.trim().orEmpty()
            val servidor = (c["servidor"] as? String)?.trim().orEmpty()
            if (id.isEmpty() || id in vistos || descripcion.isEmpty()) return@mapNotNull null
            if (Transmision.errorConfig(destino, servidor, clave) != null) return@mapNotNull null
            vistos += id
            ClaveGuardada(id, descripcion, destino, if (destino == Transmision.Destino.Otro) servidor else "", clave)
        }.take(MAX)
    }

    /** Campo con error (descripcion, servidor o clave) y su mensaje al guardar [c] en [lista], o null si está bien. */
    fun error(c: ClaveGuardada, lista: List<ClaveGuardada>): Transmision.ErrorConfig? {
        val descripcion = c.descripcion.trim()
        return when {
            descripcion.isEmpty() -> Transmision.ErrorConfig(CAMPO_DESCRIPCION, "Escribe una descripción, por ejemplo «Página de La Cantera».")
            descripcion.length > MAX_DESCRIPCION ->
                Transmision.ErrorConfig(CAMPO_DESCRIPCION, "La descripción es muy larga (máximo $MAX_DESCRIPCION letras).")
            lista.any { it.id != c.id && it.descripcion.equals(descripcion, ignoreCase = true) } ->
                Transmision.ErrorConfig(CAMPO_DESCRIPCION, "Ya hay una clave con esa descripción.")
            c.clave.trim().length > MAX_CLAVE -> Transmision.ErrorConfig(Transmision.CAMPO_CLAVE, "La clave es muy larga.")
            else -> Transmision.errorConfig(c.destino, c.servidor, c.clave)
                ?: if (c.id.isEmpty() && lista.size >= MAX) Transmision.ErrorConfig(CAMPO_DESCRIPCION, "Caben hasta $MAX claves.") else null
        }
    }

    /** [lista] con [c] agregada (sin id, con [nuevoId]) o reemplazada (con id). */
    fun con(lista: List<ClaveGuardada>, c: ClaveGuardada, nuevoId: String): List<ClaveGuardada> {
        val limpia = c.copy(
            descripcion = c.descripcion.trim(),
            servidor = if (c.destino == Transmision.Destino.Otro) c.servidor.trim() else "",
            clave = c.clave.trim(),
        )
        return if (c.id.isEmpty()) lista + limpia.copy(id = nuevoId) else lista.map { if (it.id == c.id) limpia else it }
    }

    /** «Facebook · FB-1…9xQ»: a dónde va y la clave casi toda oculta, para elegirla sin revelarla. */
    fun resumen(c: ClaveGuardada) = "${c.destino.etiqueta} · ${Transmision.claveOculta(c.clave)}"

    /**
     * La configuración con la clave guardada que eligió el usuario ([ConfigTransmision.claveId]) ya puesta: su destino,
     * servidor y clave al día (si el admin la cambió). Si el admin la borró, queda sin clave para que elija otra.
     * Sin clave guardada elegida, la deja igual (clave escrita a mano).
     */
    fun aplicar(config: ConfigTransmision, lista: List<ClaveGuardada>): ConfigTransmision {
        if (config.claveId.isEmpty()) return config
        val c = lista.firstOrNull { it.id == config.claveId } ?: return config.copy(claveId = "", clave = "")
        return config.copy(destino = c.destino, servidor = c.servidor, clave = c.clave)
    }

    const val CAMPO_DESCRIPCION = "descripcion"
}

/** Lectura y escritura de `transmision/claves` (admin y árbitros leen, solo el admin escribe). */
class ClavesTransmisionRepository(private val db: FirebaseFirestore = FirebaseFirestore.getInstance()) {
    private val ref get() = db.collection("transmision").document("claves")

    fun lista(): Flow<List<ClaveGuardada>> = callbackFlow {
        val r = ref.addSnapshotListener { s, e ->
            MedidorLecturas.contar("transmision", s)
            if (e != null) { close(e); return@addSnapshotListener }
            trySend(ClavesTransmision.de(s?.data))
        }
        awaitClose { r.remove() }
    }

    suspend fun guardar(lista: List<ClaveGuardada>, usuario: Usuario) {
        ref.set(mapOf("lista" to lista.map { it.toMap() }, "actualizado" to FieldValue.serverTimestamp(), "actualizadoPor" to usuario.uid)).await()
    }

    companion object {
        val instance: ClavesTransmisionRepository by lazy { ClavesTransmisionRepository() }
        fun nuevoId() = UUID.randomUUID().toString().replace("-", "").take(8)
    }
}
