// Tienda · Catálogo (pos/tienda/catalogo): alta y edición de productos. Los productos no se borran, se desactivan.
import { crearPagina } from '../comun/marco.js';
import { normalizar } from '../comun/formato.js';
import { escucharProductos, crearProducto, guardarProducto } from './datos.js';
import { dinero, parseCentavos, centavosATexto, SIN_CATEGORIA } from './resumen.js';
import { buscarEnOpenFoodFacts, codigoValido } from './openfoodfacts.js';

const { reactive, computed, watch } = Vue;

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
                ? { id: p.id, nombre: p.nombre, codigo: p.codigo || '', categoria: p.categoria || '', precio: centavosATexto(p.precioCent), costo: centavosATexto(p.costoCent), stock: String(p.stock ?? 0), stockMinimo: String(p.stockMinimo ?? 0), activo: p.activo !== false, imagenUrl: p.imagenUrl || '', error: '', enviando: false }
                : { id: null, nombre: '', codigo: '', categoria: '', precio: '', costo: '', stock: '0', stockMinimo: '0', activo: true, imagenUrl: '', error: '', enviando: false };
            Object.assign(s.catalogo.editor, { codigoOriginal: s.catalogo.editor.codigo, buscando: false, avisoOff: '', imagenFallo: false });
        }

        // Open Food Facts: llena solo lo que sigue vacío (no pisa lo que el admin ya escribió)
        async function buscarOff() {
            const e = s.catalogo.editor;
            const codigo = e?.codigo.trim();
            if (!codigoValido(codigo)) return;
            e.buscando = true;
            try {
                const off = await buscarEnOpenFoodFacts(codigo);
                if (s.catalogo.editor !== e || e.codigo.trim() !== codigo) return; // se cerró o cambió el código
                if (!off) { e.avisoOff = 'No está en Open Food Facts; llénalo a mano.'; return; }
                if (!e.nombre.trim()) e.nombre = off.nombre;
                if (!e.imagenUrl.trim()) e.imagenUrl = off.imagenUrl;
                if (!e.categoria.trim() && off.categoria) e.categoria = off.categoria;
                e.avisoOff = `Encontrado en Open Food Facts: ${off.nombre}`;
            } catch {
                if (s.catalogo.editor === e) e.avisoOff = 'No se pudo consultar Open Food Facts. Revisa la conexión.';
            } finally { e.buscando = false; }
        }

        // Al escanear o terminar de escribir un código nuevo se busca solo
        let espera = null;
        watch(() => s.catalogo.editor?.codigo, (codigo) => {
            const e = s.catalogo.editor;
            clearTimeout(espera);
            if (!e) return;
            e.avisoOff = '';
            if (codigoValido((codigo || '').trim()) && codigo.trim() !== e.codigoOriginal) espera = setTimeout(buscarOff, 400);
        });
        watch(() => s.catalogo.editor?.imagenUrl, () => { if (s.catalogo.editor) s.catalogo.editor.imagenFallo = false; });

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
                : e.imagenUrl.trim() && !e.imagenUrl.trim().startsWith('https://') ? 'La foto debe ser un enlace que empiece con https://'
                : '';
            if (e.error) return;
            const datos = {
                nombre: e.nombre.trim(), codigo, categoria: e.categoria.trim() || SIN_CATEGORIA,
                precioCent, costoCent, stockMinimo, activo: e.activo, imagenUrl: e.imagenUrl.trim(),
            };
            e.enviando = true;
            try {
                if (e.id) await guardarProducto(e.id, datos);
                else await crearProducto({ ...datos, stock }, usuario());
                avisar(e.id ? 'Producto guardado' : `${datos.nombre} agregado al catálogo`);
                s.catalogo.editor = null;
            } catch (err) { e.error = msj(err); e.enviando = false; }
        }

        return { s, categoriasCatalogo, productosFiltrados, abrirEditor, guardarEditor, buscarOff, codigoValido, dinero };
    },
});
