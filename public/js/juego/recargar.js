// Copa Cantera: al recargar la página se vuelve a la pantalla donde estabas (no a la de entrada).
// Se guarda en sessionStorage (solo esa pestaña y mientras siga abierta): abrir el juego de nuevo
// empieza como siempre. Un partido a medias no se puede retomar: se vuelve al menú de su modo
// (el torneo de siempre ofrece «Continuar» en el inicio).

const CLAVE = 'copaPantalla';

/** Menús del torneo de siempre a los que se puede volver tal cual. */
const MENUS_CLASICOS = new Set(['inicio', 'entrada', 'seleccion', 'top', 'ayuda', 'reto', 'logros', 'vestidor', 'estadisticas', 'amigo']);
/** De estos se sabe volver sin esperar a que carguen los jugadores. */
const SIN_ESPERA = new Set(['inicio', 'entrada']);
/** Pantallas del gacha a las que se vuelve tal cual (las demás llevan al menú del gacha). */
const MENUS_GACHA = new Set(['gacha-menu', 'gacha-perfil', 'gacha-seccion']);

/**
 * A dónde ir al recargar según lo guardado `{ p, g, s }` (pantalla, si era del gacha y sección abierta).
 * Regresa null (pantalla normal de arranque), `{ gacha: true, p, s }` o `{ gacha: false, p, esperar }`.
 */
export function destinoAlRecargar(guardado) {
    if (!guardado || typeof guardado.p !== 'string') return null;
    const { p, g, s } = guardado;
    if (g || p.startsWith('gacha')) {
        if (p === 'gacha-seccion') return s?.tipo ? { gacha: true, p, s: { tipo: s.tipo, arg: s.arg ?? null } } : { gacha: true, p: 'gacha-menu', s: null };
        return { gacha: true, p: MENUS_GACHA.has(p) ? p : 'gacha-menu', s: null };
    }
    const destino = MENUS_CLASICOS.has(p) ? p : 'inicio';
    return { gacha: false, p: destino, esperar: !SIN_ESPERA.has(destino) };
}

export function leerPantalla() {
    try { return JSON.parse(sessionStorage.getItem(CLAVE) || 'null'); } catch { return null; }
}

export function guardarPantalla(p, g, s = null) {
    try { sessionStorage.setItem(CLAVE, JSON.stringify({ p, g, s })); } catch { /* sin almacenamiento */ }
}
