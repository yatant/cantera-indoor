// Tienda · Puntos (admin/tienda/puntos): puntos de venta. Cada uno tiene su stock y su caja (el cajero elige el
// punto al abrir su turno); los productos y precios se comparten. Igual que PuntosScreen.kt de la app.
import { campoDeError } from '../comun/campos.js';
import { crearPagina } from '../comun/marco.js';
import { escucharPuntos, guardarPunto, escucharProductos } from './datos.js';
import { dinero } from './resumen.js';
import { PUNTO_PRINCIPAL, puntosDisponibles, existencia, errorPunto, errorDesactivar } from './puntos-calc.js';

const { reactive, computed } = Vue;

crearPagina({
    seccion: 'tienda', sub: 'puntos',
    setup({ msj, avisar, alEntrar }) {
        const s = reactive({ guardados: [], productos: [], cargando: true, editar: null });

        alEntrar(() => [
            escucharPuntos((l) => { s.guardados = l; s.cargando = false; }),
            escucharProductos((l) => (s.productos = l.filter(p => p.activo !== false)), (e) => avisar(msj(e), true)),
        ]);

        const lista = computed(() => puntosDisponibles(s.guardados, true).map(p => ({
            ...p,
            conStock: s.productos.filter(x => existencia(x, p.id) > 0).length,
            valorCent: s.productos.reduce((t, x) => t + Math.max(0, existencia(x, p.id)) * (x.costoCent || 0), 0),
        })));

        const editar = (p = null) => (s.editar = { id: p?.id || null, nombre: p?.nombre || '', activo: p ? p.activo : true, antesActivo: p ? p.activo : true, error: '', enviando: false });
        async function guardar() {
            const e = s.editar;
            e.error = errorPunto(e.nombre, s.guardados, e.id) || (e.id && e.antesActivo && !e.activo ? errorDesactivar(s.guardados, e.id) : '');
            e.campo = campoDeError(e.error, ['nombre']);
            if (e.error) return;
            e.enviando = true;
            try {
                await guardarPunto({ id: e.id, nombre: e.nombre, activo: e.activo });
                avisar(e.id ? 'Punto de venta guardado' : `Punto de venta ${e.nombre.trim()} creado`);
                s.editar = null;
            } catch (err) { e.error = msj(err); e.enviando = false; }
        }

        return { s, lista, editar, guardar, dinero, PUNTO_PRINCIPAL };
    },
});
