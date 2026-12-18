// Jugadores · Posibles duplicados (admin/jugadores/duplicados): parejas de jugadores que pueden ser la misma
// persona (mismo nombre, palabras en otro orden, un nombre que completa al otro o una letra cambiada, con
// años de nacimiento compatibles). Sale de resumen/jugadores: no cuesta lecturas extra. Solo admin.
// Tocar un jugador abre su edición para corregir nombre o año; «Unificar» junta las dos fichas en una
// (liga.js unificarJugadores; cálculo en unificar-calc.js, pruebas en scripts/unificar.test.mjs). Espejo de JugadoresDuplicados.kt de la app;
// el cálculo está en duplicados-calc.js (pruebas en scripts/jugadores.test.mjs).
import { crearPagina } from '../comun/marco.js';
import { escucharJugadores, unificarJugadores } from '../comun/liga.js';
import { sumarFichas } from './unificar-calc.js';
import { posiblesDuplicados, FUERZAS } from './duplicados-calc.js';
import { crearEditor } from './editor.js';

const { reactive, computed } = Vue;

crearPagina({
    seccion: 'jugadores',
    sub: 'duplicados',
    setup({ msj, avisar, alEntrar, usuario }) {
        const s = reactive({ lista: [], cargando: true, fuerza: 0, limite: 100, dialogo: null, unir: null });

        alEntrar(() => escucharJugadores((l) => { s.lista = l; s.cargando = false; },
            (e) => { s.cargando = false; avisar('Error al cargar jugadores: ' + msj(e), true); }));

        const parejas = computed(() => posiblesDuplicados(s.lista));
        const cuantas = computed(() => Object.fromEntries([3, 2, 1].map(f => [f, parejas.value.filter(p => p.fuerza === f).length])));
        const filtradas = computed(() => (s.fuerza ? parejas.value.filter(p => p.fuerza === s.fuerza) : parejas.value));
        const visibles = computed(() => filtradas.value.slice(0, s.limite));
        const clase = (f) => ({ 3: 'muy', 2: 'probable', 1: 'revisar' }[f]);

        const { abrir, guardar } = crearEditor({ s, msj, avisar, usuario });

        // Unificar: por omisión se queda la ficha con más partidos (la que más se ha usado)
        const abrirUnir = (p) => (s.unir = { p, queda: p.a.partidos >= p.b.partidos ? p.a.id : p.b.id, enviando: false, error: '' });
        const elegidos = () => { const { a, b } = s.unir.p; return s.unir.queda === a.id ? [a, b] : [b, a]; };
        const resultado = computed(() => (s.unir ? sumarFichas(...elegidos()) : {}));
        async function unificar() {
            const u = s.unir;
            if (!u || u.enviando) return;
            const [queda, quita] = elegidos();
            u.enviando = true; u.error = '';
            try {
                const r = await unificarJugadores(queda.id, quita.id, usuario());
                s.unir = null;
                avisar(`${quita.nombre} quedó unificado en ${queda.nombre}` + (r.torneos ? ` (${r.torneos} ${r.torneos === 1 ? 'torneo actualizado' : 'torneos actualizados'})` : ''));
            } catch (e) {
                u.enviando = false; u.error = msj(e);
            }
        }
        return { s, FUERZAS, parejas, cuantas, filtradas, visibles, clase, abrir, guardar, abrirUnir, resultado, unificar };
    },
});
