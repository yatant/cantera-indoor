// Tienda · Compras (admin/tienda/compras): compras a proveedores (suben el stock), cuentas por pagar y abonos.
import { campoDeError } from '../comun/campos.js';
import { avanzarPaso } from '../comun/formulario.js';
import { crearPagina } from '../comun/marco.js';
import { horaDe, diaDe, normalizar } from '../comun/formato.js';
import {
    escucharProductos, escucharProveedores, escucharComprasMes, escucharComprasPendientes, escucharTurnosAbiertos,
    registrarCompra, abonarCompra, cancelarCompra, pagosDeCompra, cancelarPagoProveedor, escucharPuntos,
} from './datos.js';
import { puntosDisponibles, existencia } from './puntos-calc.js';
import { dinero, isoDia, parseCentavos, centavosATexto } from './resumen.js';
import { leerResumenes } from './datos.js';
import { DIAS_COBERTURA_DEFAULT, mesesPedido, ventasParaPedido, ultimoProveedorPorProducto, pedidoSugerido, totalPedido, esUrgente, cuantosUrgentes } from './pedido-calc.js';
import {
    PAGOS_PROVEEDOR, totalCompra, piezasCompra, saldoCompra, venceSugerido, errorCompra, errorAbono, cuentasPorPagar, resumenCompras,
    PASOS_COMPRA, CAMPOS_COMPRA, pasoDeCampoCompra,
} from './compras-calc.js';

const { reactive, computed, watch } = Vue;

crearPagina({
    seccion: 'tienda', sub: 'compras',
    setup({ msj, avisar, alEntrar, usuario }) {
        const hoy = isoDia(new Date());
        const s = reactive({
            mes: hoy.slice(0, 7), lista: null, pendientes: [], productos: [], proveedores: [], abiertos: [],
            nueva: null, abono: null, detalle: null, cancelar: null, puntosGuardados: [], pedido: null,
        });
        let quitarMes = null, activa = false;

        function escucharMes() {
            quitarMes?.();
            s.lista = null;
            quitarMes = escucharComprasMes(s.mes, (l) => (s.lista = l), (e) => { s.lista = []; avisar(msj(e), true); });
        }
        alEntrar(() => {
            activa = true;
            escucharMes();
            return [
                escucharComprasPendientes((l) => (s.pendientes = l), (e) => avisar(msj(e), true)),
                escucharProductos((l) => (s.productos = l.filter(p => p.activo !== false).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))), (e) => avisar(msj(e), true)),
                escucharProveedores((l) => (s.proveedores = l), (e) => avisar(msj(e), true)),
                escucharTurnosAbiertos((l) => (s.abiertos = l.sort((a, b) => (a.cajeroNombre || '').localeCompare(b.cajeroNombre || '', 'es'))), () => {}),
                escucharPuntos((l) => (s.puntosGuardados = l)),
                () => { activa = false; quitarMes?.(); quitarMes = null; },
            ];
        });
        watch(() => s.mes, (m) => { if (activa && m) escucharMes(); });

        const porPagar = computed(() => cuentasPorPagar(s.pendientes, hoy));
        const resumenMes = computed(() => resumenCompras(s.lista || []));
        const proveedoresActivos = computed(() => s.proveedores.filter(p => p.activo !== false));
        const puntos = computed(() => puntosDisponibles(s.puntosGuardados));
        /** Punto al que entra la nueva compra. */
        const puntoNueva = computed(() => puntos.value.find(p => p.id === s.nueva?.puntoId) || puntos.value[0]);
        /** Stock del producto [id] en el punto de la nueva compra. */
        const stockEn = (id) => existencia(s.productos.find(p => p.id === id), puntoNueva.value.id);
        /** "Ana · Barra cancha · desde 14:05" (el punto solo si el turno lo tiene). */
        const etiquetaTurno = (t) => [t.cajeroNombre, t.puntoNombre, 'desde ' + horaDe(t.aperturaLocal)].filter(Boolean).join(' · ');

        // ----- Nueva compra -----
        function abrirNueva() {
            s.nueva = {
                proveedorId: proveedoresActivos.value.length === 1 ? proveedoresActivos.value[0].id : '',
                folio: '', dia: hoy, nota: '', busqueda: '', renglones: [], credito: false, vence: '', venceTocado: false,
                pago: 'transferencia', turnoId: s.abiertos.length === 1 ? s.abiertos[0].id : '', error: '', campo: '', enviando: false,
                puntoId: puntos.value[0].id, paso: 1,
            };
        }
        const proveedorNueva = computed(() => s.proveedores.find(p => p.id === s.nueva?.proveedorId) || null);
        // La fecha de pago se recalcula con el proveedor y la fecha, mientras el admin no la cambie a mano
        watch(() => [s.nueva?.proveedorId, s.nueva?.dia, s.nueva?.credito], () => {
            const n = s.nueva;
            if (n && n.credito && !n.venceTocado && n.dia) n.vence = venceSugerido(n.dia, proveedorNueva.value?.diasCredito || 0);
        });
        const sugerencias = computed(() => {
            const n = s.nueva, q = normalizar(n?.busqueda);
            if (!q) return [];
            const ya = new Set(n.renglones.map(r => r.productoId));
            return s.productos.filter(p => !ya.has(p.id) && (normalizar(p.nombre).includes(q) || (p.codigo || '') === n.busqueda.trim())).slice(0, 8);
        });
        function agregarProducto(p) {
            const n = s.nueva;
            const r = n.renglones.find(x => x.productoId === p.id);
            if (r) r.cantidad = String((Number(r.cantidad) || 0) + 1);
            else n.renglones.push({ productoId: p.id, nombre: p.nombre, stock: p.stock || 0, costoAntes: p.costoCent || 0, cantidad: '1', costo: centavosATexto(p.costoCent || 0) });
            n.busqueda = '';
        }
        /** Enter en el buscador: un código de barras exacto o la única sugerencia se agregan solos. */
        function enterBusqueda() {
            const n = s.nueva, cod = n.busqueda.trim();
            const exacto = cod && s.productos.find(p => p.codigo && p.codigo === cod);
            if (exacto) agregarProducto(exacto);
            else if (sugerencias.value.length === 1) agregarProducto(sugerencias.value[0]);
            else if (cod && !sugerencias.value.length) avisar('No hay ningún producto con ese nombre o código. Dalo de alta en Catálogo.', true);
        }
        const itemsNueva = computed(() => (s.nueva?.renglones || []).map(r => ({
            productoId: r.productoId, cantidad: Number(r.cantidad), costoCent: parseCentavos(r.costo || '0') ?? NaN,
        })));
        const totalNueva = computed(() => itemsNueva.value.reduce((t, i) => t + (Number.isFinite(i.cantidad * i.costoCent) ? i.cantidad * i.costoCent : 0), 0));
        const costoCambia = (r) => { const c = parseCentavos(r.costo || ''); return c != null && c !== r.costoAntes; };
        const subtotal = (r) => { const c = parseCentavos(r.costo || '0'), n = Number(r.cantidad); return c != null && Number.isFinite(n) ? c * n : 0; };

        function compraDeNueva() {
            const n = s.nueva;
            const turno = !n.credito && n.pago === 'caja' ? s.abiertos.find(t => t.id === n.turnoId) : null;
            return {
                proveedor: proveedorNueva.value, folio: n.folio, nota: n.nota, dia: n.dia, hoy, items: itemsNueva.value, credito: n.credito, vence: n.vence, pago: n.pago, turno,
                punto: { id: puntoNueva.value.id, nombre: puntoNueva.value.nombre },
            };
        }
        const siguienteNueva = () => avanzarPaso(s.nueva, PASOS_COMPRA.length, errorCompra(compraDeNueva()), CAMPOS_COMPRA, pasoDeCampoCompra);
        async function guardarNueva() {
            const n = s.nueva, c = compraDeNueva();
            n.error = errorCompra(c);
            n.campo = campoDeError(n.error, CAMPOS_COMPRA);
            if (n.campo) n.paso = pasoDeCampoCompra(n.campo);
            if (n.error) return;
            n.enviando = true;
            try {
                await registrarCompra(c, usuario());
                avisar(`Compra de ${dinero(totalCompra(c.items))} registrada; el stock ya se actualizó`);
                s.nueva = null;
                if (c.dia.slice(0, 7) !== s.mes) s.mes = c.dia.slice(0, 7);
            } catch (e) { n.error = msj(e); n.enviando = false; }
        }

        // ----- Pedido sugerido -----
        // Lee 2 resúmenes mensuales (mes pasado y este) la primera vez que se abre; lo demás ya está en la pantalla.
        let ventasPedido = null;
        async function abrirPedido() {
            s.pedido = {
                proveedorId: proveedoresActivos.value.length === 1 ? proveedoresActivos.value[0].id : '',
                cobertura: String(DIAS_COBERTURA_DEFAULT), cargando: !ventasPedido, error: '', cambios: {},
            };
            if (ventasPedido) return;
            try {
                const [desde, hasta] = mesesPedido(hoy);
                ventasPedido = ventasParaPedido(await leerResumenes('mensual', desde, hasta), hoy);
            } catch (e) { if (s.pedido) s.pedido.error = msj(e); }
            finally { if (s.pedido) s.pedido.cargando = false; }
        }
        /** Proveedor de la compra más reciente de cada producto (con las compras que ya están cargadas). */
        const ultimoProveedor = computed(() => ultimoProveedorPorProducto([...(s.lista || []), ...s.pendientes]));
        const sugerido = computed(() => {
            const pe = s.pedido;
            if (!pe || pe.cargando || !ventasPedido) return [];
            return pedidoSugerido({
                productos: s.productos, unidades: ventasPedido.unidades, dias: ventasPedido.dias, diasCobertura: Number(pe.cobertura),
                numPuntos: puntos.value.length, ultimoProveedor: ultimoProveedor.value, proveedorId: pe.proveedorId,
            }).map(r => {
                const c = pe.cambios[r.productoId] || {};
                return { ...r, elegido: c.elegido ?? true, cantidadTxt: c.cantidad ?? String(r.cantidad) };
            });
        });
        // Al cambiar los días se recalculan las piezas (se conserva qué está palomeado)
        watch(() => s.pedido?.cobertura, () => {
            if (s.pedido) Object.values(s.pedido.cambios).forEach(c => delete c.cantidad);
        });
        const cambiarPedido = (r, campo, valor) => {
            const c = s.pedido.cambios[r.productoId] || (s.pedido.cambios[r.productoId] = {});
            c[campo] = valor;
        };
        const elegidosPedido = computed(() => sugerido.value.filter(r => r.elegido && Number(r.cantidadTxt) > 0)
            .map(r => ({ ...r, cantidad: Math.floor(Number(r.cantidadTxt)) })));
        const totalSugerido = computed(() => totalPedido(elegidosPedido.value));
        const nombreProveedor = (id) => s.proveedores.find(p => p.id === id)?.nombre || '';
        /** Abre la nueva compra con lo palomeado (y el proveedor elegido). */
        function crearCompraDePedido() {
            const pe = s.pedido, elegidos = elegidosPedido.value;
            if (!elegidos.length) return;
            abrirNueva();
            if (pe.proveedorId) s.nueva.proveedorId = pe.proveedorId;
            s.nueva.renglones = elegidos.map(r => ({
                productoId: r.productoId, nombre: r.nombre, stock: r.stock, costoAntes: r.costoCent,
                cantidad: String(r.cantidad), costo: centavosATexto(r.costoCent),
            }));
            s.pedido = null;
        }

        // ----- Abonos, detalle y cancelaciones -----
        const abrirAbono = (c) => (s.abono = {
            compra: c, monto: centavosATexto(saldoCompra(c)), pago: 'transferencia', turnoId: s.abiertos.length === 1 ? s.abiertos[0].id : '', error: '', campo: '', enviando: false,
        });
        async function guardarAbono() {
            const a = s.abono, m = parseCentavos(a.monto);
            const turno = a.pago === 'caja' ? s.abiertos.find(t => t.id === a.turnoId) : null;
            a.error = errorAbono(a.compra, m, a.pago, turno);
            a.campo = campoDeError(a.error, ['monto', 'turno', 'pago']);
            if (a.error) return;
            a.enviando = true;
            try {
                await abonarCompra(a.compra.id, m, a.pago, turno, hoy, usuario());
                avisar(m === saldoCompra(a.compra) ? `Compra liquidada con ${dinero(m)}` : `Abono de ${dinero(m)} registrado`);
                s.abono = null;
                if (s.detalle?.compra.id === a.compra.id) verDetalle(s.detalle.compra);
            } catch (e) { a.error = msj(e); a.enviando = false; }
        }
        async function verDetalle(c) {
            s.detalle = { compra: c, pagos: null };
            try { const l = await pagosDeCompra(c.id); if (s.detalle?.compra.id === c.id) s.detalle.pagos = l; }
            catch (e) { if (s.detalle) s.detalle.pagos = []; avisar(msj(e), true); }
        }
        // Mantiene el detalle al día cuando la compra cambia (abono, cancelación)
        watch(() => [s.lista, s.pendientes], () => {
            const d = s.detalle; if (!d) return;
            const nueva = (s.lista || []).find(c => c.id === d.compra.id) || s.pendientes.find(c => c.id === d.compra.id);
            if (nueva) d.compra = nueva;
        });
        const pedirCancelar = (tipo, obj) => (s.cancelar = { tipo, obj, motivo: '', error: '', enviando: false });
        async function confirmarCancelar() {
            const c = s.cancelar;
            c.enviando = true;
            try {
                if (c.tipo === 'compra') { await cancelarCompra(c.obj, c.motivo, usuario()); avisar('Compra cancelada; el stock regresó'); s.detalle = null; }
                else { await cancelarPagoProveedor(c.obj, c.motivo, usuario()); avisar('Pago cancelado'); if (s.detalle) verDetalle(s.detalle.compra); }
                s.cancelar = null;
            } catch (e) { c.error = msj(e); c.enviando = false; }
        }

        const fecha = (dia) => diaDe(dia ? dia + 'T12:00' : '');
        const vencimiento = (c) => {
            if (c.estado !== 'pendiente') return null;
            const d = c.dias ?? cuentasPorPagar([c], hoy).compras[0]?.dias ?? 0;
            return d < 0 ? { clase: 'falta', txt: `Vencida hace ${-d} ${-d === 1 ? 'día' : 'días'}` }
                : d === 0 ? { clase: 'falta', txt: 'Vence hoy' }
                : { clase: d <= 7 ? 'aviso' : '', txt: `Vence en ${d} ${d === 1 ? 'día' : 'días'}` };
        };
        const estadoTxt = (c) => c.estado === 'cancelada' ? 'Cancelada' : c.estado === 'pagada' ? 'Pagada' : `Debe ${dinero(saldoCompra(c))}`;

        return {
            s, hoy, mesActual: hoy.slice(0, 7), porPagar, resumenMes, proveedoresActivos, proveedorNueva, sugerencias, itemsNueva, totalNueva,
            abrirNueva, agregarProducto, enterBusqueda, subtotal, costoCambia, guardarNueva, abrirAbono, guardarAbono, verDetalle, pedirCancelar, confirmarCancelar,
            fecha, vencimiento, estadoTxt, saldoCompra, piezasCompra, dinero, horaDe, PAGOS_PROVEEDOR,
            puntos, puntoNueva, stockEn, etiquetaTurno,
            abrirPedido, sugerido, esUrgente, cuantosUrgentes, cambiarPedido, elegidosPedido, totalSugerido, crearCompraDePedido, nombreProveedor,
            siguienteNueva, PASOS_COMPRA, parseCentavos,
        };
    },
});
