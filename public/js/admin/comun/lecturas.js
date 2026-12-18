// Panel web: onSnapshot, getDoc y getDocs que cuentan cuántas lecturas cobra Firestore por módulo.
// Se usan igual que los de Firebase; los datos.js de cada sección los importan de aquí.
//
// Para ver la cuenta: abre el panel con ?medir (se recuerda en la pestaña) y escribe lecturasPanel()
// en la consola; cada respuesta también se anota allí. La cuenta dura mientras la pestaña esté abierta.
// Espejo: data/MedidorLecturas.kt de la app (Logcat, etiqueta «Lecturas»).
import {
    onSnapshot as onSnapshotFirebase, getDoc as getDocFirebase, getDocs as getDocsFirebase,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import { lecturasDe, crearMedidor, moduloDeRuta } from './lecturas-calc.js';

const MODULO = moduloDeRuta(location.pathname);
const MEDIR = (() => {
    try {
        if (new URLSearchParams(location.search).has('medir')) sessionStorage.setItem('medir', '1');
        return !!sessionStorage.getItem('medir');
    } catch { return false; }
})();
const CLAVE = 'lecturasPanel';
const medidor = crearMedidor((() => { try { return JSON.parse(sessionStorage.getItem(CLAVE) || '{}'); } catch { return {}; } })());
if (MEDIR) window.lecturasPanel = () => { console.table(medidor.resumen()); return medidor.resumen(); };

function anotar(n, que) {
    if (!n) return;
    medidor.sumar(MODULO, n);
    try { sessionStorage.setItem(CLAVE, JSON.stringify(medidor.datos())); } catch { /* sin almacenamiento */ }
    if (MEDIR) console.info(`[lecturas] ${MODULO} +${n} (${que})`, medidor.resumen());
}

const esConsulta = (snap) => typeof snap?.docChanges === 'function';
const ruta = (ref) => ref?.path || ref?._query?.path?.segments?.join('/') || 'consulta';

/** Igual que onSnapshot de Firebase (forma con funciones), contando lo que llega del servidor. */
export function onSnapshot(ref, ...resto) {
    const i = resto.findIndex(a => typeof a === 'function');
    if (i < 0) return onSnapshotFirebase(ref, ...resto);
    const alLlegar = resto[i];
    let anterior = null;
    resto[i] = (snap) => {
        const desdeCache = !!snap.metadata?.fromCache;
        const consulta = esConsulta(snap);
        anotar(lecturasDe({
            desdeCache, esConsulta: consulta, anteriorDesdeCache: anterior,
            tamano: consulta ? snap.size : 1, cambios: consulta ? snap.docChanges().length : 0,
        }), ruta(ref));
        anterior = desdeCache;
        return alLlegar(snap);
    };
    return onSnapshotFirebase(ref, ...resto);
}

export async function getDoc(ref) {
    const snap = await getDocFirebase(ref);
    anotar(lecturasDe({ desdeCache: !!snap.metadata?.fromCache, esConsulta: false }), ruta(ref));
    return snap;
}

export async function getDocs(q) {
    const snap = await getDocsFirebase(q);
    anotar(lecturasDe({ desdeCache: !!snap.metadata?.fromCache, esConsulta: true, tamano: snap.size }), ruta(q));
    return snap;
}
