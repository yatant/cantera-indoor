// Jugadores · Lista (admin/jugadores): base de jugadores con sus estadísticas, líderes, alta y edición. Solo admin.
// Las estadísticas se suman solas al finalizar partidos y torneos (Partidos y Torneos).
import { crearPagina } from '../comun/marco.js';
import { escucharJugadores, coincide, normalizarNombre } from '../comun/liga.js';
import { crearEditor, anioActual } from './editor.js';

const { reactive, computed } = Vue;
const ORDENES = { nombre: 'Nombre', goles: 'Goles', partidos: 'Partidos', mvp: 'MVP' };

crearPagina({
    seccion: 'jugadores',
    setup({ msj, avisar, alEntrar, usuario }) {
        const s = reactive({ lista: [], cargando: true, busqueda: '', orden: 'nombre', limite: 100, dialogo: null });

        alEntrar(() => escucharJugadores((l) => { s.lista = l; s.cargando = false; },
            (e) => { s.cargando = false; avisar('Error al cargar jugadores: ' + msj(e), true); }));

        const filtrados = computed(() => {
            const l = s.busqueda.trim() ? s.lista.filter(j => coincide(j.nombre, s.busqueda)) : s.lista;
            if (s.orden === 'nombre') return l;
            return [...l].sort((a, b) => (b[s.orden] - a[s.orden]) || normalizarNombre(a.nombre).localeCompare(normalizarNombre(b.nombre)));
        });
        const visibles = computed(() => filtrados.value.slice(0, s.limite));

        const lideres = computed(() => [
            ['Goleador', 'fa-futbol', 'var(--live)', 'goles'],
            ['Más partidos', 'fa-calendar-days', 'var(--win)', 'partidos'],
            ['Más MVP', 'fa-star', 'var(--gold)', 'mvp'],
            ['Más títulos', 'fa-trophy', 'var(--gold)', 'campeonatos'],
        ].map(([titulo, icono, color, campo]) => {
            const mejor = s.lista.reduce((m, j) => (!m || j[campo] > m[campo] ? j : m), null);
            return mejor && mejor[campo] > 0 ? { titulo, icono, color, jugador: mejor, valor: mejor[campo] } : null;
        }).filter(Boolean));

        const edad = (j) => (j.anioNacimiento ? anioActual - j.anioNacimiento : null);

        const editor = crearEditor({ s, msj, avisar, usuario });
        const abrir = (j = null) => editor.abrir(j, j ? '' : s.busqueda);
        const guardar = editor.guardar;

        return { s, ORDENES, filtrados, visibles, lideres, edad, abrir, guardar, anioActual };
    },
});
