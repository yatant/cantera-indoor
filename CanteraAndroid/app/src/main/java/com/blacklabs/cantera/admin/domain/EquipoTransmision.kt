package com.blacklabs.cantera.admin.domain

import java.util.Locale

/**
 * Reglas del equipo con que se transmite (solo Android): zoom de la cámara, qué micrófono usar, los avisos de
 * batería y calor del teléfono, el ahorro de brillo y el segundo destino (mandar el mismo video a dos lugares).
 */
object EquipoTransmision {

    // ---- Zoom ----

    /** Zoom tras pellizcar: el de ahora por el [factor] del gesto, sin salirse de lo que deja la cámara. */
    fun zoom(actual: Float, factor: Float, minimo: Float, maximo: Float): Float =
        (actual * factor).coerceIn(minimo, maximo.coerceAtLeast(minimo))

    /** ¿Hay zoom puesto? Con un pelito de tolerancia, que el gesto rara vez regresa exacto. */
    fun conZoom(zoom: Float, minimo: Float): Boolean = zoom > minimo + 0.05f

    /** «2.5×». */
    fun textoZoom(zoom: Float): String = String.format(Locale.US, "%.1f×", zoom)

    // ---- Micrófono ----

    /** Tipos de micrófono que se pueden elegir. [nota]: lo que conviene saber de ese tipo. */
    enum class TipoMicrofono(val etiqueta: String, val nota: String?) {
        Telefono("Micrófono del teléfono", null),
        Cable("De cable", null),
        Usb("USB", null),
        Bluetooth("Bluetooth", "Por Bluetooth el sonido sale como de llamada: con cable o USB se oye mejor."),
    }

    /** Un micrófono conectado. [id]: el de Android para pedirlo; null es el que el teléfono elija solo. */
    data class Microfono(val id: Int?, val tipo: TipoMicrofono, val nombre: String)

    /** Nombre para la lista: el del teléfono no repite el modelo; los demás llevan su nombre si lo traen. */
    fun nombreMicrofono(tipo: TipoMicrofono, producto: String?): String {
        val p = producto?.trim().orEmpty()
        return if (tipo == TipoMicrofono.Telefono || p.isEmpty()) tipo.etiqueta else "${tipo.etiqueta} · $p"
    }

    /**
     * Lista para elegir: el del teléfono primero (uno solo, aunque traiga varios por dentro) y luego los externos
     * sin repetir. Si no llegó el del teléfono, igual se ofrece (el que Android elija solo).
     */
    fun ordenarMicrofonos(encontrados: List<Microfono>): List<Microfono> {
        val telefono = encontrados.firstOrNull { it.tipo == TipoMicrofono.Telefono }
            ?.copy(nombre = TipoMicrofono.Telefono.etiqueta)
            ?: Microfono(null, TipoMicrofono.Telefono, TipoMicrofono.Telefono.etiqueta)
        val externos = encontrados.filter { it.tipo != TipoMicrofono.Telefono }
            .distinctBy { it.tipo to it.nombre }
            .sortedBy { it.tipo.ordinal }
        return listOf(telefono) + externos
    }

    // ---- Batería y calor ----

    const val BATERIA_BAJA = 20
    const val BATERIA_MUY_BAJA = 10
    const val CALIENTE = 42.0
    const val MUY_CALIENTE = 46.0

    /** Aviso del teléfono para quien transmite. [urgente]: hay que hacer algo ya o se corta. [calor]: es de temperatura. */
    data class AvisoTelefono(val texto: String, val urgente: Boolean, val calor: Boolean = false)

    /**
     * Qué avisar de la batería ([bateria] en %, o null si no se sabe) y la temperatura ([temperatura] en °C).
     * Primero lo urgente; con el cargador puesto la batería no preocupa.
     */
    fun avisoTelefono(bateria: Int?, cargando: Boolean, temperatura: Double?): AvisoTelefono? {
        val grados = temperatura?.let { "${it.toInt()} °C" }
        val bat = bateria?.takeUnless { cargando }
        return when {
            temperatura != null && temperatura >= MUY_CALIENTE -> AvisoTelefono(
                "El teléfono está muy caliente ($grados). Ponlo a la sombra y quítale la funda: si sigue así, puede apagar la cámara.",
                urgente = true,
                calor = true,
            )
            bat != null && bat <= BATERIA_MUY_BAJA -> AvisoTelefono(
                "Batería muy baja ($bat %): conecta el cargador ya o la transmisión se cortará.",
                urgente = true,
            )
            temperatura != null && temperatura >= CALIENTE -> AvisoTelefono(
                "El teléfono se está calentando ($grados). Ponlo a la sombra y quítale la funda.",
                urgente = false,
                calor = true,
            )
            bat != null && bat <= BATERIA_BAJA -> AvisoTelefono("Batería baja ($bat %): conecta el cargador.", urgente = false)
            else -> null
        }
    }

    // ---- Brillo ----

    /** Segundos sin tocar la pantalla para bajar el brillo mientras se transmite. */
    const val SEGUNDOS_BRILLO = 20

    /** Brillo de la pantalla en ahorro (0 a 1): se alcanza a ver, gasta poco. */
    const val BRILLO_AHORRO = 0.05f

    /** ¿Bajar el brillo? Solo al aire, con el ahorro prendido y tras un rato sin tocar. */
    fun bajarBrillo(ahorro: Boolean, alAire: Boolean, segundosSinTocar: Long): Boolean =
        ahorro && alAire && segundosSinTocar >= SEGUNDOS_BRILLO

    // ---- Segundo destino ----

    const val CAMPO_SERVIDOR_2 = "servidor2"
    const val CAMPO_CLAVE_2 = "clave2"

    /** GB por hora que gasta mandar el video a [destinos] lugares (video + audio de 128 kbps). */
    fun gastoPorHoraGb(calidad: Transmision.Calidad, destinos: Int): Double =
        (calidad.bitrate + 128_000).toDouble() * 3600 / 8 / 1_000_000_000 * destinos

    /** Aviso importante al prender el segundo destino. */
    fun avisoDosDestinos(calidad: Transmision.Calidad): String {
        val uno = String.format(Locale.US, "%.1f", gastoPorHoraGb(calidad, 1))
        val dos = String.format(Locale.US, "%.1f", gastoPorHoraGb(calidad, 2))
        return "El video se manda dos veces: gasta el doble de internet (unos $dos GB por hora en ${calidad.etiqueta} " +
            "en vez de $uno) y bastante más batería. Necesitas ${calidad.subidaMbps * 2} Mbps de subida estables y " +
            "el cargador puesto. Si la señal es débil, se pueden cortar los dos."
    }

    /**
     * Revisa el segundo destino: lo mismo que el primero, con sus propios campos, y que no sea el mismo lugar
     * ([urlPrincipal]). null si está bien.
     */
    fun errorSegundo(
        urlPrincipal: String,
        destino: Transmision.Destino,
        servidor: String,
        clave: String,
    ): Transmision.ErrorConfig? {
        Transmision.errorConfig(destino, servidor, clave)?.let { e ->
            val campo = if (e.campo == Transmision.CAMPO_SERVIDOR) CAMPO_SERVIDOR_2 else CAMPO_CLAVE_2
            return Transmision.ErrorConfig(campo, e.mensaje)
        }
        if (Transmision.url(destino, servidor, clave).equals(urlPrincipal, ignoreCase = true)) {
            val campo = if (destino == Transmision.Destino.Otro) CAMPO_SERVIDOR_2 else CAMPO_CLAVE_2
            return Transmision.ErrorConfig(campo, "Es el mismo lugar que el primero: elige otro destino o clave")
        }
        return null
    }

    /** Cómo va el segundo destino, para mostrarlo junto al estado de la transmisión. */
    enum class EstadoSegundo(val etiqueta: String) {
        Conectando("conectando…"),
        EnVivo("en vivo"),
        Reconectando("reconectando…"),
        Cortado("se cortó"),
    }
}
