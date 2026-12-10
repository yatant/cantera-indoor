package com.blacklabs.cantera.admin.ui.jornada

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.blacklabs.cantera.admin.data.Cancha
import com.blacklabs.cantera.admin.data.CanteraRepository
import com.blacklabs.cantera.admin.data.CobrosRepository
import com.blacklabs.cantera.admin.data.Canchas
import com.blacklabs.cantera.admin.data.GrupoLigado
import com.blacklabs.cantera.admin.data.Horarios
import com.blacklabs.cantera.admin.data.PartidoSemana
import com.blacklabs.cantera.admin.data.Renta
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import com.blacklabs.cantera.admin.domain.AgendaRentas
import com.blacklabs.cantera.admin.domain.EquiposLigados
import com.blacklabs.cantera.admin.domain.JornadaGenerator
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
    val torneos: List<Torneo> = emptyList(),
    /** Lo que está publicado en Firestore. */
    val remotos: Map<String, PartidoSemana> = emptyMap(),
    /** Lo que se está editando en el tablero (se publica con el botón). */
    val locales: Map<String, PartidoSemana> = emptyMap(),
    val publicando: Boolean = false,
    /** Rentas de la semana (todas las canchas). Vacío si el usuario no puede verlas (árbitro). */
    val rentas: List<Renta> = emptyList(),
    /** Equipos ligados entre canchas (no juegan a la misma hora). */
    val grupos: List<GrupoLigado> = emptyList(),
    /** Lo publicado esta semana en las otras canchas: id de cancha → partidos. */
    val otrasJornadas: Map<String, Map<String, PartidoSemana>> = emptyMap(),
    /** Todos los torneos activos (de todas las canchas), para ligar equipos y sugerir. */
    val torneosTodas: List<Torneo> = emptyList(),
    /** Solo el admin liga equipos (el árbitro ve los avisos). */
    val puedeLigar: Boolean = false,
) {
    val cargando get() = cargandoTorneos || cargandoJornada
    val hayCambios get() = locales != remotos

    /** Horarios cuyo partido difiere de lo publicado (nuevos, editados o quitados). */
    val slotsCambiados: Set<String>
        get() = (locales.keys + remotos.keys).filterTo(mutableSetOf()) { locales[it] != remotos[it] }

    val totalSlots get() = cancha.totalSlots

    /** Horarios de esta cancha que tienen una renta apartada encima. */
    val rentasPorSlot: Map<String, List<Renta>>
        get() = AgendaRentas.rentasPorSlot(domingo, cancha.esquema, rentas, cancha.id)

    /** Partidos del tablero que chocan con una renta apartada. */
    val choquesRentas: Map<String, List<Renta>>
        get() = rentasPorSlot.filterKeys { it in locales }

    /** Por horario, equipos de esta cancha cuyo ligado ya juega a esa hora en otra cancha. */
    val ocupadosLigados: Map<String, List<EquiposLigados.Empalme>>
        get() = EquiposLigados.ocupados(cancha.id, grupos, otrasJornadas)

    /**
     * Empalmes con otras canchas: equipos ligados y, sin ligarlos, equipos que comparten jugadores.
     * El autogenerador los evita y a mano se avisa.
     */
    val ocupadosTodos: Map<String, List<EquiposLigados.Empalme>>
        get() = EquiposLigados.juntarOcupados(ocupadosLigados, EquiposLigados.ocupadosPorJugadores(cancha.id, torneosTodas, otrasJornadas))

    /** Partidos del tablero que se empalman con otra cancha (sin contar los ya jugados). */
    val choquesLigados: Map<String, List<EquiposLigados.Empalme>>
        get() = EquiposLigados.choques(locales.filterValues { !it.finalizado }, ocupadosTodos)

    /** Ocupados / total por día, con aviso si algún partido no tiene rival. */
    val resumenDias: Map<String, DiaResumen>
        get() = Horarios.dias.associateWith { dia ->
            val delDia = locales.values.filter { it.dia == dia }
            DiaResumen(delDia.size, cancha.esquema[dia].orEmpty().size, alerta = delDia.any { it.visitor == null })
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

    private val _state = MutableStateFlow(JornadaUiState(cancha = cancha, puedeLigar = conRentas))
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
                            torneos = lista.filter { t -> t.status != TorneoStatus.Inactivo && t.canchaId == cancha.id },
                            torneosTodas = lista.filter { t -> t.status != TorneoStatus.Inactivo },
                        )
                    }
                }
        }
        viewModelScope.launch {
            repo.gruposLigados()
                .catch { e -> _mensajes.emit("No se pudieron cargar los equipos ligados: ${e.message}") }
                .collect { l -> _state.update { it.copy(grupos = l) } }
        }
        // Lo publicado en las otras canchas, para no empalmar a los equipos ligados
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
                        // Si no hay ediciones locales, el tablero sigue a Firestore
                        val locales = if (s.locales == s.remotos) remotos else s.locales
                        s.copy(cargandoJornada = false, remotos = remotos, locales = locales)
                    }
                }
        }
        if (conRentas) {
            val domingo = _state.value.domingo
            viewModelScope.launch {
                // Lunes a sábado: los días con jornada
                cobros.rentas(domingo.plusDays(1).toString(), domingo.plusDays(6).toString())
                    .catch { e -> _mensajes.emit("No se pudieron cargar las rentas: ${e.message}") }
                    .collect { l -> _state.update { it.copy(rentas = l) } }
            }
        }
    }

    /** Guarda el partido en [slotKey]. Si venía de otro horario ([origen]), lo mueve. */
    fun asignar(slotKey: String, torneo: Torneo, local: String, visitor: String?, origen: String = slotKey) {
        val antes = _state.value
        if (!JornadaGenerator.horarioPermitido(torneo, slotKey, antes.locales[origen], origen)) {
            _mensajes.tryEmit("${Horarios.diaDe(slotKey)} ${Horarios.horaDe(slotKey)} no está entre los horarios de ${torneo.nombre}.")
            return
        }
        val empalmes = EquiposLigados.empalmesDe(slotKey, local, visitor, antes.ocupadosTodos)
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
            s.copy(locales = s.locales - origen + (slotKey to partido))
        }
    }

    fun quitar(slotKey: String) = _state.update { it.copy(locales = it.locales - slotKey) }

    fun autogenerar() {
        val s = _state.value
        if (s.torneos.isEmpty()) {
            _mensajes.tryEmit("No hay torneos cargados.")
            return
        }
        val rentados = s.rentasPorSlot.keys
        val ligados = EquiposLigados.bloqueos(s.ocupadosTodos)
        val r = JornadaGenerator.generar(s.torneos, s.locales, s.cancha, bloqueados = rentados, ocupadosEquipo = ligados)
        _state.update { it.copy(locales = r.partidos) }
        // Los que ya estaban en el tablero (a mano) pueden seguir empalmados: se avisa
        val porJugadores = _state.value.choquesLigados.values.count { l -> l.any { it.jugadores.isNotEmpty() } }
        val base = if (r.agregados > 0) "Se agregaron ${r.agregados} partidos." else "No hay más cruces posibles."
        val faltan = when (r.sinPartido.size) {
            0 -> ""
            1 -> " Sin partido: ${r.sinPartido.single()}."
            in 2..4 -> " Sin partido: ${r.sinPartido.joinToString(", ")}."
            else -> " ${r.sinPartido.size} equipos sin partido (faltan horarios o rival)."
        }
        val conRenta = rentados.count { it !in s.locales }
        val avisoRentas = if (conRenta > 0) " Se saltaron $conRenta horarios con renta." else ""
        val avisoLigados = if (ligados.isNotEmpty() && r.agregados > 0 && porJugadores == 0) " Sin empalmes con otras canchas." else ""
        _mensajes.tryEmit(base + faltan + avisoRentas + avisoLigados + EquiposLigados.avisoJugadores(porJugadores) + if (r.agregados > 0) " Revisa y publica." else "")
    }

    // ---------- Equipos ligados ----------

    /**
     * Guarda el grupo si es válido. Los errores van a [onError] y no al snackbar: el diálogo y la hoja
     * de equipos ligados lo tapan y parecería que no pasó nada.
     */
    fun guardarGrupo(grupo: GrupoLigado, onError: (String) -> Unit, onDone: () -> Unit) {
        EquiposLigados.validar(grupo, _state.value.grupos)?.let { onError(it); return }
        viewModelScope.launch {
            runCatching { repo.guardarGrupoLigado(grupo) }
                .onSuccess { _mensajes.emit("Equipos ligados: ${grupo.nombre.trim()}"); onDone() }
                .onFailure { e -> onError("No se pudo guardar: ${e.message}") }
        }
    }

    fun borrarGrupo(grupo: GrupoLigado, onError: (String) -> Unit) {
        viewModelScope.launch {
            runCatching { repo.borrarGrupoLigado(grupo.id) }
                .onSuccess { _mensajes.emit("Se quitó «${grupo.nombre}»") }
                .onFailure { e -> onError("No se pudo quitar: ${e.message}") }
        }
    }

    fun limpiar() = _state.update { it.copy(locales = emptyMap()) }

    fun descartarCambios() = _state.update { it.copy(locales = it.remotos) }

    fun publicar() {
        val s = _state.value
        viewModelScope.launch {
            _state.update { it.copy(publicando = true) }
            runCatching { repo.publicarJornada(s.semanaId, s.cancha, s.locales) }
                .onSuccess {
                    _state.update { it.copy(publicando = false, remotos = s.locales) }
                    _mensajes.emit("¡Jornada publicada!")
                }
                .onFailure { e ->
                    _state.update { it.copy(publicando = false) }
                    _mensajes.emit("No se pudo publicar: ${e.message}")
                }
        }
    }
}
