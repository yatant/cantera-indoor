// Jornada: qué cambió entre lo publicado y el tablero (para el aviso de «Publicar» y la vista previa del
// autogenerador). Espejo de domain/CambiosJornada.kt en la app (mismos casos en CambiosJornadaTest.kt y
// scripts/jornada.test.mjs).

const mismoPartido = (a, b) => a.local === b.local && (a.visitor || null) === (b.visitor || null) && a.torneoId === b.torneoId;
const igual = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * Cuenta los cambios de [remotos] (publicado) a [locales] (tablero): partidos nuevos, movidos de horario
 * (el mismo cruce quitado de un horario y puesto en otro), editados en el mismo horario y quitados.
 */
export function resumenCambios(remotos = {}, locales = {}) {
    const quitados = Object.keys(remotos).filter(k => !locales[k]);
    const nuevos = Object.keys(locales).filter(k => !remotos[k]);
    const editados = Object.keys(locales).filter(k => remotos[k] && !igual(remotos[k], locales[k]));
    let movidos = 0;
    const libres = new Set(nuevos);
    for (const q of quitados) {
        const n = [...libres].find(k => mismoPartido(remotos[q], locales[k]));
        if (n) { libres.delete(n); movidos++; }
    }
    return { nuevos: libres.size, movidos, editados: editados.length, quitados: quitados.length - movidos };
}

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

/** "3 nuevos, 1 movido y 2 quitados" (o "Sin cambios"). */
export function textoCambios(r) {
    const partes = [
        r.nuevos && plural(r.nuevos, 'nuevo', 'nuevos'),
        r.movidos && plural(r.movidos, 'movido', 'movidos'),
        r.editados && plural(r.editados, 'editado', 'editados'),
        r.quitados && plural(r.quitados, 'quitado', 'quitados'),
    ].filter(Boolean);
    if (!partes.length) return 'Sin cambios';
    return partes.length === 1 ? partes[0] : partes.slice(0, -1).join(', ') + ' y ' + partes.at(-1);
}

/** Horarios que el autogenerador llenó: los que tiene [despues] y no tenía [antes]. */
/** Horarios nuevos tras autogenerar: los que estaban libres y los que tenían un solo equipo y ya tienen rival. */
export const horariosNuevos = (antes = {}, despues = {}) => Object.keys(despues).filter(k => !antes[k] || (!antes[k].visitor && !!despues[k]?.visitor));
