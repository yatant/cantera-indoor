// Historiales por páginas con cursor (bitácora): la primera página llega en vivo y las anteriores se
// piden una sola vez con startAfter, así «Cargar más» lee solo las nuevas (no vuelve a leer todo).
// Espejo de domain/Paginas.kt (mismos casos en scripts/paginas.test.mjs y PaginasTest.kt).

/** Entradas por página. */
export const TAM_PAGINA = 100;

/**
 * Lista completa: primero las de la página en vivo y después las ya cargadas que no estén en ella
 * (por id, sin repetir). Las cargadas incluyen las que estaban en vivo al pedir más, para que no se
 * pierdan si entran nuevas y las empujan fuera de la primera página.
 */
export function unirPaginas(vivas, cargadas) {
    const ids = new Set(vivas.map(e => e.id));
    const res = [...vivas];
    for (const e of cargadas) if (!ids.has(e.id)) { ids.add(e.id); res.push(e); }
    return res;
}

/** Hay más si la página llegó llena. */
export const hayMas = (recibidas, tam = TAM_PAGINA) => recibidas >= tam;
