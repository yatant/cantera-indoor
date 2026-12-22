package com.blacklabs.cantera.admin.data

import android.content.Context
import androidx.core.content.edit
import com.blacklabs.cantera.admin.domain.Transmision

/** Configuración de la transmisión que se guarda en el teléfono. */
data class ConfigTransmision(
    val destino: Transmision.Destino = Transmision.Destino.Facebook,
    /** Solo para «Otro». */
    val servidor: String = "",
    val clave: String = "",
    val calidad: Transmision.Calidad = Transmision.Calidad.Media,
    /** Cada cuántos minutos sale un anuncio de patrocinador (0 = apagados). */
    val anunciosCada: Int = 5,
    /** Guardar en el teléfono una copia de lo que sale al aire (apagado si no se elige). */
    val guardarCopia: Boolean = false,
) {
    val url get() = Transmision.url(destino, servidor, clave)
    val error get() = Transmision.errorConfig(destino, servidor, clave)
}

/**
 * Guarda la última configuración de transmisión en este teléfono, para no pegar la clave cada partido.
 * La clave nunca sale del teléfono: no va a Firestore y las preferencias están fuera del respaldo en la nube
 * (res/xml/data_extraction_rules.xml y backup_rules.xml).
 */
object PreferenciasTransmision {
    private const val ARCHIVO = "transmision"

    fun leer(context: Context): ConfigTransmision {
        val p = context.getSharedPreferences(ARCHIVO, Context.MODE_PRIVATE)
        return ConfigTransmision(
            destino = Transmision.Destino.entries.firstOrNull { it.name == p.getString("destino", null) } ?: Transmision.Destino.Facebook,
            servidor = p.getString("servidor", null).orEmpty(),
            clave = p.getString("clave", null).orEmpty(),
            calidad = Transmision.Calidad.entries.firstOrNull { it.name == p.getString("calidad", null) } ?: Transmision.Calidad.Media,
            anunciosCada = p.getInt("anunciosCada", 5).takeIf { it in Transmision.INTERVALOS_ANUNCIOS } ?: 5,
            guardarCopia = p.getBoolean("guardarCopia", false),
        )
    }

    fun guardar(context: Context, c: ConfigTransmision) {
        context.getSharedPreferences(ARCHIVO, Context.MODE_PRIVATE).edit {
            putString("destino", c.destino.name)
            putString("servidor", c.servidor.trim())
            putString("clave", c.clave.trim())
            putString("calidad", c.calidad.name)
            putInt("anunciosCada", c.anunciosCada)
            putBoolean("guardarCopia", c.guardarCopia)
        }
    }
}
