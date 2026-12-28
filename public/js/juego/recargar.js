// Copa Cantera: al recargar la página se vuelve a la pantalla donde estabas (no al complejo).
// Se guarda en sessionStorage (solo esa pestaña y mientras siga abierta): abrir el juego de nuevo
// empieza como siempre. Un partido a medias no se puede retomar: se vuelve al complejo
// (la Copa ofrece reanudarse ahí).

const CLAVE = 'copaPantalla';

/** Pantallas sueltas a las que se puede volver tal cual. */
const SUELTAS = new Set(['inicio', 'top', 'ayuda', 'logros', 'vestidor', 'estadisticas', 'amigo']);

/**
 * A dónde ir al recargar según lo guardado `{ p, g, s }` (pantalla, si era de tu cuenta y sección abierta).
 * Regresa null (el complejo), `{ gacha: true, p, s }` (perfil o sección) o `{ gacha: false, p }`.
 */
export function destinoAlRecargar(guardado) {
    if (!guardado || typeof guardado.p !== 'string') return null;
    const { p, s } = guardado;
    if (p === 'gacha-perfil') return { gacha: true, p, s: null };
    if (p === 'gacha-seccion' && s?.tipo) return { gacha: true, p, s: { tipo: s.tipo, arg: s.arg ?? null } };
    return { gacha: false, p: SUELTAS.has(p) ? p : 'inicio' };
}

export function leerPantalla() {
    try { return JSON.parse(sessionStorage.getItem(CLAVE) || 'null'); } catch { return null; }
}

export function guardarPantalla(p, g, s = null) {
    try { sessionStorage.setItem(CLAVE, JSON.stringify({ p, g, s })); } catch { /* sin almacenamiento */ }
}
