// Copa Cantera: lo que el juego lee y escribe en Firestore.
// - resumen/jugadores_0..3 (lectura pública: todos los jugadores repartidos en 4 documentos, ver partes-jugadores.js).
// - juego/elecciones: veces que se ha elegido a cada jugador y el último equipo (1 documento; las reglas solo dejan sumar 1).
// - juego/goleadores: goles que ha metido cada jugador real en la Copa (las reglas solo dejan sumar 1 a 15 por partido).
// - juego_puntuaciones: mejores puntuaciones (solo se crean; nadie las cambia salvo el admin).
// - juego_reto: puntuaciones del reto del día (se lee solo el top 10 del día, al abrir el reto).
// Para gastar pocas lecturas, los top 10 se guardan 2 minutos en la pestaña (sessionStorage) y los
// goles se escriben una sola vez al terminar el torneo o el reto.
import { db } from '../firebase-config.js';
import { idsPartes, unir } from '../public-index/partes-jugadores.js';
import {
    collection, doc, getDoc, getDocFromServer, getDocFromCache, getDocs, setDoc, addDoc, increment, serverTimestamp, query, orderBy, limit, where,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';

const eleccionesRef = doc(db, 'juego', 'elecciones');
const goleadoresRef = doc(db, 'juego', 'goleadores');
const puntuacionesRef = collection(db, 'juego_puntuaciones');
const retoRef = collection(db, 'juego_reto');

/** Cuánto se guarda un top 10 ya leído (para no volver a leerlo al entrar y salir de la pantalla). */
const VIGENCIA_TOP_MS = 2 * 60 * 1000;
function deCache(clave) {
    try {
        const c = JSON.parse(sessionStorage.getItem(clave) || 'null');
        return c && Date.now() - c.t < VIGENCIA_TOP_MS ? c.datos : null;
    } catch { return null; }
}
function aCache(clave, datos) {
    try { sessionStorage.setItem(clave, JSON.stringify({ t: Date.now(), datos })); } catch { /* sin almacenamiento */ }
}
const olvidar = (clave) => { try { sessionStorage.removeItem(clave); } catch { /* nada */ } };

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
    const partes = idsPartes().map(id => doc(db, 'resumen', id));
    let snaps, deServidor = true;
    try {
        snaps = await conLimite(Promise.all(partes.map(r => getDocFromServer(r))), 12000);
    } catch (e) {
        console.warn('Sin servidor; se usa la copia guardada de los jugadores', e);
        deServidor = false;
        snaps = await Promise.all(partes.map(r => getDocFromCache(r).catch(() => null)));
        if (snaps.every(x => !x)) throw e;
    }
    const mapas = snaps.map(x => x?.get('jugadores') || {});
    let mapa = unir(mapas);
    // Mientras no se reparta el documento único de antes (lo hace el panel o la app), se usa ese
    if (!Object.keys(mapa).length) {
        mapa = (await getDoc(doc(db, 'resumen', 'jugadores')).catch(() => null))?.get('jugadores') || {};
    }
    const jugadores = Object.entries(mapa)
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

/** { jugadorId: goles en la Copa }. Si falla, el juego sigue sin el dato. */
export async function cargarGoleadores() {
    try {
        const snap = await getDoc(goleadoresRef);
        return snap.get('goles') || {};
    } catch (e) {
        console.warn('Sin goleadores de la Copa', e);
        return {};
    }
}

/** Máximo de goles por jugador en una escritura (lo mismo que piden las reglas). */
export const MAX_GOLES_ESCRITURA = 60;

/**
 * Suma los goles de un torneo o reto ({ jugadorId: goles }): una escritura por cada 6 jugadores que
 * anotaron, de 1 a 60 goles cada uno (como piden las reglas). Regresa true si se guardó todo.
 */
export async function sumarGoles(golesPor) {
    const ids = Object.keys(golesPor).filter(id => golesPor[id] >= 1);
    try {
        for (let i = 0; i < ids.length; i += 6) {
            const grupo = ids.slice(i, i + 6);
            const goles = Object.fromEntries(grupo.map(id => [id, increment(Math.min(MAX_GOLES_ESCRITURA, golesPor[id]))]));
            await setDoc(goleadoresRef, { goles, ultimos: grupo }, { merge: true });
        }
        return true;
    } catch (e) {
        console.warn('No se sumaron los goles', e);
        return false;
    }
}

/** Las 10 mejores puntuaciones, de mayor a menor (2 minutos en caché). `fresco` = leer de nuevo. */
export async function cargarTop(fresco = false) {
    const guardado = !fresco && deCache('copaTop');
    if (guardado) return guardado;
    const snap = await getDocs(query(puntuacionesRef, orderBy('puntos', 'desc'), limit(10)));
    const top = snap.docs.map(d => ({ id: d.id, ...d.data(), fecha: null }));
    aCache('copaTop', top);
    return top;
}

/** Guarda una puntuación del top 10 con los marcadores del torneo (las reglas revisan los topes). */
export async function guardarPuntuacion({ nombre, puntos, ganados, campeon, equipo, marcadores, goles }) {
    const r = await addDoc(puntuacionesRef, { nombre, puntos, ganados, campeon, equipo, marcadores, goles, fecha: serverTimestamp() });
    olvidar('copaTop');
    return r;
}

/** Top 10 del reto de un día (AAAAMMDD), 2 minutos en caché. */
export async function cargarTopReto(dia, fresco = false) {
    const clave = `copaReto${dia}`;
    const guardado = !fresco && deCache(clave);
    if (guardado) return guardado;
    const snap = await getDocs(query(retoRef, where('dia', '==', dia), orderBy('puntos', 'desc'), limit(10)));
    const top = snap.docs.map(d => ({ id: d.id, ...d.data(), fecha: null }));
    aCache(clave, top);
    return top;
}

/** Guarda una puntuación del reto del día. */
export async function guardarReto({ nombre, puntos, goles, marcador, dia }) {
    const r = await addDoc(retoRef, { nombre, puntos, goles, marcador, dia, fecha: serverTimestamp() });
    olvidar(`copaReto${dia}`);
    return r;
}

/** Top 5 de puntuaciones y goleadores de la Copa para la TV del local (se pide cada 2 horas). */
export async function datosCopaTV() {
    const [top, gol] = await Promise.all([
        getDocs(query(puntuacionesRef, orderBy('puntos', 'desc'), limit(5))),
        getDoc(goleadoresRef),
    ]);
    return { top: top.docs.map(d => d.data()), goles: gol.get('goles') || {} };
}
