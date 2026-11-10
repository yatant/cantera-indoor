// Nombres de jugadores y equipos (funciones puras, sin Firebase). Igual que normalizarNombre (Models.kt).

/** Mayúsculas, sin acentos y con un solo espacio ("José  pérez" → "JOSE PEREZ"). */
export const normalizarNombre = (t) => String(t || '').trim().toUpperCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ');
/** Nombre como se guarda: mayúsculas con un solo espacio (conserva acentos). */
export const limpiarNombre = (t) => String(t || '').trim().replace(/\s+/g, ' ').toUpperCase();

/** Como LIKE '%texto%': cada palabra buscada debe aparecer en el nombre, sin importar acentos. */
export function coincide(nombre, texto) {
    const n = normalizarNombre(nombre);
    return normalizarNombre(texto).split(' ').filter(Boolean).every(p => n.includes(p));
}
