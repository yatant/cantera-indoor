/**
 * Calendario de Mi equipo: arma un archivo .ics con los partidos que le faltan a un equipo para
 * agregarlos al calendario del celular (Google Calendar, iPhone, Outlook). Funciones puras; sin lecturas.
 *
 * Cada partido lleva un UID fijo (semana, horario y cancha): si se vuelve a descargar después de un
 * cambio de horario, los calendarios que lo respetan actualizan el evento en vez de duplicarlo.
 */
import { normalizar } from './utils.js';

/** Si el partido no tiene otro dato, se supone que dura esto (igual que el último horario del día en la app). */
export const DURACION_PARTIDO_MIN = 50;

const dos = (n) => String(n).padStart(2, '0');

/** Fecha y hora local sin zona ("20261114T180000"): el calendario la toma en la hora del teléfono. */
export const fechaIcs = (d) => `${d.getFullYear()}${dos(d.getMonth() + 1)}${dos(d.getDate())}T${dos(d.getHours())}${dos(d.getMinutes())}00`;

/** Marca de tiempo en UTC ("20261113T201500Z"). */
export const fechaUtcIcs = (d) => `${d.getUTCFullYear()}${dos(d.getUTCMonth() + 1)}${dos(d.getUTCDate())}T${dos(d.getUTCHours())}${dos(d.getUTCMinutes())}${dos(d.getUTCSeconds())}Z`;

/** Escapa un texto para .ics (barra, coma, punto y coma y saltos de línea). */
export const textoIcs = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Corta una línea a 75 octetos como pide el formato (las siguientes empiezan con un espacio). */
export function plegarIcs(linea) {
    const bytes = new TextEncoder().encode(linea);
    if (bytes.length <= 75) return linea;
    const partes = [];
    let actual = '', tam = 0;
    for (const ch of linea) {
        const n = new TextEncoder().encode(ch).length;
        if (tam + n > (partes.length ? 74 : 75)) { partes.push(actual); actual = ''; tam = 0; }
        actual += ch; tam += n;
    }
    partes.push(actual);
    return partes.join('\r\n ');
}

/**
 * Partidos pendientes de [equipo] en una jornada ya leída. [jornada]: el mapa `partidos` del documento
 * (`"Sábado-18:00": { local, visitor, torneoId, nombreTorneo, status }`); [fechas]: fecha de cada día
 * de esa semana (fechasDeLaSemana); [semana]: id ("2026-W46"); [desde]: no se incluyen los ya empezados.
 */
export function partidosDelEquipo({ jornada, fechas, semana, equipo, torneoId = '', desde = null }) {
    const nom = (x) => (typeof x === 'string' ? x : x?.nombre) || '';
    const yo = normalizar(equipo);
    return Object.entries(jornada || {}).flatMap(([key, p]) => {
        const local = nom(p?.local), visitor = nom(p?.visitor);
        if (!visitor || p?.status === 'finalizado') return [];
        if (torneoId && p.torneoId && p.torneoId !== torneoId) return [];
        if (![normalizar(local), normalizar(visitor)].includes(yo)) return [];
        const dia = key.slice(0, key.indexOf('-')), hora = key.slice(key.indexOf('-') + 1);
        const f = fechas?.[dia];
        const m = /^(\d{1,2}):(\d{2})$/.exec(hora);
        if (!f || !m) return [];
        const inicio = new Date(f.getFullYear(), f.getMonth(), f.getDate(), Number(m[1]), Number(m[2]));
        if (desde && inicio < desde) return [];
        return [{ key, semana, inicio, local, visitor, torneo: p.nombreTorneo || '' }];
    }).sort((a, b) => a.inicio - b.inicio);
}

/**
 * Archivo .ics con los [partidos] (de partidosDelEquipo). [cancha]: { id, nombre }; [ahora]: para DTSTAMP.
 */
export function icsPartidos({ partidos, equipo, cancha, ahora = new Date(), lugar = 'La Cantera Indoor' }) {
    const lineas = [
        'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//La Cantera Indoor//Mi equipo//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
        `X-WR-CALNAME:${textoIcs(`${equipo} · La Cantera`)}`,
    ];
    for (const p of partidos || []) {
        const fin = new Date(p.inicio.getTime() + DURACION_PARTIDO_MIN * 60000);
        lineas.push(
            'BEGIN:VEVENT',
            `UID:${`${p.semana}-${p.key}-${cancha?.id || 'cancha'}`.normalize('NFD').replace(/[^\w:-]/g, '')}@cantera-indoor`,
            `DTSTAMP:${fechaUtcIcs(ahora)}`,
            `DTSTART:${fechaIcs(p.inicio)}`,
            `DTEND:${fechaIcs(fin)}`,
            `SUMMARY:${textoIcs(`⚽ ${p.local} vs ${p.visitor}`)}`,
            `LOCATION:${textoIcs(cancha?.nombre ? `${lugar} · ${cancha.nombre}` : lugar)}`,
            `DESCRIPTION:${textoIcs(p.torneo ? `${p.torneo}. Horario publicado en la jornada; si cambia, vuelve a descargar el calendario.` : 'Horario publicado en la jornada.')}`,
            'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT1H', `DESCRIPTION:${textoIcs(`${p.local} vs ${p.visitor} en 1 hora`)}`, 'END:VALARM',
            'END:VEVENT',
        );
    }
    lineas.push('END:VCALENDAR');
    return lineas.map(plegarIcs).join('\r\n') + '\r\n';
}

/** Nombre de archivo seguro: "partidos-los-tigres.ics". */
export const nombreArchivoIcs = (equipo) =>
    `partidos-${normalizar(equipo).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'equipo'}.ics`;
