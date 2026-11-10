// Tienda · Cortes (pos/tienda/cortes): turnos de los cajeros y su corte de caja (cuadra, sobra o falta).
import { crearPagina } from '../comun/marco.js';
import { horaDe, diaDe } from '../comun/formato.js';
import { escucharTurnos } from './datos.js';
import { dinero, METODOS } from './resumen.js';

const { reactive, computed } = Vue;

/** "cuadra" | "sobra" | "falta" | "abierto" según la diferencia del corte. */
export const estadoCorte = (t) => t.estado === 'abierto' ? 'abierto' : !t.diferenciaCent ? 'cuadra' : t.diferenciaCent > 0 ? 'sobra' : 'falta';

crearPagina({
    seccion: 'tienda', sub: 'cortes',
    setup({ msj, avisar, alEntrar }) {
        const s = reactive({ cortes: { lista: [], cargando: true } });

        alEntrar(() => escucharTurnos((l) => { s.cortes.lista = l; s.cortes.cargando = false; },
            (e) => { s.cortes.cargando = false; avisar(msj(e), true); }));

        const totalesCortes = computed(() => {
            const cerrados = s.cortes.lista.filter(t => t.estado === 'cerrado');
            return {
                cerrados: cerrados.length,
                faltante: cerrados.filter(t => t.diferenciaCent < 0).reduce((x, t) => x + t.diferenciaCent, 0),
                sobrante: cerrados.filter(t => t.diferenciaCent > 0).reduce((x, t) => x + t.diferenciaCent, 0),
            };
        });

        return { s, estadoCorte, horaDe, diaDe, totalesCortes, dinero, METODOS };
    },
});
