package com.blacklabs.cantera.admin.data

/** Qué puede hacer cada usuario. Las reglas de Firestore (firestore.rules) aplican lo mismo del lado del servidor. */
enum class Rol(val value: String, val label: String, val descripcion: String) {
    Admin("admin", "Administrador", "Todo: torneos, jornada, partidos, jugadores y usuarios."),
    Arbitro("arbitro", "Árbitro", "Solo partidos: abrir el marcador, goles, faltas, tarjetas y refuerzos."),
    Cajero("cajero", "Cajero", "Solo la caja de la tienda: cobrar ventas. No ve torneos, inventario ni estadísticas."),
    ;

    companion object {
        fun from(value: String?) = entries.firstOrNull { it.value == value }
    }
}

/** Perfil de un usuario (colección `usuarios/{uid}`). */
data class Usuario(
    val uid: String,
    val email: String,
    val nombre: String,
    val rol: Rol,
    val activo: Boolean = true,
    val creado: String? = null,
) {
    val esAdmin get() = rol == Rol.Admin && activo

    /** Nombre para mostrar; si no tiene, la parte del correo antes de la @. */
    val nombreVisible get() = nombre.ifBlank { email.substringBefore('@') }
}

/** null si el documento no trae un rol válido (el usuario no tendrá acceso). */
fun usuarioFrom(uid: String, data: Map<String, Any?>): Usuario? = Usuario(
    uid = uid,
    email = data["email"] as? String ?: "",
    nombre = data["nombre"] as? String ?: "",
    rol = Rol.from(data["rol"] as? String) ?: return null,
    activo = data["activo"] as? Boolean ?: false,
    creado = data["creado"] as? String,
)
