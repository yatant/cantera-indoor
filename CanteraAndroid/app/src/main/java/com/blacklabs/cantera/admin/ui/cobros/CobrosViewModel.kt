package com.blacklabs.cantera.admin.ui.cobros

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.blacklabs.cantera.admin.data.Canchas
import com.blacklabs.cantera.admin.data.CanteraRepository
import com.blacklabs.cantera.admin.data.Cobro
import com.blacklabs.cantera.admin.data.CobroNuevo
import com.blacklabs.cantera.admin.data.CobrosRepository
import com.blacklabs.cantera.admin.data.ConceptoCobro
import com.blacklabs.cantera.admin.data.ConfigRentas
import com.blacklabs.cantera.admin.data.Horarios
import com.blacklabs.cantera.admin.data.MetodoPago
import com.blacklabs.cantera.admin.data.Pagador
import com.blacklabs.cantera.admin.data.PosRepository
import com.blacklabs.cantera.admin.data.Renta
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import com.blacklabs.cantera.admin.data.Turno
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.data.mensajeDeError
import com.blacklabs.cantera.admin.domain.AgendaRentas
import com.blacklabs.cantera.admin.domain.CobranzaEquipos
import com.blacklabs.cantera.admin.ui.cuenta.Operacion
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.YearMonth
import java.time.ZoneId

data class CobrosUiState(
    /** Turno de caja abierto de quien cobra; el cajero no puede cobrar sin él. */
    val turno: Turno? = null,
    val cargandoTurno: Boolean = true,
    // Equipos
    val torneos: List<Torneo> = emptyList(),
    val torneoId: String? = null,
    val cobrosTorneo: List<Cobro>? = null,
    // Rentas
    val lunes: LocalDate = LocalDate.now().with(DayOfWeek.MONDAY),
    val rentas: List<Renta>? = null,
    val cobrosRentas: List<Cobro> = emptyList(),
    val configRentas: ConfigRentas = ConfigRentas(),
    // Historial
    val mes: YearMonth = YearMonth.now(),
    val cobrosMes: List<Cobro>? = null,
    val op: Operacion = Operacion(),
) {
    val torneo get() = torneos.firstOrNull { it.id == torneoId }
    val estados get() = torneo?.let { t -> cobrosTorneo?.let { CobranzaEquipos.estados(t, it) } }
    val domingo: LocalDate get() = lunes.plusDays(6)

    /** Pagado por renta (sin cancelados). */
    val pagadoPorRenta: Map<String, Long>
        get() = cobrosRentas.filter { !it.cancelado && it.rentaId != null }.groupBy { it.rentaId!! }.mapValues { (_, l) -> l.sumOf { it.montoCent } }
}

/** Sección Cobros: cuotas de los equipos, rentas de cancha e historial. Ver COBROS.md. */
@OptIn(ExperimentalCoroutinesApi::class)
class CobrosViewModel(
    private val usuario: Usuario,
    private val repo: CobrosRepository = CobrosRepository.instance,
    private val pos: PosRepository = PosRepository.instance,
    private val liga: CanteraRepository = CanteraRepository.instance,
) : ViewModel() {
    private val _state = MutableStateFlow(CobrosUiState())
    val state = _state.asStateFlow()
    private val _mensajes = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val mensajes = _mensajes.asSharedFlow()

    init {
        viewModelScope.launch {
            pos.turnoAbierto(usuario.uid).catch { _state.update { it.copy(cargandoTurno = false) } }
                .collect { t -> _state.update { it.copy(turno = t, cargandoTurno = false) } }
        }
        viewModelScope.launch {
            liga.torneos()
                .catch { e -> _mensajes.emit("No se pudieron cargar los torneos: ${mensajeDeError(e)}") }
                .collect { lista ->
                    val visibles = lista.filter { it.status != TorneoStatus.Inactivo }
                        .sortedWith(compareByDescending<Torneo> { it.cuotas.cobra }.thenBy { it.nombre.lowercase() })
                    _state.update { s ->
                        s.copy(torneos = visibles, torneoId = s.torneoId?.takeIf { id -> visibles.any { it.id == id } } ?: visibles.firstOrNull()?.id)
                    }
                }
        }
        viewModelScope.launch {
            _state.map { it.torneoId }.distinctUntilChanged()
                .flatMapLatest { id -> if (id == null) flowOf(emptyList()) else repo.cobrosDelTorneo(id) }
                .catch { e -> _mensajes.emit("No se pudieron cargar los cobros: ${mensajeDeError(e)}"); _state.update { it.copy(cobrosTorneo = emptyList()) } }
                .collect { l -> _state.update { it.copy(cobrosTorneo = l) } }
        }
        viewModelScope.launch {
            _state.map { it.lunes }.distinctUntilChanged()
                .flatMapLatest { l -> repo.rentas(l.toString(), l.plusDays(6).toString()) }
                .catch { e -> _mensajes.emit("No se pudieron cargar las rentas: ${mensajeDeError(e)}"); _state.update { it.copy(rentas = emptyList()) } }
                .collect { l -> _state.update { it.copy(rentas = l) } }
        }
        viewModelScope.launch {
            _state.map { it.lunes }.distinctUntilChanged()
                .flatMapLatest { l -> repo.cobrosDeRentas(l.toString(), l.plusDays(6).toString()) }
                .catch { }
                .collect { l -> _state.update { it.copy(cobrosRentas = l) } }
        }
        viewModelScope.launch {
            repo.configRentas().catch { }.collect { c -> _state.update { it.copy(configRentas = c) } }
        }
        viewModelScope.launch {
            _state.map { it.mes }.distinctUntilChanged()
                .flatMapLatest { m -> repo.cobrosDelMes(m.toString()) }
                .catch { e -> _mensajes.emit("No se pudo cargar el historial: ${mensajeDeError(e)}"); _state.update { it.copy(cobrosMes = emptyList()) } }
                .collect { l -> _state.update { it.copy(cobrosMes = l) } }
        }
    }

    fun elegirTorneo(id: String) = _state.update { it.copy(torneoId = id, cobrosTorneo = null) }
    fun moverSemana(paso: Long) = _state.update { it.copy(lunes = it.lunes.plusWeeks(paso), rentas = null) }
    fun irASemana(dia: LocalDate) = _state.update { it.copy(lunes = dia.with(DayOfWeek.MONDAY), rentas = null) }
    fun moverMes(paso: Long) = _state.update {
        val nuevo = it.mes.plusMonths(paso)
        if (nuevo.isAfter(YearMonth.now())) it else it.copy(mes = nuevo, cobrosMes = null)
    }
    fun limpiarError() = _state.update { it.copy(op = it.op.copy(error = null)) }

    private fun fallo(msg: String) = _state.update { it.copy(op = Operacion(error = msg)) }

    /** Error que encuentra el propio diálogo (un precio que no se puede leer): va junto a su campo. */
    fun errorFormulario(msg: String) = fallo(msg)

    private fun ejecutar(exito: String, onDone: () -> Unit, bloque: suspend () -> Unit) {
        if (_state.value.op.guardando) return
        viewModelScope.launch {
            _state.update { it.copy(op = Operacion(guardando = true)) }
            runCatching { bloque() }
                .onSuccess {
                    _state.update { it.copy(op = Operacion()) }
                    onDone()
                    _mensajes.emit(exito)
                }
                .onFailure { e -> _state.update { it.copy(op = Operacion(error = mensajeDeError(e))) } }
        }
    }

    /** El cajero solo cobra con su turno abierto (así el efectivo entra a su corte). */
    val puedeCobrar get() = usuario.esAdmin || _state.value.turno != null

    /**
     * Registra un cobro. [onDone] recibe el cobro guardado (con su folio) para ofrecer el recibo.
     * Si quien cobra tiene turno abierto, el cobro va a su turno.
     */
    fun cobrar(pagador: Pagador, concepto: ConceptoCobro, montoCent: Long?, metodo: MetodoPago, nota: String, onDone: (Cobro) -> Unit) {
        val turno = _state.value.turno
        when {
            montoCent == null || montoCent <= 0 -> return fallo("Escribe el monto.")
            !usuario.esAdmin && turno == null -> return fallo("Abre tu turno en Caja para poder cobrar.")
        }
        val nuevo = CobroNuevo(
            pagador = pagador, concepto = concepto, montoCent = montoCent, metodo = metodo,
            registradoPor = usuario.uid, registradoNombre = usuario.nombreVisible, momento = LocalDateTime.now(),
            turnoId = turno?.id, nota = nota,
        )
        var guardado: Cobro? = null
        ejecutar(
            "Cobro de ${dinero(montoCent)} registrado" + if (turno != null && metodo == MetodoPago.Efectivo) "; se suma a tu corte de caja" else "",
            { guardado?.let(onDone) },
        ) {
            val id = repo.registrarCobro(nuevo)
            guardado = com.blacklabs.cantera.admin.data.cobroFrom(id, nuevo.toMap())
        }
    }

    fun cancelarCobro(c: Cobro, motivo: String, onDone: () -> Unit) =
        ejecutar("Cobro cancelado", onDone) { repo.cancelarCobro(c, motivo, usuario) }

    // ---------- Rentas ----------

    /**
     * Lo ocupado en esa cancha y día: partidos de la jornada (se lee la jornada de esa semana) y otras
     * rentas. Si la jornada no se puede leer, se devuelven solo las rentas.
     */
    suspend fun ocupado(canchaId: String, fecha: LocalDate, exceptoId: String?): List<AgendaRentas.Ocupado> {
        val cancha = Canchas.de(canchaId)
        val semana = Horarios.semanaId(fecha.atStartOfDay(ZoneId.systemDefault()))
        val partidos = withTimeoutOrNull(5_000) { runCatching { liga.jornada(semana, cancha).first() }.getOrNull() }.orEmpty()
        val rentasSemana = if (fecha in _state.value.lunes.._state.value.domingo) _state.value.rentas.orEmpty()
        else withTimeoutOrNull(5_000) { runCatching { repo.rentas(fecha.toString(), fecha.toString()).first() }.getOrNull() }.orEmpty()
        return AgendaRentas.agenda(
            AgendaRentas.partidosDelDia(fecha, partidos, cancha.esquema),
            AgendaRentas.rentasDelDia(rentasSemana, fecha.toString(), canchaId, exceptoId),
        )
    }

    fun guardarRenta(r: Renta, choques: List<AgendaRentas.Ocupado>, original: Renta?, onDone: () -> Unit) {
        when {
            r.cliente.isBlank() -> return fallo("Escribe a nombre de quién es la renta.")
            !Regex("^([01][0-9]|2[0-3]):[0-5][0-9]$").matches(r.inicio) -> return fallo("Escribe la hora como 18:00.")
            r.minutos !in 30..360 -> return fallo("La renta debe durar entre 30 minutos y 6 horas.")
            choques.isNotEmpty() -> return fallo("Choca con ${choques.joinToString { it.texto }}.")
            original == null && LocalDate.parse(r.fecha).isBefore(LocalDate.now()) -> return fallo("La fecha ya pasó.")
        }
        val cambios = original?.let { o ->
            buildList {
                if (o.fecha != r.fecha || o.inicio != r.inicio || o.minutos != r.minutos) add("Horario ${o.fecha} ${o.inicio} (${o.minutos} min) → ${r.fecha} ${r.inicio} (${r.minutos} min)")
                if (o.canchaId != r.canchaId) add("Cancha ${o.cancha.corto} → ${r.cancha.corto}")
                if (o.precioCent != r.precioCent) add("Precio ${dinero(o.precioCent)} → ${dinero(r.precioCent)}")
            }.joinToString(". ")
        }.orEmpty()
        ejecutar(if (original == null) "Renta apartada" else "Renta actualizada", { irASemana(LocalDate.parse(r.fecha)); onDone() }) {
            repo.guardarRenta(r, usuario, cambios)
        }
    }

    fun cancelarRenta(r: Renta, motivo: String, onDone: () -> Unit) =
        ejecutar("Renta cancelada", onDone) { repo.cancelarRenta(r, motivo, usuario) }

    fun guardarPrecios(c: ConfigRentas, onDone: () -> Unit) =
        ejecutar("Precios guardados", onDone) { repo.guardarConfigRentas(c) }
}
