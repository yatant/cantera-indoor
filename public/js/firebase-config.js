import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import {
    initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

// Misma configuración que FirebaseConfig.kt de la app Android.
const firebaseConfig = {
    apiKey: "AIzaSyAHGDLrxRd4OxWk-ixOyN-wwvOra40mPMQ",
    authDomain: "cantera-indoor.firebaseapp.com",
    projectId: "cantera-indoor",
    storageBucket: "cantera-indoor.firebasestorage.app",
    messagingSenderId: "671705256156",
    appId: "1:671705256156:web:7a2a499fe19f39c0c8e419",
    measurementId: "G-JTHGYSX76M",
};

export const app = initializeApp(firebaseConfig);

// Firestore: torneos, jornadas, jugadores y el marcador en vivo (en_vivo/partido).
// (El marcador vivía antes en Realtime Database, que ya no se usa.)
// Guarda una copia de los datos en el navegador: la web abre al instante con lo último que vio
// y sigue mostrando partidos y tablas sin conexión (al volver la conexión se actualiza sola).
export const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});
