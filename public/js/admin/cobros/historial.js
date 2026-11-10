// Cobros · Historial (admin/cobros/historial): cobros registrados en un mes, con totales por concepto.
import { crearPagina } from '../comun/marco.js';
import { escucharCobrosDelMes } from './datos.js';
import { usarCobros } from './comun.js';
import { dinero, isoMes, deIso, sumarMeses } from '../tienda/resumen.js';
import { diaDe } from '../comun/formato.js';

const { reactive, computed, watch } = Vue;

crearPagina({
    seccion: 'cobros', sub: 'historial',
    setup(ctx) {
        const { msj, avisar, alEntrar } = ctx;
        const cob = usarCobros(ctx);
        const actual = isoMes(new Date());
        const s = reactive({ mes: actual, lista: null, abierto: null });
        let quitar = null, activa = false;
        const escuchar = () => { quitar?.(); s.lista = null; quitar = escucharCobrosDelMes(s.mes, (l) => (s.lista = l), (e) => { s.lista = []; avisar('No se pudo cargar el historial: ' + msj(e), true); }); };
        alEntrar(() => { activa = true; escuchar(); return () => { activa = false; quitar?.(); }; });
        watch(() => s.mes, () => activa && escuchar());
        const moverMes = (n) => { const m = isoMes(sumarMeses(deIso(s.mes), n)); if (m <= actual) s.mes = m; };
        const tituloMes = computed(() => { const t = deIso(s.mes).toLocaleDateString('es-MX', { month: 'long', year: 'numeric' }); return t.charAt(0).toUpperCase() + t.slice(1); });

        const ok = computed(() => (s.lista || []).filter(c => c.estado === 'ok'));
        const total = computed(() => ok.value.reduce((t, c) => t + c.montoCent, 0));
        const porConcepto = computed(() => Object.entries(cob.CONCEPTOS).map(([id, label]) => ({ id, label, cent: ok.value.filter(c => c.concepto === id).reduce((t, c) => t + c.montoCent, 0) })).filter(x => x.cent));
        const porMetodo = computed(() => Object.entries(cob.METODOS_PAGO).map(([id, label]) => ({ id, label, cent: ok.value.filter(c => c.metodo === id).reduce((t, c) => t + c.montoCent, 0) })).filter(x => x.cent));

        return { ...cob, s, actual, moverMes, tituloMes, total, porConcepto, porMetodo, dinero, diaDe };
    },
});
