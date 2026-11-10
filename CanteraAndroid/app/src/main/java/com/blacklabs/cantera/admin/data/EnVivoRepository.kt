package com.blacklabs.cantera.admin.data

import com.google.firebase.database.DataSnapshot
import com.google.firebase.database.DatabaseError
import com.google.firebase.database.FirebaseDatabase
import com.google.firebase.database.MutableData
import com.google.firebase.database.Transaction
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
 * Marcador en vivo que leen la TV y la web (`en_vivo/{cancha}` en Realtime Database, ver
 * [Cancha.enVivoId] y `database.rules.json`).
 *
 * Vive en Realtime Database y no en Firestore porque Firestore cobra 1 lectura por cada TV y
 * visitante conectado cada vez que cambia el marcador; Realtime Database cobra por datos
 * descargados (unos KB por cambio) y su límite gratuito es de 100 conexiones simultáneas.
 * Lo escribe cualquier usuario con sesión de la app (las reglas de Realtime Database no pueden leer
 * los roles de Firestore); solo admin y árbitro ven el marcador en la app.
 */
class EnVivoRepository(private val db: FirebaseDatabase = FirebaseDatabase.getInstance()) {
    private val appScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private fun liveRef(cancha: Cancha) = db.getReference("en_vivo").child(cancha.enVivoId)

    /** Nombre del equipo local del partido que se está transmitiendo, si hay uno. */
    suspend fun localEnVivo(cancha: Cancha): String? {
        val snap = liveRef(cancha).get().await()
        if (snap.child("status").getValue(String::class.java) != "live") return null
        return snap.child("local").child("nombre").getValue(String::class.java)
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
        liveRef(cancha).setValue(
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
        /** Siguieron empatados después del desempate (2 puntos cada uno): la TV muestra "Empate". */
        empate: Boolean = false,
    ) {
        val ref = liveRef(cancha)
        val actualizado = Instant.now().toString()
        ref.setValue(
            mapOf(
                "status" to "finished",
                "cancha" to cancha.id,
                "desempate" to if (porDesempate) cancha.desempate.nombre else null,
                "actualizado" to actualizado,
                "winner" to winner,
                "local" to mapOf("nombre" to local, "goles" to golesLocal),
                "visitor" to mapOf("nombre" to visitor, "goles" to golesVisitor),
                "mvp" to mvp?.toMap(),
                "empate" to empate.takeIf { it },
            )
        ).await()
        appScope.launch {
            delay(20_000)
            // Solo si sigue siendo este resultado: si en esos 20 s ya empezó el siguiente partido
            // de la cancha, no se borra su marcador en vivo.
            ref.runTransaction(object : Transaction.Handler {
                override fun doTransaction(actual: MutableData): Transaction.Result {
                    val esEste = actual.child("status").getValue(String::class.java) == "finished" &&
                        actual.child("actualizado").getValue(String::class.java) == actualizado
                    if (esEste) actual.value = null
                    return Transaction.success(actual)
                }

                override fun onComplete(error: DatabaseError?, committed: Boolean, snap: DataSnapshot?) = Unit
            })
        }
    }

    companion object {
        val instance: EnVivoRepository by lazy { EnVivoRepository() }
    }
}
