package com.blacklabs.cantera.admin.ui.torneos

import com.blacklabs.cantera.admin.domain.ResumenesTorneo
import com.blacklabs.cantera.admin.domain.Interaccion
import com.blacklabs.cantera.admin.data.Cancha
import com.blacklabs.cantera.admin.data.Canchas
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.blacklabs.cantera.admin.data.CanteraRepository
import com.blacklabs.cantera.admin.data.ConfigLiguilla
import com.blacklabs.cantera.admin.data.Corto
import com.blacklabs.cantera.admin.data.Equipo
import com.blacklabs.cantera.admin.data.TipoTorneo
import com.blacklabs.cantera.admin.data.Jugador
import com.blacklabs.cantera.admin.data.JugadorEquipo
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import com.blacklabs.cantera.admin.data.AccionBitacora
import com.blacklabs.cantera.admin.data.CobrosRepository
import com.blacklabs.cantera.admin.data.CuotasTorneo
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.data.normalizarNombre
import com.blacklabs.cantera.admin.domain.AgendaRentas
import com.blacklabs.cantera.admin.domain.Elegibilidad
import com.blacklabs.cantera.admin.domain.Empalmes
import com.blacklabs.cantera.admin.domain.TorneoCorto
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import com.blacklabs.cantera.admin.domain.EstadisticasTorneo
import com.blacklabs.cantera.admin.domain.Liguilla
import com.blacklabs.cantera.admin.domain.RenombrarEquipos
import com.blacklabs.cantera.admin.domain.TamanoTorneo
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** Borrador editable de un torneo. `id == null` significa torneo nuevo. */
data class TorneoDraft(
    val id: String? = null,
    val nombre: String = "",
    val status: TorneoStatus = TorneoStatus.Activo,
    val equipos: List<Equipo> = emptyList(),
    val horarios: Set<String> = emptySet(),
    /** Se fija al crear el torneo y no cambia: sus horarios y jornadas son de esa cancha. */
    val canchaId: String = Cancha.RAPIDO,
    /**
     * Equipos guardados que se renombraron en este borrador: nombre guardado → nombre nuevo.
     * Al guardar, el nombre se cambia también en partidos, liguilla y jornada (ver RenombrarEquipos).
     */
    val renombres: Map<String, String> = emptyMap(),
    /** Inscripción y arbitraje por partido (ver COBROS.md). */
    val cuotas: CuotasTorneo = CuotasTorneo(),
    /** "2026-12-01": después de ese día ya no se agregan jugadores (salvo que el admin lo autorice). */
    val limiteRefuerzos: String? = null,
    val tipo: TipoTorneo = TipoTorneo.Liga,
    /** Sorteo, horarios propios y calendario; solo se usa si [esCorto]. */
    val corto: Corto = Corto(),
) {
    val esCorto get() = tipo != TipoTorneo.Liga
    val esNuevo get() = id == null
    val cancha get() = Canchas.de(canchaId)

    companion object {
        fun from(t: Torneo) = TorneoDraft(
            t.id, t.nombre,
            // La fase de un torneo corto se calcula sola: aquí solo está activo o inactivo hasta que tiene campeón
            if (TorneoCorto.esCorto(t) && t.status != TorneoStatus.Inactivo && t.configLiguilla?.campeon == null) TorneoStatus.Activo else t.status,
            t.equipos, t.horariosPermitidos.toSet(), t.canchaId,
            cuotas = t.cuotas, limiteRefuerzos = t.limiteRefuerzos,
            tipo = t.tipo, corto = t.corto ?: Corto(),
        )
    }
}

/** Jugador que no cumple la elegibilidad, esperando a que el admin lo autorice o no. */
data class PendienteForzar(
    val equipoIndex: Int,
    val jugador: Jugador,
    val motivos: List<Elegibilidad.Motivo>,
    /** null = agregar; si no, posición del jugador viejo que se vincula. */
    val vincularIndex: Int? = null,
) {
    val texto get() = Elegibilidad.texto(jugador.nombre, motivos)
}

data class TorneosUiState(
    val cancha: Cancha = Canchas.rapido,
    val cargando: Boolean = true,
    /** Torneos activos y en liguilla de [cancha] (en tiempo real). */
    val activos: List<Torneo> = emptyList(),
    /** Inactivos de [cancha]; se descargan solo al pulsar "Mostrar inactivos". */
    val inactivos: List<Torneo> = emptyList(),
    val mostrarInactivos: Boolean = false,
    val cargandoInactivos: Boolean = false,
    /** Rehaciendo resumen/salon e historial_jugadores («Recalcular resúmenes»). */
    val recalculando: Boolean = false,
    val draft: TorneoDraft? = null,
    val original: TorneoDraft? = null,
    val guardando: Boolean = false,
    val pendienteForzar: PendienteForzar? = null,
    /** Activos de todas las canchas: para no empalmar jugadores al armar un torneo corto. */
    val activosTodos: List<Torneo> = emptyList(),
    /** Revisando la cancha, generando o publicando el calendario de un torneo corto. */
    val ocupadoCorto: Boolean = false,
) {
    /** Solo los torneos de [cancha]: los activos y, si ya se descargaron, los inactivos. */
    val torneos: List<Torneo>
        get() = (activos + inactivos.filter { i -> activos.none { it.id == i.id } }).sortedBy { it.nombre.lowercase() }
    val visibles get() = if (mostrarInactivos) torneos else activos
    val hayCambios get() = draft != null && draft != original
    val torneoEditado get() = draft?.id?.let { id -> torneos.firstOrNull { it.id == id } }

    /** El borrador de un torneo corto con los resultados que van llegando. */
    val vistaCorto: Torneo? get() = draft?.takeIf { it.esCorto }?.let { d ->
        Torneo(
            d.id.orEmpty(), d.nombre, TorneoStatus.Activo, d.equipos, emptyList(), torneoEditado?.games.orEmpty(), null,
            canchaId = d.canchaId, tipo = d.tipo, corto = d.corto,
        )
    }

    /** Partidos del torneo corto que ya se jugaron. */
    val jugadosCorto: Set<String> get() = torneoEditado?.games.orEmpty().mapNotNull { it.corto }.toSet()

    /** Con partidos jugados o publicados ya no se cambia el tipo. */
    val tipoFijo get() = torneoEditado?.games.orEmpty().isNotEmpty() || draft?.corto?.semanas.orEmpty().isNotEmpty()

    /** Aviso si el documento del torneo abierto se acerca al límite de Firestore (ver TamanoTorneo). */
    val avisoTamano get() = torneoEditado?.let { TamanoTorneo.aviso(it.nombre, TamanoTorneo.estimar(it)) }
}

/** Torneos de una cancha; hay una instancia por cancha. */
class TorneosViewModel(
    cancha: Cancha = Canchas.rapido,
    /** Quien edita: para la bitácora (autorizaciones, cuotas, torneos eliminados). */
    private val usuario: Usuario? = null,
    private val repo: CanteraRepository = CanteraRepository.instance,
    private val cobrosRepo: CobrosRepository = CobrosRepository.instance,
) : ViewModel() {

    private val _state = MutableStateFlow(TorneosUiState(cancha = cancha))
    val state = _state.asStateFlow()

    /** Mensajes cortos para mostrar en un Snackbar. */
    private val _mensajes = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val mensajes = _mensajes.asSharedFlow()

    init {
        viewModelScope.launch {
            repo.torneos()
                .catch { e ->
                    _state.update { it.copy(cargando = false) }
                    _mensajes.emit("Error al cargar torneos: ${e.message}")
                }
                .collect { lista ->
                    _state.update { it.copy(cargando = false, activos = lista.filter { t -> t.canchaId == cancha.id }, activosTodos = lista) }
                }
        }
    }

    fun toggleInactivos() {
        val mostrar = !_state.value.mostrarInactivos
        _state.update { it.copy(mostrarInactivos = mostrar) }
        if (mostrar) cargarInactivos()
    }

    /** Vuelve a leer los inactivos (al mostrarlos, o al guardar un torneo mientras se ven). */
    private fun cargarInactivos() {
        viewModelScope.launch {
            _state.update { it.copy(cargandoInactivos = true) }
            runCatching { repo.torneosInactivos(_state.value.cancha) }
                .onSuccess { l -> _state.update { it.copy(inactivos = l, cargandoInactivos = false) } }
                .onFailure { e ->
                    _state.update { it.copy(cargandoInactivos = false) }
                    _mensajes.emit("No se pudieron cargar los inactivos: ${e.message}")
                }
        }
    }

    // ---------- Abrir / cerrar editor ----------

    fun abrir(id: String) {
        val torneo = _state.value.torneos.firstOrNull { it.id == id }
        val draft = torneo?.let(TorneoDraft::from) ?: TorneoDraft(canchaId = _state.value.cancha.id)
        _state.update { it.copy(draft = draft, original = draft) }
    }

    fun nuevo() {
        val draft = TorneoDraft(canchaId = _state.value.cancha.id)
        _state.update { it.copy(draft = draft, original = draft) }
    }

    fun cerrar() = _state.update { it.copy(draft = null, original = null) }

    // ---------- Edición del borrador ----------

    private fun editar(block: (TorneoDraft) -> TorneoDraft) =
        _state.update { s -> s.copy(draft = s.draft?.let(block)?.let { d -> if (d.esCorto && s.jugadosCorto.isEmpty()) alDia(d) else d }) }

    /** Si cambian los equipos (altas y bajas) el sorteo se ajusta y hay que volver a generar el calendario. */
    private fun alDia(d: TorneoDraft): TorneoDraft {
        val sorteo = TorneoCorto.ajustarSorteo(d.corto.sorteo, d.equipos.map { it.nombre })
        return if (sorteo == d.corto.sorteo) d else d.copy(corto = d.corto.copy(sorteo = sorteo, partidos = emptyList()))
    }

    /** Con partidos jugados, un torneo corto ya no agrega ni quita equipos. */
    fun equiposCerrados(): Boolean {
        val s = _state.value
        if (s.draft?.esCorto != true || s.jugadosCorto.isEmpty()) return false
        _mensajes.tryEmit("Este torneo ya tiene partidos jugados: no se pueden agregar ni quitar equipos.")
        return true
    }

    fun setNombre(nombre: String) = editar { it.copy(nombre = nombre) }
    fun setCuotas(cuotas: CuotasTorneo) = editar { it.copy(cuotas = cuotas) }
    fun setLimiteRefuerzos(dia: String?) = editar { it.copy(limiteRefuerzos = dia) }
    fun setStatus(status: TorneoStatus) = editar { it.copy(status = status) }

    fun toggleHorario(slotKey: String) = editar {
        it.copy(horarios = if (slotKey in it.horarios) it.horarios - slotKey else it.horarios + slotKey)
    }

    fun setHorariosDia(slots: List<String>, seleccionar: Boolean) = editar {
        it.copy(horarios = if (seleccionar) it.horarios + slots else it.horarios - slots.toSet())
    }

    fun agregarEquipo(nombre: String): Boolean {
        val limpio = nombre.trim().uppercase()
        val draft = _state.value.draft ?: return false
        if (limpio.isEmpty() || equiposCerrados()) return false
        // Sin importar acentos ni espacios ("ATLÉTICO" = "ATLETICO"), igual que el panel (Interaccion.repetidos)
        if (Interaccion.repetidos(listOf(limpio), draft.equipos.map { it.nombre }).isNotEmpty()) {
            _mensajes.tryEmit("Ya existe un equipo llamado $limpio")
            return false
        }
        editar { it.copy(equipos = it.equipos + Equipo(limpio)) }
        return true
    }

    /** Agrega varios equipos de una lista pegada (uno por línea o separados por coma). Devuelve cuántos entraron. */
    fun agregarEquipos(texto: String): Int {
        val draft = _state.value.draft ?: return 0
        if (equiposCerrados()) return 0
        val existentes = draft.equipos.map { it.nombre }
        val todos = separarNombres(texto)
        val nuevos = mutableListOf<String>()
        for (n in todos) if (Interaccion.repetidos(listOf(n), existentes + nuevos).isEmpty()) nuevos.add(n)
        if (nuevos.isNotEmpty()) editar { it.copy(equipos = it.equipos + nuevos.map(::Equipo)) }
        val omitidos = todos.size - nuevos.size
        if (omitidos > 0) _mensajes.tryEmit("$omitidos ya estaban")
        return nuevos.size
    }

    fun renombrarEquipo(index: Int, nombre: String): Boolean {
        val limpio = nombre.trim().uppercase()
        val draft = _state.value.draft ?: return false
        if (limpio.isEmpty()) return false
        if (Interaccion.repetidos(listOf(limpio), draft.equipos.filterIndexed { i, _ -> i != index }.map { it.nombre }).isNotEmpty()) {
            _mensajes.tryEmit("Ya existe un equipo llamado $limpio")
            return false
        }
        editar { d ->
            val actual = d.equipos.getOrNull(index)?.nombre ?: return@editar d
            d.copy(
                equipos = d.equipos.mapIndexed { i, eq -> if (i == index) eq.copy(nombre = limpio) else eq },
                renombres = registrarRenombre(d, actual, limpio),
                corto = TorneoCorto.renombrarCorto(d.corto) { if (normalizarNombre(it) == normalizarNombre(actual)) limpio else it },
            )
        }
        return true
    }

    private fun registrarRenombre(d: TorneoDraft, actual: String, nuevo: String): Map<String, String> =
        RenombrarEquipos.registrar(
            renombres = d.renombres,
            guardados = _state.value.original?.equipos.orEmpty().map { it.nombre }.toSet(),
            actual = actual,
            nuevo = nuevo,
        )

    /** Reemplaza los horarios (atajos como "Toda la semana" o copiar de otro torneo). */
    fun setHorarios(horarios: Set<String>) = editar { it.copy(horarios = horarios) }

    fun copiarHorariosDe(torneoId: String) {
        val origen = _state.value.torneos.firstOrNull { it.id == torneoId } ?: return
        setHorarios(origen.horariosPermitidos.toSet())
        _mensajes.tryEmit("Horarios copiados de ${origen.nombre}")
    }

    fun descartar() = _state.update { it.copy(draft = it.original) }

    fun eliminarEquipo(index: Int) {
        if (equiposCerrados()) return
        editar { d ->
            val nombre = d.equipos.getOrNull(index)?.nombre
            d.copy(
                equipos = d.equipos.filterIndexed { i, _ -> i != index },
                renombres = d.renombres.filterValues { it != nombre },
            )
        }
    }

    fun moverEquipo(index: Int, delta: Int) = editar { d ->
        val destino = index + delta
        if (destino !in d.equipos.indices) return@editar d
        val lista = d.equipos.toMutableList()
        lista.add(destino, lista.removeAt(index))
        d.copy(equipos = lista)
    }

    /** Equipo del borrador donde ya está inscrito el jugador, si hay uno. */
    fun equipoDe(jugadorId: String): String? =
        _state.value.draft?.equipos?.firstOrNull { eq -> eq.jugadores.any { it.jugadorId == jugadorId } }?.nombre

    /**
     * Motivos por los que [jugador] no puede entrar a ese equipo (ver Elegibilidad). Si hay alguno, no se
     * agrega: queda pendiente para que el admin lo autorice (o no) en un diálogo.
     */
    private fun bloqueado(equipoIndex: Int, jugador: Jugador, vincularIndex: Int? = null): Boolean {
        val d = _state.value.draft ?: return true
        val destino = d.equipos.getOrNull(equipoIndex)?.nombre ?: return true
        if (d.equipos[equipoIndex].jugadores.any { it.jugadorId == jugador.id }) {
            _mensajes.tryEmit("${jugador.nombre} ya está en $destino")
            return true
        }
        // Al vincular, el jugador viejo (solo nombre) ya está en este equipo: no cuenta como refuerzo nuevo
        val equipos = if (vincularIndex == null) d.equipos else d.equipos.mapIndexed { i, eq ->
            if (i == equipoIndex) eq.copy(jugadores = eq.jugadores.filterIndexed { j, _ -> j != vincularIndex }) else eq
        }
        val motivos = Elegibilidad.revisar(
            equipos, destino, jugador.id, jugador.nombre,
            d.limiteRefuerzos.takeIf { vincularIndex == null && !d.esNuevo }, LocalDate.now(),
        )
        if (motivos.isEmpty()) return false
        _state.update { it.copy(pendienteForzar = PendienteForzar(equipoIndex, jugador, motivos, vincularIndex)) }
        return true
    }

    fun descartarForzar() = _state.update { it.copy(pendienteForzar = null) }

    /** El admin autoriza al jugador pese a la regla; queda en la bitácora. */
    fun forzar() {
        val p = _state.value.pendienteForzar ?: return
        val d = _state.value.draft ?: return
        _state.update { it.copy(pendienteForzar = null) }
        if (p.vincularIndex == null) agregarSinRevisar(p.equipoIndex, p.jugador)
        else vincularSinRevisar(p.equipoIndex, p.vincularIndex, p.jugador)
        val equipo = d.equipos.getOrNull(p.equipoIndex)?.nombre.orEmpty()
        val u = usuario ?: return
        viewModelScope.launch {
            runCatching {
                cobrosRepo.registrarEnBitacora(u, AccionBitacora.ElegibilidadForzada, "${d.nombre} · $equipo: ${p.texto}", d.id?.let { "torneos/$it" }.orEmpty())
            }
        }
    }

    /** Agrega a la plantilla un jugador de la colección, si cumple la elegibilidad (ver [bloqueado]). */
    fun agregarJugador(equipoIndex: Int, jugador: Jugador): Boolean {
        if (bloqueado(equipoIndex, jugador)) return false
        agregarSinRevisar(equipoIndex, jugador)
        return true
    }

    private fun agregarSinRevisar(equipoIndex: Int, jugador: Jugador) {
        editar { d ->
            d.copy(equipos = d.equipos.mapIndexed { i, eq ->
                if (i == equipoIndex) eq.copy(jugadores = eq.jugadores + JugadorEquipo(jugador.nombre, jugador.id)) else eq
            })
        }
    }

    /** Liga un jugador viejo (solo nombre) con su registro en la colección para que acumule estadísticas. */
    fun vincularJugador(equipoIndex: Int, jugadorIndex: Int, jugador: Jugador): Boolean {
        if (bloqueado(equipoIndex, jugador, jugadorIndex)) return false
        vincularSinRevisar(equipoIndex, jugadorIndex, jugador)
        return true
    }

    private fun vincularSinRevisar(equipoIndex: Int, jugadorIndex: Int, jugador: Jugador) {
        editar { d ->
            d.copy(equipos = d.equipos.mapIndexed { i, eq ->
                if (i != equipoIndex) eq
                else eq.copy(jugadores = eq.jugadores.mapIndexed { j, je ->
                    if (j == jugadorIndex) JugadorEquipo(jugador.nombre, jugador.id) else je
                })
            })
        }
    }

    /** Lista pegada: uno por renglón o separados por coma; quita números y viñetas (Interaccion.nombresPegados). */
    private fun separarNombres(texto: String) = Interaccion.nombresPegados(texto).map { it.uppercase() }.distinct()

    fun eliminarJugador(equipoIndex: Int, jugadorIndex: Int) = editar { d ->
        d.copy(equipos = d.equipos.mapIndexed { i, eq ->
            if (i == equipoIndex) eq.copy(jugadores = eq.jugadores.filterIndexed { j, _ -> j != jugadorIndex }) else eq
        })
    }

    // ---------- Torneos cortos (espejo de public/js/admin/torneos/corto.js; las reglas, en domain/TorneoCorto.kt) ----------

    fun setTipo(tipo: TipoTorneo) {
        val s = _state.value
        if (tipo == s.draft?.tipo) return
        if (s.tipoFijo) {
            _mensajes.tryEmit("El tipo ya no se puede cambiar: el torneo ya tiene partidos.")
            return
        }
        editar { it.copy(tipo = tipo, corto = it.corto.copy(partidos = emptyList())) }
    }

    private fun editarCorto(block: (Corto) -> Corto) = editar { it.copy(corto = block(it.corto)) }

    fun sortear() {
        if (_state.value.jugadosCorto.isEmpty()) editarCorto { it.copy(sorteo = it.sorteo.shuffled(), partidos = emptyList()) }
    }

    fun intercambiarSorteo(a: String, b: String) {
        if (_state.value.jugadosCorto.isNotEmpty()) return
        editarCorto { c -> c.copy(sorteo = c.sorteo.map { if (it == a) b else if (it == b) a else it }, partidos = emptyList()) }
    }

    fun setTercerLugar(si: Boolean) {
        if (_state.value.jugadosCorto.isEmpty()) editarCorto { it.copy(tercerLugar = si, partidos = emptyList()) }
    }

    private fun ahoraTexto() = LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm"))

    /** Hace una tarea del calendario a la vez y avisa si falla. */
    private fun tareaCorto(alFallar: String, tarea: suspend (TorneoDraft) -> Unit) {
        val d = _state.value.draft ?: return
        if (_state.value.ocupadoCorto) return
        _state.update { it.copy(ocupadoCorto = true) }
        viewModelScope.launch {
            runCatching { tarea(d) }.onFailure { _mensajes.emit("$alFallar: ${it.message}") }
            _state.update { it.copy(ocupadoCorto = false) }
        }
    }

    /** ¿El borrador sigue siendo el mismo torneo con el mismo sorteo? (mientras se leía pudo cambiar) */
    private fun sigue(d: TorneoDraft) = _state.value.draft.let { it != null && it.id == d.id && it.tipo == d.tipo && it.corto.sorteo == d.corto.sorteo }

    /** Partidos y rentas de ese día en la cancha, sin contar los de este mismo torneo. */
    private suspend fun ocupadoEse(d: TorneoDraft, fecha: String): List<TorneoCorto.Ocupado> {
        val dia = LocalDate.parse(fecha)
        val partidos = repo.leerJornada(TorneoCorto.semanaDeFecha(fecha), d.cancha).filterValues { d.id == null || it.torneoId != d.id }
        val rentas = cobrosRepo.leerRentas(fecha, fecha)
        return AgendaRentas.agenda(
            AgendaRentas.partidosDelDia(dia, partidos, d.cancha.esquema),
            AgendaRentas.rentasDelDia(rentas, fecha, d.canchaId),
        ).map { TorneoCorto.Ocupado(it.inicioMin, it.finMin, it.descripcion) }
    }

    /** Agrega [seguidos] horarios, uno cada 50 minutos desde [hora], hasta el primero que no se pueda. */
    fun agregarHorarios(fecha: String, hora: String, seguidos: Int, onListo: () -> Unit) {
        val previo = TorneoCorto.errorHorario(_state.value.draft?.corto?.horarios.orEmpty(), fecha, hora, ahora = ahoraTexto())
        if (previo != null) {
            _mensajes.tryEmit(previo)
            return
        }
        tareaCorto("No se pudo revisar la cancha") { d ->
            val ocupado = ocupadoEse(d, fecha)
            if (!sigue(d)) return@tareaCorto
            val n = seguidos.coerceIn(1, 12)
            var puestos = 0
            var error: String? = null
            var h = hora
            while (puestos < n && error == null) {
                val m = TorneoCorto.minutos(hora) + TorneoCorto.DURACION_MIN * puestos
                h = "%02d:%02d".format(java.util.Locale.US, m / 60, m % 60)
                error = TorneoCorto.errorHorario(_state.value.draft?.corto?.horarios.orEmpty(), fecha, h, ocupado, ahoraTexto())
                if (error == null) {
                    val nuevo = "$fecha $h"
                    editarCorto { it.copy(horarios = (it.horarios + nuevo).sorted()) }
                    puestos++
                }
            }
            if (puestos > 0) onListo()
            if (error != null) _mensajes.emit((if (puestos > 0) "Se agregaron $puestos. " else "") + (if (n > 1) "$h: " else "") + error)
        }
    }

    fun quitarHorarioCorto(h: String) {
        val s = _state.value
        val usado = s.draft?.corto?.partidos.orEmpty().any { it.horario == h }
        if (usado && s.jugadosCorto.isNotEmpty()) {
            _mensajes.tryEmit("Ese horario tiene partido: primero muévelo a otro.")
            return
        }
        editarCorto { it.copy(horarios = it.horarios - h, partidos = if (usado) emptyList() else it.partidos) }
    }

    /** Horas en las que un equipo tiene jugadores en otra cancha: «2027-01-15 10:00» → empalmes. */
    private suspend fun empalmesOtras(d: TorneoDraft): Map<String, List<Empalmes.Empalme>> {
        val s = _state.value
        val jornadas = d.corto.horarios.map { TorneoCorto.semanaDeFecha(it.take(10)) }.distinct().associateWith { semana ->
            Canchas.todas.filter { it.id != d.canchaId }.associate { it.id to repo.leerJornada(semana, it) }
        }
        val torneo = Torneo(
            d.id ?: "nuevo", d.nombre, TorneoStatus.Activo, d.equipos, emptyList(), emptyList(), null,
            canchaId = d.canchaId, tipo = d.tipo, corto = d.corto,
        )
        return Empalmes.ocupadosCorto(torneo, s.activosTodos, jornadas)
    }

    fun generarCalendario() {
        if (_state.value.jugadosCorto.isNotEmpty()) return
        tareaCorto("No se pudo generar") { d ->
            val empalmes = empalmesOtras(d).mapValues { (_, l) -> l.map { it.equipo } }
            if (!sigue(d)) return@tareaCorto
            val c = _state.value.draft?.corto ?: return@tareaCorto
            val r = TorneoCorto.programar(
                TorneoCorto.armarPartidos(d.tipo, c.sorteo, c.tercerLugar), c.horarios.filter { it > ahoraTexto() }, empalmes,
            )
            if (r.error == null) editarCorto { it.copy(partidos = r.partidos) }
            _mensajes.emit(
                r.error ?: ((if (r.seguidos) "Calendario listo, pero a algunos equipos les pueden tocar dos partidos seguidos; con más horarios descansan." else "Calendario listo.") +
                    " Revísalo, guarda y publícalo."),
            )
        }
    }

    /** Mueve un partido (o lo cambia con otro de su ronda) y avisa si alguien ya juega a esa hora en otra cancha. */
    fun moverPartidoCorto(id: String, horario: String) {
        val s = _state.value
        val partidos = s.draft?.corto?.partidos ?: return
        val error = TorneoCorto.errorMover(partidos, id, horario, s.jugadosCorto)
        if (error != null) {
            _mensajes.tryEmit(error)
            return
        }
        editarCorto { it.copy(partidos = TorneoCorto.moverPartido(it.partidos, id, horario)) }
        val d = _state.value.draft ?: return
        viewModelScope.launch {
            // El aviso es solo ayuda: si no se puede leer, no pasa nada
            runCatching {
                val suyos = TorneoCorto.posibles(d.corto.partidos, id).map(::normalizarNombre)
                empalmesOtras(d)[horario].orEmpty().firstOrNull { normalizarNombre(it.equipo) in suyos }?.let { _mensajes.emit("Ojo: ${it.texto}.") }
            }
        }
    }

    /** Desde que se agregaron los horarios pudo apartarse una renta o publicarse la liga: se revisa antes de confirmar. */
    fun revisarPublicacion(onListo: () -> Unit) = tareaCorto("No se pudo revisar la cancha") { d ->
        val jugados = _state.value.jugadosCorto
        val ocupado = d.corto.partidos.map { it.fecha }.distinct().associateWith { ocupadoEse(d, it) }
        val malo = d.corto.partidos.filter { it.id !in jugados }.firstNotNullOfOrNull { p ->
            TorneoCorto.errorHorario(emptyList(), p.fecha, p.hora, ocupado[p.fecha].orEmpty())?.let { p to it }
        }
        when {
            _state.value.draft != d -> Unit
            malo != null -> _mensajes.emit("${malo.first.id} (${tituloFecha(malo.first.fecha)} ${malo.first.hora}): ${malo.second} Muévelo antes de publicar.")
            else -> onListo()
        }
    }

    fun publicarCalendario() = tareaCorto("No se pudo publicar") { d ->
        val id = d.id ?: return@tareaCorto
        val semanas = repo.publicarCorto(id)
        _state.update { s ->
            fun con(x: TorneoDraft?) = if (x?.id == id) x.copy(corto = x.corto.copy(publicado = true, semanas = semanas)) else x
            s.copy(draft = con(s.draft), original = con(s.original))
        }
        _mensajes.emit("¡Calendario publicado!")
    }

    // ---------- Persistencia ----------

    /** Guarda el borrador. Devuelve el id del torneo (nuevo o existente) vía [onSaved]. */
    fun guardar(onSaved: (String) -> Unit = {}) {
        val d = _state.value.draft ?: return
        if (d.nombre.isBlank()) {
            _mensajes.tryEmit("El torneo necesita un nombre")
            return
        }
        val base = _state.value.original?.equipos.orEmpty()
        val cuotasAntes = _state.value.original?.cuotas
        viewModelScope.launch {
            _state.update { it.copy(guardando = true) }
            runCatching {
                val horarios = d.horarios.sorted()
                if (d.id == null) {
                    val id = repo.crearTorneo(d.nombre.trim(), d.status, d.equipos, horarios, d.cancha, d.cuotas, d.limiteRefuerzos, d.tipo, d.corto)
                    id to CanteraRepository.TorneoGuardado(d.equipos, 0)
                } else {
                    // Los equipos guardados pueden traer refuerzos agregados mientras se editaba
                    d.id to repo.actualizarTorneo(d.id, d.nombre.trim(), d.status, base, d.equipos, horarios, d.renombres, d.cuotas, d.limiteRefuerzos, d.tipo, d.corto)
                }.also {
                    // Cambiar las cuotas cambia lo que deben todos los equipos: que quede registrado
                    if (d.id != null && cuotasAntes != null && cuotasAntes != d.cuotas && usuario != null) {
                        runCatching {
                            cobrosRepo.registrarEnBitacora(
                                usuario, AccionBitacora.CuotasCambiadas,
                                "${d.nombre.trim()}: inscripción ${dinero(cuotasAntes.inscripcionCent)} → ${dinero(d.cuotas.inscripcionCent)}, " +
                                    "arbitraje ${dinero(cuotasAntes.arbitrajeCent)} → ${dinero(d.cuotas.arbitrajeCent)}",
                                "torneos/${d.id}",
                            )
                        }
                    }
                }
            }.onSuccess { (id, resultado) ->
                val guardado = d.copy(
                    id = id, equipos = resultado.equipos, renombres = emptyMap(),
                    corto = if (d.esCorto) resultado.corto ?: TorneoCorto.guardarCorto(null, d.corto) else Corto(),
                )
                _state.update { it.copy(guardando = false, draft = guardado, original = guardado) }
                // Pudo pasar de activo a inactivo o al revés: la lista de inactivos no es en tiempo real
                if (_state.value.mostrarInactivos || d.status == TorneoStatus.Inactivo) cargarInactivos()
                val aviso = TamanoTorneo.aviso(guardado.nombre.trim(), resultado.bytes)
                _mensajes.emit(aviso?.let { "Cambios guardados. $it" } ?: "Cambios guardados")
                onSaved(id)
            }.onFailure { e ->
                _state.update { it.copy(guardando = false) }
                _mensajes.emit("No se pudo guardar: ${e.message}")
            }
        }
    }

    fun eliminar(id: String, onDone: () -> Unit) {
        viewModelScope.launch {
            val nombre = _state.value.torneos.firstOrNull { it.id == id }?.nombre.orEmpty()
            runCatching { repo.eliminarTorneo(id, nombre, usuario) }
                .onSuccess { cerrar(); _mensajes.emit("Torneo eliminado"); onDone() }
                .onFailure { _mensajes.emit("No se pudo eliminar: ${it.message}") }
        }
    }

    // ---------- Liguilla ----------

    fun iniciarLiguilla(torneo: Torneo, cantidad: Int) {
        val config = Liguilla.iniciar(torneo, cantidad).getOrElse {
            _mensajes.tryEmit(it.message ?: "No se pudo iniciar la liguilla")
            return
        }
        viewModelScope.launch {
            runCatching { repo.iniciarLiguilla(torneo.id, config) }
                .onSuccess {
                    editar { it.copy(status = TorneoStatus.Liguilla) }
                    _state.update { it.copy(original = it.original?.copy(status = TorneoStatus.Liguilla)) }
                    _mensajes.emit("Liguilla iniciada 🏆")
                }
                .onFailure { _mensajes.emit("Error: ${it.message}") }
        }
    }

    /** Calcula la siguiente ronda; si todo está listo devuelve la acción a confirmar. */
    fun prepararAvance(torneo: Torneo): Liguilla.Avance = Liguilla.avanzar(torneo)

    /** Guarda la ronda. Si es el cierre de la final, también suma las estadísticas del torneo a los jugadores. */
    fun confirmarAvance(torneo: Torneo, config: ConfigLiguilla, exito: String) {
        // Un doble toque en "Confirmar" no debe guardar la ronda (ni sumar estadísticas) dos veces
        if (avanzando) return
        avanzando = true
        viewModelScope.launch {
            runCatching {
                val campeon = config.campeon
                if (campeon == null) {
                    repo.actualizarLiguilla(torneo.id, config)
                    exito
                } else {
                    val cierre = EstadisticasTorneo.alCerrar(torneo, campeon)
                    avisoSalon(repo.cerrarLiguilla(torneo.id, config, cierre.stats))
                    // Un torneo corto está guardado como activo hasta este momento
                    if (TorneoCorto.esCorto(torneo)) _state.update { s ->
                        if (s.draft?.id != torneo.id) s
                        else s.copy(draft = s.draft.copy(status = TorneoStatus.Liguilla), original = s.original?.copy(status = TorneoStatus.Liguilla))
                    }
                    if (cierre.goleadores.isEmpty()) exito
                    else "$exito · Goleador: ${cierre.goleadores.joinToString(", ")} (${cierre.golesGoleador})"
                }
            }
                .onSuccess { _mensajes.emit(it) }
                .onFailure {
                    if (it is CanteraRepository.LiguillaYaCerrada) _mensajes.emit(it.message.orEmpty())
                    else _mensajes.emit("Error: ${it.message}")
                }
            avanzando = false
        }
    }

    private var avanzando = false

    /** Avisa si resumen/salon (Salón de la fama de la web) se acerca a 1 MiB o ya no cupo el torneo (como el panel). */
    private fun avisoSalon(r: CanteraRepository.TamanoSalon) {
        val kb = r.bytes / 1024
        if (!r.cabe) _mensajes.tryEmit("El Salón de la fama ya está lleno ($kb KB): este torneo no se agregó. Usa «Recalcular resúmenes» para dejar los más recientes.")
        else if (r.bytes > ResumenesTorneo.AVISO_SALON_BYTES) _mensajes.tryEmit("El Salón de la fama ocupa $kb KB de 1,024: se acerca al límite.")
    }

    /** Rehace los resúmenes de la web desde los torneos con campeón (1 lectura por torneo). Espejo de recalcularResumenes del panel. */
    fun recalcularResumenes() {
        if (_state.value.recalculando) return
        _state.update { it.copy(recalculando = true) }
        viewModelScope.launch {
            runCatching { repo.recalcularResumenes() }
                .onSuccess { r ->
                    _mensajes.emit("Resúmenes listos: ${r.torneos} torneos y ${r.jugadores} jugadores (${r.bytes / 1024} KB)" +
                        if (r.omitidos > 0) " · ${r.omitidos} torneos viejos no cupieron" else "")
                }
                .onFailure { _mensajes.emit("No se pudieron recalcular: ${it.message}") }
            _state.update { it.copy(recalculando = false) }
        }
    }

    /** Archiva un torneo con campeón (ver CanteraRepository.archivarTorneo) y cierra el editor. */
    fun archivar(torneo: Torneo) {
        if (avanzando) return
        avanzando = true
        viewModelScope.launch {
            runCatching { repo.archivarTorneo(torneo.id, usuario) }
                .onSuccess { jornadas ->
                    cerrar()
                    if (_state.value.mostrarInactivos) cargarInactivos()
                    _mensajes.emit(
                        if (jornadas > 0) "${torneo.nombre} archivado · $jornadas jornadas viejas borradas"
                        else "${torneo.nombre} archivado"
                    )
                }
                .onFailure { _mensajes.emit("No se pudo archivar: ${it.message}") }
            avanzando = false
        }
    }

    fun mensaje(texto: String) {
        _mensajes.tryEmit(texto)
    }
}
