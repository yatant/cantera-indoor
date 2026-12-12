// Tienda · Gastos (pos/tienda/gastos): gastos y sueldos del mes, por categoría y por persona, y el personal.
import { crearPagina } from '../comun/marco.js';
import { horaDe, diaDe } from '../comun/formato.js';
import { escucharTurnosAbiertos, escucharGastosMes, registrarGasto, cancelarGasto, escucharPersonal, guardarPersonal } from './datos.js';
import { dinero, isoDia, parseCentavos, centavosATexto, CATEGORIAS_GASTO, PAGOS_GASTO, PERIODICIDADES, resumenGastos } from './resumen.js';
import { rfcValido, folioFiscalValido } from './compras-calc.js';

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
                turnoId: s.gastos.abiertos.length === 1 ? s.gastos.abiertos[0].id : '', personaId: '', periodo: '', rfc: '', folioFiscal: '', error: '', enviando: false,
            };
        }
        function elegirPersona(id) {
            const g = s.gastos.nuevo, p = s.gastos.personal.find(x => x.id === id);
            g.personaId = id;
            if (p?.sueldoCent) g.monto = centavosATexto(p.sueldoCent);
        }
        async function guardarGasto() {
            const g = s.gastos.nuevo;
            const montoCent = parseCentavos(g.monto);
            const sueldo = g.categoria === 'sueldos';
            const persona = sueldo ? s.gastos.personal.find(p => p.id === g.personaId) : null;
            const turno = g.pago === 'caja' ? s.gastos.abiertos.find(t => t.id === g.turnoId) : null;
            const rfc = g.rfc.trim().toUpperCase(), folioFiscal = g.folioFiscal.trim().toUpperCase();
            g.error = !montoCent ? 'Escribe el monto.'
                : !g.dia || g.dia > hoy ? 'Elige una fecha que no sea futura.'
                : sueldo && !persona ? 'Elige a quién se le paga el sueldo.'
                : !sueldo && !g.descripcion.trim() ? 'Escribe en qué se gastó.'
                : g.pago === 'caja' && !turno ? 'Elige de qué caja (turno abierto) salió el dinero.'
                : !rfcValido(rfc) ? 'El RFC no tiene el formato correcto (12 o 13 caracteres).'
                : !folioFiscalValido(folioFiscal) ? 'El folio fiscal debe tener 36 caracteres con guiones (está en la factura).'
                : '';
            // Campo al que va el error (se pinta junto a él); los de listas (persona, turno) van al pie
            g.campo = !montoCent ? 'monto' : g.error.startsWith('Escribe en qué') ? 'descripcion'
                : g.error.startsWith('El RFC') ? 'rfc' : g.error.startsWith('El folio') ? 'folioFiscal' : '';
            if (g.error) return;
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
            s, hoy, resumenMes, personalActivo, abrirGasto, elegirPersona, guardarGasto, confirmarCancelarGasto, editarPersona, guardarPersona, fechaGasto,
            dinero, horaDe, diaDe, CATEGORIAS_GASTO, PAGOS_GASTO, PERIODICIDADES, mesActual: hoy.slice(0, 7),
        };
    },
});
