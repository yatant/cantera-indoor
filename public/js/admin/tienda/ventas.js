// Tienda · Ventas (pos/tienda/ventas): tickets de un día, con detalle y cancelación (solo admin).
import { crearPagina } from '../comun/marco.js';
import { fechaHora } from '../comun/formato.js';
import { ventasDelDia, cancelarVenta } from './datos.js';
import { METODOS, dinero, isoDia, etiquetaMetodo } from './resumen.js';

const { reactive, watch } = Vue;

crearPagina({
    seccion: 'tienda', sub: 'ventas',
    setup({ msj, avisar, alEntrar, usuario }) {
        const hoy = isoDia(new Date());
        const s = reactive({ ventas: { dia: hoy, lista: [], ultimo: null, hayMas: false, cargando: false, abierta: null, cancelar: null } });

        alEntrar(() => { cargarVentas(); });

        async function cargarVentas(mas = false) {
            const v = s.ventas;
            v.cargando = true;
            try {
                const r = await ventasDelDia(v.dia, mas ? v.ultimo : null);
                v.lista = mas ? [...v.lista, ...r.ventas] : r.ventas;
                v.ultimo = r.ultimo; v.hayMas = r.hayMas;
            } catch (e) { avisar(msj(e), true); }
            finally { v.cargando = false; }
        }
        watch(() => s.ventas.dia, () => cargarVentas());

        async function confirmarCancelacion() {
            const c = s.ventas.cancelar;
            c.enviando = true;
            try {
                await cancelarVenta(c.venta.id, c.motivo, usuario());
                const v = s.ventas.lista.find(x => x.id === c.venta.id);
                if (v) v.estado = 'cancelada';
                s.ventas.cancelar = null;
                avisar(c.venta.metodo === 'cortesia' ? 'Cortesía cancelada; el stock se regresó' : `Venta de ${dinero(c.venta.totalCent)} cancelada; el stock se regresó`);
            } catch (e) { c.error = msj(e); }
            finally { if (s.ventas.cancelar) s.ventas.cancelar.enviando = false; }
        }

        return { s, hoy, cargarVentas, confirmarCancelacion, dinero, fechaHora, METODOS, etiquetaMetodo };
    },
});
