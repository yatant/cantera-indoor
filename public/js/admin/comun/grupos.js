// Pestañas agrupadas de una sección (hoy solo Tienda): arriba los grupos (Vender, Productos, Dinero, ⚙︎ Ajustes)
// y debajo las pestañas del grupo abierto. Espejo de agruparTienda() / pestanaDeGrupo() en
// CanteraAndroid/.../admin/ui/tienda/TiendaScreen.kt, con los mismos casos en scripts/grupos.test.mjs.

/**
 * [subs]: pestañas que el usuario puede abrir ({ id, grupo, url, … }), en orden.
 * [grupos]: grupos de la sección ({ id, nombre, icono, soloIcono? }), en orden.
 * [subActual]: id de la pestaña abierta. [recordadas]: { idGrupo: idPestaña } última pestaña abierta en cada grupo.
 * Regresa null si la sección no tiene grupos; si no, { grupos, pestanas }:
 *  - grupos: solo los que tienen alguna pestaña; cada uno con `url` (la recordada o la primera) y `on`.
 *  - pestanas: las del grupo abierto, o vacía si ese grupo tiene una sola (no hace falta la segunda fila).
 */
export function agrupar(subs, grupos, subActual, recordadas = {}) {
    if (!grupos?.length) return null;
    const lista = grupos.map(g => {
        const pestanas = subs.filter(s => s.grupo === g.id);
        if (!pestanas.length) return null;
        const destino = pestanas.find(s => s.id === recordadas[g.id]) || pestanas[0];
        return { ...g, pestanas, url: destino.url, on: pestanas.some(s => s.id === subActual) };
    }).filter(Boolean);
    const abierto = lista.find(g => g.on);
    return { grupos: lista, pestanas: abierto && abierto.pestanas.length > 1 ? abierto.pestanas : [] };
}
