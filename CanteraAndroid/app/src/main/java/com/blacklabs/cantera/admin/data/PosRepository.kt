package com.blacklabs.cantera.admin.data

import com.google.firebase.Firebase
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldPath
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.MetadataChanges
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.SetOptions
import com.google.firebase.firestore.firestore
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.shareIn
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withTimeoutOrNull

/**
 * Lecturas y escrituras del punto de venta (colecciones `pos_*`, ver POS.md en la raíz del repo).
 * Lo usan la caja (catálogo y cobro) y la sección Tienda de los administradores
 * (estadísticas, ventas, catálogo e inventario), igual que la web /pos.
 */
class PosRepository(private val db: FirebaseFirestore = Firebase.firestore) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val productosRef get() = db.collection("pos_productos")
    private val ventasRef get() = db.collection("pos_ventas")
    private val movimientosRef get() = db.collection("pos_movimientos")
    private val turnosRef get() = db.collection("pos_turnos")
    private val gastosRef get() = db.collection("pos_gastos")
    private val personalRef get() = db.collection("pos_personal")
    private val puntosRef get() = db.collection("pos_puntos")
    private val categoriasRef get() = db.collection("pos_config").document("categorias")
    private val promocionesRef get() = db.collection("pos_config").document("promociones")
    private val pinesRef get() = db.collection("pos_pines")
    private fun resumenDiarioRef(dia: String) = db.collection("pos_resumen_diario").document(dia)
    private fun resumenMensualRef(mes: String) = db.collection("pos_resumen_mensual").document(mes)

    /** Catálogo completo (también inactivos). [delServidor] es false mientras viene de la copia local. */
    /** [error] viene lleno (y la lista vacía) si Firestore rechazó el listener, p. ej. sin permiso. */
    data class Catalogo(val productos: List<Producto>, val delServidor: Boolean, val error: Throwable? = null)

    /**
     * Todos los productos, ordenados por nombre, en vivo. Es un solo listener compartido por la caja,
     * el catálogo, el inventario y las estadísticas: la primera carga cuesta una lectura por producto y
     * después solo se cobran los que cambian. Sin conexión sale de la copia local del dispositivo.
     */
    val catalogo: SharedFlow<Catalogo> = callbackFlow {
        val registration = productosRef.addSnapshotListener(MetadataChanges.INCLUDE) { snap, error ->
            MedidorLecturas.contar("tienda", snap)
            if (error != null) {
                close(error)
                return@addSnapshotListener
            }
            val lista = snap?.documents.orEmpty()
                .map { productoFrom(it.id, it.data.orEmpty()) }
                .sortedBy { it.nombre.lowercase() }
            trySend(Catalogo(lista, delServidor = snap?.metadata?.isFromCache == false))
        }
        awaitClose { registration.remove() }
    }
        // El error se atrapa aquí y viaja dentro de Catalogo: en un SharedFlow el `.catch` de quien lo
        // escucha nunca se ejecuta, y sin esto la excepción tumbaría la app.
        .catch { e -> emit(Catalogo(emptyList(), delServidor = false, error = e)) }
        .shareIn(scope, SharingStarted.WhileSubscribed(5_000), replay = 1)

    // ---------- Puntos de venta y categorías ----------

    /** Puntos de venta guardados (también los inactivos), en vivo. Los lee también el cajero para abrir su turno. */
    val puntos: SharedFlow<List<PuntoVenta>> = callbackFlow {
        val registration = puntosRef.addSnapshotListener { snap, error ->
            MedidorLecturas.contar("tienda", snap)
            if (error != null) {
                close(error)
                return@addSnapshotListener
            }
            trySend(snap?.documents.orEmpty().map { puntoFrom(it.id, it.data.orEmpty()) })
        }
        awaitClose { registration.remove() }
    }
        // Sin permiso o sin conexión queda el principal (virtual): la caja sigue funcionando
        .catch { emit(emptyList()) }
        .shareIn(scope, SharingStarted.WhileSubscribed(5_000), replay = 1)

    /** Alta o cambio de un punto de venta (admin). [p] con id vacío = punto nuevo. No se borran: se desactivan. */
    suspend fun guardarPunto(p: PuntoVenta) {
        val ref = if (p.id.isEmpty()) puntosRef.document() else puntosRef.document(p.id)
        ref.set(
            mapOf("nombre" to p.nombre.trim(), "activo" to p.activo, "actualizado" to FieldValue.serverTimestamp()),
            SetOptions.merge(),
        ).await()
    }

    /** Catálogo de categorías guardado (`pos_config/categorias.lista`), en vivo; null si aún no existe (admin). */
    fun categorias(): Flow<List<String>?> = callbackFlow {
        val registration = categoriasRef.addSnapshotListener { snap, error ->
            MedidorLecturas.contar("tienda", snap)
            if (error != null) {
                close(error)
                return@addSnapshotListener
            }
            trySend(if (snap?.exists() == true) (snap.get("lista") as? List<*>).orEmpty().filterIsInstance<String>() else null)
        }
        awaitClose { registration.remove() }
    }

    /** Agrega [categoria] al catálogo. Si la lista aún no existe, nace con las categorías base. */
    suspend fun agregarCategoria(guardadas: List<String>?, categoria: String) {
        val nuevas = (if (guardadas == null) Categorias.BASE else emptyList()) + categoria
        categoriasRef.set(mapOf("lista" to FieldValue.arrayUnion(*nuevas.toTypedArray())), SetOptions.merge()).await()
    }

    /** Quita [categoria] del catálogo (solo las que ningún producto usa). */
    suspend fun quitarCategoria(guardadas: List<String>?, categoria: String) {
        if (guardadas == null) categoriasRef.set(mapOf("lista" to Categorias.BASE.filter { it != categoria })).await()
        else categoriasRef.update("lista", FieldValue.arrayRemove(categoria)).await()
    }

    // ---------- Promociones (`pos_config/promociones`) ----------
    // Un solo documento con toda la lista: la caja las lee con 1 lectura. Igual que la web (escucharPromociones, guardarPromociones).

    /** Promociones guardadas (también las apagadas), en vivo. Sin permiso la lista queda vacía: la caja cobra a precio de lista. */
    fun promociones(): Flow<List<Promocion>> = callbackFlow {
        val registration = promocionesRef.addSnapshotListener { snap, error ->
            MedidorLecturas.contar("tienda", snap)
            if (error != null) {
                trySend(emptyList())
                return@addSnapshotListener
            }
            trySend((snap?.get("lista") as? List<*>).orEmpty().mapNotNull { it as? Map<*, *> }.map(Promocion::de))
        }
        awaitClose { registration.remove() }
    }

    /** Guarda la lista completa (admin). [detalle]: lo que cambió, para la bitácora. */
    suspend fun guardarPromociones(lista: List<Promocion>, detalle: String, usuario: Usuario) {
        val b = db.batch()
        b.set(promocionesRef, mapOf("lista" to lista.map { it.toMap() }))
        Bitacora.en(b, db, usuario, AccionBitacora.Promocion, detalle, "pos_config/promociones")
        b.commit().await()
    }

    /**
     * Pasa los productos de antes de los puntos de venta (solo `stock`) a `existencias.principal`, en transacciones
     * (así no pisa una venta que entre al mismo tiempo). Lo hace el admin una vez; cuesta 1 lectura y 1 escritura
     * por producto de antes.
     */
    suspend fun migrarExistencias(productos: List<Producto>) {
        productos.filter { it.deAntes }.map { it.id }.chunked(100).forEach { grupo ->
            db.runTransaction { tx ->
                val snaps = grupo.map { tx.get(productosRef.document(it)) }
                snaps.filter { it.exists() && it.get("existencias") == null }.forEach { snap ->
                    tx.update(snap.reference, "existencias", mapOf(PuntosVenta.PRINCIPAL to (snap.getLong("stock") ?: 0L)))
                }
            }.await()
        }
    }

    // ---------- Caja ----------

    /**
     * Registra la venta en un solo batch (todo o nada): el ticket, lo que suma a los resúmenes del
     * día y del mes, y el stock de cada producto. Funciona sin conexión: Firestore la guarda en el
     * dispositivo y la sube sola al volver la conexión.
     *
     * Devuelve el id de la venta (para el folio del ticket) y si el servidor ya la confirmó
     * ([VentaRegistrada.confirmada] = false si quedó guardada para subirse después).
     * Si el servidor la rechaza más tarde (p. ej. le quitaron el permiso al cajero), se llama [onRechazoTardio].
     * [productos]: los del carrito (con sus existencias), para saber cómo bajar el stock del punto de la venta.
     * Una cortesía ([VentaNueva.cortesia]) va igual, con total $0 y su entrada en la bitácora (igual que la web).
     */
    suspend fun registrarVenta(
        venta: VentaNueva,
        productos: Map<String, Producto>,
        usuario: Usuario? = null,
        onRechazoTardio: (Exception) -> Unit,
    ): VentaRegistrada {
        val ventaRef = ventasRef.document()
        val batch = db.batch()
        batch.set(ventaRef, venta.toMap() + ("fecha" to FieldValue.serverTimestamp()))
        val c = venta.cortesia
        if (c != null && usuario != null) {
            Bitacora.en(
                batch, db, usuario, AccionBitacora.Cortesia,
                PinCortesia.detalle(venta.items, venta.costoCent, c.autorizoNombre, c.motivo), "pos_ventas/${ventaRef.id}",
            )
        }
        val d = venta.descuento
        if (d != null && usuario != null) {
            Bitacora.en(
                batch, db, usuario, AccionBitacora.Descuento,
                Descuentos.detalle(venta.descuentoManualCent, d.manual, venta.totalCent + venta.descuentoManualCent, d.autorizacion.autorizoNombre, d.autorizacion.motivo),
                "pos_ventas/${ventaRef.id}",
            )
        }
        // `ultimaVenta` liga cada resumen con este ticket: las reglas no aceptan uno sin el otro.
        batch.set(
            resumenDiarioRef(venta.dia),
            incrementos(ResumenPos.diario(venta)) + ("ultimaVenta" to ventaRef.id),
            SetOptions.merge(),
        )
        batch.set(
            resumenMensualRef(venta.mes),
            incrementos(ResumenPos.mensual(venta)) + ("ultimaVenta" to ventaRef.id),
            SetOptions.merge(),
        )
        val punto = venta.puntoId ?: PuntosVenta.PRINCIPAL
        venta.items.groupBy { it.productoId }.forEach { (id, items) ->
            val piezas = items.sumOf { it.cantidad }
            val p = productos[id] ?: Producto(id = id, nombre = "", existencias = emptyMap())
            val c = Existencias.cambiosVenta(p, punto, piezas)
            // `vendidos` ordena la caja (más vendidos primero); las reglas exigen que suba lo mismo que baja el stock
            // del punto, y `puntoUltimaVenta` les dice de qué punto bajó.
            val cambios: Map<String, Any> = c.campos + c.incrementos.mapValues { FieldValue.increment(it.value) } +
                mapOf("vendidos" to FieldValue.increment(piezas), "puntoUltimaVenta" to punto)
            batch.update(productosRef.document(id), cambios)
        }

        val task = batch.commit()
        val confirmada = withTimeoutOrNull(CONFIRMACION_MS) { task.await(); true } ?: false
        if (!confirmada) task.addOnFailureListener(onRechazoTardio)
        return VentaRegistrada(ventaRef.id, confirmada)
    }

    /**
     * Llena `vendidos` la primera vez con las piezas de los resúmenes de los últimos [meses] meses (solo admin:
     * los resúmenes son privados). Usa increment, así no pisa ventas que entren al mismo tiempo. Se llama solo
     * si ningún producto tiene el campo todavía. Cuesta [meses] lecturas y 1 escritura por producto vendido.
     */
    suspend fun inicializarVendidos(productos: List<Producto>, meses: Int = 3) {
        val hoy = java.time.YearMonth.now()
        val resumenes = (0 until meses).mapNotNull { i ->
            runCatching { resumenMensualRef(hoy.minusMonths(i.toLong()).toString()).get().await().data }.getOrNull()
        }
        val unidades = MasVendidos.unidadesDeResumenes(resumenes)
        val ids = productos.map { it.id }.toSet()
        // También 0 a los que no se vendieron: así queda marcado que el contador ya se inicializó.
        // Un batch admite 500 escrituras.
        ids.chunked(450).forEach { grupo ->
            val b = db.batch()
            grupo.forEach { id -> b.update(productosRef.document(id), "vendidos", FieldValue.increment(unidades[id] ?: 0L)) }
            b.commit().await()
        }
    }

    // ---------- Turnos y corte de caja ----------

    /**
     * Turno abierto del cajero, en vivo (sirve en cualquier dispositivo y sin conexión, desde la copia local).
     * Si por error hubiera dos abiertos, se usa el más reciente.
     */
    fun turnoAbierto(cajeroId: String): Flow<Turno?> = callbackFlow {
        val registration = turnosRef.whereEqualTo("cajeroId", cajeroId).whereEqualTo("estado", "abierto")
            .addSnapshotListener { snap, error ->
                MedidorLecturas.contar("tienda", snap)
                if (error != null) {
                    close(error)
                    return@addSnapshotListener
                }
                trySend(snap?.documents.orEmpty().map { turnoFrom(it.id, it.data.orEmpty()) }.maxByOrNull { it.aperturaLocal })
            }
        awaitClose { registration.remove() }
    }

    /** Abre un turno con [fondoCent] en la caja del punto [punto]. Sin conexión queda guardado y se sube después. */
    suspend fun abrirTurno(usuario: Usuario, fondoCent: Long, momento: java.time.LocalDateTime, punto: PuntoVenta) {
        val task = turnosRef.document().set(
            mapOf(
                "puntoId" to punto.id,
                "puntoNombre" to punto.nombre,
                "cajeroId" to usuario.uid,
                "cajeroNombre" to usuario.nombreVisible,
                "fondoCent" to fondoCent,
                "estado" to "abierto",
                "apertura" to FieldValue.serverTimestamp(),
                "aperturaLocal" to momento.withNano(0).toString(),
            )
        )
        withTimeoutOrNull(CONFIRMACION_MS) { task.await() }
    }

    /**
     * Ventas del turno (las del propio cajero: las reglas solo le dejan leer las suyas).
     * Incluye las cobradas sin conexión que aún no se suben (vienen de la copia local).
     */
    suspend fun ventasDelTurno(turnoId: String, cajeroId: String): List<VentaGuardada> =
        ventasRef.whereEqualTo("turnoId", turnoId).whereEqualTo("cajeroId", cajeroId).get().await()
            .documents.map { ventaFrom(it.id, it.data.orEmpty()) }

    /** Cierra el turno con el corte: lo contado, lo esperado, la diferencia y el resumen de ventas. */
    suspend fun cerrarTurno(
        turno: Turno,
        corte: CorteCaja.Corte,
        contadoCent: Long,
        conteo: Map<Long, Long>,
        nota: String,
        usuario: Usuario,
        momento: java.time.LocalDateTime,
    ) {
        val task = turnosRef.document(turno.id).update(
            mapOf(
                "estado" to "cerrado",
                "cierre" to FieldValue.serverTimestamp(),
                "cierreLocal" to momento.withNano(0).toString(),
                "cerradoPor" to usuario.uid,
                "contadoCent" to contadoCent,
                "esperadoEfectivoCent" to corte.esperadoEfectivoCent,
                "diferenciaCent" to corte.diferencia(contadoCent),
                "ventas" to corte.toMap(),
                "conteo" to conteo.filterValues { it > 0 }.mapKeys { it.key.toString() },
                "nota" to nota.trim(),
            )
        )
        withTimeoutOrNull(CONFIRMACION_MS) { task.await() }
    }

    /** Últimos turnos de todos los cajeros (admin), del más reciente al más viejo. */
    fun turnos(n: Long = 40): Flow<List<Turno>> = callbackFlow {
        val registration = turnosRef.orderBy("aperturaLocal", Query.Direction.DESCENDING).limit(n)
            .addSnapshotListener { snap, error ->
                MedidorLecturas.contar("tienda", snap)
                if (error != null) {
                    close(error)
                    return@addSnapshotListener
                }
                trySend(snap?.documents.orEmpty().map { turnoFrom(it.id, it.data.orEmpty()) })
            }
        awaitClose { registration.remove() }
    }

    /** Turnos abiertos de todos los cajeros (admin): para pagar un gasto "del cajón" de uno de ellos. */
    fun turnosAbiertos(): Flow<List<Turno>> = callbackFlow {
        val registration = turnosRef.whereEqualTo("estado", "abierto").addSnapshotListener { snap, error ->
            MedidorLecturas.contar("tienda", snap)
            if (error != null) {
                close(error)
                return@addSnapshotListener
            }
            trySend(snap?.documents.orEmpty().map { turnoFrom(it.id, it.data.orEmpty()) }.sortedBy { it.cajeroNombre })
        }
        awaitClose { registration.remove() }
    }

    // ---------- Gastos y sueldos ----------

    /** Registra un gasto. Sin conexión queda guardado y se sube después. */
    suspend fun registrarGasto(g: GastoNuevo) {
        val task = gastosRef.document().set(g.toMap() + ("fecha" to FieldValue.serverTimestamp()))
        withTimeoutOrNull(CONFIRMACION_MS) { task.await() }
    }

    private fun Query.comoGastos(): Flow<List<Gasto>> = callbackFlow {
        val registration = addSnapshotListener { snap, error ->
            MedidorLecturas.contar("tienda", snap)
            if (error != null) {
                close(error)
                return@addSnapshotListener
            }
            trySend(snap?.documents.orEmpty().map { gastoFrom(it.id, it.data.orEmpty()) }.sortedByDescending { it.fechaLocal })
        }
        awaitClose { registration.remove() }
    }

    /** Gastos pagados del cajón en un turno, en vivo. El cajero solo puede leer los de sus turnos. */
    fun salidasDelTurno(turnoId: String, cajeroId: String): Flow<List<Gasto>> =
        gastosRef.whereEqualTo("turnoId", turnoId).whereEqualTo("cajeroId", cajeroId).comoGastos()

    suspend fun leerSalidasDelTurno(turnoId: String, cajeroId: String): List<Gasto> =
        gastosRef.whereEqualTo("turnoId", turnoId).whereEqualTo("cajeroId", cajeroId).get().await()
            .documents.map { gastoFrom(it.id, it.data.orEmpty()) }

    /** Gastos de un mes ("2026-11"), en vivo (admin). */
    fun gastosDelMes(mes: String): Flow<List<Gasto>> = gastosRef.whereEqualTo("mes", mes).comoGastos()

    /** Gastos entre dos días o dos meses (inclusive), para las estadísticas (admin). */
    suspend fun gastosEntre(mensual: Boolean, desde: String, hasta: String): List<Gasto> {
        val campo = if (mensual) "mes" else "dia"
        return gastosRef.whereGreaterThanOrEqualTo(campo, desde).whereLessThanOrEqualTo(campo, hasta).get().await()
            .documents.map { gastoFrom(it.id, it.data.orEmpty()) }
    }

    /** Los gastos no se borran: se cancelan (si se registró mal), igual que las ventas. */
    suspend fun cancelarGasto(g: Gasto, motivo: String, usuario: Usuario) {
        db.runBatch { b ->
            b.update(
                gastosRef.document(g.id),
                mapOf(
                    "estado" to "cancelado", "canceladoPor" to usuario.uid,
                    "canceladoEn" to FieldValue.serverTimestamp(), "motivoCancelacion" to motivo.trim(),
                ),
            )
            Bitacora.en(
                b, db, usuario, AccionBitacora.GastoCancelado,
                "${g.descripcion.ifBlank { g.categoria.label }} por ${dinero(g.montoCent)} (${g.dia}, registró ${g.registradoNombre})" +
                    motivo.trim().takeIf { it.isNotEmpty() }?.let { ". Motivo: $it" }.orEmpty(),
                "pos_gastos/${g.id}",
            )
        }.await()
    }

    fun personal(): Flow<List<Personal>> = callbackFlow {
        val registration = personalRef.addSnapshotListener { snap, error ->
            MedidorLecturas.contar("tienda", snap)
            if (error != null) {
                close(error)
                return@addSnapshotListener
            }
            trySend(snap?.documents.orEmpty().map { personalFrom(it.id, it.data.orEmpty()) }.sortedBy { it.nombre.lowercase() })
        }
        awaitClose { registration.remove() }
    }

    /** [p] con id vacío = persona nueva. */
    suspend fun guardarPersonal(p: Personal) {
        val ref = if (p.id.isEmpty()) personalRef.document() else personalRef.document(p.id)
        ref.set(p.toMap()).await()
    }

    // ---------- Catálogo (admin) ----------

    private fun productoCampos(p: Producto) = mapOf(
        "nombre" to p.nombre.trim(),
        "codigo" to p.codigo.trim(),
        "categoria" to p.categoria.trim().ifBlank { SIN_CATEGORIA },
        "precioCent" to p.precioCent,
        "costoCent" to p.costoCent,
        "stockMinimo" to p.stockMinimo,
        "activo" to p.activo,
        "imagenUrl" to p.imagenUrl.trim(),
        "actualizado" to FieldValue.serverTimestamp(),
    )

    /**
     * Alta de producto con su stock inicial en [punto] (en los demás puntos empieza en 0). Si trae stock, queda
     * en el historial. Una categoría nueva se agrega al catálogo en el mismo batch.
     */
    suspend fun crearProducto(p: Producto, punto: PuntoVenta, usuario: Usuario, categoriaNueva: List<String>? = null) {
        val ref = productosRef.document()
        db.runBatch { b ->
            b.set(ref, productoCampos(p) + mapOf("existencias" to mapOf(punto.id to p.stock), "creado" to FieldValue.serverTimestamp()))
            if (p.stock > 0) {
                b.set(movimientosRef.document(), movimientoCampos(ref.id, p.nombre.trim(), TipoMovimiento.Inicial, p.stock, 0, p.stock, "", usuario, null, punto))
            }
            categoriaNueva?.let { b.set(categoriasRef, mapOf("lista" to FieldValue.arrayUnion(*it.toTypedArray())), SetOptions.merge()) }
        }.await()
    }

    /** Edita los datos del producto. El stock no: ese cambia con ventas y movimientos de inventario. */
    suspend fun guardarProducto(p: Producto, categoriaNueva: List<String>? = null) {
        db.runBatch { b ->
            b.update(productosRef.document(p.id), productoCampos(p))
            categoriaNueva?.let { b.set(categoriasRef, mapOf("lista" to FieldValue.arrayUnion(*it.toTypedArray())), SetOptions.merge()) }
        }.await()
    }

    // ---------- Inventario (admin) ----------

    private fun movimientoCampos(
        productoId: String, nombre: String, tipo: TipoMovimiento, cantidad: Long,
        antes: Long, despues: Long, nota: String, usuario: Usuario, costoCent: Long?, punto: PuntoVenta,
    ) = buildMap {
        put("productoId", productoId); put("nombre", nombre); put("tipo", tipo.value)
        put("puntoId", punto.id); put("puntoNombre", punto.nombre)
        put("cantidad", cantidad); put("stockAntes", antes); put("stockDespues", despues); put("nota", nota)
        costoCent?.let { put("costoCent", it) }
        put("usuarioId", usuario.uid); put("usuarioNombre", usuario.nombreVisible)
        put("fecha", FieldValue.serverTimestamp())
    }

    /**
     * Entrada (compra), merma o ajuste por conteo físico, en una transacción junto con su movimiento.
     * - Entrada: suma [cantidad]; con [costoCent] actualiza el costo del producto.
     * - Merma: resta [cantidad].
     * - Ajuste: deja el stock en [cantidad] (lo que se contó).
     * Todo en el stock de [punto]; se escribe el mapa de existencias completo (y así un producto de antes se migra).
     */
    suspend fun moverInventario(
        productoId: String, punto: PuntoVenta, tipo: TipoMovimiento, cantidad: Long, nota: String, usuario: Usuario, costoCent: Long? = null,
    ) {
        val ref = productosRef.document(productoId)
        db.runTransaction { tx ->
            val snap = tx.get(ref)
            if (!snap.exists()) error("El producto ya no existe")
            val p = productoFrom(snap.id, snap.data.orEmpty())
            val antes = Existencias.en(p, punto.id)
            val delta = Existencias.delta(tipo, cantidad, antes)
            if (delta == 0L) error("El stock ya es $antes; no hay nada que ajustar")
            val cambios = mutableMapOf<String, Any>("existencias" to Existencias.con(p, punto.id, delta), "actualizado" to FieldValue.serverTimestamp())
            if (tipo == TipoMovimiento.Entrada && costoCent != null) cambios["costoCent"] = costoCent
            tx.update(ref, cambios)
            tx.set(movimientosRef.document(), movimientoCampos(productoId, p.nombre, tipo, delta, antes, antes + delta, nota, usuario, costoCent, punto))
            // Las entradas (compras) son normales; mermas y ajustes son lo que conviene revisar
            if (tipo == TipoMovimiento.Merma || tipo == TipoMovimiento.Ajuste) {
                Bitacora.en(
                    tx, db, usuario, AccionBitacora.Inventario,
                    "${tipo.label} de ${p.nombre} en ${punto.nombre}: $antes → ${antes + delta}" + nota.trim().takeIf { it.isNotEmpty() }?.let { ". $it" }.orEmpty(),
                    "pos_productos/$productoId",
                )
            }
        }.await()
    }

    /**
     * Traspaso de [cantidad] piezas de [origen] a [destino], en una transacción: baja en uno, sube en el otro y
     * deja dos movimientos (salida y entrada). No deja pasar más de lo que hay en el origen.
     */
    suspend fun traspasar(productoId: String, origen: PuntoVenta, destino: PuntoVenta, cantidad: Long, nota: String, usuario: Usuario) {
        val ref = productosRef.document(productoId)
        db.runTransaction { tx ->
            val snap = tx.get(ref)
            if (!snap.exists()) error("El producto ya no existe")
            val p = productoFrom(snap.id, snap.data.orEmpty())
            val enOrigen = Existencias.en(p, origen.id)
            Existencias.errorTraspaso(origen.id, destino.id, cantidad, enOrigen, origen.nombre)?.let { error(it) }
            val enDestino = Existencias.en(p, destino.id)
            val existencias = Existencias.de(p) + mapOf(origen.id to enOrigen - cantidad, destino.id to enDestino + cantidad)
            tx.update(ref, mapOf("existencias" to existencias, "actualizado" to FieldValue.serverTimestamp()))
            val texto = nota.trim().ifEmpty { "${origen.nombre} → ${destino.nombre}" }
            tx.set(movimientosRef.document(), movimientoCampos(productoId, p.nombre, TipoMovimiento.TraspasoSalida, -cantidad, enOrigen, enOrigen - cantidad, texto, usuario, null, origen))
            tx.set(movimientosRef.document(), movimientoCampos(productoId, p.nombre, TipoMovimiento.TraspasoEntrada, cantidad, enDestino, enDestino + cantidad, texto, usuario, null, destino))
        }.await()
    }

    fun movimientos(n: Long = 40): Flow<List<Movimiento>> = callbackFlow {
        val registration = movimientosRef.orderBy("fecha", Query.Direction.DESCENDING).limit(n)
            .addSnapshotListener { snap, error ->
                MedidorLecturas.contar("tienda", snap)
                if (error != null) {
                    close(error)
                    return@addSnapshotListener
                }
                trySend(snap?.documents.orEmpty().map { movimientoFrom(it.id, it.data.orEmpty()) })
            }
        awaitClose { registration.remove() }
    }

    // ---------- Ventas (admin) ----------

    data class PaginaVentas(val ventas: List<VentaGuardada>, val ultimo: DocumentSnapshot?, val hayMas: Boolean)

    /** Ventas de un día, de la más reciente a la más antigua, de [n] en [n]. */
    suspend fun ventasDelDia(dia: String, despuesDe: DocumentSnapshot? = null, n: Long = 40): PaginaVentas {
        var q = ventasRef.whereEqualTo("dia", dia).orderBy("fecha", Query.Direction.DESCENDING)
        if (despuesDe != null) q = q.startAfter(despuesDe)
        val snap = q.limit(n).get().await()
        return PaginaVentas(
            ventas = snap.documents.map { ventaFrom(it.id, it.data.orEmpty()) },
            ultimo = snap.documents.lastOrNull(),
            hayMas = snap.size().toLong() == n,
        )
    }

    /**
     * Cancela una venta en una transacción: la marca como cancelada (no se borra), resta de los resúmenes
     * de su día y su mes exactamente lo que sumó, cuenta la cancelación y regresa el stock.
     */
    suspend fun cancelarVenta(ventaId: String, motivo: String, usuario: Usuario) {
        val ref = ventasRef.document(ventaId)
        db.runTransaction { tx ->
            val snap = tx.get(ref)
            if (!snap.exists()) error("La venta no existe")
            val v = ventaFrom(snap.id, snap.data.orEmpty())
            if (v.cancelada) error("Esta venta ya estaba cancelada")
            // Las lecturas van antes que las escrituras: los productos, para regresar el stock a su punto
            val piezas = v.items.groupBy { it.productoId }.mapValues { (_, l) -> l.sumOf { it.cantidad } }
            val prods = piezas.keys.map { tx.get(productosRef.document(it)) }.filter { it.exists() }

            tx.update(
                ref,
                mapOf(
                    "estado" to "cancelada", "canceladaPor" to usuario.uid,
                    "canceladaEn" to FieldValue.serverTimestamp(), "motivoCancelacion" to motivo.trim(),
                ),
            )
            val cancelacion = ResumenPos.cancelacion(v)
            tx.set(resumenDiarioRef(v.dia), incrementos(ResumenPos.diario(v, -1) + cancelacion), SetOptions.merge())
            tx.set(resumenMensualRef(v.mes), incrementos(ResumenPos.mensual(v, -1) + cancelacion), SetOptions.merge())
            val punto = v.puntoId ?: PuntosVenta.PRINCIPAL
            prods.forEach { ps ->
                val n = piezas[ps.id] ?: 0L
                val p = productoFrom(ps.id, ps.data.orEmpty())
                tx.update(ps.reference, "existencias", Existencias.con(p, punto, n), "vendidos", FieldValue.increment(-n))
            }
            Bitacora.en(
                tx, db, usuario, AccionBitacora.VentaCancelada,
                (if (v.esCortesia) "Cortesía ${v.id.take(8)} de ${v.cajeroNombre} (autorizó ${v.autorizoNombre}, costo ${dinero(v.costoCent)})"
                else "Ticket ${v.id.take(8)} de ${v.cajeroNombre} por ${dinero(v.totalCent)}") + " (${v.dia} ${v.horaTexto})" +
                    motivo.trim().takeIf { it.isNotEmpty() }?.let { ". Motivo: $it" }.orEmpty(),
                "pos_ventas/${v.id}",
            )
        }.await()
    }

    // ---------- PIN de cortesías (`pos_pines/{uid}`) ----------
    // Cada admin crea su PIN en Cuenta; la caja lo pide para dar una cortesía. Igual que la web (escucharPines, guardarPin, quitarPin).

    /** PIN de los admins (solo su hash), en vivo; sin permiso la lista queda vacía. Sin conexión sale de la copia local. */
    fun pines(): Flow<List<PinAdmin>> = callbackFlow {
        val registration = pinesRef.addSnapshotListener { snap, error ->
            MedidorLecturas.contar("tienda", snap)
            if (error != null) {
                trySend(emptyList())
                return@addSnapshotListener
            }
            trySend(snap?.documents.orEmpty().map { pinAdminFrom(it.id, it.data.orEmpty()) })
        }
        awaitClose { registration.remove() }
    }

    /** Guarda el PIN de [usuario] (admin) con su hash. Queda en la bitácora. */
    suspend fun guardarPin(usuario: Usuario, pin: String, nuevo: Boolean) {
        val b = db.batch()
        b.set(pinesRef.document(usuario.uid), PinCortesia.datos(pin, usuario.nombreVisible) + ("actualizado" to FieldValue.serverTimestamp()))
        Bitacora.en(b, db, usuario, AccionBitacora.PinCortesia, if (nuevo) "Creó su PIN de cortesías" else "Cambió su PIN de cortesías", "pos_pines/${usuario.uid}")
        b.commit().await()
    }

    /** Quita el PIN de un admin (el propio, o el de otro que lo olvidó). Queda en la bitácora. */
    suspend fun quitarPin(pin: PinAdmin, usuario: Usuario) {
        val b = db.batch()
        b.delete(pinesRef.document(pin.uid))
        Bitacora.en(
            b, db, usuario, AccionBitacora.PinCortesia,
            if (pin.uid == usuario.uid) "Quitó su PIN de cortesías" else "Quitó el PIN de cortesías de ${pin.nombre}", "pos_pines/${pin.uid}",
        )
        b.commit().await()
    }

    // ---------- Resúmenes (estadísticas) ----------

    /** Un resumen leído: id ("2026-11-06" o "2026-11") y sus datos. */
    data class Resumen(val id: String, val datos: Map<String, Any?>)

    /** Resúmenes de [desde] a [hasta]. Un día o un mes = 1 lectura; una semana = 7; un año = 12. */
    suspend fun leerResumenes(mensual: Boolean, desde: String, hasta: String): List<Resumen> {
        val col = db.collection(if (mensual) "pos_resumen_mensual" else "pos_resumen_diario")
        if (desde == hasta) {
            val s = col.document(desde).get().await()
            return listOfNotNull(s.data?.let { Resumen(s.id, it) })
        }
        val snap = col.whereGreaterThanOrEqualTo(FieldPath.documentId(), desde)
            .whereLessThanOrEqualTo(FieldPath.documentId(), hasta).get().await()
        return snap.documents.map { Resumen(it.id, it.data.orEmpty()) }
    }

    companion object {
        /** Cuánto se espera al servidor antes de dar la venta por "guardada sin conexión". */
        private const val CONFIRMACION_MS = 4_000L

        val instance: PosRepository by lazy { PosRepository() }

        /** Cambia los números por `FieldValue.increment` (también dentro de mapas); los textos se quedan igual. */
        fun incrementos(m: Map<String, Any>): Map<String, Any> = m.mapValues { (_, v) ->
            when (v) {
                is Map<*, *> -> @Suppress("UNCHECKED_CAST") incrementos(v as Map<String, Any>)
                is Long -> FieldValue.increment(v)
                is Int -> FieldValue.increment(v.toLong())
                else -> v
            }
        }
    }
}
