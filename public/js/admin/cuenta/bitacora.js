// Cuenta · Bitácora (admin/cuenta/bitacora): quién canceló, ajustó, cambió o forzó algo y cuándo. Solo admin.
import { crearPagina } from '../comun/marco.js';
import { fechaLarga, normalizar } from '../comun/formato.js';
import { ACCIONES, escucharBitacora } from './datos.js';

const { reactive, computed, watch } = Vue;

crearPagina({
    seccion: 'cuenta', sub: 'bitacora',
    setup({ msj, avisar, alEntrar }) {
        const s = reactive({ lista: [], cargando: true, filtro: '', busqueda: '', n: 100 });
        let quitar = null, activa = false;
        const escuchar = () => {
            quitar?.();
            quitar = escucharBitacora(s.n, (l) => { s.lista = l; s.cargando = false; }, (e) => { s.cargando = false; avisar(msj(e), true); });
        };
        alEntrar(() => { activa = true; escuchar(); return () => { activa = false; quitar?.(); }; });
        watch(() => s.n, () => activa && escuchar());

        const presentes = computed(() => Object.keys(ACCIONES).filter(a => s.lista.some(e => e.accion === a)));
        const filtradas = computed(() => {
            const q = normalizar(s.busqueda);
            return s.lista.filter(e => (!s.filtro || e.accion === s.filtro)
                && (!q || normalizar(e.detalle).includes(q) || normalizar(e.nombre).includes(q)));
        });
        const etiqueta = (a) => ACCIONES[a] || a;

        return { s, presentes, filtradas, etiqueta, fechaLarga };
    },
});
