// Tienda · Estadísticas (pos/tienda/estadisticas): ventas, ganancia, gráficas y más vendidos de un periodo.
// Lee solo los resúmenes (1 lectura por día o por mes), nunca ventas sueltas. Ver POS.md.
import { crearPagina, guardado, guardar } from '../comun/marco.js';
import { escucharProductos, leerResumenes, gastosEntre } from './datos.js';
import {
    DIAS_SEMANA, MESES, METODOS, dinero, dineroCorto, isoDia, deIso, sumarDias, periodo, moverPeriodo,
    sumarResumenes, variacion, aLista, resumenGastos,
} from './resumen.js';

const { reactive, computed, watch } = Vue;
const pct = (x) => (x == null ? '' : `${x > 0 ? '+' : ''}${Math.round(x * 100)}%`);

crearPagina({
    seccion: 'tienda', sub: 'estadisticas',
    setup({ msj, avisar, alEntrar }) {
        const hoy = isoDia(new Date());
        const s = reactive({
            productos: [],
            stats: { tipo: guardado('pos-periodo', 'dia'), fecha: hoy, cargando: false, docs: [], ant: [], orden: 'unidades', error: '', gastos: null },
        });
        let activa = false;

        alEntrar(() => {
            activa = true;
            cargarStats();
            return [
                escucharProductos((l) => (s.productos = l), (e) => avisar(msj(e), true)),
                () => (activa = false),
            ];
        });

        const per = computed(() => periodo(s.stats.tipo, s.stats.fecha));

        async function cargarStats() {
            if (!activa) return;
            const p = per.value;
            s.stats.cargando = true; s.stats.error = '';
            try {
                const [docs, ant, gastos] = await Promise.all([
                    leerResumenes(p.coleccion, p.desde, p.hasta),
                    leerResumenes(p.coleccion, p.antDesde, p.antHasta),
                    // Los gastos son pocos al mes: se leen sueltos. Si fallan, las ventas se muestran igual.
                    gastosEntre(p.coleccion === 'mensual', p.desde, p.hasta).catch(() => null),
                ]);
                s.stats.docs = docs; s.stats.ant = ant;
                s.stats.gastos = gastos ? resumenGastos(gastos) : null;
            } catch (e) { s.stats.error = msj(e); s.stats.docs = []; s.stats.ant = []; }
            finally { s.stats.cargando = false; }
        }
        watch(() => [s.stats.tipo, s.stats.fecha], () => { guardar('pos-periodo', s.stats.tipo); cargarStats(); });
        const mover = (paso) => (s.stats.fecha = moverPeriodo(s.stats.tipo, s.stats.fecha, paso));
        const esActual = computed(() => {
            const p = per.value, ahora = s.stats.tipo === 'dia' || s.stats.tipo === 'semana' ? hoy : hoy.slice(0, 7);
            return ahora >= p.desde && ahora <= p.hasta;
        });

        const actual = computed(() => sumarResumenes(s.stats.docs));
        const anterior = computed(() => sumarResumenes(s.stats.ant));

        const kpis = computed(() => {
            const a = actual.value, b = anterior.value;
            const ticket = (r) => (r.numTickets ? r.ventasCent / r.numTickets : 0);
            const ganancia = (r) => (r.ventasCent || 0) - (r.costoCent || 0);
            // Cortesías: lo regalado con PIN de admin, a costo (igual que EstadisticasPos.kt)
            const cort = a.cortesias?.tickets > 0 ? a.cortesias : null;
            return [
                { label: 'Ventas', valor: dinero(a.ventasCent), vs: variacion(a.ventasCent || 0, b.ventasCent || 0) },
                { label: 'Tickets', valor: (a.numTickets || 0).toLocaleString('es-MX'), vs: variacion(a.numTickets || 0, b.numTickets || 0) },
                { label: 'Ticket promedio', valor: dinero(ticket(a)), vs: variacion(ticket(a), ticket(b)) },
                {
                    label: 'Ganancia bruta', valor: dinero(ganancia(a)), vs: variacion(ganancia(a), ganancia(b)),
                    nota: a.ventasCent ? `Margen ${Math.round((ganancia(a) / a.ventasCent) * 100)}%` : '',
                },
                { label: 'Piezas vendidas', valor: (a.unidades || 0).toLocaleString('es-MX'), vs: variacion(a.unidades || 0, b.unidades || 0) },
                {
                    label: 'Cancelaciones', valor: (a.cancelaciones?.tickets || 0).toLocaleString('es-MX'),
                    nota: a.cancelaciones?.cent ? dinero(a.cancelaciones.cent) : '', sinVs: true,
                },
                ...(a.descuentos?.tickets > 0 ? [{ label: 'Descuentos', valor: dinero(a.descuentos.cent), nota: `en ${a.descuentos.tickets} ${a.descuentos.tickets === 1 ? 'ticket' : 'tickets'} · ya restado de las ventas`, sinVs: true }] : []),
                ...(cort ? [{ label: 'Cortesías', valor: dinero(cort.costoCent), nota: `${cort.unidades} pzas a costo · valían ${dinero(cort.valorCent)}`, sinVs: true }] : []),
                ...(s.stats.gastos ? [
                    { label: 'Gastos', valor: dinero(s.stats.gastos.totalCent), nota: 'Sueldos, renta, compras…', sinVs: true },
                    {
                        label: 'Ganancia real', valor: dinero(ganancia(a) - s.stats.gastos.totalCent - (cort?.costoCent || 0)),
                        nota: cort ? 'Ventas − costo − gastos − cortesías' : 'Ventas − costo − gastos', sinVs: true,
                    },
                ] : []),
            ];
        });

        /** Rango de horas a mostrar: de la primera a la última con ventas (mínimo 9:00–21:00). */
        function rangoHoras(horas) {
            const conVentas = horas.filter(h => h != null);
            const min = Math.min(9, ...conVentas), max = Math.max(21, ...conVentas);
            return Array.from({ length: max - min + 1 }, (_, i) => min + i);
        }
        const serie = computed(() => {
            const a = actual.value, p = per.value, tipo = s.stats.tipo;
            let puntos;
            if (tipo === 'dia') {
                const hs = rangoHoras(Object.keys(a.horas || {}).filter(h => a.horas[h].tickets > 0).map(Number));
                puntos = hs.map(h => ({ etiqueta: `${h}`, largo: `${h}:00 – ${h + 1}:00`, ...(a.horas?.[h] || {}) }));
            } else if (tipo === 'semana') {
                const porId = Object.fromEntries(s.stats.docs.map(d => [d.id, d]));
                puntos = Array.from({ length: 7 }, (_, i) => {
                    const d = sumarDias(deIso(p.desde), i), id = isoDia(d);
                    return { etiqueta: `${DIAS_SEMANA[d.getDay()]} ${d.getDate()}`, largo: d.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }), cent: porId[id]?.ventasCent, tickets: porId[id]?.numTickets };
                });
            } else if (tipo === 'mes') {
                const d0 = deIso(p.desde), n = new Date(d0.getFullYear(), d0.getMonth() + 1, 0).getDate();
                puntos = Array.from({ length: n }, (_, i) => {
                    const dd = String(i + 1).padStart(2, '0'), d = new Date(d0.getFullYear(), d0.getMonth(), i + 1);
                    return { etiqueta: `${i + 1}`, largo: d.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }), ...(a.dias?.[dd] || {}) };
                });
            } else {
                const porId = Object.fromEntries(s.stats.docs.map(d => [d.id, d]));
                const y = p.desde.slice(0, 4);
                puntos = MESES.map((m, i) => {
                    const id = `${y}-${String(i + 1).padStart(2, '0')}`;
                    return { etiqueta: m, largo: `${m} ${y}`, cent: porId[id]?.ventasCent, tickets: porId[id]?.numTickets };
                });
            }
            const max = Math.max(1, ...puntos.map(x => x.cent || 0));
            const mejor = puntos.reduce((m, x) => ((x.cent || 0) > (m?.cent || 0) ? x : m), null);
            return {
                titulo: { dia: 'Ventas por hora', semana: 'Ventas por día', mes: 'Ventas por día', año: 'Ventas por mes' }[tipo],
                max, mejor, puntos: puntos.map(x => ({ ...x, alto: ((x.cent || 0) / max) * 100 })),
                ejeMax: dineroCorto(max), ejeMedio: dineroCorto(max / 2),
            };
        });

        /** Mapa de calor día × hora (tickets). En un día no aplica. */
        const calor = computed(() => {
            const tipo = s.stats.tipo;
            if (tipo === 'dia') return null;
            const celdas = {}; // "dow_h" → { cent, tickets }
            if (tipo === 'semana') {
                for (const d of s.stats.docs) {
                    const dow = deIso(d.id).getDay();
                    for (const [h, v] of Object.entries(d.horas || {})) celdas[`${dow}_${h}`] = v;
                }
            } else Object.assign(celdas, actual.value.diaHora || {});
            const horas = rangoHoras(Object.entries(celdas).filter(([, v]) => v.tickets > 0).map(([k]) => Number(k.split('_')[1])));
            const max = Math.max(1, ...Object.values(celdas).map(v => v.tickets || 0));
            const filas = [1, 2, 3, 4, 5, 6, 0].map(dow => ({
                dia: DIAS_SEMANA[dow],
                celdas: horas.map(h => {
                    const v = celdas[`${dow}_${h}`] || {};
                    const t = v.tickets || 0;
                    return { h, t, cent: v.cent || 0, nivel: t ? Math.min(5, Math.ceil((t / max) * 5)) : 0, tip: `${DIAS_SEMANA[dow]} ${h}:00 · ${t} tickets · ${dinero(v.cent || 0)}` };
                }),
            }));
            // Las horas más flojas: celdas abiertas (con alguna venta en el periodo) con menos tickets
            const todas = filas.flatMap(f => f.celdas.map(c => ({ ...c, dia: f.dia }))).filter(c => c.t > 0).sort((a, b) => a.t - b.t);
            return { horas, filas, flojas: todas.slice(0, 3), fuertes: todas.slice(-3).reverse() };
        });

        const productosTop = computed(() => {
            const orden = s.stats.orden;
            const lista = aLista(actual.value.productos, 'unidades').filter(p => p.unidades > 0)
                .map(p => ({ ...p, ganancia: (p.cent || 0) - (p.costoCent || 0), nombre: s.productos.find(x => x.id === p.id)?.nombre || p.nombre }))
                .sort((a, b) => (b[orden] || 0) - (a[orden] || 0));
            const max = Math.max(1, ...lista.map(p => p[orden] || 0));
            return lista.slice(0, 10).map(p => ({ ...p, ancho: ((p[orden] || 0) / max) * 100, valor: orden === 'unidades' ? `${p.unidades} pzas` : dinero(p[orden]) }));
        });

        const sinVentas = computed(() => {
            const vendidos = actual.value.productos || {};
            return s.productos.filter(p => p.activo !== false && !(vendidos[p.id]?.unidades > 0));
        });

        function reparto(mapa, etiquetas = {}) {
            const lista = aLista(mapa, 'cent').filter(x => (x.cent || 0) > 0);
            const total = lista.reduce((t, x) => t + x.cent, 0) || 1;
            return lista.map(x => ({ ...x, etiqueta: etiquetas[x.id] || x.nombre || x.id, pct: x.cent / total }));
        }
        const metodos = computed(() => reparto(actual.value.metodos, METODOS));
        const categorias = computed(() => reparto(actual.value.categorias));
        const cajeros = computed(() => reparto(actual.value.cajeros));
        const puntos = computed(() => reparto(actual.value.puntos));
        const cortesiasPor = computed(() => reparto(actual.value.cortesiasPor));

        return {
            s, per, mover, esActual, kpis, serie, calor, productosTop, sinVentas, metodos, categorias, cajeros, puntos, cortesiasPor, actual,
            dinero, pct, irAHoy: () => (s.stats.fecha = hoy), cargarStats,
        };
    },
});
