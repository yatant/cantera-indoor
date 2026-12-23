// Cobros · Ocupación (admin/cobros/ocupacion): horas usadas de cada cancha contra su horario, por día de la semana,
// y lo que dejaron las rentas y el pádel. Solo admin. Igual que OcupacionCobros.kt de la app.
// Lecturas por mes: 1 jornada por semana y cancha (~15), las rentas del mes (1 consulta) y 2 del pádel.
import { crearPagina } from '../comun/marco.js';
import { ESQUEMA, obtenerIdSemana } from '../comun/horarios.js';
import { CANCHAS } from '../../public-index/canchas.js';
import { CANCHAS_PADEL } from './padel-calc.js';
import { leerRentas, leerJornada } from './datos.js';
import { leerConfigPadel, leerApartadosPadel } from './padel-datos.js';
import { dinero, isoDia } from '../tienda/resumen.js';
import { diasDelPeriodo, domingosDe, ocupacionCanchas } from './ocupacion-calc.js';

const { reactive, watch } = Vue;
const DIAS_CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

crearPagina({
    seccion: 'cobros', sub: 'ocupacion',
    setup({ msj, alEntrar }) {
        const hoy = isoDia(new Date());
        const s = reactive({ mes: hoy.slice(0, 7), r: null, dias: [], error: '', cargando: false });
        let activa = false;

        // [limpiar] false (botón Actualizar): lo calculado se queda en pantalla mientras se recalcula.
        // Espejo de la app: deslizar para refrescar en OcupacionCobros.kt.
        async function cargar(limpiar = true) {
            if (!activa || !s.mes) return;
            const mes = s.mes, dias = diasDelPeriodo(mes, hoy);
            if (limpiar) s.r = null;
            s.error = ''; s.cargando = true;
            try {
                const domingos = domingosDe(dias);
                const [jornadas, rentas, config, apartados] = await Promise.all([
                    Promise.all(CANCHAS.flatMap(c => domingos.map(async (domingo) =>
                        ({ canchaId: c.id, domingo, partidos: await leerJornada(obtenerIdSemana(new Date(domingo + 'T12:00')), c.id) })))),
                    leerRentas(dias[0], dias[dias.length - 1]),
                    leerConfigPadel(),
                    leerApartadosPadel(mes),
                ]);
                const r = ocupacionCanchas({
                    dias, esquema: ESQUEMA, canchas: CANCHAS, jornadas, rentas,
                    padel: { canchas: CANCHAS_PADEL.map(c => ({ id: c.id, nombre: 'Pádel ' + c.nombre })), horario: config.horario, apartados },
                });
                if (s.mes === mes) { s.r = r; s.dias = dias; }
            } catch (e) { if (s.mes === mes) s.error = msj(e); }
            finally { if (s.mes === mes) s.cargando = false; }
        }
        alEntrar(() => { activa = true; cargar(); return () => { activa = false; }; });
        watch(() => s.mes, () => cargar());

        const horas = (min) => { const h = min / 60; return `${Number.isInteger(h) ? h : h.toFixed(1)} h`; };
        const colorPct = (p) => (p == null ? 'transparent' : `color-mix(in srgb, var(--primary) ${Math.max(6, p)}%, transparent)`);
        const rango = () => {
            const d = s.dias; if (!d.length) return '';
            const f = (x) => new Date(x + 'T12:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }).replace('.', '');
            return `${f(d[0])} al ${f(d[d.length - 1])}`;
        };

        return { s, mesActual: hoy.slice(0, 7), cargar, horas, colorPct, rango, dinero, DIAS_CORTOS };
    },
});
