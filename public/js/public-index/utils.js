/**
 * UTILIDADES GLOBALES - CANTERA INDOOR
 * Funciones compartidas para fechas, nombres y colores.
 */

export const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

/**
 * ID de la semana (domingo a sábado) en formato YYYY-W#. Ejemplo: 2026-W8.
 * Debe coincidir con Horarios.semanaId() de la app Android.
 *
 * Se calcula a partir del domingo con que empieza la semana, así toda la semana tiene el mismo id
 * aunque cruce el Año Nuevo (p. ej. dom 27/12/2026 a sáb 2/1/2027 es 2026-W53 completa; el año
 * siguiente empieza entonces en W2). Para las demás semanas da el mismo id que la fórmula anterior.
 * Se cuenta en días de calendario (UTC) para que un cambio de horario no mueva el resultado.
 */
export function obtenerIdSemana(ahora = new Date()) {
    const domingo = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - ahora.getDay());
    const anio = domingo.getFullYear();
    const diasPasados = Math.round((Date.UTC(anio, domingo.getMonth(), domingo.getDate()) - Date.UTC(anio, 0, 1)) / 86400000);
    const diaSemanaEnero = new Date(anio, 0, 1).getDay();
    const semana = Math.floor((diasPasados + diaSemanaEnero) / 7) + 1;
    return `${anio}-W${semana}`;
}

/** Día de hoy dentro de DIAS (el domingo muestra el lunes, igual que la app). */
export function diaDeHoy(ahora = new Date()) {
    const d = ahora.getDay();
    return d === 0 ? DIAS[0] : DIAS[d - 1];
}

/** Fecha de cada día de la semana actual (la semana va de domingo a sábado, como el id de semana). */
export function fechasDeLaSemana(ahora = new Date()) {
    const domingo = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - ahora.getDay());
    return Object.fromEntries(DIAS.map((dia, i) => [dia, new Date(domingo.getFullYear(), domingo.getMonth(), domingo.getDate() + i + 1)]));
}

/** Inicio de la semana actual (domingo 00:00). */
export function inicioDeSemana(ahora = new Date()) {
    return new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - ahora.getDay());
}

/** Elimina acentos y convierte a minúsculas para comparaciones seguras. */
export const normalizar = (str) => {
    if (!str) return "";
    return str.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
};

/** Como LIKE '%texto%' de SQL: cada palabra buscada debe aparecer, sin importar acentos. */
export function coincide(texto, ...campos) {
    const palabras = normalizar(texto).split(" ").filter(Boolean);
    if (palabras.length === 0) return true;
    const destino = normalizar(campos.filter(Boolean).join(" "));
    return palabras.every(p => destino.includes(p));
}

/** Los jugadores de una plantilla vienen como "NOMBRE" o como { nombre, jugadorId }. */
export const nombreDe = (j) => (typeof j === "string" ? j : j?.nombre) || "";
export const idDe = (j) => (typeof j === "string" ? null : j?.jugadorId) || null;

export function edad(fechaNacimiento) {
    if (!fechaNacimiento) return null;
    const [y, m, d] = fechaNacimiento.split("-").map(Number);
    if (!y) return null;
    const hoy = new Date();
    let e = hoy.getFullYear() - y;
    if (hoy.getMonth() + 1 < m || (hoy.getMonth() + 1 === m && hoy.getDate() < d)) e--;
    return e;
}

/** Mismos colores por torneo que la app Android (TorneoColors.kt): por orden de id. */
const PALETA = ["#6366F1", "#10B981", "#F59E0B", "#F43F5E", "#0EA5E9", "#8B5CF6", "#14B8A6", "#F97316", "#EC4899", "#84CC16"];

export function coloresDeTorneos(ids) {
    // Kotlin ordena los String por código de carácter, igual que sort() sin comparador
    return Object.fromEntries([...ids].sort().map((id, i) => [id, PALETA[i % PALETA.length]]));
}

export function iniciales(nombre) {
    return nombreDe(nombre).split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join("").toUpperCase();
}
