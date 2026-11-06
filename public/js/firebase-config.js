import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import {
    initializeAppCheck, ReCaptchaEnterpriseProvider,
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app-check.js";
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

// App Check: cada petición a Firebase lleva un "pase" de reCAPTCHA Enterprise (invisible para
// el público) que demuestra que viene de esta web y no de un programa que copió la configuración.
// Clave del sitio: Google Cloud → Seguridad → reCAPTCHA. Vacía = App Check apagado.
const RECAPTCHA_SITE_KEY = "";
const enLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
const conEmulador = enLocal && new URLSearchParams(location.search).has('emulador');
if (RECAPTCHA_SITE_KEY && !conEmulador) {
    // En localhost reCAPTCHA no sirve: se usa un token de depuración que se imprime en la
    // consola del navegador y se registra en Firebase Console → App Check → Administrar tokens.
    if (enLocal) self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    initializeAppCheck(app, {
        provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY),
        isTokenAutoRefreshEnabled: true,
    });
}

// Firestore: torneos, jornadas, jugadores y el marcador en vivo (en_vivo/partido).
// (El marcador vivía antes en Realtime Database, que ya no se usa.)
// Guarda una copia de los datos en el navegador: la web abre al instante con lo último que vio
// y sigue mostrando partidos y tablas sin conexión (al volver la conexión se actualiza sola).
export const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});
