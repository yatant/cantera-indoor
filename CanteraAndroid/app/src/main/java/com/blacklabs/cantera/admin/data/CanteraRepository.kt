package com.blacklabs.cantera.admin.data

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.shareIn
import com.blacklabs.cantera.admin.domain.PartidosCompactos
import com.blacklabs.cantera.admin.domain.MezclarEquipos
import com.blacklabs.cantera.admin.domain.JugadoresWeb
import com.blacklabs.cantera.admin.domain.PartesJugadores
import com.blacklabs.cantera.admin.domain.RenombrarEquipos
import com.blacklabs.cantera.admin.domain.RenombrarJugador
import com.blacklabs.cantera.admin.domain.TamanoTorneo
import com.blacklabs.cantera.admin.domain.ResumenesTorneo
import com.blacklabs.cantera.admin.domain.TorneoCorto
import com.blacklabs.cantera.admin.domain.UnificarJugadores
import com.google.firebase.Firebase
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldPath
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.MetadataChanges
import com.google.firebase.firestore.SetOptions
import com.google.firebase.firestore.Transaction
import com.google.firebase.firestore.firestore
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import java.time.Instant

/**
 * Torneos, jugadores, jornada semanal y resultados. Las colecciones y rutas son las mismas que usa
 * la web: `torneos`, `jornadas_semanales`, `jugadores` y `resumen/jugadores_0..3`. Cada cancha tiene su
 * propio documento de jornada (ver [Cancha]).
 *
 * Sesión y usuarios están en [CuentasRepository]; el marcador de la TV, en [EnVivoRepository].
 */
class CanteraRepository(private val db: FirebaseFirestore = Firebase.firestore) {
    private val torneosRef get() = db.collection("torneos")
    private val jugadoresRef get() = db.collection("jugadores")

    /**
     * Lo que la web muestra de los jugadores (ver [Jugador.resumenWeb]), repartido en
     * [PartesJugadores.PARTES] documentos según la primera letra del id (ver [PartesJugadores]).
     * La marca de revisión (`actualizado`) vive en la parte 0.
     */
    private fun resumenParteRef(n: Int) = db.collection("resumen").document(PartesJugadores.idParte(n))
    private fun resumenDe(jugadorId: String) = resumenParteRef(PartesJugadores.parte(jugadorId))
    private val resumenPartesRefs get() = (0 until PartesJugadores.PARTES).map(::resumenParteRef)
    private val resumenMarcaRef get() = resumenParteRef(0)
    /** Documento único de antes de repartir; se borra al repartir (solo el admin puede). */
    private val resumenViejoRef get() = db.collection("resumen").document("jugadores")
    // Resúmenes de torneos cerrados para la web pública (ver domain/ResumenesTorneo)
    private val resumenSalonRef get() = db.collection("resumen").document("salon")
    /** Líderes de la web pública (domain/JugadoresWeb.kt ↔ public-index/jugadores-web.js). */
    private val lideresRef get() = db.collection("resumen").document("lideres")
    private fun historialRef(jugadorId: String) = db.collection("historial_jugadores").document(jugadorId)
    private fun jornadaRef(semanaId: String, cancha: Cancha) =
        db.collection("jornadas_semanales").document(cancha.jornadaId(semanaId))

    // ---------- Torneos ----------

    /**
     * Torneos activos y en liguilla, ordenados por nombre, en tiempo real. Es lo único que usan Jornada,
     * Partidos, Cobros y los colores. Los inactivos (temporadas pasadas, que crecen sin fin) no se
     * descargan aquí: cada uno costaría una lectura en cada apertura de la app y se quedarían en
     * memoria. Se piden aparte con [torneosInactivos], igual que en la web.
     *
     * Una sola escucha compartida por toda la app (la barra, Torneos, Jornada, Cobros y Partidos):
     * cambiar de pantalla no abre otra ni vuelve a convertir los torneos. Se cierra 5 s después de que
     * ya nadie la usa. Un error llega a cada pantalla como antes (en su `.catch`).
     */
    fun torneos(): Flow<List<Torneo>> = torneosCompartidos.map { it.getOrThrow() }

    private val alcance = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    // replayExpirationMillis = 0: al cerrarse olvida lo último, así un error no se queda pegado
    private val torneosCompartidos: SharedFlow<Result<List<Torneo>>> by lazy {
        escucharTorneos()
            .map { Result.success(it) }
            .catch { emit(Result.failure(it)) }
            .shareIn(alcance, SharingStarted.WhileSubscribed(5_000, 0), replay = 1)
    }

    private fun escucharTorneos(): Flow<List<Torneo>> = callbackFlow {
        val activos = listOf(TorneoStatus.Activo.value, TorneoStatus.Liguilla.value)
        var enviado = false
        // Con MetadataChanges.INCLUDE llega también el aviso de "ya vino del servidor" aunque los datos sean
        // iguales a la copia local; sin él activosDelServidor podría quedarse en null (ver torneosActivosCrudos)
        val registration = torneosRef.whereIn("status", activos).addSnapshotListener(MetadataChanges.INCLUDE) { snap, error ->
            MedidorLecturas.contar("liga", snap)
            if (error != null) {
                activosDelServidor = null
                close(error)
                return@addSnapshotListener
            }
            // Solo se reutiliza lo que ya confirmó el servidor (la copia local podría no traer un torneo nuevo)
            activosDelServidor = if (snap == null || snap.metadata.isFromCache) null
            else snap.documents.map { it.id to it.data.orEmpty() }
            // Un aviso que solo cambia metadatos (copia local → servidor) no trae torneos distintos
            if (enviado && snap != null && snap.documentChanges.isEmpty()) return@addSnapshotListener
            enviado = true
            val lista = snap?.documents.orEmpty()
                .map { torneoFrom(it.id, it.data.orEmpty()) }
                .sortedBy { it.nombre.lowercase() }
            trySend(lista)
        }
        awaitClose {
            registration.remove()
            activosDelServidor = null
        }
    }

    /**
     * Torneos activos y en liguilla tal como los mandó el servidor a la escucha compartida (id → datos),
     * o null si la escucha está cerrada o solo tiene la copia local.
     */
    @Volatile private var activosDelServidor: List<Pair<String, Map<String, Any?>>>? = null

    /**
     * Torneos activos y en liguilla (id → datos). Si la escucha compartida está abierta (la barra la
     * mantiene mientras se ve la liga) no cuesta lecturas; si no, una consulta de los activos.
     * Las transacciones vuelven a leer los torneos que les importan, así que esto solo elige cuáles.
     */
    private suspend fun torneosActivosCrudos(): List<Pair<String, Map<String, Any?>>> =
        activosDelServidor ?: torneosRef.whereIn("status", listOf(TorneoStatus.Activo.value, TorneoStatus.Liguilla.value))
            .get().await()
            .also { MedidorLecturas.contarGet("liga", it.metadata.isFromCache, it.size()) }
            .documents.map { it.id to it.data.orEmpty() }

    /**
     * Torneos inactivos de una cancha (al pulsar "Mostrar inactivos"). Solo descarga los de esa cancha
     * (`status == inactivo` y `cancha == id`). Los torneos de fútbol rápido más viejos no tienen campo
     * `cancha`: la primera vez que este dispositivo pide los de fútbol rápido descarga todos los inactivos,
     * les pone `cancha: "rapido"` a los que no lo tienen y lo recuerda; desde ahí también filtra.
     * Espejo de liga.js · torneosInactivos.
     */
    suspend fun torneosInactivos(cancha: Cancha): List<Torneo> {
        val inactivos = torneosRef.whereEqualTo("status", TorneoStatus.Inactivo.value)
        val docs = if (cancha.id != Cancha.RAPIDO || preferencias()?.getBoolean(INACTIVOS_CON_CANCHA, false) == true) {
            inactivos.whereEqualTo("cancha", cancha.id).get().await()
                .also { MedidorLecturas.contarGet("liga", it.metadata.isFromCache, it.size()) }.documents
        } else {
            val snap = inactivos.get().await()
            MedidorLecturas.contarGet("liga", snap.metadata.isFromCache, snap.size())
            if (!snap.metadata.isFromCache) runCatching {
                val sinCancha = snap.documents.filter { it.getString("cancha") == null }
                sinCancha.chunked(400).forEach { grupo ->
                    db.runBatch { b -> grupo.forEach { b.update(it.reference, "cancha", Cancha.RAPIDO) } }.await()
                }
                preferencias()?.edit()?.putBoolean(INACTIVOS_CON_CANCHA, true)?.apply()
            }
            snap.documents
        }
        return docs.map { torneoFrom(it.id, it.data.orEmpty()) }
            .filter { it.canchaId == cancha.id }
            .sortedBy { it.nombre.lowercase() }
    }

    private fun preferencias(): android.content.SharedPreferences? = runCatching {
        com.google.firebase.FirebaseApp.getInstance().applicationContext
            .getSharedPreferences("cantera_lecturas", android.content.Context.MODE_PRIVATE)
    }.getOrNull()

    suspend fun obtenerTorneo(id: String): Torneo? {
        val snap = torneosRef.document(id).get().await()
        return snap.data?.let { torneoFrom(snap.id, it) }
    }

    suspend fun crearTorneo(
        nombre: String,
        status: TorneoStatus,
        equipos: List<Equipo>,
        horarios: List<String>,
        cancha: Cancha,
        cuotas: CuotasTorneo = CuotasTorneo(),
        limiteRefuerzos: String? = null,
        tipo: TipoTorneo = TipoTorneo.Liga,
        corto: Corto = Corto(),
    ): String {
        val ref = torneosRef.add(
            torneoCampos(nombre, status, equipos, horarios, tipo) + mapOf(
                "cancha" to cancha.id, "cuotas" to cuotas.toMap(), "limiteRefuerzos" to limiteRefuerzos,
            ) + if (tipo == TipoTorneo.Liga) emptyMap() else mapOf("corto" to TorneoCorto.guardarCorto(null, corto).toMap())
        ).await()
        Versiones.subir(Versiones.TORNEOS)
        return ref.id
    }

    /**
     * Guarda los cambios del editor en una transacción y devuelve los equipos que quedaron guardados.
     *
     * [base] son los equipos como estaban al abrir el editor: con ellos se conservan los refuerzos y
     * equipos que se agregaron desde otro dispositivo mientras se editaba (ver MezclarEquipos), en vez
     * de sobrescribirlos con la copia del borrador.
     *
     * Si hay equipos renombrados, también se cambia el nombre en los partidos jugados, la liguilla y la
     * jornada de esta semana (y las de su calendario, si es torneo corto), para que el equipo no pierda su historial.
     */
    suspend fun actualizarTorneo(
        id: String,
        nombre: String,
        status: TorneoStatus,
        base: List<Equipo>,
        equipos: List<Equipo>,
        horarios: List<String>,
        renombres: Map<String, String> = emptyMap(),
        cuotas: CuotasTorneo = CuotasTorneo(),
        limiteRefuerzos: String? = null,
        tipo: TipoTorneo = TipoTorneo.Liga,
        corto: Corto = Corto(),
    ): TorneoGuardado {
        val cascada = RenombrarEquipos(renombres)
        val torneoDoc = torneosRef.document(id)
        val semanaId = Horarios.semanaId()
        return db.runTransaction { tx ->
            val torneoSnap = tx.get(torneoDoc)
            if (!torneoSnap.exists()) error("No se encontró el torneo")
            val torneo = torneoFrom(torneoSnap.id, torneoSnap.data.orEmpty())
            val semanas = if (cascada.vacio) emptyList() else (listOf(semanaId) + torneo.corto?.semanas.orEmpty()).distinct()
            val jornadas = semanas.map { tx.get(jornadaRef(it, torneo.cancha)) }
            if ((torneo.games.isNotEmpty() || torneo.corto?.semanas.orEmpty().isNotEmpty()) && torneo.tipo != tipo) {
                error("El tipo de torneo ya no se puede cambiar: ya tiene partidos.")
            }

            val mezclados = MezclarEquipos.mezclar(base, equipos, torneo.equipos, cascada)
            val campos = torneoCampos(nombre, status, mezclados, horarios, tipo).toMutableMap<String, Any?>()
            campos["cuotas"] = cuotas.toMap()
            campos["limiteRefuerzos"] = limiteRefuerzos
            // Siempre con su cancha (los de fútbol rápido viejos no la traían): así "Mostrar inactivos" la filtra
            campos["cancha"] = torneo.cancha.id
            // Con las plantillas nuevas: quien salió de una vuelve a guardarse con su nombre en sus partidos
            torneoSnap.get("games")?.let { games ->
                campos["games"] = PartidosCompactos.recompactar(games, torneoSnap.get("equipos"), mezclados.map { it.toMap() }) {
                    if (cascada.vacio) it else cascada.games(it)
                }
            }
            if (!cascada.vacio) {
                torneoSnap.get("configLiguilla")?.let { campos["configLiguilla"] = cascada.configLiguilla(it) }
            }
            val guardado = if (tipo == TipoTorneo.Liga) null
            else TorneoCorto.guardarCorto(torneo.corto?.let { TorneoCorto.renombrarCorto(it, cascada::nombre) }, corto, torneo.games)
            val bytes = TamanoTorneo.estimar(torneoSnap.data.orEmpty() + campos + (guardado?.let { mapOf("corto" to it.toMap()) } ?: emptyMap()), id)
            if (guardado != null) campos["corto"] = guardado.toMap()
            // De torneo corto a liga (sin partidos jugados): se quitan sus datos
            else if (torneo.tipo != TipoTorneo.Liga) { campos["tipo"] = FieldValue.delete(); campos["corto"] = FieldValue.delete() }
            tx.update(torneoDoc, campos)

            jornadas.forEach { j ->
                j.get("partidos")?.let { partidos -> tx.update(j.reference, "partidos", cascada.partidosJornada(partidos, id)) }
            }
            TorneoGuardado(mezclados, bytes, guardado)
        }.await().also {
            if (!cascada.vacio) {
                renombrarEnCobros(id, renombres)
            }
            if (cascada.vacio) Versiones.subir(Versiones.TORNEOS) else Versiones.subir(Versiones.TORNEOS, Versiones.JORNADAS)
        }
    }

    /**
     * Los cobros guardan el nombre del equipo: al renombrarlo se actualizan para que su estado de
     * cuenta no se pierda. Va después de la transacción del torneo (son documentos aparte).
     */
    private suspend fun renombrarEnCobros(torneoId: String, renombres: Map<String, String>) {
        val porNombre = renombres.mapKeys { normalizarNombre(it.key) }
        val docs = db.collection("cobros").whereEqualTo("torneoId", torneoId).get().await().documents
        val cambios = docs.mapNotNull { d -> porNombre[normalizarNombre(d.getString("equipo").orEmpty())]?.let { d.reference to it } }
        cambios.chunked(400).forEach { grupo ->
            db.runBatch { b -> grupo.forEach { (ref, nuevo) -> b.update(ref, "equipo", nuevo) } }.await()
        }
    }

    /** Equipos (y calendario, si es torneo corto) como quedaron guardados y tamaño aproximado del documento del torneo. */
    data class TorneoGuardado(val equipos: List<Equipo>, val bytes: Int, val corto: Corto? = null)

    /** `tipo` solo se guarda en eliminación directa y Mundial (los de liga quedan como siempre). */
    private fun torneoCampos(nombre: String, status: TorneoStatus, equipos: List<Equipo>, horarios: List<String>, tipo: TipoTorneo): Map<String, Any?> =
        mapOf(
            "nombre" to nombre,
            "status" to status.value,
            "equipos" to equipos.map { it.toMap() },
            "horariosPermitidos" to horarios,
        ) + if (tipo == TipoTorneo.Liga) emptyMap() else mapOf("tipo" to tipo.value)

    /** Agrega [slot] («Jueves-15:15») a los horarios permitidos del torneo [id] (desde Jornada, al poner un partido a mano fuera de horario). Igual que agregarHorarioATorneo en liga.js. */
    suspend fun agregarHorarioATorneo(id: String, slot: String) {
        torneosRef.document(id).update("horariosPermitidos", FieldValue.arrayUnion(slot)).await()
        Versiones.subir(Versiones.TORNEOS)
    }

    /** Borra el torneo. Si es corto, también quita su calendario de las jornadas (nadie más puede quitarlo de ahí). */
    suspend fun eliminarTorneo(id: String, nombre: String, usuario: Usuario?) {
        val quitados = db.runTransaction { tx ->
            val snap = tx.get(torneosRef.document(id))
            val torneo = torneoFrom(id, snap.data.orEmpty())
            val semanas = torneo.corto?.semanas.orEmpty()
            val jornadas = semanas.map { tx.get(jornadaRef(it, torneo.cancha)) }
            jornadas.filter { it.exists() }.forEach { tx.update(it.reference, "partidos", sinCorto(it, id)) }
            tx.delete(snap.reference)
            if (usuario != null) Bitacora.en(tx, db, usuario, AccionBitacora.TorneoEliminado, nombre, "torneos/$id")
            semanas.isNotEmpty()
        }.await()
        if (quitados) Versiones.subir(Versiones.TORNEOS, Versiones.JORNADAS) else Versiones.subir(Versiones.TORNEOS)
    }

    /** `partidos` de una jornada tal como están guardados, sin los del torneo corto [torneoId]. */
    private fun sinCorto(jornada: DocumentSnapshot, torneoId: String): Map<String, Any?> {
        val suyos = partidosSemanaFrom(jornada.data).filterValues { it.corto != null && it.torneoId == torneoId }.keys
        return partidosCrudos(jornada).filterKeys { it !in suyos }
    }

    @Suppress("UNCHECKED_CAST")
    private fun partidosCrudos(jornada: DocumentSnapshot): Map<String, Any?> = (jornada.get("partidos") as? Map<String, Any?>).orEmpty()

    /**
     * Publica el calendario guardado de un torneo corto en las jornadas de sus semanas (los demás partidos no se tocan) y
     * quita lo que hubiera publicado antes. Falla si algún horario ya lo ocupa otro partido. Regresa sus semanas.
     * Espejo de liga.js · publicarCorto.
     */
    suspend fun publicarCorto(id: String): List<String> {
        val torneoDoc = torneosRef.document(id)
        val r = db.runTransaction { tx ->
            val snap = tx.get(torneoDoc)
            if (!snap.exists()) error("No se encontró el torneo")
            val torneo = torneoFrom(snap.id, snap.data.orEmpty())
            val nuevas = TorneoCorto.porSemana(torneo)
            if (nuevas.isEmpty()) error("Primero genera el calendario.")
            val jornadas = (torneo.corto?.semanas.orEmpty() + nuevas.keys).distinct().map { it to tx.get(jornadaRef(it, torneo.cancha)) }
            jornadas.forEach { (semana, j) ->
                val suyos = nuevas[semana].orEmpty()
                TorneoCorto.revisarEnJornada(partidosSemanaFrom(j.data), suyos.keys, id)
                tx.set(
                    j.reference,
                    mapOf("partidos" to sinCorto(j, id) + suyos.mapValues { it.value.toMap() }, "ultimaActualizacion" to Instant.now().toString()),
                )
            }
            tx.update(torneoDoc, mapOf("corto.publicado" to true, "corto.semanas" to nuevas.keys.toList()))
            nuevas.keys.toList()
        }.await()
        Versiones.subir(Versiones.TORNEOS, Versiones.JORNADAS)
        return r
    }

    suspend fun iniciarLiguilla(id: String, config: ConfigLiguilla) {
        val torneoDoc = torneosRef.document(id)
        db.runTransaction { tx ->
            val snap = tx.get(torneoDoc)
            if (!snap.exists()) error("No se encontró el torneo")
            // Volver a iniciar la liguilla de un torneo con campeón borraría al campeón y, al cerrarla
            // otra vez, sumaría de nuevo torneos y campeonatos a los jugadores.
            torneoFrom(snap.id, snap.data.orEmpty()).configLiguilla?.campeon?.let { throw LiguillaYaCerrada(it) }
            tx.update(torneoDoc, mapOf("status" to TorneoStatus.Liguilla.value, "configLiguilla" to config.toMap()))
        }.await()
        Versiones.subir(Versiones.TORNEOS)
    }

    /**
     * Archiva un torneo terminado (con campeón): lo pasa a inactivo y le quita lo que ya no sirve
     * (horarios permitidos, fecha límite de refuerzos y el estado intermedio de la liguilla). Se
     * conservan equipos, partidos, cuotas y las rondas con el campeón: los usan el historial de los
     * jugadores en la web y lo que deban los equipos en Cobros.
     *
     * Después borra las jornadas viejas de su cancha que ya no tienen partidos de torneos activos
     * (ver [limpiarJornadasViejas]). Devuelve cuántas jornadas borró.
     */
    suspend fun archivarTorneo(id: String, usuario: Usuario?): Int {
        val torneoDoc = torneosRef.document(id)
        val torneo = db.runTransaction { tx ->
            val snap = tx.get(torneoDoc)
            if (!snap.exists()) error("No se encontró el torneo")
            val t = torneoFrom(snap.id, snap.data.orEmpty())
            if (t.configLiguilla?.campeon == null) error("Solo se archiva un torneo con campeón")
            tx.update(
                torneoDoc,
                mapOf(
                    "status" to TorneoStatus.Inactivo.value,
                    "cancha" to t.cancha.id,
                    "horariosPermitidos" to FieldValue.delete(),
                    "limiteRefuerzos" to FieldValue.delete(),
                    "configLiguilla.equiposEnJuego" to FieldValue.delete(),
                    "configLiguilla.equiposClasificados" to FieldValue.delete(),
                    "archivado" to Instant.now().toString(),
                ),
            )
            if (usuario != null) {
                Bitacora.en(tx, db, usuario, AccionBitacora.TorneoArchivado, "${t.nombre} (campeón: ${t.configLiguilla.campeon})", "torneos/$id")
            }
            t
        }.await()
        Versiones.subir(Versiones.TORNEOS)
        return runCatching { limpiarJornadasViejas(torneo.cancha) }.getOrDefault(0)
    }

    /**
     * Borra las jornadas de [cancha] de hace más de [SEMANAS_JORNADA] semanas en las que ningún
     * partido es de un torneo activo o en liguilla. Sus resultados ya viven en `torneos/{id}.games`,
     * así que solo dejan de verse esas semanas viejas en "semanas anteriores" de la web.
     *
     * No descarga toda la colección: solo las jornadas publicadas por última vez hace más de
     * [SEMANAS_JORNADA] semanas (`ultimaActualizacion`, que escriben la app y el panel al publicar).
     * Una jornada vieja vuelta a publicar hace poco se queda hasta la siguiente limpieza.
     * Espejo de liga.js · limpiarJornadasViejas.
     */
    suspend fun limpiarJornadasViejas(cancha: Cancha): Int {
        val activos = torneosActivosCrudos().map { it.first }.toSet()
        val limite = Horarios.ordenSemana(Horarios.semanaId(java.time.ZonedDateTime.now().minusWeeks(SEMANAS_JORNADA)))
            ?: return 0
        val publicadaAntesDe = Instant.now().minus(java.time.Duration.ofDays(7 * SEMANAS_JORNADA)).toString()
        val snap = db.collection("jornadas_semanales").whereLessThan("ultimaActualizacion", publicadaAntesDe).get().await()
        MedidorLecturas.contarGet("liga", snap.metadata.isFromCache, snap.size())
        val viejas = snap.documents.filter { d ->
            val semana = Horarios.semanaDeJornada(d.id, cancha) ?: return@filter false
            val orden = Horarios.ordenSemana(semana) ?: return@filter false
            orden < limite && partidosSemanaFrom(d.data).values.none { it.torneoId in activos }
        }
        viejas.chunked(400).forEach { grupo ->
            db.runBatch { b -> grupo.forEach { b.delete(it.reference) } }.await()
        }
        if (viejas.isNotEmpty()) Versiones.subir(Versiones.JORNADAS)
        return viejas.size
    }

    suspend fun actualizarLiguilla(id: String, config: ConfigLiguilla) {
        torneosRef.document(id).update("configLiguilla", config.toMap()).await()
        Versiones.subir(Versiones.TORNEOS)
    }

    /** La final ya se había cerrado (desde este u otro dispositivo); no se vuelve a sumar nada. */
    class LiguillaYaCerrada(campeon: String) :
        RuntimeException("La liguilla ya estaba cerrada (campeón: $campeon); no se volvió a guardar")

    /** Tamaño de resumen/salon tras cerrar un torneo; [cabe] = false si el torneo ya no entró. */
    data class TamanoSalon(val bytes: Int, val cabe: Boolean)

    /**
     * Cierra la final y suma torneos, campeonatos y títulos de goleo a los jugadores en una transacción.
     * Si el torneo ya tiene campeón, lanza [LiguillaYaCerrada] sin escribir nada, para no sumar dos veces.
     * En la misma transacción guarda el torneo en resumen/salon y en historial_jugadores/{id} de cada jugador
     * vinculado, para que la web no lea torneos archivados. Espejo de liga.js · cerrarLiguilla.
     */
    suspend fun cerrarLiguilla(id: String, config: ConfigLiguilla, stats: Map<String, SumaStats>): TamanoSalon {
        val torneoDoc = torneosRef.document(id)
        val r = db.runTransaction { tx ->
            val snap = tx.get(torneoDoc)
            if (!snap.exists()) error("No se encontró el torneo")
            val torneo = torneoFrom(snap.id, snap.data.orEmpty())
            torneo.configLiguilla?.campeon?.let { throw LiguillaYaCerrada(it) }
            val salon = tx.get(resumenSalonRef)

            // Un torneo corto está guardado como activo hasta que se cierra
            tx.update(torneoDoc, mapOf("status" to TorneoStatus.Liguilla.value, "configLiguilla" to config.toMap()))
            sumarStats(tx, stats)
            @Suppress("UNCHECKED_CAST")
            escribirResumenes(tx, torneo.copy(configLiguilla = config), (salon.get("torneos") as? Map<String, Any?>).orEmpty())
        }.await()
        Versiones.subir(Versiones.TORNEOS)
        lideresTrasSumar(stats.keys)
        return r
    }

    /** Escribe la entrada del salón (si cabe) y el historial de cada jugador de un torneo con campeón. */
    private fun escribirResumenes(tx: Transaction, t: Torneo, salonActual: Map<String, Any?>): TamanoSalon {
        val entrada = ResumenesTorneo.entradaSalon(t) ?: return TamanoSalon(ResumenesTorneo.tamanoAprox(salonActual), true)
        val bytes = ResumenesTorneo.tamanoAprox(salonActual + (t.id to entrada))
        val cabe = bytes <= ResumenesTorneo.LIMITE_SALON_BYTES
        if (cabe) tx.set(resumenSalonRef, mapOf("torneos" to mapOf(t.id to entrada), "actualizado" to Instant.now().toString()), SetOptions.merge())
        ResumenesTorneo.historiales(t).forEach { (jugadorId, h) ->
            tx.set(historialRef(jugadorId), mapOf("torneos" to mapOf(t.id to h)), SetOptions.merge())
        }
        return TamanoSalon(bytes, cabe)
    }

    data class Recalculo(val torneos: Int, val jugadores: Int, val bytes: Int, val omitidos: Int)

    /**
     * Rehace resumen/salon e historial_jugadores desde los torneos con campeón. Cuesta 1 lectura por torneo,
     * una sola vez. Si no caben todos en 1 MiB, se quedan los más recientes. Espejo de liga.js · recalcularResumenes.
     */
    suspend fun recalcularResumenes(): Recalculo {
        val snap = torneosRef.get().await()
        MedidorLecturas.contarGet("liga", snap.metadata.isFromCache, snap.size())
        val torneos = snap.documents.map { torneoFrom(it.id, it.data.orEmpty()) }.filter { it.configLiguilla?.campeon != null }
        val entradas = torneos.mapNotNull { t -> ResumenesTorneo.entradaSalon(t)?.let { t.id to it } }
            .sortedByDescending { (it.second["f"] as? String).orEmpty() }
        val salon = linkedMapOf<String, Any?>()
        var omitidos = 0
        for ((id, e) in entradas) {
            if (ResumenesTorneo.tamanoAprox(salon + (id to e)) > ResumenesTorneo.LIMITE_SALON_BYTES) { omitidos++; continue }
            salon[id] = e
        }
        val historiales = linkedMapOf<String, MutableMap<String, Any?>>()
        torneos.forEach { t -> ResumenesTorneo.historiales(t).forEach { (jid, h) -> historiales.getOrPut(jid) { linkedMapOf() }[t.id] = h } }

        val escrituras = listOf(resumenSalonRef to mapOf("torneos" to salon, "actualizado" to Instant.now().toString())) +
            historiales.map { (jid, h) -> historialRef(jid) to mapOf("torneos" to h) }
        escrituras.chunked(450).forEach { lote ->
            db.runBatch { b -> lote.forEach { (ref, datos) -> b.set(ref, datos) } }.await()
        }
        return Recalculo(salon.size, historiales.size, ResumenesTorneo.tamanoAprox(salon), omitidos)
    }

    // ---------- Jugadores ----------

    /**
     * Todos los jugadores, ordenados por nombre. La búsqueda tipo LIKE se hace sobre esta lista
     * (Firestore no la soporta).
     *
     * Se leen de `resumen/jugadores_0..3` (1 lectura por parte) y no de la colección
     * `jugadores` (1 lectura por jugador cada vez que se abre la app). La lista sale cuando ya llegaron
     * todas las partes. El resumen trae los mismos
     * campos que la app usa y se escribe en la misma transacción que la colección (ver [sumarStats] y
     * [crearJugador]); [revisarResumenSiToca] lo compara contra la colección una vez por semana.
     *
     * [delServidor] es false mientras la lista viene de la copia local (puede estar desactualizada).
     * [actualizado] es la última vez que se revisó el resumen contra la colección (ISO-8601).
     */
    data class ListaJugadores(val jugadores: List<Jugador>, val delServidor: Boolean, val actualizado: String? = null)

    fun jugadores(): Flow<ListaJugadores> = callbackFlow {
        // Lo último de cada parte: (mapa `jugadores`, vino del servidor, `actualizado`)
        val partes = arrayOfNulls<Triple<Any?, Boolean, String?>>(PartesJugadores.PARTES)
        // Con MetadataChanges.INCLUDE también llega el aviso de "ya vino del servidor" aunque los datos
        // sean iguales a la copia local (sin esto, delServidor podría no llegar nunca a true).
        val registros = resumenPartesRefs.mapIndexed { n, ref ->
            ref.addSnapshotListener(MetadataChanges.INCLUDE) { snap, error ->
                MedidorLecturas.contar("liga", snap)
                if (error != null) {
                    close(error)
                    return@addSnapshotListener
                }
                partes[n] = Triple(snap?.get("jugadores"), snap?.metadata?.isFromCache == false, snap?.getString("actualizado"))
                if (partes.any { it == null }) return@addSnapshotListener
                val lista = PartesJugadores.unir(partes.map { it!!.first }).mapNotNull { (id, datos) ->
                    @Suppress("UNCHECKED_CAST")
                    val m = datos as? Map<String, Any?> ?: return@mapNotNull null
                    if ((m["nombre"] as? String).isNullOrBlank()) null else jugadorFrom(id, m)
                }.sortedBy { it.busqueda }
                trySend(ListaJugadores(lista, delServidor = partes.all { it!!.second }, actualizado = partes[0]!!.third))
            }
        }
        awaitClose { registros.forEach { it.remove() } }
    }

    /** Ya hay otro jugador con ese nombre y año de nacimiento. */
    class JugadorDuplicado(nombre: String) : RuntimeException("Ya existe otro jugador $nombre con ese año de nacimiento")

    /**
     * Cambia el nombre y el año de nacimiento de un jugador en una transacción: su ficha, el resumen
     * de la web y, si cambió el nombre, las plantillas y partidos de los torneos activos donde está
     * inscrito (ver [RenombrarJugador]; los torneos archivados conservan el nombre de su época).
     * [otros] es la lista actual de jugadores, para no dejar dos iguales.
     */
    /**
     * Unifica dos fichas de la misma persona: [quedaId] se conserva (con su nombre y año) y [quitaId] se borra.
     * Suma estadísticas, cambia a quien se quita por quien queda en los torneos (activos y los cerrados de su
     * historial), junta historiales y corrige el salón de la fama. Una transacción, queda en la bitácora.
     * Igual que unificarJugadores de public/js/admin/comun/liga.js. Regresa cuántos torneos cambiaron.
     */
    suspend fun unificarJugadores(quedaId: String, quitaId: String, usuario: Usuario?): Int {
        require(quedaId.isNotEmpty() && quitaId.isNotEmpty() && quedaId != quitaId) { "Elige dos jugadores distintos" }
        val activos = torneosActivosCrudos().filter { (_, d) ->
            (d["equipos"] as? List<*>).orEmpty().any { e ->
                ((e as? Map<*, *>)?.get("jugadores") as? List<*>).orEmpty().any { (it as? Map<*, *>)?.get("jugadorId") == quitaId }
            }
        }.map { it.first }
        val cerrados = (historialRef(quitaId).get().await()
            .also { MedidorLecturas.contarGet("liga", it.metadata.isFromCache, 1) }
            .get("torneos") as? Map<*, *>).orEmpty().keys.map { it as String }
        val refs = (activos + cerrados).distinct().map { torneosRef.document(it) }
        val r = db.runTransaction { tx ->
            val qs = tx.get(jugadoresRef.document(quedaId))
            val xs = tx.get(jugadoresRef.document(quitaId))
            val hq = tx.get(historialRef(quedaId))
            val hx = tx.get(historialRef(quitaId))
            val salon = tx.get(resumenSalonRef)
            val torneos = refs.map { tx.get(it) }
            if (!qs.exists() || !xs.exists()) error("No se encontró alguno de los jugadores")
            val queda = UnificarJugadores.Quien(quedaId, qs.getString("nombre").orEmpty())
            val quita = UnificarJugadores.Quien(quitaId, xs.getString("nombre").orEmpty())
            var cambiados = 0
            torneos.filter { it.exists() }.forEach { s ->
                val r = UnificarJugadores.enTorneo(s.get("equipos"), PartidosCompactos.expandir(s.get("games"), s.get("equipos")), quita, queda)
                if (!r.cambio) return@forEach
                val campos = mutableMapOf<String, Any?>("equipos" to r.equipos)
                if (s.get("games") != null) campos["games"] = PartidosCompactos.compactar(r.games, r.equipos)
                tx.update(s.reference, campos)
                cambiados++
            }
            val ficha = UnificarJugadores.sumarFichas(qs.data, xs.data)
            tx.update(qs.reference, ficha)
            tx.delete(xs.reference)
            val web = linkedMapOf<String, Any?>("nombre" to queda.nombre)
            ficha["anioNacimiento"]?.let { web["anioNacimiento"] = it }
            UnificarJugadores.CAMPOS_STATS.forEach { web[it] = ficha[it] }
            // Pueden vivir en partes distintas del resumen
            if (PartesJugadores.parte(quedaId) == PartesJugadores.parte(quitaId)) {
                tx.set(resumenDe(quedaId), mapOf("jugadores" to mapOf(quedaId to web, quitaId to FieldValue.delete())), SetOptions.merge())
            } else {
                tx.set(resumenDe(quedaId), mapOf("jugadores" to mapOf(quedaId to web)), SetOptions.merge())
                tx.set(resumenDe(quitaId), mapOf("jugadores" to mapOf(quitaId to FieldValue.delete())), SetOptions.merge())
            }
            if (hx.exists()) {
                tx.set(historialRef(quedaId), UnificarJugadores.historiales(hq.data, hx.data))
                tx.delete(hx.reference)
            }
            if (salon.exists()) {
                val r = UnificarJugadores.salon(salon.get("torneos") as? Map<*, *>, quita, queda)
                if (r.cambio) tx.update(resumenSalonRef, "torneos", r.torneos)
            }
            if (usuario != null) {
                val detalle = "${quita.nombre} (${xs.getLong("anioNacimiento") ?: "sin año"}) → ${queda.nombre} (${ficha["anioNacimiento"] ?: "sin año"})"
                Bitacora.en(tx, db, usuario, AccionBitacora.JugadoresUnificados, detalle, "jugadores/$quedaId")
            }
            cambiados
        }.await()
        if (r > 0) Versiones.subir(Versiones.TORNEOS)
        runCatching { actualizarLideres(listOf(quedaId), listOf(quitaId)) }
        return r
    }

    suspend fun editarJugador(jugador: Jugador, nombre: String, anioNacimiento: Int, otros: List<Jugador>, usuario: Usuario?) {
        val limpio = nombre.trim().replace(Regex("\\s+"), " ").uppercase()
        require(limpio.isNotEmpty()) { "El jugador necesita un nombre" }
        if (otros.any { it.id != jugador.id && it.busqueda == normalizarNombre(limpio) && it.anioNacimiento == anioNacimiento }) {
            throw JugadorDuplicado(limpio)
        }
        val renombra = limpio != jugador.nombre
        // Fuera de la transacción solo se eligen los torneos donde está (de la escucha compartida si está
        // abierta, sin lecturas); dentro se vuelven a leer
        val torneosConEl = if (!renombra) emptyList() else
            torneosActivosCrudos()
                .filter { RenombrarJugador(jugador.id, jugador.nombre, limpio).equiposDelJugador(it.second["equipos"]).isNotEmpty() }
                .map { torneosRef.document(it.first) }
        val ref = jugadoresRef.document(jugador.id)
        db.runTransaction { tx ->
            val jugadorSnap = tx.get(ref)
            val torneos = torneosConEl.map { tx.get(it) }
            if (!jugadorSnap.exists()) error("No se encontró el jugador")
            val viejo = jugadorSnap.getString("nombre") ?: jugador.nombre
            val cambio = RenombrarJugador(jugador.id, viejo, limpio)
            if (limpio != viejo) torneos.forEach { s ->
                val equiposDelJugador = cambio.equiposDelJugador(s.get("equipos"))
                if (equiposDelJugador.isEmpty()) return@forEach
                val campos = mutableMapOf<String, Any?>("equipos" to cambio.equipos(s.get("equipos")))
                // Los partidos compactos toman el nombre nuevo de la plantilla; los completos se renombran aquí
                s.get("games")?.let { games ->
                    campos["games"] = PartidosCompactos.recompactar(games, s.get("equipos"), campos["equipos"]) { cambio.games(it, equiposDelJugador) }
                }
                tx.update(s.reference, campos)
            }
            tx.update(
                ref, mapOf(
                    "nombre" to limpio,
                    "nombreBusqueda" to normalizarNombre(limpio),
                    "prefijos" to JugadoresWeb.prefijos(limpio),
                    "anioNacimiento" to anioNacimiento,
                    "fechaNacimiento" to FieldValue.delete(),
                ),
            )
            tx.update(
                resumenDe(jugador.id),
                FieldPath.of("jugadores", jugador.id, "nombre"), limpio,
                FieldPath.of("jugadores", jugador.id, "anioNacimiento"), anioNacimiento.toLong(),
            )
            if (usuario != null) {
                val antes = "$viejo (${jugadorSnap.getLong("anioNacimiento") ?: "sin año"})"
                Bitacora.en(tx, db, usuario, AccionBitacora.JugadorEditado, "$antes → $limpio ($anioNacimiento)", "jugadores/${jugador.id}")
            }
        }.await()
        if (torneosConEl.isNotEmpty()) Versiones.subir(Versiones.TORNEOS)
        // Si es líder, la web ve su nombre nuevo
        runCatching { actualizarLideres(listOf(jugador.id)) }
    }

    /** Cada cuánto se compara el resumen de jugadores contra la colección completa. */
    private val revisionResumen = java.time.Duration.ofDays(7)

    /** Mientras un dispositivo revisa el resumen, los demás no empiezan otra revisión. */
    private val tomaRevision = java.time.Duration.ofMinutes(10)

    /**
     * Si el resumen no se ha revisado en una semana (o está vacío), lee la colección `jugadores`
     * completa, corrige el resumen si se desfasó y borra fechas de nacimiento completas del formato
     * anterior. La marca de revisión (`actualizado`) vive en el propio resumen, así que basta con que
     * un teléfono lo haga por semana. Devuelve true si tuvo que reescribir el resumen.
     *
     * Antes de leer la colección, una transacción "toma" la revisión poniendo `actualizado` en ahora; si
     * otro dispositivo ya la tomó (o la hizo) no se lee nada. Así dos teléfonos que abren Jugadores a la
     * vez no descargan los dos la colección completa ni reescriben el resumen dos veces.
     */
    suspend fun revisarResumenSiToca(lista: ListaJugadores): Boolean {
        val ultima = lista.actualizado?.let { runCatching { Instant.parse(it) }.getOrNull() }
        val toca = lista.jugadores.isEmpty() || ultima == null || ultima.plus(revisionResumen).isBefore(Instant.now())
        if (!toca) return false
        val tomada = db.runTransaction<ResumenTomado?> { tx ->
            val partes = resumenPartesRefs.map { tx.get(it) }
            val s = partes[0]
            val ahora = Instant.now()
            val marca = s.getString("actualizado")?.let { runCatching { Instant.parse(it) }.getOrNull() }
            val jugadores = PartesJugadores.unir(partes.map { it.get("jugadores") })
            val yaHecha = marca != null && (marca.plus(tomaRevision).isAfter(ahora) || (jugadores.isNotEmpty() && marca.plus(revisionResumen).isAfter(ahora)))
            if (yaHecha) return@runTransaction null
            if (s.exists()) tx.update(resumenMarcaRef, "actualizado", ahora.toString())
            else tx.set(resumenMarcaRef, mapOf("jugadores" to emptyMap<String, Any?>(), "actualizado" to ahora.toString()))
            ResumenTomado(partes.map { it.get("jugadores") })
        }.await() ?: return false
        val docs = jugadoresRef.get().await()
            .also { MedidorLecturas.contarGet("liga", it.metadata.isFromCache, it.size()) }
            .documents
        val todos = docs.map { jugadorFrom(it.id, it.data.orEmpty()) }
        val reescrito = sincronizarResumenJugadores(todos, tomada.jugadores)
        quitarFechasCompletas(todos)
        corregirPrefijos(docs.associate { it.id to (it.getString("nombre") to it.get("prefijos")) })
        runCatching { rehacerLideres(todos) }
        return reescrito
    }

    /** Escribe `prefijos` (búsqueda de la web) a quien le falten o los tenga de otro nombre. Devuelve cuántos. */
    private suspend fun corregirPrefijos(docs: Map<String, Pair<String?, Any?>>): Int {
        val pendientes = docs.mapNotNull { (id, d) ->
            val esperado = JugadoresWeb.prefijos(d.first)
            if (d.second == esperado) null else id to esperado
        }
        pendientes.chunked(400).forEach { grupo ->
            db.runBatch { batch ->
                grupo.forEach { (id, p) ->
                    batch.set(jugadoresRef.document(id), mapOf("prefijos" to p, "goles" to FieldValue.increment(0)), SetOptions.merge())
                }
            }.await()
        }
        return pendientes.size
    }

    /**
     * Rehace resumen/lideres desde la colección completa si cambió. Conserva `copa` (la referencia de
     * la carta de Copa Cantera la calcula el panel: el juego no tiene espejo en la app).
     */
    private suspend fun rehacerLideres(todos: List<Jugador>) {
        val s = lideresRef.get().await().also { MedidorLecturas.contarGet("liga", it.metadata.isFromCache, 1) }
        val esperado = JugadoresWeb.lideresDesde(todos)
        if (s.exists() && JugadoresWeb.mismos(esperado, JugadoresWeb.lideresDe(s.data))) return
        val datos = esperado.aMapa() + mapOf("version" to JugadoresWeb.VERSION_BUSQUEDA.toLong(), "actualizado" to Instant.now().toString())
        if (s.exists()) lideresRef.update(datos).await() else lideresRef.set(datos).await()
    }

    /**
     * Pone al día resumen/lideres tras sumar estadísticas, editar o unificar: lee los líderes y las fichas
     * de [ids] (las cifras solo suben, así que basta con fusionarlos) y quita [quitar]. Si aún no hay
     * líderes no hace nada (los crea la revisión). Igual que liga.js · actualizarLideres.
     */
    suspend fun actualizarLideres(ids: Collection<String>, quitar: Collection<String> = emptyList()) {
        val unicos = ids.filter { it.isNotEmpty() }.distinct()
        if (unicos.isEmpty() && quitar.isEmpty()) return
        db.runTransaction { tx ->
            val s = tx.get(lideresRef)
            if (!s.exists()) return@runTransaction
            val frescos = unicos.map { tx.get(jugadoresRef.document(it)) }.filter { it.exists() }
                .map { jugadorFrom(it.id, it.data.orEmpty()) }
            val guardado = JugadoresWeb.lideresDe(s.data)
            val nuevo = JugadoresWeb.fusionar(guardado, frescos, quitar)
            if (!JugadoresWeb.mismos(nuevo, guardado)) {
                tx.update(lideresRef, nuevo.aMapa() + mapOf("actualizado" to Instant.now().toString()))
            }
        }.await()
    }

    /** Tras sumar estadísticas no se detiene a nadie si los líderes fallan: se corrigen en la revisión. */
    private suspend fun lideresTrasSumar(ids: Collection<String>) {
        runCatching { actualizarLideres(ids) }
    }

    /** Lo que tenía cada parte del resumen al tomar la revisión (para no volver a leerlas). */
    private class ResumenTomado(val jugadores: List<Any?>)

    suspend fun crearJugador(nombre: String, anioNacimiento: Int): Jugador {
        val ref = jugadoresRef.document()
        val jugador = Jugador(ref.id, nombre, anioNacimiento)
        db.runBatch { batch ->
            batch.set(
                ref,
                mapOf(
                    "nombre" to nombre,
                    "nombreBusqueda" to normalizarNombre(nombre),
                    "prefijos" to JugadoresWeb.prefijos(nombre),
                    "anioNacimiento" to anioNacimiento,
                    "partidos" to 0, "goles" to 0, "faltas" to 0,
                    "torneos" to 0, "campeonatos" to 0, "campeonGoleador" to 0, "mvp" to 0,
                    "creado" to Instant.now().toString(),
                )
            )
            batch.set(resumenDe(ref.id), mapOf("jugadores" to mapOf(ref.id to jugador.resumenWeb())), SetOptions.merge())
        }.await()
        return jugador
    }

    /**
     * Suma estadísticas a los jugadores con FieldValue.increment, dentro de una transacción.
     * Las mismas sumas se aplican al resumen de la web, así ambos quedan iguales.
     */
    private fun sumarStats(tx: Transaction, stats: Map<String, SumaStats>) {
        val resumen = mutableMapOf<String, Map<String, FieldValue>>()
        stats.forEach { (jugadorId, suma) ->
            val incrementos = suma.campos().mapValues { FieldValue.increment(it.value.toLong()) }
            if (incrementos.isNotEmpty()) {
                tx.set(jugadoresRef.document(jugadorId), incrementos, SetOptions.merge())
                resumen[jugadorId] = incrementos
            }
        }
        // Una escritura por parte del resumen que tenga a alguno de estos jugadores
        PartesJugadores.repartir(resumen).forEachIndexed { n, parte ->
            if (parte.isNotEmpty()) tx.set(resumenParteRef(n), mapOf("jugadores" to parte), SetOptions.merge())
        }
    }

    /**
     * Revisa que el resumen de la web coincida con la colección de jugadores ([jugadores] recién
     * leídos) y reescribe completa cada parte que no coincida. Cuesta 1 lectura por parte (0 si ya se
     * leyeron, [leido]); las escrituras solo si hace falta (la primera vez, al repartir el documento
     * único de antes, o si algo se desfasó). Devuelve true si tuvo que reescribir alguna parte.
     */
    suspend fun sincronizarResumenJugadores(jugadores: List<Jugador>, leido: List<Any?>? = null): Boolean {
        val esperado = PartesJugadores.repartir(jugadores.associate { it.id to it.resumenWeb() })
        val actual = leido ?: resumenPartesRefs.map { it.get().await().get("jugadores") }
        var reescrito = false
        esperado.forEachIndexed { n, parte ->
            if (actual.getOrNull(n) == parte) return@forEachIndexed
            resumenParteRef(n).set(mapOf("jugadores" to parte, "actualizado" to Instant.now().toString())).await()
            reescrito = true
        }
        // El documento único de antes ya no lo lee nadie: se borra si quien revisa es admin
        runCatching { resumenViejoRef.delete().await() }
        return reescrito
    }

    /**
     * Por privacidad solo se guarda el año de nacimiento: a los jugadores del formato anterior les
     * deja `anioNacimiento` y borra `fechaNacimiento`. Devuelve cuántos cambió.
     */
    suspend fun quitarFechasCompletas(jugadores: List<Jugador>): Int {
        val pendientes = jugadores.filter { it.tieneFechaCompleta }
        pendientes.chunked(400).forEach { grupo ->
            db.runBatch { batch ->
                grupo.forEach { j ->
                    batch.update(
                        jugadoresRef.document(j.id),
                        mapOf(
                            "anioNacimiento" to (j.anioNacimiento ?: FieldValue.delete()),
                            "fechaNacimiento" to FieldValue.delete(),
                        ),
                    )
                }
            }.await()
        }
        return pendientes.size
    }

    // ---------- Jornada semanal ----------

    /** Partidos de la jornada publicada de esa semana y cancha, leídos una vez (para Cobros → Ocupación). */
    suspend fun leerJornada(semanaId: String, cancha: Cancha): Map<String, PartidoSemana> =
        partidosSemanaFrom(jornadaRef(semanaId, cancha).get().await().data)

    fun jornada(semanaId: String, cancha: Cancha): Flow<Map<String, PartidoSemana>> = callbackFlow {
        val registration = jornadaRef(semanaId, cancha).addSnapshotListener { snap, error ->
            MedidorLecturas.contar("liga", snap)
            if (error != null) {
                close(error)
                return@addSnapshotListener
            }
            trySend(partidosSemanaFrom(snap?.data))
        }
        awaitClose { registration.remove() }
    }

    /**
     * Publica el tablero de Jornada sin tocar los partidos de torneos cortos que haya en el servidor. Regresa lo guardado.
     * Espejo de liga.js · publicarJornada.
     */
    suspend fun publicarJornada(semanaId: String, cancha: Cancha, partidos: Map<String, PartidoSemana>): Map<String, PartidoSemana> {
        val doc = jornadaRef(semanaId, cancha)
        val r = db.runTransaction { tx ->
            val todos = TorneoCorto.conservarCortos(partidos, partidosSemanaFrom(tx.get(doc).data))
            tx.set(doc, mapOf("partidos" to todos.mapValues { it.value.toMap() }, "ultimaActualizacion" to Instant.now().toString()))
            todos
        }.await()
        Versiones.subir(Versiones.JORNADAS)
        return r
    }

    // ---------- Resultado de un partido ----------

    /** El partido ya se había guardado (desde este u otro dispositivo); no se vuelve a sumar nada. */
    class PartidoYaFinalizado : RuntimeException("Este partido ya estaba finalizado; no se volvió a guardar")

    /**
     * Guarda el resultado, marca el partido como finalizado y suma las estadísticas en una transacción.
     * Si el partido ya está finalizado en la jornada, lanza [PartidoYaFinalizado] sin escribir nada,
     * para que un doble toque, un reintento o dos dispositivos no sumen goles y partidos dos veces.
     *
     * [actualizarEquipos] recibe los equipos leídos dentro de la transacción (p. ej. para agregar
     * refuerzos), así no se pisan cambios hechos a las plantillas desde otro dispositivo.
     *
     * Si es de un torneo corto, también pone en las jornadas a los equipos que con este resultado ya tienen rival.
     */
    suspend fun guardarResultado(
        partido: PartidoSemana,
        cancha: Cancha,
        semanaId: String,
        game: Game,
        stats: Map<String, SumaStats>,
        actualizarEquipos: (List<Equipo>) -> List<Equipo>,
    ): Int {
        val torneoDoc = torneosRef.document(partido.torneoId)
        val jornadaDoc = jornadaRef(semanaId, cancha)
        val r = db.runTransaction { tx ->
            // Lecturas primero (Firestore exige leer antes de escribir en una transacción)
            val jornadaSnap = tx.get(jornadaDoc)
            val torneoSnap = tx.get(torneoDoc)

            val status = jornadaSnap.get(FieldPath.of("partidos", partido.key, "status")) as? String
            if (status == "finalizado") throw PartidoYaFinalizado()
            if (!jornadaSnap.exists()) error("No existe la jornada $semanaId")
            if (!torneoSnap.exists()) error("No se encontró el torneo")

            val torneo = torneoFrom(torneoSnap.id, torneoSnap.data.orEmpty())
            val otras = if (game.corto == null) emptyList() else {
                val p = TorneoCorto.resolver(torneo).firstOrNull { it.id == game.corto }
                if (p == null || p.local != game.local.nombre || p.visitante != game.visitor.nombre) {
                    error("El calendario de este torneo cambió y falta publicarlo (Torneos → Publicar calendario).")
                }
                torneo.corto?.semanas.orEmpty().filter { it != semanaId }.map { tx.get(jornadaRef(it, cancha)) }
            }
            val equipos = actualizarEquipos(torneo.equipos)
            val equiposMapas = equipos.map { it.toMap() }
            // Compacto: los jugadores de la plantilla se guardan sin su nombre (ver PartidosCompactos)
            val compacto = PartidosCompactos.compactarPartido(game.toMap(), equiposMapas)
            tx.update(
                torneoDoc,
                mapOf(
                    "games" to FieldValue.arrayUnion(compacto),
                    "equipos" to equiposMapas,
                ),
            )
            tx.update(jornadaDoc, FieldPath.of("partidos", partido.key, "status"), "finalizado")
            if (game.corto != null) {
                val despues = torneo.copy(games = torneo.games + game)
                for (j in listOf(jornadaSnap) + otras) {
                    TorneoCorto.porActualizar(partidosSemanaFrom(j.data), despues).forEach { (k, p) ->
                        if (j !== jornadaSnap || k != partido.key) tx.update(j.reference, FieldPath.of("partidos", k), p.toMap())
                    }
                }
            }
            sumarStats(tx, stats)

            // Tamaño del torneo ya con este partido, para avisar si se acerca al límite de 1 MiB
            val datos = torneoSnap.data.orEmpty()
            TamanoTorneo.estimar(
                datos + mapOf(
                    "games" to ((datos["games"] as? List<*>).orEmpty() + compacto),
                    "equipos" to equiposMapas,
                ),
                torneoSnap.id,
            )
        }.await()
        // La web pública y la TV ven el resultado (versiones/ en Realtime Database)
        Versiones.subir(Versiones.TORNEOS, Versiones.JORNADAS)
        lideresTrasSumar(stats.keys)
        return r
    }

    companion object {
        /** Instancia compartida; la app es pequeña y no necesita un framework de DI. */
        val instance: CanteraRepository by lazy { CanteraRepository() }

        /** Semanas de jornada que se conservan siempre al archivar un torneo. */
        const val SEMANAS_JORNADA = 8L

        /** Preferencia: los torneos inactivos de este proyecto ya tienen todos su campo `cancha`. */
        private const val INACTIVOS_CON_CANCHA = "inactivosConCancha"
    }
}
