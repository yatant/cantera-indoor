// Tienda · Cortes: faltantes y sobrantes de los cortes cerrados, en total y por cajero. Funciones puras, sin
// lecturas (usan los turnos que la pantalla ya escucha). Igual que domain/CortesCajeros.kt de la app
// (pruebas: scripts/cortes.test.mjs ↔ CortesCajerosTest.kt).

const cerrados = (turnos) => (turnos || []).filter(t => t.estado === 'cerrado');

/** Totales de los cortes cerrados: { cerrados, faltanteCent (positivo), sobranteCent }. */
export function totalesCortes(turnos) {
    const l = cerrados(turnos);
    return {
        cerrados: l.length,
        faltanteCent: l.filter(t => (t.diferenciaCent || 0) < 0).reduce((x, t) => x - t.diferenciaCent, 0),
        sobranteCent: l.filter(t => (t.diferenciaCent || 0) > 0).reduce((x, t) => x + t.diferenciaCent, 0),
    };
}

/**
 * Cortes cerrados por cajero: cuántos hizo, cuántos cuadraron, cuánto faltó y sobró (positivos) y el neto
 * (sobrante − faltante). Primero a quien más le faltó; luego por nombre.
 * → [{ cajeroId, nombre, cortes, cuadraron, faltanteCent, sobranteCent, netoCent }]
 */
export function cortesPorCajero(turnos) {
    const por = new Map();
    for (const t of cerrados(turnos)) {
        const k = t.cajeroId || t.cajeroNombre || '';
        const c = por.get(k) || { cajeroId: t.cajeroId || '', nombre: t.cajeroNombre || 'Sin nombre', cortes: 0, cuadraron: 0, faltanteCent: 0, sobranteCent: 0, netoCent: 0 };
        const d = t.diferenciaCent || 0;
        c.cortes++;
        if (d === 0) c.cuadraron++;
        else if (d < 0) c.faltanteCent -= d;
        else c.sobranteCent += d;
        c.netoCent += d;
        por.set(k, c);
    }
    return [...por.values()].sort((a, b) => b.faltanteCent - a.faltanteCent || a.nombre.localeCompare(b.nombre, 'es'));
}
