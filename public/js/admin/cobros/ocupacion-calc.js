// Cobros → Ocupación (solo admin): cuántas horas se usó cada cancha contra las de su horario, y lo que dejaron
// las rentas y el pádel. Funciones puras, espejo de domain/OcupacionCanchas.kt de la app
// (pruebas: scripts/ocupacion.test.mjs ↔ OcupacionCanchasTest.kt).
//
// Lecturas por mes consultado: 1 jornada por semana y cancha de fútbol (~5 × 3), las rentas del mes (una consulta),
// y del pádel la configuración y el documento del mes (2). No lee cobros ni torneos: la liga se cuenta en horas.

/** Si el partido es el último del día, se supone que dura esto (igual que AgendaRentas). */
export const DURACION_PARTIDO_MIN = 50;
export const DURACION_PADEL_MIN = 60;

/** Días de la jornada en el orden de getUTCDay() (en domingo solo hay partidos de torneos cortos). */
const DIAS_JORNADA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
/** Ids del horario del pádel en el orden de getUTCDay(). */
const DIAS_PADEL = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];

export const minutosDe = (h) => { const m = /^(\d{1,2}):(\d{2})$/.exec(h || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };

const dos = (n) => String(n).padStart(2, '0');
const fechaUtc = (iso) => { const [a, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(a, m - 1, d)); };
const isoUtc = (d) => `${d.getUTCFullYear()}-${dos(d.getUTCMonth() + 1)}-${dos(d.getUTCDate())}`;
const sumarDias = (iso, n) => { const d = fechaUtc(iso); d.setUTCDate(d.getUTCDate() + n); return isoUtc(d); };

/** 0 = lunes … 6 = domingo. */
export const indiceDia = (iso) => (fechaUtc(iso).getUTCDay() + 6) % 7;

/** Días que se cuentan del mes "2026-11": todos, o hasta [hoy] si es el mes en curso. */
export function diasDelPeriodo(mes, hoy) {
    const [a, m] = mes.split('-').map(Number);
    const fin = new Date(Date.UTC(a, m, 0)).getUTCDate();
    const ultimo = hoy && hoy.slice(0, 7) === mes ? Number(hoy.slice(8, 10)) : fin;
    return Array.from({ length: ultimo }, (_, i) => `${mes}-${dos(i + 1)}`);
}

/** Domingos con que empiezan las semanas (jornadas) que tocan esos [dias]. */
export function domingosDe(dias) {
    const r = [];
    for (const d of dias) { const dom = sumarDias(d, -fechaUtc(d).getUTCDay()); if (!r.includes(dom)) r.push(dom); }
    return r;
}

/** Horario de la cancha de fútbol ese día: [inicio, fin] en minutos (del primer horario al último + 50), o null. */
export function ventanaFutbol(dia, esquema) {
    const horas = (esquema?.[dia] || []).map(minutosDe).filter(m => m != null).sort((a, b) => a - b);
    return horas.length ? [horas[0], horas[horas.length - 1] + DURACION_PARTIDO_MIN] : null;
}

/** Un partido en ese horario: hasta el siguiente horario del esquema o 50 minutos (el último, o uno fuera del esquema). */
export function intervaloSlot(dia, hora, esquema) {
    const ini = minutosDe(hora);
    if (!(esquema?.[dia] || []).includes(hora)) return [ini, ini + DURACION_PARTIDO_MIN];
    const sig = (esquema?.[dia] || []).map(minutosDe).filter(m => m != null && m > ini);
    return [ini, sig.length ? Math.min(...sig) : ini + DURACION_PARTIDO_MIN];
}

/** Minutos de la unión de [intervalos], separados en dentro y fuera de [ventana]. */
export function unionMinutos(intervalos, ventana) {
    const l = intervalos.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
    const unidos = [];
    for (const [a, b] of l) {
        const u = unidos[unidos.length - 1];
        if (u && a <= u[1]) u[1] = Math.max(u[1], b); else unidos.push([a, b]);
    }
    let total = 0, dentro = 0;
    for (const [a, b] of unidos) {
        total += b - a;
        if (ventana) dentro += Math.max(0, Math.min(b, ventana[1]) - Math.max(a, ventana[0]));
    }
    return { dentro, fuera: total - dentro };
}

/** Horas que se pueden rentar de pádel ese día según el horario (en minutos, en pasos de 1 hora). */
export function ventanaPadel(horarioDia) {
    if (!horarioDia || horarioDia.abierto === false) return null;
    const abre = minutosDe(horarioDia.abre), cierra = horarioDia.cierra === '24:00' ? 1440 : minutosDe(horarioDia.cierra);
    if (abre == null || cierra == null || cierra - abre < DURACION_PADEL_MIN) return null;
    return [abre, abre + Math.floor((cierra - abre) / DURACION_PADEL_MIN) * DURACION_PADEL_MIN];
}

const pct = (parte, total) => (total > 0 ? Math.round((parte * 100) / total) : null);
const nombreDe = (x) => (typeof x === 'string' ? x : x?.nombre) || '';

/**
 * Ocupación del periodo.
 * - [dias]: de diasDelPeriodo. [esquema]: horarios de juego por día (Horarios). [canchas]: de fútbol `[{ id, nombre }]`.
 * - [jornadas]: `[{ canchaId, domingo: '2026-11-08', partidos: { 'Lunes-15:00': { local, visitor } } }]` (solo los
 *   horarios con rival cuentan como ocupados).
 * - [rentas]: documentos de `rentas` (`canchaId`, `fecha`, `inicio`, `minutos`, `precioCent`, `estado`).
 * - [padel]: `{ canchas: [{ id, nombre }], horario: { lunes: { abierto, abre, cierra } … }, apartados: [{ cancha, fecha, inicio, minutos, precioCent }] }`.
 * Regresa una fila por cancha (fútbol primero, luego pádel) y el total.
 */
export function ocupacionCanchas({ dias, esquema, canchas = [], jornadas = [], rentas = [], padel = null }) {
    const enPeriodo = new Set(dias);
    const filas = [];

    for (const c of canchas) {
        const f = fila(c, 'futbol');
        const porSemana = new Map(jornadas.filter(j => j.canchaId === c.id).map(j => [j.domingo, j.partidos || {}]));
        const deRentas = rentas.filter(r => r.canchaId === c.id && r.estado !== 'cancelada' && enPeriodo.has(r.fecha));
        for (const d of dias) {
            const i = indiceDia(d), dia = DIAS_JORNADA[fechaUtc(d).getUTCDay()];
            const ventana = ventanaFutbol(dia, esquema);
            const domingo = sumarDias(d, -fechaUtc(d).getUTCDay());
            const liga = Object.entries(porSemana.get(domingo) || {})
                .filter(([k, p]) => k.slice(0, k.indexOf('-')) === dia && nombreDe(p?.visitor))
                .map(([k]) => intervaloSlot(dia, k.slice(k.indexOf('-') + 1), esquema));
            const rs = deRentas.filter(r => r.fecha === d && minutosDe(r.inicio) != null)
                .map(r => [minutosDe(r.inicio), minutosDe(r.inicio) + (Number(r.minutos) || 0)]);
            sumarDia(f, i, ventana, liga, rs);
            f.ingresosCent += deRentas.filter(r => r.fecha === d).reduce((t, r) => t + (Number(r.precioCent) || 0), 0);
        }
        filas.push(cerrar(f));
    }

    for (const c of padel?.canchas || []) {
        const f = fila(c, 'padel');
        const suyos = (padel.apartados || []).filter(a => a.cancha === c.id && enPeriodo.has(a.fecha));
        for (const d of dias) {
            const ventana = ventanaPadel(padel.horario?.[DIAS_PADEL[fechaUtc(d).getUTCDay()]]);
            const ap = suyos.filter(a => a.fecha === d && minutosDe(a.inicio) != null);
            sumarDia(f, indiceDia(d), ventana, [], ap.map(a => [minutosDe(a.inicio), minutosDe(a.inicio) + (Number(a.minutos) || DURACION_PADEL_MIN)]));
            f.ingresosCent += ap.reduce((t, a) => t + (Number(a.precioCent) || 0), 0);
        }
        filas.push(cerrar(f));
    }

    const t = filas.reduce((s, f) => ({
        horarioMin: s.horarioMin + f.horarioMin, ocupadoMin: s.ocupadoMin + f.ocupadoMin, ingresosCent: s.ingresosCent + f.ingresosCent,
    }), { horarioMin: 0, ocupadoMin: 0, ingresosCent: 0 });
    return { canchas: filas, total: { ...t, pct: pct(t.ocupadoMin, t.horarioMin) } };
}

function fila(c, tipo) {
    return {
        id: c.id, nombre: c.nombre, tipo, horarioMin: 0, ligaMin: 0, rentaMin: 0, ocupadoMin: 0, fueraMin: 0, ingresosCent: 0,
        dias: Array.from({ length: 7 }, () => ({ horarioMin: 0, ocupadoMin: 0 })),
    };
}

function sumarDia(f, i, ventana, liga, rentas) {
    const horario = ventana ? ventana[1] - ventana[0] : 0;
    const u = unionMinutos([...liga, ...rentas], ventana);
    f.horarioMin += horario;
    f.ligaMin += liga.reduce((t, [a, b]) => t + (b - a), 0);
    f.rentaMin += rentas.reduce((t, [a, b]) => t + Math.max(0, b - a), 0);
    f.ocupadoMin += u.dentro;
    f.fueraMin += u.fuera;
    f.dias[i].horarioMin += horario;
    f.dias[i].ocupadoMin += u.dentro;
}

function cerrar(f) {
    return {
        ...f,
        pct: pct(f.ocupadoMin, f.horarioMin),
        /** Lo que dejó cada hora rentada (rentas o pádel); null si no hubo rentas. */
        rentaHoraCent: f.rentaMin > 0 ? Math.round((f.ingresosCent * 60) / f.rentaMin) : null,
        dias: f.dias.map(d => ({ ...d, pct: pct(d.ocupadoMin, d.horarioMin) })),
    };
}
