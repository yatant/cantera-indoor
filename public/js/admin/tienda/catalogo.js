// Tienda · Catálogo (pos/tienda/catalogo): alta y edición de productos. Los productos no se borran, se desactivan.
import { crearPagina } from '../comun/marco.js';
import { normalizar } from '../comun/formato.js';
import { escucharProductos, crearProducto, guardarProducto } from './datos.js';
import { dinero, parseCentavos, centavosATexto, SIN_CATEGORIA } from './resumen.js';

const { reactive, computed } = Vue;

crearPagina({
    seccion: 'tienda', sub: 'catalogo',
    setup({ msj, avisar, alEntrar, usuario }) {
        const s = reactive({ productos: [], cargandoProductos: true, catalogo: { busqueda: '', inactivos: false, editor: null } });

        alEntrar(() => escucharProductos((lista) => {
            s.productos = lista.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
            s.cargandoProductos = false;
        }, (e) => { s.cargandoProductos = false; avisar(msj(e), true); }));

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
                else await crearProducto({ ...datos, stock }, usuario());
                avisar(e.id ? 'Producto guardado' : `${datos.nombre} agregado al catálogo`);
                s.catalogo.editor = null;
            } catch (err) { e.error = msj(err); e.enviando = false; }
        }

        return { s, categoriasCatalogo, productosFiltrados, abrirEditor, guardarEditor, dinero };
    },
});
