package com.blacklabs.cantera.admin.data

import android.content.Context
import androidx.core.content.edit
import com.blacklabs.cantera.admin.domain.EquipoTransmision
import com.blacklabs.cantera.admin.domain.Transmision

/** Configuración de la transmisión que se guarda en el teléfono. */
data class ConfigTransmision(
    val destino: Transmision.Destino = Transmision.Destino.Facebook,
    /** Solo para «Otro». */
    val servidor: String = "",
    val clave: String = "",
    /** Clave guardada por el admin que eligió el usuario (Cuenta → Claves de transmisión); vacío si la escribió a mano. */
    val claveId: String = "",
    val calidad: Transmision.Calidad = Transmision.Calidad.Media,
    /** Cada cuántos minutos sale un anuncio de patrocinador (0 = apagados). */
    val anunciosCada: Int = 5,
    /** Guardar en el teléfono una copia de lo que sale al aire (apagado si no se elige). */
    val guardarCopia: Boolean = false,
    /** Mandar el mismo video también a un segundo lugar (gasta el doble de internet y batería). */
    val conSegundo: Boolean = false,
    val destino2: Transmision.Destino = Transmision.Destino.YouTube,
    /** Solo para «Otro» en el segundo destino. */
    val servidor2: String = "",
    val clave2: String = "",
    /** Bajar el brillo de la pantalla al aire tras un rato sin tocarla. */
    val ahorrarBrillo: Boolean = true,
    /** «La Cantera presenta» al empezar y «Gracias por ver» al finalizar. */
    val presentacion: Boolean = true,
    /** Nombre del narrador: sale en el video al empezar y cuando se pida desde «Controles». Vacío si no hay. */
    val narrador: String = "",
) {
    val url get() = Transmision.url(destino, servidor, clave)

    /** Dirección del segundo destino, o null si no se usa. */
    val url2 get() = if (conSegundo) Transmision.url(destino2, servidor2, clave2) else null

    /** Primer error de la configuración (del primer destino y luego del segundo, si se usa). */
    val error get() = Transmision.errorConfig(destino, servidor, clave)
        ?: if (conSegundo) EquipoTransmision.errorSegundo(url, destino2, servidor2, clave2) else null

    /** «Facebook» o «Facebook y YouTube». */
    val destinos get() = if (conSegundo) "${destino.etiqueta} y ${destino2.etiqueta}" else destino.etiqueta
}

/**
 * Guarda la última configuración de transmisión de cada usuario en este teléfono (un archivo por usuario), para no
 * pegar la clave cada partido: si otro usuario entra en el mismo teléfono, ve su propia clave y su narrador.
 * La clave escrita a mano nunca sale del teléfono: no va a Firestore y las preferencias están fuera del respaldo en
 * la nube (res/xml/data_extraction_rules.xml y backup_rules.xml). Las claves guardadas por el admin viven en
 * Firestore ([ClavesTransmision]); aquí solo se recuerda cuál eligió ([ConfigTransmision.claveId]).
 */
object PreferenciasTransmision {
    /** Archivo de antes, de todo el teléfono: se pasa al primer usuario que abre la transmisión y se borra. */
    private const val ARCHIVO_VIEJO = "transmision"

    private fun archivo(uid: String) = "transmision_$uid"

    fun leer(context: Context, uid: String): ConfigTransmision {
        val p = context.getSharedPreferences(archivo(uid), Context.MODE_PRIVATE)
        if (p.all.isEmpty()) {
            val viejo = context.getSharedPreferences(ARCHIVO_VIEJO, Context.MODE_PRIVATE)
            if (viejo.all.isNotEmpty()) {
                guardar(context, uid, leerDe(viejo))
                viejo.edit { clear() }
                return leerDe(p)
            }
        }
        return leerDe(p)
    }

    private fun leerDe(p: android.content.SharedPreferences): ConfigTransmision {
        return ConfigTransmision(
            destino = Transmision.Destino.entries.firstOrNull { it.name == p.getString("destino", null) } ?: Transmision.Destino.Facebook,
            servidor = p.getString("servidor", null).orEmpty(),
            clave = p.getString("clave", null).orEmpty(),
            claveId = p.getString("claveId", null).orEmpty(),
            calidad = Transmision.Calidad.entries.firstOrNull { it.name == p.getString("calidad", null) } ?: Transmision.Calidad.Media,
            anunciosCada = p.getInt("anunciosCada", 5).takeIf { it in Transmision.INTERVALOS_ANUNCIOS } ?: 5,
            guardarCopia = p.getBoolean("guardarCopia", false),
            conSegundo = p.getBoolean("conSegundo", false),
            destino2 = Transmision.Destino.entries.firstOrNull { it.name == p.getString("destino2", null) } ?: Transmision.Destino.YouTube,
            servidor2 = p.getString("servidor2", null).orEmpty(),
            clave2 = p.getString("clave2", null).orEmpty(),
            ahorrarBrillo = p.getBoolean("ahorrarBrillo", true),
            presentacion = p.getBoolean("presentacion", true),
            narrador = p.getString("narrador", null).orEmpty(),
        )
    }

    fun guardar(context: Context, uid: String, c: ConfigTransmision) {
        context.getSharedPreferences(archivo(uid), Context.MODE_PRIVATE).edit {
            putString("destino", c.destino.name)
            putString("servidor", c.servidor.trim())
            putString("clave", c.clave.trim())
            putString("claveId", c.claveId)
            putString("calidad", c.calidad.name)
            putInt("anunciosCada", c.anunciosCada)
            putBoolean("guardarCopia", c.guardarCopia)
            putBoolean("conSegundo", c.conSegundo)
            putString("destino2", c.destino2.name)
            putString("servidor2", c.servidor2.trim())
            putString("clave2", c.clave2.trim())
            putBoolean("ahorrarBrillo", c.ahorrarBrillo)
            putBoolean("presentacion", c.presentacion)
            putString("narrador", c.narrador.trim())
        }
    }
}
