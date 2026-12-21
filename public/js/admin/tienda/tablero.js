// Tienda · Tablero (admin/tienda/tablero): el mes de un vistazo para el dueño. Ingresos y utilidad, cómo va
// contra el mes anterior al mismo día, proyección al cierre, lo de hoy, ingresos por fuente y los productos
// que más ganancia dejan. Igual que TableroScreen.kt de la app; cálculos en tablero-calc.js.
// Cuesta lo mismo que Resultados (resumen mensual + cobros + gastos + escuelita del mes) más, del mes
// anterior, su resumen mensual, sus cobros y su documento de la escuelita. Se lee una vez (botón Actualizar).
import { crearPagina } from '../comun/marco.js';
import { leerResumenes, gastosEntre } from './datos.js';
import { cobrosDelMes } from '../cobros/datos.js';
import { pagosDelMes } from '../escuela/datos.js';
import { dinero, isoMes, isoDia } from './resumen.js';
import { tablero } from './tablero-calc.js';

const { reactive, computed, watch } = Vue;

const mesAnterior = (mes) => { const [a, m] = mes.split('-').map(Number); return isoMes(new Date(a, m - 2, 1)); };
const nombreMes = (mes) => { const [a, m] = mes.split('-').map(Number); return new Date(a, m - 1, 1).toLocaleDateString('es-MX', { month: 'long', year: 'numeric' }); };
const centDe = (mapa) => Object.fromEntries(Object.entries(mapa || {}).filter(([, v]) => typeof v?.cent === 'number').map(([k, v]) => [k, v.cent]));

/** Lo leído de un mes en el formato de tablero-calc. [completo] false: el mes anterior (sin gastos). */
async function leerMes(mes, completo) {
    const [resumenes, cobros, pagos, gastos] = await Promise.all([
        leerResumenes('mensual', mes, mes), cobrosDelMes(mes), pagosDelMes(mes), completo ? gastosEntre(true, mes, mes) : Promise.resolve([]),
    ]);
    const r = resumenes[0] || {};
    return {
        mes, ventasCent: r.ventasCent || 0, costoCent: r.costoCent || 0, cortesiasCostoCent: r.cortesias?.costoCent || 0, ventasPorMetodo: centDe(r.metodos), ventasPorDia: centDe(r.dias),
        productos: r.productos || {}, cobros, pagosEscuela: Object.values(pagos), gastos,
    };
}

crearPagina({
    seccion: 'tienda', sub: 'tablero',
    setup({ msj, alEntrar }) {
        const mesActual = isoMes(new Date());
        const s = reactive({ mes: mesActual, datos: null, error: '', cargando: false });
        let activa = false;

        // [limpiar] false (botón Actualizar): lo de antes se queda en pantalla mientras se vuelve a leer
        async function cargar(limpiar = true) {
            if (!activa || !s.mes) return;
            const mes = s.mes;
            if (limpiar) s.datos = null;
            s.error = ''; s.cargando = true;
            try {
                const [actual, anterior] = await Promise.all([leerMes(mes, true), leerMes(mesAnterior(mes), false)]);
                if (s.mes === mes) s.datos = { actual, anterior };
            } catch (e) { if (s.mes === mes) s.error = msj(e); }
            finally { if (s.mes === mes) s.cargando = false; }
        }
        alEntrar(() => { activa = true; cargar(); return [() => (activa = false)]; });
        watch(() => s.mes, () => cargar());

        const t = computed(() => s.datos && tablero({ ...s.datos, hoy: isoDia(new Date()) }));
        const maxFuente = computed(() => Math.max(1, ...(t.value?.fuentes || []).map(f => Math.max(f.cent, f.anteriorMismoDiaCent))));
        const pct = (v) => (v == null ? '' : `${v >= 0 ? '+' : ''}${v.toFixed(0)}%`);

        return { s, t, mesActual, cargar, dinero, pct, maxFuente, nombreMes, mesAnterior };
    },
});
