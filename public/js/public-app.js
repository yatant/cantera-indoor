import { db } from './firebase-config.js';
import { collection, doc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import {
    DIAS, obtenerIdSemana, diaDeHoy, fechasDeLaSemana, inicioDeSemana,
    normalizar, coincide, nombreDe, idDe, edad, coloresDeTorneos, iniciales,
} from './public-index/utils.js';
import { procesarEstadisticas, buscarResultadoPartido, cuadroLiguilla, golesDe, ganadorDe } from './public-index/stats-engine.js';

const { createApp, reactive, computed, watch, onMounted, toRefs } = Vue;

/** Un marcador en vivo sin actualizarse en tantas horas se considera abandonado. */
const VIVO_CADUCA_MS = 3 * 60 * 60 * 1000;

createApp({
    setup() {
        const state = reactive({
            seccion: 'partidos',          // partidos | torneos | jugadores
            dia: diaDeHoy(),
            busqueda: '',
            busquedaJugador: '',
            cargandoJornada: true,
            cargandoTorneos: true,
            cargandoJugadores: true,
            jornada: {},
            torneos: {},
            jugadores: {},
            vivo: null,
            torneoSel: null,
            detalle: null,                // { tipo: 'partido', key } | { tipo: 'jugador', id } | { tipo: 'vivo' }
            pestanaDetalle: 'resumen',
            tema: (() => { try { return localStorage.getItem('tema'); } catch { return null; } })(),
        });

        const semana = obtenerIdSemana();
        const fechas = fechasDeLaSemana();
        const desde = inicioDeSemana();

        // ---------- Datos en tiempo real ----------

        onMounted(() => {
            onSnapshot(doc(db, "jornadas_semanales", semana), snap => {
                state.jornada = snap.data()?.partidos || {};
                state.cargandoJornada = false;
            }, e => { console.error(e); state.cargandoJornada = false; });

            onSnapshot(collection(db, "torneos"), snap => {
                const t = {};
                snap.forEach(d => { t[d.id] = { id: d.id, ...d.data() }; });
                state.torneos = t;
                state.cargandoTorneos = false;
            }, e => { console.error(e); state.cargandoTorneos = false; });

            onSnapshot(collection(db, "jugadores"), snap => {
                const j = {};
                snap.forEach(d => { j[d.id] = { id: d.id, ...d.data() }; });
                state.jugadores = j;
                state.cargandoJugadores = false;
            }, e => { console.error(e); state.cargandoJugadores = false; });

            onSnapshot(doc(db, "en_vivo", "partido"), snap => {
                state.vivo = snap.data() || null;
            }, e => console.error(e));

            aplicarTema();
        });

        // ---------- Tema claro / oscuro ----------

        const aplicarTema = () => {
            if (state.tema) document.documentElement.dataset.theme = state.tema;
            else delete document.documentElement.dataset.theme;
        };
        const oscuroActivo = () => state.tema ? state.tema === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
        const cambiarTema = () => {
            state.tema = oscuroActivo() ? 'light' : 'dark';
            try { localStorage.setItem('tema', state.tema); } catch { /* sin almacenamiento */ }
            aplicarTema();
        };

        // ---------- Colores y estadísticas por torneo ----------

        const colores = computed(() => coloresDeTorneos(Object.keys(state.torneos)));
        const colorTorneo = (id) => colores.value[id] || '#64748B';

        const statsPorTorneo = computed(() => {
            const r = {};
            Object.values(state.torneos).forEach(t => { r[t.id] = procesarEstadisticas(t.games || [], t.equipos || []); });
            return r;
        });

        const torneosVisibles = computed(() =>
            Object.values(state.torneos)
                .filter(t => t.status !== 'inactivo')
                .sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '')));

        watch(torneosVisibles, (lista) => {
            if (!lista.find(t => t.id === state.torneoSel)) state.torneoSel = lista[0]?.id || null;
        }, { immediate: true });

        // ---------- En vivo ----------

        const vivoActivo = computed(() => {
            const v = state.vivo;
            if (!v || v.status !== 'live') return null;
            if (v.actualizado && Date.now() - new Date(v.actualizado) > VIVO_CADUCA_MS) return null;
            return v;
        });

        const esEnVivo = (p) => {
            const v = vivoActivo.value;
            if (!v) return false;
            if (v.partidoKey) return v.partidoKey === p.key;
            return normalizar(v.local?.nombre) === normalizar(p.local) && normalizar(v.visitor?.nombre) === normalizar(p.visitor);
        };

        // ---------- Partidos de la semana ----------

        const partidos = computed(() =>
            Object.entries(state.jornada).map(([key, v]) => {
                const [dia, hora] = [key.split('-')[0], key.split('-').slice(1).join('-')];
                const p = {
                    key, dia, hora,
                    local: v.local?.nombre || '',
                    visitor: v.visitor?.nombre || '',
                    torneoId: v.torneoId || '',
                    torneo: v.nombreTorneo || '',
                    finalizado: v.status === 'finalizado',
                };
                const t = state.torneos[p.torneoId];
                p.resultado = p.finalizado && t ? buscarResultadoPartido(t.games, p.local, p.visitor, desde) : null;
                return p;
            }).filter(p => p.visitor));

        const partidosDelDia = computed(() => {
            const q = state.busqueda.trim();
            const lista = q
                ? partidos.value.filter(p => coincide(q, p.local, p.visitor, p.torneo))
                : partidos.value.filter(p => p.dia === state.dia);
            return lista.sort((a, b) => DIAS.indexOf(a.dia) - DIAS.indexOf(b.dia) || a.hora.localeCompare(b.hora));
        });

        const cuentaPorDia = computed(() => {
            const c = {};
            partidos.value.forEach(p => { c[p.dia] = (c[p.dia] || 0) + 1; });
            return c;
        });

        const estadoPartido = (p) => esEnVivo(p) ? 'vivo' : (p.finalizado ? 'final' : 'programado');

        /** [goles local, goles visitante] según la orientación del partido programado. */
        const marcador = (p) => {
            if (esEnVivo(p)) return [vivoActivo.value.local?.goles || 0, vivoActivo.value.visitor?.goles || 0];
            const g = p.resultado;
            if (!g) return null;
            return normalizar(g.local.nombre) === normalizar(p.local)
                ? [golesDe(g.local), golesDe(g.visitor)]
                : [golesDe(g.visitor), golesDe(g.local)];
        };

        const ganadorPartido = (p) => p.resultado ? ganadorDe(p.resultado) : null;
        const esHoy = (dia) => dia === diaDeHoy() && new Date().getDay() !== 0;
        const fechaCorta = (dia) => fechas[dia]?.getDate();
        const mesDe = (dia) => fechas[dia]?.toLocaleDateString('es-MX', { month: 'short' }).replace('.', '');

        // ---------- Detalle de un partido ----------

        const partidoAbierto = computed(() =>
            state.detalle?.tipo === 'partido' ? partidos.value.find(p => p.key === state.detalle.key) : null);

        const abrirPartido = (p) => {
            state.detalle = { tipo: 'partido', key: p.key };
            state.pestanaDetalle = (p.resultado || esEnVivo(p)) ? 'resumen' : 'plantillas';
        };
        const abrirJugador = (id) => { if (id && state.jugadores[id]) state.detalle = { tipo: 'jugador', id }; };
        const abrirVivo = () => { state.detalle = { tipo: 'vivo' }; };
        const cerrarDetalle = () => { state.detalle = null; };

        watch(() => state.detalle, (d) => { document.body.style.overflow = d ? 'hidden' : ''; });
        window.addEventListener('keydown', e => { if (e.key === 'Escape') cerrarDetalle(); });

        /** Jugadores de un equipo en un partido: del marcador en vivo, del resultado o de la plantilla. */
        const jugadoresDelPartido = (p, lado) => {
            const nombreEquipo = lado === 'local' ? p.local : p.visitor;
            if (esEnVivo(p)) {
                const v = vivoActivo.value;
                const eq = normalizar(v.local?.nombre) === normalizar(nombreEquipo) ? v.local : v.visitor;
                return (eq?.jugadores || []).map(j => ({ ...j, jugadorId: j.jugadorId || null }));
            }
            if (p.resultado) {
                const g = p.resultado;
                const eq = normalizar(g.local.nombre) === normalizar(nombreEquipo) ? g.local : g.visitor;
                return (eq.jugadores || []).map(j => ({ nombre: j.nombre, goles: j.goles || 0, faltas: j.faltas || 0, jugadorId: j.jugadorId || null }));
            }
            return [];
        };

        const anotadores = (p, lado) =>
            jugadoresDelPartido(p, lado).filter(j => j.goles > 0).sort((a, b) => b.goles - a.goles);

        /** Plantilla del equipo con los goles que lleva cada jugador en el torneo y su ficha. */
        const plantilla = (torneoId, equipoNombre) => {
            const t = state.torneos[torneoId];
            const eq = (t?.equipos || []).find(e => normalizar(e.nombre) === normalizar(equipoNombre));
            if (!eq) return [];
            const goleadores = statsPorTorneo.value[torneoId]?.topGoleadores || [];
            return (eq.jugadores || []).map(j => {
                const id = idDe(j);
                const nombre = nombreDe(j);
                const g = goleadores.find(x => (id && x.jugadorId === id) || normalizar(x.nombre) === normalizar(nombre));
                const ficha = id ? state.jugadores[id] : null;
                return { nombre, id, golesTorneo: g?.goles || 0, edad: edad(ficha?.fechaNacimiento), ficha };
            }).sort((a, b) => b.golesTorneo - a.golesTorneo || a.nombre.localeCompare(b.nombre));
        };

        /** Partidos anteriores entre los mismos equipos (en cualquier torneo). */
        const historialEntre = (a, b) =>
            Object.values(state.torneos).flatMap(t => (t.games || []).map(g => ({ ...g, torneo: t.nombre, torneoId: t.id })))
                .filter(g => {
                    const l = normalizar(g.local?.nombre), v = normalizar(g.visitor?.nombre);
                    return (l === normalizar(a) && v === normalizar(b)) || (l === normalizar(b) && v === normalizar(a));
                })
                .sort((x, y) => new Date(y.timestamp || 0) - new Date(x.timestamp || 0))
                .slice(0, 8);

        const posicionEnTabla = (torneoId, equipo) => {
            const tabla = statsPorTorneo.value[torneoId]?.tabla || [];
            const i = tabla.findIndex(t => normalizar(t.nombre) === normalizar(equipo));
            return i < 0 ? null : i + 1;
        };

        // ---------- Torneos ----------

        const torneoActual = computed(() => state.torneos[state.torneoSel] || null);
        const statsActual = computed(() => statsPorTorneo.value[state.torneoSel] || { tabla: [], topGoleadores: [] });
        const cuadroActual = computed(() => cuadroLiguilla(torneoActual.value));
        const resultadosRecientes = computed(() =>
            [...(torneoActual.value?.games || [])].sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0)).slice(0, 12));
        const proximosDelTorneo = computed(() =>
            partidos.value.filter(p => p.torneoId === state.torneoSel && !p.finalizado)
                .sort((a, b) => DIAS.indexOf(a.dia) - DIAS.indexOf(b.dia) || a.hora.localeCompare(b.hora)));

        // ---------- Jugadores ----------

        const listaJugadores = computed(() => Object.values(state.jugadores).sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '')));
        const jugadoresFiltrados = computed(() => listaJugadores.value.filter(j => coincide(state.busquedaJugador, j.nombre)));

        const lideres = computed(() => {
            const top = (campo) => listaJugadores.value.filter(j => (j[campo] || 0) > 0)
                .sort((a, b) => (b[campo] || 0) - (a[campo] || 0) || a.nombre.localeCompare(b.nombre)).slice(0, 5);
            return [
                { campo: 'goles', titulo: 'Goleadores', icono: 'fa-futbol', unidad: 'goles', lista: top('goles') },
                { campo: 'partidos', titulo: 'Más partidos', icono: 'fa-person-running', unidad: 'PJ', lista: top('partidos') },
                { campo: 'campeonatos', titulo: 'Campeonatos', icono: 'fa-trophy', unidad: 'títulos', lista: top('campeonatos') },
                { campo: 'campeonGoleador', titulo: 'Campeón goleador', icono: 'fa-medal', unidad: 'veces', lista: top('campeonGoleador') },
            ].filter(l => l.lista.length > 0);
        });

        const jugadorAbierto = computed(() => state.detalle?.tipo === 'jugador' ? state.jugadores[state.detalle.id] : null);

        /** Equipos donde está inscrito un jugador (torneos activos primero). */
        const equiposDeJugador = (id) =>
            Object.values(state.torneos).flatMap(t => (t.equipos || [])
                .filter(eq => (eq.jugadores || []).some(j => idDe(j) === id))
                .map(eq => ({ torneo: t.nombre, torneoId: t.id, equipo: eq.nombre, activo: t.status !== 'inactivo' })))
                .sort((a, b) => Number(b.activo) - Number(a.activo));

        const promedioGoles = (j) => j.partidos ? (j.goles / j.partidos).toFixed(2) : '0.00';

        const irATorneo = (id) => { state.torneoSel = id; state.seccion = 'torneos'; cerrarDetalle(); window.scrollTo({ top: 0 }); };

        const fechaPartido = (ts) => ts ? new Date(ts).toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }) : '';

        return {
            ...toRefs(state),
            DIAS, semana, iniciales, edad, golesDe, ganadorDe, normalizar,
            cambiarTema, oscuroActivo,
            colorTorneo, torneosVisibles, statsPorTorneo,
            vivoActivo, esEnVivo,
            partidosDelDia, cuentaPorDia, estadoPartido, marcador, ganadorPartido, esHoy, fechaCorta, mesDe,
            partidoAbierto, abrirPartido, abrirJugador, abrirVivo, cerrarDetalle,
            jugadoresDelPartido, anotadores, plantilla, historialEntre, posicionEnTabla,
            torneoActual, statsActual, cuadroActual, resultadosRecientes, proximosDelTorneo,
            listaJugadores, jugadoresFiltrados, lideres, jugadorAbierto, equiposDeJugador, promedioGoles,
            irATorneo, fechaPartido,
        };
    }
}).mount('#app');
