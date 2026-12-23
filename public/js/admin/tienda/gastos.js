// Tienda · Gastos (pos/tienda/gastos): gastos y sueldos del mes, por categoría y por persona, y el personal.
import { crearPagina } from '../comun/marco.js';
import { horaDe, diaDe } from '../comun/formato.js';
import { escucharTurnosAbiertos, escucharGastosMes, registrarGasto, cancelarGasto, escucharPersonal, guardarPersonal } from './datos.js';
import { dinero, isoDia, parseCentavos, centavosATexto, CATEGORIAS_GASTO, PAGOS_GASTO, PERIODICIDADES, resumenGastos } from './resumen.js';
import { errorGasto, pasoDeCampoGasto, PASOS_GASTO } from './compras-calc.js';
import { campoDeError } from '../comun/campos.js';
import { siguientePaso } from '../comun/formulario.js';

const { reactive, computed, watch } = Vue;

crearPagina({
    seccion: 'tienda', sub: 'gastos',
    setup({ msj, avisar, alEntrar, usuario }) {
        const hoy = isoDia(new Date());
        const s = reactive({
            gastos: { mes: hoy.slice(0, 7), lista: null, abiertos: [], personal: [], nuevo: null, cancelar: null, verPersonal: false, persona: null },
        });
        let quitarGastos = null, activa = false;

        function escucharGastos() {
            quitarGastos?.();
            s.gastos.lista = null;
            quitarGastos = escucharGastosMes(s.gastos.mes, (l) => (s.gastos.lista = l), (e) => { s.gastos.lista = []; avisar(msj(e), true); });
        }
        alEntrar(() => {
            activa = true;
            escucharGastos();
            return [
                escucharTurnosAbiertos((l) => (s.gastos.abiertos = l.sort((a, b) => (a.cajeroNombre || '').localeCompare(b.cajeroNombre || '', 'es'))), () => {}),
                escucharPersonal((l) => (s.gastos.personal = l), (e) => avisar(msj(e), true)),
                () => { activa = false; quitarGastos?.(); quitarGastos = null; },
            ];
        });
        watch(() => s.gastos.mes, (m) => { if (activa && m) escucharGastos(); });

        const resumenMes = computed(() => resumenGastos(s.gastos.lista || []));
        const personalActivo = computed(() => s.gastos.personal.filter(p => p.activo !== false));

        function abrirGasto() {
            s.gastos.nuevo = {
                categoria: 'insumos', monto: '', descripcion: '', dia: hoy, pago: 'transferencia',
                turnoId: s.gastos.abiertos.length === 1 ? s.gastos.abiertos[0].id : '', personaId: '', periodo: '', rfc: '', folioFiscal: '', error: '', campo: '', enviando: false, paso: 1,
            };
        }
        function elegirPersona(id) {
            const g = s.gastos.nuevo, p = s.gastos.personal.find(x => x.id === id);
            g.personaId = id;
            if (p?.sueldoCent) g.monto = centavosATexto(p.sueldoCent);
        }
        /** Primer error del gasto y su campo (monto, dia, persona, descripcion, turno, rfc, folioFiscal). */
        function revisarGasto(g) {
            const sueldo = g.categoria === 'sueldos';
            return errorGasto({
                montoCent: parseCentavos(g.monto), fechaFutura: !g.dia || g.dia > hoy, sueldo,
                hayPersona: sueldo && s.gastos.personal.some(p => p.id === g.personaId), descripcion: g.descripcion,
                pagoCaja: g.pago === 'caja', hayTurno: s.gastos.abiertos.some(t => t.id === g.turnoId), rfc: g.rfc, folioFiscal: g.folioFiscal,
            });
        }
        function siguienteGasto() {
            const g = s.gastos.nuevo, { error, campo } = revisarGasto(g);
            const ir = siguientePaso(g.paso, PASOS_GASTO.length, error, error ? pasoDeCampoGasto(campo) : 0);
            if (ir > g.paso) { g.error = ''; g.campo = ''; } else { g.error = error; g.campo = campo; }
            g.paso = ir;
        }
        /** Vista previa del gasto. */
        const previaGasto = computed(() => {
            const g = s.gastos.nuevo;
            if (!g) return null;
            const persona = s.gastos.personal.find(p => p.id === g.personaId);
            const turno = s.gastos.abiertos.find(t => t.id === g.turnoId);
            const titulo = g.categoria === 'sueldos' ? (persona ? 'Sueldo de ' + persona.nombre : '') : g.descripcion.trim();
            return {
                titulo, montoCent: parseCentavos(g.monto),
                detalle: [CATEGORIAS_GASTO[g.categoria], PAGOS_GASTO[g.pago], g.dia === hoy ? 'hoy' : diaDe(g.dia + 'T12:00')].filter(Boolean).join(' · '),
                turno: g.pago === 'caja' && turno ? [turno.cajeroNombre, turno.puntoNombre].filter(Boolean).join(' · ') : '',
            };
        });
        async function guardarGasto() {
            const g = s.gastos.nuevo;
            const montoCent = parseCentavos(g.monto);
            const sueldo = g.categoria === 'sueldos';
            const persona = sueldo ? s.gastos.personal.find(p => p.id === g.personaId) : null;
            const turno = g.pago === 'caja' ? s.gastos.abiertos.find(t => t.id === g.turnoId) : null;
            const rfc = g.rfc.trim().toUpperCase(), folioFiscal = g.folioFiscal.trim().toUpperCase();
            ({ error: g.error, campo: g.campo } = revisarGasto(g));
            if (g.error) { g.paso = pasoDeCampoGasto(g.campo); return; }
            g.enviando = true;
            try {
                await registrarGasto({
                    dia: g.dia, montoCent, categoria: g.categoria, pago: g.pago, turno, persona, periodo: sueldo ? g.periodo : '', rfc, folioFiscal,
                    descripcion: g.descripcion.trim() || (sueldo ? `Sueldo ${persona.nombre}` : ''),
                }, usuario());
                avisar(`Gasto de ${dinero(montoCent)} registrado`);
                s.gastos.nuevo = null;
                if (g.dia.slice(0, 7) !== s.gastos.mes) s.gastos.mes = g.dia.slice(0, 7);
            } catch (e) { g.error = msj(e); g.campo = ''; g.enviando = false; }
        }
        async function confirmarCancelarGasto() {
            const c = s.gastos.cancelar;
            c.enviando = true;
            try {
                await cancelarGasto(c.gasto, c.motivo, usuario());
                s.gastos.cancelar = null;
                avisar('Gasto cancelado');
            } catch (e) { c.error = msj(e); c.enviando = false; }
        }
        function editarPersona(p = null) {
            s.gastos.persona = p
                ? { id: p.id, nombre: p.nombre, puesto: p.puesto || '', sueldo: p.sueldoCent ? centavosATexto(p.sueldoCent) : '', periodicidad: p.periodicidad || 'semanal', activo: p.activo !== false, error: '', enviando: false }
                : { id: null, nombre: '', puesto: '', sueldo: '', periodicidad: 'semanal', activo: true, error: '', enviando: false };
        }
        async function guardarPersona() {
            const p = s.gastos.persona;
            const sueldoCent = p.sueldo.trim() ? parseCentavos(p.sueldo) : 0;
            p.error = !p.nombre.trim() ? 'Escribe el nombre.' : sueldoCent == null ? 'El sueldo no es válido.' : '';
            p.campo = campoDeError(p.error, ['nombre', 'sueldo']);
            if (p.error) return;
            p.enviando = true;
            try {
                await guardarPersonal({ id: p.id, nombre: p.nombre.trim(), puesto: p.puesto.trim(), sueldoCent, periodicidad: p.periodicidad, activo: p.activo });
                avisar(p.id ? 'Datos guardados' : `${p.nombre.trim()} agregado`);
                s.gastos.persona = null;
            } catch (e) { p.error = msj(e); p.enviando = false; }
        }
        const fechaGasto = (g) => diaDe(g.dia ? g.dia + 'T12:00' : '');

        return {
            s, hoy, resumenMes, personalActivo, abrirGasto, elegirPersona, guardarGasto, siguienteGasto, previaGasto, PASOS_GASTO, parseCentavos, confirmarCancelarGasto, editarPersona, guardarPersona, fechaGasto,
            dinero, horaDe, diaDe, CATEGORIAS_GASTO, PAGOS_GASTO, PERIODICIDADES, mesActual: hoy.slice(0, 7),
        };
    },
});
