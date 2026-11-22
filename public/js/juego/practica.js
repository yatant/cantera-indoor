// Copa Cantera: partido de práctica (opcional, solo se ofrece la primera vez que alguien juega).
// Pasos que se van cumpliendo con lo que pasa en el partido. Lógica pura (pruebas en juego.test.mjs).
import { dist } from './cancha.js';

/** Se guarda en el teléfono cuando ya se ofreció la práctica (aceptada o no). */
export const CLAVE_PRACTICA = 'copaCanteraPractica';
/** Duración del partido de práctica (segundos). */
export const DURACION_PRACTICA = 150;

/**
 * Cada paso: texto (con los botones) y `cumple(evento, partido, memoria)` que dice si ya se hizo.
 * `memoria` guarda lo que haga falta entre cuadros (p. ej. dónde empezó a moverse).
 */
export const PASOS = [
    {
        texto: 'Desliza el dedo en la mitad izquierda para <b>moverte</b>',
        cumple: (e, p, m) => {
            const j = p.jugadores[p.controlado];
            if (!j) return false;
            if (!m.inicio) m.inicio = { x: j.x, y: j.y, i: j.i };
            if (m.inicio.i !== j.i) m.inicio = { x: j.x, y: j.y, i: j.i };
            return dist(j, m.inicio) > 4;
        },
    },
    {
        texto: 'Mantén <b>Correr</b> mientras te mueves (gasta energía)',
        cumple: (e, p, m) => {
            if (p.sprint) m.corrio = (m.corrio || 0) + 1;
            return (m.corrio || 0) > 60;
        },
    },
    {
        texto: 'Toca <b>Pase</b> para pasarla a un compañero (sigue la flecha amarilla)',
        cumple: (e) => e.tipo === 'jugada' && e.clave === 'paseCompleto' && e.humano,
    },
    {
        texto: 'Mantén <b>Pase</b> y suelta: <b>pase al hueco</b>, adelante de tu compañero',
        cumple: (e) => e.tipo === 'jugada' && e.clave === 'paseHueco' && e.humano,
    },
    {
        texto: 'Mantén <b>Tiro</b> para cargar y suelta para tirar a la portería',
        cumple: (e) => e.tipo === 'jugada' && e.clave === 'tiro' && e.humano,
    },
    {
        texto: 'Vaselina: apunta <b>hacia atrás</b> (a la izquierda) y suelta <b>Tiro</b>',
        cumple: (e) => e.tipo === 'jugada' && e.clave === 'vaselina' && e.humano,
    },
    {
        texto: 'Sin el balón: <b>Entrada</b> para quitarla (de frente; por detrás es falta)',
        cumple: (e) => e.tipo === 'jugada' && (e.clave === 'robo' || e.clave === 'intercepcion') && e.eq === 0,
    },
    {
        texto: '¡Listo! Ya sabes jugar. Termina la práctica o sigue jugando',
        cumple: () => false,
    },
];

/** Estado de la práctica: en qué paso va y su memoria. */
export function crearPractica() {
    return { paso: 0, memoria: {}, terminada: false };
}

/**
 * Revisa un evento del motor (o `null` en cada cuadro, para los pasos que miran el partido).
 * Regresa true si avanzó de paso.
 */
export function avanzarPractica(pr, evento, partido) {
    if (pr.paso >= PASOS.length - 1) { pr.terminada = true; return false; }
    if (!PASOS[pr.paso].cumple(evento || {}, partido, pr.memoria)) return false;
    pr.paso++;
    pr.memoria = {};
    if (pr.paso >= PASOS.length - 1) pr.terminada = true;
    return true;
}
