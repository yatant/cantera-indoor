// Jugadores · Por edad (admin/jugadores/edades): jugadores y estadísticas por año de nacimiento y rango de
// edad. Sale de resumen/jugadores (1 lectura, la misma de la lista): no cuesta lecturas extra. Solo admin.
// Espejo de JugadoresEdades.kt de la app; el cálculo está en edades-calc.js (pruebas en scripts/jugadores.test.mjs).
import { crearPagina } from '../comun/marco.js';
import { escucharJugadores } from '../comun/liga.js';
import { resumenPorEdad } from './edades-calc.js';
import { anioActual } from './editor.js';

const { reactive, computed } = Vue;
const VISTAS = { anios: 'Por año', rangos: 'Por rango' };

crearPagina({
    seccion: 'jugadores',
    sub: 'edades',
    setup({ msj, avisar, alEntrar }) {
        const s = reactive({ lista: [], cargando: true, vista: 'anios', soloConPartidos: false });

        alEntrar(() => escucharJugadores((l) => { s.lista = l; s.cargando = false; },
            (e) => { s.cargando = false; avisar('Error al cargar jugadores: ' + msj(e), true); }));

        const resumen = computed(() => resumenPorEdad(
            s.soloConPartidos ? s.lista.filter(j => (j.partidos || 0) > 0) : s.lista, anioActual));
        const filas = computed(() => (s.vista === 'anios' ? resumen.value.anios : resumen.value.rangos.filter(r => r.jugadores)));
        const maximo = computed(() => Math.max(1, ...filas.value.map(f => f.jugadores)));
        const etiqueta = (f) => (s.vista === 'anios' ? `${f.anio} · ${f.edad} años` : `${f.nombre} años`);

        return { s, VISTAS, resumen, filas, maximo, etiqueta };
    },
});
