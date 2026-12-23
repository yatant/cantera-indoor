// Cuenta · Claves de transmisión (admin/cuenta/claves): claves de Facebook, YouTube u otro servidor con su
// descripción, para elegirlas al transmitir desde la app. Solo admin. Igual que ClavesTransmisionDialog.kt.
// Todo va en un documento (transmision/claves): escucharlo cuesta 1 lectura y cada cambio reescribe la lista (1 escritura).
import { crearPagina } from '../comun/marco.js';
import { db } from '../comun/firebase.js';
import { doc, setDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
// Lecturas medidas por módulo (?medir → lecturasPanel() en la consola)
import { onSnapshot } from '../comun/lecturas.js';
import { RUTA_CLAVES, DESTINOS, clavesDe, errorClave, conClave, resumenClave } from '../comun/claves-transmision.js';

const { reactive } = Vue;
const ref = doc(db, ...RUTA_CLAVES);
const nuevoId = () => Math.random().toString(36).slice(2, 10);

crearPagina({
    seccion: 'cuenta', sub: 'claves',
    setup({ msj, avisar, alEntrar, usuario }) {
        const s = reactive({ lista: null, editar: null, quitar: null, guardando: false, verClave: false });

        alEntrar(() => onSnapshot(ref, (snap) => { s.lista = clavesDe(snap.data()); }, (e) => { s.lista = []; avisar(msj(e), true); }));

        async function escribir(lista, aviso) {
            s.guardando = true;
            try {
                await setDoc(ref, { lista, actualizado: serverTimestamp(), actualizadoPor: usuario().uid });
                avisar(aviso);
                return true;
            } catch (e) { avisar(msj(e), true); return false; }
            finally { s.guardando = false; }
        }

        function abrir(c = null) {
            s.verClave = false;
            s.editar = c ? { ...c, error: '', campo: '' } : { descripcion: '', destino: 'Facebook', servidor: '', clave: '', error: '', campo: '' };
        }
        async function guardar() {
            const e = s.editar;
            const error = errorClave(e, s.lista);
            e.error = error?.mensaje ?? '';
            e.campo = error?.campo ?? '';
            if (error) return;
            if (await escribir(conClave(s.lista, e, nuevoId()), e.id ? 'Clave guardada' : `${e.descripcion.trim()} agregada`)) s.editar = null;
        }
        async function quitar() {
            const c = s.quitar;
            if (await escribir(s.lista.filter(x => x.id !== c.id), `${c.descripcion} quitada`)) s.quitar = null;
        }

        return { s, abrir, guardar, quitar, resumenClave, DESTINOS };
    },
});
