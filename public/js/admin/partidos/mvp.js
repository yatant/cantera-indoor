// Marcador: sugerencia del jugador del partido (MVP). Espejo de domain/SugerenciaMvp.kt en la app
// (mismos casos en SugerenciaMvpTest.kt y scripts/mvp.test.mjs).

/**
 * Sugiere el MVP entre los presentes de [local] y [visitor]: el que más goles metió; si empatan, el del equipo
 * [ganador] ('local' | 'visitor' | null), luego el de menos rojas y menos faltas. Sin goles no sugiere a nadie.
 * Regresa { lado, i } o null.
 */
export function sugerirMvp(local = [], visitor = [], ganador = null) {
    const candidatos = [['local', local], ['visitor', visitor]].flatMap(([lado, l]) => l.map((j, i) => ({ lado, i, j })).filter(x => x.j.asistencia));
    if (!candidatos.some(x => (x.j.goles || 0) > 0)) return null;
    candidatos.sort((a, b) => (b.j.goles || 0) - (a.j.goles || 0)
        || (b.lado === ganador) - (a.lado === ganador)
        || (a.j.rojas || 0) - (b.j.rojas || 0)
        || (a.j.faltas || 0) - (b.j.faltas || 0));
    return { lado: candidatos[0].lado, i: candidatos[0].i };
}

/** Lado ganador por goles, o el del desempate; null si empataron sin desempate. */
export function ladoGanador(golesLocal, golesVisitor, ganadorDesempate, nombreLocal) {
    if (golesLocal > golesVisitor) return 'local';
    if (golesVisitor > golesLocal) return 'visitor';
    if (!ganadorDesempate) return null;
    return ganadorDesempate === nombreLocal ? 'local' : 'visitor';
}
