package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.PartidoSemana
import java.text.Normalizer

/**
 * Lógica pura de la transmisión en vivo a redes (ui/transmision/): destino, dirección RTMP, validación de la
 * clave, marcador que va encima del video, nivel del micrófono y mensajes de error.
 *
 * **Solo Android:** el navegador no puede enviar video por RTMP, así que esta función no tiene espejo en el
 * panel web (excepción registrada en BEST_PRACTICES.md → «5.1 Paridad app ↔ panel web»).
 */
object Transmision {

    /** A dónde se manda el video. [servidor] es la dirección fija de cada red; «Otro» la escribe el usuario. */
    enum class Destino(val etiqueta: String, val servidor: String?) {
        Facebook("Facebook", "rtmps://live-api-s.facebook.com:443/rtmp/"),
        YouTube("YouTube", "rtmp://a.rtmp.youtube.com/live2/"),
        Otro("Otro", null),
    }

    /** Resolución y bitrate del video. [subidaMbps]: internet de subida que conviene tener. */
    enum class Calidad(val etiqueta: String, val ancho: Int, val alto: Int, val bitrate: Int, val subidaMbps: Int) {
        Media("720p", 1280, 720, 2_500_000, 4),
        Alta("1080p", 1920, 1080, 4_500_000, 6),
    }

    /** Estado de la transmisión que ve el usuario. */
    enum class Estado { Lista, Conectando, EnVivo, Reconectando }

    /** Campos del formulario de configuración, para marcar el que tiene el error. */
    const val CAMPO_SERVIDOR = "servidor"
    const val CAMPO_CLAVE = "clave"

    data class ErrorConfig(val campo: String, val mensaje: String)

    /** Pasos para copiar la clave de transmisión de cada red (se muestran en «¿Dónde está la clave?»). */
    fun pasosClave(destino: Destino): List<String> = when (destino) {
        Destino.Facebook -> listOf(
            "En la computadora o el navegador del teléfono, entra a facebook.com/live/producer.",
            "Toca «Crear video en vivo» y elige dónde publicarlo (tu perfil o la página de la cancha).",
            "En «Configuración de video» elige «Software de transmisión».",
            "Copia la «Clave de transmisión» y pégala aquí. Para usar siempre la misma, activa «Usar clave de transmisión persistente».",
            "Al empezar aquí, el video llega a Facebook en unos segundos: ahí toca «Transmitir en vivo» para publicarlo.",
        )
        Destino.YouTube -> listOf(
            "Entra a studio.youtube.com con la cuenta del canal y toca «Crear» → «Emitir en vivo».",
            "La primera vez, YouTube pide verificar el canal con un teléfono y tarda hasta 24 horas en activar las transmisiones.",
            "En la pestaña «Transmisión», copia la «Clave de transmisión» y pégala aquí. Es la misma para cada partido.",
            "Al empezar aquí, YouTube publica el video solo (si «Habilitar inicio automático» está activado).",
        )
        Destino.Otro -> listOf(
            "Escribe la dirección rtmp:// o rtmps:// que te dio el servicio (Twitch, Restream, Kick…).",
            "Si el servicio te dio una clave aparte, pégala en «Clave». Si ya viene al final de la dirección, deja «Clave» vacío.",
        )
    }

    /** Página donde se saca la clave de cada red (el tutorial tiene un botón para abrirla); null en «Otro». */
    fun enlaceClave(destino: Destino): String? = when (destino) {
        Destino.Facebook -> "https://www.facebook.com/live/producer"
        Destino.YouTube -> "https://studio.youtube.com"
        Destino.Otro -> null
    }

    /** ¿Abrir solo el tutorial de la clave? Cuando aún no hay con qué transmitir (ni clave ni servidor). */
    fun mostrarTutorial(destino: Destino, servidor: String, clave: String): Boolean =
        if (destino == Destino.Otro) servidor.isBlank() else clave.isBlank()

    /** Revisa la configuración antes de transmitir; null si está bien. */
    fun errorConfig(destino: Destino, servidor: String, clave: String): ErrorConfig? {
        val s = servidor.trim()
        val c = clave.trim()
        if (destino == Destino.Otro) {
            if (s.isEmpty()) return ErrorConfig(CAMPO_SERVIDOR, "Escribe la dirección del servidor (rtmp://…)")
            if (!s.startsWith("rtmp://", ignoreCase = true) && !s.startsWith("rtmps://", ignoreCase = true)) {
                return ErrorConfig(CAMPO_SERVIDOR, "La dirección debe empezar con rtmp:// o rtmps://")
            }
            if (s.substringAfter("://").substringBefore('/').isBlank()) {
                return ErrorConfig(CAMPO_SERVIDOR, "Falta el nombre del servidor después de rtmp://")
            }
            return null // En «Otro» la clave puede venir ya dentro de la dirección
        }
        if (c.isEmpty()) return ErrorConfig(CAMPO_CLAVE, "Pega la clave de transmisión de ${destino.etiqueta}")
        if (c.any { it.isWhitespace() }) return ErrorConfig(CAMPO_CLAVE, "La clave no lleva espacios: cópiala de nuevo")
        if (c.contains("://")) return ErrorConfig(CAMPO_CLAVE, "Pega solo la clave, no la dirección del servidor")
        return null
    }

    /** Dirección completa a la que se conecta la app: servidor + clave. */
    fun url(destino: Destino, servidor: String, clave: String): String {
        val base = (destino.servidor ?: servidor.trim())
        val c = clave.trim()
        if (c.isEmpty()) return base
        return if (base.endsWith("/")) base + c else "$base/$c"
    }

    /** Clave con casi todo oculto, para mostrarla sin revelarla: «FB-1…9xQ». */
    fun claveOculta(clave: String): String {
        val c = clave.trim()
        return if (c.length <= 8) "•".repeat(c.length) else "${c.take(4)}…${c.takeLast(3)}"
    }

    private val PALABRAS_VACIAS = setOf("de", "del", "la", "las", "el", "los", "y", "fc", "cf", "club")

    /**
     * Abreviatura de 3 letras del equipo para el marcador del video («OCO 2-1 EST»), sin acentos y en mayúsculas.
     * Una palabra: sus 3 primeras letras. Dos: la inicial de la primera y dos letras de la segunda.
     * Tres o más: las iniciales.
     */
    fun abreviatura(nombre: String): String {
        // Quita acentos letra por letra, pero la ñ se queda (es otra letra, no una n con acento)
        val limpio = nombre.map { c ->
            if (c == 'ñ' || c == 'Ñ') c.toString()
            else Normalizer.normalize(c.toString(), Normalizer.Form.NFD).replace(Regex("\\p{M}"), "")
        }.joinToString("")
        val todas = limpio.split(Regex("[^\\p{L}\\p{N}]+")).filter { it.isNotEmpty() }
        val palabras = todas.filter { it.lowercase() !in PALABRAS_VACIAS }.ifEmpty { todas }
        val abrev = when (palabras.size) {
            0 -> "???"
            1 -> palabras[0].take(3)
            2 -> palabras[0].take(1) + palabras[1].take(2)
            else -> palabras.take(3).joinToString("") { it.take(1) }
        }
        return abrev.uppercase().padEnd(3, abrev.lastOrNull()?.uppercaseChar() ?: '?').take(3)
    }

    /** Marcador que se dibuja encima del video. */
    data class Marcador(
        val local: String,
        val visitor: String,
        val golesLocal: Int,
        val golesVisitor: Int,
        val faltasLocal: Int = 0,
        val faltasVisitor: Int = 0,
    ) {
        val abrevLocal get() = abreviatura(local)
        val abrevVisitor get() = abreviatura(visitor)
        val goles get() = "$golesLocal-$golesVisitor"
        /** Lo mismo en palabras, para TalkBack. */
        val texto get() = "$local $golesLocal, $visitor $golesVisitor. " +
            "Faltas: ${faltas(faltasLocal)} $local, ${faltas(faltasVisitor)} $visitor"
    }

    /** Partidos del [dia] que se pueden transmitir: con sus dos equipos y sin finalizar, por hora. */
    fun partidosDelDia(partidos: Collection<PartidoSemana>, dia: String): List<PartidoSemana> =
        partidos.filter { it.dia == dia && it.visitor != null && !it.porDefinir && !it.finalizado }.sortedBy { it.hora }

    /**
     * Día que se abre al elegir partido: hoy si tiene partidos por transmitir; si no, el siguiente de la semana que
     * tenga; si ninguno, hoy (la lista sale vacía con su aviso).
     */
    fun diaInicial(partidos: Collection<PartidoSemana>, hoy: String, dias: List<String>): String {
        if (partidosDelDia(partidos, hoy).isNotEmpty()) return hoy
        val desde = dias.indexOf(hoy).coerceAtLeast(0)
        return (dias.drop(desde) + dias.take(desde)).firstOrNull { partidosDelDia(partidos, it).isNotEmpty() } ?: hoy
    }

    /**
     * Marcador del partido elegido para el video. Si la cancha lo está llevando en vivo ([enVivoKey] es su clave),
     * con esos goles y faltas; si todavía no empieza o en vivo va otro partido, 0-0 y sin faltas.
     */
    fun marcadorDe(
        partidoKey: String, local: String, visitor: String,
        enVivoKey: String?, golesLocal: Int, golesVisitor: Int,
        faltasLocal: Int = 0, faltasVisitor: Int = 0,
    ): Marcador = if (enVivoKey == partidoKey) Marcador(local, visitor, golesLocal, golesVisitor, faltasLocal, faltasVisitor)
    else Marcador(local, visitor, 0, 0)

    /** «1 falta», «3 faltas». */
    fun faltas(n: Int) = "$n ${if (n == 1) "falta" else "faltas"}"

    /**
     * Tamaño del marcador en el video, en % del ancho y del alto (lo que pide el filtro de imagen): ocupa
     * [fraccionAncho] del ancho y conserva la proporción del dibujo.
     */
    fun escalaMarcador(
        anchoDibujo: Int, altoDibujo: Int, anchoVideo: Int, altoVideo: Int, fraccionAncho: Float = 0.3f,
    ): Pair<Float, Float> {
        require(anchoDibujo > 0 && altoDibujo > 0 && anchoVideo > 0 && altoVideo > 0)
        val ancho = fraccionAncho * 100f
        val alto = ancho * (altoDibujo.toFloat() / anchoDibujo) * (anchoVideo.toFloat() / altoVideo)
        return ancho to alto
    }

    /** Cada cuántos minutos sale un anuncio de patrocinador en el video (0 = apagados). */
    val INTERVALOS_ANUNCIOS = listOf(0, 3, 5, 10)

    /** Segundos que se ve cada anuncio. */
    const val DURACION_ANUNCIO = 10

    fun etiquetaIntervalo(minutos: Int) = if (minutos <= 0) "Apagados" else "$minutos min"

    /**
     * Qué patrocinador (índice en la lista de [cantidad]) se ve en el segundo [segundos] al aire, o null si no toca
     * anuncio. El primero sale al cumplirse el primer intervalo (no al empezar), dura [duracion] s y luego siguen
     * por turnos: 1.º, 2.º… y vuelta a empezar.
     */
    fun anuncioEnTurno(segundos: Long, intervaloMin: Int, cantidad: Int, duracion: Int = DURACION_ANUNCIO): Int? {
        if (intervaloMin <= 0 || cantidad <= 0 || segundos <= 0) return null
        val periodo = intervaloMin * 60L
        val turno = segundos / periodo
        if (turno == 0L || segundos % periodo >= duracion) return null
        return ((turno - 1) % cantidad).toInt()
    }

    /**
     * Posición (en % del video, esquina superior izquierda del dibujo) para poner algo de [ancho]×[alto] % pegado a
     * la orilla derecha y/o abajo, con [margen] % de separación.
     */
    fun posicionDerecha(ancho: Float, margen: Float = 3f) = (100f - ancho - margen).coerceAtLeast(0f)
    fun posicionAbajo(alto: Float, margen: Float = 5f) = (100f - alto - margen).coerceAtLeast(0f)

    /** Nivel del micrófono de 0 a 1. La librería da la amplitud de 0 a 100; la voz normal anda entre 5 y 40. */
    fun nivelMicrofono(amplitud: Float): Float {
        if (amplitud.isNaN() || amplitud <= 0f) return 0f
        // Raíz cuadrada: así la voz baja se ve y los gritos no se salen tan fácil
        return kotlin.math.sqrt((amplitud / 100f).coerceIn(0f, 1f))
    }

    /** Cuántas de [total] barras del medidor se encienden con [nivel] (0 a 1). */
    fun barrasEncendidas(nivel: Float, total: Int = 10): Int =
        (nivel.coerceIn(0f, 1f) * total + 0.0001f).toInt().coerceIn(0, total)

    /** Tiempo al aire: «04:09» o, pasada una hora, «1:04:09». */
    fun duracion(segundos: Long): String {
        val s = segundos.coerceAtLeast(0)
        val h = s / 3600
        val m = (s % 3600) / 60
        val r = s % 60
        return if (h > 0) "%d:%02d:%02d".format(h, m, r) else "%02d:%02d".format(m, r)
    }

    /** Velocidad de envío: «2.4 Mbps» o «850 kbps». */
    fun velocidad(bitsPorSegundo: Long): String = when {
        bitsPorSegundo <= 0 -> "—"
        bitsPorSegundo >= 1_000_000 -> "%.1f Mbps".format(java.util.Locale.US, bitsPorSegundo / 1_000_000.0)
        else -> "${bitsPorSegundo / 1000} kbps"
    }

    /** ¿La subida no alcanza? Se avisa cuando se envía menos de la mitad de lo que pide la [calidad]. */
    fun subidaLenta(bitsPorSegundo: Long, calidad: Calidad): Boolean =
        bitsPorSegundo in 1 until calidad.bitrate / 2

    /** Foco de la señal en la consola: verde, amarillo, rojo o cortada. */
    enum class Senal(val etiqueta: String) { Buena("Señal buena"), Regular("Señal regular"), Debil("Señal débil"), Cortada("Sin señal") }

    /** Segundos que se ve «Volvió la señal» después de reconectar. */
    const val DURACION_SENAL_RECUPERADA = 5

    /**
     * Qué tan bien sale el video: compara lo que de verdad se envía con lo que pide la [calidad]. Null cuando no
     * se está transmitiendo. Sin medición todavía cuenta como buena (pasa el primer segundo al conectar).
     */
    fun senal(estado: Estado, enviando: Long, calidad: Calidad): Senal? = when (estado) {
        Estado.Lista, Estado.Conectando -> null
        Estado.Reconectando -> Senal.Cortada
        Estado.EnVivo -> when {
            enviando <= 0 || enviando >= calidad.bitrate * 3L / 4 -> Senal.Buena
            enviando >= calidad.bitrate / 2L -> Senal.Regular
            else -> Senal.Debil
        }
    }

    /**
     * Nombre del archivo de la copia del video: «Cantera 2026-12-22 18-50 AMA vs FER.mp4», o sin equipos si se
     * transmite sin marcador.
     */
    fun nombreCopia(fecha: java.time.LocalDateTime, local: String?, visitor: String?): String {
        val cuando = "%04d-%02d-%02d %02d-%02d".format(fecha.year, fecha.monthValue, fecha.dayOfMonth, fecha.hour, fecha.minute)
        val partido = if (local != null && visitor != null) " ${abreviatura(local)} vs ${abreviatura(visitor)}" else ""
        return "Cantera $cuando$partido.mp4"
    }

    /** Traduce el motivo de un fallo de conexión de la librería a un mensaje para el usuario. */
    fun mensajeFallo(razon: String?): String {
        val r = razon.orEmpty().lowercase()
        return when {
            "auth" in r || "403" in r || "unauthorized" in r || "publish" in r && "denied" in r ->
                "El servidor rechazó la clave. Revisa que sea la de esta transmisión y que no haya caducado."
            "endpoint malformed" in r || "malformed" in r || "invalid url" in r ->
                "La dirección del servidor no es válida."
            "timeout" in r || "timed out" in r ->
                "El servidor no respondió a tiempo. Revisa el internet."
            "unknownhost" in r || "unable to resolve" in r || "no address" in r ->
                "Sin internet: no se encontró el servidor."
            "refused" in r -> "El servidor rechazó la conexión. Revisa la dirección."
            "broken pipe" in r || "reset" in r || "closed" in r || "socket" in r ->
                "Se cortó la conexión con el servidor."
            else -> "No se pudo transmitir. Revisa el internet y la clave."
        }
    }

    /** Estado en palabras, para la barra superior y para TalkBack. */
    fun textoEstado(estado: Estado, segundos: Long): String = when (estado) {
        Estado.Lista -> "Lista para transmitir"
        Estado.Conectando -> "Conectando…"
        Estado.EnVivo -> "En vivo · ${duracion(segundos)}"
        Estado.Reconectando -> "Se cortó la señal · reconectando…"
    }
}
