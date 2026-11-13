// Liga: torneos, jugadores y jornada semanal. Lo usan Torneos, Jornada, Partidos, Jugadores y Cobros.
// Mismo formato y mismas transacciones que CanteraRepository.kt de la app Android.
import { db, bitacora, conId } from './firebase.js';
import {
    collection, doc, getDoc, getDocs, onSnapshot, query, where, runTransaction, writeBatch, setDoc,
    deleteField, increment, FieldPath, arrayUnion, deleteDoc,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';

const torneosRef = collection(db, 'torneos');
const jugadoresRef = collection(db, 'jugadores');
const resumenJugadoresRef = doc(db, 'resumen', 'jugadores');
const ACTIVOS = ['activo', 'liguilla'];

import { normalizarNombre, limpiarNombre, coincide } from './nombres.js';
export { normalizarNombre, limpiarNombre, coincide };

// ---------- Jugadores ----------

const num = (v) => (typeof v === 'number' ? v : 0);
function jugadorDe(id, d) {
    return {
        id, nombre: d.nombre || '',
        anioNacimiento: typeof d.anioNacimiento === 'number' ? d.anioNacimiento : (d.fechaNacimiento ? Number(String(d.fechaNacimiento).slice(0, 4)) || null : null),
        partidos: num(d.partidos), goles: num(d.goles), faltas: num(d.faltas), torneos: num(d.torneos),
        campeonatos: num(d.campeonatos), campeonGoleador: num(d.campeonGoleador), mvp: num(d.mvp),
    };
}

/** Lo que la web pública muestra de un jugador (resumen/jugadores). */
const resumenWeb = (j) => ({
    nombre: j.nombre, ...(j.anioNacimiento ? { anioNacimiento: j.anioNacimiento } : {}),
    partidos: j.partidos, goles: j.goles, faltas: j.faltas, torneos: j.torneos,
    campeonatos: j.campeonatos, campeonGoleador: j.campeonGoleador, mvp: j.mvp,
});

/** Todos los jugadores (de `resumen/jugadores`: 1 lectura con todos), ordenados por nombre. */
export function escucharJugadores(cb, onError) {
    return onSnapshot(resumenJugadoresRef, (snap) => {
        const mapa = snap.get('jugadores') || {};
        cb(Object.entries(mapa).filter(([, d]) => d?.nombre).map(([id, d]) => jugadorDe(id, d))
            .sort((a, b) => normalizarNombre(a.nombre).localeCompare(normalizarNombre(b.nombre))));
    }, onError);
}

export const esDuplicado = (lista, nombre, anio, salvoId = null) =>
    lista.some(j => j.id !== salvoId && normalizarNombre(j.nombre) === normalizarNombre(nombre) && j.anioNacimiento === anio);

/** Crea un jugador (ficha + resumen de la web en un batch) y lo regresa. */
export async function crearJugador(nombre, anioNacimiento) {
    const ref = doc(jugadoresRef);
    const limpio = limpiarNombre(nombre);
    const j = jugadorDe(ref.id, { nombre: limpio, anioNacimiento });
    const b = writeBatch(db);
    b.set(ref, {
        nombre: limpio, nombreBusqueda: normalizarNombre(limpio), anioNacimiento,
        partidos: 0, goles: 0, faltas: 0, torneos: 0, campeonatos: 0, campeonGoleador: 0, mvp: 0,
        creado: new Date().toISOString(),
    });
    b.set(resumenJugadoresRef, { jugadores: { [ref.id]: resumenWeb(j) } }, { merge: true });
    await b.commit();
    return j;
}

/**
 * Renombra a un jugador dentro de un torneo (plantillas, partidos y MVP), sobre los datos tal cual
 * vienen de Firestore. Igual que RenombrarJugador.kt.
 */
function renombrador(jugadorId, viejo, nuevo) {
    const viejoNorm = normalizarNombre(viejo);
    const equiposDelJugador = (equipos) => new Set((equipos || [])
        .filter(e => (e?.jugadores || []).some(j => j?.jugadorId === jugadorId)).map(e => e.nombre).filter(Boolean));
    const equipos = (eqs) => (eqs || []).map(e => !e?.jugadores ? e
        : { ...e, jugadores: e.jugadores.map(j => j?.jugadorId === jugadorId ? { ...j, nombre: nuevo } : j) });
    const entrada = (j, enSuEquipo) => {
        if (typeof j === 'string') return enSuEquipo && normalizarNombre(j) === viejoNorm ? nuevo : j;
        if (j && typeof j === 'object') {
            const ok = j.jugadorId ? j.jugadorId === jugadorId : enSuEquipo && normalizarNombre(j.nombre) === viejoNorm;
            return ok ? { ...j, nombre: nuevo } : j;
        }
        return j;
    };
    const games = (gs, delJugador) => {
        const norm = new Set([...delJugador].map(normalizarNombre));
        return (gs || []).map(g => {
            if (!g || typeof g !== 'object') return g;
            const r = { ...g };
            for (const lado of ['local', 'visitor']) {
                const l = g[lado];
                if (!l?.jugadores) continue;
                const en = norm.has(normalizarNombre(l.nombre));
                r[lado] = { ...l, jugadores: l.jugadores.map(j => entrada(j, en)) };
            }
            if (g.mvp) r.mvp = entrada(g.mvp, norm.has(normalizarNombre(g.mvp.equipo)));
            return r;
        });
    };
    return { equiposDelJugador, equipos, games };
}

/**
 * Cambia nombre y año de un jugador en una transacción: ficha, resumen de la web y, si cambió el
 * nombre, plantillas y partidos de los torneos activos donde está inscrito. Queda en la bitácora.
 */
export async function editarJugador(jugador, nombre, anioNacimiento, otros, usuario) {
    const limpio = limpiarNombre(nombre);
    if (!limpio) throw new Error('El jugador necesita un nombre');
    if (esDuplicado(otros, limpio, anioNacimiento, jugador.id)) throw new Error(`Ya existe otro jugador ${limpio} con ese año de nacimiento`);
    const renombra = limpio !== jugador.nombre;
    const conEl = !renombra ? [] : (await getDocs(query(torneosRef, where('status', 'in', ACTIVOS)))).docs
        .filter(d => renombrador(jugador.id, jugador.nombre, limpio).equiposDelJugador(d.get('equipos')).size).map(d => d.ref);
    const ref = doc(jugadoresRef, jugador.id);
    await runTransaction(db, async (tx) => {
        const js = await tx.get(ref);
        const torneos = await Promise.all(conEl.map(r => tx.get(r)));
        if (!js.exists()) throw new Error('No se encontró el jugador');
        const viejo = js.get('nombre') || jugador.nombre;
        const cambio = renombrador(jugador.id, viejo, limpio);
        if (limpio !== viejo) for (const s of torneos) {
            const delJugador = cambio.equiposDelJugador(s.get('equipos'));
            if (!delJugador.size) continue;
            const campos = { equipos: cambio.equipos(s.get('equipos')) };
            if (s.get('games')) campos.games = cambio.games(s.get('games'), delJugador);
            tx.update(s.ref, campos);
        }
        tx.update(ref, { nombre: limpio, nombreBusqueda: normalizarNombre(limpio), anioNacimiento, fechaNacimiento: deleteField() });
        tx.update(resumenJugadoresRef, new FieldPath('jugadores', jugador.id, 'nombre'), limpio,
            new FieldPath('jugadores', jugador.id, 'anioNacimiento'), anioNacimiento);
        const antes = `${viejo} (${js.get('anioNacimiento') ?? 'sin año'})`;
        bitacora(tx, usuario, 'jugador_editado', `${antes} → ${limpio} (${anioNacimiento})`, `jugadores/${jugador.id}`);
    });
}

/** Suma estadísticas (increment) a fichas y resumen de la web, dentro de una transacción. [stats]: { id: { goles, … } }. */
export function sumarStats(tx, stats) {
    const resumen = {};
    for (const [id, suma] of Object.entries(stats)) {
        const inc = Object.fromEntries(Object.entries(suma).filter(([, v]) => v).map(([k, v]) => [k, increment(v)]));
        if (!Object.keys(inc).length) continue;
        tx.set(doc(jugadoresRef, id), inc, { merge: true });
        resumen[id] = inc;
    }
    if (Object.keys(resumen).length) tx.set(resumenJugadoresRef, { jugadores: resumen }, { merge: true });
}

export { torneosRef, jugadoresRef, resumenJugadoresRef, ACTIVOS, conId, getDoc, getDocs, onSnapshot, query, where, runTransaction, writeBatch, setDoc, deleteField, arrayUnion, doc, collection, FieldPath };

// ---------- Torneos ----------

/** Torneos activos y en liguilla, en vivo, ordenados por nombre (los inactivos se piden aparte). */
export function escucharTorneosActivos(cb, onError) {
    return onSnapshot(query(torneosRef, where('status', 'in', ACTIVOS)),
        (snap) => cb(conId(snap).sort((a, b) => (a.nombre || '').toLowerCase().localeCompare((b.nombre || '').toLowerCase(), 'es'))), onError);
}

import { canchaDe, jornadaId } from '../../public-index/canchas.js';
import { obtenerIdSemana, ordenSemana } from './horarios.js';
import { mezclarEquipos, renombradorEquipos, estimarTamano } from '../torneos/dominio.js';
import { renombrar as renombrarLigados } from '../jornada/ligados.js';
import { serverTimestamp, addDoc } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';

export const jornadaRef = (semana, canchaId) => doc(db, 'jornadas_semanales', jornadaId(semana, canchaId));

/** Torneos inactivos de una cancha (una lectura, al pedir "Mostrar inactivos"). */
export async function torneosInactivos(canchaId) {
    return conId(await getDocs(query(torneosRef, where('status', '==', 'inactivo'))))
        .filter(t => canchaDe(t.cancha).id === canchaId).sort((a, b) => (a.nombre || '').toLowerCase().localeCompare((b.nombre || '').toLowerCase(), 'es'));
}

const torneoCampos = (d) => ({ nombre: d.nombre, status: d.status, equipos: d.equipos, horariosPermitidos: d.horarios });

export async function crearTorneo(d) {
    const ref = await addDoc(torneosRef, { ...torneoCampos(d), cancha: d.canchaId, cuotas: d.cuotas, limiteRefuerzos: d.limiteRefuerzos || null });
    return ref.id;
}

/**
 * Guarda el editor en una transacción (igual que actualizarTorneo de la app): conserva refuerzos y
 * equipos agregados desde otro dispositivo (mezclarEquipos) y, si hay renombres, cambia el nombre en
 * partidos, liguilla, jornada de esta semana y cobros. Regresa { equipos, bytes }.
 */
export async function actualizarTorneo(id, d, base) {
    const cascada = renombradorEquipos(d.renombres || {});
    const ref = doc(torneosRef, id), semana = obtenerIdSemana();
    let canchaId = canchaDe(null).id;
    const r = await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new Error('No se encontró el torneo');
        const datos = snap.data();
        canchaId = canchaDe(datos.cancha).id;
        const jornada = cascada.vacio ? null : await tx.get(jornadaRef(semana, datos.cancha));
        const mezclados = mezclarEquipos(base, d.equipos, datos.equipos || [], cascada);
        const campos = { ...torneoCampos({ ...d, equipos: mezclados }), cuotas: d.cuotas, limiteRefuerzos: d.limiteRefuerzos || null };
        if (!cascada.vacio) {
            if (datos.games) campos.games = cascada.games(datos.games);
            if (datos.configLiguilla) campos.configLiguilla = cascada.configLiguilla(datos.configLiguilla);
        }
        tx.update(ref, campos);
        if (jornada?.exists() && jornada.get('partidos')) tx.update(jornada.ref, { partidos: cascada.partidosJornada(jornada.get('partidos'), id) });
        return { equipos: mezclados, bytes: estimarTamano({ ...datos, ...campos }, id) };
    });
    if (!cascada.vacio) {
        await renombrarEnCobros(id, d.renombres);
        await renombrarEnLigados(canchaId, d.renombres);
    }
    return r;
}

// ---------- Equipos ligados entre canchas (equipos_ligados) ----------

const ligadosRef = collection(db, 'equipos_ligados');

/** Grupos de equipos ligados (no juegan a la misma hora en canchas distintas), en tiempo real. */
export function escucharLigados(cb, onError) {
    return onSnapshot(ligadosRef, (snap) => cb(conId(snap)
        .map(g => ({ id: g.id, nombre: g.nombre || '', miembros: (g.miembros || []).filter(m => m?.equipo).map(m => ({ cancha: canchaDe(m.cancha).id, equipo: m.equipo })) }))
        .sort((a, b) => a.nombre.toLowerCase().localeCompare(b.nombre.toLowerCase(), 'es'))), onError);
}

/** Crea (sin id) o reemplaza un grupo. Los miembros sin equipo no se guardan. */
export async function guardarGrupoLigado(g) {
    const datos = { nombre: g.nombre.trim(), miembros: g.miembros.filter(m => String(m.equipo || '').trim()).map(m => ({ cancha: m.cancha, equipo: m.equipo })) };
    await setDoc(g.id ? doc(ligadosRef, g.id) : doc(ligadosRef), datos);
}

export const borrarGrupoLigado = (id) => deleteDoc(doc(ligadosRef, id));

/** La liga de equipos entre canchas sigue al nuevo nombre (igual que renombrarEnLigados de la app). */
async function renombrarEnLigados(canchaId, renombres) {
    const grupos = conId(await getDocs(ligadosRef)).map(g => ({ id: g.id, nombre: g.nombre, miembros: (g.miembros || []).map(m => ({ cancha: canchaDe(m.cancha).id, equipo: m.equipo })) }));
    const cambios = renombrarLigados(grupos, canchaId, renombres);
    if (!cambios.length) return;
    const b = writeBatch(db);
    cambios.forEach(g => b.update(doc(ligadosRef, g.id), { miembros: g.miembros }));
    await b.commit();
}

/** Los cobros guardan el nombre del equipo: al renombrarlo se actualizan. */
async function renombrarEnCobros(torneoId, renombres) {
    const por = Object.fromEntries(Object.entries(renombres).map(([a, b]) => [normalizarNombre(a), b]));
    const docs = (await getDocs(query(collection(db, 'cobros'), where('torneoId', '==', torneoId)))).docs;
    const cambios = docs.map(d => [d.ref, por[normalizarNombre(d.get('equipo'))]]).filter(([, n]) => n);
    for (let i = 0; i < cambios.length; i += 400) {
        const b = writeBatch(db);
        cambios.slice(i, i + 400).forEach(([r, n]) => b.update(r, { equipo: n }));
        await b.commit();
    }
}

export async function eliminarTorneo(id, nombre, usuario) {
    const b = writeBatch(db);
    b.delete(doc(torneosRef, id));
    bitacora(b, usuario, 'torneo_eliminado', nombre, `torneos/${id}`);
    await b.commit();
}

export async function iniciarLiguillaEn(id, config) {
    const ref = doc(torneosRef, id);
    await runTransaction(db, async (tx) => {
        const s = await tx.get(ref);
        if (!s.exists()) throw new Error('No se encontró el torneo');
        const camp = s.get('configLiguilla')?.campeon;
        if (camp) throw new Error(`La liguilla ya estaba cerrada (campeón: ${camp}); no se volvió a guardar`);
        tx.update(ref, { status: 'liguilla', configLiguilla: config });
    });
}

export const actualizarLiguilla = (id, config) => runTransaction(db, async (tx) => { tx.update(doc(torneosRef, id), { configLiguilla: config }); });

/** Cierra la final y suma torneos, campeonatos y goleo a los jugadores (una sola vez). */
export async function cerrarLiguilla(id, config, stats) {
    const ref = doc(torneosRef, id);
    await runTransaction(db, async (tx) => {
        const s = await tx.get(ref);
        if (!s.exists()) throw new Error('No se encontró el torneo');
        const camp = s.get('configLiguilla')?.campeon;
        if (camp) throw new Error(`La liguilla ya estaba cerrada (campeón: ${camp}); no se volvió a guardar`);
        tx.update(ref, { configLiguilla: config });
        sumarStats(tx, stats);
    });
}

export const SEMANAS_JORNADA = 8;

/** Archiva un torneo con campeón y borra jornadas viejas sin torneos activos. Regresa cuántas borró. */
export async function archivarTorneo(id, usuario) {
    const ref = doc(torneosRef, id);
    const t = await runTransaction(db, async (tx) => {
        const s = await tx.get(ref);
        if (!s.exists()) throw new Error('No se encontró el torneo');
        const d = s.data();
        if (!d.configLiguilla?.campeon) throw new Error('Solo se archiva un torneo con campeón');
        tx.update(ref, {
            status: 'inactivo', horariosPermitidos: deleteField(), limiteRefuerzos: deleteField(),
            'configLiguilla.equiposEnJuego': deleteField(), 'configLiguilla.equiposClasificados': deleteField(), archivado: new Date().toISOString(),
        });
        bitacora(tx, usuario, 'torneo_archivado', `${d.nombre} (campeón: ${d.configLiguilla.campeon})`, `torneos/${id}`);
        return d;
    });
    try { return await limpiarJornadasViejas(canchaDe(t.cancha).id); } catch { return 0; }
}

export async function limpiarJornadasViejas(canchaId) {
    const activos = new Set((await getDocs(query(torneosRef, where('status', 'in', ACTIVOS)))).docs.map(d => d.id));
    const hace = new Date(); hace.setDate(hace.getDate() - 7 * SEMANAS_JORNADA);
    const limite = ordenSemana(obtenerIdSemana(hace));
    const viejas = (await getDocs(collection(db, 'jornadas_semanales'))).docs.filter(d => {
        const semana = d.id.split('_')[0], orden = ordenSemana(semana);
        if (orden == null || jornadaId(semana, canchaId) !== d.id) return false;
        return orden < limite && !Object.values(d.get('partidos') || {}).some(p => activos.has(p?.torneoId));
    });
    for (let i = 0; i < viejas.length; i += 400) {
        const b = writeBatch(db);
        viejas.slice(i, i + 400).forEach(d => b.delete(d.ref));
        await b.commit();
    }
    return viejas.length;
}

/** Entrada suelta de bitácora (autorizaciones, cuotas cambiadas). */
export async function registrarEnBitacora(usuario, accion, detalle, ref = '') {
    const b = writeBatch(db);
    bitacora(b, usuario, accion, detalle, ref);
    await b.commit();
}
export { serverTimestamp };
