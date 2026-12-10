import { initializeApp } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-database.js";
import {
    initializeFirestore, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache,
} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";

// Misma configuración que FirebaseConfig.kt de la app Android.
const firebaseConfig = {
    apiKey: "AIzaSyAHGDLrxRd4OxWk-ixOyN-wwvOra40mPMQ",
    authDomain: "cantera-indoor.firebaseapp.com",
    projectId: "cantera-indoor",
    databaseURL: "https://cantera-indoor-default-rtdb.firebaseio.com",
    storageBucket: "cantera-indoor.firebasestorage.app",
    messagingSenderId: "671705256156",
    appId: "1:671705256156:web:7a2a499fe19f39c0c8e419",
    measurementId: "G-JTHGYSX76M",
};

// Las páginas con sesión (panel, manual y presentación) usan la app por defecto, donde vive la sesión.
// Las demás (web pública, TV y juego) usan otra app con su propia copia local de Firestore: con la copia
// compartida entre pestañas, una sola pestaña hace las consultas de todas, y si era la web pública
// (sin sesión) las del panel llegaban sin usuario y Firestore las rechazaba (permission-denied) a un admin.
export const conSesion = /^\/(admin|manual|presentacion)(\/|\.html|$)/.test(location.pathname);
export const app = initializeApp(firebaseConfig, conSesion ? '[DEFAULT]' : 'publico');

// Sin App Check (reCAPTCHA): retrasaba ~4 s los primeros datos de cada visita nueva y, en modo de
// monitoreo, no bloqueaba nada. La protección son las reglas. Ver BEST_PRACTICES.md → App Check.

// El panel (admin/) recuerda ?emulador en la pestaña al cambiar de página (js/admin/comun/firebase.js).
const conEmulador = ['localhost', '127.0.0.1'].includes(location.hostname)
    && (new URLSearchParams(location.search).has('emulador')
        || (() => { try { return !!sessionStorage.getItem('pos-emulador'); } catch { return false; } })());

// Firestore: torneos, jornadas y jugadores (el marcador en vivo está en Realtime Database, abajo).
// Guarda una copia de los datos en el navegador: la web abre al instante con lo último que vio
// y sigue mostrando partidos y tablas sin conexión (al volver la conexión se actualiza sola).
// Con los emuladores la copia va solo en memoria: en localhost el navegador guarda un solo caché
// por proyecto, y los datos del emulador se mezclaban con los reales (p. ej. un «no existe» del
// emulador tapaba el perfil real y el panel mostraba «Sin acceso» a un admin).
export const db = initializeFirestore(app, {
    localCache: conEmulador
        ? memoryLocalCache()
        : persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});

// Marcador en vivo (en_vivo/{partido|mini6|f7}) en Realtime Database: no cobra por lectura, así que
// cada cambio del marcador no gasta una lectura de Firestore por cada TV y visitante conectado.
// Reglas en database.rules.json (lectura pública; escribe la app con sesión).
// No abre conexión hasta que alguien escucha un dato.
export const rtdb = getDatabase(app);
