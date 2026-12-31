package com.blacklabs.cantera.admin.ui.transmision

import com.blacklabs.cantera.admin.domain.AvisosVideo
import com.blacklabs.cantera.admin.domain.EquipoTransmision
import com.blacklabs.cantera.admin.domain.PantallasVideo
import com.blacklabs.cantera.admin.domain.RelojPartido
import com.blacklabs.cantera.admin.domain.Transmision
import com.blacklabs.cantera.admin.domain.Transmision.Estado

/** Partido que se eligió transmitir: su marcador va encima del video. */
data class PartidoElegido(val key: String, val local: String, val visitor: String, val torneo: String, val torneoId: String? = null)

/** Lo que la consola muestra de la transmisión. */
data class InfoTransmision(
    val estado: Estado = Estado.Lista,
    val segundos: Long = 0,
    /** Bits por segundo que de verdad se están enviando. */
    val enviando: Long = 0,
    /** Nivel del micrófono de 0 a 1. */
    val nivel: Float = 0f,
    val silenciado: Boolean = false,
    val camaraFrontal: Boolean = false,
    val calidad: Transmision.Calidad = Transmision.Calidad.Media,
    /** Último fallo, ya en español. */
    val error: String? = null,
    /** Partido elegido; null: el video va sin marcador. */
    val partido: PartidoElegido? = null,
    /** Marcador que va encima del video (del partido elegido); null si no hay partido elegido. */
    val marcador: Transmision.Marcador? = null,
    /** Patrocinadores activos con su anuncio listo. */
    val patrocinadores: Int = 0,
    /** Nombre del patrocinador cuyo anuncio se ve ahora en el video, o null. */
    val anuncio: String? = null,
    /** Pantalla de espera puesta encima del video, o null. */
    val espera: AvisosVideo.Espera? = null,
    /** Aviso de gol o tarjeta que se ve ahora, en palabras. */
    val aviso: String? = null,
    /** Se ve la tarjeta del resultado final. */
    val conFinal: Boolean = false,
    /** Se ve la presentación («La Cantera presenta»). */
    val presentando: Boolean = false,
    /** Segundos que faltan para cortar mientras sale la despedida; null si no hay despedida. */
    val despedida: Int? = null,
    /** Reloj del partido; [relojTexto] es lo que marca ahora («12:34»). */
    val reloj: RelojPartido = RelojPartido.CERO,
    val relojTexto: String = "00:00",
    /** Pantalla con datos del partido (alineaciones, resumen o tabla) puesta encima del video, o null. */
    val tablero: PantallasVideo.Tablero? = null,
    /** El torneo del partido lleva tabla (los de eliminación directa no). */
    val conTabla: Boolean = true,
    /** Acaba de volver la señal después de cortarse (se ve unos segundos). */
    val senalRecuperada: Boolean = false,
    /** Se está grabando la copia del video en el teléfono. */
    val grabandoCopia: Boolean = false,
    /** Dónde quedó la copia o por qué no se guardó. */
    val avisoCopia: String? = null,
    /** Ya hay video guardado para repetir (unos segundos después de salir al aire). */
    val repeticionLista: Boolean = false,
    /** Se ve la repetición. */
    val repitiendo: Boolean = false,
    /** La repetición va en cámara lenta. */
    val repeticionLenta: Boolean = false,
    /** Mensaje libre que está en el video (null si no hay), si se está presentando al narrador y si va la cinta. */
    val mensaje: String? = null,
    val narrando: Boolean = false,
    val cinta: Boolean = false,
    /** Zoom de la cámara y lo que permite (1 = sin zoom). */
    val zoom: Float = 1f,
    val zoomMinimo: Float = 1f,
    /** Micrófonos conectados y el que se usa. */
    val microfonos: List<EquipoTransmision.Microfono> = emptyList(),
    val microfono: EquipoTransmision.Microfono? = null,
    /** Batería en % (null si no se sabe) y el aviso de batería o calor, si hay. */
    val bateria: Int? = null,
    val avisoTelefono: EquipoTransmision.AvisoTelefono? = null,
    /** Cómo va el segundo destino; null si no se usa. */
    val segundo: EquipoTransmision.EstadoSegundo? = null,
)
