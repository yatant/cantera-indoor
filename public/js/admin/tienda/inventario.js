// Tienda · Inventario (pos/tienda/inventario): stock, entradas, mermas, ajustes por conteo y su historial.
import { crearPagina } from '../comun/marco.js';
import { normalizar } from '../comun/formato.js';
import { escucharProductos, moverInventario, escucharMovimientos } from './datos.js';
import { dinero, parseCentavos, centavosATexto } from './resumen.js';

const { reactive, computed } = Vue;

crearPagina({
    seccion: 'tienda', sub: 'inventario',
    setup({ msj, avisar, alEntrar, usuario }) {
        const s = reactive({ productos: [], cargandoProductos: true, inventario: { busqueda: '', soloBajo: false, movimientos: [], dialogo: null } });

        alEntrar(() => [
            escucharProductos((lista) => {
                s.productos = lista.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
                s.cargandoProductos = false;
            }, (e) => { s.cargandoProductos = false; avisar(msj(e), true); }),
            escucharMovimientos((m) => (s.inventario.movimientos = m), (e) => avisar(msj(e), true)),
        ]);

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
                await moverInventario(d.producto.id, d.tipo, n, d.nota.trim(), usuario(), costoCent);
                avisar({ entrada: 'Entrada registrada', merma: 'Merma registrada', ajuste: 'Stock ajustado' }[d.tipo]);
                s.inventario.dialogo = null;
            } catch (e) { d.error = msj(e); d.enviando = false; }
        }

        return { s, inventarioFiltrado, stockBajo, valorInventario, abrirMovimiento, guardarMovimiento, dinero };
    },
});
