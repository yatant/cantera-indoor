package com.blacklabs.cantera.admin.data

import com.blacklabs.cantera.admin.domain.MezclarEquipos
import com.blacklabs.cantera.admin.domain.RenombrarEquipos
import com.blacklabs.cantera.admin.domain.TamanoTorneo
import com.google.firebase.Firebase
import com.google.firebase.FirebaseApp
import com.google.firebase.app
import com.google.firebase.auth.EmailAuthProvider
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.auth
import com.google.firebase.firestore.FieldPath
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.MetadataChanges
import com.google.firebase.firestore.SetOptions
import com.google.firebase.firestore.Transaction
import com.google.firebase.firestore.firestore
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import java.time.Instant

/** Jugador del marcador en vivo que leen tv.html y la web desde Firestore (`en_vivo/{cancha}`). */
data class LivePlayer(
    val nombre: String,
    val goles: Int,
    val faltas: Int,
    val amarillas: Int,
    val rojas: Int,
    val jugadorId: String? = null,
) {
    fun toMap(): Map<String, Any?> = mapOf(
        "nombre" to nombre, "goles" to goles, "faltas" to faltas,
        "amarillas" to amarillas, "rojas" to rojas, "asistencia" to true, "jugadorId" to jugadorId,
    )
}

/**
 * Único punto de acceso a Firebase. Las colecciones y rutas son las mismas que usa la web:
 * Firestore `torneos`, `jornadas_semanales`, `jugadores` y `en_vivo` (marcador de la TV).
 * Cada cancha tiene su propio documento de jornada y de marcador en vivo (ver [Cancha]).
 *
 * El marcador en vivo antes vivía en Realtime Database (`live_match`), pero esa base quedó
 * desactivada en Firebase; Firestore también es en tiempo real y ya está activo.
 */
class CanteraRepository(
    private val auth: FirebaseAuth = Firebase.auth,
    private val db: FirebaseFirestore = Firebase.firestore,
) {
    private val appScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val torneosRef get() = db.collection("torneos")
    private val jugadoresRef get() = db.collection("jugadores")

    /** Un solo documento con lo que la web muestra de todos los jugadores (ver [Jugador.resumenWeb]). */
    private val resumenJugadoresRef get() = db.collection("resumen").document("jugadores")
    private val usuariosRef get() = db.collection("usuarios")
    private val configRef get() = db.collection("sistema").document("config")
    private fun liveRef(cancha: Cancha) = db.collection("en_vivo").document(cancha.enVivoId)
    private fun jornadaRef(semanaId: String, cancha: Cancha) =
        db.collection("jornadas_semanales").document(cancha.jornadaId(semanaId))

    // ---------- Auth ----------

    val usuario: Flow<FirebaseUser?> = callbackFlow {
        val listener = FirebaseAuth.AuthStateListener { trySend(it.currentUser) }
        auth.addAuthStateListener(listener)
        awaitClose { auth.removeAuthStateListener(listener) }
    }

    suspend fun iniciarSesion(email: String, password: String) {
        auth.signInWithEmailAndPassword(email, password).await()
    }

    fun cerrarSesion() = auth.signOut()

    // ---------- Usuarios y roles ----------

    /** Perfil del usuario (`usuarios/{uid}`); null si no tiene o no trae un rol válido. */
    fun perfil(uid: String): Flow<Usuario?> = callbackFlow {
        val registration = usuariosRef.document(uid).addSnapshotListener { snap, error ->
            if (error != null) {
                close(error)
                return@addSnapshotListener
            }
            trySend(snap?.data?.let { usuarioFrom(uid, it) })
        }
        awaitClose { registration.remove() }
    }

    /** true cuando ya existe un administrador (documento `sistema/config`). Se puede leer sin sesión. */
    suspend fun sistemaInicializado(): Boolean = configRef.get().await().exists()

    /**
     * Convierte al usuario con sesión en el primer administrador: crea su perfil y `sistema/config`
     * en una sola escritura. Las reglas solo lo permiten mientras `sistema/config` no existe.
     */
    suspend fun reclamarAdministracion() {
        val user = auth.currentUser ?: error("No hay sesión")
        val ahora = Instant.now().toString()
        db.runBatch { batch ->
            batch.set(
                usuariosRef.document(user.uid),
                perfilCampos(user.email.orEmpty(), user.displayName.orEmpty(), Rol.Admin, activo = true) + ("creado" to ahora),
            )
            batch.set(configRef, mapOf("primerAdmin" to user.uid, "inicializado" to ahora))
        }.await()
    }

    /** Todos los usuarios, ordenados por nombre (solo un admin puede leerlos). */
    fun usuarios(): Flow<List<Usuario>> = callbackFlow {
        val registration = usuariosRef.addSnapshotListener { snap, error ->
            if (error != null) {
                close(error)
                return@addSnapshotListener
            }
            trySend(
                snap?.documents.orEmpty()
                    .mapNotNull { d -> d.data?.let { usuarioFrom(d.id, it) } }
                    .sortedBy { it.nombreVisible.lowercase() }
            )
        }
        awaitClose { registration.remove() }
    }

    /**
     * Da de alta un usuario con correo y contraseña. La cuenta se crea en una instancia aparte de
     * Firebase para no cerrar la sesión del administrador; si el perfil no se puede guardar, la
     * cuenta recién creada se borra para poder intentarlo de nuevo con el mismo correo.
     */
    suspend fun crearUsuario(email: String, password: String, nombre: String, rol: Rol) {
        val authAlta = Firebase.auth(appAlta())
        val nuevo = authAlta.createUserWithEmailAndPassword(email, password).await().user
            ?: error("No se pudo crear la cuenta")
        try {
            usuariosRef.document(nuevo.uid).set(
                perfilCampos(email, nombre, rol, activo = true) + mapOf(
                    "creado" to Instant.now().toString(),
                    "creadoPor" to auth.currentUser?.uid,
                )
            ).await()
        } catch (e: Exception) {
            runCatching { nuevo.delete().await() }
            throw e
        } finally {
            authAlta.signOut()
        }
    }

    /** Si cambia el rol o si está activo, queda en la bitácora a nombre de [actor]. */
    suspend fun actualizarUsuario(u: Usuario, antes: Usuario?, actor: Usuario?) {
        db.runBatch { b ->
            b.update(usuariosRef.document(u.uid), mapOf("nombre" to u.nombre.trim(), "rol" to u.rol.value, "activo" to u.activo))
            if (actor != null && antes != null && (antes.rol != u.rol || antes.activo != u.activo)) {
                val cambios = buildList {
                    if (antes.rol != u.rol) add("rol ${antes.rol.label} → ${u.rol.label}")
                    if (antes.activo != u.activo) add(if (u.activo) "reactivado" else "desactivado")
                }
                Bitacora.en(b, db, actor, AccionBitacora.UsuarioModificado, "${u.nombreVisible} (${u.email}): ${cambios.joinToString(", ")}", "usuarios/${u.uid}")
            }
        }.await()
    }

    /** Firebase envía al correo un enlace para elegir una contraseña nueva. */
    suspend fun enviarRestablecerPassword(email: String) {
        auth.sendPasswordResetEmail(email).await()
    }

    // ---------- Mi cuenta ----------

    suspend fun cambiarMiNombre(nombre: String) {
        val uid = auth.currentUser?.uid ?: error("No hay sesión")
        usuariosRef.document(uid).update("nombre", nombre.trim()).await()
    }

    /** Firebase pide confirmar la contraseña actual antes de cambiarla. */
    suspend fun cambiarPassword(actual: String, nueva: String) {
        val user = auth.currentUser ?: error("No hay sesión")
        val email = user.email ?: error("La cuenta no tiene correo")
        user.reauthenticate(EmailAuthProvider.getCredential(email, actual)).await()
        user.updatePassword(nueva).await()
    }

    private fun perfilCampos(email: String, nombre: String, rol: Rol, activo: Boolean) = mapOf(
        "email" to email.trim().lowercase(),
        "nombre" to nombre.trim(),
        "rol" to rol.value,
        "activo" to activo,
    )

    /** Instancia secundaria de Firebase, solo para crear cuentas sin tocar la sesión actual. */
    private fun appAlta(): FirebaseApp {
        val principal = Firebase.app
        return FirebaseApp.getApps(principal.applicationContext).firstOrNull { it.name == APP_ALTA }
            ?: FirebaseApp.initializeApp(principal.applicationContext, principal.options, APP_ALTA)
    }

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

    // ---------- Marcador en vivo (TV) ----------

    /** Nombre del equipo local del partido que se está transmitiendo, si hay uno. */
    suspend fun localEnVivo(cancha: Cancha): String? {
        val snap = liveRef(cancha).get().await()
        if (snap.getString("status") != "live") return null
        return snap.getString("local.nombre")
    }

    suspend fun publicarEnVivo(
        cancha: Cancha,
        partidoKey: String,
        torneoId: String,
        torneo: String,
        local: String,
        golesLocal: Int,
        jugadoresLocal: List<LivePlayer>,
        visitor: String,
        golesVisitor: Int,
        jugadoresVisitor: List<LivePlayer>,
    ) {
        liveRef(cancha).set(
            mapOf(
                "status" to "live",
                "cancha" to cancha.id,
                "desempate" to cancha.desempate.nombre,
                "partidoKey" to partidoKey,
                "torneoId" to torneoId,
                "torneo" to torneo,
                "actualizado" to Instant.now().toString(),
                "local" to mapOf("nombre" to local, "goles" to golesLocal, "jugadores" to jugadoresLocal.map { it.toMap() }),
                "visitor" to mapOf("nombre" to visitor, "goles" to golesVisitor, "jugadores" to jugadoresVisitor.map { it.toMap() }),
            )
        ).await()
    }

    /** Muestra el resultado final en la TV y lo borra 20 s después. */
    suspend fun finalizarEnVivo(
        cancha: Cancha,
        winner: String,
        local: String,
        golesLocal: Int,
        visitor: String,
        golesVisitor: Int,
        /** Hubo empate y se decidió por shootouts o penales. */
        porDesempate: Boolean = false,
        /** Jugador del partido, si el árbitro eligió uno. */
        mvp: GameMvp? = null,
    ) {
        val ref = liveRef(cancha)
        ref.set(
            mapOf(
                "status" to "finished",
                "cancha" to cancha.id,
                "desempate" to if (porDesempate) cancha.desempate.nombre else null,
                "actualizado" to Instant.now().toString(),
                "winner" to winner,
                "local" to mapOf("nombre" to local, "goles" to golesLocal),
                "visitor" to mapOf("nombre" to visitor, "goles" to golesVisitor),
                "mvp" to mvp?.toMap(),
            )
        ).await()
        appScope.launch {
            delay(20_000)
            ref.delete()
        }
    }

    companion object {
        private const val APP_ALTA = "alta-usuarios"

        /** Instancia compartida; la app es pequeña y no necesita un framework de DI. */
        val instance: CanteraRepository by lazy { CanteraRepository() }
    }
}
