import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
// 1. Importar la función de Realtime Database
import { getDatabase } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js";

const firebaseConfig = {
    apiKey: "AIzaSyAHGDLrxRd4OxWk-ixOyN-wwvOra40mPMQ",
    authDomain: "cantera-indoor.firebaseapp.com",
    projectId: "cantera-indoor",
    storageBucket: "cantera-indoor.firebasestorage.app",
    messagingSenderId: "671705256156",
    appId: "1:671705256156:web:7a2a499fe19f39c0c8e419",
    measurementId: "G-JTHGYSX76M",
    // 2. Añadir la URL de Realtime Database (¡IMPORTANTE!)
    // REmplaza esto con la URL de tu Realtime Database desde la consola de Firebase
    databaseURL: "https://cantera-indoor-default-rtdb.firebaseio.com/"
};

const app = initializeApp(firebaseConfig);

// Exportamos las instancias de servicios de Firebase
export const db = getFirestore(app); // Firestore (Base de datos principal)
export const rtdb = getDatabase(app); // Realtime Database (Para el marcador en vivo)