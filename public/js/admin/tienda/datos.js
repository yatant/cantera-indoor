// Tienda (punto de venta): lecturas y escrituras de Firebase de las páginas pos/tienda/*.
// Colecciones y formato en POS.md (raíz del repo).
import { db, bitacora, conMotivo, conId } from '../comun/firebase.js';
import {
    collection, doc, getDoc, getDocs, onSnapshot, query, where, orderBy, limit, startAfter,
    documentId, runTransaction, writeBatch, updateDoc, setDoc, increment, serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { deltasVenta } from './resumen.js';

const productosRef = collection(db, 'pos_productos');
const ventasRef = collection(db, 'pos_ventas');
const movimientosRef = collection(db, 'pos_movimientos');
const turnosRef = collection(db, 'pos_turnos');
const gastosRef = collection(db, 'pos_gastos');
const personalRef = collection(db, 'pos_personal');
const dineroTxt = (c) => '$' + (c / 100).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const resumenRef = (tipo, id) => doc(db, tipo === 'diario' ? 'pos_resumen_diario' : 'pos_resumen_mensual', id);

// ---------- Catálogo ----------

/** Todos los productos (también los inactivos), en vivo. */
export function escucharProductos(cb, onError) {
    return onSnapshot(productosRef, (snap) => {
        cb(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, onError);
}

/** Alta de producto. Si trae stock inicial, queda también en el historial de inventario. */
export async function crearProducto(datos, usuario) {
    const ref = doc(productosRef);
    const batch = writeBatch(db);
    batch.set(ref, { ...datos, creado: serverTimestamp(), actualizado: serverTimestamp() });
    if (datos.stock) {
        batch.set(doc(movimientosRef), movimiento(ref.id, datos.nombre, 'inicial', datos.stock, 0, datos.stock, '', usuario));
    }
    await batch.commit();
    return ref.id;
}

/** Edita los datos del producto (no el stock: ese cambia con ventas y movimientos de inventario). */
export async function guardarProducto(id, datos) {
    const { stock, ...resto } = datos;
    await updateDoc(doc(productosRef, id), { ...resto, actualizado: serverTimestamp() });
}

// ---------- Inventario ----------

function movimiento(productoId, nombre, tipo, cantidad, stockAntes, stockDespues, nota, usuario, costoCent) {
    return {
        productoId, nombre, tipo, cantidad, stockAntes, stockDespues, nota: nota || '',
        ...(costoCent != null ? { costoCent } : {}),
        usuarioId: usuario.uid, usuarioNombre: usuario.nombre, fecha: serverTimestamp(),
    };
}

/**
 * Entrada (compra), merma o ajuste por conteo físico, en una transacción con su movimiento.
 * - entrada: suma [cantidad]; si trae [costoCent], actualiza el costo del producto
 * - merma: resta [cantidad]
 * - ajuste: deja el stock en [cantidad] (lo que se contó)
 */
export async function moverInventario(productoId, tipo, cantidad, nota, usuario, costoCent = null) {
    const ref = doc(productosRef, productoId);
    await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new Error('El producto ya no existe');
        const p = snap.data();
        const antes = p.stock || 0;
        const delta = tipo === 'entrada' ? cantidad : tipo === 'merma' ? -cantidad : cantidad - antes;
        if (delta === 0) throw new Error('El stock ya es ' + antes + '; no hay nada que ajustar');
        const cambios = { stock: increment(delta), actualizado: serverTimestamp() };
        if (tipo === 'entrada' && costoCent != null) cambios.costoCent = costoCent;
        tx.update(ref, cambios);
        tx.set(doc(movimientosRef), movimiento(productoId, p.nombre, tipo, delta, antes, antes + delta, nota, usuario, costoCent));
        // Mermas y ajustes quedan en la bitácora (las entradas son compras normales)
        if (tipo === 'merma' || tipo === 'ajuste') {
            const etiqueta = tipo === 'merma' ? 'Merma' : 'Ajuste';
            bitacora(tx, usuario, 'inventario', `${etiqueta} de ${p.nombre}: ${antes} → ${antes + delta}${(nota || '').trim() ? '. ' + nota.trim() : ''}`, 'pos_productos/' + productoId);
        }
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

        tx.update(ref, { estado: 'cancelada', canceladaPor: usuario.uid, canceladaEn: serverTimestamp(), motivoCancelacion: motivo || '' });
        const cancelacion = { cancelaciones: { tickets: 1, cent: v.totalCent } };
        tx.set(resumenRef('diario', v.dia), incrementos({ ...deltasVenta(v, -1, false), ...cancelacion }), { merge: true });
        tx.set(resumenRef('mensual', v.mes), incrementos({ ...deltasVenta(v, -1, true), ...cancelacion }), { merge: true });
        const porProducto = {};
        for (const it of v.items) porProducto[it.productoId] = (porProducto[it.productoId] || 0) + it.cantidad;
        for (const [id, cant] of Object.entries(porProducto)) tx.update(doc(productosRef, id), { stock: increment(cant), vendidos: increment(-cant) });
        const hora = (v.fechaLocal || '').slice(11, 16);
        bitacora(tx, usuario, 'venta_cancelada',
            `Ticket ${ventaId.slice(0, 8)} de ${v.cajeroNombre} por ${dineroTxt(v.totalCent)} (${v.dia} ${hora})${conMotivo(motivo)}`, 'pos_ventas/' + ventaId);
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
export async function registrarGasto(g, usuario) {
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
    await setDoc(doc(gastosRef), datos);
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
 * del mes (con `ultimaVenta`, que exigen las reglas) y el stock y `vendidos` de cada producto.
 * [items]: [{ productoId, nombre, categoria, cantidad, precioCent, costoCent }].
 */
export async function registrarVenta({ items, metodo, pagoConCent, turnoId }, usuario) {
    const ahora = new Date(), local = ahoraLocalTxt(ahora), dia = local.slice(0, 10);
    const totalCent = items.reduce((t, i) => t + i.cantidad * i.precioCent, 0);
    const v = {
        fechaLocal: local, dia, mes: dia.slice(0, 7), hora: ahora.getHours(), diaSemana: ahora.getDay(), items, totalCent,
        costoCent: items.reduce((t, i) => t + i.cantidad * (i.costoCent || 0), 0), unidades: items.reduce((t, i) => t + i.cantidad, 0),
        metodo, cajeroId: usuario.uid, cajeroNombre: usuario.nombre, estado: 'ok', turnoId,
        ...(metodo === 'efectivo' && pagoConCent != null ? { pagoConCent, cambioCent: Math.max(0, pagoConCent - totalCent) } : {}),
    };
    const ref = doc(ventasRef), b = writeBatch(db);
    b.set(ref, { ...v, fecha: serverTimestamp() });
    b.set(resumenRef('diario', v.dia), { ...incrementos(deltasVenta(v, 1, false)), ultimaVenta: ref.id }, { merge: true });
    b.set(resumenRef('mensual', v.mes), { ...incrementos(deltasVenta(v, 1, true)), ultimaVenta: ref.id }, { merge: true });
    const piezas = {};
    for (const i of items) piezas[i.productoId] = (piezas[i.productoId] || 0) + i.cantidad;
    for (const [id, n] of Object.entries(piezas)) b.update(doc(productosRef, id), { stock: increment(-n), vendidos: increment(n) });
    await b.commit();
    return { id: ref.id, ...v };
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

export const abrirTurno = (usuario, fondoCent) => setDoc(doc(turnosRef), {
    cajeroId: usuario.uid, cajeroNombre: usuario.nombre, fondoCent, estado: 'abierto', apertura: serverTimestamp(), aperturaLocal: ahoraLocalTxt(),
});

/** Salidas del cajón de un turno, en vivo (se restan en el corte). */
export const escucharSalidas = (turnoId, uid, cb) =>
    onSnapshot(query(gastosRef, where('turnoId', '==', turnoId), where('cajeroId', '==', uid)), (s) => cb(conId(s)), () => {});

/** Corte del turno: ventas, salidas y cobros del turno (igual que CorteCaja.calcular). */
export async function calcularCorte(turno, uid) {
    const [ventas, salidas, cobros] = await Promise.all([
        getDocs(query(ventasRef, where('turnoId', '==', turno.id), where('cajeroId', '==', uid))),
        getDocs(query(gastosRef, where('turnoId', '==', turno.id), where('cajeroId', '==', uid))),
        getDocs(query(collection(db, 'cobros'), where('turnoId', '==', turno.id), where('cajeroId', '==', uid))),
    ]).then(r => r.map(conId));
    const ok = ventas.filter(v => v.estado === 'ok'), canc = ventas.filter(v => v.estado !== 'ok');
    const sal = salidas.filter(g => g.estado === 'ok' && g.pago === 'caja'), cob = cobros.filter(c => c.estado === 'ok');
    const por = (m) => ok.filter(v => v.metodo === m).reduce((t, v) => t + v.totalCent, 0);
    const sum = (l, k) => l.reduce((t, x) => t + (x[k] || 0), 0);
    const c = {
        tickets: ok.length, ventasCent: sum(ok, 'totalCent'), efectivoCent: por('efectivo'), tarjetaCent: por('tarjeta'), transferenciaCent: por('transferencia'),
        canceladas: canc.length, canceladasCent: sum(canc, 'totalCent'), salidas: sal.length, salidasCent: sum(sal, 'montoCent'),
        cobros: cob.length, cobrosCent: sum(cob, 'montoCent'), cobrosEfectivoCent: sum(cob.filter(x => x.metodo === 'efectivo'), 'montoCent'),
    };
    return { ...c, fondoCent: turno.fondoCent, esperadoEfectivoCent: turno.fondoCent + c.efectivoCent + c.cobrosEfectivoCent - c.salidasCent };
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
