// Tienda · Inventario (pos/tienda/inventario): stock de cada punto de venta, entradas, mermas, ajustes por conteo,
// traspasos entre puntos y su historial. Igual que InventarioScreen.kt de la app.
import { campoDeError } from '../comun/campos.js';
import { crearPagina, guardado, guardar } from '../comun/marco.js';
import { normalizar } from '../comun/formato.js';
import { escucharProductos, moverInventario, escucharMovimientos, escucharPuntos, traspasar, migrarExistencias } from './datos.js';
import { dinero, parseCentavos, centavosATexto } from './resumen.js';
import { puntosDisponibles, conStockDe, existencia, existenciaTotal, errorTraspaso, esDeAntes, stockBajo as bajo, deltaMovimiento } from './puntos-calc.js';

const { reactive, computed, watch } = Vue;
const TIPOS = { entrada: 'Entrada', merma: 'Merma', ajuste: 'Ajuste', inicial: 'Inicial', compra_cancelada: 'Compra cancelada', traspaso_salida: 'Traspaso (sale)', traspaso_entrada: 'Traspaso (entra)' };

crearPagina({
    seccion: 'tienda', sub: 'inventario',
    setup({ msj, avisar, alEntrar, usuario }) {
        const s = reactive({
            productos: [], cargandoProductos: true, puntosGuardados: [], puntoId: guardado('inventario.punto', 'principal'),
            inventario: { busqueda: '', soloBajo: false, movimientos: [], dialogo: null, traspaso: null },
        });
        let migrando = false;

        alEntrar(() => [
            escucharProductos((lista) => {
                s.productos = lista.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
                s.cargandoProductos = false;
                if (!migrando && lista.some(esDeAntes)) {
                    migrando = true;
                    migrarExistencias(lista).catch((e) => { migrando = false; avisar('No se pudo pasar el stock al punto principal: ' + msj(e), true); });
                }
            }, (e) => { s.cargandoProductos = false; avisar(msj(e), true); }),
            escucharMovimientos((m) => (s.inventario.movimientos = m), (e) => avisar(msj(e), true)),
            escucharPuntos((l) => (s.puntosGuardados = l)),
        ]);
        watch(() => s.puntoId, (id) => guardar('inventario.punto', id));

        const puntos = computed(() => puntosDisponibles(s.puntosGuardados));
        const variosPuntos = computed(() => puntosDisponibles(s.puntosGuardados, true).length > 1);
        /** Punto cuyo stock se ve (si el guardado ya no está activo, el primero). */
        const punto = computed(() => puntos.value.find(p => p.id === s.puntoId) || puntos.value[0]);
        /** Productos activos con el stock del punto elegido. */
        const enPunto = computed(() => s.productos.filter(p => p.activo !== false).map(p => conStockDe(p, punto.value.id)));

        const inventarioFiltrado = computed(() => {
            const q = normalizar(s.inventario.busqueda);
            // Los de stock bajo van primero (lo que hay que surtir se ve sin buscar); igual en la app
            return enPunto.value.filter(p => (!s.inventario.soloBajo || bajo(p))
                && (!q || normalizar(p.nombre).includes(q) || (p.codigo || '').includes(q)))
                .sort((a, b) => Number(bajo(b)) - Number(bajo(a)));
        });
        const stockBajo = computed(() => enPunto.value.filter(bajo).length);
        const valorInventario = computed(() => enPunto.value.reduce((t, p) => t + Math.max(0, p.stock || 0) * (p.costoCent || 0), 0));

        const abrirMovimiento = (p, tipo) => (s.inventario.dialogo = { producto: p, tipo, cantidad: tipo === 'ajuste' ? String(p.stock || 0) : '', costo: tipo === 'entrada' ? centavosATexto(p.costoCent) : '', nota: '', error: '', campo: '', enviando: false });

        /** Vista previa del movimiento: stock antes y después (null si la cantidad aún no es válida). */
        const previaMovimiento = computed(() => {
            const d = s.inventario.dialogo;
            if (!d) return null;
            const antes = d.producto.stock ?? 0, n = Number(d.cantidad);
            const valida = d.cantidad.trim() !== '' && Number.isInteger(n) && n >= 0;
            const despues = valida ? antes + deltaMovimiento(d.tipo, n, antes) : null;
            const costoCent = d.tipo === 'entrada' ? (d.costo.trim() ? parseCentavos(d.costo) : d.producto.costoCent || 0) : null;
            return { antes, despues, totalCent: valida && costoCent != null && d.tipo === 'entrada' ? costoCent * n : null, costoCent };
        });
        /** Vista previa del traspaso: cómo quedan los dos puntos. */
        const previaTraspaso = computed(() => {
            const t = s.inventario.traspaso;
            if (!t) return null;
            const actual = s.productos.find(p => p.id === t.producto.id) || t.producto;
            const origen = puntos.value.find(x => x.id === t.origen), destino = puntos.value.find(x => x.id === t.destino);
            const n = Number(t.cantidad), valida = t.cantidad.trim() !== '' && Number.isInteger(n) && n > 0;
            const enOrigen = existencia(actual, t.origen), enDestino = existencia(actual, t.destino);
            return { origen, destino, n: valida ? n : null, enOrigen, enDestino, queda: valida ? enOrigen - n : enOrigen, llega: valida ? enDestino + n : enDestino };
        });

        async function guardarMovimiento() {
            const d = s.inventario.dialogo;
            const n = Number(d.cantidad);
            const costoCent = d.tipo === 'entrada' && d.costo.trim() ? parseCentavos(d.costo) : null;
            d.error = !Number.isInteger(n) || n < 0 || (d.tipo !== 'ajuste' && n === 0) ? 'Escribe una cantidad entera.'
                : d.tipo === 'entrada' && d.costo.trim() && costoCent == null ? 'El costo no es válido.' : '';
            d.campo = campoDeError(d.error, ['cantidad', 'costo']);
            if (d.error) return;
            d.enviando = true;
            try {
                await moverInventario(d.producto.id, { id: punto.value.id, nombre: punto.value.nombre }, d.tipo, n, d.nota.trim(), usuario(), costoCent);
                avisar({ entrada: 'Entrada registrada', merma: 'Merma registrada', ajuste: 'Stock ajustado' }[d.tipo]);
                s.inventario.dialogo = null;
            } catch (e) { d.error = msj(e); d.enviando = false; }
        }

        // ----- Traspaso entre puntos -----
        const abrirTraspaso = (p) => (s.inventario.traspaso = {
            producto: p, origen: punto.value.id, destino: puntos.value.find(x => x.id !== punto.value.id)?.id || '', cantidad: '', nota: '', error: '', enviando: false,
        });
        async function guardarTraspaso() {
            const t = s.inventario.traspaso;
            const origen = puntos.value.find(x => x.id === t.origen), destino = puntos.value.find(x => x.id === t.destino);
            const actual = s.productos.find(p => p.id === t.producto.id) || t.producto;
            const cantidad = Number(t.cantidad);
            t.error = errorTraspaso({ origen: origen?.id, destino: destino?.id, cantidad, disponible: existencia(actual, origen?.id), nombreOrigen: origen?.nombre });
            t.campo = campoDeError(t.error, ['cantidad']);
            if (t.error) return;
            t.enviando = true;
            try {
                await traspasar(t.producto.id, { id: origen.id, nombre: origen.nombre }, { id: destino.id, nombre: destino.nombre }, cantidad, t.nota, usuario());
                avisar(`Traspaso de ${cantidad} a ${destino.nombre} registrado`);
                s.inventario.traspaso = null;
            } catch (e) { t.error = msj(e); t.enviando = false; }
        }

        return {
            s, inventarioFiltrado, stockBajo, valorInventario, abrirMovimiento, guardarMovimiento, dinero, bajo, TIPOS,
            puntos, variosPuntos, punto, existencia, existenciaTotal, abrirTraspaso, guardarTraspaso, previaMovimiento, previaTraspaso,
        };
    },
});
