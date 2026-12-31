// Liga: torneos, jugadores y jornada semanal. Lo usan Torneos, Jornada, Partidos, Jugadores y Cobros.
// Mismo formato y mismas transacciones que CanteraRepository.kt de la app Android.
import { db, rtdb, bitacora, conId } from './firebase.js';
import { ref as refRtdb, set as setRtdb, serverTimestamp as horaRtdb } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-database.js';
import { subirVersiones, VERSION_TORNEOS, VERSION_JORNADAS } from '../../public-index/versiones.js';
import {
    collection, doc, query, where, runTransaction, writeBatch, setDoc, deleteDoc, deleteField, increment, FieldPath, arrayUnion,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
// Lecturas medidas por módulo (?medir → lecturasPanel() en la consola)
import { onSnapshot, getDoc, getDocs } from './lecturas.js';
import { entradaSalon, historialesDeTorneo, tamanoAprox, LIMITE_SALON_BYTES } from '../../public-index/resumenes-torneo.js';
import { sumarFichas, unificarEnTorneo, unificarHistoriales, unificarSalon } from '../jugadores/unificar-calc.js';
import { expandirTorneo, expandirPartidos, compactarPartidos, recompactar } from '../../public-index/partidos-compactos.js';
import { esCorto, tipoDe, guardarCorto, renombrarCorto, porSemana, ponerEnJornada, conservarCortos } from '../../public-index/torneo-corto.js';
import { PARTES_JUGADORES, parteJugador, idParte, idsPartes, repartir, unir } from '../../public-index/partes-jugadores.js';
import { prefijosBusqueda, lideresDesde, fusionarLideres, mismosLideres, VERSION_BUSQUEDA } from '../../public-index/jugadores-web.js';
import { referenciaCopa } from '../../juego/estadisticas.js';

const torneosRef = collection(db, 'torneos');
const jugadoresRef = collection(db, 'jugadores');
// Lo que la web muestra de los jugadores, repartido en resumen/jugadores_0..3 por la primera letra del id
// (public-index/partes-jugadores.js ↔ PartesJugadores.kt)
const resumenParteRef = (n) => doc(db, 'resumen', idParte(n));
const resumenDe = (jugadorId) => resumenParteRef(parteJugador(jugadorId));
const resumenPartesRefs = idsPartes().map(id => doc(db, 'resumen', id));
// Líderes de la web pública y referencia de la carta de Copa (public-index/jugadores-web.js ↔ JugadoresWeb.kt)
const lideresRef = doc(db, 'resumen', 'lideres');
// Documento único de antes de repartir (se reparte y se borra una vez, ver repartirResumenViejo)
const resumenViejoRef = doc(db, 'resumen', 'jugadores');
// Resúmenes de torneos cerrados para la web pública (ver public-index/resumenes-torneo.js)
const resumenSalonRef = doc(db, 'resumen', 'salon');
const historialRef = (jugadorId) => doc(db, 'historial_jugadores', jugadorId);
const ACTIVOS = ['activo', 'liguilla'];

/**
 * Sube versiones/{clave} en Realtime Database después de guardar torneos o jornadas: así la web pública y la
 * TV saben que cambió y no vuelven a pagar en Firestore lo que no cambió (ver public-index/versiones.js ↔
 * Versiones.kt). Nunca falla: si no se pudo, la web lo verá a más tardar en MAX_COPIA_MS.
 */
export const avisarCambio = (...claves) => subirVersiones((c) => setRtdb(refRtdb(rtdb, `versiones/${c}`), horaRtdb()), ...claves);
export { VERSION_TORNEOS, VERSION_JORNADAS };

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

/** Lo que la web pública muestra de un jugador (su parte de resumen/jugadores_0..3). */
const resumenWeb = (j) => ({
    nombre: j.nombre, ...(j.anioNacimiento ? { anioNacimiento: j.anioNacimiento } : {}),
    partidos: j.partidos, goles: j.goles, faltas: j.faltas, torneos: j.torneos,
    campeonatos: j.campeonatos, campeonGoleador: j.campeonGoleador, mvp: j.mvp,
});

/**
 * Todos los jugadores (de resumen/jugadores_0..3: 1 lectura por parte), ordenados por nombre.
 * La lista sale cuando ya llegaron todas las partes. Igual que CanteraRepository.jugadores().
 */
export function escucharJugadores(cb, onError) {
    const partes = new Array(PARTES_JUGADORES).fill(null);   // { mapa, servidor } de cada parte
    let revisado = false, lideresRevisados = false;
    const quitar = resumenPartesRefs.map((ref, n) => onSnapshot(ref, (snap) => {
        partes[n] = { mapa: snap.get('jugadores') || {}, servidor: !snap.metadata?.fromCache };
        if (partes.some(p => !p)) return;
        const mapa = unir(partes.map(p => p.mapa));
        // Todas vacías y del servidor: quizá falta repartir el documento único de antes (una sola vez)
        if (!revisado && !Object.keys(mapa).length && partes.every(p => p.servidor)) {
            revisado = true;
            repartirResumenViejo().catch(e => console.warn('Resumen de jugadores:', e));
        }
        const lista = Object.entries(mapa).filter(([, d]) => d?.nombre).map(([id, d]) => jugadorDe(id, d))
            .sort((a, b) => normalizarNombre(a.nombre).localeCompare(normalizarNombre(b.nombre)));
        // Con la lista completa del servidor, una vez por página: líderes y búsqueda de la web al día
        if (!lideresRevisados && lista.length && partes.every(p => p.servidor)) {
            lideresRevisados = true;
            revisarLideres(lista).catch(e => console.warn('Líderes de la web:', e));
        }
        cb(lista);
    }, onError));
    return () => quitar.forEach(f => f());
}

/**
 * Rehace resumen/lideres desde la lista completa si cambió (1 lectura; 1 escritura solo si hace falta),
 * con la referencia de la carta de Copa (solo la calcula el panel: el juego no tiene espejo en la app).
 * Si la búsqueda de la web es de una versión anterior (o nunca se hizo), antes escribe `prefijos` en
 * cada jugador y borra fechas de nacimiento completas del formato anterior: las fichas son públicas.
 */
export async function revisarLideres(lista) {
    const s = await getDoc(lideresRef);
    const version = s.exists() ? s.get('version') || 0 : 0;
    if (version < VERSION_BUSQUEDA) await escribirPrefijos(lista);
    const esperado = lideresDesde(lista);
    const copa = referenciaCopa(lista);
    const igual = s.exists() && version >= VERSION_BUSQUEDA && mismosLideres(esperado, s.data())
        && JSON.stringify(s.get('copa') || null) === JSON.stringify(copa);
    if (igual) return false;
    await setDoc(lideresRef, { ...esperado, copa, version: VERSION_BUSQUEDA, actualizado: new Date().toISOString() });
    return true;
}

/** `prefijos` de búsqueda en cada jugador (en lotes de 400). goles: increment(0) lo crea si faltaba, para ordenar. */
async function escribirPrefijos(lista) {
    for (let i = 0; i < lista.length; i += 400) {
        const b = writeBatch(db);
        for (const j of lista.slice(i, i + 400)) {
            b.set(doc(jugadoresRef, j.id), { prefijos: prefijosBusqueda(j.nombre), goles: increment(0), fechaNacimiento: deleteField() }, { merge: true });
        }
        await b.commit();
    }
}

/**
 * Pone al día resumen/lideres tras sumar estadísticas, editar o unificar: lee los líderes y las fichas de
 * [ids] (las cifras solo suben, así que basta con fusionarlos) y quita [quitar]. Si aún no hay líderes no
 * hace nada (los crea la revisión del panel). Igual que CanteraRepository.actualizarLideres.
 */
export async function actualizarLideres(ids, quitar = []) {
    const unicos = [...new Set(ids)].filter(Boolean);
    if (!unicos.length && !quitar.length) return;
    await runTransaction(db, async (tx) => {
        const s = await tx.get(lideresRef);
        if (!s.exists()) return;
        const fichas = await Promise.all(unicos.map(id => tx.get(doc(jugadoresRef, id))));
        const frescos = fichas.filter(f => f.exists()).map(f => jugadorDe(f.id, f.data()));
        const nuevo = fusionarLideres(s.data(), frescos, quitar);
        if (!mismosLideres(nuevo, s.data())) tx.update(lideresRef, { ...nuevo, actualizado: new Date().toISOString() });
    });
}

/** Tras sumar estadísticas no se detiene a nadie si los líderes fallan: se corrigen en la siguiente revisión. */
export const lideresTrasSumar = (stats) => actualizarLideres(Object.keys(stats || {})).catch(e => console.warn('Líderes de la web:', e));

/**
 * Si existe el documento único de antes (resumen/jugadores), copia sus jugadores a las partes y lo borra.
 * Cuesta 1 lectura y solo corre cuando todas las partes llegaron vacías. La app Android hace lo mismo en
 * su revisión semanal (que además las compara contra la colección `jugadores`).
 */
async function repartirResumenViejo() {
    const viejo = await getDoc(resumenViejoRef);
    const mapa = viejo.get('jugadores') || {};
    if (!Object.keys(mapa).length) return;
    const b = writeBatch(db);
    repartir(mapa).forEach((parte, n) => {
        if (Object.keys(parte).length) b.set(resumenParteRef(n), { jugadores: parte }, { merge: true });
    });
    await b.commit();
    // Solo el admin puede borrarlo; si no, se queda (ya nadie lo lee)
    try { await deleteDoc(resumenViejoRef); } catch { /* sin permiso */ }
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
        nombre: limpio, nombreBusqueda: normalizarNombre(limpio), prefijos: prefijosBusqueda(limpio), anioNacimiento,
        partidos: 0, goles: 0, faltas: 0, torneos: 0, campeonatos: 0, campeonGoleador: 0, mvp: 0,
        creado: new Date().toISOString(),
    });
    b.set(resumenDe(ref.id), { jugadores: { [ref.id]: resumenWeb(j) } }, { merge: true });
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
    // Fuera de la transacción solo se eligen los torneos donde está (de la escucha abierta si la hay); dentro se releen
    const conEl = !renombra ? [] : (await torneosActivosCrudos())
        .filter(t => renombrador(jugador.id, jugador.nombre, limpio).equiposDelJugador(t.datos.equipos).size).map(t => doc(torneosRef, t.id));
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
            // Los partidos compactos toman el nombre nuevo de la plantilla; los completos se renombran aquí
            if (s.get('games')) campos.games = recompactar(s.get('games'), s.get('equipos'), campos.equipos, (gs) => cambio.games(gs, delJugador));
            tx.update(s.ref, campos);
        }
        tx.update(ref, { nombre: limpio, nombreBusqueda: normalizarNombre(limpio), prefijos: prefijosBusqueda(limpio), anioNacimiento, fechaNacimiento: deleteField() });
        tx.update(resumenDe(jugador.id), new FieldPath('jugadores', jugador.id, 'nombre'), limpio,
            new FieldPath('jugadores', jugador.id, 'anioNacimiento'), anioNacimiento);
        const antes = `${viejo} (${js.get('anioNacimiento') ?? 'sin año'})`;
        bitacora(tx, usuario, 'jugador_editado', `${antes} → ${limpio} (${anioNacimiento})`, `jugadores/${jugador.id}`);
    });
    if (conEl.length) avisarCambio(VERSION_TORNEOS);
    // Si es líder, la web ve su nombre nuevo
    await actualizarLideres([jugador.id]).catch(e => console.warn('Líderes de la web:', e));
}

/**
 * Unifica dos fichas de la misma persona: [quedaId] se conserva (con su nombre y año) y [quitaId] se borra.
 * Suma estadísticas, cambia a quien se quita por quien queda en los torneos (activos y los cerrados de su
 * historial), junta sus historiales y corrige el salón de la fama. Todo en una transacción y en la bitácora.
 * Igual que CanteraRepository.unificarJugadores (Kotlin).
 */
export async function unificarJugadores(quedaId, quitaId, usuario) {
    if (!quedaId || !quitaId || quedaId === quitaId) throw new Error('Elige dos jugadores distintos');
    // Fuera de la transacción solo se buscan los torneos donde está quien se quita; dentro se vuelven a leer
    const activos = (await torneosActivosCrudos())
        .filter(t => (t.datos.equipos || []).some(e => (e?.jugadores || []).some(j => j?.jugadorId === quitaId))).map(t => t.id);
    const cerrados = Object.keys((await getDoc(historialRef(quitaId))).get('torneos') || {});
    const refs = [...new Set([...activos, ...cerrados])].map(id => doc(torneosRef, id));
    const r = await runTransaction(db, async (tx) => {
        const [qs, xs, hq, hx, salon] = await Promise.all([
            tx.get(doc(jugadoresRef, quedaId)), tx.get(doc(jugadoresRef, quitaId)),
            tx.get(historialRef(quedaId)), tx.get(historialRef(quitaId)), tx.get(resumenSalonRef),
        ]);
        const torneos = await Promise.all(refs.map(r => tx.get(r)));
        if (!qs.exists() || !xs.exists()) throw new Error('No se encontró alguno de los jugadores');
        const queda = { id: quedaId, nombre: qs.get('nombre') || '' }, quita = { id: quitaId, nombre: xs.get('nombre') || '' };
        let cambiados = 0;
        for (const s of torneos) {
            if (!s.exists()) continue;
            const r = unificarEnTorneo(s.get('equipos'), expandirPartidos(s.get('games'), s.get('equipos')), quita, queda);
            if (!r.cambio) continue;
            const campos = { equipos: r.equipos };
            if (s.get('games')) campos.games = compactarPartidos(r.games, r.equipos);
            tx.update(s.ref, campos);
            cambiados++;
        }
        const ficha = sumarFichas(qs.data(), xs.data());
        tx.update(qs.ref, ficha);
        tx.delete(xs.ref);
        // Pueden vivir en partes distintas del resumen
        const web = resumenWeb({ ...ficha, nombre: queda.nombre });
        if (parteJugador(quedaId) === parteJugador(quitaId)) {
            tx.set(resumenDe(quedaId), { jugadores: { [quedaId]: web, [quitaId]: deleteField() } }, { merge: true });
        } else {
            tx.set(resumenDe(quedaId), { jugadores: { [quedaId]: web } }, { merge: true });
            tx.set(resumenDe(quitaId), { jugadores: { [quitaId]: deleteField() } }, { merge: true });
        }
        if (hx.exists()) {
            tx.set(historialRef(quedaId), unificarHistoriales(hq.data(), hx.data()));
            tx.delete(hx.ref);
        }
        if (salon.exists()) {
            const r = unificarSalon(salon.get('torneos'), quita, queda);
            if (r.cambio) tx.update(resumenSalonRef, { torneos: r.torneos });
        }
        bitacora(tx, usuario, 'jugadores_unificados', `${quita.nombre} (${xs.get('anioNacimiento') ?? 'sin año'}) → ${queda.nombre} (${ficha.anioNacimiento ?? 'sin año'})`, `jugadores/${quedaId}`);
        return { torneos: cambiados };
    });
    if (r.torneos) avisarCambio(VERSION_TORNEOS);
    await actualizarLideres([quedaId], [quitaId]).catch(e => console.warn('Líderes de la web:', e));
    return r;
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
    // Una escritura por parte del resumen que tenga a alguno de estos jugadores
    repartir(resumen).forEach((parte, n) => {
        if (Object.keys(parte).length) tx.set(resumenParteRef(n), { jugadores: parte }, { merge: true });
    });
}

export { torneosRef, jugadoresRef, ACTIVOS, conId, getDoc, getDocs, onSnapshot, query, where, runTransaction, writeBatch, setDoc, deleteField, arrayUnion, doc, collection, FieldPath };

// ---------- Torneos ----------

/**
 * Torneos activos y en liguilla tal como los mandó el servidor a la escucha de esta página
 * ([{ id, datos }]), o null si no hay escucha abierta o solo trae la copia local. Igual que
 * activosDelServidor de CanteraRepository.kt.
 */
let activosDelServidor = null;

/** Torneos activos y en liguilla, en vivo, ordenados por nombre (los inactivos se piden aparte). */
export function escucharTorneosActivos(cb, onError) {
    let enviado = false;
    const quitar = onSnapshot(query(torneosRef, where('status', 'in', ACTIVOS)), { includeMetadataChanges: true },
        (snap) => {
            activosDelServidor = snap.metadata.fromCache ? null : snap.docs.map(d => ({ id: d.id, datos: d.data() }));
            // Un aviso que solo cambia metadatos (copia local → servidor) no trae torneos distintos
            if (enviado && !snap.docChanges().length) return;
            enviado = true;
            cb(conId(snap).map(expandirTorneo).sort((a, b) => (a.nombre || '').toLowerCase().localeCompare((b.nombre || '').toLowerCase(), 'es')));
        },
        (e) => { activosDelServidor = null; onError?.(e); });
    return () => { activosDelServidor = null; quitar(); };
}

/**
 * Torneos activos y en liguilla ([{ id, datos }]): de la escucha de esta página si está abierta (sin
 * lecturas) o con una consulta. Las transacciones releen los que les importan; esto solo elige cuáles.
 */
async function torneosActivosCrudos() {
    return activosDelServidor ?? (await getDocs(query(torneosRef, where('status', 'in', ACTIVOS)))).docs.map(d => ({ id: d.id, datos: d.data() }));
}

import { canchaDe, jornadaId, RAPIDO } from '../../public-index/canchas.js';
import { obtenerIdSemana, ordenSemana } from './horarios.js';
import { mezclarEquipos, renombradorEquipos, estimarTamano } from '../torneos/dominio.js';
import { serverTimestamp, addDoc } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';

export const jornadaRef = (semana, canchaId) => doc(db, 'jornadas_semanales', jornadaId(semana, canchaId));

const INACTIVOS_CON_CANCHA = 'inactivos-con-cancha';
const leerMarca = () => { try { return localStorage.getItem(INACTIVOS_CON_CANCHA) === '1'; } catch { return false; } };
const ponerMarca = () => { try { localStorage.setItem(INACTIVOS_CON_CANCHA, '1'); } catch { /* sin almacenamiento */ } };

/**
 * Torneos inactivos de una cancha (al pedir "Mostrar inactivos"). Solo descarga los de esa cancha
 * (status == inactivo y cancha == id). Los de fútbol rápido más viejos no tienen campo `cancha`: la primera
 * vez que este navegador pide los de fútbol rápido descarga todos los inactivos, les pone `cancha: 'rapido'`
 * a los que no lo tienen y lo recuerda; desde ahí también filtra. Igual que CanteraRepository.torneosInactivos.
 */
export async function torneosInactivos(canchaId) {
    const inactivos = [where('status', '==', 'inactivo')];
    let snap;
    if (canchaId !== RAPIDO || leerMarca()) {
        snap = await getDocs(query(torneosRef, ...inactivos, where('cancha', '==', canchaId)));
    } else {
        snap = await getDocs(query(torneosRef, ...inactivos));
        if (!snap.metadata.fromCache) try {
            const sinCancha = snap.docs.filter(d => typeof d.get('cancha') !== 'string');
            for (let i = 0; i < sinCancha.length; i += 400) {
                const b = writeBatch(db);
                sinCancha.slice(i, i + 400).forEach(d => b.update(d.ref, { cancha: RAPIDO }));
                await b.commit();
            }
            ponerMarca();
        } catch { /* se intenta otra vez la próxima */ }
    }
    return conId(snap).map(expandirTorneo).filter(t => canchaDe(t.cancha).id === canchaId)
        .sort((a, b) => (a.nombre || '').toLowerCase().localeCompare((b.nombre || '').toLowerCase(), 'es'));
}

// `tipo` y `corto` solo en eliminación directa y Mundial (los de liga quedan como siempre)
const torneoCampos = (d) => ({ nombre: d.nombre, status: d.status, equipos: d.equipos, horariosPermitidos: d.horarios, ...(esCorto(d) ? { tipo: d.tipo } : {}) });

export async function crearTorneo(d) {
    const ref = await addDoc(torneosRef, { ...torneoCampos(d), cancha: d.canchaId, cuotas: d.cuotas, limiteRefuerzos: d.limiteRefuerzos || null, ...(esCorto(d) ? { corto: guardarCorto(null, d.corto) } : {}) });
    avisarCambio(VERSION_TORNEOS);
    return ref.id;
}

/**
 * Guarda el editor en una transacción (igual que actualizarTorneo de la app): conserva refuerzos y
 * equipos agregados desde otro dispositivo (mezclarEquipos) y, si hay renombres, cambia el nombre en
 * partidos, liguilla, jornada de esta semana (y las de su calendario, si es torneo corto) y cobros. Regresa
 * { equipos, bytes, corto }.
 */
export async function actualizarTorneo(id, d, base) {
    const cascada = renombradorEquipos(d.renombres || {});
    const ref = doc(torneosRef, id), semana = obtenerIdSemana();
    const r = await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new Error('No se encontró el torneo');
        const datos = snap.data();
        const semanas = cascada.vacio ? [] : [...new Set([semana, ...(datos.corto?.semanas || [])])];
        const jornadas = await Promise.all(semanas.map(x => tx.get(jornadaRef(x, datos.cancha))));
        if (((datos.games || []).length || datos.corto?.semanas?.length) && tipoDe(datos) !== tipoDe(d)) throw new Error('El tipo de torneo ya no se puede cambiar: ya tiene partidos.');
        const mezclados = mezclarEquipos(base, d.equipos, datos.equipos || [], cascada);
        // Siempre con su cancha (los de fútbol rápido viejos no la traían): así "Mostrar inactivos" la filtra
        const campos = { ...torneoCampos({ ...d, equipos: mezclados }), cuotas: d.cuotas, limiteRefuerzos: d.limiteRefuerzos || null, cancha: canchaDe(datos.cancha).id };
        // Con las plantillas nuevas: quien salió de una vuelve a guardarse con su nombre en sus partidos
        if (datos.games) campos.games = recompactar(datos.games, datos.equipos, mezclados, cascada.vacio ? undefined : cascada.games);
        if (!cascada.vacio && datos.configLiguilla) campos.configLiguilla = cascada.configLiguilla(datos.configLiguilla);
        if (esCorto(d)) campos.corto = guardarCorto(renombrarCorto(datos.corto, cascada.nombre), d.corto, datos.games);
        // De torneo corto a liga (sin partidos jugados): se quitan sus datos
        else if (datos.tipo) Object.assign(campos, { tipo: deleteField(), corto: deleteField() });
        tx.update(ref, campos);
        const bytes = estimarTamano({ ...datos, ...campos }, id);
        for (const j of jornadas) if (j.exists() && j.get('partidos')) tx.update(j.ref, { partidos: cascada.partidosJornada(j.get('partidos'), id) });
        return { equipos: mezclados, bytes, corto: campos.corto };
    });
    if (!cascada.vacio) {
        await renombrarEnCobros(id, d.renombres);
    }
    avisarCambio(VERSION_TORNEOS, ...(cascada.vacio ? [] : [VERSION_JORNADAS]));
    return r;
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

/** Agrega [slot] («Jueves-15:15») a los horarios permitidos del torneo [id] (desde Jornada, al poner un partido a mano fuera de horario). */
export async function agregarHorarioATorneo(id, slot) {
    await runTransaction(db, async (tx) => { tx.update(doc(torneosRef, id), { horariosPermitidos: arrayUnion(slot) }); });
    avisarCambio(VERSION_TORNEOS);
}

/** Borra el torneo. Si es corto, también quita su calendario de las jornadas (nadie más puede quitarlo de ahí). */
export async function eliminarTorneo(id, nombre, usuario) {
    const ref = doc(torneosRef, id);
    const quitados = await runTransaction(db, async (tx) => {
        const s = await tx.get(ref), semanas = s.get('corto')?.semanas || [];
        const jornadas = await Promise.all(semanas.map(x => tx.get(jornadaRef(x, s.get('cancha')))));
        for (const j of jornadas) if (j.exists()) tx.update(j.ref, { partidos: ponerEnJornada(j.get('partidos'), {}, id) });
        tx.delete(ref);
        bitacora(tx, usuario, 'torneo_eliminado', nombre, `torneos/${id}`);
        return semanas.length > 0;
    });
    avisarCambio(VERSION_TORNEOS, ...(quitados ? [VERSION_JORNADAS] : []));
}

/**
 * Publica el calendario guardado de un torneo corto en las jornadas de sus semanas (los demás partidos no se tocan) y
 * quita lo que hubiera publicado antes. Falla si algún horario ya lo ocupa otro partido.
 */
export async function publicarCorto(id) {
    const ref = doc(torneosRef, id);
    const r = await runTransaction(db, async (tx) => {
        const s = await tx.get(ref);
        if (!s.exists()) throw new Error('No se encontró el torneo');
        const t = expandirTorneo({ id, ...s.data() }), nuevas = porSemana(t);
        if (!Object.keys(nuevas).length) throw new Error('Primero genera el calendario.');
        const semanas = [...new Set([...(t.corto.semanas || []), ...Object.keys(nuevas)])];
        const jornadas = await Promise.all(semanas.map(x => tx.get(jornadaRef(x, t.cancha))));
        jornadas.forEach((j, i) => tx.set(j.ref, {
            partidos: ponerEnJornada(j.get('partidos'), nuevas[semanas[i]] || {}, id), ultimaActualizacion: new Date().toISOString(),
        }));
        tx.update(ref, { 'corto.publicado': true, 'corto.semanas': Object.keys(nuevas) });
        return Object.keys(nuevas);
    });
    avisarCambio(VERSION_TORNEOS, VERSION_JORNADAS);
    return r;
}

/** Publica el tablero de Jornada sin tocar los partidos de torneos cortos que haya en el servidor. Regresa lo guardado. */
export async function publicarJornada(semana, canchaId, partidos) {
    const ref = jornadaRef(semana, canchaId);
    const r = await runTransaction(db, async (tx) => {
        const s = await tx.get(ref), todos = conservarCortos(partidos, s.get('partidos'));
        tx.set(ref, { partidos: todos, ultimaActualizacion: new Date().toISOString() });
        return todos;
    });
    avisarCambio(VERSION_JORNADAS);
    return r;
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
    avisarCambio(VERSION_TORNEOS);
}

export async function actualizarLiguilla(id, config) {
    await runTransaction(db, async (tx) => { tx.update(doc(torneosRef, id), { configLiguilla: config }); });
    avisarCambio(VERSION_TORNEOS);
}

/**
 * Cierra la final y suma torneos, campeonatos y goleo a los jugadores (una sola vez). En la misma transacción
 * guarda el torneo en resumen/salon y en historial_jugadores/{id} de cada jugador vinculado, para que la web
 * no tenga que leer torneos archivados. Regresa { bytes, cabe } de resumen/salon (cabe = false si ya no entró).
 * Espejo de CanteraRepository.cerrarLiguilla.
 */
export async function cerrarLiguilla(id, config, stats) {
    const ref = doc(torneosRef, id);
    const r = await runTransaction(db, async (tx) => {
        const s = await tx.get(ref);
        if (!s.exists()) throw new Error('No se encontró el torneo');
        const camp = s.get('configLiguilla')?.campeon;
        if (camp) throw new Error(`La liguilla ya estaba cerrada (campeón: ${camp}); no se volvió a guardar`);
        const salon = await tx.get(resumenSalonRef);
        tx.update(ref, { status: 'liguilla', configLiguilla: config }); // un torneo corto llega aquí como activo
        sumarStats(tx, stats);
        return escribirResumenes(tx, expandirTorneo({ id, ...s.data(), configLiguilla: config }), salon.exists() ? salon.get('torneos') || {} : {});
    });
    avisarCambio(VERSION_TORNEOS);
    await lideresTrasSumar(stats);
    return r;
}

/** Escribe la entrada del salón (si cabe) y el historial de cada jugador de un torneo con campeón. */
function escribirResumenes(tx, t, salonActual) {
    const entrada = entradaSalon(t);
    if (!entrada) return { bytes: tamanoAprox(salonActual), cabe: true };
    const bytes = tamanoAprox({ ...salonActual, [t.id]: entrada });
    const cabe = bytes <= LIMITE_SALON_BYTES;
    if (cabe) tx.set(resumenSalonRef, { torneos: { [t.id]: entrada }, actualizado: new Date().toISOString() }, { merge: true });
    for (const [jugadorId, h] of Object.entries(historialesDeTorneo(t))) {
        tx.set(historialRef(jugadorId), { torneos: { [t.id]: h } }, { merge: true });
    }
    return { bytes, cabe };
}

/**
 * Rehace resumen/salon e historial_jugadores desde los torneos con campeón (para los torneos cerrados antes
 * de que existieran los resúmenes, o si algo quedó mal). Cuesta 1 lectura por torneo, una sola vez.
 * Si no caben todos en 1 MiB, se quedan los más recientes. Regresa { torneos, jugadores, bytes, omitidos }.
 * Espejo de CanteraRepository.recalcularResumenes.
 */
export async function recalcularResumenes() {
    const snap = await getDocs(torneosRef);
    const torneos = snap.docs.map(d => expandirTorneo({ id: d.id, ...d.data() })).filter(t => t.configLiguilla?.campeon);
    const entradas = torneos.map(t => [t.id, entradaSalon(t)]).sort((a, b) => (b[1].f || '').localeCompare(a[1].f || ''));
    const salon = {};
    let omitidos = 0;
    for (const [id, e] of entradas) {
        if (tamanoAprox({ ...salon, [id]: e }) > LIMITE_SALON_BYTES) { omitidos++; continue; }
        salon[id] = e;
    }
    const historiales = {};
    torneos.forEach(t => Object.entries(historialesDeTorneo(t)).forEach(([jid, h]) => { (historiales[jid] ??= {})[t.id] = h; }));

    const escrituras = [
        [resumenSalonRef, { torneos: salon, actualizado: new Date().toISOString() }],
        ...Object.entries(historiales).map(([jid, h]) => [historialRef(jid), { torneos: h }]),
    ];
    for (let i = 0; i < escrituras.length; i += 450) {
        const lote = writeBatch(db);
        escrituras.slice(i, i + 450).forEach(([ref, datos]) => lote.set(ref, datos));
        await lote.commit();
    }
    return { torneos: Object.keys(salon).length, jugadores: Object.keys(historiales).length, bytes: tamanoAprox(salon), omitidos };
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
            status: 'inactivo', cancha: canchaDe(d.cancha).id, horariosPermitidos: deleteField(), limiteRefuerzos: deleteField(),
            'configLiguilla.equiposEnJuego': deleteField(), 'configLiguilla.equiposClasificados': deleteField(), archivado: new Date().toISOString(),
        });
        bitacora(tx, usuario, 'torneo_archivado', `${d.nombre} (campeón: ${d.configLiguilla.campeon})`, `torneos/${id}`);
        return d;
    });
    avisarCambio(VERSION_TORNEOS);
    try { return await limpiarJornadasViejas(canchaDe(t.cancha).id); } catch { return 0; }
}

/**
 * Borra las jornadas de esa cancha de hace más de SEMANAS_JORNADA semanas sin partidos de torneos activos.
 * No descarga toda la colección: solo las publicadas por última vez hace más de SEMANAS_JORNADA semanas
 * (`ultimaActualizacion`). Igual que CanteraRepository.limpiarJornadasViejas.
 */
export async function limpiarJornadasViejas(canchaId) {
    const activos = new Set((await torneosActivosCrudos()).map(t => t.id));
    const hace = new Date(); hace.setDate(hace.getDate() - 7 * SEMANAS_JORNADA);
    const limite = ordenSemana(obtenerIdSemana(hace));
    const viejas = (await getDocs(query(collection(db, 'jornadas_semanales'), where('ultimaActualizacion', '<', hace.toISOString())))).docs.filter(d => {
        const semana = d.id.split('_')[0], orden = ordenSemana(semana);
        if (orden == null || jornadaId(semana, canchaId) !== d.id) return false;
        return orden < limite && !Object.values(d.get('partidos') || {}).some(p => activos.has(p?.torneoId));
    });
    for (let i = 0; i < viejas.length; i += 400) {
        const b = writeBatch(db);
        viejas.slice(i, i + 400).forEach(d => b.delete(d.ref));
        await b.commit();
    }
    if (viejas.length) avisarCambio(VERSION_JORNADAS);
    return viejas.length;
}

/** Entrada suelta de bitácora (autorizaciones, cuotas cambiadas). */
export async function registrarEnBitacora(usuario, accion, detalle, ref = '') {
    const b = writeBatch(db);
    bitacora(b, usuario, accion, detalle, ref);
    await b.commit();
}
export { serverTimestamp };
