package com.blacklabs.cantera.admin.data

import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import java.util.UUID

/** Un patrocinador: su logo sale en la TV y al pie de la web pública. */
data class Patrocinador(
    val id: String = "",
    val nombre: String,
    /** Dirección https del logo. */
    val imagenUrl: String,
    /** A dónde lleva el logo en la web; vacío si no lleva a ningún lado. */
    val enlace: String = "",
    val activo: Boolean = true,
    /** Sale junto al logo en la transmisión en vivo; vacía si no hay. */
    val descripcion: String = "",
) {
    fun toMap(): Map<String, Any> =
        mapOf("id" to id, "nombre" to nombre, "imagenUrl" to imagenUrl, "enlace" to enlace, "descripcion" to descripcion, "activo" to activo)
}

/**
 * Patrocinadores (Cuenta → Patrocinadores). Funciones puras, espejo de public/js/public-index/patrocinadores.js
 * (pruebas: PatrocinadoresTest ↔ scripts/patrocinadores.test.mjs).
 *
 * Todo vive en un documento, `publico/patrocinadores` (`lista`, `actualizado`, `actualizadoPor`): escucharlo
 * cuesta 1 lectura y cada cambio reescribe la lista completa (1 escritura).
 */
object Patrocinadores {
    const val MAX = 20
    const val MAX_NOMBRE = 60
    const val MAX_URL = 500
    const val MAX_DESCRIPCION = 90

    private val HTTPS = Regex("^https://[^/]+\\.[^/]+", RegexOption.IGNORE_CASE)
    private val HTTP = Regex("^https?://[^/]+\\.[^/]+", RegexOption.IGNORE_CASE)

    /** true si [u] es una dirección http(s) válida (nada de javascript: ni data:). [soloHttps]: exige https. */
    fun urlValida(u: String?, soloHttps: Boolean = false): Boolean {
        val t = u.orEmpty().trim()
        if (t.isEmpty() || t.length > MAX_URL || t.any { it.isWhitespace() }) return false
        return (if (soloHttps) HTTPS else HTTP).containsMatchIn(t)
    }

    /** Lista limpia desde Firestore: sin entradas rotas, sin repetir id, a lo más [MAX]. */
    fun de(datos: Map<String, Any?>?): List<Patrocinador> {
        val vistos = mutableSetOf<String>()
        return (datos?.get("lista") as? List<*>).orEmpty().mapNotNull { x ->
            val p = x as? Map<*, *> ?: return@mapNotNull null
            val id = p["id"] as? String ?: ""
            val nombre = (p["nombre"] as? String)?.trim()?.take(MAX_NOMBRE).orEmpty()
            val imagen = (p["imagenUrl"] as? String)?.trim().orEmpty()
            if (id.isEmpty() || id in vistos || nombre.isEmpty() || !urlValida(imagen, soloHttps = true)) return@mapNotNull null
            vistos += id
            val enlace = (p["enlace"] as? String)?.takeIf { urlValida(it) }?.trim().orEmpty()
            val descripcion = (p["descripcion"] as? String)?.trim()?.take(MAX_DESCRIPCION).orEmpty()
            Patrocinador(id, nombre, imagen, enlace, p["activo"] != false, descripcion)
        }.take(MAX)
    }

    /** Los que se muestran (activos), en el orden que puso el admin. */
    fun activos(lista: List<Patrocinador>) = lista.filter { it.activo }

    /** Error al guardar [p] en [lista], o null si está bien. */
    fun error(p: Patrocinador, lista: List<Patrocinador>): String? {
        val nombre = p.nombre.trim()
        return when {
            nombre.isEmpty() -> "Escribe el nombre del patrocinador."
            nombre.length > MAX_NOMBRE -> "El nombre es muy largo (máximo $MAX_NOMBRE letras)."
            !urlValida(p.imagenUrl, soloHttps = true) -> "Pega la dirección del logo; debe empezar con https://"
            p.enlace.isNotBlank() && !urlValida(p.enlace) -> "El enlace debe empezar con https:// (o déjalo vacío)."
            p.descripcion.trim().length > MAX_DESCRIPCION -> "La descripción es muy larga (máximo $MAX_DESCRIPCION letras)."
            p.id.isEmpty() && lista.size >= MAX -> "Caben hasta $MAX patrocinadores."
            else -> null
        }
    }

    /** [lista] con [p] agregado (sin id, con [nuevoId]) o reemplazado (con id). */
    fun con(lista: List<Patrocinador>, p: Patrocinador, nuevoId: String): List<Patrocinador> {
        val limpio = p.copy(nombre = p.nombre.trim(), imagenUrl = p.imagenUrl.trim(), enlace = p.enlace.trim(), descripcion = p.descripcion.trim())
        return if (p.id.isEmpty()) lista + limpio.copy(id = nuevoId) else lista.map { if (it.id == p.id) limpio else it }
    }

    /** [lista] con el de [id] movido [paso] lugares (−1 sube, +1 baja). Sin cambio si se sale. */
    fun mover(lista: List<Patrocinador>, id: String, paso: Int): List<Patrocinador> {
        val i = lista.indexOfFirst { it.id == id }
        val j = i + paso
        if (i < 0 || j < 0 || j >= lista.size) return lista
        return lista.toMutableList().apply { this[i] = lista[j]; this[j] = lista[i] }
    }
}

/** Lectura y escritura de `publico/patrocinadores` (solo el admin escribe). */
class PatrocinadoresRepository(private val db: FirebaseFirestore = FirebaseFirestore.getInstance()) {
    private val ref get() = db.collection("publico").document("patrocinadores")

    fun lista(): Flow<List<Patrocinador>> = callbackFlow {
        val r = ref.addSnapshotListener { s, e ->
            MedidorLecturas.contar("cuenta", s)
            if (e != null) { close(e); return@addSnapshotListener }
            trySend(Patrocinadores.de(s?.data))
        }
        awaitClose { r.remove() }
    }

    suspend fun guardar(lista: List<Patrocinador>, usuario: Usuario) {
        ref.set(mapOf("lista" to lista.map { it.toMap() }, "actualizado" to FieldValue.serverTimestamp(), "actualizadoPor" to usuario.uid)).await()
    }

    companion object {
        val instance: PatrocinadoresRepository by lazy { PatrocinadoresRepository() }
        fun nuevoId() = UUID.randomUUID().toString().replace("-", "").take(8)
    }
}
