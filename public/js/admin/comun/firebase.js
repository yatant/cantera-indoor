// Panel web (admin/): conexión a Firebase, sesión y bitácora, compartidos por todas las secciones.
// Cada sección tiene sus propias lecturas y escrituras en js/admin/<sección>/datos.js.
import { app, db, rtdb } from '../../firebase-config.js';
import {
    collection, doc, onSnapshot, serverTimestamp, connectFirestoreEmulator,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { connectDatabaseEmulator } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-database.js';
import {
    getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, sendPasswordResetEmail, connectAuthEmulator,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';

export { app, db, rtdb };
export const auth = getAuth(app);

// Desarrollo: http://localhost:5050/admin/?emulador usa los emuladores locales (no toca la base real).
// ?emulador=8180 usa otro puerto para Firestore (si el 8080 está ocupado).
// El parámetro se recuerda en la pestaña para que siga al cambiar de página.
const param = new URLSearchParams(location.search).get('emulador');
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const leer = () => { try { return sessionStorage.getItem('pos-emulador'); } catch { return null; } };
try { if (local && param != null) sessionStorage.setItem('pos-emulador', param || '8080'); } catch { /* sin almacenamiento */ }
const puertoFirestore = local ? (param != null ? param || '8080' : leer()) : null;
export const enEmulador = !!puertoFirestore;
if (enEmulador) {
    connectFirestoreEmulator(db, '127.0.0.1', Number(puertoFirestore) || 8080);
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    try { connectDatabaseEmulator(rtdb, '127.0.0.1', 9000); } catch { /* ya conectado */ }
}

/** Lista de documentos con su id. */
export const conId = (snap) => snap.docs.map(d => ({ id: d.id, ...d.data() }));

// ---------- Bitácora ----------

const bitacoraRef = collection(db, 'bitacora');

/**
 * Entrada de la bitácora (`bitacora/{id}`) dentro de la misma transacción o batch que la acción.
 * Mismos campos que Bitacora.kt de la app; las reglas exigen exactamente estos.
 */
export function bitacora(escritor, usuario, accion, detalle, ref = '') {
    escritor.set(doc(bitacoraRef), {
        fecha: serverTimestamp(), uid: usuario.uid, nombre: (usuario.nombre || '').slice(0, 60),
        accion, detalle: String(detalle).trim().slice(0, 500), ref: String(ref).slice(0, 200),
    });
}
export const conMotivo = (m) => (m || '').trim() ? '. Motivo: ' + m.trim() : '';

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

/** Mensaje para el usuario a partir de un error de Firebase. */
export const msj = (e) => (e?.code === 'permission-denied' ? 'No tienes permiso para hacer esto.'
    : e?.code === 'unavailable' ? 'Sin conexión. Inténtalo de nuevo.'
    : e?.message || 'Ocurrió un error.');
