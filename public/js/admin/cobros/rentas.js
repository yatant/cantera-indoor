// Cobros · Rentas (admin/cobros/rentas): rentas de cancha de la semana, apartar (avisa si choca con un
// partido de liga u otra renta), cobrar anticipos y resto, cancelar y precio por hora. Igual que RentasCobros.kt.
import { crearPagina } from '../comun/marco.js';
import {
    escucharRentas, escucharCobrosDeRentas, escucharConfigRentas, guardarRenta, cancelarRenta, guardarConfigRentas,
    ocupado, choques, finDe, minutosDe,
} from './datos.js';
import { usarCobros } from './comun.js';
import { fijarError } from '../comun/campos.js';
import { dinero, isoDia, deIso, sumarDias, parseCentavos, centavosATexto } from '../tienda/resumen.js';
import { CANCHAS, canchaDe } from '../../public-index/canchas.js';
import { enlaceWhatsApp } from '../../public-index/contacto.js';
import { mensajeRenta } from '../comun/recordatorios.js';

const { reactive, computed, watch } = Vue;
const lunesDe = (d) => sumarDias(d, -((d.getDay() + 6) % 7));
const fechaLarga = (dia) => deIso(dia).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
const DURACIONES = [60, 90, 120, 180];
const duracion = (m) => (m % 60 ? `${Math.floor(m / 60)} h ${m % 60}` : `${m / 60} h`);

crearPagina({
    seccion: 'cobros', sub: 'rentas',
    setup(ctx) {
        const { msj, avisar, alEntrar, usuario } = ctx;
        const cob = usarCobros(ctx);
        const hoy = isoDia(new Date());
        const s = reactive({ lunes: isoDia(lunesDe(new Date())), rentas: null, cobros: [], precios: {}, editar: null, cancelar: null, verPrecios: null });
        let quitar = [], activa = false;
        const domingo = computed(() => isoDia(sumarDias(deIso(s.lunes), 6)));

        function escucharSemana() {
            quitar.forEach(f => f()); s.rentas = null;
            quitar = [
                escucharRentas(s.lunes, domingo.value, (l) => (s.rentas = l), (e) => { s.rentas = []; avisar('No se pudieron cargar las rentas: ' + msj(e), true); }),
                escucharCobrosDeRentas(s.lunes, domingo.value, (l) => (s.cobros = l), () => {}),
            ];
        }
        alEntrar(() => {
            activa = true; escucharSemana();
            return [escucharConfigRentas((p) => (s.precios = p)), () => { activa = false; quitar.forEach(f => f()); }];
        });
        watch(() => s.lunes, () => activa && escucharSemana());
        const moverSemana = (n) => (s.lunes = isoDia(sumarDias(deIso(s.lunes), 7 * n)));
        const etiquetaSemana = computed(() => {
            const f = (d) => deIso(d).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }).replace('.', '');
            return `${f(s.lunes)} – ${f(domingo.value)}`;
        });

        const pagado = computed(() => {
            const m = {};
            for (const c of s.cobros) if (c.estado === 'ok' && c.rentaId) m[c.rentaId] = (m[c.rentaId] || 0) + c.montoCent;
            return m;
        });
        const porDia = computed(() => {
            const g = {};
            for (const r of s.rentas || []) (g[r.fecha] ??= []).push(r);
            return Object.entries(g).map(([dia, rentas]) => ({ dia, titulo: fechaLarga(dia), rentas }));
        });
        const precioSugerido = (canchaId, min) => Math.round((s.precios[canchaId] || 0) * min / 60);

        // ----- Apartar / cambiar -----
        function abrirRenta(r = null) {
            const base = r || { id: '', canchaId: CANCHAS[0].id, fecha: hoy >= s.lunes && hoy <= domingo.value ? hoy : s.lunes, inicio: '18:00', minutos: 60, cliente: '', telefono: '', nota: '' };
            s.editar = {
                original: r, ...base, precio: r ? centavosATexto(r.precioCent) : centavosATexto(precioSugerido(base.canchaId, base.minutos)),
                precioTocado: !!r, ocupado: null, error: '', campo: '', enviando: false,
            };
            revisar();
        }
        let revision = 0;
        async function revisar() {
            const e = s.editar; if (!e) return;
            const n = ++revision; e.ocupado = null;
            try {
                const o = await ocupado(e.canchaId, e.fecha, e.original?.id || null);
                if (n === revision && s.editar) s.editar.ocupado = o;
            } catch { if (n === revision && s.editar) s.editar.ocupado = []; }
        }
        watch(() => s.editar && [s.editar.canchaId, s.editar.fecha], (v, a) => { if (v && a && (v[0] !== a[0] || v[1] !== a[1])) revisar(); });
        watch(() => s.editar && [s.editar.canchaId, s.editar.minutos], () => {
            const e = s.editar; if (e && !e.precioTocado) e.precio = centavosATexto(precioSugerido(e.canchaId, e.minutos));
        });
        const choquesEdicion = computed(() => (s.editar?.ocupado ? choques(s.editar.inicio, s.editar.minutos, s.editar.ocupado) : []));

        async function guardarEdicion() {
            const e = s.editar, precioCent = parseCentavos(e.precio || '0');
            const o = e.original;
            fijarError(e, !e.cliente.trim() ? 'Escribe a nombre de quién es la renta.'
                : !/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(e.inicio) ? 'Escribe la hora como 18:00.'
                : e.minutos < 30 || e.minutos > 360 ? 'La renta debe durar entre 30 minutos y 6 horas.'
                : precioCent == null ? 'El precio no es válido.'
                : choquesEdicion.value.length ? `Choca con ${choquesEdicion.value.map(c => c.etiqueta).join(', ')}.`
                : !o && e.fecha < hoy ? 'La fecha ya pasó.' : '', ['cliente', 'inicio', 'minutos', 'precio', 'fecha']);
            if (e.error) return;
            const r = { id: o?.id || '', canchaId: e.canchaId, fecha: e.fecha, inicio: e.inicio, minutos: Number(e.minutos), cliente: e.cliente, telefono: e.telefono, precioCent, nota: e.nota, estado: 'apartada' };
            const cambios = o ? [
                (o.fecha !== r.fecha || o.inicio !== r.inicio || o.minutos !== r.minutos) && `Horario ${o.fecha} ${o.inicio} (${o.minutos} min) → ${r.fecha} ${r.inicio} (${r.minutos} min)`,
                o.canchaId !== r.canchaId && `Cancha ${canchaDe(o.canchaId).corto} → ${canchaDe(r.canchaId).corto}`,
                o.precioCent !== r.precioCent && `Precio ${dinero(o.precioCent)} → ${dinero(r.precioCent)}`,
            ].filter(Boolean).join('. ') : '';
            e.enviando = true;
            try {
                await guardarRenta(r, usuario(), cambios);
                avisar(o ? 'Renta actualizada' : 'Renta apartada');
                s.editar = null;
                s.lunes = isoDia(lunesDe(deIso(r.fecha)));
            } catch (err) { fijarError(e, msj(err), []); e.enviando = false; }
        }

        // ----- Cancelar, cobrar, precios -----
        const abrirCancelarRenta = (r) => (s.cancelar = { r, motivo: '', error: '', enviando: false });
        async function confirmarCancelarRenta() {
            const d = s.cancelar; d.enviando = true;
            try { await cancelarRenta(d.r, d.motivo, usuario()); avisar('Renta cancelada'); s.cancelar = null; }
            catch (e) { d.error = msj(e); d.enviando = false; }
        }
        function cobrarRenta(r) {
            const falta = Math.max(0, r.precioCent - (pagado.value[r.id] || 0));
            cob.abrirCobro({ titulo: `Cobrar renta de ${r.cliente}`, pagador: { rentaId: r.id, rentaFecha: r.fecha, cliente: r.cliente }, conceptos: ['renta'], sugeridoCent: falta });
        }
        /** Recordatorio por WhatsApp con la cancha, el horario y el saldo; '' si no hay teléfono. Igual que RentasCobros.kt. */
        const whatsRenta = (r) => enlaceWhatsApp(r.telefono || '', mensajeRenta({
            cliente: r.cliente, canchaNombre: canchaDe(r.canchaId).nombre, fecha: r.fecha, inicio: r.inicio, fin: finDe(r),
            precioCent: r.precioCent, pagadoCent: pagado.value[r.id] || 0,
        }));
        const abrirPrecios = () => (s.verPrecios = { valores: Object.fromEntries(CANCHAS.map(c => [c.id, centavosATexto(s.precios[c.id] || 0)])), error: '', campo: '', cancha: '', enviando: false });
        async function guardarPrecios() {
            const d = s.verPrecios, p = {};
            for (const c of CANCHAS) {
                const v = parseCentavos(d.valores[c.id] || '0');
                if (v == null) { fijarError(d, `El precio de ${c.nombre} no es válido.`, ['precios']); d.cancha = c.id; return; }
                p[c.id] = v;
            }
            fijarError(d, '', []);
            d.enviando = true;
            try { await guardarConfigRentas(p); avisar('Precios guardados'); s.verPrecios = null; }
            catch (e) { fijarError(d, msj(e), []); d.enviando = false; }
        }

        return {
            ...cob, s, hoy, etiquetaSemana, moverSemana, pagado, porDia, abrirRenta, choquesEdicion, guardarEdicion,
            abrirCancelarRenta, confirmarCancelarRenta, cobrarRenta, whatsRenta, abrirPrecios, guardarPrecios,
            dinero, canchaDe, CANCHAS, DURACIONES, duracion, finDe, irAHoy: () => (s.lunes = isoDia(lunesDe(new Date()))),
        };
    },
});
