// Copa Cantera: resumen de un partido al terminar: estadísticas de los dos equipos, el jugador del
// partido y el mapa de tiros. Lee lo que el motor juntó (`partido.stats`, `partido.registro` y
// `partido.mapaTiros`). Lógica pura (pruebas en scripts/juego.test.mjs).

/** Puntos de cada acción para elegir al jugador del partido. */
export const VALOR_MVP = { goles: 10, asistencias: 6, atajadas: 3, robos: 2, tiros: 1, supers: 1, faltas: -1, amarillas: -2, rojas: -5 };
const TEXTO_MVP = [['goles', 'gol', 'goles'], ['asistencias', 'asistencia', 'asistencias'], ['atajadas', 'atajada', 'atajadas'], ['robos', 'robo', 'robos']];

/**
 * Filas de estadísticas: [{ clave, nombre, valores: [eq0, eq1], textos: [eq0, eq1] }].
 * La posesión va en porcentaje (suma 100).
 */
export function estadisticasPartido(partido) {
    const s = partido.stats || {};
    const par = (a) => [Number(a?.[0]) || 0, Number(a?.[1]) || 0];
    const [p0, p1] = par(s.posesion);
    const total = p0 + p1;
    const pos0 = total > 0 ? Math.round(p0 / total * 100) : 50;
    const filas = [
        { clave: 'posesion', nombre: 'Posesión', valores: [pos0, 100 - pos0], textos: [`${pos0}%`, `${100 - pos0}%`] },
        { clave: 'tiros', nombre: 'Tiros', valores: par(s.tiros) },
        { clave: 'tirosPuerta', nombre: 'Tiros a puerta', valores: par(s.tirosPuerta) },
        { clave: 'pases', nombre: 'Pases completos', valores: par(s.pases) },
        { clave: 'faltas', nombre: 'Faltas', valores: par(s.faltas) },
        { clave: 'tarjetas', nombre: 'Tarjetas', valores: [par(s.amarillas)[0] + par(s.rojas)[0], par(s.amarillas)[1] + par(s.rojas)[1]] },
    ];
    return filas.map(f => ({ ...f, textos: f.textos || f.valores.map(String) }));
}

/**
 * Jugador del partido: el de más puntos según `VALOR_MVP` con lo que hizo en este partido (de los
 * dos equipos; en empate, el que anotó más y luego el del equipo que ganó). null si nadie hizo nada.
 * Regresa { i, nombre, eq, puntos, detalle } (detalle: "2 goles · 1 asistencia").
 */
export function jugadorDelPartido(partido) {
    const porId = new Map(partido.jugadores.filter(j => j.s?.id).map(j => [String(j.s.id), j]));
    const ganador = partido.goles[0] > partido.goles[1] ? 0 : partido.goles[1] > partido.goles[0] ? 1 : null;
    let mejor = null;
    for (const [id, r] of Object.entries(partido.registro || {})) {
        const j = porId.get(String(id));
        if (!j) continue;
        const puntos = Object.entries(VALOR_MVP).reduce((t, [k, v]) => t + (r[k] || 0) * v, 0);
        if (puntos <= 0) continue;
        const candidato = { j, r, puntos };
        if (!mejor || puntos > mejor.puntos
            || (puntos === mejor.puntos && (r.goles || 0) > (mejor.r.goles || 0))
            || (puntos === mejor.puntos && (r.goles || 0) === (mejor.r.goles || 0) && j.eq === ganador && mejor.j.eq !== ganador)) {
            mejor = candidato;
        }
    }
    if (!mejor) return null;
    const detalle = TEXTO_MVP.filter(([k]) => mejor.r[k] > 0)
        .map(([k, uno, varios]) => `${mejor.r[k]} ${mejor.r[k] === 1 ? uno : varios}`).join(' · ');
    return { i: mejor.j.i, nombre: mejor.j.nombre, eq: mejor.j.eq, puntos: mejor.puntos, detalle };
}

/** Resultados posibles de un tiro en el mapa (con su color y texto). */
export const RESULTADOS_TIRO = {
    gol: { nombre: 'Gol', color: '#22c55e' },
    atajada: { nombre: 'Atajado', color: '#facc15' },
    poste: { nombre: 'Poste', color: '#f97316' },
    bloqueado: { nombre: 'Bloqueado', color: '#94a3b8' },
    fuera: { nombre: 'Afuera', color: '#ef4444' },
};

/** Cuántos tiros del equipo `eq` terminaron en cada resultado: { gol: 2, atajada: 1, … }. */
export function conteoTiros(mapa, eq) {
    const c = Object.fromEntries(Object.keys(RESULTADOS_TIRO).map(k => [k, 0]));
    for (const t of mapa || []) if (t.eq === eq && c[t.r] !== undefined) c[t.r]++;
    return c;
}
