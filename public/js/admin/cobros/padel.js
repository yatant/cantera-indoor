// Cobros · Pádel (admin/cobros/padel, solo admin): rentas de 1 hora en las canchas Negra y Azul.
// Tabla del día (hora × cancha), apartar con nombre y teléfono, cobrar (anticipo y resto, con recibo),
// liberar una hora, y horario de lunes a domingo con el precio por hora. Igual que PadelCobros.kt en la app. Ver COBROS.md → «Rentas de pádel».
import { crearPagina } from '../comun/marco.js';
import { escucharConfigPadel, guardarConfigPadel, escucharApartadosPadel, apartarPadel, cancelarApartadoPadel } from './padel-datos.js';
import {
    CANCHAS_PADEL, DIAS_PADEL, DURACION_PADEL_MIN, canchaPadelDe, mesPadelDe, tablaDelDiaPadel, errorApartadoPadel, campoApartadoPadel,
    errorHorarioPadel, minutosPadel, limpiarTelefono, pagadoPorApartado, faltaPadel,
} from './padel-calc.js';
import { escucharCobrosDeRentas } from './datos.js';
import { usarCobros } from './comun.js';
import { fijarError } from '../comun/campos.js';
import { dinero, isoDia, deIso, sumarDias, parseCentavos, centavosATexto } from '../tienda/resumen.js';

const { reactive, computed, watch } = Vue;
const fechaLarga = (dia) => deIso(dia).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
const finDe = (inicio) => { const m = minutosPadel(inicio) + DURACION_PADEL_MIN; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
/** Número para wa.me: con 10 dígitos se le pone la lada de México. */
const whatsapp = (t) => { const d = limpiarTelefono(t); return d.length === 10 ? '52' + d : d; };

crearPagina({
    seccion: 'cobros', sub: 'padel',
    setup(ctx) {
        const { msj, avisar, alEntrar, usuario } = ctx;
        const cob = usarCobros(ctx);
        const hoy = isoDia(new Date());
        const s = reactive({ fecha: hoy, config: null, apartados: null, cobros: [], apartar: null, ver: null, cancelar: null, editarConfig: null });
        let quitarMes = null, mesActual = null, activa = false;

        function escucharMes() {
            const mes = mesPadelDe(s.fecha || hoy);
            if (mes === mesActual && quitarMes) return;
            quitarMes?.(); mesActual = mes; s.apartados = null; s.cobros = [];
            const quitarApartados = escucharApartadosPadel(mes, (l) => (s.apartados = l), (e) => { s.apartados = []; avisar('No se pudieron cargar los apartados: ' + msj(e), true); });
            // Cobros del pádel por la fecha del apartado (no del pago), como las rentas
            const quitarCobros = escucharCobrosDeRentas(`${mes}-01`, `${mes}-31`, (l) => (s.cobros = l.filter(c => c.tipo === 'padel')),
                (e) => avisar('No se pudieron cargar los cobros del pádel: ' + msj(e), true));
            quitarMes = () => { quitarApartados(); quitarCobros(); };
        }
        alEntrar(() => {
            activa = true; escucharMes();
            return [
                escucharConfigPadel((c) => (s.config = c), (e) => avisar('No se pudo leer el horario: ' + msj(e), true)),
                () => { activa = false; quitarMes?.(); quitarMes = null; mesActual = null; },
            ];
        });
        watch(() => s.fecha, (f) => { if (!f) s.fecha = hoy; else if (activa) escucharMes(); });

        const moverDia = (n) => (s.fecha = isoDia(sumarDias(deIso(s.fecha), n)));
        const tabla = computed(() => (s.config && s.apartados ? tablaDelDiaPadel(s.config, s.apartados, s.fecha) : []));
        const pagado = computed(() => pagadoPorApartado(s.apartados || [], s.cobros));
        const falta = (a) => faltaPadel(a, pagado.value[a.id] || 0);
        const resumenDia = computed(() => {
            const libres = tabla.value.reduce((n, r) => n + (pasada(r.hora) ? 0 : r.celdas.filter(c => !c.apartado).length), 0);
            const ocupadas = tabla.value.reduce((n, r) => n + r.celdas.filter(c => c.apartado).length, 0);
            const porCobrar = tabla.value.reduce((n, r) => n + r.celdas.reduce((t, c) => t + (c.apartado ? falta(c.apartado) : 0), 0), 0);
            return `${ocupadas} ${ocupadas === 1 ? 'hora apartada' : 'horas apartadas'} · ${libres} ${libres === 1 ? 'libre' : 'libres'} · ${dinero(s.config?.precioHoraCent || 0)} la hora`
                + (porCobrar > 0 ? ` · por cobrar ${dinero(porCobrar)}` : '');
        });
        /** Texto bajo el nombre en la tabla: teléfono si no tiene precio, «Pagado» o lo que debe. */
        const estadoPago = (a) => (!a.precioCent ? a.telefono : falta(a) === 0 ? 'Pagado' : `Debe ${dinero(falta(a))}`);

        // ----- Cobrar -----
        function cobrarPadel(a) {
            const ya = pagado.value[a.id] || 0;
            s.ver = null; s.cancelar = null;
            cob.abrirCobro({
                titulo: `Cobrar pádel de ${a.nombre}`,
                pagador: { padelId: a.id, ...(a.clave ? { padelClave: a.clave } : {}), rentaFecha: a.fecha, cliente: a.nombre },
                conceptos: ['padel'], sugeridoCent: faltaPadel(a, ya),
                saldoTras: a.precioCent > 0 ? (monto) => a.precioCent - ya - monto : null,
            });
        }
        /** La hora ya empezó (no se aparta en el pasado). */
        function pasada(hora) {
            if (s.fecha !== hoy) return s.fecha < hoy;
            const d = new Date();
            return minutosPadel(hora) < d.getHours() * 60 + d.getMinutes();
        }

        // ----- Apartar -----
        const abrirApartar = (cancha, inicio) => (s.apartar = {
            cancha, inicio, fecha: s.fecha, nombre: '', telefono: '', precio: centavosATexto(s.config?.precioHoraCent || 0), error: '', enviando: false,
        });
        async function guardarApartado() {
            const d = s.apartar, precioCent = parseCentavos(d.precio || '0');
            d.error = errorApartadoPadel(d) || (precioCent == null ? 'El precio no es válido.' : '');
            d.campo = errorApartadoPadel(d) ? campoApartadoPadel(d) : precioCent == null ? 'precio' : '';
            if (d.error) return;
            d.enviando = true;
            try {
                await apartarPadel({ ...d, precioCent }, usuario());
                avisar(`Apartado: ${canchaPadelDe(d.cancha).nombre} a las ${d.inicio}`);
                s.apartar = null;
            } catch (e) { d.error = msj(e); d.campo = ''; d.enviando = false; }
        }

        // ----- Liberar -----
        async function confirmarCancelar() {
            const d = s.cancelar; d.enviando = true;
            try { await cancelarApartadoPadel(s.ver, d.motivo, usuario()); avisar('Hora liberada'); s.ver = null; s.cancelar = null; }
            catch (e) { d.error = msj(e); d.enviando = false; }
        }

        // ----- Horario y precio -----
        const abrirConfig = () => {
            const c = s.config;
            s.editarConfig = {
                precio: centavosATexto(c?.precioHoraCent || 0),
                horario: Object.fromEntries(DIAS_PADEL.map(d => [d.id, { ...(c?.horario[d.id] || { abierto: true, abre: '08:00', cierra: '22:00' }) }])),
                error: '', campo: '', enviando: false,
            };
        };
        async function guardarConfig() {
            const d = s.editarConfig, precioHoraCent = parseCentavos(d.precio || '0');
            fijarError(d, precioHoraCent == null ? 'El precio no es válido.' : errorHorarioPadel(d.horario), ['precio', 'horario']);
            if (d.error) return;
            d.enviando = true;
            try { await guardarConfigPadel({ precioHoraCent, horario: d.horario }); avisar('Horario y precio guardados'); s.editarConfig = null; }
            catch (e) { fijarError(d, msj(e), []); d.enviando = false; }
        }

        return {
            ...cob, s, hoy, tabla, resumenDia, pagado, falta, estadoPago, cobrarPadel, moverDia, pasada, abrirApartar, guardarApartado, confirmarCancelar, abrirConfig, guardarConfig,
            fechaLarga, finDe, whatsapp, dinero, canchaPadelDe, CANCHAS_PADEL, DIAS_PADEL,
        };
    },
});
