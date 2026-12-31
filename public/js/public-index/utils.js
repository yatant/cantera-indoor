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

/**
 * Día que se abre primero: hoy; en domingo, el lunes, salvo que ese domingo haya partidos (torneos cortos).
 * [partidos]: { 'Domingo-10:00': … } de la jornada.
 */
export const diaDeJuego = (partidos, ahora = new Date()) =>
    (ahora.getDay() === 0 && Object.keys(partidos || {}).some(k => k.startsWith('Domingo-')) ? 'Domingo' : diaDeHoy(ahora));

/** Fecha de cada día de la semana actual, con su domingo (la semana va de domingo a sábado, como el id de semana). */
export function fechasDeLaSemana(ahora = new Date()) {
    const domingo = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - ahora.getDay());
    return Object.fromEntries(['Domingo', ...DIAS].map((dia, i) => [dia, new Date(domingo.getFullYear(), domingo.getMonth(), domingo.getDate() + i)]));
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

/**
 * Edad a partir del año de nacimiento (la web solo recibe el año, no la fecha completa):
 * los años que cumple el jugador este año, como en las categorías por año.
 */
export function edad(anioNacimiento) {
    const anio = Number(anioNacimiento);
    if (!anio) return null;
    return new Date().getFullYear() - anio;
}

/** Distancia de edición (cuántas letras hay que cambiar, quitar o poner para pasar de a a b). */
function distancia(a, b) {
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
        const fila = [i];
        for (let j = 1; j <= b.length; j++) {
            fila[j] = Math.min(prev[j] + 1, fila[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        }
        prev = fila;
    }
    return prev[b.length];
}

/**
 * Qué tan cerca está un nombre de lo buscado (0 = nada que ver). Sin importar acentos ni mayúsculas:
 * nombre idéntico > empieza igual > cada palabra coincide, empieza o está contenida > palabra con
 * una o dos letras mal escritas. Así "jose perz" todavía encuentra a "JOSÉ PÉREZ".
 */
export function cercania(busqueda, nombre) {
    const q = normalizar(busqueda), n = normalizar(nombre);
    if (!q || !n) return 0;
    if (n === q) return 10;
    const palabrasN = n.split(" ");
    const porPalabra = q.split(" ").map(w => Math.max(0, ...palabrasN.map(v => {
        if (v === w) return 3;
        if (v.startsWith(w)) return 2 + w.length / v.length * 0.5;
        if (v.includes(w)) return 1.5;
        const parecido = 1 - distancia(w, v) / Math.max(w.length, v.length);
        return parecido >= 0.6 ? parecido : 0;
    })));
    if (porPalabra.every(p => p === 0)) return 0;
    const promedio = porPalabra.reduce((s, p) => s + p, 0) / porPalabra.length;
    return promedio + (n.startsWith(q) ? 1 : 0);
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
