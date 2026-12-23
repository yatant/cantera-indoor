package com.blacklabs.cantera.admin.data

import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await

/**
 * Contacto del negocio (Cuenta → WhatsApp del negocio): el número que sale en el botón flotante, el pie y
 * «Renta tu cancha» de la web pública. Funciones puras, espejo de public/js/public-index/contacto.js
 * (pruebas: ContactoTest ↔ scripts/contacto.test.mjs).
 *
 * Un documento, `publico/contacto` (`whatsapp`, `actualizado`, `actualizadoPor`).
 */
object Contacto {
    private val DIEZ = Regex("^\\d{10}$")

    /** Los 10 dígitos de un teléfono de México escrito como sea ("627 123 4567", "+52 1 627…"), o "" si no son 10. */
    fun limpiarTelefono(texto: String?): String {
        var d = texto.orEmpty().filter { it.isDigit() }
        if (d.length == 13 && d.startsWith("521")) d = d.drop(3)
        else if (d.length == 12 && d.startsWith("52")) d = d.drop(2)
        return if (DIEZ.matches(d)) d else ""
    }

    /** Error al guardar [texto] como WhatsApp, o null si está bien. Vacío se vale: quita el WhatsApp de la web. */
    fun errorTelefono(texto: String?): String? {
        if (texto.isNullOrBlank()) return null
        return if (limpiarTelefono(texto).isNotEmpty()) null else "Escribe el número a 10 dígitos, por ejemplo 627 123 4567."
    }

    /** WhatsApp limpio desde Firestore: 10 dígitos o "". */
    fun whatsappDe(datos: Map<String, Any?>?): String = (datos?.get("whatsapp") as? String)?.takeIf { DIEZ.matches(it) }.orEmpty()

    /** "627 123 4567" (o "" sin número). */
    fun telefonoBonito(tel: String?): String {
        val d = limpiarTelefono(tel)
        return if (d.isEmpty()) "" else "${d.take(3)} ${d.substring(3, 6)} ${d.drop(6)}"
    }
}

/** Lectura y escritura de `publico/contacto` (solo el admin escribe; cualquiera lee). */
class ContactoRepository(private val db: FirebaseFirestore = FirebaseFirestore.getInstance()) {
    private val ref get() = db.collection("publico").document("contacto")

    fun whatsapp(): Flow<String> = callbackFlow {
        val r = ref.addSnapshotListener { s, e ->
            MedidorLecturas.contar("cuenta", s)
            if (e != null) { close(e); return@addSnapshotListener }
            trySend(Contacto.whatsappDe(s?.data))
        }
        awaitClose { r.remove() }
    }

    suspend fun guardar(whatsapp: String, usuario: Usuario) {
        ref.set(mapOf("whatsapp" to Contacto.limpiarTelefono(whatsapp), "actualizado" to FieldValue.serverTimestamp(), "actualizadoPor" to usuario.uid)).await()
    }

    companion object {
        val instance: ContactoRepository by lazy { ContactoRepository() }
    }
}
