/**
 * «Renta tu cancha» y horario del pie de la web pública: funciones puras. Las rentas apartadas son privadas
 * (solo las lee el admin), así que aquí solo se sabe qué horas tienen partido publicado en la jornada; las
 * demás se preguntan por WhatsApp. Solo existe en la web pública. Pruebas: scripts/renta.test.mjs.
 */
import { DIAS } from './utils.js';
import { chocanHoras } from './torneo-corto.js';

/** Minutos que dura cada horario (igual que el último horario + 50 min de Horarios.esquema). */
export const DURACION_MIN = 50;

const aMin = (h) => { const [a, b] = String(h).split(':').map(Number); return a * 60 + b; };
const aHora = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/**
 * Horarios de cada día de la semana para una cancha:
 * [{ dia, fecha, horas: [{ hora, estado: 'ocupado' | 'libre' | 'paso', partido? }] }].
 * - ocupado: hay un partido publicado en la jornada ([jornada] = `partidos` del documento de la semana).
 * - paso: ya empezó o pasó (solo esta semana).
 * Las horas de la jornada que no están en el esquema también salen (un partido a mano fuera de lo normal).
 */
export function horariosRenta({ jornada = {}, esquema = {}, fechas = {}, ahora = new Date() } = {}) {
    const t = new Date(ahora).getTime();
    return DIAS.map(dia => {
        const ocupadas = {};
        Object.entries(jornada || {}).forEach(([k, v]) => {
            const i = k.indexOf('-');
            if (i < 0 || k.slice(0, i) !== dia || !v?.visitor?.nombre) return;
            ocupadas[k.slice(i + 1)] = { local: v.local?.nombre || '', visitor: v.visitor.nombre };
        });
        const horas = [...new Set([...(esquema[dia] || []), ...Object.keys(ocupadas)])]
            // Un torneo corto puede jugar a otra hora: la del esquema que se le encima ya no se ofrece
            .filter(h => ocupadas[h] || !Object.keys(ocupadas).some(o => chocanHoras(o, h))).sort((a, b) => aMin(a) - aMin(b));
        const f = fechas[dia];
        return {
            dia,
            fecha: f || null,
            horas: horas.map(hora => {
                const inicio = f ? new Date(f.getFullYear(), f.getMonth(), f.getDate(), ...hora.split(':').map(Number)).getTime() : null;
                const estado = ocupadas[hora] ? 'ocupado' : (inicio != null && inicio <= t ? 'paso' : 'libre');
                return ocupadas[hora] ? { hora, estado, partido: ocupadas[hora] } : { hora, estado };
            }),
        };
    });
}

/** Mensaje para preguntar por WhatsApp si una hora está libre. */
export function mensajeRenta({ cancha, dia, fecha, hora }) {
    const cuando = fecha ? `${dia.toLowerCase()} ${new Date(fecha).getDate()}` : dia.toLowerCase();
    return `Hola, quiero rentar la cancha de ${cancha} el ${cuando} a las ${hora}. ¿Está disponible?`;
}

/**
 * Horario de cada día para el pie: [{ dia, abre, cierra }] con la primera hora de juego y la última +
 * DURACION_MIN; cerrado (abre null) si ese día no tiene horarios. Agrega el domingo al final.
 */
export function horarioSemanal(esquema = {}) {
    return [...DIAS, 'Domingo'].map(dia => {
        const h = (esquema[dia] || []).map(aMin).sort((a, b) => a - b);
        return h.length ? { dia, abre: aHora(h[0]), cierra: aHora(h[h.length - 1] + DURACION_MIN) } : { dia, abre: null, cierra: null };
    });
}
