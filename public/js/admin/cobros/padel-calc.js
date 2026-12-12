// Rentas de pádel: lógica pura (sin Firebase). Espejo de domain/Padel.kt en la app; mismos casos de prueba
// en scripts/padel.test.mjs y PadelTest.kt. Ver COBROS.md → «Rentas de pádel».
//
// `padel_config/general`: { precioHoraCent, horario: { lunes: { abierto, abre: "08:00", cierra: "22:00" }, … } }
// `padel_apartados/{AAAA-MM}`: { mes, apartados: { "<fecha>_<HHMM>_<cancha>": { cancha, fecha, inicio, minutos, nombre, telefono, precioCent, … } } }

/** Las dos canchas de pádel. */
export const CANCHAS_PADEL = [
    { id: 'negra', nombre: 'Negra' },
    { id: 'azul', nombre: 'Azul' },
];
export const canchaPadelDe = (id) => CANCHAS_PADEL.find(c => c.id === id) || { id, nombre: id };

/** Días de la semana, de lunes a domingo (claves de `horario`). */
export const DIAS_PADEL = [
    { id: 'lunes', nombre: 'Lunes' }, { id: 'martes', nombre: 'Martes' }, { id: 'miercoles', nombre: 'Miércoles' },
    { id: 'jueves', nombre: 'Jueves' }, { id: 'viernes', nombre: 'Viernes' }, { id: 'sabado', nombre: 'Sábado' },
    { id: 'domingo', nombre: 'Domingo' },
];

/** Por ahora todas las rentas son de 1 hora. */
export const DURACION_PADEL_MIN = 60;

const DIA_DEFECTO = { abierto: true, abre: '08:00', cierra: '22:00' };
export const horarioPorDefecto = () => Object.fromEntries(DIAS_PADEL.map(d => [d.id, { ...DIA_DEFECTO }]));

const RE_ABRE = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const RE_CIERRA = /^(([01][0-9]|2[0-3]):[0-5][0-9]|24:00)$/;

/** "18:30" → 1110; "24:00" → 1440; inválido → null. */
export function minutosPadel(hora) {
    if (!RE_CIERRA.test(hora || '')) return null;
    const [h, m] = hora.split(':').map(Number);
    return h * 60 + m;
}
const textoHora = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** Configuración leída de Firestore con valores por defecto donde falte o no sea válida. */
export function configPadelDe(raw) {
    const precio = Number.isInteger(raw?.precioHoraCent) && raw.precioHoraCent >= 0 ? raw.precioHoraCent : 0;
    const horario = {};
    for (const d of DIAS_PADEL) {
        const h = raw?.horario?.[d.id];
        horario[d.id] = h && typeof h === 'object' && RE_ABRE.test(h.abre) && RE_CIERRA.test(h.cierra)
            ? { abierto: h.abierto !== false, abre: h.abre, cierra: h.cierra }
            : { ...DIA_DEFECTO };
    }
    return { precioHoraCent: precio, horario, configurado: !!raw };
}

/** Error del horario (para no guardarlo) o null. */
export function errorHorarioPadel(horario) {
    for (const d of DIAS_PADEL) {
        const h = horario[d.id];
        if (!h || !h.abierto) continue;
        if (!RE_ABRE.test(h.abre || '') || !RE_CIERRA.test(h.cierra || '')) return `${d.nombre}: escribe las horas como 08:00.`;
        if (minutosPadel(h.cierra) - minutosPadel(h.abre) < DURACION_PADEL_MIN) return `${d.nombre}: cierra al menos 1 hora después de abrir.`;
    }
    return null;
}

/** "2026-11-16" → "lunes". */
export function diaPadelDe(fecha) {
    const [a, m, d] = fecha.split('-').map(Number);
    return DIAS_PADEL[(new Date(a, m - 1, d).getDay() + 6) % 7].id;
}

/** Horas de inicio de las rentas de ese día según el horario: ["08:00", "09:00", …]. */
export function horasDelDiaPadel(config, fecha) {
    const h = config.horario[diaPadelDe(fecha)];
    if (!h?.abierto) return [];
    const fin = minutosPadel(h.cierra), horas = [];
    for (let t = minutosPadel(h.abre); t + DURACION_PADEL_MIN <= fin; t += DURACION_PADEL_MIN) horas.push(textoHora(t));
    return horas;
}

/** Documento del mes donde va una fecha: "2026-11-16" → "2026-11". */
export const mesPadelDe = (fecha) => fecha.slice(0, 7);

/** Id del apartado dentro del documento del mes. Uno por cancha y hora: así no se aparta dos veces. */
export const idApartadoPadel = (fecha, inicio, cancha) => `${fecha}_${inicio.replace(':', '')}_${cancha}`;

/** Solo los dígitos del teléfono. */
export const limpiarTelefono = (t) => String(t || '').replace(/\D/g, '');

/** Error de los datos de quien aparta, o null. */
export function errorApartadoPadel({ nombre, telefono }) {
    if (!String(nombre || '').trim()) return 'Escribe el nombre de quien aparta.';
    const n = limpiarTelefono(telefono).length;
    if (n < 10 || n > 13) return 'Escribe un teléfono de 10 dígitos.';
    return null;
}

/** Campo al que va el error de [errorApartadoPadel]: 'nombre', 'telefono' o null. Espejo: Padel.campoApartado. */
export function campoApartadoPadel({ nombre, telefono }) {
    if (!String(nombre || '').trim()) return 'nombre';
    const n = limpiarTelefono(telefono).length;
    return n < 10 || n > 13 ? 'telefono' : null;
}

/** Apartados del documento del mes, ordenados por fecha, hora y cancha. */
export function apartadosPadelDe(datos) {
    const orden = (c) => CANCHAS_PADEL.findIndex(x => x.id === c);
    return Object.entries(datos?.apartados || {})
        .filter(([, a]) => a && typeof a === 'object')
        .map(([id, a]) => ({
            id, cancha: a.cancha || '', fecha: a.fecha || '', inicio: a.inicio || '00:00',
            minutos: Number.isInteger(a.minutos) ? a.minutos : DURACION_PADEL_MIN,
            nombre: a.nombre || '', telefono: a.telefono || '',
            precioCent: Number.isInteger(a.precioCent) ? a.precioCent : 0, creadoNombre: a.creadoNombre || '',
            clave: typeof a.clave === 'string' ? a.clave : '',
        }))
        .sort((x, y) => x.fecha.localeCompare(y.fecha) || x.inicio.localeCompare(y.inicio) || orden(x.cancha) - orden(y.cancha));
}

/** "2026-11-14_1800_negra" → "18:00 cancha Negra" (para recibos y el libro del mes); '' si no se entiende. */
export function horaYCanchaPadel(padelId) {
    const p = String(padelId || '').split('_');
    if (p.length !== 3 || p[1].length !== 4) return '';
    return `${p[1].slice(0, 2)}:${p[1].slice(2)} cancha ${canchaPadelDe(p[2]).nombre}`;
}

/**
 * ¿El cobro es de este apartado? Mismo id (fecha, hora y cancha) y, si el apartado tiene clave, la misma
 * clave: así un apartado nuevo en una hora ya liberada no hereda los pagos del anterior.
 */
export const esCobroDePadel = (a, cobro) => cobro.padelId === a.id && (!a.clave || (cobro.padelClave || '') === a.clave);

/** Pagado de cada apartado ({ id: centavos }), con los cobros de pádel no cancelados. */
export function pagadoPorApartado(apartados, cobros) {
    const ok = (cobros || []).filter(c => c.tipo === 'padel' && c.estado === 'ok');
    const m = {};
    for (const a of apartados || []) {
        const t = ok.filter(c => esCobroDePadel(a, c)).reduce((s, c) => s + c.montoCent, 0);
        if (t > 0) m[a.id] = t;
    }
    return m;
}

/** Lo que falta por pagar de un apartado (0 si ya pagó o no tiene precio). */
export const faltaPadel = (a, pagadoCent) => Math.max(0, (a.precioCent || 0) - (pagadoCent || 0));

/** Clave nueva para un apartado: 8 letras y números al azar. */
export const nuevaClavePadel = () => (globalThis.crypto?.randomUUID?.() || Math.random().toString(16).slice(2) + Date.now().toString(16)).replace(/-/g, '').slice(0, 8);

/**
 * Tabla del día: un renglón por hora con una celda por cancha (el apartado o null).
 * Incluye horas fuera del horario si ahí hay un apartado (p. ej. si después se cambió el horario).
 */
export function tablaDelDiaPadel(config, apartados, fecha) {
    const delDia = apartados.filter(a => a.fecha === fecha);
    const delHorario = horasDelDiaPadel(config, fecha);
    const horas = [...new Set([...delHorario, ...delDia.map(a => a.inicio)])].sort();
    return horas.map(hora => ({
        hora,
        fuera: !delHorario.includes(hora),
        celdas: CANCHAS_PADEL.map(c => ({ cancha: c.id, apartado: delDia.find(a => a.inicio === hora && a.cancha === c.id) || null })),
    }));
}
