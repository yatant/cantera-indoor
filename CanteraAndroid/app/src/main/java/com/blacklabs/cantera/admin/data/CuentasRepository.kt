package com.blacklabs.cantera.admin.data

import com.google.firebase.Firebase
import com.google.firebase.FirebaseApp
import com.google.firebase.app
import com.google.firebase.auth.EmailAuthProvider
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.auth
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.firestore
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import java.time.Instant

/**
 * Sesión, perfiles y roles (`usuarios/{uid}`, `sistema/config`) y la cuenta del usuario.
 * Lo demás de Firestore está en [CanteraRepository], [EnVivoRepository] y los repositorios de cada área.
 */
class CuentasRepository(
    private val auth: FirebaseAuth = Firebase.auth,
    private val db: FirebaseFirestore = Firebase.firestore,
) {
    private val usuariosRef get() = db.collection("usuarios")
    private val configRef get() = db.collection("sistema").document("config")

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

    /** Pide un token de sesión nuevo al servidor (antes de volver a escuchar el perfil tras un rechazo). */
    suspend fun renovarToken() {
        runCatching { auth.currentUser?.getIdToken(true)?.await() }
    }

    // ---------- Usuarios y roles ----------

    /** Perfil del usuario (`usuarios/{uid}`); null si no tiene o no trae un rol válido. */
    fun perfil(uid: String): Flow<Usuario?> = callbackFlow {
        val registration = usuariosRef.document(uid).addSnapshotListener { snap, error ->
            MedidorLecturas.contar("cuenta", snap)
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
            MedidorLecturas.contar("cuenta", snap)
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

    /** Revisa con Firebase que [password] sea la del usuario con sesión; falla si no. Devuelve su correo. */
    suspend fun confirmarPassword(password: String): String {
        val user = auth.currentUser ?: error("No hay sesión")
        val email = user.email ?: error("La cuenta no tiene correo")
        user.reauthenticate(EmailAuthProvider.getCredential(email, password)).await()
        return email
    }

    /** Firebase pide confirmar la contraseña actual antes de cambiarla. Devuelve el correo de la cuenta. */
    suspend fun cambiarPassword(actual: String, nueva: String): String {
        val email = confirmarPassword(actual)
        val user = auth.currentUser ?: error("No hay sesión")
        user.updatePassword(nueva).await()
        return email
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

    companion object {
        private const val APP_ALTA = "alta-usuarios"

        val instance: CuentasRepository by lazy { CuentasRepository() }
    }
}
