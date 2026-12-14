// Escuelita: alumnos (`escuela_alumnos`), pagos por mes (`escuela_pagos/{mes}`) y cuota (`escuela_config/general`).
// Igual que EscuelaRepository.kt y Escuela.kt de la app. Ver ESCUELA.md.
import { db, bitacora, conId } from '../comun/firebase.js';
import { normalizarNombre } from '../comun/liga.js';
import { dinero } from '../tienda/resumen.js';
import {
    collection, doc, query, where, documentId, setDoc, writeBatch, serverTimestamp, deleteField, FieldPath,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
// Lecturas medidas por módulo (?medir → lecturasPanel() en la consola)
import { onSnapshot, getDoc, getDocs } from '../comun/lecturas.js';

const alumnosRef = collection(db, 'escuela_alumnos');
const pagosRef = collection(db, 'escuela_pagos');
const configRef = doc(db, 'escuela_config', 'general');

export const escucharAlumnos = (cb, onError) => onSnapshot(alumnosRef,
    (s) => cb(conId(s).map(a => ({ ...a, activo: a.activo !== false })).sort((a, b) => normalizarNombre(a.nombre).localeCompare(normalizarNombre(b.nombre)))), onError);

/** Pagos de los meses [desde]..[hasta] ("2026-11"): { mes: { alumnoId: pago } }. */
export const escucharPagos = (desde, hasta, cb, onError) => onSnapshot(
    query(pagosRef, where(documentId(), '>=', desde), where(documentId(), '<=', hasta)),
    (s) => cb(Object.fromEntries(s.docs.map(d => [d.id, d.get('pagos') || {}]))), onError);

/** Pagos de un mes ("2026-11"), una sola vez: { alumnoId: pago } (estado de resultados). */
export const pagosDelMes = async (mes) => (await getDoc(doc(pagosRef, mes))).get('pagos') || {};

/** Nombres de los alumnos, una sola vez: { alumnoId: nombre } (libro del mes). */
export const nombresAlumnos = async () => Object.fromEntries((await getDocs(alumnosRef)).docs.map(d => [d.id, d.get('nombre') || '']));

export const escucharConfig = (cb, onError) => onSnapshot(configRef,
    (s) => cb({ cuotaCent: s.get('cuotaCent') || 0, diaLimite: Math.min(28, Math.max(1, s.get('diaLimite') || 10)) }), onError);

export const guardarConfig = (cuotaCent, diaLimite) => setDoc(configRef, { cuotaCent, diaLimite });

/** [a] sin id = alumno nuevo. */
export async function guardarAlumno(a) {
    const campos = {
        nombre: a.nombre.trim(), anioNacimiento: a.anioNacimiento, mesAlta: a.mesAlta, tutor: (a.tutor || '').trim(),
        telefono: (a.telefono || '').trim(), activo: a.activo, actualizado: serverTimestamp(),
    };
    if (!a.id) await setDoc(doc(alumnosRef), { ...campos, creado: serverTimestamp() });
    else await setDoc(doc(alumnosRef, a.id), campos, { merge: true });
}

export const registrarPago = (mes, alumnoId, pago) => setDoc(doc(pagosRef, mes), { pagos: { [alumnoId]: pago } }, { merge: true });

/** Quita un pago registrado por error; queda en la bitácora. */
export async function quitarPago(mes, alumno, pago, usuario) {
    const b = writeBatch(db);
    b.update(doc(pagosRef, mes), new FieldPath('pagos', alumno.id), deleteField());
    bitacora(b, usuario, 'pago_escuela_quitado', `${alumno.nombre}, mes ${mes}${pago ? ` (${dinero(pago.montoCent)}, ${pago.fecha})` : ''}`, `escuela_pagos/${mes}`);
    await b.commit();
}

// ---------- Cobranza (igual que Escuela.kt · Cobranza) ----------

const mesDe = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
export const sumarMes = (mes, n) => { const [y, m] = mes.split('-').map(Number); return mesDe(new Date(y, m - 1 + n, 1)); };

/** Meses pasados siempre; el mes actual, después del día límite. */
export function vencido(mes, hoy, diaLimite) {
    const actual = mesDe(hoy);
    return mes < actual || (mes === actual && hoy.getDate() > diaLimite);
}
export function estado(a, mes, pagosMes, hoy, diaLimite) {
    if (!a.activo || (a.mesAlta && mes < a.mesAlta)) return 'noAplica';
    if (pagosMes[a.id]) return 'pagado';
    return vencido(mes, hoy, diaLimite) ? 'vencido' : 'pendiente';
}
/** Los [n] meses que terminan en el mes de [hoy]. */
export const ventana = (hoy, n = 12) => Array.from({ length: n }, (_, i) => sumarMes(mesDe(hoy), i - n + 1));
export function mesesQueDebe(a, pagosPorMes, meses, hoy, diaLimite) {
    if (!a.activo) return [];
    return [...meses].sort().filter(m => (!a.mesAlta || m >= a.mesAlta) && vencido(m, hoy, diaLimite) && !pagosPorMes[m]?.[a.id]);
}
export { mesDe };
