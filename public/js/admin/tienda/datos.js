// Tienda (punto de venta): lecturas y escrituras de Firebase de las páginas pos/tienda/*.
// Colecciones y formato en POS.md (raíz del repo).
import { db, bitacora, conMotivo, conId } from '../comun/firebase.js';
import {
    collection, doc, query, where, orderBy, limit, startAfter, documentId, runTransaction, writeBatch, updateDoc, setDoc, increment, serverTimestamp, arrayUnion, arrayRemove,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
// Lecturas medidas por módulo (?medir → lecturasPanel() en la consola)
import { onSnapshot, getDoc, getDocs } from '../comun/lecturas.js';
import { conConfirmacion } from '../comun/conexion.js';
import { deltasVenta, deltasCancelacion, esCortesia, METODO_CORTESIA, importeItem } from './resumen.js';
import { promocionDe, detalleDescuento } from './promociones-calc.js';
import { cortesiasDelTurno, detalleCortesia } from './cortesias-calc.js';
import { totalCompra, estadoConPagado, pagosDelCajon } from './compras-calc.js';
import {
    PUNTO_PRINCIPAL, NOMBRE_PRINCIPAL, CATEGORIAS_BASE, esDeAntes, existencia, existenciasCon, cambiosVenta, deltaMovimiento, errorTraspaso,
} from './puntos-calc.js';

const productosRef = collection(db, 'pos_productos');
const ventasRef = collection(db, 'pos_ventas');
const movimientosRef = collection(db, 'pos_movimientos');
const turnosRef = collection(db, 'pos_turnos');
const gastosRef = collection(db, 'pos_gastos');
const personalRef = collection(db, 'pos_personal');
const proveedoresRef = collection(db, 'pos_proveedores');
const comprasRef = collection(db, 'pos_compras');
const pagosProvRef = collection(db, 'pos_pagos_proveedor');
const puntosRef = collection(db, 'pos_puntos');
const categoriasRef = doc(db, 'pos_config', 'categorias');
const promocionesRef = doc(db, 'pos_config', 'promociones');
const pinesRef = collection(db, 'pos_pines');
const dineroTxt = (c) => '$' + (c / 100).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const resumenRef = (tipo, id) => doc(db, tipo === 'diario' ? 'pos_resumen_diario' : 'pos_resumen_mensual', id);

// ---------- Catálogo ----------

/** Todos los productos (también los inactivos), en vivo. */
export function escucharProductos(cb, onError) {
    return onSnapshot(productosRef, (snap) => {
        cb(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, onError);
}

/**
 * Alta de producto con su stock inicial en [punto] ({ id, nombre }; en los demás puntos empieza en 0). Si trae
 * stock, queda en el historial. [categoriaNueva]: categorías a agregar al catálogo en el mismo batch (o null).
 */
export async function crearProducto(datos, punto, usuario, categoriaNueva = null) {
    const { stock = 0, ...resto } = datos;
    const ref = doc(productosRef);
    const batch = writeBatch(db);
    batch.set(ref, { ...resto, existencias: { [punto.id]: stock }, creado: serverTimestamp(), actualizado: serverTimestamp() });
    if (stock) batch.set(doc(movimientosRef), movimiento(ref.id, datos.nombre, 'inicial', stock, 0, stock, '', usuario, null, punto));
    if (categoriaNueva) batch.set(categoriasRef, { lista: arrayUnion(...categoriaNueva) }, { merge: true });
    await batch.commit();
    return ref.id;
}

/** Edita los datos del producto (no el stock: ese cambia con ventas y movimientos de inventario). */
export async function guardarProducto(id, datos, categoriaNueva = null) {
    const { stock, existencias, ...resto } = datos;
    const batch = writeBatch(db);
    batch.update(doc(productosRef, id), { ...resto, actualizado: serverTimestamp() });
    if (categoriaNueva) batch.set(categoriasRef, { lista: arrayUnion(...categoriaNueva) }, { merge: true });
    await batch.commit();
}

// ---------- Puntos de venta y categorías ----------
// Igual que PosRepository.kt (puntos, guardarPunto, categorias, migrarExistencias). Ver POS.md → «Puntos de venta».

/** Puntos de venta guardados (también los inactivos), en vivo. Sin permiso, la lista queda vacía (el principal es virtual). */
export function escucharPuntos(cb) {
    return onSnapshot(puntosRef, (snap) => cb(conId(snap)), () => cb([]));
}

/** Alta o cambio de un punto de venta ([p] sin id = nuevo). No se borran: se desactivan. */
export async function guardarPunto(p) {
    await setDoc(p.id ? doc(puntosRef, p.id) : doc(puntosRef), { nombre: p.nombre.trim(), activo: p.activo !== false, actualizado: serverTimestamp() }, { merge: true });
}

/** Catálogo de categorías guardado, en vivo; null si aún no existe (se usan las base). */
export function escucharCategorias(cb, onError) {
    return onSnapshot(categoriasRef, (s) => cb(s.exists() ? (s.get('lista') || []).filter(x => typeof x === 'string') : null), onError);
}

/** Agrega [categoria]; si la lista aún no existe, nace con las categorías base. */
export async function agregarCategoria(guardadas, categoria) {
    await setDoc(categoriasRef, { lista: arrayUnion(...(guardadas == null ? CATEGORIAS_BASE : []), categoria) }, { merge: true });
}

/** Quita [categoria] del catálogo (solo las que ningún producto usa). */
export async function quitarCategoria(guardadas, categoria) {
    if (guardadas == null) await setDoc(categoriasRef, { lista: CATEGORIAS_BASE.filter(c => c !== categoria) });
    else await updateDoc(categoriasRef, { lista: arrayRemove(categoria) });
}

// ---------- Promociones (`pos_config/promociones`) ----------
// Un solo documento con toda la lista: la caja las lee con 1 lectura. Igual que PosRepository.kt (promociones, guardarPromociones).

/** Promociones guardadas (también las apagadas), en vivo. Sin permiso, la lista queda vacía: la caja cobra a precio de lista. */
export function escucharPromociones(cb) {
    return onSnapshot(promocionesRef, (s) => cb((s.exists() ? s.get('lista') || [] : []).map(promocionDe)), () => cb([]));
}

/** Guarda la lista completa (admin). [detalle]: lo que cambió, para la bitácora. */
export async function guardarPromociones(lista, detalle, usuario) {
    const b = writeBatch(db);
    b.set(promocionesRef, { lista });
    bitacora(b, usuario, 'promocion', detalle, 'pos_config/promociones');
    await b.commit();
}

/**
 * Pasa los productos de antes de los puntos (solo `stock`) a `existencias.principal`, en transacciones para no
 * pisar una venta que entre al mismo tiempo. Lo hace el admin una vez.
 */
export async function migrarExistencias(productos) {
    const ids = productos.filter(esDeAntes).map(p => p.id);
    for (let i = 0; i < ids.length; i += 100) {
        const grupo = ids.slice(i, i + 100);
        await runTransaction(db, async (tx) => {
            const snaps = [];
            for (const id of grupo) snaps.push(await tx.get(doc(productosRef, id)));
            for (const s of snaps) if (s.exists() && s.get('existencias') == null) tx.update(s.ref, { existencias: { [PUNTO_PRINCIPAL]: s.get('stock') || 0 } });
        });
    }
}

// ---------- Inventario ----------

function movimiento(productoId, nombre, tipo, cantidad, stockAntes, stockDespues, nota, usuario, costoCent, punto) {
    return {
        productoId, nombre, tipo, cantidad, stockAntes, stockDespues, nota: nota || '',
        puntoId: punto?.id || PUNTO_PRINCIPAL, puntoNombre: punto?.nombre || NOMBRE_PRINCIPAL,
        ...(costoCent != null ? { costoCent } : {}),
        usuarioId: usuario.uid, usuarioNombre: usuario.nombre, fecha: serverTimestamp(),
    };
}

/**
 * Entrada (compra), merma o ajuste por conteo físico en el stock de [punto] ({ id, nombre }), en una
 * transacción con su movimiento. Escribe el mapa de existencias completo (así un producto de antes se migra).
 * - entrada: suma [cantidad]; si trae [costoCent], actualiza el costo del producto
 * - merma: resta [cantidad]
 * - ajuste: deja el stock en [cantidad] (lo que se contó)
 */
export async function moverInventario(productoId, punto, tipo, cantidad, nota, usuario, costoCent = null) {
    const ref = doc(productosRef, productoId);
    await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new Error('El producto ya no existe');
        const p = snap.data();
        const antes = existencia(p, punto.id);
        const delta = deltaMovimiento(tipo, cantidad, antes);
        if (delta === 0) throw new Error('El stock ya es ' + antes + '; no hay nada que ajustar');
        const cambios = { existencias: existenciasCon(p, punto.id, delta), actualizado: serverTimestamp() };
        if (tipo === 'entrada' && costoCent != null) cambios.costoCent = costoCent;
        tx.update(ref, cambios);
        tx.set(doc(movimientosRef), movimiento(productoId, p.nombre, tipo, delta, antes, antes + delta, nota, usuario, costoCent, punto));
        // Mermas y ajustes quedan en la bitácora (las entradas son compras normales)
        if (tipo === 'merma' || tipo === 'ajuste') {
            const etiqueta = tipo === 'merma' ? 'Merma' : 'Ajuste';
            bitacora(tx, usuario, 'inventario', `${etiqueta} de ${p.nombre} en ${punto.nombre}: ${antes} → ${antes + delta}${(nota || '').trim() ? '. ' + nota.trim() : ''}`, 'pos_productos/' + productoId);
        }
    });
}

/**
 * Traspaso de [cantidad] piezas de [origen] a [destino] ({ id, nombre }), en una transacción: baja en uno, sube
 * en el otro y deja dos movimientos. No deja pasar más de lo que hay en el origen.
 */
export async function traspasar(productoId, origen, destino, cantidad, nota, usuario) {
    const ref = doc(productosRef, productoId);
    await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new Error('El producto ya no existe');
        const p = snap.data();
        const enOrigen = existencia(p, origen.id), enDestino = existencia(p, destino.id);
        const error = errorTraspaso({ origen: origen.id, destino: destino.id, cantidad, disponible: enOrigen, nombreOrigen: origen.nombre });
        if (error) throw new Error(error);
        const existencias = { ...existenciasCon(p, origen.id, -cantidad), [destino.id]: enDestino + cantidad };
        tx.update(ref, { existencias, actualizado: serverTimestamp() });
        const texto = (nota || '').trim() || `${origen.nombre} → ${destino.nombre}`;
        tx.set(doc(movimientosRef), movimiento(productoId, p.nombre, 'traspaso_salida', -cantidad, enOrigen, enOrigen - cantidad, texto, usuario, null, origen));
        tx.set(doc(movimientosRef), movimiento(productoId, p.nombre, 'traspaso_entrada', cantidad, enDestino, enDestino + cantidad, texto, usuario, null, destino));
    });
}

export function escucharMovimientos(cb, onError, n = 40) {
    return onSnapshot(query(movimientosRef, orderBy('fecha', 'desc'), limit(n)),
        (snap) => cb(snap.docs.map(d => ({ id: d.id, ...d.data() }))), onError);
}

// ---------- Ventas ----------

/** Ventas de un día, de la más reciente a la más antigua, de [n] en [n]. */
export async function ventasDelDia(dia, despuesDe = null, n = 40) {
    const partes = [ventasRef, where('dia', '==', dia), orderBy('fecha', 'desc')];
    if (despuesDe) partes.push(startAfter(despuesDe));
    partes.push(limit(n));
    const snap = await getDocs(query(...partes));
    return { ventas: snap.docs.map(d => ({ id: d.id, ...d.data() })), ultimo: snap.docs.at(-1) ?? null, hayMas: snap.size === n };
}

/**
 * Cancela una venta: la marca como cancelada (no se borra), resta lo que sumó a los resúmenes de su
 * día y su mes, cuenta la cancelación y regresa el stock. Todo en una transacción; si ya estaba
 * cancelada no hace nada.
 */
export async function cancelarVenta(ventaId, motivo, usuario) {
    const ref = doc(ventasRef, ventaId);
    await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new Error('La venta no existe');
        const v = snap.data();
        if (v.estado !== 'ok') throw new Error('Esta venta ya estaba cancelada');
        // Las lecturas van antes que las escrituras: los productos, para regresar el stock a su punto
        const porProducto = {};
        for (const it of v.items) porProducto[it.productoId] = (porProducto[it.productoId] || 0) + it.cantidad;
        const prods = [];
        for (const id of Object.keys(porProducto)) prods.push(await tx.get(doc(productosRef, id)));

        tx.update(ref, { estado: 'cancelada', canceladaPor: usuario.uid, canceladaEn: serverTimestamp(), motivoCancelacion: motivo || '' });
        const cancelacion = deltasCancelacion(v);
        tx.set(resumenRef('diario', v.dia), incrementos({ ...deltasVenta(v, -1, false), ...cancelacion }), { merge: true });
        tx.set(resumenRef('mensual', v.mes), incrementos({ ...deltasVenta(v, -1, true), ...cancelacion }), { merge: true });
        const punto = v.puntoId || PUNTO_PRINCIPAL;
        for (const ps of prods.filter(x => x.exists())) {
            const cant = porProducto[ps.id];
            tx.update(ps.ref, { existencias: existenciasCon(ps.data(), punto, cant), vendidos: increment(-cant) });
        }
        const hora = (v.fechaLocal || '').slice(11, 16);
        const que = esCortesia(v) ? `Cortesía ${ventaId.slice(0, 8)} de ${v.cajeroNombre} (autorizó ${v.autorizoNombre}, costo ${dineroTxt(v.costoCent)})`
            : `Ticket ${ventaId.slice(0, 8)} de ${v.cajeroNombre} por ${dineroTxt(v.totalCent)}`;
        bitacora(tx, usuario, 'venta_cancelada', `${que} (${v.dia} ${hora})${conMotivo(motivo)}`, 'pos_ventas/' + ventaId);
    });
}

/** Números → increment() (también dentro de objetos); los textos se quedan igual. */
function incrementos(o) {
    const r = {};
    for (const [k, v] of Object.entries(o)) {
        r[k] = typeof v === 'number' ? increment(v) : v && typeof v === 'object' ? incrementos(v) : v;
    }
    return r;
}

// ---------- Resúmenes (estadísticas) ----------

/**
 * Resúmenes de [desde] a [hasta] (ids "2026-11-06" o "2026-11"), en orden.
 * Un día o un mes = 1 lectura; una semana = 7; un año = 12.
 */
export async function leerResumenes(tipo, desde, hasta) {
    if (desde === hasta) {
        const s = await getDoc(resumenRef(tipo, desde));
        return s.exists() ? [{ id: s.id, ...s.data() }] : [];
    }
    const col = collection(db, tipo === 'diario' ? 'pos_resumen_diario' : 'pos_resumen_mensual');
    const snap = await getDocs(query(col, where(documentId(), '>=', desde), where(documentId(), '<=', hasta)));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

// ---------- Turnos y cortes de caja ----------
// Los abre y cierra el cajero en la Caja. Aquí se consultan. Ver POS.md.

/** Últimos [n] turnos de todos los cajeros, del más reciente al más viejo. */
export function escucharTurnos(cb, onError, n = 60) {
    return onSnapshot(query(turnosRef, orderBy('aperturaLocal', 'desc'), limit(n)), (snap) => cb(conId(snap)), onError);
}

/** Turnos abiertos (para pagar un gasto "del cajón" de uno de ellos). */
export function escucharTurnosAbiertos(cb, onError) {
    return onSnapshot(query(turnosRef, where('estado', '==', 'abierto')), (snap) => cb(conId(snap)), onError);
}

// ---------- Gastos y sueldos ----------

/** Gastos de un mes ("2026-11"), en vivo, del más reciente al más viejo. */
export function escucharGastosMes(mes, cb, onError) {
    return onSnapshot(query(gastosRef, where('mes', '==', mes)),
        (snap) => cb(conId(snap).sort((a, b) => (b.fechaLocal || '').localeCompare(a.fechaLocal || ''))), onError);
}

/** Gastos entre dos días ("2026-11-02") o dos meses ("2026-11"), para las estadísticas. */
export async function gastosEntre(mensual, desde, hasta) {
    const campo = mensual ? 'mes' : 'dia';
    return conId(await getDocs(query(gastosRef, where(campo, '>=', desde), where(campo, '<=', hasta))));
}

/**
 * Registra un gasto. [g]: { dia, montoCent, categoria, descripcion, pago, turno?, persona?, periodo? }.
 * Si se pagó del cajón, va ligado al turno abierto y a su cajero (así se resta en su corte).
 */
export async function registrarGasto(g, usuario, alRechazar = () => {}) {
    const ahora = new Date();
    const local = new Date(ahora.getTime() - ahora.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
    const datos = {
        fecha: serverTimestamp(), fechaLocal: local, dia: g.dia, mes: g.dia.slice(0, 7),
        montoCent: g.montoCent, categoria: g.categoria, descripcion: (g.descripcion || '').trim(), pago: g.pago,
        registradoPor: usuario.uid, registradoNombre: usuario.nombre, estado: 'ok',
    };
    if (g.pago === 'caja') { datos.turnoId = g.turno.id; datos.cajeroId = g.turno.cajeroId; }
    if (g.persona) { datos.personalId = g.persona.id; datos.personalNombre = g.persona.nombre; }
    if (g.periodo?.trim()) datos.periodo = g.periodo.trim();
    if (g.rfc) datos.rfc = g.rfc;
    if (g.folioFiscal) datos.folioFiscal = g.folioFiscal;
    return conConfirmacion(setDoc(doc(gastosRef), datos), { alRechazar });
}

/** Los gastos no se borran: se cancelan y dejan de contar (queda en la bitácora). [g]: el gasto con su id. */
export async function cancelarGasto(g, motivo, usuario) {
    const batch = writeBatch(db);
    batch.update(doc(gastosRef, g.id), {
        estado: 'cancelado', canceladoPor: usuario.uid, canceladoEn: serverTimestamp(), motivoCancelacion: (motivo || '').trim(),
    });
    bitacora(batch, usuario, 'gasto_cancelado',
        `${g.descripcion || g.categoria} por ${dineroTxt(g.montoCent)} (${g.dia}, registró ${g.registradoNombre || '—'})${conMotivo(motivo)}`, 'pos_gastos/' + g.id);
    await batch.commit();
}

export function escucharPersonal(cb, onError) {
    return onSnapshot(personalRef, (snap) => cb(conId(snap).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))), onError);
}

/** [p] sin id = persona nueva. */
export async function guardarPersonal(p) {
    const { id, ...datos } = p;
    await setDoc(id ? doc(personalRef, id) : doc(personalRef), datos);
}

// ---------- Caja (cobrar, turnos y corte) ----------
// Igual que registrarVenta, abrirTurno y cerrarTurno de PosRepository.kt y CorteCaja (Pos.kt).

const ahoraLocalTxt = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19);

/**
 * Registra la venta en un solo batch (todo o nada): el ticket, lo que suma a los resúmenes del día y
 * del mes (con `ultimaVenta`, que exigen las reglas) y el stock del punto y `vendidos` de cada producto.
 * [items]: [{ productoId, nombre, categoria, cantidad, precioCent, costoCent, descuentoCent?, promoCent?, promo? }] (itemsDeCuenta).
 * [productos]: { id: producto } del carrito (con sus existencias); [punto]: { id, nombre } del turno.
 * [cortesia]: { autorizoId, autorizoNombre, motivo } si el producto sale sin cobrarse con el PIN de un admin:
 * total $0, baja el stock igual y queda en la bitácora. [descuento]: { tipo, valor, cent, autorizoId, autorizoNombre, motivo }
 * si un admin autorizó un descuento con su PIN (ya repartido en los items). Igual que PosRepository.registrarVenta en la app.
 */
export async function registrarVenta({ items, metodo, pagoConCent, turnoId, punto, productos, cortesia = null, descuento = null }, usuario, alRechazar = () => {}) {
    const ahora = new Date(), local = ahoraLocalTxt(ahora), dia = local.slice(0, 10);
    const totalCent = cortesia ? 0 : items.reduce((t, i) => t + importeItem(i), 0);
    const autoriza = cortesia || descuento;
    const v = {
        fechaLocal: local, dia, mes: dia.slice(0, 7), hora: ahora.getHours(), diaSemana: ahora.getDay(), items, totalCent,
        costoCent: items.reduce((t, i) => t + i.cantidad * (i.costoCent || 0), 0), unidades: items.reduce((t, i) => t + i.cantidad, 0),
        metodo: cortesia ? METODO_CORTESIA : metodo, cajeroId: usuario.uid, cajeroNombre: usuario.nombre, estado: 'ok', turnoId, puntoId: punto.id, puntoNombre: punto.nombre,
        ...(!cortesia && metodo === 'efectivo' && pagoConCent != null ? { pagoConCent, cambioCent: Math.max(0, pagoConCent - totalCent) } : {}),
        ...(autoriza ? { autorizoId: autoriza.autorizoId, autorizoNombre: autoriza.autorizoNombre, motivo: (autoriza.motivo || '').trim() } : {}),
        ...(descuento ? { descuentoManualCent: descuento.cent } : {}),
    };
    const ref = doc(ventasRef), b = writeBatch(db);
    if (cortesia) bitacora(b, usuario, 'cortesia', detalleCortesia(items, v.costoCent, cortesia.autorizoNombre, cortesia.motivo, dineroTxt), 'pos_ventas/' + ref.id);
    if (descuento) bitacora(b, usuario, 'descuento', detalleDescuento(descuento.cent, descuento, totalCent + descuento.cent, descuento.autorizoNombre, descuento.motivo, dineroTxt), 'pos_ventas/' + ref.id);
    b.set(ref, { ...v, fecha: serverTimestamp() });
    b.set(resumenRef('diario', v.dia), { ...incrementos(deltasVenta(v, 1, false)), ultimaVenta: ref.id }, { merge: true });
    b.set(resumenRef('mensual', v.mes), { ...incrementos(deltasVenta(v, 1, true)), ultimaVenta: ref.id }, { merge: true });
    const piezas = {};
    for (const i of items) piezas[i.productoId] = (piezas[i.productoId] || 0) + i.cantidad;
    for (const [id, n] of Object.entries(piezas)) {
        // `puntoUltimaVenta` les dice a las reglas de qué punto bajó el stock (y `vendidos` debe subir lo mismo)
        const c = cambiosVenta(productos[id] || { existencias: {} }, punto.id, n);
        const incs = Object.fromEntries(Object.entries(c.incrementos).map(([k, x]) => [k, increment(x)]));
        b.update(doc(productosRef, id), { ...c.campos, ...incs, vendidos: increment(n), puntoUltimaVenta: punto.id });
    }
    // Sin conexión no se espera al servidor: queda en el navegador y se sube sola (igual que la app)
    const confirmada = await conConfirmacion(b.commit(), { alRechazar });
    return { id: ref.id, ...v, confirmada };
}

/** Llena `vendidos` la primera vez con las piezas de los últimos 3 resúmenes mensuales (solo admin). */
export async function inicializarVendidos(productos) {
    const hoy = new Date(), unidades = {};
    for (let i = 0; i < 3; i++) {
        const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
        const id = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        try {
            const s = await getDoc(resumenRef('mensual', id));
            for (const [pid, p] of Object.entries(s.get('productos') || {})) if (p?.unidades > 0) unidades[pid] = (unidades[pid] || 0) + p.unidades;
        } catch { /* sin resumen */ }
    }
    for (let i = 0; i < productos.length; i += 450) {
        const b = writeBatch(db);
        productos.slice(i, i + 450).forEach(p => b.update(doc(productosRef, p.id), { vendidos: increment(unidades[p.id] || 0) }));
        await b.commit();
    }
}

/** Turno abierto de [uid] (el más reciente si hubiera dos), en vivo. */
export function escucharMiTurno(uid, cb, onError) {
    return onSnapshot(query(turnosRef, where('cajeroId', '==', uid), where('estado', '==', 'abierto')),
        (s) => cb(conId(s).sort((a, b) => (b.aperturaLocal || '').localeCompare(a.aperturaLocal || ''))[0] || null), onError);
}

/** Abre el turno de [usuario] en la caja del punto [punto] ({ id, nombre }). */
/** Abre un turno. Sin conexión queda guardado en el navegador y se sube después (regresa false). */
export const abrirTurno = (usuario, fondoCent, punto, alRechazar = () => {}) => conConfirmacion(setDoc(doc(turnosRef), {
    puntoId: punto.id, puntoNombre: punto.nombre, cajeroId: usuario.uid, cajeroNombre: usuario.nombre, fondoCent, estado: 'abierto', apertura: serverTimestamp(), aperturaLocal: ahoraLocalTxt(),
}), { alRechazar });

/** Salidas del cajón de un turno, en vivo (se restan en el corte). */
export const escucharSalidas = (turnoId, uid, cb) =>
    onSnapshot(query(gastosRef, where('turnoId', '==', turnoId), where('cajeroId', '==', uid)), (s) => cb(conId(s)), () => {});

/** Corte del turno: ventas, salidas, cobros y pagos a proveedores del cajón (igual que CorteCaja.calcular). */
export async function calcularCorte(turno, uid) {
    const [ventas, salidas, cobros, pagosProv] = await Promise.all([
        getDocs(query(ventasRef, where('turnoId', '==', turno.id), where('cajeroId', '==', uid))),
        getDocs(query(gastosRef, where('turnoId', '==', turno.id), where('cajeroId', '==', uid))),
        getDocs(query(collection(db, 'cobros'), where('turnoId', '==', turno.id), where('cajeroId', '==', uid))),
        getDocs(query(pagosProvRef, where('turnoId', '==', turno.id), where('cajeroId', '==', uid))),
    ]).then(r => r.map(conId));
    const prov = pagosDelCajon(pagosProv);
    // Las cortesías no son ventas: no suman tickets ni efectivo, se informan aparte
    const ok = ventas.filter(v => v.estado === 'ok' && !esCortesia(v)), canc = ventas.filter(v => v.estado !== 'ok' && !esCortesia(v));
    const sal = salidas.filter(g => g.estado === 'ok' && g.pago === 'caja'), cob = cobros.filter(c => c.estado === 'ok');
    const por = (m) => ok.filter(v => v.metodo === m).reduce((t, v) => t + v.totalCent, 0);
    const sum = (l, k) => l.reduce((t, x) => t + (x[k] || 0), 0);
    const c = {
        tickets: ok.length, ventasCent: sum(ok, 'totalCent'), efectivoCent: por('efectivo'), tarjetaCent: por('tarjeta'), transferenciaCent: por('transferencia'),
        canceladas: canc.length, canceladasCent: sum(canc, 'totalCent'), salidas: sal.length, salidasCent: sum(sal, 'montoCent'),
        cobros: cob.length, cobrosCent: sum(cob, 'montoCent'), cobrosEfectivoCent: sum(cob.filter(x => x.metodo === 'efectivo'), 'montoCent'),
        pagosProveedor: prov.length, pagosProveedorCent: sum(prov, 'montoCent'),
        ...cortesiasDelTurno(ventas),
    };
    return { ...c, fondoCent: turno.fondoCent, esperadoEfectivoCent: turno.fondoCent + c.efectivoCent + c.cobrosEfectivoCent - c.salidasCent - c.pagosProveedorCent };
}

/** Billetes y monedas de México, en centavos. */
export const DENOMINACIONES = [100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50];

export async function cerrarTurno(turno, corte, contadoCent, conteo, nota, usuario) {
    const { fondoCent, esperadoEfectivoCent, ...ventas } = corte;
    await updateDoc(doc(turnosRef, turno.id), {
        estado: 'cerrado', cierre: serverTimestamp(), cierreLocal: ahoraLocalTxt(), cerradoPor: usuario.uid, contadoCent,
        esperadoEfectivoCent, diferenciaCent: contadoCent - esperadoEfectivoCent, ventas,
        conteo: Object.fromEntries(Object.entries(conteo).filter(([, n]) => n > 0).map(([d, n]) => [String(d), n])), nota: (nota || '').trim(),
    });
}

// ---------- PIN de cortesías (`pos_pines/{uid}`) ----------
// Cada admin crea su PIN en Cuenta; la caja lo pide para dar una cortesía. Igual que PosRepository.kt (pines).

/** PIN de los admins (sin el PIN, solo su hash), en vivo. Sin permiso, la lista queda vacía. */
export function escucharPines(cb) {
    return onSnapshot(pinesRef, (snap) => cb(conId(snap)), () => cb([]));
}

/** Guarda el PIN de [usuario] (admin). [datos]: { nombre, sal, hash, iteraciones } de datosPin(). Queda en la bitácora. */
export async function guardarPin(usuario, datos, nuevo) {
    const b = writeBatch(db);
    b.set(doc(pinesRef, usuario.uid), { ...datos, actualizado: serverTimestamp() });
    bitacora(b, usuario, 'pin_cortesia', nuevo ? 'Creó su PIN de cortesías' : 'Cambió su PIN de cortesías', 'pos_pines/' + usuario.uid);
    await b.commit();
}

/** Quita el PIN de un admin ([uid]; el propio o el de otro que lo olvidó). Queda en la bitácora. */
export async function quitarPin(uid, nombre, usuario) {
    const b = writeBatch(db);
    b.delete(doc(pinesRef, uid));
    bitacora(b, usuario, 'pin_cortesia', uid === usuario.uid ? 'Quitó su PIN de cortesías' : `Quitó el PIN de cortesías de ${nombre}`, 'pos_pines/' + uid);
    await b.commit();
}

// ---------- Proveedores, compras y cuentas por pagar ----------
// Igual que ComprasRepository.kt de la app. Ver POS.md → «Compras y proveedores».

export function escucharProveedores(cb, onError) {
    return onSnapshot(proveedoresRef, (snap) => cb(conId(snap).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))), onError);
}

/** [p] sin id = proveedor nuevo. Los proveedores no se borran: se desactivan. */
export async function guardarProveedor(p) {
    const { id, ...datos } = p;
    await setDoc(id ? doc(proveedoresRef, id) : doc(proveedoresRef), { ...datos, actualizado: serverTimestamp() });
}

/** Compras de un mes ("2026-11"), en vivo, de la más reciente a la más vieja. */
export function escucharComprasMes(mes, cb, onError) {
    return onSnapshot(query(comprasRef, where('mes', '==', mes)),
        (snap) => cb(conId(snap).sort((a, b) => (b.fechaLocal || '').localeCompare(a.fechaLocal || ''))), onError);
}

/** Compras de un mes, leídas una vez (para el libro del contador en Resultados). */
export async function comprasDelMes(mes) {
    return conId(await getDocs(query(comprasRef, where('mes', '==', mes))));
}

/** Compras con saldo (a crédito sin liquidar), en vivo: son las cuentas por pagar. */
export function escucharComprasPendientes(cb, onError) {
    return onSnapshot(query(comprasRef, where('estado', '==', 'pendiente')), (snap) => cb(conId(snap)), onError);
}

/** Pagos de una compra (contado o abonos), del más viejo al más reciente. */
export async function pagosDeCompra(compraId) {
    const l = conId(await getDocs(query(pagosProvRef, where('compraId', '==', compraId))));
    return l.sort((a, b) => (a.fechaLocal || '').localeCompare(b.fechaLocal || ''));
}

function datosPago(compraId, c, montoCent, pago, turno, dia, usuario) {
    return {
        compraId, proveedorId: c.proveedorId, proveedorNombre: c.proveedorNombre, folio: c.folio || '',
        montoCent, pago, fecha: serverTimestamp(), fechaLocal: ahoraLocalTxt(), dia, mes: dia.slice(0, 7),
        registradoPor: usuario.uid, registradoNombre: usuario.nombre, estado: 'ok',
        ...(pago === 'caja' ? { turnoId: turno.id, cajeroId: turno.cajeroId } : {}),
    };
}

/**
 * Registra una compra en una transacción: la compra, la entrada de cada producto (sube el stock,
 * actualiza su costo y queda en el historial de inventario) y, si es de contado, su pago.
 * [c]: { proveedor, folio, dia, nota, items: [{ productoId, cantidad, costoCent }], credito, vence, pago, turno, punto }
 * La mercancía entra al stock de [c.punto] ({ id, nombre }).
 */
export async function registrarCompra(c, usuario) {
    const ref = doc(comprasRef);
    const totalCent = totalCompra(c.items);
    await runTransaction(db, async (tx) => {
        const snaps = [];
        for (const i of c.items) snaps.push(await tx.get(doc(productosRef, i.productoId)));
        const items = c.items.map((i, k) => {
            if (!snaps[k].exists()) throw new Error('Un producto de la compra ya no existe');
            return { productoId: i.productoId, nombre: snaps[k].get('nombre'), cantidad: i.cantidad, costoCent: i.costoCent };
        });
        const compra = {
            proveedorId: c.proveedor.id, proveedorNombre: c.proveedor.nombre, proveedorRfc: c.proveedor.rfc || '',
            folio: (c.folio || '').trim(), nota: (c.nota || '').trim(), items, totalCent,
            fecha: serverTimestamp(), fechaLocal: ahoraLocalTxt(), dia: c.dia, mes: c.dia.slice(0, 7),
            credito: !!c.credito, vence: c.credito ? c.vence : c.dia,
            pagadoCent: c.credito ? 0 : totalCent, estado: c.credito ? 'pendiente' : 'pagada',
            registradoPor: usuario.uid, registradoNombre: usuario.nombre, puntoId: c.punto.id, puntoNombre: c.punto.nombre,
        };
        tx.set(ref, compra);
        const nota = `Compra a ${c.proveedor.nombre}${compra.folio ? ' · ' + compra.folio : ''}`;
        // Existencias de cada producto (si se repite en la compra, se acumula)
        const actuales = Object.fromEntries(snaps.map(s => [s.id, s.data()]));
        items.forEach((i) => {
            const prod = actuales[i.productoId];
            const antes = existencia(prod, c.punto.id);
            const existencias = existenciasCon(prod, c.punto.id, i.cantidad);
            actuales[i.productoId] = { ...prod, existencias, deAntes: false };
            tx.update(doc(productosRef, i.productoId), { existencias, costoCent: i.costoCent, actualizado: serverTimestamp() });
            tx.set(doc(movimientosRef), { ...movimiento(i.productoId, i.nombre, 'entrada', i.cantidad, antes, antes + i.cantidad, nota, usuario, i.costoCent, c.punto), compraId: ref.id });
        });
        if (!c.credito) tx.set(doc(pagosProvRef), datosPago(ref.id, compra, totalCent, c.pago, c.turno, c.dia, usuario));
    });
    return ref.id;
}

/** Abono a una compra a crédito: el pago y lo pagado de la compra, juntos. */
export async function abonarCompra(compraId, montoCent, pago, turno, dia, usuario) {
    const ref = doc(comprasRef, compraId);
    await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new Error('La compra ya no existe');
        const c = snap.data();
        if (c.estado !== 'pendiente') throw new Error('Esta compra ya no tiene saldo');
        const pagado = (c.pagadoCent || 0) + montoCent;
        if (pagado > c.totalCent) throw new Error('El abono es mayor que lo que se debe');
        tx.update(ref, { pagadoCent: pagado, estado: estadoConPagado(c.totalCent, pagado) });
        tx.set(doc(pagosProvRef), datosPago(compraId, c, montoCent, pago, turno, dia, usuario));
    });
}

/**
 * Cancela un pago (abono mal registrado): deja de contar y la compra vuelve a deber ese monto.
 * Si salió del cajón de un turno ya cortado, ese corte no cambia.
 */
export async function cancelarPagoProveedor(p, motivo, usuario) {
    const ref = doc(pagosProvRef, p.id), compraRef = doc(comprasRef, p.compraId);
    await runTransaction(db, async (tx) => {
        const [ps, cs] = [await tx.get(ref), await tx.get(compraRef)];
        if (!ps.exists() || ps.get('estado') !== 'ok') throw new Error('Este pago ya estaba cancelado');
        if (!cs.exists() || cs.get('estado') === 'cancelada') throw new Error('La compra está cancelada');
        const pagado = Math.max(0, (cs.get('pagadoCent') || 0) - p.montoCent);
        tx.update(ref, { estado: 'cancelado', canceladoPor: usuario.uid, canceladoEn: serverTimestamp(), motivoCancelacion: (motivo || '').trim() });
        tx.update(compraRef, { pagadoCent: pagado, estado: estadoConPagado(cs.get('totalCent'), pagado) });
        bitacora(tx, usuario, 'pago_proveedor_cancelado',
            `Pago de ${dineroTxt(p.montoCent)} a ${p.proveedorNombre}${p.folio ? ' (' + p.folio + ')' : ''}${conMotivo(motivo)}`, 'pos_pagos_proveedor/' + p.id);
    });
}

/**
 * Cancela una compra registrada por error: regresa el stock que había entrado (queda en el historial),
 * cancela sus pagos y deja de contar en las cuentas por pagar. El costo de los productos no se toca.
 */
export async function cancelarCompra(compra, motivo, usuario) {
    const ref = doc(comprasRef, compra.id);
    const pagos = (await pagosDeCompra(compra.id)).filter(p => p.estado === 'ok');
    await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new Error('La compra ya no existe');
        const c = snap.data();
        if (c.estado === 'cancelada') throw new Error('Esta compra ya estaba cancelada');
        const prods = [];
        for (const i of c.items) prods.push(await tx.get(doc(productosRef, i.productoId)));
        const pagoSnaps = [];
        for (const p of pagos) pagoSnaps.push(await tx.get(doc(pagosProvRef, p.id)));

        tx.update(ref, { estado: 'cancelada', canceladoPor: usuario.uid, canceladoEn: serverTimestamp(), motivoCancelacion: (motivo || '').trim() });
        // El stock sale del punto al que entró la compra (las de antes, del principal)
        const punto = { id: c.puntoId || PUNTO_PRINCIPAL, nombre: c.puntoNombre || (c.puntoId ? c.puntoId : NOMBRE_PRINCIPAL) };
        const actuales = Object.fromEntries(prods.filter(x => x.exists()).map(x => [x.id, x.data()]));
        c.items.forEach((i) => {
            const prod = actuales[i.productoId];
            if (!prod) return;
            const antes = existencia(prod, punto.id);
            const existencias = existenciasCon(prod, punto.id, -i.cantidad);
            actuales[i.productoId] = { ...prod, existencias, deAntes: false };
            tx.update(doc(productosRef, i.productoId), { existencias, actualizado: serverTimestamp() });
            tx.set(doc(movimientosRef), { ...movimiento(i.productoId, i.nombre, 'compra_cancelada', -i.cantidad, antes, antes - i.cantidad, `Compra a ${c.proveedorNombre} cancelada`, usuario, null, punto), compraId: compra.id });
        });
        pagoSnaps.filter(ps => ps.exists() && ps.get('estado') === 'ok').forEach(ps =>
            tx.update(ps.ref, { estado: 'cancelado', canceladoPor: usuario.uid, canceladoEn: serverTimestamp(), motivoCancelacion: 'Compra cancelada' }));
        bitacora(tx, usuario, 'compra_cancelada',
            `Compra a ${c.proveedorNombre}${c.folio ? ' (' + c.folio + ')' : ''} por ${dineroTxt(c.totalCent)} del ${c.dia}${conMotivo(motivo)}`, 'pos_compras/' + compra.id);
    });
}
