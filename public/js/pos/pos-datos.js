// Punto de venta: todas las lecturas y escrituras de Firebase de la web (pos/).
// Colecciones y formato en POS.md (raíz del repo).
import { app, db } from '../firebase-config.js';
import {
    collection, doc, getDoc, getDocs, onSnapshot, query, where, orderBy, limit, startAfter,
    documentId, runTransaction, writeBatch, updateDoc, increment, serverTimestamp, connectFirestoreEmulator,
} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js';
import {
    getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, sendPasswordResetEmail, connectAuthEmulator,
} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js';
import { deltasVenta } from './pos-resumen.js';

export const auth = getAuth(app);

// Desarrollo: http://localhost:5000/pos/?emulador usa los emuladores locales (no toca la base real).
export const enEmulador = ['localhost', '127.0.0.1'].includes(location.hostname)
    && new URLSearchParams(location.search).has('emulador');
if (enEmulador) {
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
}

const productosRef = collection(db, 'pos_productos');
const ventasRef = collection(db, 'pos_ventas');
const movimientosRef = collection(db, 'pos_movimientos');
const resumenRef = (tipo, id) => doc(db, tipo === 'diario' ? 'pos_resumen_diario' : 'pos_resumen_mensual', id);

// ---------- Sesión ----------

/** Llama a [cb] con { user, perfil } (perfil null si no tiene) o null sin sesión. */
export function escucharSesion(cb) {
    let quitarPerfil = null;
    return onAuthStateChanged(auth, (user) => {
        quitarPerfil?.();
        quitarPerfil = null;
        if (!user) return cb(null);
        quitarPerfil = onSnapshot(doc(db, 'usuarios', user.uid),
            (s) => cb({ user, perfil: s.exists() ? s.data() : null }),
            (e) => cb({ user, perfil: null, error: e }));
    });
}

export const entrar = (email, password) => signInWithEmailAndPassword(auth, email.trim(), password);
export const salir = () => signOut(auth);
export const restablecer = (email) => sendPasswordResetEmail(auth, email.trim());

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
        for (const [id, cant] of Object.entries(porProducto)) tx.update(doc(productosRef, id), { stock: increment(cant) });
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
