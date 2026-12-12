// Cuenta · Bitácora (admin/cuenta/bitacora): quién canceló, ajustó, cambió o forzó algo y cuándo. Solo admin.
import { crearPagina } from '../comun/marco.js';
import { diaRelativo } from '../comun/interaccion.js';
import { fechaLarga, normalizar } from '../comun/formato.js';
import { ACCIONES, escucharBitacora, bitacoraAntes } from './datos.js';
import { TAM_PAGINA, unirPaginas, hayMas } from '../comun/paginas.js';

const { reactive, computed } = Vue;

crearPagina({
    seccion: 'cuenta', sub: 'bitacora',
    setup({ msj, avisar, alEntrar }) {
        // La primera página llega en vivo; «Cargar más» pide solo la siguiente con cursor (antes volvía a
        // escuchar 200, 300… y leía otra vez todo). Igual que BitacoraViewModel de la app.
        const s = reactive({ vivas: [], cargadas: [], hayMas: false, cargandoMas: false, cargando: true, filtro: '', persona: '', busqueda: '' });
        alEntrar(() => escucharBitacora(TAM_PAGINA, (l) => {
            s.vivas = l;
            if (!s.cargadas.length) s.hayMas = hayMas(l.length);
            s.cargando = false;
        }, (e) => { s.cargando = false; avisar(msj(e), true); }));
        const lista = computed(() => unirPaginas(s.vivas, s.cargadas));
        async function cargarMas() {
            const ultima = [...lista.value].reverse().find(e => e.fecha);
            if (!ultima || s.cargandoMas) return;
            s.cargandoMas = true;
            try {
                const pagina = await bitacoraAntes(ultima.fecha, TAM_PAGINA);
                s.cargadas = [...lista.value, ...pagina];
                s.hayMas = hayMas(pagina.length);
            } catch (e) { avisar(msj(e), true); } finally { s.cargandoMas = false; }
        }

        const presentes = computed(() => Object.keys(ACCIONES).filter(a => lista.value.some(e => e.accion === a)));
        const filtradas = computed(() => {
            const q = normalizar(s.busqueda);
            return lista.value.filter(e => (!s.filtro || e.accion === s.filtro) && (!s.persona || e.nombre === s.persona)
                && (!q || normalizar(e.detalle).includes(q) || normalizar(e.nombre).includes(q)));
        });
        const personas = computed(() => [...new Set(lista.value.map(e => e.nombre).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')));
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

        return { s, presentes, filtradas, etiqueta, fechaLarga, personas, grupos, horaDe, cargarMas };
    },
});
