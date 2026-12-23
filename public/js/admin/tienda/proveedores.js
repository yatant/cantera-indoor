// Tienda · Proveedores (admin/tienda/proveedores): alta y edición de proveedores, con lo que se les debe.
import { campoDeError } from '../comun/campos.js';
import { avanzarPaso } from '../comun/formulario.js';
import { crearPagina } from '../comun/marco.js';
import { normalizar } from '../comun/formato.js';
import { escucharProveedores, guardarProveedor, escucharComprasPendientes } from './datos.js';
import { dinero, isoDia } from './resumen.js';
import { cuentasPorPagar, errorProveedor, PASOS_PROVEEDOR } from './compras-calc.js';

const { reactive, computed } = Vue;

crearPagina({
    seccion: 'tienda', sub: 'proveedores',
    setup({ msj, avisar, alEntrar }) {
        const hoy = isoDia(new Date());
        const s = reactive({ lista: null, pendientes: [], busqueda: '', verInactivos: false, editar: null });

        alEntrar(() => [
            escucharProveedores((l) => (s.lista = l), (e) => { s.lista = []; avisar(msj(e), true); }),
            escucharComprasPendientes((l) => (s.pendientes = l), (e) => avisar(msj(e), true)),
        ]);

        const saldos = computed(() => Object.fromEntries(cuentasPorPagar(s.pendientes, hoy).porProveedor.map(p => [p.proveedorId, p])));
        const filtrados = computed(() => {
            const q = normalizar(s.busqueda);
            return (s.lista || []).filter(p => (s.verInactivos || p.activo !== false)
                && (!q || normalizar(p.nombre).includes(q) || normalizar(p.contacto).includes(q) || (p.rfc || '').toLowerCase().includes(q)));
        });

        function editar(p = null) {
            s.editar = {
                id: p?.id || null, nombre: p?.nombre || '', rfc: p?.rfc || '', contacto: p?.contacto || '', telefono: p?.telefono || '',
                diasCredito: p?.diasCredito ? String(p.diasCredito) : '', nota: p?.nota || '', activo: p ? p.activo !== false : true, error: '', campo: '', enviando: false, paso: 1,
            };
        }
        const CAMPOS = ['nombre', 'rfc', 'diasCredito'];
        const revisar = (e) => errorProveedor(e.nombre, e.rfc, e.diasCredito);
        function siguiente() { avanzarPaso(s.editar, PASOS_PROVEEDOR.length, revisar(s.editar), CAMPOS); }
        async function guardar() {
            const e = s.editar;
            const rfc = e.rfc.trim().toUpperCase(), dias = e.diasCredito.trim() ? Number(e.diasCredito) : 0;
            e.error = revisar(e);
            e.campo = campoDeError(e.error, CAMPOS);
            if (e.campo) e.paso = 1;
            if (e.error) return;
            e.enviando = true;
            try {
                await guardarProveedor({
                    id: e.id, nombre: e.nombre.trim(), rfc, contacto: e.contacto.trim(), telefono: e.telefono.trim(),
                    diasCredito: dias, nota: e.nota.trim(), activo: e.activo,
                });
                avisar(e.id ? 'Proveedor guardado' : `${e.nombre.trim()} agregado`);
                s.editar = null;
            } catch (err) { e.error = msj(err); e.enviando = false; }
        }

        return { s, saldos, filtrados, editar, guardar, siguiente, PASOS_PROVEEDOR, dinero };
    },
});
