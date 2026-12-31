// Partidos (admin/partidos): partidos de la jornada publicada de esta semana, por día. Al tocar uno se
// abre el marcador (admin/partidos/marcador). Igual que PartidosScreen de la app. Admin y árbitro.
import { crearPagina, guardado, guardar } from '../comun/marco.js';
import { jornadaRef, onSnapshot } from '../comun/liga.js';
import { DIAS, diaDeSlot, horaDeSlot, obtenerIdSemana, diaDeHoy, diaDeJuego } from '../comun/horarios.js';
import { CANCHAS } from '../../public-index/canchas.js';
import { fechasDeLaSemana } from '../../public-index/utils.js';
import { diasConPartidos } from '../../public-index/torneo-corto.js';

const { reactive, computed, watch } = Vue;
const nombreDe = (x) => (typeof x === 'string' ? x : x?.nombre) || null;

crearPagina({
    seccion: 'partidos', sub: 'index',
    setup({ msj, avisar, alEntrar }) {
        const semana = obtenerIdSemana(), fechas = fechasDeLaSemana();
        const s = reactive({ cancha: guardado('panel-cancha', CANCHAS[0].id), dia: diaDeHoy(), partidos: {}, cargando: true });
        let quitar = null, activa = false;
        const escuchar = () => {
            quitar?.(); s.cargando = true;
            let primera = true;
            quitar = onSnapshot(jornadaRef(semana, s.cancha), (snap) => { s.partidos = snap.get('partidos') || {}; s.cargando = false; if (primera) { primera = false; s.dia = diaDeJuego(s.partidos); } },
                (e) => { s.cargando = false; avisar('Error al cargar la jornada: ' + msj(e), true); });
        };
        alEntrar(() => { activa = true; escuchar(); return () => { activa = false; quitar?.(); }; });
        watch(() => s.cancha, (c) => { guardar('panel-cancha', c); if (activa) escuchar(); });

        const delDia = computed(() => Object.entries(s.partidos).filter(([k, p]) => diaDeSlot(k) === s.dia && nombreDe(p?.local))
            .map(([k, p]) => ({ key: k, hora: horaDeSlot(k), local: nombreDe(p.local), visitor: nombreDe(p.visitor), torneo: p.nombreTorneo, finalizado: p.status === 'finalizado', porDefinir: !!p.porDefinir }))
            .sort((a, b) => a.hora.localeCompare(b.hora)));
        const dias = computed(() => diasConPartidos(s.partidos, DIAS));
        const pendientes = computed(() => delDia.value.filter(p => !p.finalizado));
        const jugados = computed(() => delDia.value.filter(p => p.finalizado));
        // Igual que la app: el primer partido por jugar que ya tiene rival va destacado
        const siguiente = computed(() => pendientes.value.find(p => p.visitor && !p.porDefinir)?.key);
        const cuantos = (d) => Object.keys(s.partidos).filter(k => diaDeSlot(k) === d).length;
        const url = (p) => `/admin/partidos/marcador?c=${encodeURIComponent(s.cancha)}&k=${encodeURIComponent(p.key)}`;
        const fechaDia = (d) => fechas[d].getDate();

        return { s, semana, dias, CANCHAS, delDia, pendientes, jugados, siguiente, cuantos, url, fechaDia };
    },
});
