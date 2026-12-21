// Escuela (admin/escuela): alumnos de la escuelita y pagos de la inscripción mensual. Solo admin.
import { validarAlumno, validarPago, validarCuota } from './validar.js';
import { confirmar } from '../comun/dialogo.js';
import { ultimoMetodo, guardarMetodo } from '../comun/gestos.js';
import { enlaceWhatsApp } from '../../public-index/contacto.js';
import { mensajeEscuela } from '../comun/recordatorios.js';
import { categoriasEscuela } from './categorias.js';
import { crearPagina } from '../comun/marco.js';
import { normalizarNombre } from '../comun/liga.js';
import { dinero, parseCentavos, centavosATexto, isoDia } from '../tienda/resumen.js';
import {
    escucharAlumnos, escucharPagos, escucharConfig, guardarConfig, guardarAlumno, registrarPago, quitarPago,
    estado, ventana, mesesQueDebe, vencido, sumarMes, mesDe,
} from './datos.js';

const { reactive, computed, watch } = Vue;
const METODOS = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia' };
const FILTROS = { faltan: 'Faltan', pagados: 'Pagaron', todos: 'Todos', bajas: 'Bajas' };
const nombreMes = (mes) => { const t = new Date(mes + '-15T12:00').toLocaleDateString('es-MX', { month: 'long', year: 'numeric' }); return t.charAt(0).toUpperCase() + t.slice(1); };

crearPagina({
    seccion: 'escuela',
    setup({ msj, avisar, alEntrar, usuario }) {
        const hoy = new Date(), anio = hoy.getFullYear();
        const meses12 = ventana(hoy);
        const s = reactive({
            cargando: true, errorCarga: '', alumnos: [], config: { cuotaCent: 0, diaLimite: 10 }, mes: mesDe(hoy), pagosVentana: {}, pagosFuera: null,
            filtro: 'faltan', categoria: 0, busqueda: '', detalle: null, alumno: null, pago: null, cuota: null, recibo: null,
        });
        let quitarFuera = null, activa = false;

        alEntrar(() => {
            activa = true;
            return [
                escucharAlumnos((l) => { s.alumnos = l; s.cargando = false; }, (e) => { s.cargando = false; s.errorCarga = msj(e); }),
                escucharConfig((c) => (s.config = c), () => {}),
                escucharPagos(meses12[0], meses12.at(-1), (p) => (s.pagosVentana = p), (e) => avisar(msj(e), true)),
                () => { activa = false; quitarFuera?.(); },
            ];
        });
        // El mes elegido ya viene en los 12 meses; si no, se escucha aparte (1 lectura)
        watch(() => s.mes, (m) => {
            quitarFuera?.(); quitarFuera = null; s.pagosFuera = null;
            if (activa && !meses12.includes(m)) quitarFuera = escucharPagos(m, m, (p) => (s.pagosFuera = p[m] || {}), () => {});
        });
        const moverMes = (n) => (s.mes = sumarMes(s.mes, n));

        const pagosMes = computed(() => s.pagosFuera ?? s.pagosVentana[s.mes] ?? {});
        const situaciones = computed(() => s.alumnos.map(a => ({
            alumno: a, estado: estado(a, s.mes, pagosMes.value, hoy, s.config.diaLimite), pago: pagosMes.value[a.id] || null,
            debe: mesesQueDebe(a, s.pagosVentana, meses12, hoy, s.config.diaLimite),
        })));
        const inscritos = computed(() => situaciones.value.filter(x => x.estado !== 'noAplica'));
        const faltan = computed(() => inscritos.value.filter(x => x.estado !== 'pagado'));
        const conteos = computed(() => ({
            faltan: faltan.value.length, pagados: inscritos.value.length - faltan.value.length, todos: inscritos.value.length,
            bajas: situaciones.value.filter(x => !x.alumno.activo).length,
        }));
        const recaudado = computed(() => Object.values(pagosMes.value).reduce((t, p) => t + (p.montoCent || 0), 0));
        const mesVencido = computed(() => vencido(s.mes, hoy, s.config.diaLimite));
        /** Inscritos del mes por año de nacimiento (igual que Cobranza.categorias en la app). */
        const categorias = computed(() => categoriasEscuela(situaciones.value));
        const lista = computed(() => {
            const q = normalizarNombre(s.busqueda);
            const base = s.filtro === 'faltan' ? [...faltan.value].sort((a, b) => (b.debe.length - a.debe.length) || normalizarNombre(a.alumno.nombre).localeCompare(normalizarNombre(b.alumno.nombre)))
                : s.filtro === 'pagados' ? inscritos.value.filter(x => x.estado === 'pagado')
                : s.filtro === 'todos' ? inscritos.value : situaciones.value.filter(x => !x.alumno.activo);
            return base.filter(x => (!s.categoria || x.alumno.anioNacimiento === s.categoria)
                && (!q || normalizarNombre(x.alumno.nombre).includes(q) || normalizarNombre(x.alumno.tutor).includes(q)));
        });
        const detalle = computed(() => (s.detalle ? situaciones.value.find(x => x.alumno.id === s.detalle) : null));

        // ----- Alumno -----
        const abrirAlumno = (a = null) => (s.alumno = {
            id: a?.id || '', nombre: a?.nombre || '', anio: a ? String(a.anioNacimiento || '') : '', tutor: a?.tutor || '', telefono: a?.telefono || '',
            mesAlta: a?.mesAlta || mesDe(hoy), activo: a ? a.activo : true, error: '', enviando: false,
        });
        async function guardarAlumnoDlg() {
            const d = s.alumno, n = Number(d.anio);
            const mal = validarAlumno(d.nombre, n, anio);
            d.error = mal?.error || ''; d.campo = mal?.campo || '';
            if (mal) return;
            d.enviando = true;
            try {
                await guardarAlumno({ id: d.id, nombre: d.nombre, anioNacimiento: n, mesAlta: d.mesAlta, tutor: d.tutor, telefono: d.telefono, activo: d.activo });
                avisar(d.id ? 'Cambios guardados' : `${d.nombre.trim()} inscrito`); s.alumno = null;
            } catch (e) { d.error = msj(e); d.campo = ''; d.enviando = false; }
        }

        // ----- Pagos -----
        /**
         * Enlace de WhatsApp al tutor (mismo número que «Llamar»); vacío si no hay teléfono válido. Si debe meses,
         * el mensaje los dice con el total (igual que Recordatorios.mensajeEscuela en la app).
         */
        const whatsTutor = (sit) => enlaceWhatsApp(sit.alumno.telefono || '', mensajeEscuela({
            alumno: sit.alumno.nombre, tutor: sit.alumno.tutor, debe: sit.debe, cuotaCent: s.config.cuotaCent, anio,
        }));
        const abrirPago = (a, mes) => (s.pago = { a, mes, monto: s.config.cuotaCent ? centavosATexto(s.config.cuotaCent) : '', metodo: ultimoMetodo(), nota: '', error: '', enviando: false });
        async function guardarPago() {
            const d = s.pago, montoCent = parseCentavos(d.monto);
            const mal = validarPago(montoCent);
            if (mal) { d.error = mal.error; d.campo = mal.campo; return; }
            d.enviando = true;
            try {
                await registrarPago(d.mes, d.a.id, { montoCent, metodo: d.metodo, fecha: isoDia(new Date()), nota: d.nota.trim(), registradoPor: usuario().nombre });
                guardarMetodo(d.metodo);
                avisar(`Pago de ${d.a.nombre} registrado (${nombreMes(d.mes)})`); s.pago = null;
            } catch (e) { d.error = msj(e); d.campo = ''; d.enviando = false; }
        }
        async function quitar(sit) {
            if (!await confirmar('Queda en la bitácora.', { titulo: `¿Quitar el pago de ${sit.alumno.nombre} de ${nombreMes(s.mes)}?`, boton: 'Quitar', peligro: true })) return;
            try { await quitarPago(s.mes, sit.alumno, sit.pago, usuario()); avisar(`Se quitó el pago de ${sit.alumno.nombre} (${nombreMes(s.mes)})`); }
            catch (e) { avisar(msj(e), true); }
        }
        function verRecibo(sit) {
            const a = sit.alumno, p = sit.pago;
            s.recibo = {
                folio: `E${s.mes.replace('-', '')}-${a.id.slice(0, 4).toUpperCase()}`, dia: p.fecha, hora: '', deQuien: a.tutor || a.nombre,
                concepto: `Escuelita · ${nombreMes(s.mes)}`, detalle: a.tutor ? `Alumno: ${a.nombre}` : '', monto: dinero(p.montoCent),
                metodo: METODOS[p.metodo] || p.metodo, recibio: p.registradoPor || 'La Cantera Indoor', saldo: null,
            };
        }
        async function compartir(texto) {
            try {
                if (navigator.share) await navigator.share({ text: texto });
                else { await navigator.clipboard.writeText(texto); avisar('Copiado; pégalo en WhatsApp'); }
            } catch { /* cancelado */ }
        }
        const compartirRecibo = () => compartir(`Recibo ${s.recibo.folio} · ${s.recibo.concepto} · ${s.recibo.monto} · La Cantera Indoor`);
        const compartirPendientes = () => compartir(`Escuelita · Faltan de pagar ${nombreMes(s.mes)} (${faltan.value.length} de ${inscritos.value.length})\n`
            + faltan.value.map(x => `• ${x.alumno.nombre} (${x.alumno.anioNacimiento})${x.debe.length > 1 ? ` — debe ${x.debe.length} meses` : ''}`).join('\n'));

        // ----- Cuota -----
        const abrirCuota = () => (s.cuota = { monto: centavosATexto(s.config.cuotaCent), dia: String(s.config.diaLimite), error: '', enviando: false });
        async function guardarCuota() {
            const d = s.cuota, c = parseCentavos(d.monto), dia = Number(d.dia);
            const mal = validarCuota(c, dia);
            d.error = mal?.error || ''; d.campo = mal?.campo || '';
            if (mal) return;
            d.enviando = true;
            try { await guardarConfig(c, dia); avisar('Cuota guardada'); s.cuota = null; }
            catch (e) { d.error = msj(e); d.campo = ''; d.enviando = false; }
        }

        // Reintentar tras un error de carga: recarga la página (vuelve a abrir las escuchas)
        const recargar = () => location.reload();
        return { recargar,
            s, FILTROS, METODOS, anio, conteos, categorias, recaudado, mesVencido, lista, detalle, inscritos, faltan, moverMes, nombreMes,
            whatsTutor, abrirAlumno, guardarAlumnoDlg, abrirPago, guardarPago, quitar, verRecibo, compartirRecibo, compartirPendientes,
            abrirCuota, guardarCuota, dinero, mesActual: mesDe(hoy), imprimirRecibo: () => window.print(),
        };
    },
});
