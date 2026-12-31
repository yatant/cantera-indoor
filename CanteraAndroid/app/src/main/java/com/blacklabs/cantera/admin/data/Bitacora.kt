package com.blacklabs.cantera.admin.data

import com.google.firebase.firestore.DocumentReference
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Transaction
import com.google.firebase.firestore.WriteBatch

// Bitácora de acciones sensibles (`bitacora/{id}`): quién canceló, ajustó o forzó algo y cuándo.
// Solo se crean (nadie las edita ni las borra) y solo las lee el admin. Ver COBROS.md.
// El panel web /admin escribe las mismas acciones (public/js/admin/comun/firebase.js → `bitacora()`).

enum class AccionBitacora(val value: String, val label: String) {
    VentaCancelada("venta_cancelada", "Venta cancelada"),
    GastoCancelado("gasto_cancelado", "Gasto cancelado"),
    CobroCancelado("cobro_cancelado", "Cobro cancelado"),
    RentaCancelada("renta_cancelada", "Renta cancelada"),
    RentaModificada("renta_modificada", "Renta modificada"),
    PadelCancelado("padel_cancelado", "Pádel liberado"),
    Inventario("inventario", "Merma o ajuste de inventario"),
    PagoEscuelaQuitado("pago_escuela_quitado", "Pago de escuelita quitado"),
    UsuarioModificado("usuario_modificado", "Usuario modificado"),
    ElegibilidadForzada("elegibilidad_forzada", "Jugador autorizado fuera de regla"),
    TorneoEliminado("torneo_eliminado", "Torneo eliminado"),
    TorneoArchivado("torneo_archivado", "Torneo archivado"),
    JugadorEditado("jugador_editado", "Jugador editado"),
    JugadoresUnificados("jugadores_unificados", "Jugadores unificados"),
    CuotasCambiadas("cuotas_cambiadas", "Cuotas del torneo cambiadas"),
    CompraCancelada("compra_cancelada", "Compra cancelada"),
    PagoProveedorCancelado("pago_proveedor_cancelado", "Pago a proveedor cancelado"),
    Cortesia("cortesia", "Cortesía (sin cobrar)"),
    PinCortesia("pin_cortesia", "PIN de cortesías"),
    Descuento("descuento", "Descuento en caja"),
    Promocion("promocion", "Promociones"),
    ;

    companion object {
        fun etiqueta(value: String) = entries.firstOrNull { it.value == value }?.label ?: value
    }
}

data class EntradaBitacora(
    val id: String,
    val accion: String,
    val detalle: String,
    val nombre: String,
    val uid: String,
    /** Ruta del documento afectado (p. ej. "pos_ventas/abc"), si aplica. */
    val ref: String,
    val fecha: java.util.Date?,
) {
    val etiqueta get() = AccionBitacora.etiqueta(accion)
}

fun entradaBitacoraFrom(id: String, d: Map<String, Any?>) = EntradaBitacora(
    id = id,
    accion = d["accion"] as? String ?: "",
    detalle = d["detalle"] as? String ?: "",
    nombre = d["nombre"] as? String ?: "",
    uid = d["uid"] as? String ?: "",
    ref = d["ref"] as? String ?: "",
    fecha = (d["fecha"] as? com.google.firebase.Timestamp)?.toDate(),
)

object Bitacora {
    const val COLECCION = "bitacora"
    const val DETALLE_MAX = 500

    /** Campos de una entrada. Las reglas exigen exactamente estos, `fecha` del servidor y `uid` propio. */
    fun campos(usuario: Usuario, accion: AccionBitacora, detalle: String, ref: String = ""): Map<String, Any> = mapOf(
        "fecha" to FieldValue.serverTimestamp(),
        "uid" to usuario.uid,
        "nombre" to usuario.nombreVisible.take(60),
        "accion" to accion.value,
        "detalle" to detalle.trim().take(DETALLE_MAX),
        "ref" to ref.take(200),
    )

    private fun nueva(db: FirebaseFirestore): DocumentReference = db.collection(COLECCION).document()

    /** Agrega la entrada al mismo batch que la acción: o quedan las dos o ninguna. */
    fun en(b: WriteBatch, db: FirebaseFirestore, usuario: Usuario, accion: AccionBitacora, detalle: String, ref: String = "") {
        b.set(nueva(db), campos(usuario, accion, detalle, ref))
    }

    /** Igual que [en], dentro de una transacción. */
    fun en(tx: Transaction, db: FirebaseFirestore, usuario: Usuario, accion: AccionBitacora, detalle: String, ref: String = "") {
        tx.set(nueva(db), campos(usuario, accion, detalle, ref))
    }
}
