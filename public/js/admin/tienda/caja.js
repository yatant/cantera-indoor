// Tienda · Caja (admin/tienda/caja): cobrar con turno abierto, salidas de efectivo y corte de caja.
// Igual que CajaScreen/CajaViewModel de la app. Admin y cajero. Ver POS.md.
import { campoDeError } from '../comun/campos.js';
import { crearPagina } from '../comun/marco.js';
import { confirmar } from '../comun/dialogo.js';
import { vibrar } from '../comun/gestos.js';
import { normalizarNombre } from '../comun/nombres.js';
import {
    escucharProductos, registrarVenta, inicializarVendidos, escucharMiTurno, abrirTurno, escucharSalidas, calcularCorte,
    cerrarTurno, registrarGasto, escucharPuntos, escucharPines, escucharPromociones, DENOMINACIONES,
} from './datos.js';
import { autorizadores, verificarPin, registrarFallo, intentosIniciales, segundosBloqueo, INTENTOS_MAX } from './cortesias-calc.js';
import { calcularCuenta, itemsDeCuenta, errorDescuento } from './promociones-calc.js';
import { productoPorCodigo } from './codigos-calc.js';
import { hayCamara, escanearCodigo } from '../comun/lector-camara.js';
import { PUNTO_PRINCIPAL, puntosDisponibles, nombrePunto, conStockDe } from './puntos-calc.js';
import { dinero, parseCentavos, estadoCobro, METODOS, CATEGORIAS_GASTO, SIN_CATEGORIA } from './resumen.js';
import { columnas, lineasTicket, lineasPrueba, ticketDeVenta } from './ticket-calc.js';
import { leerAjustes, guardarAjustes, imprimirLineas } from './ticket-imprimir.js';

const { reactive, computed, watch } = Vue;
const MAS_VENDIDOS = 20, TODOS = '\u0000todos';
const SOLO_ADMIN = ['sueldos', 'renta'];

crearPagina({
    seccion: 'tienda', sub: 'caja',
    setup({ msj, avisar, alEntrar, usuario }) {
        const s = reactive({ cantidad: null,
            productos: [], cargando: true, carrito: [], busqueda: '', categoria: null, cobrando: false, cobro: null,
            turno: null, cargandoTurno: true, fondo: '', abriendo: false, salidas: [], salida: null, corte: null,
            turnoCent: 0, turnoTickets: 0, puntosGuardados: [], puntoId: null, catalogo: [], pines: [], cortesia: null,
            promociones: [], descuento: null, descuentoDialogo: null,
            impresora: false, ajustesImpresora: leerAjustes(), ultimoTicket: null,
        });
        // Intentos fallidos del PIN en esta pestaña (tras INTENTOS_MAX seguidos se bloquea un minuto)
        let intentosPin = intentosIniciales();
        // Productos de la caja con el stock del punto del turno (los del catálogo se comparten entre puntos)
        const puntoTurno = () => s.turno?.puntoId || PUNTO_PRINCIPAL;
        function aplicarCatalogo() {
            s.productos = s.catalogo.map(p => conStockDe(p, puntoTurno()));
            // Si cambia un precio, el carrito usa el nuevo; si se desactiva un producto, sale del carrito
            const porId = Object.fromEntries(s.productos.map(p => [p.id, p]));
            s.carrito = s.carrito.filter(x => porId[x.producto.id]).map(x => ({ ...x, producto: porId[x.producto.id] }));
        }
        let quitarSalidas = null, vendidosRevisado = false;

        alEntrar((u) => [
            escucharProductos((l) => {
                s.catalogo = l.filter(p => p.activo !== false).map(p => ({ ...p, categoria: p.categoria || SIN_CATEGORIA }))
                    .sort((a, b) => a.nombre.toLowerCase().localeCompare(b.nombre.toLowerCase(), 'es'));
                s.cargando = false;
                aplicarCatalogo();
                if (!vendidosRevisado && u.rol === 'admin' && l.length && l.every(p => p.vendidos == null)) {
                    vendidosRevisado = true; inicializarVendidos(l).catch(() => {});
                }
            }, (e) => { s.cargando = false; avisar(msj(e), true); }),
            escucharMiTurno(u.uid, (t) => {
                const mismo = t?.id === s.turno?.id;
                s.turno = t; s.cargandoTurno = false; s.abriendo = false;
                aplicarCatalogo();
                if (!mismo) { s.turnoCent = 0; s.turnoTickets = 0; quitarSalidas?.(); s.salidas = []; if (t) quitarSalidas = escucharSalidas(t.id, u.uid, (l) => (s.salidas = l)); }
            }, (e) => { s.cargandoTurno = false; avisar(msj(e), true); }),
            escucharPuntos((l) => (s.puntosGuardados = l)),
            escucharPines((l) => (s.pines = l)),
            escucharPromociones((l) => (s.promociones = l)),
            () => quitarSalidas?.(),
        ]);
        const puntos = computed(() => puntosDisponibles(s.puntosGuardados));
        const variosPuntos = computed(() => puntosDisponibles(s.puntosGuardados, true).length > 1);
        const puntoElegido = computed(() => puntos.value.length === 1 ? puntos.value[0] : puntos.value.find(p => p.id === s.puntoId) || null);
        const nombrePuntoTurno = computed(() => s.turno ? (s.turno.puntoNombre || nombrePunto(s.puntosGuardados, puntoTurno())) : '');

        const categorias = computed(() => [...new Set(s.productos.map(p => p.categoria))].sort((a, b) => a.localeCompare(b, 'es')));
        const usaMasVendidos = computed(() => s.productos.length > MAS_VENDIDOS);
        const masVendidos = computed(() => {
            const con = s.productos.filter(p => (p.vendidos || 0) > 0).sort((a, b) => (b.vendidos - a.vendidos) || a.nombre.toLowerCase().localeCompare(b.nombre.toLowerCase()));
            return [...con, ...s.productos.filter(p => !((p.vendidos || 0) > 0))].slice(0, MAS_VENDIDOS);
        });
        const visibles = computed(() => {
            const q = normalizarNombre(s.busqueda), cat = s.categoria;
            if (!q && cat == null) return usaMasVendidos.value ? masVendidos.value : s.productos;
            return s.productos.filter(p => (cat == null || cat === TODOS || p.categoria === cat) && (!q || normalizarNombre(p.nombre).includes(q) || (p.codigo || '').includes(s.busqueda.trim())));
        });
        // Promociones del día y descuento autorizado, por renglón (promociones-calc.js ↔ data/Promociones.kt)
        const cuenta = computed(() => calcularCuenta(s.carrito, s.promociones, new Date().getDay(), s.descuento));
        const total = computed(() => cuenta.value.totalCent);
        // El admin autorizó el descuento para ese ticket: si cambian los productos o las cantidades, se quita
        watch(() => s.carrito.map(x => x.producto.id + ':' + x.cantidad).join(), (ahora) => {
            if (!s.descuento) return;
            s.descuento = null;
            if (ahora) avisar('Cambió el ticket: el descuento se quitó. Vuelve a autorizarlo.', true);
        });
        const unidades = computed(() => s.carrito.reduce((t, x) => t + x.cantidad, 0));
        const salidasCent = computed(() => s.salidas.filter(g => g.estado === 'ok').reduce((t, g) => t + g.montoCent, 0));

        function agregar(p, cuantos = 1) {
            const x = s.carrito.find(y => y.producto.id === p.id);
            if (x) x.cantidad += cuantos; else s.carrito.push({ producto: p, cantidad: cuantos });
            vibrar('toque');
            // Con teclado y mouse el cursor regresa al buscador (para el lector de códigos), como en la app
            if (matchMedia('(pointer: fine)').matches) document.querySelector('.caja-productos input')?.focus({ preventScroll: true });
        }
        function cambiarCantidad(id, n) {
            if (n <= 0) {
                const i = s.carrito.findIndex(x => x.producto.id === id);
                if (i === -1) return;
                const [linea] = s.carrito.splice(i, 1);
                // Quitar se puede deshacer (en la app, el mismo aviso)
                avisar(`${linea.producto.nombre} quitado del ticket`, { deshacer: () => { if (!s.carrito.some(x => x.producto.id === id)) s.carrito.splice(Math.min(i, s.carrito.length), 0, linea); } });
            } else { const x = s.carrito.find(y => y.producto.id === id); if (x) x.cantidad = n; }
        }
        function vaciar() {
            const antes = s.carrito;
            s.carrito = [];
            avisar('Ticket vacío', { deshacer: () => { if (!s.carrito.length) s.carrito = antes; } });
        }
        // Mantener presionado un producto (o clic derecho) pide la cantidad
        let temporizadorLargo = null, largo = false;
        const presionar = (p) => { largo = false; clearTimeout(temporizadorLargo); temporizadorLargo = setTimeout(() => { largo = true; vibrar('toque'); pedirCantidad(p); }, 500); };
        const soltar = () => clearTimeout(temporizadorLargo);
        const tocarProducto = (p) => { if (largo) { largo = false; return; } agregar(p); };
        const pedirCantidad = (p) => { s.cantidad = { p, n: String(s.carrito.find(x => x.producto.id === p.id)?.cantidad || 1) }; };
        function aceptarCantidad() {
            const n = Math.floor(Number(s.cantidad.n));
            if (!Number.isFinite(n) || n < 0 || n > 999) { avisar('Escribe una cantidad de 0 a 999.', true); return; }
            const x = s.carrito.find(y => y.producto.id === s.cantidad.p.id);
            if (x) cambiarCantidad(x.producto.id, n); else if (n > 0) agregar(s.cantidad.p, n);
            s.cantidad = null;
        }
        /** Billetes con los que probablemente paga (igual que billetesSugeridos en CajaScreen.kt). */
        const billetes = computed(() => [5000, 10000, 20000, 50000].map(b => Math.ceil(total.value / b) * b)
            .filter((b, i, l) => b > total.value && l.indexOf(b) === i).sort((a, b) => a - b).slice(0, 4));
        /** Enter en el buscador: un lector de código de barras (USB o Bluetooth) escribe el código y manda Enter. */
        function enter() {
            const codigo = s.busqueda.trim(); if (!codigo) return;
            const p = productoPorCodigo(s.productos, codigo) || (visibles.value.length === 1 ? visibles.value[0] : null);
            if (!p) { avisar(/^\d+$/.test(codigo) ? `No hay ningún producto con el código ${codigo}` : 'Elige el producto de la lista', true); return; }
            agregar(p); s.busqueda = '';
        }

        /** Lee un código con la cámara y lo trata igual que un lector: busca el producto y lo agrega. */
        async function escanear() {
            const codigo = await escanearCodigo().catch((e) => { avisar(e.message, true); return null; });
            if (codigo) { s.busqueda = codigo; enter(); }
        }

        // ----- Cobrar -----
        const abrirCobro = () => { if (s.carrito.length) s.cobro = { metodo: 'efectivo', pagoCon: '', error: '' }; };
        const cambio = computed(() => { const p = parseCentavos(s.cobro?.pagoCon || ''); return p != null ? p - total.value : null; });
        // Total · Recibido · Cambio/Falta y el error junto a «Pagó con» (espejo de estadoCobro en Pos.kt)
        const estado = computed(() => estadoCobro(total.value, s.cobro?.pagoCon));
        async function cobrar() {
            const c = s.cobro, pagoConCent = c.metodo === 'efectivo' && c.pagoCon.trim() ? parseCentavos(c.pagoCon) : null;
            if (!s.turno) { c.error = 'Abre tu turno antes de cobrar.'; return; }
            if (c.metodo === 'efectivo' && c.pagoCon.trim() && pagoConCent == null) { c.error = 'El pago no es válido.'; return; }
            if (pagoConCent != null && pagoConCent < total.value) { c.error = 'El pago es menor que el total.'; return; }
            s.cobrando = true;
            try {
                const items = itemsDeCuenta(cuenta.value);
                const productos = Object.fromEntries(s.carrito.map(x => [x.producto.id, x.producto]));
                const punto = { id: puntoTurno(), nombre: nombrePuntoTurno.value };
                const v = await registrarVenta({
                    items, metodo: c.metodo, pagoConCent, turnoId: s.turno.id, punto, productos,
                    descuento: s.descuento ? { ...s.descuento, cent: cuenta.value.manualCent } : null,
                }, usuario(),
                    (e) => avisar('Una venta guardada sin conexión fue rechazada: ' + msj(e), true));
                s.descuento = null; s.carrito = []; s.cobro = null; s.turnoCent += v.totalCent; s.turnoTickets++;
                s.ultimoTicket = ticketDeVenta(v, variosPuntos.value ? nombrePuntoTurno.value : '');
                if (s.ajustesImpresora.alCobrar) imprimirTicket(s.ultimoTicket);
                const cambioTxt = v.cambioCent > 0 ? ' · Cambio ' + dinero(v.cambioCent) : '';
                const ticket = s.ultimoTicket;
                vibrar('ok');
                // «Imprimir» en el aviso: si la impresora falló o no se imprime al cobrar, no hay que buscar la venta
                avisar(v.confirmada ? `Venta de ${dinero(v.totalCent)} registrada${cambioTxt}` : `Venta de ${dinero(v.totalCent)} guardada sin conexión; se subirá sola${cambioTxt}`,
                    { deshacer: () => imprimirTicket(ticket), accion: s.ajustesImpresora.alCobrar ? 'Reimprimir' : 'Imprimir' });
            } catch (e) { c.error = 'No se pudo registrar la venta: ' + msj(e); }
            finally { s.cobrando = false; }
        }

        // ----- Ticket: la impresora del sistema (USB con su driver). La app imprime los mismos renglones por Bluetooth. -----
        const imprimirTicket = (t) => imprimirLineas(lineasTicket(t, columnas(s.ajustesImpresora.anchoMm)), s.ajustesImpresora.anchoMm);
        const imprimirPrueba = () => { const h = new Date(); h.setMinutes(h.getMinutes() - h.getTimezoneOffset()); imprimirLineas(lineasPrueba(columnas(s.ajustesImpresora.anchoMm), h.toISOString().slice(0, 19)), s.ajustesImpresora.anchoMm); };
        watch(() => ({ ...s.ajustesImpresora }), guardarAjustes);

        // ----- Cortesía: sale sin cobrarse con el PIN de un admin (ver POS.md → «Cortesías») -----
        const admins = computed(() => autorizadores(s.pines));
        const costoCarrito = computed(() => s.carrito.reduce((t, x) => t + (x.producto.costoCent || 0) * x.cantidad, 0));
        function abrirCortesia() {
            if (!s.carrito.length) return;
            s.cortesia = { autorizoId: admins.value.length === 1 ? admins.value[0].id : null, pin: '', motivo: '', error: '', enviando: false };
        }
        /** Revisa el PIN del formulario [c] (cortesía o descuento). Regresa el admin, o null con el error puesto en [c]. */
        async function autorizar(c) {
            const espera = segundosBloqueo(intentosPin, Date.now());
            if (espera) { c.error = `Demasiados intentos. Espera ${espera} s.`; return null; }
            const admin = admins.value.find(a => a.id === c.autorizoId);
            if (!admin) { c.error = 'Elige quién autoriza.'; return null; }
            if (!c.pin) { c.error = 'Escribe el PIN.'; c.campo = 'pin'; return null; }
            if (!(await verificarPin(c.pin, admin))) {
                intentosPin = registrarFallo(intentosPin, Date.now());
                const bloqueo = segundosBloqueo(intentosPin, Date.now());
                c.error = bloqueo ? `PIN incorrecto. Espera ${bloqueo} s para volver a intentar.` : `PIN incorrecto. Te quedan ${INTENTOS_MAX - intentosPin.fallos} intentos.`;
                c.campo = campoDeError(c.error, ['pin']);
                c.pin = '';
                return null;
            }
            intentosPin = intentosIniciales();
            return admin;
        }
        async function darCortesia() {
            const c = s.cortesia;
            c.campo = ''; c.error = '';
            if (!s.turno) { c.error = 'Abre tu turno antes de dar una cortesía.'; return; }
            c.enviando = true;
            try {
                const admin = await autorizar(c);
                if (!admin) return;
                // La cortesía va a precio de lista: las promociones no cuentan en lo que se regala
                const items = itemsDeCuenta(calcularCuenta(s.carrito, [], 0));
                const productos = Object.fromEntries(s.carrito.map(x => [x.producto.id, x.producto]));
                const punto = { id: puntoTurno(), nombre: nombrePuntoTurno.value };
                const v = await registrarVenta({ items, turnoId: s.turno.id, punto, productos, cortesia: { autorizoId: admin.id, autorizoNombre: admin.nombre, motivo: c.motivo } }, usuario(),
                    (e) => avisar('Una cortesía guardada sin conexión fue rechazada: ' + msj(e), true));
                s.descuento = null; s.carrito = []; s.cortesia = null;
                const txt = `Cortesía registrada: ${v.unidades} piezas (costo ${dinero(v.costoCent)}), autorizó ${admin.nombre}`;
                avisar(v.confirmada ? txt : `${txt} · guardada sin conexión; se subirá sola`);
            } catch (e) { c.error = 'No se pudo registrar la cortesía: ' + msj(e); }
            finally { if (s.cortesia) s.cortesia.enviando = false; }
        }

        // ----- Descuento al ticket con el PIN de un admin (ver POS.md → «Promociones y descuentos») -----
        function abrirDescuento() {
            if (!s.carrito.length) return;
            s.descuentoDialogo = { tipo: 'porcentaje', valor: '', autorizoId: admins.value.length === 1 ? admins.value[0].id : null, pin: '', motivo: '', error: '', campo: '', enviando: false };
        }
        const baseDescuento = computed(() => cuenta.value.subtotalCent - cuenta.value.promosCent);
        const valorDescuento = (d) => (d.tipo === 'monto' ? parseCentavos(d.valor) : /^\d{1,3}$/.test(d.valor.trim()) ? Number(d.valor) : null);
        /** Total que quedaría con lo escrito en el diálogo; null si aún no es válido. */
        const previaDescuento = computed(() => {
            const d = s.descuentoDialogo;
            if (!d || errorDescuento(d.tipo, valorDescuento(d), baseDescuento.value)) return null;
            return calcularCuenta(s.carrito, s.promociones, new Date().getDay(), { tipo: d.tipo, valor: valorDescuento(d) });
        });
        async function aplicarDescuento() {
            const d = s.descuentoDialogo, valor = valorDescuento(d);
            d.error = errorDescuento(d.tipo, valor, baseDescuento.value);
            d.campo = campoDeError(d.error, ['valor']);
            if (d.error) return;
            d.enviando = true;
            try {
                const admin = await autorizar(d);
                if (!admin) return;
                s.descuento = { tipo: d.tipo, valor, autorizoId: admin.id, autorizoNombre: admin.nombre, motivo: d.motivo.trim() };
                s.descuentoDialogo = null;
                avisar(`Descuento de ${dinero(cuenta.value.manualCent)} aplicado, autorizó ${admin.nombre}`);
            } catch (e) { d.error = 'No se pudo revisar el PIN: ' + msj(e); }
            finally { d.enviando = false; }
        }
        const quitarDescuento = () => { s.descuento = null; };

        // ----- Turno, salidas y corte -----
        async function abrir() {
            const f = parseCentavos(s.fondo || '0');
            if (f == null) { avisar('Escribe el fondo inicial (por ejemplo 500).', true); return; }
            const punto = puntoElegido.value;
            if (!punto) { avisar('Elige en qué punto de venta estás.', true); return; }
            s.abriendo = true;
            try {
                const ok = await abrirTurno(usuario(), f, { id: punto.id, nombre: punto.nombre }, (e) => avisar('El turno abierto sin conexión fue rechazado: ' + msj(e), true));
                avisar(`Turno abierto${puntos.value.length > 1 ? ' en ' + punto.nombre : ''} con ${dinero(f)} de fondo${ok ? '' : ' (sin conexión; se subirá solo)'}`); s.fondo = '';
            }
            catch (e) { s.abriendo = false; avisar('No se pudo abrir el turno: ' + msj(e), true); }
        }
        const categoriasSalida = Object.entries(CATEGORIAS_GASTO).filter(([k]) => !SOLO_ADMIN.includes(k));
        const abrirSalida = () => (s.salida = { monto: '', categoria: 'insumos', descripcion: '', error: '', campo: '', enviando: false });
        async function guardarSalida() {
            const d = s.salida, m = parseCentavos(d.monto);
            d.error = !m ? 'Escribe el monto.' : !d.descripcion.trim() ? 'Escribe en qué se gastó.' : '';
            d.campo = campoDeError(d.error, ['monto', 'descripcion']);
            if (d.error) return;
            d.enviando = true;
            try {
                const hoy = new Date(), dia = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
                const ok = await registrarGasto({ dia, montoCent: m, categoria: d.categoria, descripcion: d.descripcion, pago: 'caja', turno: { id: s.turno.id, cajeroId: usuario().uid } }, usuario(),
                    (e) => avisar('Una salida guardada sin conexión fue rechazada: ' + msj(e), true));
                avisar(`Salida de ${dinero(m)} ${ok ? 'registrada' : 'guardada sin conexión'}; se restará en el corte`); s.salida = null;
            } catch (e) { d.error = 'No se pudo registrar la salida: ' + msj(e); d.enviando = false; }
        }
        // Las ventas y pagos del turno se leen mientras el cajero cuenta. Si no se pueden leer, el paso del
        // resultado lo dice y deja reintentar sin perder el conteo (igual que CajaTurno.kt en la app).
        function prepararCorte() {
            s.corte = { leyendo: false, errorLectura: '', datos: null, paso: 'contar', conteo: Object.fromEntries(DENOMINACIONES.map(d => [d, ''])), total: '', porPiezas: true, nota: '', enviando: false };
            leerCorte();
        }
        async function leerCorte() {
            const c = s.corte; if (!c || c.leyendo) return;
            c.leyendo = true; c.errorLectura = '';
            try { c.datos = await calcularCorte(s.turno, usuario().uid); }
            catch (e) { c.errorLectura = 'No se pudieron leer las ventas o pagos del turno: ' + msj(e); }
            finally { c.leyendo = false; }
        }
        const contado = computed(() => {
            const c = s.corte; if (!c) return null;
            if (c.porPiezas) return DENOMINACIONES.reduce((t, d) => t + d * Math.max(0, Number(c.conteo[d]) || 0), 0);
            return parseCentavos(c.total || '');
        });
        // Conteo por billetes y monedas con botones + y − (sin teclado)
        const piezasDe = (d) => Math.max(0, Number(s.corte?.conteo[d]) || 0);
        const sumarPieza = (d, n) => { s.corte.conteo[d] = String(Math.max(0, piezasDe(d) + n)); };
        const verResultado = () => { if (contado.value == null) { avisar('Escribe lo que contaste.', true); return; } s.corte.paso = 'resultado'; };
        async function cerrar() {
            const c = s.corte;
            // Si no cuadra, se confirma antes de cerrar (igual que CajaTurno.kt)
            const difAntes = contado.value - c.datos.esperadoEfectivoCent;
            if (difAntes !== 0 && !await confirmar(`${difAntes > 0 ? 'Sobran' : 'Faltan'} ${dinero(Math.abs(difAntes))}. Puedes volver a contar o cerrar así; queda registrado en el corte.`, { titulo: '¿Cerrar el turno sin cuadrar?', boton: 'Cerrar así' })) return;
            if (s.corte !== c) return;
            c.enviando = true;
            const conteo = c.porPiezas ? Object.fromEntries(DENOMINACIONES.map(d => [d, Math.max(0, Number(c.conteo[d]) || 0)])) : {};
            try {
                await cerrarTurno(s.turno, c.datos, contado.value, conteo, c.nota, usuario());
                const dif = contado.value - c.datos.esperadoEfectivoCent;
                avisar(dif === 0 ? 'Turno cerrado. La caja cuadra.' : dif > 0 ? `Turno cerrado. Sobran ${dinero(dif)}.` : `Turno cerrado. Faltan ${dinero(-dif)}.`);
                s.corte = null;
            } catch (e) { c.enviando = false; avisar('No se pudo cerrar el turno: ' + msj(e), true); }
        }
        const horaDe = (l) => (l || '').slice(11, 16);
        const denom = (d) => (d >= 2000 ? `$${d / 100}` : d >= 100 ? `$${d / 100}` : `${d}¢`);

        return {
            s, TODOS, METODOS, categorias, usaMasVendidos, visibles, total, unidades, salidasCent, agregar, cambiarCantidad, enter,
            vaciar, presionar, soltar, tocarProducto, pedirCantidad, aceptarCantidad, billetes,
            abrirCobro, cambio, estado, cobrar, abrir, categoriasSalida, abrirSalida, guardarSalida, prepararCorte, leerCorte, contado, piezasDe, sumarPieza, verResultado, cerrar,
            DENOMINACIONES, denom, dinero, horaDe, esAdmin: () => usuario()?.rol === 'admin',
            puntos, variosPuntos, puntoElegido, nombrePuntoTurno, admins, costoCarrito, abrirCortesia, darCortesia,
            cuenta, hayCamara, escanear, abrirDescuento, aplicarDescuento, quitarDescuento, previaDescuento, baseDescuento,
            imprimirTicket, imprimirPrueba, parseCentavos, CATEGORIAS_GASTO,
        };
    },
});
