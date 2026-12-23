// Jugadores en la web pública sin bajar la lista completa.
//
// - Búsqueda: cada jugador (jugadores/{id}) guarda `prefijos`: los inicios de su nombre desde cada
//   palabra, sin acentos y en minúsculas. La web busca al dar Enter con
//   where('prefijos', 'array-contains', termino) y trae a lo más LIMITE_BUSQUEDA jugadores.
// - Líderes: resumen/lideres guarda los TOP_LIDERES de cada categoría (la web muestra 5). Al sumar
//   estadísticas se fusionan los jugadores del partido con los líderes guardados (las cifras solo
//   suben); la revisión del panel y la semanal de la app lo rehacen completo desde la lista.
//
// Espejo en Kotlin: domain/JugadoresWeb.kt. Pruebas: scripts/jugadores-web.test.mjs y JugadoresWebTest.kt.

/** Letras mínimas para buscar un jugador. */
export const MIN_LETRAS_JUGADOR = 3;
/** Cuántos jugadores trae una búsqueda (= lecturas como máximo). */
export const LIMITE_BUSQUEDA = 5;
/** Largo máximo de cada prefijo guardado (lo que se escriba de más se recorta). */
export const MAX_PREFIJO = 30;
/** Jugadores guardados por categoría en resumen/lideres (la web muestra 5). */
export const TOP_LIDERES = 10;
/** Partidos mínimos para entrar a «Goles por partido». */
export const MIN_PARTIDOS_PROMEDIO = 5;
/** Sube cuando cambia cómo se arman los prefijos: el panel los reescribe a todos una vez. */
export const VERSION_BUSQUEDA = 1;

/** Categorías de líderes, en el orden en que se muestran. */
export const CATEGORIAS_LIDERES = ['goles', 'partidos', 'campeonatos', 'campeonGoleador', 'mvp', 'promedio'];

const CAMPOS = ['partidos', 'goles', 'faltas', 'torneos', 'campeonatos', 'campeonGoleador', 'mvp'];
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** "José  Ramírez-Ñ" → "jose ramirez n": sin acentos, minúsculas, solo letras, números y un espacio. */
export function normalizarBusqueda(texto) {
    return String(texto ?? '')
        .normalize('NFD').replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

/**
 * Inicios del nombre desde cada palabra, de MIN_LETRAS_JUGADOR a MAX_PREFIJO letras, sin repetir.
 * "Jose Luis Ramirez" → jos, jose, jose l, …, lui, luis, luis r, …, ram, rami, …, ramirez.
 * Así se encuentra por nombre, por apellido o por varias palabras seguidas.
 */
export function prefijosBusqueda(nombre) {
    const n = normalizarBusqueda(nombre);
    if (!n) return [];
    const salida = new Set();
    let inicio = 0;
    while (inicio < n.length) {
        const resto = n.slice(inicio, inicio + MAX_PREFIJO).trimEnd();
        for (let largo = MIN_LETRAS_JUGADOR; largo <= resto.length; largo++) {
            const p = resto.slice(0, largo);
            if (!p.endsWith(' ')) salida.add(p);
        }
        const espacio = n.indexOf(' ', inicio);
        if (espacio < 0) break;
        inicio = espacio + 1;
    }
    return [...salida];
}

/** Lo que se busca en `prefijos` (null si es muy corto). */
export function terminoBusqueda(texto) {
    const t = normalizarBusqueda(texto).slice(0, MAX_PREFIJO).trimEnd();
    return t.length >= MIN_LETRAS_JUGADOR ? t : null;
}

/** Goles por partido (0 sin partidos). */
export const golesPorPartido = (j) => (num(j?.partidos) ? num(j.goles) / num(j.partidos) : 0);

/** Lo que la web muestra de un jugador (igual que cada entrada de resumen/jugadores_N). */
export function resumenLider(j) {
    const r = { nombre: j?.nombre || '' };
    if (typeof j?.anioNacimiento === 'number') r.anioNacimiento = j.anioNacimiento;
    for (const c of CAMPOS) r[c] = num(j?.[c]);
    return r;
}

const porNombre = (a, b) => (a.nombre < b.nombre ? -1 : a.nombre > b.nombre ? 1 : 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** Los primeros [n] de una categoría (solo los que tienen algo). */
export function topCategoria(jugadores, categoria, n = TOP_LIDERES) {
    const lista = (jugadores || []).filter(j => j && j.id);
    if (categoria === 'promedio') {
        return lista
            .filter(j => num(j.partidos) >= MIN_PARTIDOS_PROMEDIO && num(j.goles) > 0)
            .sort((a, b) => golesPorPartido(b) - golesPorPartido(a) || num(b.goles) - num(a.goles) || porNombre(a, b))
            .slice(0, n);
    }
    return lista
        .filter(j => num(j[categoria]) > 0)
        .sort((a, b) => num(b[categoria]) - num(a[categoria]) || porNombre(a, b))
        .slice(0, n);
}

/**
 * resumen/lideres a partir de una lista de jugadores ({ id, nombre, anioNacimiento, …stats }):
 * { listas: { goles: [id…], … }, jugadores: { id: resumen } } con solo los que aparecen.
 */
export function lideresDesde(jugadores) {
    const listas = {};
    const usados = {};
    for (const c of CATEGORIAS_LIDERES) {
        const top = topCategoria(jugadores, c);
        listas[c] = top.map(j => j.id);
        for (const j of top) usados[j.id] = resumenLider(j);
    }
    return { listas, jugadores: usados };
}

/** Los líderes guardados como lista de jugadores ({ id, …resumen }). */
export function jugadoresDeLideres(guardado) {
    return Object.entries(guardado?.jugadores || {}).map(([id, r]) => ({ id, ...r }));
}

/**
 * Fusiona [frescos] (jugadores recién leídos, con sus totales) con los líderes [guardado] y quita
 * los ids de [quitar] (unificados o borrados). Sirve porque las cifras solo suben: nadie que no
 * esté guardado ni entre los frescos puede haber entrado al top.
 */
export function fusionarLideres(guardado, frescos, quitar = []) {
    const fuera = new Set([...(quitar || []), ...(frescos || []).map(j => j.id)]);
    const base = jugadoresDeLideres(guardado).filter(j => !fuera.has(j.id));
    return lideresDesde([...base, ...(frescos || []).filter(j => j && j.id && !(quitar || []).includes(j.id))]);
}

/** true si los dos resúmenes de líderes muestran lo mismo (para no reescribir de gusto). */
export function mismosLideres(a, b) {
    for (const c of CATEGORIAS_LIDERES) {
        const x = a?.listas?.[c] || [], y = b?.listas?.[c] || [];
        if (x.length !== y.length || x.some((id, i) => id !== y[i])) return false;
    }
    const ja = a?.jugadores || {}, jb = b?.jugadores || {};
    const ids = Object.keys(ja);
    if (ids.length !== Object.keys(jb).length) return false;
    return ids.every(id => {
        const p = ja[id], q = jb[id];
        if (!q || p.nombre !== q.nombre || (p.anioNacimiento ?? null) !== (q.anioNacimiento ?? null)) return false;
        return CAMPOS.every(c => num(p[c]) === num(q[c]));
    });
}

/** Para la web: cada categoría con sus primeros [n] jugadores ({ id, …resumen }). */
export function listasLideres(guardado, n = 5) {
    const js = guardado?.jugadores || {};
    const salida = {};
    for (const c of CATEGORIAS_LIDERES) {
        salida[c] = (guardado?.listas?.[c] || []).filter(id => js[id]).slice(0, n).map(id => ({ id, ...js[id] }));
    }
    return salida;
}

/** Jugador de la web a partir de un documento jugadores/{id} (o de una entrada de resumen). */
export function jugadorWeb(id, d) {
    const anio = typeof d?.anioNacimiento === 'number' ? d.anioNacimiento : null;
    return { id, ...resumenLider({ ...d, anioNacimiento: anio ?? undefined }), anioNacimiento: anio };
}
