// Partidos: guardar el resultado (Firestore) y el marcador en vivo de la TV (Realtime Database, en_vivo/{cancha}).
// Igual que guardarResultado (CanteraRepository.kt) y EnVivoRepository.kt de la app.
import { db, rtdb } from '../comun/firebase.js';
import { torneosRef, jornadaRef, sumarStats, lideresTrasSumar, runTransaction, doc, arrayUnion, FieldPath, avisarCambio, VERSION_TORNEOS, VERSION_JORNADAS } from '../comun/liga.js';
import { canchaDe, enVivoId } from '../../public-index/canchas.js';
import { estimarTamano } from '../torneos/dominio.js';
import { compactarPartido, expandirTorneo } from '../../public-index/partidos-compactos.js';
import { resolver, porActualizar } from '../../public-index/torneo-corto.js';
import { ref, get, set, runTransaction as rtdbTransaction } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-database.js';

export class PartidoYaFinalizado extends Error { constructor() { super('Este partido ya estaba finalizado; no se volvió a guardar'); } }

/**
 * Guarda el resultado, marca el partido como finalizado y suma estadísticas en una transacción.
 * Si ya estaba finalizado lanza PartidoYaFinalizado sin escribir nada. [actualizarEquipos] recibe los
 * equipos leídos dentro de la transacción (para agregar refuerzos). Si es de un torneo corto, también pone en las jornadas
 * a los equipos que con este resultado ya tienen rival. Regresa el tamaño del torneo.
 */
export async function guardarResultado({ key, torneoId }, canchaId, semana, game, stats, actualizarEquipos) {
    const tRef = doc(torneosRef, torneoId), jRef = jornadaRef(semana, canchaId);
    const r = await runTransaction(db, async (tx) => {
        const js = await tx.get(jRef), ts = await tx.get(tRef);
        if (js.get(new FieldPath('partidos', key, 'status')) === 'finalizado') throw new PartidoYaFinalizado();
        if (!js.exists()) throw new Error(`No existe la jornada ${semana}`);
        if (!ts.exists()) throw new Error('No se encontró el torneo');
        const d = ts.data(), otras = [];
        if (game.corto) {
            const p = resolver(expandirTorneo({ id: torneoId, ...d })).find(x => x.id === game.corto);
            if (!p || p.local !== game.local.nombre || p.visitante !== game.visitor.nombre) throw new Error('El calendario de este torneo cambió y falta publicarlo (Torneos → Publicar calendario).');
            for (const sem of (d.corto.semanas || []).filter(x => x !== semana)) otras.push(await tx.get(jornadaRef(sem, canchaId)));
        }
        const equipos = actualizarEquipos(ts.get('equipos') || []);
        // Compacto: los jugadores de la plantilla se guardan sin su nombre (ver partidos-compactos.js)
        const compacto = compactarPartido(game, equipos);
        tx.update(tRef, { games: arrayUnion(compacto), equipos });
        tx.update(jRef, new FieldPath('partidos', key, 'status'), 'finalizado');
        const despues = { ...d, games: [...(d.games || []), compacto], equipos };
        if (game.corto) for (const j of [js, ...otras]) {
            for (const [k, p] of porActualizar(j.get('partidos'), expandirTorneo({ id: torneoId, ...despues }))) if (j !== js || k !== key) tx.update(j.ref, new FieldPath('partidos', k), p);
        }
        sumarStats(tx, stats);
        return estimarTamano(despues, torneoId);
    });
    // La web pública y la TV ven el resultado (versiones/ en Realtime Database)
    avisarCambio(VERSION_TORNEOS, VERSION_JORNADAS);
    // Líderes de la web pública (resumen/lideres): fuera de la transacción, sin detener el guardado
    await lideresTrasSumar(stats);
    return r;
}

const liveRef = (canchaId) => ref(rtdb, `en_vivo/${enVivoId(canchaId)}`);

/** Equipo local del partido que se está transmitiendo en esa cancha, si hay uno. */
export async function localEnVivo(canchaId) {
    const s = (await get(liveRef(canchaId))).val();
    return s?.status === 'live' ? s.local?.nombre || null : null;
}

const vivo = (j) => ({ nombre: j.nombre, goles: j.goles, faltas: j.faltas, amarillas: j.amarillas, rojas: j.rojas, asistencia: true, jugadorId: j.jugadorId || null });

export function publicarEnVivo(canchaId, p, local, visitor) {
    return set(liveRef(canchaId), {
        status: 'live', cancha: canchaId, desempate: canchaDe(canchaId).desempate, partidoKey: p.key, torneoId: p.torneoId, torneo: p.nombreTorneo,
        actualizado: new Date().toISOString(),
        local: { nombre: p.local, goles: local.reduce((t, j) => t + j.goles, 0), jugadores: local.filter(j => j.asistencia).map(vivo) },
        visitor: { nombre: p.visitor, goles: visitor.reduce((t, j) => t + j.goles, 0), jugadores: visitor.filter(j => j.asistencia).map(vivo) },
    });
}

/** Muestra el resultado final en la TV y lo borra 20 s después (si sigue siendo ese resultado). */
export async function finalizarEnVivo(canchaId, { winner, local, golesLocal, visitor, golesVisitor, porDesempate, mvp, empate = false }) {
    const r = liveRef(canchaId), actualizado = new Date().toISOString();
    await set(r, {
        status: 'finished', cancha: canchaId, desempate: porDesempate ? canchaDe(canchaId).desempate : null, actualizado, winner,
        local: { nombre: local, goles: golesLocal }, visitor: { nombre: visitor, goles: golesVisitor }, mvp: mvp || null, empate: empate || null,
    });
    setTimeout(() => {
        rtdbTransaction(r, (actual) => (actual?.status === 'finished' && actual?.actualizado === actualizado ? null : actual)).catch(() => {});
    }, 20000);
}
