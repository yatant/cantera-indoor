// Copa Cantera: lo que el juego lee y escribe en Firestore.
// - resumen/jugadores (lectura pública, 1 documento con todos los jugadores).
// - juego/elecciones: veces que se ha elegido a cada jugador y el último equipo (1 documento; las reglas solo dejan sumar 1).
// - juego_puntuaciones: mejores puntuaciones (solo se crean; nadie las cambia salvo el admin).
import { db } from '../firebase-config.js';
import {
    collection, doc, getDoc, getDocs, setDoc, addDoc, increment, serverTimestamp, query, orderBy, limit,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';

const resumenRef = doc(db, 'resumen', 'jugadores');
const eleccionesRef = doc(db, 'juego', 'elecciones');
const puntuacionesRef = collection(db, 'juego_puntuaciones');

/** Todos los jugadores con su registro: [{ id, nombre, anioNacimiento, partidos, goles, ... }]. */
export async function cargarJugadores() {
    const snap = await getDoc(resumenRef);
    return Object.entries(snap.get('jugadores') || {})
        .filter(([, d]) => d?.nombre)
        .map(([id, d]) => ({ id, ...d }));
}

/** { jugadorId: veces que lo han elegido }. Si falla, el juego sigue sin el dato. */
export async function cargarElecciones() {
    try {
        const snap = await getDoc(eleccionesRef);
        return snap.get('veces') || {};
    } catch (e) {
        console.warn('Sin veces elegidas', e);
        return {};
    }
}

/** Suma 1 a cada jugador elegido (una sola escritura). No bloquea el juego si falla. */
export function sumarElecciones(ids) {
    const veces = Object.fromEntries(ids.map(id => [id, increment(1)]));
    return setDoc(eleccionesRef, { veces, ultimos: ids }, { merge: true }).catch(e => console.warn('No se sumaron las elecciones', e));
}

/** Las 10 mejores puntuaciones, de mayor a menor. */
export async function cargarTop() {
    const snap = await getDocs(query(puntuacionesRef, orderBy('puntos', 'desc'), limit(10)));
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

/** Guarda una puntuación del top 10. */
export function guardarPuntuacion({ nombre, puntos, ganados, campeon, equipo }) {
    return addDoc(puntuacionesRef, { nombre, puntos, ganados, campeon, equipo, fecha: serverTimestamp() });
}
