import { db, rtdb } from './firebase-config.js';
import { ref, onValue, goOffline, goOnline } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-database.js";
import { collection, doc, getDoc, getDocs, getDocsFromCache, onSnapshot, query, where } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";
import {
    DIAS, obtenerIdSemana, diaDeHoy, fechasDeLaSemana, inicioDeSemana,
    normalizar, coincide, cercania, nombreDe, idDe, edad, coloresDeTorneos, iniciales,
} from './public-index/utils.js';
import { imagenResultado } from './public-index/imagen-resultado.js';
import { imagenJugador, textoJugador } from './public-index/imagen-jugador.js';
import { CANCHAS, RAPIDO, canchaDe, canchaDeTorneo, jornadaId, enVivoId } from './public-index/canchas.js';
import { RUTA_PATROCINADORES, patrocinadoresDe, activos as patrocinadoresActivos, hayQueRefrescar } from './public-index/patrocinadores.js';
import { partidosDelEquipo, icsPartidos, nombreArchivoIcs } from './public-index/calendario.js';
import { metaDeVista, aplicarMeta } from './public-index/seo.js';
import { procesarEstadisticas, buscarResultadoPartido, cuadroLiguilla, golesDe, ganadorDe, historialJugador, mvpPorJugador } from './public-index/stats-engine.js';

const { createApp, reactive, computed, watch, watchEffect, onMounted, toRefs } = Vue;

/** Jugadores que se muestran en la sección Jugadores (al azar sin búsqueda, los más cercanos con búsqueda). */
const MAX_JUGADORES = 5;

/** Un marcador en vivo sin actualizarse en tantas horas se considera abandonado. */
const VIVO_CADUCA_MS = 3 * 60 * 60 * 1000;

/** Cada cuánto se vuelven a pedir al servidor los torneos inactivos (historial de la ficha de un jugador). */
const INACTIVOS_VIGENCIA_MS = 3 * 24 * 60 * 60 * 1000;

/** Enlace limpio a la ficha de un jugador: /jugador/{id}. */
const RUTA_JUGADOR = /^\/jugador\/([^/]+)\/?$/;

/** Equipo que sigue esta persona (solo en su navegador, sin cuenta): { torneoId, equipo }. */
function leerMiEquipo() {
    try {
        const v = JSON.parse(localStorage.getItem('miEquipo') || 'null');
        return v?.torneoId && v?.equipo ? { torneoId: String(v.torneoId), equipo: String(v.equipo) } : null;
    } catch { return null; }
}

createApp({
    setup() {
        const state = reactive({
            seccion: 'partidos',          // partidos | torneos | jugadores
            cancha: (() => { try { return canchaDe(localStorage.getItem('cancha')).id; } catch { return RAPIDO; } })(),
            dia: diaDeHoy(),
            busqueda: '',
            busquedaJugador: '',
            cargandoJornada: true,
            cargandoTorneos: true,
            cargandoJugadores: true,
            cargandoVivo: true,
            jornada: {},
            torneos: {},             // solo activos y en liguilla (los inactivos no se descargan en cada visita)
            torneosInactivos: {},    // se descargan una vez, al abrir la ficha de un jugador (su historial)
            jugadores: {},
            vivo: null,
            torneoSel: null,
            detalle: null,                // { tipo: 'partido', key } | { tipo: 'jugador', id } | { tipo: 'vivo' } | { tipo: 'miEquipo' }
            pestanaDetalle: 'resumen',
            pestanaJugador: 'resumen',    // resumen | torneos | partidos
            miEquipo: leerMiEquipo(),
            tema: (() => { try { return localStorage.getItem('tema'); } catch { return null; } })(),
            aviso: null,
            semanaOffset: 0,              // 0 = esta semana, -1 = la anterior…
            generandoImagen: false,
            patrocinadores: [],
        });

        // ---------- Semana que se está viendo ----------

        /** Un día dentro de la semana elegida (hoy, movido N semanas). */
        const referencia = computed(() => {
            const hoy = new Date();
            return new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + state.semanaOffset * 7, 12);
        });
        const esEstaSemana = computed(() => state.semanaOffset === 0);
        const semana = computed(() => obtenerIdSemana(referencia.value));
        const fechas = computed(() => fechasDeLaSemana(referencia.value));
        const desde = computed(() => inicioDeSemana(referencia.value));
        const hasta = computed(() => { const d = new Date(desde.value); d.setDate(d.getDate() + 7); return d; });

        /** "2 – 7 nov" (lunes a sábado de la semana elegida). */
        const rangoSemana = computed(() => {
            const f = fechas.value, ini = f[DIAS[0]], fin = f[DIAS[DIAS.length - 1]];
            const mes = (d) => d.toLocaleDateString('es-MX', { month: 'short' }).replace('.', '');
            return ini.getMonth() === fin.getMonth()
                ? `${ini.getDate()} – ${fin.getDate()} ${mes(fin)}`
                : `${ini.getDate()} ${mes(ini)} – ${fin.getDate()} ${mes(fin)}`;
        });
        const cambiarSemana = (delta) => {
            state.semanaOffset = Math.min(0, state.semanaOffset + delta);
            if (state.semanaOffset === 0) state.dia = diaDeHoy(); // al volver a esta semana se muestra hoy
        };
        const irAEstaSemana = () => cambiarSemana(-state.semanaOffset);

        let dejarDeEscucharJornada = null;
        function escucharJornada([sem, cancha]) {
            dejarDeEscucharJornada?.();
            state.cargandoJornada = true;
            state.jornada = {};
            dejarDeEscucharJornada = onSnapshot(doc(db, "jornadas_semanales", jornadaId(sem, cancha)), snap => {
                state.jornada = snap.data()?.partidos || {};
                state.cargandoJornada = false;
            }, e => { console.error(e); state.cargandoJornada = false; });
        }

        let dejarDeEscucharVivo = null;
        function escucharVivo(cancha) {
            dejarDeEscucharVivo?.();
            state.cargandoVivo = true;
            state.vivo = null;
            // Realtime Database (no cobra por lectura); devuelve la función para dejar de escuchar
            dejarDeEscucharVivo = onValue(ref(rtdb, `en_vivo/${enVivoId(cancha)}`), snap => {
                state.vivo = snap.val() || null;
                state.cargandoVivo = false;
            }, e => { console.error(e); state.cargandoVivo = false; });
        }

        // Con la pestaña oculta se cierra la conexión al marcador (el plan gratuito admite 100 a la vez)
        // y al volver se reabre y trae el marcador al día.
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'hidden') goOffline(rtdb); else goOnline(rtdb);
        });

        // ---------- Cancha ----------

        const canchaActual = computed(() => canchaDe(state.cancha));
        watch(() => state.cancha, (c) => { try { localStorage.setItem('cancha', c); } catch { /* sin almacenamiento */ } });
        /** "shootouts" o "penales", según la cancha del torneo. */
        const desempate = (torneoId) => canchaDe(state.torneos[torneoId]?.cancha).desempate;

        // ---------- Datos en tiempo real ----------

        onMounted(() => {
            watch(() => [semana.value, state.cancha], escucharJornada, { immediate: true });
            watch(() => state.cancha, escucharVivo, { immediate: true });

            // Solo torneos activos y en liguilla: los de temporadas pasadas no gastan lecturas en cada visita
            onSnapshot(query(collection(db, "torneos"), where("status", "in", ["activo", "liguilla"])), snap => {
                const t = {};
                snap.forEach(d => { t[d.id] = { id: d.id, ...d.data() }; });
                // Un enlace a un torneo abre la cancha de ese torneo
                if (state.cargandoTorneos && t[state.torneoSel]) state.cancha = canchaDeTorneo(t[state.torneoSel]);
                state.torneos = t;
                state.cargandoTorneos = false;
            }, e => { console.error(e); state.cargandoTorneos = false; });

            // Un solo documento con todos los jugadores (1 lectura en vez de una por jugador).
            // Lo mantiene la app; solo trae el año de nacimiento, no la fecha completa.
            onSnapshot(doc(db, "resumen", "jugadores"), snap => {
                const j = {};
                Object.entries(snap.data()?.jugadores || {}).forEach(([id, datos]) => {
                    if (datos?.nombre) j[id] = { id, ...datos };
                });
                state.jugadores = j;
                state.cargandoJugadores = false;
            }, e => { console.error(e); state.cargandoJugadores = false; });

            cargarPatrocinadores();
            aplicarTema();
        });

        // ---------- Patrocinadores (pie de la página) ----------
        // A lo más 1 lectura cada 6 horas por visitante: la lista se guarda en el navegador.

        const CLAVE_PATROCINADORES = 'patrocinadores';
        async function cargarPatrocinadores() {
            let guardado = null;
            try { guardado = JSON.parse(localStorage.getItem(CLAVE_PATROCINADORES) || 'null'); } catch { /* sin almacenamiento */ }
            if (guardado) state.patrocinadores = patrocinadoresActivos(patrocinadoresDe({ lista: guardado.lista }));
            if (guardado && !hayQueRefrescar(guardado.t, Date.now())) return;
            try {
                const lista = patrocinadoresDe((await getDoc(doc(db, ...RUTA_PATROCINADORES))).data());
                state.patrocinadores = patrocinadoresActivos(lista);
                try { localStorage.setItem(CLAVE_PATROCINADORES, JSON.stringify({ t: Date.now(), lista })); } catch { /* sin almacenamiento */ }
            } catch (e) { console.error('Patrocinadores:', e); }
        }
        /** Un logo que no carga (enlace roto) no deja un hueco. */
        const ocultarPatrocinador = (id) => { state.patrocinadores = state.patrocinadores.filter(p => p.id !== id); };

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
        const colorTorneo = (id) => colores.value[id] || '#737373';

        const statsPorTorneo = computed(() => {
            const r = {};
            Object.values(state.torneos).forEach(t => { r[t.id] = procesarEstadisticas(t.games || [], t.equipos || []); });
            return r;
        });

        const torneosVisibles = computed(() =>
            Object.values(state.torneos)
                .filter(t => t.status !== 'inactivo' && canchaDeTorneo(t) === state.cancha)
                .sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '')));

        watch(torneosVisibles, (lista) => {
            if (state.cargandoTorneos) return; // mantiene el torneo del enlace hasta que carguen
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
            if (!v || !esEstaSemana.value) return false;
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
                p.resultado = p.finalizado && t ? buscarResultadoPartido(t.games, p.local, p.visitor, desde.value, hasta.value) : null;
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
        const esHoy = (dia) => esEstaSemana.value && dia === diaDeHoy() && new Date().getDay() !== 0;
        const fechaCorta = (dia) => fechas.value[dia]?.getDate();
        const mesDe = (dia) => fechas.value[dia]?.toLocaleDateString('es-MX', { month: 'short' }).replace('.', '');

        // ---------- Detalle de un partido ----------

        const partidoAbierto = computed(() =>
            state.detalle?.tipo === 'partido' ? partidos.value.find(p => p.key === state.detalle.key) : null);

        const abrirPartido = (p) => {
            state.detalle = { tipo: 'partido', key: p.key };
            state.pestanaDetalle = (p.resultado || esEnVivo(p)) ? 'resumen' : 'plantillas';
        };
        const abrirJugador = (id) => {
            if (!id || !state.jugadores[id]) return;
            state.pestanaJugador = 'resumen';
            state.detalle = { tipo: 'jugador', id };
        };
        const abrirVivo = () => { state.detalle = { tipo: 'vivo' }; };
        const cerrarDetalle = () => {
            if (!state.detalle) return;
            // Si el detalle se abrió desde la web, "atrás" lo cierra y deja el historial limpio
            if (history.state?.detalle) history.back();
            else state.detalle = null;
        };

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
                return (eq.jugadores || []).map(j => ({ nombre: j.nombre, goles: j.goles || 0, faltas: j.faltas || 0, jugadorId: j.jugadorId || null, mvp: esMvp(g, j, eq.nombre) }));
            }
            return [];
        };

        /** El jugador [j] del equipo [equipo] es el MVP del partido [g]. */
        const esMvp = (g, j, equipo) => !!g?.mvp && (g.mvp.jugadorId && j.jugadorId
            ? g.mvp.jugadorId === j.jugadorId
            : normalizar(g.mvp.nombre) === normalizar(j.nombre) && normalizar(g.mvp.equipo) === normalizar(equipo));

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
                return { nombre, id, golesTorneo: g?.goles || 0, edad: edad(ficha?.anioNacimiento), ficha };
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
        const statsActual = computed(() => statsPorTorneo.value[state.torneoSel] || { tabla: [], topGoleadores: [], juegoLimpio: [] });
        const cuadroActual = computed(() => cuadroLiguilla(torneoActual.value));
        const resultadosRecientes = computed(() =>
            [...(torneoActual.value?.games || [])].sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0)).slice(0, 12));
        const proximosDelTorneo = computed(() =>
            (esEstaSemana.value ? partidos.value : []).filter(p => p.torneoId === state.torneoSel && !p.finalizado)
                .sort((a, b) => DIAS.indexOf(a.dia) - DIAS.indexOf(b.dia) || a.hora.localeCompare(b.hora)));

        // ---------- Jugadores ----------

        /**
         * MVP contados desde los partidos (torneos activos e inactivos ya descargados). El MVP de cada
         * jugador es el mayor entre esto y lo que acumuló la app, que no suma MVP de nombres sin vincular.
         */
        const mvpDePartidos = computed(() => mvpPorJugador([...Object.values(state.torneos), ...Object.values(state.torneosInactivos)]));
        const listaJugadores = computed(() => Object.values(state.jugadores)
            .map(j => ({ ...j, mvp: Math.max(j.mvp || 0, mvpDePartidos.value[j.id] || 0) }))
            .sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '')));
        /** Orden al azar, fijo durante la visita (no cambia cada vez que se actualiza una estadística). */
        const semilla = Math.random().toString(36).slice(2);
        const azar = (id) => { let h = 0; for (const c of semilla + id) h = Math.imul(h ^ c.charCodeAt(0), 2654435761); return h >>> 0; };

        /** Sin búsqueda: 5 jugadores al azar. Con búsqueda: los 5 nombres más cercanos a lo escrito. */
        const jugadoresFiltrados = computed(() => {
            const q = state.busquedaJugador.trim();
            if (!q) return [...listaJugadores.value].sort((a, b) => azar(a.id) - azar(b.id)).slice(0, MAX_JUGADORES);
            return listaJugadores.value
                .map(j => ({ j, p: cercania(q, j.nombre) }))
                .filter(x => x.p > 0)
                .sort((a, b) => b.p - a.p || a.j.nombre.localeCompare(b.j.nombre))
                .slice(0, MAX_JUGADORES)
                .map(x => x.j);
        });

        const lideres = computed(() => {
            const top = (campo) => listaJugadores.value.filter(j => (j[campo] || 0) > 0)
                .sort((a, b) => (b[campo] || 0) - (a[campo] || 0) || a.nombre.localeCompare(b.nombre)).slice(0, 5);
            return [
                { campo: 'goles', titulo: 'Goleadores', icono: 'fa-futbol', unidad: 'goles', lista: top('goles') },
                { campo: 'partidos', titulo: 'Más partidos', icono: 'fa-person-running', unidad: 'PJ', lista: top('partidos') },
                { campo: 'campeonatos', titulo: 'Campeonatos', icono: 'fa-trophy', unidad: 'títulos', lista: top('campeonatos') },
                { campo: 'campeonGoleador', titulo: 'Campeón goleador', icono: 'fa-medal', unidad: 'veces', lista: top('campeonGoleador') },
                { campo: 'mvp', titulo: 'Jugador del partido', icono: 'fa-star', unidad: 'MVP', lista: top('mvp') },
            ].filter(l => l.lista.length > 0);
        });

        const jugadorAbierto = computed(() => state.detalle?.tipo === 'jugador' ? listaJugadores.value.find(j => j.id === state.detalle.id) || null : null);

        // El historial de la ficha incluye torneos de temporadas pasadas: se descargan una sola vez,
        // la primera vez que alguien abre una ficha (no en cada visita a la web).
        let inactivosPedidos = false;
        watch(jugadorAbierto, (j) => {
            if (!j || inactivosPedidos) return;
            inactivosPedidos = true;
            const q = query(collection(db, "torneos"), where("status", "==", "inactivo"));
            const guardar = (snap) => {
                const t = {};
                snap.forEach(d => { t[d.id] = { id: d.id, ...d.data() }; });
                state.torneosInactivos = t;
            };
            // Los torneos de temporadas pasadas casi no cambian: si este navegador los descargó hace
            // menos de INACTIVOS_VIGENCIA_MS, se usan de su copia local (0 lecturas) en vez de pedir
            // todos otra vez (1 lectura por torneo en cada visita).
            const ultima = (() => { try { return Number(localStorage.getItem('inactivosLeidos')) || 0; } catch { return 0; } })();
            const delServidor = () => getDocs(q).then(snap => {
                guardar(snap);
                try { localStorage.setItem('inactivosLeidos', String(Date.now())); } catch { /* sin almacenamiento */ }
            });
            const pedir = Date.now() - ultima < INACTIVOS_VIGENCIA_MS
                ? getDocsFromCache(q).then(snap => (snap.empty ? delServidor() : guardar(snap))).catch(delServidor)
                : delServidor();
            pedir.catch(e => { console.error(e); inactivosPedidos = false; });
        });

        /** Equipos donde está inscrito un jugador (torneos activos primero). */
        const equiposDeJugador = (id) =>
            [...Object.values(state.torneos), ...Object.values(state.torneosInactivos)].flatMap(t => (t.equipos || [])
                .filter(eq => (eq.jugadores || []).some(j => idDe(j) === id))
                .map(eq => ({ torneo: t.nombre, torneoId: t.id, equipo: eq.nombre, activo: t.status !== 'inactivo' })))
                .sort((a, b) => Number(b.activo) - Number(a.activo));

        const promedio = (total, partidos) => partidos ? ((total || 0) / partidos).toFixed(2) : '0.00';
        const promedioGoles = (j) => promedio(j.goles, j.partidos);
        const promedioFaltas = (j) => promedio(j.faltas, j.partidos);

        /** Torneos y partidos del jugador abierto (incluye temporadas pasadas en cuanto se descargan). */
        const historialAbierto = computed(() => jugadorAbierto.value
            ? historialJugador(jugadorAbierto.value.id, [...Object.values(state.torneos), ...Object.values(state.torneosInactivos)])
            : { porTorneo: [], partidos: [] });

        /** "lun 2 nov 2025" (con año solo si no es este año). */
        const fechaLarga = (ts) => {
            if (!ts) return '';
            const f = new Date(ts);
            const opciones = { weekday: 'short', day: 'numeric', month: 'short' };
            if (f.getFullYear() !== new Date().getFullYear()) opciones.year = 'numeric';
            return f.toLocaleDateString('es-MX', opciones).replace(/\./g, '');
        };

        // ---------- Mi equipo (se guarda solo en este navegador) ----------

        watch(() => state.miEquipo, (v) => {
            try { v ? localStorage.setItem('miEquipo', JSON.stringify(v)) : localStorage.removeItem('miEquipo'); } catch { /* sin almacenamiento */ }
        });

        const esMiEquipo = (torneoId, equipo) =>
            !!state.miEquipo && state.miEquipo.torneoId === torneoId && normalizar(state.miEquipo.equipo) === normalizar(equipo);

        const elegirMiEquipo = (torneoId, equipo) => {
            state.miEquipo = esMiEquipo(torneoId, equipo) ? null : { torneoId, equipo };
            cerrarDetalle();
            if (state.miEquipo) {
                const t = state.torneos[torneoId];
                if (t) state.cancha = canchaDeTorneo(t);
                state.seccion = 'partidos';
                avisar(`Siguiendo a ${equipo}`);
            }
        };
        const abrirElegirEquipo = () => { state.detalle = { tipo: 'miEquipo' }; };

        /** Torneos activos con sus equipos, para elegir; los de la cancha que se ve van primero. */
        const torneosParaElegir = computed(() =>
            Object.values(state.torneos)
                .map(t => ({ id: t.id, nombre: t.nombre, cancha: canchaDe(canchaDeTorneo(t)), equipos: [...(t.equipos || [])].map(e => e.nombre).sort((a, b) => a.localeCompare(b)) }))
                .filter(t => t.equipos.length)
                .sort((a, b) => Number(b.cancha.id === state.cancha) - Number(a.cancha.id === state.cancha) || a.nombre.localeCompare(b.nombre)));

        /**
         * Lo que muestra la tarjeta de Mi equipo en la portada: lugar en la tabla, partido en vivo,
         * próximo partido de esta semana y último resultado. null si no sigue ninguno.
         */
        const miEquipoInfo = computed(() => {
            const m = state.miEquipo;
            if (!m || state.cargandoTorneos) return null;
            const t = state.torneos[m.torneoId];
            const eq = (t?.equipos || []).find(e => normalizar(e.nombre) === normalizar(m.equipo));
            if (!t || !eq) return { perdido: true, equipo: m.equipo };

            const cancha = canchaDeTorneo(t);
            const tabla = statsPorTorneo.value[t.id]?.tabla || [];
            const i = tabla.findIndex(f => normalizar(f.nombre) === normalizar(eq.nombre));
            const fila = i < 0 ? null : tabla[i];

            const juega = (p) => p.torneoId === t.id && [normalizar(p.local), normalizar(p.visitor)].includes(normalizar(eq.nombre));
            // La jornada que está cargada es la de la cancha y semana que se ven
            const deEstaSemana = cancha === state.cancha && esEstaSemana.value ? partidos.value.filter(juega) : [];
            const vivo = deEstaSemana.find(p => esEnVivo(p)) || null;
            const hoy = DIAS.indexOf(diaDeHoy());
            const proximo = deEstaSemana
                .filter(p => !p.finalizado && !esEnVivo(p) && DIAS.indexOf(p.dia) >= hoy)
                .sort((a, b) => DIAS.indexOf(a.dia) - DIAS.indexOf(b.dia) || a.hora.localeCompare(b.hora))[0] || null;

            const ultimoJuego = [...(t.games || [])]
                .filter(g => [normalizar(g.local?.nombre), normalizar(g.visitor?.nombre)].includes(normalizar(eq.nombre)))
                .sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0))[0];
            let ultimo = null;
            if (ultimoJuego) {
                const esLocal = normalizar(ultimoJuego.local.nombre) === normalizar(eq.nombre);
                const pro = golesDe(esLocal ? ultimoJuego.local : ultimoJuego.visitor);
                const contra = golesDe(esLocal ? ultimoJuego.visitor : ultimoJuego.local);
                const ganador = ganadorDe(ultimoJuego);
                ultimo = {
                    rival: esLocal ? ultimoJuego.visitor.nombre : ultimoJuego.local.nombre,
                    pro, contra,
                    res: ganador ? (normalizar(ganador) === normalizar(eq.nombre) ? 'G' : 'P') : null,
                    porDesempate: !!ultimoJuego.ganadorShootouts,
                    empateDesempate: !!ultimoJuego.empateDesempate,
                    fecha: fechaLarga(ultimoJuego.timestamp),
                };
            }

            const campeon = t.configLiguilla?.campeon;
            return {
                torneoId: t.id, torneo: t.nombre, equipo: eq.nombre, cancha: canchaDe(cancha),
                otraCancha: cancha !== state.cancha,
                posicion: i < 0 ? null : i + 1, total: tabla.length, fila,
                campeon: !!campeon && normalizar(campeon) === normalizar(eq.nombre),
                vivo, proximo, ultimo,
            };
        });

        /**
         * Descarga un .ics con los partidos que le faltan a Mi equipo esta semana y la siguiente (si ya se publicó).
         * Usa la jornada que ya está en pantalla; solo lee (1 o 2 documentos) la que no está cargada.
         */
        async function descargarCalendario() {
            const info = miEquipoInfo.value;
            if (!info || info.perdido) return;
            const hoy = new Date();
            const semanas = [0, 7].map(d => new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + d, 12));
            try {
                const listas = await Promise.all(semanas.map(async (ref) => {
                    const sem = obtenerIdSemana(ref);
                    const cargada = info.cancha.id === state.cancha && sem === semana.value && !state.cargandoJornada;
                    const jornada = cargada ? state.jornada
                        : (await getDoc(doc(db, 'jornadas_semanales', jornadaId(sem, info.cancha.id)))).data()?.partidos || {};
                    return partidosDelEquipo({ jornada, fechas: fechasDeLaSemana(ref), semana: sem, equipo: info.equipo, torneoId: info.torneoId, desde: hoy });
                }));
                const partidos = listas.flat();
                if (!partidos.length) { avisar(`${info.equipo} no tiene partidos pendientes publicados esta semana ni la siguiente`); return; }
                const ics = icsPartidos({ partidos, equipo: info.equipo, cancha: info.cancha, ahora: hoy });
                const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
                const a = Object.assign(document.createElement('a'), { href: url, download: nombreArchivoIcs(info.equipo) });
                document.body.appendChild(a); a.click(); a.remove();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
                avisar(partidos.length === 1 ? 'Abre el archivo para agregar el partido a tu calendario' : `Abre el archivo para agregar los ${partidos.length} partidos a tu calendario`);
            } catch (e) { console.error(e); avisar('No se pudo armar el calendario. Revisa tu conexión.'); }
        }

        const irATorneo = (id) => {
            if (state.torneos[id]) state.cancha = canchaDeTorneo(state.torneos[id]);
            state.torneoSel = id; state.seccion = 'torneos'; state.detalle = null; window.scrollTo({ top: 0 }); };

        // ---------- Enlaces (la URL refleja lo que se ve, para compartir) ----------
        // ?s=torneos&t=<torneo>  ·  ?s=jugadores  ·  &c=<cancha>  ·  &p=<partido>  ·  &j=<jugador>  ·  &vivo

        let aplicandoURL = false;

        /** Solo se muestra la hoja cuando su contenido ya cargó (un enlace puede llegar antes que los datos). */
        const detalleVisible = computed(() => !!(partidoAbierto.value || jugadorAbierto.value
            || (state.detalle?.tipo === 'vivo' && vivoActivo.value) || state.detalle?.tipo === 'miEquipo'));
        watch(detalleVisible, (v) => { document.body.style.overflow = v ? 'hidden' : ''; });

        function leerURL() {
            const q = new URLSearchParams(location.search);
            aplicandoURL = true;
            const rutaJugador = RUTA_JUGADOR.exec(location.pathname);
            state.seccion = ['partidos', 'torneos', 'jugadores'].includes(q.get('s')) ? q.get('s') : (rutaJugador ? 'jugadores' : 'partidos');
            if (q.get('t')) state.torneoSel = q.get('t');
            if (q.get('c') || q.get('p') || q.has('vivo')) state.cancha = canchaDe(q.get('c')).id;
            state.semanaOffset = offsetDe(q.get('sem'));
            if (q.get('p')) state.detalle = { tipo: 'partido', key: q.get('p') };
            else if (rutaJugador || q.get('j')) state.detalle = { tipo: 'jugador', id: rutaJugador ? decodeURIComponent(rutaJugador[1]) : q.get('j') };
            else if (q.has('vivo')) state.detalle = { tipo: 'vivo' };
            else state.detalle = null;
            if (state.detalle?.tipo === 'partido') {
                const dia = state.detalle.key.split('-')[0];
                if (DIAS.includes(dia)) state.dia = dia;
            }
            queueMicrotask(() => { aplicandoURL = false; });
        }

        const isoDe = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

        /** Semanas entre la de [sem] (domingo, YYYY-MM-DD) y la actual; 0 si no viene o es inválida. */
        function offsetDe(sem) {
            const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(sem || '');
            if (!m) return 0;
            const domingo = Date.UTC(+m[1], +m[2] - 1, +m[3]);
            const hoy = inicioDeSemana();
            const semanas = Math.round((Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()) - domingo) / (7 * 86400000));
            return semanas > 0 ? -semanas : 0;
        }

        function urlDe({ seccion = state.seccion, torneo = state.torneoSel, detalle = state.detalle } = {}) {
            // La ficha de un jugador tiene su propia dirección, fácil de compartir
            if (detalle?.tipo === 'jugador') return `/jugador/${encodeURIComponent(detalle.id)}`;
            const q = new URLSearchParams();
            if (seccion !== 'partidos') q.set('s', seccion);
            // Fútbol rápido no lleva cancha en el enlace (así siguen sirviendo los enlaces de antes)
            if (state.cancha !== RAPIDO && (seccion !== 'jugadores' || detalle?.tipo === 'partido' || detalle?.tipo === 'vivo')) q.set('c', state.cancha);
            if (state.semanaOffset !== 0 && (seccion === 'partidos' || detalle?.tipo === 'partido')) q.set('sem', isoDe(desde.value));
            if (seccion === 'torneos' && torneo) q.set('t', torneo);
            if (detalle?.tipo === 'partido') q.set('p', detalle.key);
            if (detalle?.tipo === 'vivo') q.set('vivo', '');
            const texto = q.toString().replace(/vivo=(&|$)/, 'vivo$1');
            return '/' + (texto ? '?' + texto : '');
        }

        leerURL();
        window.addEventListener('popstate', leerURL);

        // Título, descripción y dirección canónica de lo que se ve (para Google y al compartir)
        watchEffect(() => aplicarMeta(document, metaDeVista({
            seccion: state.seccion,
            torneo: state.seccion === 'torneos' ? torneoActual.value : null,
            jugador: jugadorAbierto.value,
            partido: partidoAbierto.value,
        })));

        watch(() => [state.seccion, state.torneoSel, state.detalle, state.semanaOffset, state.cancha], ([, , detalle], [, , antes]) => {
            if (aplicandoURL) return;
            const url = urlDe();
            if (url === location.pathname + location.search) return;
            // Abrir un detalle agrega una entrada al historial (el botón atrás lo cierra); lo demás la reemplaza
            if (detalle && !antes) history.pushState({ detalle: true }, '', url);
            else history.replaceState(history.state, '', url);
        });

        // Un enlace a algo que ya no existe (partido de otra semana, jugador borrado) no deja la hoja vacía abierta
        watch(() => [state.cargandoJornada, state.cargandoJugadores, state.detalle, state.cargandoVivo, vivoActivo.value, partidos.value.length], () => {
            const d = state.detalle;
            if (!d) return;
            const falta = (d.tipo === 'partido' && !state.cargandoJornada && !partidoAbierto.value)
                || (d.tipo === 'jugador' && !state.cargandoJugadores && !state.jugadores[d.id])
                || (d.tipo === 'vivo' && !state.cargandoVivo && !vivoActivo.value);
            if (falta) { state.detalle = null; history.replaceState(null, '', urlDe({ detalle: null })); }
        });

        let temporizadorAviso = null;
        const avisar = (texto) => {
            state.aviso = texto;
            clearTimeout(temporizadorAviso);
            temporizadorAviso = setTimeout(() => { state.aviso = null; }, 2500);
        };

        /** Comparte con el menú del teléfono o, si no hay, copia el enlace. */
        async function compartir(titulo, opciones) {
            const url = location.origin + urlDe(opciones);
            if (navigator.share) {
                try { await navigator.share({ title: titulo, url }); return; }
                catch (e) { if (e.name === 'AbortError') return; }
            }
            try { await navigator.clipboard.writeText(url); avisar('Enlace copiado'); }
            catch { prompt('Copia este enlace:', url); }
        }

        const compartirPartido = (p) => compartir(`${p.local} vs ${p.visitor} · Cantera Indoor`, { detalle: { tipo: 'partido', key: p.key } });
        const compartirTorneo = (t) => compartir(`${t.nombre} · Cantera Indoor`, { seccion: 'torneos', torneo: t.id, detalle: null });

        /**
         * Comparte una imagen JPEG con [texto] opcional. Si el navegador no comparte archivos,
         * descarga la imagen y copia el texto al portapapeles.
         */
        async function compartirArchivo(blob, nombre, titulo, texto) {
            const archivo = new File([blob], nombre.replace(/[\\/:*?"<>|]/g, ''), { type: 'image/jpeg' });
            if (navigator.canShare?.({ files: [archivo] })) {
                try { await navigator.share({ files: [archivo], title: titulo, ...(texto ? { text: texto } : {}) }); return; }
                catch (e) { if (e.name === 'AbortError') return; }
            }
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = archivo.name;
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
            let copiado = false;
            if (texto) { try { await navigator.clipboard.writeText(texto); copiado = true; } catch { /* sin permiso */ } }
            avisar(copiado ? 'Imagen descargada y resumen copiado' : 'Imagen descargada');
        }

        /** Genera una imagen con [crear] y la comparte; evita dobles toques mientras se dibuja. */
        async function conImagen(crear) {
            if (state.generandoImagen) return;
            state.generandoImagen = true;
            try { await crear(); }
            catch (e) { console.error(e); avisar('No se pudo crear la imagen'); }
            finally { state.generandoImagen = false; }
        }

        /** Imagen del resultado (1080×1350) para compartir. */
        function compartirImagen(p) {
            const m = marcador(p);
            if (!m) return;
            return conImagen(async () => {
                const blob = await imagenResultado({
                    torneo: p.torneo.split(' - ')[0] || 'Cantera Indoor',
                    color: colorTorneo(p.torneoId),
                    fecha: `${p.dia} ${fechaCorta(p.dia)} ${mesDe(p.dia)} · ${p.hora}`,
                    local: p.local,
                    visitor: p.visitor,
                    marcador: m,
                    ganadorShootouts: p.resultado?.ganadorShootouts || null,
                    desempate: desempate(p.torneoId),
                    anotadoresLocal: anotadores(p, 'local'),
                    anotadoresVisitor: anotadores(p, 'visitor'),
                    mvp: p.resultado?.mvp || null,
                });
                await compartirArchivo(blob, `${p.local} vs ${p.visitor}.jpg`, `${p.local} ${m[0]}-${m[1]} ${p.visitor}`);
            });
        }

        /** Imagen de la ficha del jugador (logo + resumen) con el enlace a su ficha. */
        function compartirJugador(j) {
            return conImagen(async () => {
                const datos = {
                    nombre: j.nombre,
                    edad: edad(j.anioNacimiento),
                    equipo: historialAbierto.value.porTorneo[0]?.equipo || equiposDeJugador(j.id)[0]?.equipo || '',
                    partidos: j.partidos || 0,
                    goles: j.goles || 0,
                    promedioGoles: promedioGoles(j),
                    faltas: j.faltas || 0,
                    promedioFaltas: promedioFaltas(j),
                    torneos: j.torneos || 0,
                    campeonatos: j.campeonatos || 0,
                    campeonGoleador: j.campeonGoleador || 0,
                    mvp: j.mvp || 0,
                };
                const blob = await imagenJugador(datos);
                const url = location.origin + urlDe({ seccion: 'jugadores', detalle: { tipo: 'jugador', id: j.id } });
                await compartirArchivo(blob, `${j.nombre} · Cantera Indoor.jpg`, `${j.nombre} · Cantera Indoor`, textoJugador(datos, url));
            });
        }

        const fechaPartido = (ts) => ts ? new Date(ts).toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }) : '';

        return {
            ...toRefs(state),
            CANCHAS, canchaActual, desempate,
            DIAS, semana, iniciales, esEstaSemana, rangoSemana, cambiarSemana, irAEstaSemana, edad, golesDe, ganadorDe, normalizar,
            cambiarTema, oscuroActivo,
            colorTorneo, torneosVisibles, statsPorTorneo,
            vivoActivo, esEnVivo,
            partidosDelDia, cuentaPorDia, estadoPartido, marcador, ganadorPartido, esHoy, fechaCorta, mesDe,
            partidoAbierto, abrirPartido, abrirJugador, abrirVivo, cerrarDetalle,
            jugadoresDelPartido, anotadores, plantilla, historialEntre, posicionEnTabla,
            torneoActual, statsActual, cuadroActual, resultadosRecientes, proximosDelTorneo,
            listaJugadores, jugadoresFiltrados, lideres, jugadorAbierto, equiposDeJugador, promedioGoles, promedioFaltas,
            irATorneo, fechaPartido, historialAbierto, fechaLarga,
            esMiEquipo, elegirMiEquipo, abrirElegirEquipo, torneosParaElegir, miEquipoInfo, descargarCalendario, ocultarPatrocinador,
            detalleVisible, compartirPartido, compartirJugador, compartirTorneo, compartirImagen,
        };
    }
}).mount('#app');

// Permite instalar la web como app y abrirla sin conexión (ver sw.js)
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(e => console.warn('Service worker:', e)));
}
