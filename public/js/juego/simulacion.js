// Copa Cantera: «Simular resultado» del juego gacha. Juega el partido entero sin dibujarlo, con la misma
// lógica de siempre (habilidades, estadísticas, poderes, poder del equipo y azar), y regresa el resultado
// para cerrar el partido como si se hubiera jugado. La pantalla espera 1 segundo y muestra el ganador.
import { crearPartido, paso } from './motor.js';
import { crearPartidoTurnos, simular, resultadoTurnos } from './gacha/turnos.js';

/** Lo que tarda en pantalla la simulación (aunque el cálculo termine antes). */
export const ESPERA_SIMULACION = 1000;
const PASO = 1 / 120;   // el mismo paso fijo del partido en pantalla

/**
 * Partido en tiempo real (Copa del gacha, igual que el torneo): la máquina juega por los dos equipos
 * hasta el final (gol de oro incluido). `alEvento(e, partido)` recibe cada evento (resumen y logros).
 * Regresa el partido terminado (`partido.resultado.empate` = toca penales).
 */
export function simularTiempoReal(opciones, alEvento = null) {
    const partido = crearPartido({ ...opciones, autopiloto: true });
    const tope = Math.ceil((partido.duracion + 120) / PASO) * 2;
    for (let n = 0; partido.fase !== 'fin' && n < tope; n++) {
        paso(partido, PASO, {}, {});
        if (partido.eventos.length) {
            if (alEvento) for (const e of partido.eventos) alEvento(e, partido);
            partido.eventos.length = 0;
        }
    }
    return partido;
}

/**
 * Tanda de penales simulada: 5 por lado y luego muerte súbita. Cada tiro entra según el tiro del que
 * patea contra la portería del portero rival. Regresa true si gana tu equipo.
 */
export function simularPenales(rnd, mios, suyos) {
    const tira = (l, k) => l[1 + (k % Math.max(1, l.length - 1))] || l[0];
    const entra = (tirador, portero) => rnd() < Math.max(0.45, Math.min(0.92, 0.74 + ((tirador?.tiro || 60) - (portero?.porteria || 60)) / 160));
    let a = 0, b = 0;
    for (let k = 0; k < 5; k++) { a += entra(tira(mios, k), suyos[0]); b += entra(tira(suyos, k), mios[0]); }
    for (let k = 5; a === b && k < 60; k++) { a += entra(tira(mios, k), suyos[0]); b += entra(tira(suyos, k), mios[0]); }
    return a === b ? rnd() < 0.5 : a > b;
}

/** Partido por turnos (historia, torre, reto): la máquina elige por los dos; regresa lo que pide cerrarPartido. */
export function simularTurnos(opciones) {
    return resultadoTurnos(simular(crearPartidoTurnos(opciones)));
}
