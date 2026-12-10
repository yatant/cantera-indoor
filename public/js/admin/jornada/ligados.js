// Equipos ligados entre canchas: los horarios son los mismos en todas las canchas, así que un equipo no
// puede jugar en una cancha a la misma hora que su equipo ligado juega en otra. Funciones puras; igual
// que domain/EquiposLigados.kt de la app. Un grupo: { id, nombre, miembros: [{ cancha, equipo }] }.
import { normalizarNombre } from '../comun/nombres.js';
import { CANCHAS, canchaDe } from '../../public-index/canchas.js';

export const clave = (n) => normalizarNombre(n);
const igual = (a, b) => a.cancha === b.cancha && clave(a.equipo) === clave(b.equipo);

/** «Ana», «Ana y Beto», «Ana, Beto y Caro», «Ana, Beto, Caro y 2 más». */
export function listaNombres(nombres) {
    if (nombres.length <= 1) return nombres.join('');
    if (nombres.length <= 3) return `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`;
    return `${nombres.slice(0, 3).join(', ')} y ${nombres.length - 3} más`;
}

/**
 * Texto del aviso: «Tigres ya juega en 7 vs 7 a esta hora (como Tigres FC)», o si el empalme es por
 * jugadores en común: «Ana y Beto (Tigres) ya juegan en 7 vs 7 a esta hora con Leones».
 */
export function textoEmpalme(e) {
    const cancha = canchaDe(e.cancha).corto;
    if (e.jugadores?.length) return `${listaNombres(e.jugadores)} (${e.equipo}) ${e.jugadores.length === 1 ? 'ya juega' : 'ya juegan'} en ${cancha} a esta hora con ${e.ligado}`;
    return clave(e.equipo) === clave(e.ligado)
        ? `${e.equipo} ya juega en ${cancha} a esta hora`
        : `${e.equipo} ya juega en ${cancha} a esta hora (como ${e.ligado})`;
}

/**
 * Por horario, los equipos de [canchaId] que no pueden jugar ahí porque su ligado ya juega a esa hora en
 * otra cancha. [otrasJornadas]: { canchaId: { slot: { local, visitor } } }. Regresa { slot: [{ equipo, ligado, cancha }] }.
 */
export function ocupados(canchaId, grupos, otrasJornadas) {
    const r = {};
    for (const g of grupos) {
        const aqui = (g.miembros || []).filter(m => m.cancha === canchaId);
        if (!aqui.length) continue;
        for (const m of g.miembros) {
            if (m.cancha === canchaId) continue;
            for (const [slot, p] of Object.entries(otrasJornadas[m.cancha] || {})) {
                if (![p.local, p.visitor].filter(Boolean).some(n => clave(n) === clave(m.equipo))) continue;
                for (const a of aqui) (r[slot] ??= []).push({ equipo: a.equipo, ligado: m.equipo, cancha: m.cancha });
            }
        }
    }
    return r;
}

const idJugador = (j) => j.jugadorId || `n:${normalizarNombre(j.nombre)}`;

/**
 * Como [ocupados], pero por jugadores en común (sin necesidad de ligar los equipos): por horario, los equipos
 * de [canchaId] que comparten jugadores con un equipo que ya juega a esa hora en otra cancha.
 * [torneos]: los activos de todas las canchas. Regresa { slot: [{ equipo, ligado, cancha, jugadores: [nombres] }] }.
 */
export function ocupadosPorJugadores(canchaId, torneos, otrasJornadas) {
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
            for (const nombre of [p.local, p.visitor].filter(Boolean)) {
                const otro = (porCancha[c] || []).find(x => clave(x.equipo) === clave(nombre));
                if (!otro) continue;
                for (const a of aqui) {
                    const jugadores = [...a.jugadores].filter(([id]) => otro.jugadores.has(id)).map(([, n]) => n);
                    if (jugadores.length) (r[slot] ??= []).push({ equipo: a.equipo, ligado: otro.equipo, cancha: c, jugadores });
                }
            }
        }
    }
    return r;
}

/** Junta los empalmes por equipos ligados y por jugadores; si el mismo par ya está ligado, queda el aviso de ligados. */
export function juntarOcupados(porLigados, porJugadores) {
    const r = Object.fromEntries(Object.entries(porLigados).map(([k, l]) => [k, [...l]]));
    for (const [slot, l] of Object.entries(porJugadores)) for (const e of l) {
        const lista = (r[slot] ??= []);
        if (!lista.some(x => x.cancha === e.cancha && clave(x.equipo) === clave(e.equipo) && clave(x.ligado) === clave(e.ligado))) lista.push(e);
    }
    return r;
}

/** Aviso al autogenerar si quedaron partidos con jugadores que también juegan en otra cancha a esa hora ('' si no). */
export const avisoJugadores = (n) => n === 0 ? ''
    : ` Ojo: ${n === 1 ? '1 partido tiene' : `${n} partidos tienen`} jugadores que también juegan en otra cancha a esa hora.`;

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

/** Qué tiene mal el grupo, o null si se puede guardar. [otros]: los grupos guardados. */
export function validar(grupo, otros) {
    const miembros = (grupo.miembros || []).filter(m => String(m.equipo || '').trim());
    const canchas = new Set(miembros.map(m => m.cancha));
    if (!String(grupo.nombre || '').trim()) return 'Ponle nombre al grupo.';
    if (canchas.size < 2) return 'Elige equipos de al menos dos canchas.';
    if (miembros.length !== canchas.size) return 'Solo un equipo por cancha.';
    for (const m of miembros) {
        const otro = otros.find(o => o.id !== grupo.id && (o.miembros || []).some(x => igual(x, m)));
        if (otro) return `${m.equipo} (${canchaDe(m.cancha).corto}) ya está ligado en «${otro.nombre}».`;
    }
    return null;
}

/** Al renombrar equipos de un torneo de [canchaId], la liga sigue al nuevo nombre. Regresa solo los grupos que cambian. */
export function renombrar(grupos, canchaId, renombres) {
    const por = Object.fromEntries(Object.entries(renombres).map(([a, b]) => [clave(a), b]));
    return grupos.flatMap(g => {
        let cambio = false;
        const miembros = g.miembros.map(m => {
            const nuevo = m.cancha === canchaId ? por[clave(m.equipo)] : undefined;
            if (nuevo) { cambio = true; return { ...m, equipo: nuevo }; }
            return m;
        });
        return cambio ? [{ ...g, miembros }] : [];
    });
}

/** Mínimo de jugadores en común para sugerir ligar dos equipos de distinta cancha. */
export const MIN_COMPARTIDOS = 1;

export const motivoSugerencia = (s) => [
    s.compartidos === 0 ? null : s.compartidos === 1 ? 'Comparten 1 jugador' : `Comparten ${s.compartidos} jugadores`,
    s.mismoNombre ? 'Mismo nombre' : null,
].filter(Boolean).join(' · ');

/**
 * Sugerencias para ligar: equipos de distintas canchas (torneos activos) que comparten al menos
 * MIN_COMPARTIDOS jugadores o se llaman igual, y que no están ligados. Nunca se ligan solos.
 * Regresa [{ miembros, compartidos, mismoNombre }], un equipo por cancha.
 */
export function sugerencias(torneos, grupos) {
    const ligados = grupos.flatMap(g => g.miembros || []);
    const vistos = new Set();
    const equipos = torneos.filter(t => t.status !== 'inactivo').flatMap(t => (t.equipos || []).map(e => ({
        miembro: { cancha: canchaDe(t.cancha).id, equipo: e.nombre },
        jugadores: new Set((e.jugadores || []).map(j => j.jugadorId || `n:${normalizarNombre(j.nombre)}`)),
    }))).filter(e => !ligados.some(x => igual(x, e.miembro))).filter(e => {
        const k = `${e.miembro.cancha}|${clave(e.miembro.equipo)}`;
        if (vistos.has(k)) return false;
        vistos.add(k); return true;
    });

    const pares = [];
    for (let i = 0; i < equipos.length; i++) for (let j = i + 1; j < equipos.length; j++) {
        const a = equipos[i], b = equipos[j];
        if (a.miembro.cancha === b.miembro.cancha) continue;
        const compartidos = [...a.jugadores].filter(x => b.jugadores.has(x)).length;
        const mismoNombre = clave(a.miembro.equipo) === clave(b.miembro.equipo);
        if (compartidos >= MIN_COMPARTIDOS || mismoNombre) pares.push({ a: i, b: j, compartidos, mismoNombre });
    }
    // Orden estable: más jugadores en común primero, luego los de mismo nombre
    pares.sort((x, y) => (y.compartidos - x.compartidos) || (Number(y.mismoNombre) - Number(x.mismoNombre)));

    const grupoDe = new Map(), armados = [];
    const tieneCancha = (g, i) => g.lista.some(x => equipos[x].miembro.cancha === equipos[i].miembro.cancha);
    for (const p of pares) {
        const ga = grupoDe.get(p.a), gb = grupoDe.get(p.b);
        let g;
        if (ga == null && gb == null) { armados.push({ lista: [p.a, p.b], compartidos: 0, mismoNombre: true }); g = armados.length - 1; }
        else if (ga != null && gb == null && !tieneCancha(armados[ga], p.b)) { g = ga; armados[g].lista.push(p.b); }
        else if (gb != null && ga == null && !tieneCancha(armados[gb], p.a)) { g = gb; armados[g].lista.push(p.a); }
        else continue;
        grupoDe.set(p.a, g); grupoDe.set(p.b, g);
        armados[g].compartidos = Math.max(armados[g].compartidos, p.compartidos);
        armados[g].mismoNombre = armados[g].mismoNombre && p.mismoNombre;
    }
    const orden = CANCHAS.map(c => c.id);
    return armados.map(g => ({
        miembros: g.lista.map(i => equipos[i].miembro).sort((a, b) => orden.indexOf(a.cancha) - orden.indexOf(b.cancha)),
        compartidos: g.compartidos, mismoNombre: g.mismoNombre,
    }));
}
