package com.blacklabs.cantera.admin.data

import java.security.SecureRandom
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

// Cortesías: producto que sale de la tienda sin cobrarse (p. ej. lo que toma el jefe) con el PIN de un admin.
// Baja del inventario, no cuenta en el efectivo del corte y queda en la bitácora con quién lo autorizó.
// Espejo de public/js/admin/tienda/cortesias-calc.js (mismos casos en CortesiasTest y scripts/cortesias.test.mjs):
// si cambias uno, cambia el otro. Ver POS.md → «Cortesías».

/** Valor de `metodo` en `pos_ventas` para una cortesía. No es forma de pago: no va en [MetodoPago]. */
const val METODO_CORTESIA = "cortesia"

/** Quién autorizó la cortesía y por qué (va en la venta: `autorizoId`, `autorizoNombre`, `motivo`). */
data class Autorizacion(val autorizoId: String, val autorizoNombre: String, val motivo: String = "")

/** PIN de un admin (`pos_pines/{uid}`): solo su hash PBKDF2, nunca el PIN. */
data class PinAdmin(val uid: String, val nombre: String, val sal: String, val hash: String, val iteraciones: Int = PinCortesia.ITERACIONES)

fun pinAdminFrom(uid: String, d: Map<String, Any?>) = PinAdmin(
    uid = uid,
    nombre = d["nombre"] as? String ?: "",
    sal = d["sal"] as? String ?: "",
    hash = d["hash"] as? String ?: "",
    iteraciones = (d["iteraciones"] as? Number)?.toInt() ?: PinCortesia.ITERACIONES,
)

object PinCortesia {
    /** PBKDF2-HMAC-SHA256; la web usa lo mismo con Web Crypto. */
    const val ITERACIONES = 100_000
    /** Intentos fallidos seguidos antes de bloquear el PIN un rato en ese dispositivo. */
    const val INTENTOS_MAX = 5
    const val BLOQUEO_MS = 60_000L

    private val SOLO_DIGITOS = Regex("^[0-9]{4,6}$")

    /** El PIN son de 4 a 6 dígitos. */
    fun valido(pin: String?) = pin != null && SOLO_DIGITOS.matches(pin)

    /** Error al crear o cambiar el PIN; null si está bien. */
    fun errorNuevo(pin: String, confirmacion: String): String? = when {
        !valido(pin) -> "El PIN debe tener de 4 a 6 números."
        pin != confirmacion -> "Los PIN no coinciden."
        pin.all { it == pin[0] } || "0123456789".contains(pin) || "9876543210".contains(pin) -> "Elige un PIN menos obvio (no 1234 ni 0000)."
        else -> null
    }

    private fun aHex(b: ByteArray) = b.joinToString("") { "%02x".format(it) }
    private fun deHex(h: String) = h.chunked(2).map { it.toInt(16).toByte() }.toByteArray()

    /** Sal nueva: 16 bytes al azar en hexadecimal (32 caracteres). */
    fun nuevaSal(): String = ByteArray(16).also { SecureRandom().nextBytes(it) }.let(::aHex)

    /** Hash del PIN (64 caracteres hexadecimales). [sal] en hexadecimal. */
    fun hash(pin: String, sal: String, iteraciones: Int = ITERACIONES): String {
        val spec = PBEKeySpec(pin.toCharArray(), deHex(sal), iteraciones, 256)
        return try {
            aHex(SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded)
        } finally {
            spec.clearPassword()
        }
    }

    /** Campos de `pos_pines/{uid}` con un PIN nuevo (sin `actualizado`, que pone el servidor). */
    fun datos(pin: String, nombre: String): Map<String, Any> {
        val sal = nuevaSal()
        return mapOf("nombre" to nombre, "sal" to sal, "hash" to hash(pin, sal), "iteraciones" to ITERACIONES)
    }

    /** true si [pin] es el del admin [guardado]. */
    fun verificar(pin: String, guardado: PinAdmin?): Boolean {
        if (!valido(pin) || guardado == null || guardado.sal.isEmpty() || guardado.hash.isEmpty()) return false
        return hash(pin, guardado.sal, guardado.iteraciones) == guardado.hash
    }

    /** Admins que pueden autorizar: los que tienen PIN, por nombre. */
    fun autorizadores(pines: List<PinAdmin>) = pines.filter { it.hash.isNotEmpty() && it.sal.isNotEmpty() }.sortedBy { it.nombre.lowercase() }

    /** Texto para la bitácora: "2 Coca 600, 1 Papas · costo $36.00 · autorizó Antonio · Motivo: …". */
    fun detalle(items: List<ItemVenta>, costoCent: Long, autorizoNombre: String, motivo: String): String =
        items.joinToString(", ") { "${it.cantidad} ${it.nombre}" } + " · costo ${dinero(costoCent)} · autorizó $autorizoNombre" +
            motivo.trim().takeIf { it.isNotEmpty() }?.let { " · Motivo: $it" }.orEmpty()
}

/** Intentos fallidos del PIN en este dispositivo: tras [PinCortesia.INTENTOS_MAX] seguidos se bloquea un minuto. */
data class IntentosPin(val fallos: Int = 0, val bloqueadoHasta: Long = 0) {
    fun segundosBloqueo(ahora: Long): Long = ((bloqueadoHasta - ahora + 999) / 1000).coerceAtLeast(0)

    fun fallo(ahora: Long): IntentosPin {
        val n = fallos + 1
        return if (n >= PinCortesia.INTENTOS_MAX) IntentosPin(0, ahora + PinCortesia.BLOQUEO_MS) else copy(fallos = n)
    }
}
