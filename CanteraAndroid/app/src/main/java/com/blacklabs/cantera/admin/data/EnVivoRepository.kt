package com.blacklabs.cantera.admin.data

import com.google.firebase.Firebase
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.firestore
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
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
 * Marcador en vivo que leen la TV y la web (`en_vivo/{cancha}`, ver [Cancha.enVivoId]).
 *
 * Antes vivía en Realtime Database (`live_match`), pero esa base quedó desactivada en Firebase;
 * Firestore también es en tiempo real y ya está activo.
 */
class EnVivoRepository(private val db: FirebaseFirestore = Firebase.firestore) {
    private val appScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private fun liveRef(cancha: Cancha) = db.collection("en_vivo").document(cancha.enVivoId)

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
        val instance: EnVivoRepository by lazy { EnVivoRepository() }
    }
}
