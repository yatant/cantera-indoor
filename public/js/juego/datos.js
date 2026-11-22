// Copa Cantera: lo que el juego lee y escribe en Firestore.
// - resumen/jugadores (lectura pública, 1 documento con todos los jugadores).
// - juego/elecciones: veces que se ha elegido a cada jugador y el último equipo (1 documento; las reglas solo dejan sumar 1).
// - juego_puntuaciones: mejores puntuaciones (solo se crean; nadie las cambia salvo el admin).
import { db } from '../firebase-config.js';
import {
    collection, doc, getDoc, getDocFromServer, getDocFromCache, getDocs, setDoc, addDoc, increment, serverTimestamp, query, orderBy, limit,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';

const resumenRef = doc(db, 'resumen', 'jugadores');
const eleccionesRef = doc(db, 'juego', 'elecciones');
const puntuacionesRef = collection(db, 'juego_puntuaciones');

/** Espera una promesa hasta `ms`; si tarda más, falla (para no quedarse colgado sin avisar). */
const conLimite = (promesa, ms) => Promise.race([
    promesa,
    new Promise((_, rechazar) => setTimeout(() => rechazar(new Error('tiempo agotado')), ms)),
]);

/**
 * Todos los jugadores con su registro: { jugadores: [{ id, nombre, partidos, goles, ... }], deServidor }.
 * Se piden al servidor (getDoc normal puede regresar una copia vieja guardada en el teléfono, p. ej. de
 * cuando había menos jugadores); solo si no hay conexión se usa la copia guardada.
 */
export async function cargarJugadores() {
    let snap, deServidor = true;
    try {
        snap = await conLimite(getDocFromServer(resumenRef), 12000);
    } catch (e) {
        console.warn('Sin servidor; se usa la copia guardada de los jugadores', e);
        deServidor = false;
        snap = await getDocFromCache(resumenRef).catch(() => { throw e; });
    }
    const jugadores = Object.entries(snap.get('jugadores') || {})
        .filter(([, d]) => d?.nombre)
        .map(([id, d]) => ({ id, ...d }));
    return { jugadores, deServidor };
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
