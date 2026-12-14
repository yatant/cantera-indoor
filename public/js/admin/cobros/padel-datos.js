// Rentas de pádel (solo admin): `padel_config/general` y `padel_apartados/{AAAA-MM}` (un documento por mes).
// Mismo formato que PadelRepository.kt de la app. Ver COBROS.md → «Rentas de pádel».
import { db, bitacora } from '../comun/firebase.js';
import { configPadelDe, apartadosPadelDe, idApartadoPadel, mesPadelDe, limpiarTelefono, canchaPadelDe, nuevaClavePadel, DIAS_PADEL, DURACION_PADEL_MIN } from './padel-calc.js';
import {
    doc, setDoc, runTransaction, writeBatch, deleteField, serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
// Lecturas medidas por módulo (?medir → lecturasPanel() en la consola)
import { onSnapshot, getDoc } from '../comun/lecturas.js';

const configRef = doc(db, 'padel_config', 'general');
const mesRef = (mes) => doc(db, 'padel_apartados', mes);

/** Una sola lectura de la configuración y del mes (para Cobros → Ocupación). */
export const leerConfigPadel = async () => { const s = await getDoc(configRef); return configPadelDe(s.exists() ? s.data() : null); };
export const leerApartadosPadel = async (mes) => { const s = await getDoc(mesRef(mes)); return apartadosPadelDe(s.exists() ? s.data() : null); };

export const escucharConfigPadel = (cb, onError) => onSnapshot(configRef, (s) => cb(configPadelDe(s.exists() ? s.data() : null)), onError);

/** Guarda precio y horario (lunes a domingo). */
export const guardarConfigPadel = ({ precioHoraCent, horario }) => setDoc(configRef, {
    precioHoraCent,
    horario: Object.fromEntries(DIAS_PADEL.map(d => [d.id, { abierto: !!horario[d.id].abierto, abre: horario[d.id].abre, cierra: horario[d.id].cierra }])),
    actualizado: serverTimestamp(),
});

/** Apartados del mes ("2026-11"), en vivo. */
export const escucharApartadosPadel = (mes, cb, onError) => onSnapshot(mesRef(mes), (s) => cb(apartadosPadelDe(s.exists() ? s.data() : null)), onError);

/**
 * Aparta una hora en una cancha. Va en transacción: si alguien la apartó antes, falla con un mensaje claro
 * (el id es fecha + hora + cancha, así que no puede haber dos).
 */
export async function apartarPadel({ cancha, fecha, inicio, nombre, telefono, precioCent }, usuario) {
    const mes = mesPadelDe(fecha), id = idApartadoPadel(fecha, inicio, cancha), ref = mesRef(mes);
    await runTransaction(db, async (tx) => {
        const s = await tx.get(ref);
        if (s.exists() && s.data().apartados?.[id]) throw new Error(`La cancha ${canchaPadelDe(cancha).nombre} ya está apartada el ${fecha} a las ${inicio}.`);
        tx.set(ref, {
            mes, actualizado: serverTimestamp(),
            apartados: {
                [id]: {
                    cancha, fecha, inicio, minutos: DURACION_PADEL_MIN, nombre: nombre.trim().slice(0, 60),
                    telefono: limpiarTelefono(telefono).slice(0, 15), precioCent, clave: nuevaClavePadel(),
                    creadoPor: usuario.uid, creadoNombre: (usuario.nombre || '').slice(0, 60), creado: serverTimestamp(),
                },
            },
        }, { merge: true });
    });
}

/** Libera la hora (quita el apartado del documento del mes) y lo anota en la bitácora. */
export async function cancelarApartadoPadel(a, motivo, usuario) {
    const b = writeBatch(db);
    b.update(mesRef(mesPadelDe(a.fecha)), { [`apartados.${a.id}`]: deleteField(), actualizado: serverTimestamp() });
    bitacora(b, usuario, 'padel_cancelado',
        `${a.nombre} (${a.telefono}) · Pádel ${canchaPadelDe(a.cancha).nombre} ${a.fecha} ${a.inicio}` + ((motivo || '').trim() ? '. Motivo: ' + motivo.trim() : ''),
        `padel_apartados/${mesPadelDe(a.fecha)}`);
    await b.commit();
}
