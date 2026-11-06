// Punto de venta · web de administración (public/pos/): estadísticas, ventas, cortes, gastos, catálogo e inventario.
// La caja (cobrar) está en la app Android, sección Caja.
import {
    enEmulador, escucharSesion, entrar, salir, restablecer, escucharProductos, crearProducto, guardarProducto,
    moverInventario, escucharMovimientos, ventasDelDia, cancelarVenta, leerResumenes,
    escucharTurnos, escucharTurnosAbiertos, escucharGastosMes, gastosEntre, registrarGasto, cancelarGasto,
    escucharPersonal, guardarPersonal,
} from './pos-datos.js';
import {
    DIAS_SEMANA, MESES, METODOS, SIN_CATEGORIA, dinero, dineroCorto, parseCentavos, centavosATexto,
    isoDia, deIso, sumarDias, periodo, moverPeriodo, sumarResumenes, variacion, aLista,
    CATEGORIAS_GASTO, PAGOS_GASTO, PERIODICIDADES, resumenGastos,
} from './pos-resumen.js';

const { createApp, reactive, computed, watch, onMounted } = Vue;

const guardado = (k, def) => { try { return localStorage.getItem(k) ?? def; } catch { return def; } };
const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };

const pct = (x) => (x == null ? '' : `${x > 0 ? '+' : ''}${Math.round(x * 100)}%`);
const fechaHora = (v) => {
    const d = v?.fecha?.toDate?.() ?? (v?.fechaLocal ? new Date(v.fechaLocal) : null);
    return d ? d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }) : '';
};
const normalizar = (s) => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

createApp({
    setup() {
        const hoy = isoDia(new Date());
        const s = reactive({
            sesion: 'cargando',         // cargando | login | sinAcceso | ok
            sinAccesoMotivo: '',
            usuario: null,              // { uid, nombre, email }
            login: { email: '', password: '', error: '', enviando: false },
            seccion: guardado('pos-seccion', 'estadisticas'),
            enEmulador,
            aviso: null,

            productos: [],
            cargandoProductos: true,

            stats: { tipo: guardado('pos-periodo', 'dia'), fecha: hoy, cargando: false, docs: [], ant: [], orden: 'unidades', error: '', gastos: null },
            cortes: { lista: [], cargando: true },
            gastos: { mes: hoy.slice(0, 7), lista: null, abiertos: [], personal: [], nuevo: null, cancelar: null, verPersonal: false, persona: null },
            ventas: { dia: hoy, lista: [], ultimo: null, hayMas: false, cargando: false, abierta: null, cancelar: null },
            catalogo: { busqueda: '', inactivos: false, editor: null },
            inventario: { busqueda: '', soloBajo: false, movimientos: [], dialogo: null },
        });
        let quitar = [];
        let avisoTimer = null;

        function avisar(texto, error = false) {
            s.aviso = { texto, error };
            clearTimeout(avisoTimer);
            avisoTimer = setTimeout(() => (s.aviso = null), 4000);
        }
        const msj = (e) => (e?.code === 'permission-denied' ? 'No tienes permiso para hacer esto.' : e?.message || 'Ocurrió un error.');

        // ---------- Sesión ----------

        onMounted(() => {
            escucharSesion((r) => {
                quitar.forEach(f => f()); quitar = [];
                if (!r) { s.sesion = 'login'; s.usuario = null; return; }
                const p = r.perfil;
                if (!p || p.rol !== 'admin' || !p.activo) {
                    s.sesion = 'sinAcceso';
                    s.sinAccesoMotivo = !p ? 'Tu cuenta no tiene un rol asignado.'
                        : !p.activo ? 'Tu cuenta está desactivada.'
                        : p.rol === 'cajero' ? 'Las cuentas de cajero cobran desde la app Android (sección Caja). Esta página es solo para administradores.'
                        : 'Esta página es solo para administradores.';
                    s.usuario = { uid: r.user.uid, email: r.user.email, nombre: p?.nombre || r.user.email };
                    return;
                }
                s.usuario = { uid: r.user.uid, email: r.user.email, nombre: p.nombre || r.user.email.split('@')[0] };
                s.sesion = 'ok';
                iniciarDatos();
            });
        });

        async function hacerLogin() {
            s.login.error = ''; s.login.enviando = true;
            try { await entrar(s.login.email, s.login.password); s.login.password = ''; }
            catch (e) {
                s.login.error = ['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email'].includes(e.code)
                    ? 'Correo o contraseña incorrectos.' : e.code === 'auth/too-many-requests' ? 'Demasiados intentos. Espera unos minutos.' : msj(e);
            } finally { s.login.enviando = false; }
        }
        async function olvide() {
            if (!s.login.email.trim()) { s.login.error = 'Escribe tu correo y vuelve a tocar "Olvidé mi contraseña".'; return; }
            try { await restablecer(s.login.email); avisar('Te enviamos un correo para elegir una contraseña nueva'); }
            catch (e) { s.login.error = msj(e); }
        }

        function iniciarDatos() {
            quitar.push(escucharProductos((lista) => {
                s.productos = lista.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
                s.cargandoProductos = false;
            }, (e) => { s.cargandoProductos = false; avisar(msj(e), true); }));
            quitar.push(escucharMovimientos((m) => (s.inventario.movimientos = m), (e) => avisar(msj(e), true)));
            quitar.push(escucharTurnos((l) => { s.cortes.lista = l; s.cortes.cargando = false; }, (e) => { s.cortes.cargando = false; avisar(msj(e), true); }));
            quitar.push(escucharTurnosAbiertos((l) => (s.gastos.abiertos = l.sort((a, b) => (a.cajeroNombre || '').localeCompare(b.cajeroNombre || '', 'es'))), () => {}));
            quitar.push(escucharPersonal((l) => (s.gastos.personal = l), (e) => avisar(msj(e), true)));
            escucharGastos();
            quitar.push(() => { quitarGastos?.(); quitarGastos = null; });
            cargarStats();
        }

        watch(() => s.seccion, (v) => {
            guardar('pos-seccion', v);
            if (v === 'ventas' && !s.ventas.lista.length) cargarVentas();
        });

        // ---------- Estadísticas ----------

        const per = computed(() => periodo(s.stats.tipo, s.stats.fecha));

        async function cargarStats() {
            if (s.sesion !== 'ok') return;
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
                ...(s.stats.gastos ? [
                    { label: 'Gastos', valor: dinero(s.stats.gastos.totalCent), nota: 'Sueldos, renta, compras…', sinVs: true },
                    { label: 'Ganancia real', valor: dinero(ganancia(a) - s.stats.gastos.totalCent), nota: 'Ventas − costo − gastos', sinVs: true },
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

        // ---------- Ventas ----------

        async function cargarVentas(mas = false) {
            const v = s.ventas;
            v.cargando = true;
            try {
                const r = await ventasDelDia(v.dia, mas ? v.ultimo : null);
                v.lista = mas ? [...v.lista, ...r.ventas] : r.ventas;
                v.ultimo = r.ultimo; v.hayMas = r.hayMas;
            } catch (e) { avisar(msj(e), true); }
            finally { v.cargando = false; }
        }
        watch(() => s.ventas.dia, () => cargarVentas());

        async function confirmarCancelacion() {
            const c = s.ventas.cancelar;
            c.enviando = true;
            try {
                await cancelarVenta(c.venta.id, c.motivo, s.usuario);
                const v = s.ventas.lista.find(x => x.id === c.venta.id);
                if (v) v.estado = 'cancelada';
                s.ventas.cancelar = null;
                avisar(`Venta de ${dinero(c.venta.totalCent)} cancelada; el stock se regresó`);
                cargarStats();
            } catch (e) { c.error = msj(e); }
            finally { if (s.ventas.cancelar) s.ventas.cancelar.enviando = false; }
        }

        // ---------- Cortes de caja ----------

        /** "cuadra" | "sobra" | "falta" | "abierto" según la diferencia del corte. */
        const estadoCorte = (t) => t.estado === 'abierto' ? 'abierto' : !t.diferenciaCent ? 'cuadra' : t.diferenciaCent > 0 ? 'sobra' : 'falta';
        const horaDe = (local) => (local || '').slice(11, 16);
        const diaDe = (local) => {
            const d = local ? new Date(local.slice(0, 10) + 'T12:00') : null;
            return d ? d.toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '') : '';
        };
        const totalesCortes = computed(() => {
            const cerrados = s.cortes.lista.filter(t => t.estado === 'cerrado');
            return {
                cerrados: cerrados.length,
                faltante: cerrados.filter(t => t.diferenciaCent < 0).reduce((x, t) => x + t.diferenciaCent, 0),
                sobrante: cerrados.filter(t => t.diferenciaCent > 0).reduce((x, t) => x + t.diferenciaCent, 0),
            };
        });

        // ---------- Gastos y sueldos ----------

        let quitarGastos = null;
        function escucharGastos() {
            quitarGastos?.();
            s.gastos.lista = null;
            quitarGastos = escucharGastosMes(s.gastos.mes, (l) => (s.gastos.lista = l), (e) => { s.gastos.lista = []; avisar(msj(e), true); });
        }
        watch(() => s.gastos.mes, (m) => { if (s.sesion === 'ok' && m) escucharGastos(); });
        const resumenMes = computed(() => resumenGastos(s.gastos.lista || []));
        const personalActivo = computed(() => s.gastos.personal.filter(p => p.activo !== false));

        function abrirGasto() {
            s.gastos.nuevo = {
                categoria: 'insumos', monto: '', descripcion: '', dia: hoy, pago: 'transferencia',
                turnoId: s.gastos.abiertos.length === 1 ? s.gastos.abiertos[0].id : '', personaId: '', periodo: '', error: '', enviando: false,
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
            g.error = !montoCent ? 'Escribe el monto.'
                : !g.dia || g.dia > hoy ? 'Elige una fecha que no sea futura.'
                : sueldo && !persona ? 'Elige a quién se le paga el sueldo.'
                : !sueldo && !g.descripcion.trim() ? 'Escribe en qué se gastó.'
                : g.pago === 'caja' && !turno ? 'Elige de qué caja (turno abierto) salió el dinero.'
                : '';
            if (g.error) return;
            g.enviando = true;
            try {
                await registrarGasto({
                    dia: g.dia, montoCent, categoria: g.categoria, pago: g.pago, turno, persona, periodo: sueldo ? g.periodo : '',
                    descripcion: g.descripcion.trim() || (sueldo ? `Sueldo ${persona.nombre}` : ''),
                }, s.usuario);
                avisar(`Gasto de ${dinero(montoCent)} registrado`);
                s.gastos.nuevo = null;
                if (g.dia.slice(0, 7) !== s.gastos.mes) s.gastos.mes = g.dia.slice(0, 7);
                cargarStats();
            } catch (e) { g.error = msj(e); g.enviando = false; }
        }
        async function confirmarCancelarGasto() {
            const c = s.gastos.cancelar;
            c.enviando = true;
            try {
                await cancelarGasto(c.gasto.id, c.motivo, s.usuario);
                s.gastos.cancelar = null;
                avisar('Gasto cancelado');
                cargarStats();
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

        // ---------- Catálogo ----------

        const categoriasCatalogo = computed(() =>
            [...new Set(s.productos.map(p => p.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')));

        const productosFiltrados = computed(() => {
            const q = normalizar(s.catalogo.busqueda);
            return s.productos.filter(p => (s.catalogo.inactivos || p.activo !== false)
                && (!q || normalizar(p.nombre).includes(q) || (p.codigo || '').includes(q) || normalizar(p.categoria).includes(q)));
        });

        function abrirEditor(p = null) {
            s.catalogo.editor = p
                ? { id: p.id, nombre: p.nombre, codigo: p.codigo || '', categoria: p.categoria || '', precio: centavosATexto(p.precioCent), costo: centavosATexto(p.costoCent), stock: String(p.stock ?? 0), stockMinimo: String(p.stockMinimo ?? 0), activo: p.activo !== false, error: '', enviando: false }
                : { id: null, nombre: '', codigo: '', categoria: '', precio: '', costo: '', stock: '0', stockMinimo: '0', activo: true, error: '', enviando: false };
        }

        async function guardarEditor() {
            const e = s.catalogo.editor;
            const precioCent = parseCentavos(e.precio), costoCent = e.costo.trim() ? parseCentavos(e.costo) : 0;
            const stock = Number(e.stock), stockMinimo = Number(e.stockMinimo);
            const codigo = e.codigo.trim();
            e.error = !e.nombre.trim() ? 'Escribe el nombre del producto.'
                : precioCent == null ? 'Escribe un precio válido (por ejemplo 25 o 25.50).'
                : costoCent == null ? 'El costo no es válido.'
                : !e.id && (!Number.isInteger(stock) || stock < 0) ? 'El stock inicial debe ser un número entero.'
                : !Number.isInteger(stockMinimo) || stockMinimo < 0 ? 'El stock mínimo debe ser un número entero.'
                : codigo && s.productos.some(p => p.codigo === codigo && p.id !== e.id) ? 'Ya hay otro producto con ese código de barras.'
                : '';
            if (e.error) return;
            const datos = {
                nombre: e.nombre.trim(), codigo, categoria: e.categoria.trim() || SIN_CATEGORIA,
                precioCent, costoCent, stockMinimo, activo: e.activo,
            };
            e.enviando = true;
            try {
                if (e.id) await guardarProducto(e.id, datos);
                else await crearProducto({ ...datos, stock }, s.usuario);
                avisar(e.id ? 'Producto guardado' : `${datos.nombre} agregado al catálogo`);
                s.catalogo.editor = null;
            } catch (err) { e.error = msj(err); e.enviando = false; }
        }

        // ---------- Inventario ----------

        const inventarioFiltrado = computed(() => {
            const q = normalizar(s.inventario.busqueda);
            return s.productos.filter(p => p.activo !== false
                && (!s.inventario.soloBajo || (p.stock || 0) <= (p.stockMinimo || 0))
                && (!q || normalizar(p.nombre).includes(q) || (p.codigo || '').includes(q)));
        });
        const stockBajo = computed(() => s.productos.filter(p => p.activo !== false && (p.stock || 0) <= (p.stockMinimo || 0)).length);
        const valorInventario = computed(() => s.productos.filter(p => p.activo !== false)
            .reduce((t, p) => t + Math.max(0, p.stock || 0) * (p.costoCent || 0), 0));

        const abrirMovimiento = (p, tipo) => (s.inventario.dialogo = { producto: p, tipo, cantidad: tipo === 'ajuste' ? String(p.stock || 0) : '', costo: tipo === 'entrada' ? centavosATexto(p.costoCent) : '', nota: '', error: '', enviando: false });

        async function guardarMovimiento() {
            const d = s.inventario.dialogo;
            const n = Number(d.cantidad);
            const costoCent = d.tipo === 'entrada' && d.costo.trim() ? parseCentavos(d.costo) : null;
            d.error = !Number.isInteger(n) || n < 0 || (d.tipo !== 'ajuste' && n === 0) ? 'Escribe una cantidad entera.'
                : d.tipo === 'entrada' && d.costo.trim() && costoCent == null ? 'El costo no es válido.' : '';
            if (d.error) return;
            d.enviando = true;
            try {
                await moverInventario(d.producto.id, d.tipo, n, d.nota.trim(), s.usuario, costoCent);
                avisar({ entrada: 'Entrada registrada', merma: 'Merma registrada', ajuste: 'Stock ajustado' }[d.tipo]);
                s.inventario.dialogo = null;
            } catch (e) { d.error = msj(e); d.enviando = false; }
        }

        // ---------- Tooltip de las gráficas ----------
        const tip = reactive({ texto: '', x: 0, y: 0, visible: false });
        function mostrarTip(ev) {
            const el = ev.target.closest('[data-tip]');
            if (!el) { tip.visible = false; return; }
            const r = el.getBoundingClientRect();
            tip.texto = el.dataset.tip; tip.x = r.left + r.width / 2; tip.y = r.top; tip.visible = true;
        }
        const ocultarTip = () => (tip.visible = false);

        return {
            s, tip, mostrarTip, ocultarTip, hacerLogin, olvide, salir,
            per, mover, esActual, kpis, serie, calor, productosTop, sinVentas, metodos, categorias, cajeros, actual,
            cargarVentas, confirmarCancelacion, categoriasCatalogo, productosFiltrados, abrirEditor, guardarEditor,
            inventarioFiltrado, stockBajo, valorInventario, abrirMovimiento, guardarMovimiento,
            dinero, pct, fechaHora, METODOS, hoy,
            estadoCorte, horaDe, diaDe, totalesCortes,
            resumenMes, personalActivo, abrirGasto, elegirPersona, guardarGasto, confirmarCancelarGasto, editarPersona, guardarPersona, fechaGasto,
            CATEGORIAS_GASTO, PAGOS_GASTO, PERIODICIDADES, mesActual: hoy.slice(0, 7),
            irAHoy: () => (s.stats.fecha = hoy),
        };
    },
}).mount('#app');
