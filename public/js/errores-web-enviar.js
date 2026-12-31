// Guarda un error de la web en `errores_web/{día_huella}`. Lo descarga errores-web.js solo cuando hay un error.
// Usa Firestore Lite en una app aparte: sin copia local, sin sesión y sin abrir una conexión permanente.
import { MAX_POR_DIA, seReporta, limpiarTexto, limpiarOrigen, limpiarPagina, navegadorCorto, huella } from './errores-web-calc.js';

const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const CLAVE = 'errores-web';
/** Versión publicada (`/v/<hash>/js/…`), para saber si el error ya se arregló. */
const VERSION = (/\/v\/([^/]+)\//.exec(import.meta.url) || [, ''])[1].slice(0, 20);
const enviados = new Set();

/** Anota [id] como enviado hoy en este navegador; false si ya estaba o si ya van MAX_POR_DIA. */
function anotar(dia, id) {
    if (enviados.has(id) || enviados.size >= MAX_POR_DIA) return false;
    let hoy = [];
    try { const g = JSON.parse(localStorage.getItem(CLAVE) || 'null'); if (g?.dia === dia && Array.isArray(g.ids)) hoy = g.ids; } catch { /* sin almacenamiento */ }
    if (hoy.includes(id) || hoy.length >= MAX_POR_DIA) return false;
    enviados.add(id);
    try { localStorage.setItem(CLAVE, JSON.stringify({ dia, ids: [...hoy, id] })); } catch { /* sin almacenamiento */ }
    return true;
}

let base = null;
function abrir() {
    return base ??= (async () => {
        const F = 'https://www.gstatic.com/firebasejs/12.19.0/';
        const [{ initializeApp }, fs, { firebaseConfig }] = await Promise.all([
            import(F + 'firebase-app.js'), import(F + 'firebase-firestore-lite.js'), import('./firebase-datos.js'),
        ]);
        const db = fs.getFirestore(initializeApp(firebaseConfig, 'errores-web'));
        if (LOCAL) fs.connectFirestoreEmulator(db, '127.0.0.1', Number(emulador()) || 8080);
        return { fs, db };
    })();
}
/** Puerto del emulador si la página lo usa (?emulador); en local sin emulador no se reporta nada. */
function emulador() {
    const p = new URLSearchParams(location.search).get('emulador');
    if (p != null) return p || '8080';
    try { return sessionStorage.getItem('pos-emulador'); } catch { return null; }
}

/** [e]: { mensaje, origen, nombre, codigo }. */
export async function enviarError(e) {
    if (!navigator.onLine || (LOCAL && !emulador()) || !seReporta(e, navigator.userAgent)) return;
    const h = new Date(), dia = `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`;
    const mensaje = limpiarTexto(e.mensaje, 300), origen = limpiarOrigen(e.origen), pagina = limpiarPagina(location.pathname);
    const id = `${dia}_${huella([mensaje, origen, pagina].join('\n'))}`;
    if (!mensaje || !anotar(dia, id)) return;
    const { fs, db } = await abrir();
    await fs.setDoc(fs.doc(db, 'errores_web', id), {
        dia, mensaje, origen, pagina, navegador: navegadorCorto(navigator.userAgent), version: VERSION, veces: fs.increment(1), ultima: fs.serverTimestamp(),
    }, { merge: true });
}
