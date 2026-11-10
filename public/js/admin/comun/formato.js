// Panel web (admin/): formatos de texto, fechas e importes que usan varias secciones.
export { dinero, dineroCorto, parseCentavos, centavosATexto, isoDia, isoMes, deIso, sumarDias } from '../tienda/resumen.js';

/** Sin acentos ni mayúsculas, para buscar. */
export const normalizar = (s) => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** Hora "14:05" de un documento con `fecha` (servidor) o `fechaLocal`. */
export const fechaHora = (v) => {
    const d = v?.fecha?.toDate?.() ?? (v?.fechaLocal ? new Date(v.fechaLocal) : null);
    return d ? d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }) : '';
};

/** "2026-11-06T14:05:00" → "14:05". */
export const horaDe = (local) => (local || '').slice(11, 16);

/** "2026-11-06T…" → "vie 6 nov". */
export const diaDe = (local) => {
    const d = local ? new Date(local.slice(0, 10) + 'T12:00') : null;
    return d ? d.toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '') : '';
};

/** Fecha y hora de un Timestamp de Firestore: "vie 6 nov, 14:05". */
export const fechaLarga = (ts) => {
    const d = ts?.toDate?.() ?? (ts instanceof Date ? ts : null);
    return d ? d.toLocaleString('es-MX', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).replace(/\./g, '') : '';
};

/** Hora local del dispositivo como "2026-11-06T14:05:00" (mismo formato que fechaLocal de la app). */
export const ahoraLocal = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
