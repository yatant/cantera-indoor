package com.blacklabs.cantera.admin.data

import com.blacklabs.cantera.admin.domain.MezclarEquipos
import com.blacklabs.cantera.admin.domain.RenombrarEquipos
import com.blacklabs.cantera.admin.domain.TamanoTorneo
import com.google.firebase.Firebase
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
 * la web: `torneos`, `jornadas_semanales`, `jugadores` y `resumen/jugadores`. Cada cancha tiene su
 * propio documento de jornada (ver [Cancha]).
 *
 * Sesión y usuarios están en [CuentasRepository]; el marcador de la TV, en [EnVivoRepository].
 */
class CanteraRepository(private val db: FirebaseFirestore = Firebase.firestore) {
    private val torneosRef get() = db.collection("torneos")
    private val jugadoresRef get() = db.collection("jugadores")

    /** Un solo documento con lo que la web muestra de todos los jugadores (ver [Jugador.resumenWeb]). */
    private val resumenJugadoresRef get() = db.collection("resumen").document("jugadores")
    private fun jornadaRef(semanaId: String, cancha: Cancha) =
        db.collection("jornadas_semanales").document(cancha.jornadaId(semanaId))

    // ---------- Torneos ----------

    /** Todos los torneos (incluidos inactivos), ordenados por nombre. */
    fun torneos(): Flow<List<Torneo>> = callbackFlow {
        val registration = torneosRef.addSnapshotListener { snap, error ->
            if (error != null) {
                close(error)
                return@addSnapshotListener
            }
            val lista = snap?.documents.orEmpty()
                .map { torneoFrom(it.id, it.data.orEmpty()) }
                .sortedBy { it.nombre.lowercase() }
            trySend(lista)
        }
        awaitClose { registration.remove() }
    }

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
    ): String {
        val ref = torneosRef.add(
            torneoCampos(nombre, status, equipos, horarios) + mapOf(
                "cancha" to cancha.id, "cuotas" to cuotas.toMap(), "limiteRefuerzos" to limiteRefuerzos,
            )
        ).await()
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
     * jornada de esta semana (de su cancha), para que el equipo no pierda su historial.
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
    ): TorneoGuardado {
        val cascada = RenombrarEquipos(renombres)
        val torneoDoc = torneosRef.document(id)
        val semanaId = Horarios.semanaId()
        return db.runTransaction { tx ->
            val torneoSnap = tx.get(torneoDoc)
            if (!torneoSnap.exists()) error("No se encontró el torneo")
            val torneo = torneoFrom(torneoSnap.id, torneoSnap.data.orEmpty())
            val jornada = if (cascada.vacio) null else tx.get(jornadaRef(semanaId, torneo.cancha))

            val mezclados = MezclarEquipos.mezclar(base, equipos, torneo.equipos, cascada)
            val campos = torneoCampos(nombre, status, mezclados, horarios).toMutableMap<String, Any?>()
            campos["cuotas"] = cuotas.toMap()
            campos["limiteRefuerzos"] = limiteRefuerzos
            if (!cascada.vacio) {
                torneoSnap.get("games")?.let { campos["games"] = cascada.games(it) }
                torneoSnap.get("configLiguilla")?.let { campos["configLiguilla"] = cascada.configLiguilla(it) }
            }
            tx.update(torneoDoc, campos)

            jornada?.get("partidos")?.let { partidos ->
                tx.update(jornada.reference, "partidos", cascada.partidosJornada(partidos, id))
            }
            TorneoGuardado(mezclados, TamanoTorneo.estimar(torneoSnap.data.orEmpty() + campos, id))
        }.await().also { if (!cascada.vacio) renombrarEnCobros(id, renombres) }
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

    /** Equipos como quedaron guardados y tamaño aproximado del documento del torneo. */
    data class TorneoGuardado(val equipos: List<Equipo>, val bytes: Int)

    private fun torneoCampos(nombre: String, status: TorneoStatus, equipos: List<Equipo>, horarios: List<String>) =
        mapOf(
            "nombre" to nombre,
            "status" to status.value,
            "equipos" to equipos.map { it.toMap() },
            "horariosPermitidos" to horarios,
        )

    suspend fun eliminarTorneo(id: String, nombre: String, usuario: Usuario?) {
        db.runBatch { b ->
            b.delete(torneosRef.document(id))
            if (usuario != null) Bitacora.en(b, db, usuario, AccionBitacora.TorneoEliminado, nombre, "torneos/$id")
        }.await()
    }

    suspend fun iniciarLiguilla(id: String, config: ConfigLiguilla) {
        torneosRef.document(id).update(
            mapOf("status" to TorneoStatus.Liguilla.value, "configLiguilla" to config.toMap())
        ).await()
    }

    suspend fun actualizarLiguilla(id: String, config: ConfigLiguilla) {
        torneosRef.document(id).update("configLiguilla", config.toMap()).await()
    }

    /** La final ya se había cerrado (desde este u otro dispositivo); no se vuelve a sumar nada. */
    class LiguillaYaCerrada(campeon: String) :
        RuntimeException("La liguilla ya estaba cerrada (campeón: $campeon); no se volvió a guardar")

    /**
     * Cierra la final y suma torneos, campeonatos y títulos de goleo a los jugadores en una transacción.
     * Si el torneo ya tiene campeón, lanza [LiguillaYaCerrada] sin escribir nada, para no sumar dos veces.
     */
    suspend fun cerrarLiguilla(id: String, config: ConfigLiguilla, stats: Map<String, SumaStats>) {
        val torneoDoc = torneosRef.document(id)
        db.runTransaction { tx ->
            val snap = tx.get(torneoDoc)
            if (!snap.exists()) error("No se encontró el torneo")
            torneoFrom(snap.id, snap.data.orEmpty()).configLiguilla?.campeon?.let { throw LiguillaYaCerrada(it) }

            tx.update(torneoDoc, "configLiguilla", config.toMap())
            sumarStats(tx, stats)
        }.await()
    }

    // ---------- Jugadores ----------

    /** Todos los jugadores, ordenados por nombre. La búsqueda tipo LIKE se hace sobre esta lista (Firestore no la soporta). */
    /** [delServidor] es false mientras la lista viene de la copia local (puede estar desactualizada). */
    data class ListaJugadores(val jugadores: List<Jugador>, val delServidor: Boolean)

    fun jugadores(): Flow<ListaJugadores> = callbackFlow {
        // Con MetadataChanges.INCLUDE también llega el aviso de "ya vino del servidor" aunque los datos
        // sean iguales a la copia local (sin esto, delServidor podría no llegar nunca a true).
        val registration = jugadoresRef.addSnapshotListener(MetadataChanges.INCLUDE) { snap, error ->
            if (error != null) {
                close(error)
                return@addSnapshotListener
            }
            val lista = snap?.documents.orEmpty()
                .map { jugadorFrom(it.id, it.data.orEmpty()) }
                .sortedBy { it.busqueda }
            trySend(ListaJugadores(lista, delServidor = snap?.metadata?.isFromCache == false))
        }
        awaitClose { registration.remove() }
    }

    suspend fun crearJugador(nombre: String, anioNacimiento: Int): Jugador {
        val ref = jugadoresRef.document()
        val jugador = Jugador(ref.id, nombre, anioNacimiento)
        db.runBatch { batch ->
            batch.set(
                ref,
                mapOf(
                    "nombre" to nombre,
                    "nombreBusqueda" to normalizarNombre(nombre),
                    "anioNacimiento" to anioNacimiento,
                    "partidos" to 0, "goles" to 0, "faltas" to 0,
                    "torneos" to 0, "campeonatos" to 0, "campeonGoleador" to 0, "mvp" to 0,
                    "creado" to Instant.now().toString(),
                )
            )
            batch.set(resumenJugadoresRef, mapOf("jugadores" to mapOf(ref.id to jugador.resumenWeb())), SetOptions.merge())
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
        if (resumen.isNotEmpty()) {
            tx.set(resumenJugadoresRef, mapOf("jugadores" to resumen), SetOptions.merge())
        }
    }

    /**
     * Revisa que el resumen de la web coincida con la colección de jugadores ([jugadores] recién
     * leídos) y, si no, lo vuelve a escribir completo. Cuesta 1 lectura; la escritura solo si hace
     * falta (la primera vez, o si algo se desfasó). Devuelve true si tuvo que reescribirlo.
     */
    suspend fun sincronizarResumenJugadores(jugadores: List<Jugador>): Boolean {
        val esperado = jugadores.associate { it.id to it.resumenWeb() }
        val actual = resumenJugadoresRef.get().await().get("jugadores")
        if (actual == esperado) return false
        resumenJugadoresRef.set(
            mapOf("jugadores" to esperado, "actualizado" to Instant.now().toString())
        ).await()
        return true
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

    fun jornada(semanaId: String, cancha: Cancha): Flow<Map<String, PartidoSemana>> = callbackFlow {
        val registration = jornadaRef(semanaId, cancha).addSnapshotListener { snap, error ->
            if (error != null) {
                close(error)
                return@addSnapshotListener
            }
            trySend(partidosSemanaFrom(snap?.data))
        }
        awaitClose { registration.remove() }
    }

    suspend fun publicarJornada(semanaId: String, cancha: Cancha, partidos: Map<String, PartidoSemana>) {
        jornadaRef(semanaId, cancha).set(
            mapOf(
                "partidos" to partidos.mapValues { it.value.toMap() },
                "ultimaActualizacion" to Instant.now().toString(),
            )
        ).await()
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
        return db.runTransaction { tx ->
            // Lecturas primero (Firestore exige leer antes de escribir en una transacción)
            val jornadaSnap = tx.get(jornadaDoc)
            val torneoSnap = tx.get(torneoDoc)

            val status = jornadaSnap.get(FieldPath.of("partidos", partido.key, "status")) as? String
            if (status == "finalizado") throw PartidoYaFinalizado()
            if (!jornadaSnap.exists()) error("No existe la jornada $semanaId")
            if (!torneoSnap.exists()) error("No se encontró el torneo")

            val equipos = actualizarEquipos(torneoFrom(torneoSnap.id, torneoSnap.data.orEmpty()).equipos)
            tx.update(
                torneoDoc,
                mapOf(
                    "games" to FieldValue.arrayUnion(game.toMap()),
                    "equipos" to equipos.map { it.toMap() },
                ),
            )
            tx.update(jornadaDoc, FieldPath.of("partidos", partido.key, "status"), "finalizado")
            sumarStats(tx, stats)

            // Tamaño del torneo ya con este partido, para avisar si se acerca al límite de 1 MiB
            val datos = torneoSnap.data.orEmpty()
            TamanoTorneo.estimar(
                datos + mapOf(
                    "games" to ((datos["games"] as? List<*>).orEmpty() + game.toMap()),
                    "equipos" to equipos.map { it.toMap() },
                ),
                torneoSnap.id,
            )
        }.await()
    }

    companion object {
        /** Instancia compartida; la app es pequeña y no necesita un framework de DI. */
        val instance: CanteraRepository by lazy { CanteraRepository() }
    }
}
