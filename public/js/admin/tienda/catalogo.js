// Tienda · Catálogo (pos/tienda/catalogo): alta y edición de productos y catálogo de categorías.
// Los productos no se borran, se desactivan. Igual que CatalogoScreen.kt de la app.
import { campoDeError } from '../comun/campos.js';
import { siguientePaso } from '../comun/formulario.js';
import { errorProducto, margenProducto, generarCodigoInterno, esCodigoInterno, barrasEan13, PASOS_PRODUCTO, pasoDeCampo } from './producto-calc.js';
import { crearPagina } from '../comun/marco.js';
import { normalizar } from '../comun/formato.js';
import {
    escucharProductos, crearProducto, guardarProducto, escucharPuntos, escucharCategorias, agregarCategoria, quitarCategoria, migrarExistencias,
    escucharPromociones, guardarPromociones,
} from './datos.js';
import {
    puntosDisponibles, existenciasDe, existenciaTotal, esDeAntes, unirCategorias, categoriaParaGuardar, esCategoriaNueva, usoCategorias,
    limpiarCategoria, CATEGORIAS_BASE,
} from './puntos-calc.js';
import { dinero, parseCentavos, centavosATexto, SIN_CATEGORIA } from './resumen.js';
import { errorPromocion, describirPromocion, promocionDe, MAX_PROMOCIONES, TIPOS_PROMOCION, APLICA_PROMOCION } from './promociones-calc.js';
import { hayCamara, escanearCodigo } from '../comun/lector-camara.js';
import { confirmar } from '../comun/dialogo.js';
import { DIAS_SEMANA } from './resumen.js';
import { buscarEnOpenFoodFacts, codigoValido } from './openfoodfacts.js';

const { reactive, computed, watch } = Vue;

crearPagina({
    seccion: 'tienda', sub: 'catalogo',
    setup({ msj, avisar, alEntrar, usuario }) {
        const s = reactive({
            productos: [], cargandoProductos: true, catalogo: { busqueda: '', inactivos: false, editor: null },
            puntosGuardados: [], categoriasGuardadas: null, categorias: null,
            promociones: [], promos: null,
        });
        let migrando = false;

        alEntrar(() => [
            escucharProductos((lista) => {
                s.productos = lista.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
                s.cargandoProductos = false;
                // Productos de antes de los puntos de venta: su stock pasa al principal (una sola vez)
                if (!migrando && lista.some(esDeAntes)) {
                    migrando = true;
                    migrarExistencias(lista).catch((e) => { migrando = false; avisar('No se pudo pasar el stock al punto principal: ' + msj(e), true); });
                }
            }, (e) => { s.cargandoProductos = false; avisar(msj(e), true); }),
            escucharPuntos((l) => (s.puntosGuardados = l)),
            escucharPromociones((l) => (s.promociones = l)),
            escucharCategorias((l) => (s.categoriasGuardadas = l), (e) => avisar('No se pudieron leer las categorías: ' + msj(e), true)),
        ]);

        /** Catálogo de categorías: las guardadas (o las base) más las que ya usan los productos. */
        const categoriasCatalogo = computed(() => unirCategorias(s.categoriasGuardadas, s.productos));
        const puntos = computed(() => puntosDisponibles(s.puntosGuardados));
        const puntosTodos = computed(() => puntosDisponibles(s.puntosGuardados, true));
        const variosPuntos = computed(() => puntosTodos.value.length > 1);
        /** «Barra 3 · Principal 5» del producto (solo puntos activos o con stock). */
        const stockPorPunto = (p) => {
            const ex = existenciasDe(p);
            return puntosTodos.value.filter(x => x.activo || ex[x.id]).map(x => `${x.nombre} ${ex[x.id] || 0}`).join(' · ');
        };
        /** Categoría con la que se guardará lo escrito y si es nueva (se agrega al catálogo). */
        const categoriaFinal = computed(() => categoriaParaGuardar(categoriasCatalogo.value, s.catalogo.editor?.categoria || ''));
        const categoriaEsNueva = computed(() => !!(s.catalogo.editor?.categoria || '').trim() && esCategoriaNueva(categoriasCatalogo.value, categoriaFinal.value));

        const productosFiltrados = computed(() => {
            const q = normalizar(s.catalogo.busqueda);
            return s.productos.filter(p => (s.catalogo.inactivos || p.activo !== false)
                && (!q || normalizar(p.nombre).includes(q) || (p.codigo || '').includes(q) || normalizar(p.categoria).includes(q)));
        });

        function abrirEditor(p = null) {
            s.catalogo.editor = p
                ? { id: p.id, nombre: p.nombre, codigo: p.codigo || '', categoria: p.categoria || '', precio: centavosATexto(p.precioCent), costo: centavosATexto(p.costoCent), stock: String(p.stock ?? 0), stockMinimo: String(p.stockMinimo ?? 0), activo: p.activo !== false, imagenUrl: p.imagenUrl || '', error: '', enviando: false }
                : { id: null, nombre: '', codigo: '', categoria: '', precio: '', costo: '', stock: '0', stockMinimo: '0', activo: true, imagenUrl: '', error: '', enviando: false, puntoId: puntos.value[0].id };
            Object.assign(s.catalogo.editor, { codigoOriginal: s.catalogo.editor.codigo, buscando: false, avisoOff: '', imagenFallo: false, campo: '', paso: 1 });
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
            if (codigoValido((codigo || '').trim()) && !esCodigoInterno(codigo.trim()) && codigo.trim() !== e.codigoOriginal) espera = setTimeout(buscarOff, 400);
        });
        watch(() => s.catalogo.editor?.imagenUrl, () => { if (s.catalogo.editor) s.catalogo.editor.imagenFallo = false; });

        /** Revisa el formulario y pone el error junto a su campo (comun/campos.js). */
        function revisar(e) {
            e.error = errorProducto(e, { nuevo: !e.id, codigoRepetido: (c) => s.productos.some(p => p.codigo === c && p.id !== e.id) });
            e.campo = campoDeError(e.error, ['nombre', 'precio', 'costo', 'stock', 'stockMinimo', 'codigo', 'imagenUrl']);
            return !e.error;
        }
        /** «Siguiente» (comun/formulario.js): se detiene solo por un error de este paso o de uno anterior. */
        function siguienteEditor() {
            const e = s.catalogo.editor;
            const ok = revisar(e);
            const ir = siguientePaso(e.paso, PASOS_PRODUCTO.length, e.error, e.campo ? pasoDeCampo(e.campo) : 0);
            if (ok || ir > e.paso) { e.error = ''; e.campo = ''; }
            e.paso = ir;
        }
        // Al guardar con error, va al paso de su campo
        watch(() => s.catalogo.editor?.campo, (c) => { if (c) s.catalogo.editor.paso = pasoDeCampo(c); });
        /** «Generar»: pone un código interno nuevo (producto-calc.js ↔ ProductoForm.generarCodigoInterno). */
        function generarCodigo() {
            const e = s.catalogo.editor;
            e.codigo = generarCodigoInterno(s.productos.map(p => p.codigo).filter(Boolean));
            if (e.campo === 'codigo') { e.error = ''; e.campo = ''; }
        }
        // Barras del código para la tarjeta en vivo ('' si no es EAN-13 / UPC-A)
        const barras = computed(() => barrasEan13((s.catalogo.editor?.codigo || '').trim()));
        // Ganancia por pieza mientras se escribe (producto-calc.js ↔ ProductoForm.margen)
        const margen = computed(() => s.catalogo.editor ? margenProducto(s.catalogo.editor.precio, s.catalogo.editor.costo) : null);

        async function guardarEditor() {
            const e = s.catalogo.editor;
            if (!revisar(e)) return;
            // Sin código de barras se le genera uno interno (empieza con 2) para su etiqueta y la caja
            if (!e.codigo.trim()) e.codigo = generarCodigoInterno(s.productos.map(p => p.codigo).filter(Boolean));
            const precioCent = parseCentavos(e.precio), costoCent = e.costo.trim() ? parseCentavos(e.costo) : 0;
            const stock = Number(e.stock), stockMinimo = Number(e.stockMinimo);
            const codigo = e.codigo.trim();
            // La categoría se toma del catálogo si ya existe; si es nueva, queda guardada como disponible
            const categoria = categoriaFinal.value || SIN_CATEGORIA;
            const nueva = esCategoriaNueva(categoriasCatalogo.value, categoria) ? [...(s.categoriasGuardadas == null ? CATEGORIAS_BASE : []), categoria] : null;
            const datos = {
                nombre: e.nombre.trim(), codigo, categoria,
                precioCent, costoCent, stockMinimo, activo: e.activo, imagenUrl: e.imagenUrl.trim(),
            };
            e.enviando = true;
            try {
                if (e.id) await guardarProducto(e.id, datos, nueva);
                else {
                    const punto = puntos.value.find(p => p.id === e.puntoId) || puntos.value[0];
                    await crearProducto({ ...datos, stock }, { id: punto.id, nombre: punto.nombre }, usuario(), nueva);
                }
                avisar(e.id ? 'Producto guardado' : `${datos.nombre} agregado al catálogo`);
                s.catalogo.editor = null;
            } catch (err) { e.error = msj(err); e.enviando = false; }
        }

        // ----- Catálogo de categorías -----
        const uso = computed(() => usoCategorias(s.productos));
        const abrirCategorias = () => (s.categorias = { nueva: '', error: '', enviando: false });
        async function agregarCat() {
            const c = s.categorias, cat = limpiarCategoria(c.nueva);
            c.error = !cat ? 'Escribe el nombre de la categoría.' : !esCategoriaNueva(categoriasCatalogo.value, cat) ? 'Esa categoría ya está en el catálogo.' : '';
            c.campo = campoDeError(c.error, ['nombre']);
            if (c.error) return;
            c.enviando = true;
            try { await agregarCategoria(s.categoriasGuardadas, cat); avisar(`Categoría ${cat} agregada`); c.nueva = ''; }
            catch (e) { c.error = msj(e); }
            finally { c.enviando = false; }
        }
        async function quitarCat(cat) {
            const c = s.categorias;
            if (uso.value(cat) > 0) { c.error = 'No se puede quitar: hay productos con esa categoría.'; c.campo = ''; return; }
            c.enviando = true;
            try { await quitarCategoria(s.categoriasGuardadas, cat); avisar(`Categoría ${cat} quitada`); }
            catch (e) { c.error = msj(e); }
            finally { c.enviando = false; }
        }

        // ----- Promociones (la caja las aplica sola) -----
        const nombreDe = (id) => s.productos.find(p => p.id === id)?.nombre || '';
        const textoPromo = (p) => describirPromocion(p, nombreDe(p.valor));
        /** Lista y, al tocar «Nueva» o una promoción, su formulario ([editor]). */
        const abrirPromociones = () => (s.promos = { editor: null, error: '', campo: '', enviando: false });
        function editarPromocion(p = null) {
            s.promos.error = ''; s.promos.campo = '';
            s.promos.editor = p
                ? { ...p, dias: [...p.dias], lleva: String(p.lleva || 2), paga: String(p.paga || 1), porcentaje: String(p.porcentaje || '') }
                : { id: '', nombre: '', tipo: 'nxm', lleva: '2', paga: '1', porcentaje: '', aplica: 'todo', valor: '', dias: [], activo: true };
        }
        const alternarDia = (d) => { const e = s.promos.editor; e.dias = e.dias.includes(d) ? e.dias.filter(x => x !== d) : [...e.dias, d].sort((a, b) => a - b); };
        async function escribirPromociones(lista, detalle, exito) {
            const f = s.promos;
            f.enviando = true;
            try { await guardarPromociones(lista, detalle, usuario()); avisar(exito); f.editor = null; f.error = ''; }
            catch (e) { f.error = msj(e); f.campo = ''; }
            finally { f.enviando = false; }
        }
        async function guardarPromocion() {
            const f = s.promos, e = f.editor;
            f.error = errorPromocion(e) || (!e.id && s.promociones.length >= MAX_PROMOCIONES ? `Solo caben ${MAX_PROMOCIONES} promociones: quita una que ya no uses.` : '');
            f.campo = campoDeError(f.error, ['nombre', 'lleva', 'paga', 'porcentaje']);
            if (f.error) return;
            const p = promocionDe({ ...e, id: e.id || crypto.randomUUID(), nombre: e.nombre.trim(), valor: e.aplica === 'todo' ? '' : e.valor });
            const lista = e.id ? s.promociones.map(x => (x.id === p.id ? p : x)) : [...s.promociones, p];
            await escribirPromociones(lista, `${e.id ? 'Cambió' : 'Creó'} «${p.nombre}»: ${textoPromo(p)}${p.activo ? '' : ' (apagada)'}`, 'Promoción guardada');
        }
        async function quitarPromocion() {
            const e = s.promos.editor, p = s.promociones.find(x => x.id === e.id);
            if (!p || !await confirmar('La caja deja de aplicarla. Las ventas ya cobradas no cambian.', { titulo: `¿Quitar «${p.nombre}»?`, boton: 'Quitar', peligro: true })) return;
            await escribirPromociones(s.promociones.filter(x => x.id !== p.id), `Quitó «${p.nombre}»: ${textoPromo(p)}`, 'Promoción quitada');
        }

        /** Pone en el editor el código leído con la cámara. */
        async function escanear() {
            const codigo = await escanearCodigo().catch((e) => { avisar(e.message, true); return null; });
            const e = s.catalogo.editor;
            if (codigo && e) { e.codigo = codigo; if (e.campo === 'codigo') { e.error = ''; e.campo = ''; } }
        }

        return {
            hayCamara, escanear, abrirPromociones, editarPromocion, alternarDia, guardarPromocion, quitarPromocion, textoPromo, TIPOS_PROMOCION, APLICA_PROMOCION, DIAS_SEMANA,
            s, categoriasCatalogo, productosFiltrados, abrirEditor, guardarEditor, siguienteEditor, PASOS_PRODUCTO, margen, generarCodigo, barras, esCodigoInterno, buscarOff, codigoValido, dinero, parseCentavos,
            puntos, variosPuntos, stockPorPunto, existenciaTotal, categoriaFinal, categoriaEsNueva, uso, abrirCategorias, agregarCat, quitarCat,
        };
    },
});
