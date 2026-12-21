// Tienda · Resultados (admin/tienda/resultados): estado de resultados del mes y libro CSV para el contador.
// Igual que ResultadosScreen.kt de la app. Cuesta 1 resumen mensual + los cobros y gastos del mes + 1 documento
// de la escuelita. Solo al exportar se leen los resúmenes diarios del mes (ventas por día), las compras del mes
// y los alumnos (para poner su nombre en el libro).
import { crearPagina } from '../comun/marco.js';
import { leerResumenes, gastosEntre, comprasDelMes } from './datos.js';
import { cobrosDelMes } from '../cobros/datos.js';
import { pagosDelMes, nombresAlumnos } from '../escuela/datos.js';
import { dinero, isoMes } from './resumen.js';
import { estadoResultados, libroCsv, ventasPorDia } from './resultados-calc.js';

const { reactive, computed, watch } = Vue;

crearPagina({
    seccion: 'tienda', sub: 'resultados',
    setup({ msj, avisar, alEntrar }) {
        const mesActual = isoMes(new Date());
        const s = reactive({ mes: mesActual, datos: null, error: '', exportando: false, cargando: false });
        let activa = false;

        // [limpiar] false (botón Actualizar): lo calculado se queda en pantalla mientras se vuelve a leer.
        // Espejo de la app: deslizar para refrescar en ResultadosScreen.kt.
        async function cargar(limpiar = true) {
            if (!activa || !s.mes) return;
            const mes = s.mes;
            if (limpiar) s.datos = null;
            s.error = ''; s.cargando = true;
            try {
                const [resumenes, cobros, pagos, gastos] = await Promise.all([
                    leerResumenes('mensual', mes, mes), cobrosDelMes(mes), pagosDelMes(mes), gastosEntre(true, mes, mes),
                ]);
                const r = resumenes[0] || {};
                const ventasPorMetodo = Object.fromEntries(Object.entries(r.metodos || {})
                    .filter(([, v]) => typeof v?.cent === 'number').map(([k, v]) => [k, v.cent]));
                if (s.mes === mes) s.datos = { mes, ventasCent: r.ventasCent || 0, costoCent: r.costoCent || 0, cortesiasCostoCent: r.cortesias?.costoCent || 0, ventasPorMetodo, cobros, pagos, gastos };
            } catch (e) { if (s.mes === mes) s.error = msj(e); }
            finally { if (s.mes === mes) s.cargando = false; }
        }
        alEntrar(() => { activa = true; cargar(); return [() => (activa = false)]; });
        watch(() => s.mes, () => cargar());

        const r = computed(() => s.datos && estadoResultados({ ...s.datos, pagosEscuela: Object.values(s.datos.pagos) }));

        async function exportar() {
            const d = s.datos; if (!d || s.exportando) return;
            s.exportando = true;
            let diarios, compras, alumnos = {};
            try {
                [diarios, compras] = await Promise.all([leerResumenes('diario', d.mes + '-01', d.mes + '-31'), comprasDelMes(d.mes)]);
            } catch (e) { s.exportando = false; avisar(`No se pudo armar el libro: ${msj(e)}`, true); return; }
            if (Object.keys(d.pagos).length) { try { alumnos = await nombresAlumnos(); } catch { /* va el id corto */ } }
            const csv = libroCsv({
                mes: d.mes, ventasPorMetodo: d.ventasPorMetodo, dias: ventasPorDia(diarios), costoCent: d.costoCent, cortesiasCostoCent: d.cortesiasCostoCent,
                cobros: d.cobros, pagosEscuela: d.pagos, gastos: d.gastos, compras, alumnos,
            });
            const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
            const a = Object.assign(document.createElement('a'), { href: url, download: `cantera-libro-${d.mes}.csv` });
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            s.exportando = false;
            avisar('Libro descargado');
        }

        return { s, r, mesActual, cargar, exportar, dinero };
    },
});
