// Cobros: cuotas de equipos, rentas y pádel (`cobros`), rentas de cancha (`rentas`, `rentas_config`).
// Mismo formato que CobrosRepository.kt y Cobros.kt de la app. Ver COBROS.md.
import { db, bitacora, conId } from '../comun/firebase.js';
import { ahoraLocal } from '../comun/formato.js';
import { conConfirmacion } from '../comun/conexion.js';
import { dinero } from '../tienda/resumen.js';
import { normalizarNombre } from '../comun/liga.js';
import { obtenerIdSemana, DIAS, ESQUEMA } from '../comun/horarios.js';
import { canchaDe, jornadaId } from '../../public-index/canchas.js';
import {
    collection, doc, query, where, setDoc, writeBatch, serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
// Lecturas medidas por módulo (?medir → lecturasPanel() en la consola)
import { onSnapshot, getDoc, getDocs } from '../comun/lecturas.js';

const cobrosRef = collection(db, 'cobros');
const rentasRef = collection(db, 'rentas');
const configRentasRef = doc(db, 'rentas_config', 'general');
const turnosRef = collection(db, 'pos_turnos');

export const CONCEPTOS = { inscripcion: 'Inscripción', arbitraje: 'Arbitraje', abono: 'Abono', renta: 'Renta de cancha', padel: 'Renta de pádel' };
export const METODOS_PAGO = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia' };
export const folio = (c) => (c.id || '').slice(0, 8).toUpperCase();
export const deQuien = (c) => (c.tipo === 'equipo' || !c.tipo ? c.equipo : c.cliente);
const ordenar = (l) => l.sort((a, b) => (b.fechaLocal || '').localeCompare(a.fechaLocal || ''));

// ---------- Turno de caja de quien cobra ----------

/** Turno abierto del usuario (el efectivo cobrado se suma a su corte). */
export function escucharTurnoAbierto(uid, cb, onError) {
    return onSnapshot(query(turnosRef, where('cajeroId', '==', uid), where('estado', '==', 'abierto')),
        (snap) => cb(conId(snap).sort((a, b) => (b.aperturaLocal || '').localeCompare(a.aperturaLocal || ''))[0] || null), onError);
}

// ---------- Cobros ----------

/**
 * Registra un cobro y regresa el documento guardado (con id, para el recibo, y `confirmada`: false si quedó
 * guardado sin conexión).
 * [pagador]: { torneoId, torneoNombre, equipo }, { rentaId, rentaFecha, cliente } o, del pádel,
 * { padelId, padelClave?, rentaFecha, cliente }.
 */
export async function registrarCobro({ pagador, concepto, montoCent, metodo, nota, turnoId }, usuario, alRechazar = () => {}) {
    const local = ahoraLocal(), dia = local.slice(0, 10);
    const datos = {
        tipo: concepto === 'renta' || concepto === 'padel' ? concepto : 'equipo', concepto, montoCent, metodo, fechaLocal: local, dia, mes: dia.slice(0, 7),
        registradoPor: usuario.uid, registradoNombre: usuario.nombre, estado: 'ok',
        ...((nota || '').trim() ? { nota: nota.trim().slice(0, 200) } : {}),
        ...(turnoId ? { turnoId, cajeroId: usuario.uid } : {}),
        ...pagador,
    };
    const ref = doc(cobrosRef);
    // Sin conexión no se espera al servidor: queda en el navegador y se sube solo (igual que la app)
    const confirmada = await conConfirmacion(setDoc(ref, { ...datos, fecha: serverTimestamp() }), { alRechazar });
    return { id: ref.id, ...datos, confirmada };
}

export const escucharCobrosDelTorneo = (torneoId, cb, onError) =>
    onSnapshot(query(cobrosRef, where('torneoId', '==', torneoId)), (s) => cb(ordenar(conId(s))), onError);

export const escucharCobrosDeRentas = (desde, hasta, cb, onError) =>
    onSnapshot(query(cobrosRef, where('rentaFecha', '>=', desde), where('rentaFecha', '<=', hasta)), (s) => cb(ordenar(conId(s))), onError);

export const escucharCobrosDelMes = (mes, cb, onError) =>
    onSnapshot(query(cobrosRef, where('mes', '==', mes)), (s) => cb(ordenar(conId(s))), onError);

/** Cobros de un mes ("2026-11"), una sola vez (estado de resultados). */
export const cobrosDelMes = async (mes) => ordenar(conId(await getDocs(query(cobrosRef, where('mes', '==', mes)))));

/** Los cobros no se borran: el admin los cancela (queda en la bitácora). */
export async function cancelarCobro(c, motivo, usuario) {
    const b = writeBatch(db);
    b.update(doc(cobrosRef, c.id), { estado: 'cancelado', canceladoPor: usuario.uid, canceladoEn: serverTimestamp(), motivoCancelacion: (motivo || '').trim() });
    bitacora(b, usuario, 'cobro_cancelado',
        `${CONCEPTOS[c.concepto] || c.concepto} de ${deQuien(c)} por ${dinero(c.montoCent)} (folio ${folio(c)})${(motivo || '').trim() ? '. Motivo: ' + motivo.trim() : ''}`, `cobros/${c.id}`);
    await b.commit();
}

// ---------- Estado de cuenta de equipos (igual que CobranzaEquipos.kt) ----------

export function estadosDeCuenta(torneo, cobros) {
    const cuotas = torneo.cuotas || {}, insc = cuotas.inscripcionCent || 0, arb = cuotas.arbitrajeCent || 0;
    const partidos = {};
    for (const g of torneo.games || []) for (const n of [g.local?.nombre, g.visitor?.nombre]) {
        const k = normalizarNombre(n); partidos[k] = (partidos[k] || 0) + 1;
    }
    const pagos = {};
    for (const c of cobros) if (c.tipo === 'equipo' && c.torneoId === torneo.id && c.estado === 'ok') (pagos[normalizarNombre(c.equipo)] ??= []).push(c);
    return (torneo.equipos || []).map(e => {
        const k = normalizarNombre(e.nombre), jugados = partidos[k] || 0, ps = pagos[k] || [];
        const pagado = ps.reduce((t, c) => t + c.montoCent, 0), cargos = insc + arb * jugados;
        return { equipo: e.nombre, partidosJugados: jugados, inscripcionCent: insc, arbitrajeCent: arb * jugados, pagadoCent: pagado, pagos: ps, cargosCent: cargos, saldoCent: cargos - pagado };
    }).sort((a, b) => (b.saldoCent - a.saldoCent) || normalizarNombre(a.equipo).localeCompare(normalizarNombre(b.equipo)));
}
export const porCobrar = (estados) => estados.reduce((t, e) => t + Math.max(0, e.saldoCent), 0);
export function mensajeAdeudos(torneo, estados) {
    const deudores = estados.filter(e => e.saldoCent > 0);
    if (!deudores.length) return `${torneo.nombre}: todos los equipos están al corriente. ¡Gracias!`;
    return `*${torneo.nombre}* · equipos con saldo pendiente:\n${deudores.map(e => `• ${e.equipo}: ${dinero(e.saldoCent)}`).join('\n')}\nPueden pagar en la caja de La Cantera Indoor.`;
}

// ---------- Rentas ----------

export const minutosDe = (h) => { const m = /^(\d{1,2}):(\d{2})$/.exec(h || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : 0; };
export const textoHora = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
export const finDe = (r) => textoHora(minutosDe(r.inicio) + (r.minutos || 60));

/** Rentas de [desde] a [hasta] ("2026-11-01"), leídas una vez (para Cobros → Ocupación). */
export const leerRentas = async (desde, hasta) => conId(await getDocs(query(rentasRef, where('fecha', '>=', desde), where('fecha', '<=', hasta))));

/** Partidos de la jornada publicada de esa semana y cancha ({} si no hay), leídos una vez. */
export const leerJornada = async (semana, canchaId) => (await getDoc(doc(db, 'jornadas_semanales', jornadaId(semana, canchaId)))).get('partidos') || {};

export const escucharRentas = (desde, hasta, cb, onError) =>
    onSnapshot(query(rentasRef, where('fecha', '>=', desde), where('fecha', '<=', hasta)),
        (s) => cb(conId(s).sort((a, b) => (a.fecha + a.inicio).localeCompare(b.fecha + b.inicio))), onError);

const camposRenta = (r) => ({
    canchaId: r.canchaId, fecha: r.fecha, inicio: r.inicio, minutos: r.minutos, cliente: r.cliente.trim().slice(0, 60),
    telefono: (r.telefono || '').trim().slice(0, 20), precioCent: r.precioCent, nota: (r.nota || '').trim().slice(0, 200), estado: r.estado || 'apartada',
});

/** [r] sin id = renta nueva. Si cambia una renta existente queda en la bitácora con [cambios]. */
export async function guardarRenta(r, usuario, cambios = '') {
    if (!r.id) {
        await setDoc(doc(rentasRef), { ...camposRenta(r), creadoPor: usuario.uid, creadoNombre: usuario.nombre, creado: serverTimestamp() });
        return;
    }
    const b = writeBatch(db);
    b.update(doc(rentasRef, r.id), camposRenta(r));
    bitacora(b, usuario, 'renta_modificada', `${r.cliente} ${r.fecha} ${r.inicio}. ${cambios}`, `rentas/${r.id}`);
    await b.commit();
}

export async function cancelarRenta(r, motivo, usuario) {
    const b = writeBatch(db);
    b.update(doc(rentasRef, r.id), { estado: 'cancelada', canceladoPor: usuario.uid, canceladoEn: serverTimestamp(), motivoCancelacion: (motivo || '').trim() });
    bitacora(b, usuario, 'renta_cancelada',
        `${r.cliente} · ${canchaDe(r.canchaId).corto} ${r.fecha} ${r.inicio}–${finDe(r)}${(motivo || '').trim() ? '. Motivo: ' + motivo.trim() : ''}`, `rentas/${r.id}`);
    await b.commit();
}

export const escucharConfigRentas = (cb) => onSnapshot(configRentasRef, (s) => cb(s.get('precioHoraCent') || {}), () => {});
export const guardarConfigRentas = (precioHoraCent) => setDoc(configRentasRef, { precioHoraCent });

export const DURACION_PARTIDO_MIN = 50;

/** Minutos de inicio y fin de un partido: hasta el siguiente horario del esquema o 50 min (el último, o uno fuera del esquema). */
export function intervaloSlot(dia, hora) {
    const ini = minutosDe(hora);
    if (!(ESQUEMA[dia] || []).includes(hora)) return [ini, ini + DURACION_PARTIDO_MIN];
    const sig = (ESQUEMA[dia] || []).map(minutosDe).filter(m => m > ini);
    return [ini, sig.length ? Math.min(...sig) : ini + DURACION_PARTIDO_MIN];
}

/**
 * Lo ocupado en esa cancha y fecha ("2026-11-14"): partidos de la jornada de esa semana y otras rentas.
 * Igual que AgendaRentas.kt. [rentas]: las que ya se tienen de esa fecha (o se leen).
 */
export async function ocupado(canchaId, fecha, exceptoId, rentasConocidas = null) {
    const d = new Date(fecha + 'T12:00');
    const dia = ['Domingo', ...DIAS][d.getDay()]; // en domingo solo hay partidos de torneos cortos
    let partidos = [];
    {
        try {
            const s = await getDoc(doc(db, 'jornadas_semanales', jornadaId(obtenerIdSemana(d), canchaId)));
            partidos = Object.entries(s.get('partidos') || {}).filter(([k]) => k.split('-')[0] === dia).map(([k, p]) => {
                const [ini, fin] = intervaloSlot(dia, k.slice(k.indexOf('-') + 1));
                const nom = (x) => (typeof x === 'string' ? x : x?.nombre) || '?';
                return { ini, fin, texto: `${nom(p.local)} vs ${nom(p.visitor)} (${p.corto ? p.nombreTorneo : 'liga'})`, torneoId: p.torneoId || '' };
            });
        } catch { /* sin jornada: solo rentas */ }
    }
    const rentas = rentasConocidas ?? conId(await getDocs(query(rentasRef, where('fecha', '==', fecha))));
    const deRentas = rentas.filter(r => r.fecha === fecha && r.canchaId === canchaId && r.estado !== 'cancelada' && r.id !== exceptoId)
        .map(r => ({ ini: minutosDe(r.inicio), fin: minutosDe(r.inicio) + r.minutos, texto: `renta de ${r.cliente}` }));
    return [...partidos, ...deRentas].sort((a, b) => a.ini - b.ini)
        .map(o => ({ ...o, etiqueta: `${textoHora(o.ini)}–${textoHora(o.fin)} ${o.texto}` }));
}
export const choques = (inicio, minutos, ocup) => { const i = minutosDe(inicio); return ocup.filter(o => i < o.fin && o.ini < i + minutos); };
