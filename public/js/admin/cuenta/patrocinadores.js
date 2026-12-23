// Cuenta · Patrocinadores (admin/cuenta/patrocinadores): logos de la TV y del pie de la web pública. Solo admin.
// Igual que la tarjeta Patrocinadores de CuentaScreen.kt. Todo va en un documento (publico/patrocinadores):
// escucharlo cuesta 1 lectura y cada cambio reescribe la lista completa (1 escritura).
import { crearPagina } from '../comun/marco.js';
import { db } from '../comun/firebase.js';
import { doc, setDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
// Lecturas medidas por módulo (?medir → lecturasPanel() en la consola)
import { onSnapshot } from '../comun/lecturas.js';
import { fijarError } from '../comun/campos.js';
import {
    RUTA_PATROCINADORES, patrocinadoresDe, errorPatrocinador, conPatrocinador, moverPatrocinador, urlValida,
} from '../../public-index/patrocinadores.js';

const { reactive } = Vue;
const ref = doc(db, ...RUTA_PATROCINADORES);
const nuevoId = () => Math.random().toString(36).slice(2, 10);

crearPagina({
    seccion: 'cuenta', sub: 'patrocinadores',
    setup({ msj, avisar, alEntrar, usuario }) {
        const s = reactive({ lista: null, editar: null, quitar: null, guardando: false });

        alEntrar(() => onSnapshot(ref, (snap) => { s.lista = patrocinadoresDe(snap.data()); }, (e) => { s.lista = []; avisar(msj(e), true); }));

        async function escribir(lista, aviso) {
            s.guardando = true;
            try {
                await setDoc(ref, { lista, actualizado: serverTimestamp(), actualizadoPor: usuario().uid });
                if (aviso) avisar(aviso);
                return true;
            } catch (e) { avisar(msj(e), true); return false; }
            finally { s.guardando = false; }
        }

        const abrir = (p = null) => (s.editar = p ? { ...p, error: '', campo: '' } : { nombre: '', imagenUrl: '', enlace: '', descripcion: '', activo: true, error: '', campo: '' });
        async function guardar() {
            const e = s.editar;
            fijarError(e, errorPatrocinador(e, s.lista), ['nombre', 'imagenUrl', 'enlace', 'descripcion']);
            if (e.error) return;
            if (await escribir(conPatrocinador(s.lista, e, nuevoId()), e.id ? 'Patrocinador guardado' : `${e.nombre.trim()} agregado`)) s.editar = null;
        }
        const mover = (p, paso) => escribir(moverPatrocinador(s.lista, p.id, paso));
        const alternar = (p) => escribir(conPatrocinador(s.lista, { ...p, activo: !p.activo }), p.activo ? `${p.nombre} oculto` : `${p.nombre} visible`);
        async function quitar() {
            const p = s.quitar;
            if (await escribir(s.lista.filter(x => x.id !== p.id), `${p.nombre} quitado`)) s.quitar = null;
        }

        return { s, abrir, guardar, mover, alternar, quitar, urlValida };
    },
});
