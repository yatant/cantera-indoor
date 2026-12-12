// Jugadores · Posibles duplicados (admin/jugadores/duplicados): parejas de jugadores que pueden ser la misma
// persona (mismo nombre, palabras en otro orden, un nombre que completa al otro o una letra cambiada, con
// años de nacimiento compatibles). Sale de resumen/jugadores: no cuesta lecturas extra. Solo admin.
// Tocar un jugador abre su edición para corregir nombre o año. Espejo de JugadoresDuplicados.kt de la app;
// el cálculo está en duplicados-calc.js (pruebas en scripts/jugadores.test.mjs).
import { crearPagina } from '../comun/marco.js';
import { escucharJugadores } from '../comun/liga.js';
import { posiblesDuplicados, FUERZAS } from './duplicados-calc.js';
import { crearEditor } from './editor.js';

const { reactive, computed } = Vue;

crearPagina({
    seccion: 'jugadores',
    sub: 'duplicados',
    setup({ msj, avisar, alEntrar, usuario }) {
        const s = reactive({ lista: [], cargando: true, fuerza: 0, limite: 100, dialogo: null });

        alEntrar(() => escucharJugadores((l) => { s.lista = l; s.cargando = false; },
            (e) => { s.cargando = false; avisar('Error al cargar jugadores: ' + msj(e), true); }));

        const parejas = computed(() => posiblesDuplicados(s.lista));
        const cuantas = computed(() => Object.fromEntries([3, 2, 1].map(f => [f, parejas.value.filter(p => p.fuerza === f).length])));
        const filtradas = computed(() => (s.fuerza ? parejas.value.filter(p => p.fuerza === s.fuerza) : parejas.value));
        const visibles = computed(() => filtradas.value.slice(0, s.limite));
        const clase = (f) => ({ 3: 'muy', 2: 'probable', 1: 'revisar' }[f]);

        const { abrir, guardar } = crearEditor({ s, msj, avisar, usuario });
        return { s, FUERZAS, parejas, cuantas, filtradas, visibles, clase, abrir, guardar };
    },
});
