// Escuelita: alumnos por categoría (año de nacimiento) con cuántos faltan de pagar el mes. Sin lecturas: sale
// de las situaciones que la pantalla ya calcula. Igual que Cobranza.categorias en data/Escuela.kt
// (pruebas: scripts/escuela.test.mjs ↔ CobranzaTest.kt).

/**
 * [situaciones]: [{ alumno: { anioNacimiento }, estado: 'pagado' | 'pendiente' | 'vencido' | 'noAplica' }].
 * Solo cuentan los inscritos del mes (sin 'noAplica'). De la categoría más grande (año menor) a la más chica.
 * → [{ anio, inscritos, faltan }]
 */
export function categoriasEscuela(situaciones) {
    const por = new Map();
    for (const x of situaciones || []) {
        if (x.estado === 'noAplica') continue;
        const anio = Number(x.alumno?.anioNacimiento) || 0;
        const c = por.get(anio) || { anio, inscritos: 0, faltan: 0 };
        c.inscritos++;
        if (x.estado !== 'pagado') c.faltan++;
        por.set(anio, c);
    }
    return [...por.values()].sort((a, b) => a.anio - b.anio);
}
