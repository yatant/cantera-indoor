// Días y horarios de juego (igual que Horarios.kt). Funciones puras.
import { DIAS as DIAS_SEMANA } from '../../public-index/utils.js';
export { DIAS, obtenerIdSemana, diaDeHoy, diaDeJuego } from '../../public-index/utils.js';

/** Horarios por día de cada cancha (las canchas nuevas copian los de fútbol rápido, igual que la app). */
export const ESQUEMA = {
    Lunes: ['15:00', '15:50', '16:40', '17:30', '18:20', '19:10', '20:00', '20:50', '21:40'],
    Martes: ['15:30', '16:45', '18:00', '18:50', '19:40', '20:30', '21:20', '22:10'],
    'Miércoles': ['15:30', '16:45', '18:00', '18:50', '19:40', '20:30', '21:20', '22:10'],
    Jueves: ['15:15', '16:15', '17:10', '18:00', '18:50', '19:40', '20:30', '21:20', '22:10'],
    Viernes: ['15:00', '15:50', '16:40', '17:30', '18:20', '19:10', '20:00', '20:50', '21:40'],
    'Sábado': ['09:00', '10:00', '10:50', '11:40', '12:30', '13:20', '14:10', '15:00', '16:00', '16:50', '17:40', '18:30', '19:20', '20:20'],
};
export const esquemaDe = () => ESQUEMA;

/** Clave de slot en Firestore: "Lunes-15:00". */
export const slotKey = (dia, hora) => `${dia}-${hora}`;
export const diaDeSlot = (k) => k.slice(0, k.indexOf('-'));
export const horaDeSlot = (k) => k.slice(k.indexOf('-') + 1);

/** Horarios de esta semana (domingo a sábado) que ya empezaron a la hora [ahora]. Igual que Horarios.pasados de la app. */
export const horariosPasados = (ahora = new Date()) => {
    const hoy = ahora.getDay() - 1, hora = `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`;
    return new Set(DIAS_SEMANA.flatMap((d, i) => ESQUEMA[d].filter(h => i < hoy || (i === hoy && h <= hora)).map(h => slotKey(d, h))));
};

/** Número para ordenar semanas ("2026-W5" → 202605); null si no es un id válido. */
export const ordenSemana = (id) => { const m = /^(\d{4})-W(\d{1,2})$/.exec(id || ''); return m ? Number(m[1]) * 100 + Number(m[2]) : null; };
