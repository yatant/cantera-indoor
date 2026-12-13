/**
 * Piezas para la afición en la web pública: cara a cara, zona de liguilla, resumen de la semana,
 * goles por partido del jugador, puntaje de la quiniela y avisos de Mi equipo.
 * Funciones puras: salen de lo que la web ya tiene cargado (no hacen consultas nuevas).
 * Pruebas: scripts/web-publica.test.mjs.
 */
import { normalizar } from './utils.js';
import { golesDe, ganadorDe } from './stats-engine.js';

/**
 * Balance de los partidos entre dos equipos, desde el punto de vista de [a].
 * [historial]: juegos del torneo ({ local, visitor } con jugadores y goles).
 */
export function resumenCaraACara(historial, a) {
    const r = { partidos: 0, ganaA: 0, ganaB: 0, empates: 0, golesA: 0, golesB: 0 };
    (historial || []).forEach(g => {
        if (!g?.local || !g?.visitor) return;
        const esLocal = normalizar(g.local.nombre) === normalizar(a);
        const propio = esLocal ? g.local : g.visitor, rival = esLocal ? g.visitor : g.local;
        r.partidos++;
        r.golesA += golesDe(propio);
        r.golesB += golesDe(rival);
        const ganador = ganadorDe(g);
        if (!ganador) r.empates++;
        else if (normalizar(ganador) === normalizar(a)) r.ganaA++;
        else r.ganaB++;
    });
    return r;
}

/**
 * Dónde está [equipo] respecto a la zona de liguilla (los primeros [zona] lugares de la tabla).
 * Devuelve null si el equipo no está en la tabla o nadie ha jugado.
 * - dentro: true si está en zona; ventaja: puntos sobre el primero fuera de la zona.
 * - fuera: puntos que le faltan para alcanzar al último lugar de la zona.
 */
export function zonaDeEquipo(tabla, zona, equipo) {
    const t = tabla || [];
    const i = t.findIndex(f => normalizar(f.nombre) === normalizar(equipo));
    if (i < 0 || !t.some(f => f.pj > 0) || !(zona > 0) || t.length <= zona) return null;
    const pts = (k) => t[k]?.pts || 0;
    if (i < zona) {
        const ventaja = pts(i) - pts(zona);
        return { posicion: i + 1, dentro: true, ventaja, texto: ventaja > 0 ? `En zona de liguilla · ${ventaja} ${ventaja === 1 ? 'pt' : 'pts'} sobre el ${zona + 1}º` : 'En zona de liguilla, empatado con el de abajo' };
    }
    const faltan = pts(zona - 1) - pts(i);
    return { posicion: i + 1, dentro: false, faltan, texto: faltan > 0 ? `A ${faltan} ${faltan === 1 ? 'pt' : 'pts'} de la zona de liguilla` : 'Empatado en puntos con el último lugar de la zona' };
}

/**
 * Lo mejor de la semana con los partidos que ya tienen marcador:
 * partido con más goles, la goleada (mayor diferencia) y el jugador con más goles.
 * [partidos]: los de la jornada; [marcadorDe](p) → [local, visitante] | null;
 * [goleadoresDe](p) → [{ nombre, jugadorId, goles, equipo }].
 */
export function resumenDeSemana(partidos, marcadorDe, goleadoresDe) {
    const jugados = (partidos || []).map(p => ({ p, m: marcadorDe(p) })).filter(x => x.m && x.p.finalizado);
    if (!jugados.length) return null;
    const total = (x) => x.m[0] + x.m[1];
    const dif = (x) => Math.abs(x.m[0] - x.m[1]);
    const masGoles = [...jugados].sort((a, b) => total(b) - total(a))[0];
    const goleada = [...jugados].filter(x => dif(x) >= 3).sort((a, b) => dif(b) - dif(a) || total(b) - total(a))[0] || null;

    const porJugador = {};
    jugados.forEach(({ p }) => (goleadoresDe(p) || []).forEach(j => {
        if (!(j.goles > 0)) return;
        const k = j.jugadorId || 'n:' + normalizar(j.nombre) + '|' + normalizar(j.equipo);
        porJugador[k] ??= { nombre: j.nombre, jugadorId: j.jugadorId || null, equipo: j.equipo, goles: 0 };
        porJugador[k].goles += j.goles;
    }));
    const figura = Object.values(porJugador).sort((a, b) => b.goles - a.goles || a.nombre.localeCompare(b.nombre))[0] || null;
    const goles = jugados.reduce((s, x) => s + total(x), 0);
    return {
        jugados: jugados.length, goles,
        promedio: Math.round((goles / jugados.length) * 10) / 10,
        masGoles: total(masGoles) > 0 ? { p: masGoles.p, m: masGoles.m, goles: total(masGoles) } : null,
        goleada: goleada && goleada.p !== masGoles.p ? { p: goleada.p, m: goleada.m, diferencia: dif(goleada) } : null,
        figura: figura && figura.goles >= 2 ? figura : null,
    };
}

/**
 * Goles del jugador en sus últimos [n] partidos, del más viejo al más reciente (para la minigráfica).
 * [partidos]: del más reciente al más viejo (como historialJugador).
 */
export function serieDeGoles(partidos, n = 10) {
    const ult = (partidos || []).slice(0, n).reverse();
    const max = Math.max(1, ...ult.map(m => m.goles || 0));
    const mejor = (partidos || []).reduce((b, m) => (!b || (m.goles || 0) > (b.goles || 0) ? m : b), null);
    return {
        barras: ult.map(m => ({ goles: m.goles || 0, alto: Math.round(((m.goles || 0) / max) * 100), rival: m.rival, resultado: m.resultado, mvp: !!m.mvp })),
        max,
        conGol: ult.filter(m => m.goles > 0).length,
        mejor: mejor && mejor.goles > 0 ? mejor : null,
    };
}

/**
 * Puntaje de la quiniela con las semanas pasadas ([historial], de historialQuiniela) y la actual
 * ([actual]: { aciertos, calificados }). La racha cuenta semanas seguidas (de la más reciente
 * hacia atrás) con al menos la mitad de aciertos.
 */
export function puntajeQuiniela(historial, actual = null) {
    const semanas = (historial || []).filter(h => h.calificados > 0);
    const todas = actual?.calificados ? [{ aciertos: actual.aciertos, calificados: actual.calificados, actual: true }, ...semanas] : semanas;
    if (!todas.length) return null;
    const aciertos = todas.reduce((s, h) => s + h.aciertos, 0);
    const calificados = todas.reduce((s, h) => s + h.calificados, 0);
    const pct = (h) => h.aciertos / h.calificados;
    const mejor = semanas.length ? [...semanas].sort((a, b) => pct(b) - pct(a) || b.aciertos - a.aciertos)[0] : null;
    let racha = 0;
    for (const h of todas) { if (pct(h) >= 0.5) racha++; else break; }
    return {
        semanas: todas.length, aciertos, calificados,
        porcentaje: Math.round((aciertos / calificados) * 100),
        mejor, racha,
    };
}

/** Lo que se compara del partido en vivo de Mi equipo: { clave, estado, goles: [local, visitante] }. */
export function fotoVivo(vivo) {
    if (!vivo) return null;
    return {
        clave: vivo.partidoKey || `${normalizar(vivo.local?.nombre)}|${normalizar(vivo.visitor?.nombre)}`,
        estado: vivo.status || null,
        local: vivo.local?.nombre || '', visitor: vivo.visitor?.nombre || '',
        goles: [vivo.local?.goles || 0, vivo.visitor?.goles || 0],
    };
}

/**
 * Avisos para Mi equipo al comparar dos fotos del marcador en vivo (antes → ahora):
 * empezó, gol (a favor o en contra) y terminó. Solo para el partido donde juega [equipo].
 */
export function avisosDeVivo(antes, ahora, equipo) {
    const juega = (f) => f && [normalizar(f.local), normalizar(f.visitor)].includes(normalizar(equipo));
    const avisos = [];
    const marcador = (f) => `${f.local} ${f.goles[0]}–${f.goles[1]} ${f.visitor}`;
    if (juega(ahora) && ahora.estado === 'live' && (!antes || antes.clave !== ahora.clave || antes.estado !== 'live')) {
        avisos.push({ tipo: 'inicio', texto: `¡Empezó el partido! ${marcador(ahora)}` });
    } else if (juega(ahora) && antes?.clave === ahora.clave && ahora.estado === 'live') {
        const miLado = normalizar(ahora.local) === normalizar(equipo) ? 0 : 1;
        const aFavor = ahora.goles[miLado] - antes.goles[miLado];
        const enContra = ahora.goles[1 - miLado] - antes.goles[1 - miLado];
        if (aFavor > 0) avisos.push({ tipo: 'gol', texto: `¡Gol de ${equipo}! ${marcador(ahora)}` });
        if (enContra > 0) avisos.push({ tipo: 'golContra', texto: `Gol del rival. ${marcador(ahora)}` });
    }
    if (juega(antes) && antes.estado === 'live' && (!ahora || ahora.clave !== antes.clave || ahora.estado !== 'live')) {
        avisos.push({ tipo: 'final', texto: `Terminó: ${marcador(antes)}` });
    }
    return avisos;
}
