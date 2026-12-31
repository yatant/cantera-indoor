// Empalmes entre canchas por jugadores: un jugador no puede jugar en una cancha mientras otro equipo suyo juega en
// otra (cada partido dura 50 minutos; los torneos cortos pueden empezar a cualquier hora). Se revisan las plantillas
// de los torneos activos (no hay que ligar nada a mano). Funciones puras; igual que domain/Empalmes.kt de la app.
import { normalizarNombre } from '../comun/nombres.js';
import { canchaDe } from '../../public-index/canchas.js';
import { clavesChocan, posibles, semanaDeFecha, claveJornada } from '../../public-index/torneo-corto.js';

export const clave = (n) => normalizarNombre(n);
const idJugador = (j) => j.jugadorId || `n:${normalizarNombre(j.nombre)}`;

/** «Ana», «Ana y Beto», «Ana, Beto y Caro», «Ana, Beto, Caro y 2 más». */
export function listaNombres(nombres) {
    if (nombres.length <= 1) return nombres.join('');
    if (nombres.length <= 3) return `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`;
    return `${nombres.slice(0, 3).join(', ')} y ${nombres.length - 3} más`;
}

/** Texto del aviso: «Ana y Beto (Tigres) ya juegan en 7 vs 7 a esta hora con Leones». */
export const textoEmpalme = (e) =>
    `${listaNombres(e.jugadores)} (${e.equipo}) ${e.jugadores.length === 1 ? 'ya juega' : 'ya juegan'} en ${canchaDe(e.cancha).corto} a esta hora con ${e.otro}`;

/**
 * Por horario, los equipos de [canchaId] que comparten jugadores con un equipo que ya juega a esa hora en
 * otra cancha. [torneos]: los activos de todas las canchas. [otrasJornadas]: { canchaId: { slot: { local, visitor } } }.
 * [horarios]: claves de esta cancha que también se revisan contra partidos que empiezan a otra hora pero se enciman. De un
 * partido de torneo corto sin equipos definidos cuentan todos los que podrían jugarlo.
 * Regresa { slot: [{ equipo, otro, cancha, jugadores: [nombres] }] }.
 */
export function ocupados(canchaId, torneos, otrasJornadas, horarios = []) {
    const porCancha = {};
    for (const t of torneos.filter(t => t.status !== 'inactivo')) {
        const c = canchaDe(t.cancha).id;
        for (const e of t.equipos || []) {
            const lista = (porCancha[c] ??= []);
            let eq = lista.find(x => clave(x.equipo) === clave(e.nombre));
            if (!eq) lista.push(eq = { equipo: e.nombre, jugadores: new Map() });
            for (const j of e.jugadores || []) eq.jugadores.set(idJugador(j), j.nombre);
        }
    }
    const aqui = porCancha[canchaId] || [];
    const r = {};
    for (const [c, jornada] of Object.entries(otrasJornadas)) {
        if (c === canchaId) continue;
        for (const [slot, p] of Object.entries(jornada || {})) {
            const slots = [slot, ...horarios.filter(h => h !== slot && clavesChocan(h, slot))];
            for (const nombre of equiposDe(p, torneos)) {
                const otro = (porCancha[c] || []).find(x => clave(x.equipo) === clave(nombre));
                if (!otro) continue;
                for (const a of aqui) {
                    const jugadores = [...a.jugadores].filter(([id]) => otro.jugadores.has(id)).map(([, n]) => n);
                    if (!jugadores.length) continue;
                    for (const k of slots) if (!r[k]?.some(e => e.equipo === a.equipo && e.otro === otro.equipo && e.cancha === c)) (r[k] ??= []).push({ equipo: a.equipo, otro: otro.equipo, cancha: c, jugadores });
                }
            }
        }
    }
    return r;
}

/** Equipos de un partido; si es de un torneo corto y falta definirlos, los que podrían jugarlo. */
function equiposDe(p, torneos) {
    const corto = p.porDefinir && torneos.find(t => t.id === p.torneoId)?.corto;
    // Los lados pueden venir como en el tablero ('TIGRES') o como están guardados ({ nombre: 'TIGRES' })
    return corto ? posibles(corto.partidos || [], p.corto) : [p.local, p.visitor].map(x => (typeof x === 'object' ? x?.nombre : x)).filter(Boolean);
}

/**
 * Para el calendario de un torneo corto ([torneo], con su cancha, equipos y corto.horarios): a qué horas no pueden jugar sus
 * equipos porque tienen jugadores en otra cancha. [jornadas]: { semana: { cancha: partidos } }.
 * Regresa { '2027-01-15 10:00': [{ equipo, otro, cancha, jugadores }] }.
 */
export function ocupadosCorto(torneo, torneos, jornadas) {
    const r = {}, todos = [...torneos.filter(t => t.id !== torneo.id), { ...torneo, status: 'activo' }];
    for (const [semana, otras] of Object.entries(jornadas)) {
        const suyos = torneo.corto.horarios.filter(h => semanaDeFecha(h.slice(0, 10)) === semana);
        const o = ocupados(canchaDe(torneo.cancha).id, todos, otras, suyos.map(h => claveJornada(h.slice(0, 10), h.slice(11))));
        for (const h of suyos) {
            const l = (o[claveJornada(h.slice(0, 10), h.slice(11))] || []).filter(e => (torneo.equipos || []).some(x => clave(x.nombre) === clave(e.equipo)));
            if (l.length) r[h] = l;
        }
    }
    return r;
}

/** Para el autogenerador: { slot: Set(nombres normalizados) }. */
export const bloqueos = (ocup) => Object.fromEntries(Object.entries(ocup).map(([k, l]) => [k, new Set(l.map(e => clave(e.equipo)))]));

/** Empalmes de un partido de [local] contra [visitor] en [slot]. */
export function empalmesDe(slot, local, visitor, ocup) {
    const eq = new Set([local, visitor].filter(Boolean).map(clave));
    return (ocup[slot] || []).filter(e => eq.has(clave(e.equipo)));
}

/** Partidos del tablero que se empalman con otra cancha: { slot: [empalmes] }. */
export const choques = (partidos, ocup) => Object.fromEntries(Object.entries(partidos)
    .map(([k, p]) => [k, empalmesDe(k, p.local, p.visitor, ocup)]).filter(([, l]) => l.length));

/** Aviso al autogenerar si quedaron partidos con jugadores que también juegan en otra cancha a esa hora ('' si no). */
export const avisoJugadores = (n) => n === 0 ? ''
    : ` Ojo: ${n === 1 ? '1 partido tiene' : `${n} partidos tienen`} jugadores que también juegan en otra cancha a esa hora.`;
