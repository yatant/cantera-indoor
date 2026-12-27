// Cuenta: mi perfil, usuarios y roles (`usuarios/{uid}`) y bitácora. Igual que CuentasRepository.kt de la app.
import { app, db, auth, enEmulador, bitacora, conId } from '../comun/firebase.js';
import {
    collection, doc, query, orderBy, limit, startAfter, updateDoc, setDoc, writeBatch,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
// Lecturas medidas por módulo (?medir → lecturasPanel() en la consola)
import { onSnapshot, getDocs } from '../comun/lecturas.js';
import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import {
    getAuth, createUserWithEmailAndPassword, signOut, deleteUser, EmailAuthProvider,
    reauthenticateWithCredential, updatePassword, sendPasswordResetEmail, connectAuthEmulator,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';

export const PASSWORD_MINIMO = 6;
export const correoValido = (e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e.trim());

/** Roles (mismos que Usuarios.kt · Rol). */
export const ROLES = {
    admin: { label: 'Administrador', descripcion: 'Todo: torneos, jornada, partidos, jugadores y usuarios.' },
    arbitro: { label: 'Árbitro', descripcion: 'Solo partidos: abrir el marcador, goles, faltas, tarjetas y refuerzos.' },
    cajero: { label: 'Cajero', descripcion: 'Solo la caja de la tienda: cobrar ventas. No ve torneos, inventario ni estadísticas.' },
};

/** Acciones de la bitácora (mismas que Bitacora.kt · AccionBitacora). */
export const ACCIONES = {
    venta_cancelada: 'Venta cancelada', gasto_cancelado: 'Gasto cancelado', cobro_cancelado: 'Cobro cancelado',
    renta_cancelada: 'Renta cancelada', renta_modificada: 'Renta modificada', padel_cancelado: 'Pádel liberado', inventario: 'Merma o ajuste de inventario',
    pago_escuela_quitado: 'Pago de escuelita quitado', usuario_modificado: 'Usuario modificado',
    elegibilidad_forzada: 'Jugador autorizado fuera de regla', torneo_eliminado: 'Torneo eliminado',
    torneo_archivado: 'Torneo archivado', jugador_editado: 'Jugador editado', jugadores_unificados: 'Jugadores unificados', cuotas_cambiadas: 'Cuotas del torneo cambiadas',
    resumen_recalculado: 'Resumen recalculado', compra_cancelada: 'Compra cancelada', pago_proveedor_cancelado: 'Pago a proveedor cancelado',
    cortesia: 'Cortesía (sin cobrar)', pin_cortesia: 'PIN de cortesías', descuento: 'Descuento en caja', promocion: 'Promociones',
};

const usuariosRef = collection(db, 'usuarios');
export const nombreVisible = (u) => (u.nombre || '').trim() || (u.email || '').split('@')[0];

// ---------- Mi cuenta ----------

export const cambiarMiNombre = (uid, nombre) => updateDoc(doc(usuariosRef, uid), { nombre: nombre.trim() });

/** Firebase pide confirmar la contraseña actual antes de cambiarla. */
export async function cambiarPassword(actual, nueva) {
    const user = auth.currentUser;
    if (!user?.email) throw new Error('No hay sesión');
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, actual));
    await updatePassword(user, nueva);
}

export const enviarRestablecer = (email) => sendPasswordResetEmail(auth, email.trim());

// ---------- Usuarios (solo admin) ----------

export function escucharUsuarios(cb, onError) {
    return onSnapshot(usuariosRef, (snap) => cb(conId(snap).filter(u => ROLES[u.rol])
        .sort((a, b) => nombreVisible(a).toLowerCase().localeCompare(nombreVisible(b).toLowerCase(), 'es'))), onError);
}

/** Instancia aparte de Firebase, solo para crear cuentas sin cerrar la sesión del admin. */
function authAlta() {
    const otra = getApps().find(a => a.name === 'alta-usuarios') || initializeApp(app.options, 'alta-usuarios');
    const a = getAuth(otra);
    if (enEmulador && !a.emulatorConfig) connectAuthEmulator(a, 'http://127.0.0.1:9099', { disableWarnings: true });
    return a;
}

/** Alta con correo y contraseña. Si el perfil no se puede guardar, la cuenta nueva se borra. */
export async function crearUsuario({ email, password, nombre, rol }, creadoPor) {
    const a = authAlta();
    const { user } = await createUserWithEmailAndPassword(a, email, password);
    try {
        await setDoc(doc(usuariosRef, user.uid), {
            email: email.trim().toLowerCase(), nombre: nombre.trim(), rol, activo: true,
            creado: new Date().toISOString(), creadoPor,
        });
    } catch (e) {
        await deleteUser(user).catch(() => {});
        throw e;
    } finally {
        await signOut(a).catch(() => {});
    }
}

/** Si cambia el rol o si está activo, queda en la bitácora a nombre de [actor]. */
export async function actualizarUsuario(u, antes, actor) {
    const b = writeBatch(db);
    b.update(doc(usuariosRef, u.uid), { nombre: u.nombre.trim(), rol: u.rol, activo: u.activo });
    if (antes && (antes.rol !== u.rol || antes.activo !== u.activo)) {
        const cambios = [];
        if (antes.rol !== u.rol) cambios.push(`rol ${ROLES[antes.rol]?.label} → ${ROLES[u.rol]?.label}`);
        if (antes.activo !== u.activo) cambios.push(u.activo ? 'reactivado' : 'desactivado');
        bitacora(b, actor, 'usuario_modificado', `${nombreVisible(u)} (${u.email}): ${cambios.join(', ')}`, `usuarios/${u.uid}`);
    }
    await b.commit();
}

// ---------- Bitácora (solo admin) ----------

/** Primera página de la bitácora, en vivo (las más recientes). Igual que CobrosRepository.bitacora. */
export function escucharBitacora(n, cb, onError) {
    return onSnapshot(query(collection(db, 'bitacora'), orderBy('fecha', 'desc'), limit(n)), (snap) => cb(conId(snap)), onError);
}

/**
 * Página anterior a [fecha] (una sola lectura por entrada, sin escucha: lo viejo no cambia).
 * Igual que CobrosRepository.bitacoraAntes.
 */
export async function bitacoraAntes(fecha, n) {
    return conId(await getDocs(query(collection(db, 'bitacora'), orderBy('fecha', 'desc'), startAfter(fecha), limit(n))));
}

// ---------- Errores de la web (`errores_web/{día_huella}`) ----------
// Los escribe public/js/errores-web-enviar.js. Igual que ErroresWebRepository.kt.

/** Los últimos 200 documentos (un documento por error y día). Se leen al abrir la página, no en vivo. */
export const leerErroresWeb = async () => conId(await getDocs(query(collection(db, 'errores_web'), orderBy('ultima', 'desc'), limit(200))));

/** Borra un error ya arreglado (todos sus días). */
export async function quitarErroresWeb(ids) {
    const b = writeBatch(db);
    ids.forEach(id => b.delete(doc(db, 'errores_web', id)));
    await b.commit();
}
