// Copa Cantera: uniformes y balones que se desbloquean con los puntos que juntas en todos tus
// torneos y retos (se guardan en el teléfono; sin Firestore). Lógica pura (pruebas en juego.test.mjs).

export const CLAVE_PUNTOS_TOTALES = 'copaCanteraPuntosTotales';
export const CLAVE_VESTIDOR = 'copaCanteraVestidor';

/** Uniformes de tu equipo (`desde` = puntos acumulados para desbloquearlo). */
export const UNIFORMES_PROPIOS = [
    { id: 'cantera', nombre: 'Rojo Cantera', desde: 0, camisa: '#d22a2d', short: '#ffffff', medias: '#d22a2d', numero: '#ffffff', portero: '#f59e0b', franja: '#ffffff' },
    { id: 'noche', nombre: 'Negro y oro', desde: 20000, camisa: '#0f0f10', short: '#0f0f10', medias: '#facc15', numero: '#facc15', portero: '#22d3ee', franja: '#facc15' },
    { id: 'cielo', nombre: 'Azul cielo', desde: 50000, camisa: '#38bdf8', short: '#0c4a6e', medias: '#ffffff', numero: '#0c4a6e', portero: '#f97316', franja: '#ffffff' },
    { id: 'clasico', nombre: 'Blanco clásico', desde: 100000, camisa: '#f8fafc', short: '#111827', medias: '#f8fafc', numero: '#111827', portero: '#16a34a', franja: '#d22a2d' },
    { id: 'neon', nombre: 'Verde neón', desde: 200000, camisa: '#a3e635', short: '#1a2e05', medias: '#1a2e05', numero: '#1a2e05', portero: '#e11d48', franja: '#1a2e05' },
    { id: 'leyenda', nombre: 'Dorado leyenda', desde: 400000, camisa: '#eab308', short: '#713f12', medias: '#713f12', numero: '#ffffff', portero: '#1d4ed8', franja: '#fef08a' },
];

/** Balones: color de la base y de los parches. */
export const BALONES = [
    { id: 'clasico', nombre: 'Clásico', desde: 0, base: '#ffffff', sombra: '#c9d2de', parches: ['#111111'] },
    { id: 'cantera', nombre: 'Cantera', desde: 15000, base: '#ffffff', sombra: '#d1d5db', parches: ['#d22a2d'] },
    { id: 'dorado', nombre: 'Dorado', desde: 40000, base: '#fde68a', sombra: '#ca8a04', parches: ['#92400e'] },
    { id: 'noche', nombre: 'Noche', desde: 80000, base: '#1f2937', sombra: '#030712', parches: ['#f9fafb'] },
    { id: 'arcoiris', nombre: 'Arcoíris', desde: 150000, base: '#ffffff', sombra: '#e5e7eb', parches: ['#ef4444', '#22c55e', '#3b82f6'] },
    { id: 'fuego', nombre: 'Fuego', desde: 300000, base: '#fb923c', sombra: '#c2410c', parches: ['#7f1d1d', '#fde047'] },
];

/** ¿Ya se desbloqueó con estos puntos? */
export const desbloqueado = (item, puntos) => (puntos || 0) >= item.desde;

/** Lo elegido, solo si está desbloqueado (si no, el primero). */
export function elegido(lista, id, puntos) {
    const it = lista.find(x => x.id === id);
    return it && desbloqueado(it, puntos) ? it : lista[0];
}

/** El siguiente que falta por desbloquear (para "te faltan N puntos"), o null. */
export function siguienteDesbloqueo(puntos) {
    const todos = [...UNIFORMES_PROPIOS, ...BALONES].filter(x => !desbloqueado(x, puntos)).sort((a, b) => a.desde - b.desde);
    return todos[0] || null;
}

const luz = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000;
};

/** Si tu camisa se parece mucho a la del rival, el rival usa la otra de la lista de reserva. */
export function uniformeRival(mio, rival, reserva) {
    const parecido = (a, b) => a.camisa.toLowerCase() === b.camisa.toLowerCase() || Math.abs(luz(a.camisa) - luz(b.camisa)) < 18 && a.camisa.slice(1, 3) === b.camisa.slice(1, 3);
    if (!parecido(mio, rival)) return rival;
    return reserva.find(u => !parecido(mio, u)) || rival;
}
