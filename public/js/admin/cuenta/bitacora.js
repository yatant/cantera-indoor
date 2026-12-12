// Cuenta · Bitácora (admin/cuenta/bitacora): quién canceló, ajustó, cambió o forzó algo y cuándo. Solo admin.
import { crearPagina } from '../comun/marco.js';
import { diaRelativo } from '../comun/interaccion.js';
import { fechaLarga, normalizar } from '../comun/formato.js';
import { ACCIONES, escucharBitacora } from './datos.js';

const { reactive, computed, watch } = Vue;

crearPagina({
    seccion: 'cuenta', sub: 'bitacora',
    setup({ msj, avisar, alEntrar }) {
        const s = reactive({ lista: [], cargando: true, filtro: '', persona: '', busqueda: '', n: 100 });
        let quitar = null, activa = false;
        const escuchar = () => {
            quitar?.();
            quitar = escucharBitacora(s.n, (l) => { s.lista = l; s.cargando = false; }, (e) => { s.cargando = false; avisar(msj(e), true); });
        };
        alEntrar(() => { activa = true; escuchar(); return () => { activa = false; quitar?.(); }; });
        watch(() => s.n, () => activa && escuchar());

        const presentes = computed(() => Object.keys(ACCIONES).filter(a => s.lista.some(e => e.accion === a)));
        const filtradas = computed(() => {
            const q = normalizar(s.busqueda);
            return s.lista.filter(e => (!s.filtro || e.accion === s.filtro) && (!s.persona || e.nombre === s.persona)
                && (!q || normalizar(e.detalle).includes(q) || normalizar(e.nombre).includes(q)));
        });
        const personas = computed(() => [...new Set(s.lista.map(e => e.nombre).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')));
        // Agrupada por día, con «Hoy» y «Ayer» (igual que la app)
        const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const grupos = computed(() => {
            const hoy = iso(new Date()), res = [];
            for (const e of filtradas.value) {
                const d = e.fecha?.toDate?.() ?? null, dia = d ? iso(d) : '';
                let g = res[res.length - 1];
                if (!g || g.dia !== dia) {
                    const largo = d ? d.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }) : 'Subiendo…';
                    g = { dia, titulo: (d && diaRelativo(dia, hoy)) || largo.charAt(0).toUpperCase() + largo.slice(1), entradas: [] };
                    res.push(g);
                }
                g.entradas.push(e);
            }
            return res;
        });
        const horaDe = (ts) => ts?.toDate?.()?.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }) || 'Subiendo…';
        const etiqueta = (a) => ACCIONES[a] || a;

        return { s, presentes, filtradas, etiqueta, fechaLarga, personas, grupos, horaDe };
    },
});
