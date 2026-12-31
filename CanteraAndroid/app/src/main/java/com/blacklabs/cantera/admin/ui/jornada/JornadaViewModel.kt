package com.blacklabs.cantera.admin.ui.jornada

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.blacklabs.cantera.admin.data.Cancha
import com.blacklabs.cantera.admin.data.CanteraRepository
import com.blacklabs.cantera.admin.data.CobrosRepository
import com.blacklabs.cantera.admin.data.Canchas
import com.blacklabs.cantera.admin.data.Horarios
import com.blacklabs.cantera.admin.data.PartidoSemana
import com.blacklabs.cantera.admin.data.Renta
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import com.blacklabs.cantera.admin.domain.AgendaRentas
import com.blacklabs.cantera.admin.domain.CambiosJornada
import com.blacklabs.cantera.admin.domain.Empalmes
import com.blacklabs.cantera.admin.domain.JornadaGenerator
import com.blacklabs.cantera.admin.domain.TorneoCorto
import com.blacklabs.cantera.admin.ui.components.DiaResumen
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.time.LocalDate

data class EquipoJornada(
    val nombre: String,
    val torneoId: String,
    val nombreTorneo: String,
    val juegos: Int,
)

data class JornadaUiState(
    val cancha: Cancha = Canchas.rapido,
    val semanaId: String = Horarios.semanaId(),
    /** Domingo con que empieza la semana [semanaId]. */
    val domingo: LocalDate = AgendaRentas.domingoDe(LocalDate.now()),
    val cargandoTorneos: Boolean = true,
    val cargandoJornada: Boolean = true,
    /** Los que se programan aquí: los torneos cortos tienen su propio calendario en Torneos. */
    val torneos: List<Torneo> = emptyList(),
    /** Todos los activos de esta cancha, con los cortos (para el filtro). */
    val enCancha: List<Torneo> = emptyList(),
    /** Lo que está publicado en Firestore. */
    val remotos: Map<String, PartidoSemana> = emptyMap(),
    /** Lo que se está editando en el tablero (se publica con el botón). */
    val locales: Map<String, PartidoSemana> = emptyMap(),
    val publicando: Boolean = false,
    /** Rentas de la semana (todas las canchas). Vacío si el usuario no puede verlas (árbitro). */
    val rentas: List<Renta> = emptyList(),
    /** Lo publicado esta semana en las otras canchas: id de cancha → partidos. */
    val otrasJornadas: Map<String, Map<String, PartidoSemana>> = emptyMap(),
    /** Todos los torneos activos (de todas las canchas), para revisar jugadores en dos canchas a la vez. */
    val torneosTodas: List<Torneo> = emptyList(),
    /** Vista previa del autogenerador: horarios nuevos (resaltados) hasta «Aplicar» o «Descartar». */
    val previaNuevos: List<String> = emptyList(),
    /** Tablero de antes de autogenerar, para «Descartar». */
    val previaAntes: Map<String, PartidoSemana>? = null,
) {
    /** Lo que se va a publicar: "3 nuevos, 1 movido y 1 quitado" (CambiosJornada ↔ jornada/cambios.js). */
    val textoCambios: String get() = CambiosJornada.texto(CambiosJornada.resumen(remotos, locales))

    val cargando get() = cargandoTorneos || cargandoJornada
    val hayCambios get() = locales != remotos

    /** Horarios cuyo partido difiere de lo publicado (nuevos, editados o quitados). */
    val slotsCambiados: Set<String>
        get() = (locales.keys + remotos.keys).filterTo(mutableSetOf()) { locales[it] != remotos[it] }

    /** Días del tablero: el domingo solo si un torneo corto juega ese día. */
    val dias: List<String> get() = TorneoCorto.diasConPartidos(locales)

    /** Horas de [dia]: las de la cancha y las que solo tienen los torneos cortos. */
    fun horas(dia: String): List<String> = TorneoCorto.horasDelDia(locales, dia, cancha.esquema)

    private val claves get() = cancha.esquema.flatMap { (d, hs) -> hs.map { Horarios.slotKey(d, it) } }

    /** Horarios de liga que un torneo corto aparta porque juega encima: horario → clave de su partido. */
    val apartados: Map<String, String> get() = TorneoCorto.bloqueadosPorCortos(locales, claves).filterKeys { it !in locales }

    /** «COPA juega a las 17:00». */
    fun textoApartado(slot: String, apartados: Map<String, String> = this.apartados): String? = apartados[slot]?.let { k ->
        "${locales[k]?.nombreTorneo.orEmpty().substringBefore(" - ")} juega a las ${Horarios.horaDe(k)}"
    }

    val totalSlots get() = resumenDias.values.sumOf { it.total }

    /** Horarios de esta cancha que tienen una renta apartada encima. */
    val rentasPorSlot: Map<String, List<Renta>>
        get() = AgendaRentas.rentasPorSlot(domingo, cancha.esquema, rentas, cancha.id, locales)

    /** Partidos del tablero que chocan con una renta apartada. */
    val choquesRentas: Map<String, List<Renta>>
        get() = rentasPorSlot.filterKeys { it in locales }

    /**
     * Por horario, equipos de esta cancha que comparten jugadores con uno que ya juega a esa hora en otra
     * cancha. El autogenerador los evita y a mano se avisa.
     */
    val ocupados: Map<String, List<Empalmes.Empalme>>
        get() = Empalmes.ocupados(cancha.id, torneosTodas, otrasJornadas, (claves + locales.keys).distinct())

    /** Partidos del tablero con jugadores que también juegan en otra cancha a esa hora (sin contar los ya jugados). */
    val choques: Map<String, List<Empalmes.Empalme>>
        get() = Empalmes.choques(locales.filterValues { !it.finalizado && !it.porDefinir }, ocupados)

    /** Ocupados / total por día, con aviso si algún partido no tiene rival. */
    val resumenDias: Map<String, DiaResumen>
        get() {
            val apartados = apartados
            return dias.associateWith { dia ->
                val delDia = locales.values.filter { it.dia == dia }
                DiaResumen(delDia.size, horas(dia).count { Horarios.slotKey(dia, it) !in apartados }, alerta = delDia.any { it.visitor == null })
            }
        }

    /** Torneos que tienen permitido cada horario, para mostrarlos en los horarios libres. */
    val permitidosPorSlot: Map<String, List<Torneo>>
        get() = buildMap<String, MutableList<Torneo>> {
            torneos.forEach { t -> t.horariosPermitidos.forEach { getOrPut(it) { mutableListOf() }.add(t) } }
        }

    /** Todos los equipos de torneos activos con su número de partidos esta semana. */
    val equipos: List<EquipoJornada>
        get() {
            // Por torneo: dos torneos pueden tener un equipo con el mismo nombre
            val conteo = mutableMapOf<Pair<String, String>, Int>()
            locales.values.forEach { p ->
                listOfNotNull(p.local, p.visitor).forEach { n ->
                    val k = p.torneoId to n.trim().lowercase()
                    conteo[k] = (conteo[k] ?: 0) + 1
                }
            }
            return torneos.flatMap { t ->
                t.equipos.map { EquipoJornada(it.nombre, t.id, t.nombre, conteo[t.id to it.nombre.trim().lowercase()] ?: 0) }
            }
        }
}

/** Tablero semanal de una cancha; hay una instancia por cancha para no mezclar cambios sin publicar. */
class JornadaViewModel(
    cancha: Cancha = Canchas.rapido,
    /** Solo el admin puede leer las rentas (reglas de Firestore); el árbitro no ve los avisos. */
    conRentas: Boolean = false,
    private val repo: CanteraRepository = CanteraRepository.instance,
    private val cobros: CobrosRepository = CobrosRepository.instance,
) : ViewModel() {

    private val _state = MutableStateFlow(JornadaUiState(cancha = cancha))
    val state = _state.asStateFlow()

    private val _mensajes = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val mensajes = _mensajes.asSharedFlow()

    init {
        viewModelScope.launch {
            repo.torneos()
                .catch { e -> _mensajes.emit("Error al cargar torneos: ${e.message}") }
                .collect { lista ->
                    _state.update {
                        it.copy(
                            cargandoTorneos = false,
                            torneos = lista.filter { t -> t.status != TorneoStatus.Inactivo && t.canchaId == cancha.id && !TorneoCorto.esCorto(t) },
                            enCancha = lista.filter { t -> t.status != TorneoStatus.Inactivo && t.canchaId == cancha.id },
                            torneosTodas = lista.filter { t -> t.status != TorneoStatus.Inactivo },
                        )
                    }
                }
        }
        // Lo publicado en las otras canchas, para no poner a un jugador en dos canchas a la misma hora
        Canchas.todas.filter { it.id != cancha.id }.forEach { otra ->
            viewModelScope.launch {
                repo.jornada(_state.value.semanaId, otra)
                    .catch { e -> _mensajes.emit("No se pudo cargar la jornada de ${otra.corto}: ${e.message}") }
                    .collect { p -> _state.update { it.copy(otrasJornadas = it.otrasJornadas + (otra.id to p)) } }
            }
        }
        viewModelScope.launch {
            repo.jornada(_state.value.semanaId, cancha)
                .catch { e -> _mensajes.emit("Error al cargar la jornada: ${e.message}") }
                .collect { remotos ->
                    _state.update { s ->
                        // Sin ediciones el tablero sigue a Firestore; con ellas, solo los partidos de torneos cortos
                        val locales = if (s.locales == s.remotos) remotos else TorneoCorto.conCortos(s.locales, remotos)
                        s.copy(cargandoJornada = false, remotos = remotos, locales = locales)
                    }
                }
        }
        if (conRentas) {
            val domingo = _state.value.domingo
            viewModelScope.launch {
                // Domingo a sábado (en domingo solo hay partidos de torneos cortos)
                cobros.rentas(domingo.toString(), domingo.plusDays(6).toString())
                    .catch { e -> _mensajes.emit("No se pudieron cargar las rentas: ${e.message}") }
                    .collect { l -> _state.update { it.copy(rentas = l) } }
            }
        }
    }

    /**
     * Guarda el partido en [slotKey]. Si venía de otro horario ([origen]), lo mueve. A mano vale aunque el torneo no
     * tenga ese horario; con [agregarHorario] el horario se agrega al torneo (eso sí se guarda al momento).
     */
    fun asignar(slotKey: String, torneo: Torneo, local: String, visitor: String?, origen: String = slotKey, agregarHorario: Boolean = false) {
        val antes = _state.value
        if (agregarHorario && !JornadaGenerator.horarioPermitido(torneo, slotKey, antes.locales[origen], origen)) {
            val texto = "${Horarios.diaDe(slotKey)} ${Horarios.horaDe(slotKey)}"
            viewModelScope.launch {
                runCatching { repo.agregarHorarioATorneo(torneo.id, slotKey) }
                    .onSuccess { _mensajes.emit("$texto agregado a los horarios de ${torneo.nombre}.") }
                    .onFailure { e -> _mensajes.emit("No se pudo agregar $texto a ${torneo.nombre}: ${e.message}") }
            }
        }
        val empalmes = Empalmes.empalmesDe(slotKey, local, visitor, antes.ocupados)
        if (empalmes.isNotEmpty()) _mensajes.tryEmit("Ojo: ${empalmes.joinToString("; ") { it.texto }}.")
        _state.update { s ->
            val anterior = s.locales[origen]
            val mismoPartido = anterior?.local == local && anterior.visitor == visitor && anterior.torneoId == torneo.id
            val partido = PartidoSemana(
                key = slotKey,
                local = local,
                visitor = visitor,
                torneoId = torneo.id,
                nombreTorneo = if (mismoPartido) anterior.nombreTorneo else torneo.nombre,
                status = if (mismoPartido) anterior.status else null,
            )
            s.copy(locales = s.locales - origen + (slotKey to partido), previaNuevos = emptyList(), previaAntes = null)
        }
    }

    /** Quita el partido de [slotKey] y lo regresa (para «Deshacer»). */
    fun quitar(slotKey: String): PartidoSemana? {
        val quitado = _state.value.locales[slotKey]
        _state.update { it.copy(locales = it.locales - slotKey, previaNuevos = emptyList(), previaAntes = null) }
        return quitado
    }

    /** «Deshacer»: vuelve a poner [partido] en [slotKey] si sigue libre. */
    fun restaurar(slotKey: String, partido: PartidoSemana) {
        if (slotKey in _state.value.locales) { _mensajes.tryEmit("Ese horario ya se ocupó."); return }
        _state.update { it.copy(locales = it.locales + (slotKey to partido)) }
    }

    /** «Deshacer» de limpiar o descartar: regresa el tablero a [antes]. */
    fun restaurarTablero(antes: Map<String, PartidoSemana>) = _state.update { it.copy(locales = antes) }

    /** Acepta los partidos del autogenerador (quita el resaltado). */
    fun aplicarPrevia() = _state.update { it.copy(previaNuevos = emptyList(), previaAntes = null) }

    /** Quita los partidos del autogenerador y deja el tablero como estaba. */
    fun descartarPrevia() {
        val antes = _state.value.previaAntes ?: return
        _state.update { it.copy(locales = antes, previaNuevos = emptyList(), previaAntes = null) }
        _mensajes.tryEmit("Se quitaron los partidos autogenerados")
    }

    fun autogenerar() {
        val s = _state.value
        if (s.torneos.isEmpty()) {
            _mensajes.tryEmit("No hay torneos cargados.")
            return
        }
        val rentados = s.rentasPorSlot.keys
        // Si la semana cambió con la pantalla abierta, todos sus horarios ya pasaron
        val pasados = if (s.semanaId == Horarios.semanaId()) Horarios.pasados()
        else s.cancha.esquema.flatMap { (dia, horas) -> horas.map { Horarios.slotKey(dia, it) } }.toSet()
        val bloqueosJugadores = Empalmes.bloqueos(s.ocupados)
        val r = JornadaGenerator.generar(s.torneos, s.locales, s.cancha, bloqueados = rentados, ocupadosEquipo = bloqueosJugadores, pasados = pasados, llenar = true)
        val completados = r.completados.size
        val hubo = r.agregados > 0 || completados > 0
        // Vista previa: los nuevos salen resaltados hasta «Aplicar» o «Descartar» (igual que el panel web)
        _state.update {
            if (hubo) it.copy(locales = r.partidos, previaNuevos = CambiosJornada.horariosNuevos(it.locales, r.partidos), previaAntes = it.locales)
            else it.copy(locales = r.partidos)
        }
        // Los que ya estaban en el tablero (a mano) pueden seguir empalmados: se avisa
        val porJugadores = _state.value.choques.size
        val base = (if (r.agregados > 0) "Se agregaron ${r.agregados} partidos." else if (completados > 0) "" else "No hay más cruces posibles.") +
            when (completados) {
                0 -> ""
                1 -> " Se completó 1 horario que tenía un solo equipo."
                else -> " Se completaron $completados horarios que tenían un solo equipo."
            }
        val faltan = when (r.sinPartido.size) {
            0 -> ""
            1 -> " Sin partido: ${r.sinPartido.single()}."
            in 2..4 -> " Sin partido: ${r.sinPartido.joinToString(", ")}."
            else -> " ${r.sinPartido.size} equipos sin partido (faltan horarios o rival)."
        }
        val apartados = s.apartados
        val conRenta = rentados.count { it !in s.locales && it !in pasados && it !in apartados }
        val conCorto = apartados.keys.count { it !in pasados }
        val avisoCortos = when (conCorto) {
            0 -> ""
            1 -> " Se respetó 1 horario apartado por torneos cortos."
            else -> " Se respetaron $conCorto horarios apartados por torneos cortos."
        }
        val avisoRentas = if (conRenta > 0) " Se saltaron $conRenta horarios con renta." else ""
        val avisoEmpalmes = if (bloqueosJugadores.isNotEmpty() && hubo && porJugadores == 0) " Sin empalmes con otras canchas." else ""
        _mensajes.tryEmit(base + faltan + JornadaGenerator.avisoAutogenerar(r, pasados.count { it !in s.locales && it !in apartados }) + avisoRentas + avisoCortos + avisoEmpalmes + Empalmes.avisoJugadores(porJugadores) + if (hubo) " Revisa los resaltados y aplica o descarta." else "")
    }

    /** Deja el tablero sin partidos de liga (los de torneos cortos se quedan) y regresa lo que había (para «Deshacer»). */
    fun limpiar(): Map<String, PartidoSemana> {
        val antes = _state.value.locales
        _state.update { it.copy(locales = TorneoCorto.conCortos(emptyMap(), it.locales), previaNuevos = emptyList(), previaAntes = null) }
        return antes
    }

    /** Regresa el tablero a lo publicado y devuelve lo que había (para «Deshacer»). */
    fun descartarCambios(): Map<String, PartidoSemana> {
        val antes = _state.value.locales
        _state.update { it.copy(locales = it.remotos, previaNuevos = emptyList(), previaAntes = null) }
        return antes
    }

    fun publicar() {
        val s = _state.value
        viewModelScope.launch {
            _state.update { it.copy(publicando = true, previaNuevos = emptyList(), previaAntes = null) }
            runCatching { repo.publicarJornada(s.semanaId, s.cancha, s.locales) }
                .onSuccess { guardado ->
                    _state.update { it.copy(publicando = false, remotos = guardado, locales = guardado) }
                    _mensajes.emit("¡Jornada publicada!")
                }
                .onFailure { e ->
                    _state.update { it.copy(publicando = false) }
                    _mensajes.emit("No se pudo publicar: ${e.message}")
                }
        }
    }
}
