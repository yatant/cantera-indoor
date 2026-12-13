// Quiniela de la semana: cada quien pronostica local (L), empate (E) o visitante (V) de los partidos
// que aún no empiezan. Todo se guarda en el navegador (localStorage): sin cuenta y sin lecturas ni
// escrituras en Firestore. El empate es al terminar el tiempo de juego (antes del desempate).

export const CLAVE_QUINIELA = 'quiniela';
export const SIGNOS = ['L', 'E', 'V'];
/** Semanas que se guardan (las más viejas se borran solas). */
export const SEMANAS_GUARDADAS = 8;

/** Clave de un partido en la quiniela: semana, cancha y horario (el mismo horario se repite cada semana). */
export const clavePronostico = (semana, cancha, key) => `${semana}|${cancha}|${key}`;

/** L, E o V según el marcador [local, visitante] del partido de la jornada. */
export const signoDe = (marcador) => {
    if (!marcador) return null;
    const [l, v] = marcador;
    return l > v ? 'L' : l < v ? 'V' : 'E';
};

/** Hora de inicio del partido (fecha del día de la semana + hora "HH:MM"). */
export function inicioDe(fecha, hora) {
    if (!fecha || !/^\d{1,2}:\d{2}/.test(hora || '')) return null;
    const [h, m] = hora.split(':').map(Number);
    return new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate(), h, m);
}

/** Ya no se puede pronosticar: el partido empezó, está en vivo o ya terminó. */
export function cerrado({ fecha, hora, finalizado = false, enVivo = false }, ahora = Date.now()) {
    if (finalizado || enVivo) return true;
    const inicio = inicioDe(fecha, hora);
    return !inicio || inicio.getTime() <= ahora;
}

/**
 * Cómo va la quiniela de una semana. [partidos]: [{ clave, marcador|null, finalizado }].
 * { aciertos, calificados, pronosticados, total, detalle: { [clave]: 'ok' | 'mal' | null } }
 */
export function calificar(pronosticos, partidos) {
    const detalle = {};
    let aciertos = 0, calificados = 0, pronosticados = 0;
    (partidos || []).forEach(p => {
        const elegido = pronosticos?.[p.clave];
        if (elegido) pronosticados++;
        const real = p.finalizado ? signoDe(p.marcador) : null;
        if (!elegido || !real) { detalle[p.clave] = null; return; }
        calificados++;
        if (elegido === real) { aciertos++; detalle[p.clave] = 'ok'; }
        else detalle[p.clave] = 'mal';
    });
    return { aciertos, calificados, pronosticados, total: (partidos || []).length, detalle };
}

/** [año, semana] de "2026-W50" para ordenar (como texto, W8 quedaría después de W50). */
const numSemana = (s) => { const m = /^(\d{4})-W(\d+)$/.exec(s || ''); return m ? +m[1] * 100 + +m[2] : 0; };

/** Quita los pronósticos de semanas viejas y los valores raros (lo guardado no crece sin fin). */
export function limpiar(pronosticos, semanas = SEMANAS_GUARDADAS) {
    const entradas = Object.entries(pronosticos || {}).filter(([k, v]) => SIGNOS.includes(v) && k.split('|').length === 3);
    const lista = [...new Set(entradas.map(([k]) => k.split('|')[0]))].sort((a, b) => numSemana(b) - numSemana(a)).slice(0, semanas);
    return Object.fromEntries(entradas.filter(([k]) => lista.includes(k.split('|')[0])));
}

/** Texto para compartir: "Mi quiniela de la semana 50 en Fútbol rápido: 5 de 7 aciertos". */
export function textoQuiniela({ semana, cancha, aciertos, calificados, url }) {
    const n = (semana || '').split('-W')[1] || '';
    const cuenta = calificados ? `${aciertos} de ${calificados} ${calificados === 1 ? 'acierto' : 'aciertos'}` : 'ya hice mis pronósticos';
    return `Mi quiniela de la semana ${n} en ${cancha}: ${cuenta}. ¿Le atinas más? ${url || ''}`.trim();
}

// ---------- Historial: semanas pasadas con lo ya guardado (0 lecturas) ----------

/** Donde se guardan los equipos de cada partido pronosticado, para calificar semanas pasadas. */
export const CLAVE_FICHAS_QUINIELA = 'quinielaPartidos';

/** Fecha "AAAA-MM-DD" (local) de un Date. */
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * Lo mínimo de un partido para calificarlo después sin leer la jornada:
 * { l, v, t (torneoId), n (torneo), d (día), h (hora), s (domingo de la semana, AAAA-MM-DD) }.
 */
export function fichaPartido(p, inicioSemana) {
    return { l: p.local || '', v: p.visitor || '', t: p.torneoId || '', n: p.torneo || '', d: p.dia || '', h: p.hora || '', s: inicioSemana ? ymd(inicioSemana) : '' };
}

/** Solo las fichas que aún tienen pronóstico (lo guardado no crece sin fin). */
export function limpiarFichas(fichas, pronosticos) {
    return Object.fromEntries(Object.entries(fichas || {}).filter(([k, f]) => pronosticos?.[k] && f && f.l && f.v));
}

/**
 * Semanas pasadas (sin la actual), de la más reciente a la más vieja:
 * [{ semana, cancha, inicio (Date|null), total, calificados, aciertos, partidos: [{ clave, ficha, elegido, marcador, real, estado }] }].
 * [resultadoDe(ficha)] da el marcador [local, visitante] o null (sin resultado o torneo ya no cargado).
 * estado: 'ok' | 'mal' | 'pendiente' (sin resultado) | 'sinDatos' (pronóstico viejo sin ficha).
 */
export function historialQuiniela(pronosticos, fichas, resultadoDe, semanaActual) {
    const grupos = {};
    Object.entries(pronosticos || {}).forEach(([clave, elegido]) => {
        const [semana, cancha, key] = clave.split('|');
        if (!semana || !cancha || semana === semanaActual || !SIGNOS.includes(elegido)) return;
        const g = grupos[semana + '|' + cancha] ??= { semana, cancha, inicio: null, partidos: [] };
        const ficha = fichas?.[clave] || null;
        if (ficha?.s && !g.inicio) { const [a, m, d] = ficha.s.split('-').map(Number); g.inicio = new Date(a, m - 1, d); }
        const marcador = ficha ? resultadoDe(ficha) : null;
        const real = signoDe(marcador);
        const estado = !ficha ? 'sinDatos' : !real ? 'pendiente' : real === elegido ? 'ok' : 'mal';
        g.partidos.push({ clave, key, ficha, elegido, marcador, real, estado });
    });
    const orden = (k) => { const [d, h] = (k || '').split('-'); return ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'].indexOf(d) * 10000 + (h || '').replace(':', '') * 1; };
    return Object.values(grupos).map(g => {
        g.partidos.sort((a, b) => orden(a.key) - orden(b.key));
        const calificados = g.partidos.filter(p => p.estado === 'ok' || p.estado === 'mal').length;
        const aciertos = g.partidos.filter(p => p.estado === 'ok').length;
        return { ...g, total: g.partidos.length, calificados, aciertos };
    }).sort((a, b) => numSemana(b.semana) - numSemana(a.semana) || a.cancha.localeCompare(b.cancha));
}
