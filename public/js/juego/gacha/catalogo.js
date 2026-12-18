// Juego gacha: catálogo de jugadores. Sale de las estadísticas que la Copa ya calcula con los registros
// reales (estadisticas.js → calcularEstadisticas, sin el bonus de «más elegidos»), así que no se agrega
// nada a Firebase: el juego ya lee resumen/jugadores al abrir. El gacha lo copia en IndexedDB al crear
// la cuenta y después usa esa copia. Lógica pura (pruebas en scripts/gacha.test.mjs).
import { SUPER } from '../superpoderes.js';

/** Los 8 estilos de juego (química, fase 3). Cada jugador tiene uno según su mejor estadística. */
export const ESTILOS = {
    goleador: { nombre: 'Goleador', icono: 'fa-bullseye' },
    contragolpe: { nombre: 'Contragolpe', icono: 'fa-bolt' },
    posesion: { nombre: 'Posesión', icono: 'fa-arrows-spin' },
    muralla: { nombre: 'Muralla', icono: 'fa-shield-halved' },
    tecnico: { nombre: 'Técnico', icono: 'fa-wand-magic-sparkles' },
    presion: { nombre: 'Presión', icono: 'fa-fire' },
    aereo: { nombre: 'Aéreo', icono: 'fa-feather' },
    porteria: { nombre: 'Bajo los palos', icono: 'fa-hand' },
};

/** Jugadas de 1, 2 y 3 puntos por estilo (kit de habilidades; se usan desde la fase 2). */
const JUGADAS = {
    goleador: ['Remate de primera', 'Tiro cruzado', 'Cañonazo'],
    contragolpe: ['Arranque', 'Pase largo', 'Contra letal'],
    posesion: ['Pase corto', 'Pared 1-2', 'Jugada colectiva'],
    muralla: ['Despeje', 'Barrida limpia', 'Cerrojo'],
    tecnico: ['Regate simple', 'Recorte', 'Lujo imparable'],
    presion: ['Presión alta', 'Robo limpio', 'Asfixia'],
    aereo: ['Centro', 'Cabezazo', 'Chilena'],
    porteria: ['Saque largo', 'Achique', 'Atajada imposible'],
};

/** Talento innato: sale de la estadística real más alta del jugador (pestaña Mecanicas, Progreso). */
export const TALENTOS = {
    goles: { nombre: 'Instinto goleador', detalle: 'Mete goles por partido como pocos' },
    experiencia: { nombre: 'Veterano', detalle: 'Muchos partidos y torneos encima' },
    limpio: { nombre: 'Juego limpio', detalle: 'Casi no comete faltas' },
    mvp: { nombre: 'Figura', detalle: 'MVP seguido' },
    campeon: { nombre: 'Ganador', detalle: 'Sabe ganar campeonatos' },
    novato: { nombre: 'Promesa', detalle: 'Recién llegado a la cancha' },
};

const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);

/** Estilo de un jugador: su estadística más alta (desempate fijo en este orden). */
export function estiloDe(j) {
    const opciones = [
        ['goleador', j.tiro], ['contragolpe', j.velocidad], ['posesion', j.pase], ['muralla', j.defensa],
        ['tecnico', j.control], ['porteria', j.porteria - 4],
    ];
    let [mejor, valor] = opciones[0];
    for (const [k, v] of opciones) if (v > valor) { mejor = k; valor = v; }
    // Delantero que también defiende: presión; rápido y goleador parejo: aéreo
    if (mejor === 'muralla' && j.velocidad >= j.defensa - 3) return 'presion';
    if (mejor === 'goleador' && Math.abs(j.tiro - j.velocidad) <= 2 && j.control < j.tiro - 8) return 'aereo';
    return mejor;
}

/** Talento según los registros reales. */
export function talentoDe(registros = {}) {
    const p = num(registros.partidos);
    if (p === 0) return 'novato';
    const golesPartido = num(registros.goles) / (p + 4);
    const candidatos = [
        ['goles', golesPartido / 1.2],
        ['experiencia', (p + 4 * num(registros.torneos)) / 120],
        ['limpio', p >= 10 ? 1 - num(registros.faltas) / (p + 4) - 0.3 : 0],
        ['mvp', num(registros.mvp) / (p + 4) * 4],
        ['campeon', num(registros.campeonatos) / 4],
    ];
    return candidatos.reduce((a, b) => (b[1] > a[1] ? b : a))[0];
}

/** Vínculo (química, fase 3): por ahora la generación según el año de nacimiento. */
export function vinculoDe(anioNacimiento) {
    if (!anioNacimiento || anioNacimiento < 1940) return null;
    return `Generación ${String(Math.floor(anioNacimiento / 10) * 10).slice(2)}`;
}

/**
 * Catálogo del gacha a partir de los jugadores de calcularEstadisticas (y sus registros crudos para la
 * edad). Cada jugador lleva las 6 estadísticas base del motor y además: ataque, defensa, velocidad,
 * estamina, estilo, vínculo, kit (3 jugadas, súper y 2 pasivos) y talento.
 */
export function armarCatalogo(jugadores, crudos = []) {
    const anios = new Map(crudos.map(c => [c.id, c.anioNacimiento]));
    return jugadores.map(j => {
        const estilo = estiloDe(j);
        const estamina = Math.round(Math.max(30, Math.min(99, 45 + (j.registros?.partidos ? Math.min(30, j.registros.partidos / 2) : 0) + (j.velocidad - 50) * 0.4)));
        return {
            id: j.id, nombre: j.nombre,
            tiro: j.tiro, velocidad: j.velocidad, pase: j.pase, defensa: j.defensa, control: j.control, porteria: j.porteria,
            media: j.media, poder: j.poder, poderDef: j.poderDef, super: j.super, registros: j.registros,
            ataque: Math.round(j.tiro * 0.6 + j.control * 0.4),
            defensaTotal: Math.round(j.defensa * 0.7 + j.control * 0.3),
            estamina,
            estilo,
            vinculo: vinculoDe(anios.get(j.id)),
            kit: { jugadas: JUGADAS[estilo], super: SUPER[j.super]?.nombre || '', pasivos: [] },
            talento: talentoDe(j.registros),
        };
    });
}

/** El portero natural de una lista: el que tenga más portería. */
export const mejorPortero = (lista) => lista.reduce((a, b) => (b.porteria > a.porteria ? b : a), lista[0]);
