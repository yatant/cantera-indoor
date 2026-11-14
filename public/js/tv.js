import { db, rtdb } from './firebase-config.js';
import { collection, doc, onSnapshot, query, where } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";
import { ref, onValue } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-database.js";
import { obtenerIdSemana, diaDeHoy, iniciales } from './public-index/utils.js';
import { golesDe, ganadorDe } from './public-index/stats-engine.js';
import { CANCHAS, canchaDe, canchaDeTorneo, jornadaId, enVivoId } from './public-index/canchas.js';
import { RUTA_PATROCINADORES, ROTACION_MS, patrocinadoresDe, activos as patrocinadoresActivos, patrocinadorEnTurno } from './public-index/patrocinadores.js';
import {
    PROMOS, FILAS_TABLA, ANTI_QUEMADO_MS, FALTAS_AVISO,
    minutosPara, textoCuentaRegresiva, tablaConMovimiento, figurasDeTorneo, laminasDeEspera, torneoPorNombre,
    eventosNuevos, eventosIniciales, textoEvento, agregarEventos, claveDePartido, faltasDe,
    goleadoresDelPartido, itemsMarquesina,
} from './public-index/tv-pantalla.js';

const { createApp, reactive, computed, onMounted, toRefs, watch } = Vue;

/**
 * Pantalla de una cancha: tv?cancha=rapido, tv?cancha=mini6 o tv?cancha=f7 (una TV por cancha).
 * Sin `?cancha=` se abre la última cancha elegida en ese aparato (o fútbol rápido la primera vez),
 * así cada TV se configura una sola vez desde el selector en pantalla o con las teclas 1, 2 y 3.
 * La app Android publica el marcador en Realtime Database `en_vivo/{partido|mini6|f7}`:
 * { status: 'live' | 'finished', torneo, local: { nombre, goles, jugadores[] }, visitor: {…}, winner, desempate, mvp: { nombre, equipo }, actualizado }
 *
 * Sin partido, la pantalla de espera es un carrusel (próximos, tabla y figuras de cada torneo,
 * resultados, patrocinador y promo). Abajo corre una marquesina con las otras canchas en vivo.
 */
const CLAVE_CANCHA = 'tvCancha';
const CLAVE_LINEA = 'tvLinea';
const leer = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };
const urlDeCancha = (id) => `${location.pathname}?cancha=${id}`;

const CANCHA = canchaDe(new URLSearchParams(location.search).get('cancha') ?? leer(CLAVE_CANCHA));
guardar(CLAVE_CANCHA, CANCHA.id);
// La dirección siempre muestra la cancha, para poder copiarla o guardarla como favorito en esa TV
history.replaceState(null, '', urlDeCancha(CANCHA.id) + location.hash);
document.title = `Cantera Indoor TV · ${CANCHA.nombre}`;
const OTRAS_CANCHAS = CANCHAS.filter(c => c.id !== CANCHA.id);
const VIVO_CADUCA_MS = 3 * 60 * 60 * 1000;
/**
 * La app borra el resultado final 20 s después de mostrarlo; si se cerró antes de borrarlo,
 * la TV vuelve sola a la pantalla de espera pasado este tiempo (con margen por relojes desfasados).
 */
const FINAL_CADUCA_MS = 90 * 1000;
const DURACION_GOL = 4500;
const COLORES_CONFETI = ['#ef4444', '#f87171', '#fbbf24', '#ffffff', '#0ea5e9', '#d946ef', '#4ade80'];

/** Un marcador en vivo caducado (la app se cerró sin limpiarlo) cuenta como sin partido. */
function estadoDe(p, ahora) {
    if (!p) return 'waiting';
    const edad = p.actualizado ? ahora - new Date(p.actualizado) : 0;
    if (p.status === 'live') return edad > VIVO_CADUCA_MS ? 'waiting' : 'live';
    if (p.status === 'finished') return edad > FINAL_CADUCA_MS ? 'waiting' : 'finished';
    return 'waiting';
}

/** Línea de tiempo guardada en esta TV, para no perder el orden si se recarga a medio partido. */
function lineaGuardada(clave) {
    try {
        const g = JSON.parse(leer(CLAVE_LINEA) || 'null');
        return g?.clave === clave && Array.isArray(g.eventos) ? g.eventos : null;
    } catch { return null; }
}

createApp({
    setup() {
        const state = reactive({
            partido: null,
            jornada: {},
            torneos: [],
            reloj: '',
            gol: null,
            bump: null,
            avisos: [],
            sinConexion: false,
            esPantallaCompleta: false,
            ahora: Date.now(),
            sonido: false,          // el navegador solo permite audio después de un toque o clic
            eligiendoCancha: false,
            patrocinadores: [],     // activos, en el orden del admin (publico/patrocinadores)
            rotacion: Date.now(),   // cambia cada ROTACION_MS para rotar el logo de la barra
            logosRotos: {},         // id → true si su imagen no cargó
            otras: {},              // canchaId → marcador en vivo de las demás canchas
            linea: [],              // eventos del partido en vivo (línea de tiempo)
            alertaFaltas: null,     // 'local' | 'visitor' mientras parpadea su marcador de faltas
            iLamina: 0,             // lámina del carrusel de espera
            pasada: 0,              // vueltas completas del carrusel (rota patrocinador y promo)
            confeti: [],
            desplazamiento: { x: 0, y: 0 },
        });

        let anterior = null;
        const colaGoles = [];
        let mostrandoGol = false;

        const estado = computed(() => estadoDe(state.partido, state.ahora));

        onMounted(() => {
            // Sin conexión = Realtime Database perdió la conexión (.info/connected). Al abrir vale false
            // un momento antes de conectar: solo se avisa si ya había estado conectada.
            let conectadaAntes = false;
            onValue(ref(rtdb, ".info/connected"), snap => {
                if (snap.val() === true) { conectadaAntes = true; state.sinConexion = false; }
                else if (conectadaAntes) state.sinConexion = true;
            });
            onValue(ref(rtdb, `en_vivo/${enVivoId(CANCHA.id)}`), snap => {
                recibirMarcador(snap.val() || null);
            }, e => {
                console.error("Marcador en vivo:", e);
                state.sinConexion = true;
            });
            // Las otras canchas, para la marquesina (Realtime Database no cobra por lectura)
            OTRAS_CANCHAS.forEach(c => {
                onValue(ref(rtdb, `en_vivo/${enVivoId(c.id)}`), snap => {
                    state.otras = { ...state.otras, [c.id]: snap.val() || null };
                }, e => console.error("Marcador de otra cancha:", e));
            });

            onSnapshot(doc(db, "jornadas_semanales", jornadaId(obtenerIdSemana(), CANCHA.id)), snap => {
                state.jornada = snap.data()?.partidos || {};
            }, e => console.error("Jornada:", e));

            // Solo torneos activos y en liguilla (los de temporadas pasadas no gastan lecturas)
            onSnapshot(query(collection(db, "torneos"), where("status", "in", ["activo", "liguilla"])), snap => {
                state.torneos = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(t => canchaDeTorneo(t) === CANCHA.id);
            }, e => console.error("Torneos:", e));

            // Patrocinadores: 1 lectura al abrir y otra cada vez que el admin cambia la lista
            onSnapshot(doc(db, ...RUTA_PATROCINADORES), snap => {
                state.patrocinadores = patrocinadoresActivos(patrocinadoresDe(snap.data()));
            }, e => console.error("Patrocinadores:", e));
            setInterval(() => { state.rotacion = Date.now(); }, ROTACION_MS);

            const tic = () => {
                state.ahora = Date.now();
                state.reloj = new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
            };
            tic();
            setInterval(tic, 1000 * 15);
            window.addEventListener('online', () => { state.sinConexion = false; });
            window.addEventListener('offline', () => { state.sinConexion = true; });
            document.addEventListener('fullscreenchange', () => { state.esPantallaCompleta = !!document.fullscreenElement; });
            document.addEventListener('keydown', teclaCancha);

            // Anti-quemado: el contenido se mueve unos píxeles cada pocos minutos
            setInterval(() => {
                const r = () => Math.round((Math.random() * 2 - 1) * 8);
                state.desplazamiento = { x: r(), y: r() };
            }, ANTI_QUEMADO_MS);

            programarLamina();
            mantenerEncendida();
            // El bloqueo se pierde al cambiar de pestaña o minimizar; se pide de nuevo al volver
            document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') mantenerEncendida(); });
        });

        // ---------- Marcador en vivo y línea de tiempo ----------

        /** Cada evento lleva un número para animar solo los nuevos en la línea de tiempo. */
        const numerar = (linea, eventos) => {
            let n = linea.at(-1)?.n ?? 0;
            return eventos.map(e => ({ ...e, n: ++n }));
        };

        function recibirMarcador(data) {
            if (data?.status === 'live') {
                const clave = claveDePartido(data);
                const seguido = anterior?.status === 'live' && mismoPartido(data, anterior);
                if (seguido) {
                    const nuevos = eventosNuevos(data, anterior);
                    if (nuevos.length) {
                        state.linea = agregarEventos(state.linea, numerar(state.linea, nuevos));
                        guardar(CLAVE_LINEA, JSON.stringify({ clave, eventos: state.linea }));
                        anunciar(nuevos);
                    }
                } else {
                    // Partido nuevo, o la TV se abrió a medio partido
                    state.linea = lineaGuardada(clave) ?? agregarEventos([], numerar([], eventosIniciales(data)));
                    guardar(CLAVE_LINEA, JSON.stringify({ clave, eventos: state.linea }));
                }
            }
            anterior = data ? JSON.parse(JSON.stringify(data)) : null;
            state.partido = data;
        }

        // ---------- Cancha de esta TV ----------

        /** Cambia la cancha de esta TV y la recuerda para la próxima vez que se abra. */
        function cambiarCancha(id) {
            state.eligiendoCancha = false;
            if (id === CANCHA.id) return;
            guardar(CLAVE_CANCHA, id);
            // Se recarga para dejar de escuchar el marcador, la jornada y los torneos de la cancha anterior
            location.href = urlDeCancha(id);
        }

        /** Teclas 1, 2 y 3 (también en el control remoto de muchas TV) eligen la cancha; Esc cierra el selector. */
        function teclaCancha(e) {
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            const n = Number(e.key);
            if (n >= 1 && n <= CANCHAS.length) cambiarCancha(CANCHAS[n - 1].id);
            else if (e.key === 'Escape') state.eligiendoCancha = false;
        }

        // ---------- Pantalla siempre encendida ----------

        let bloqueoPantalla = null;
        async function mantenerEncendida() {
            if (!('wakeLock' in navigator) || bloqueoPantalla) return;
            try {
                bloqueoPantalla = await navigator.wakeLock.request('screen');
                bloqueoPantalla.addEventListener('release', () => { bloqueoPantalla = null; });
            } catch (e) {
                // Sin permiso (p. ej. batería baja); se reintenta al siguiente toque o al volver a la pestaña
                console.warn('No se pudo mantener la pantalla encendida:', e.message);
            }
        }

        // ---------- Sonido ----------

        let audio = null;
        /** Se llama con un toque o clic: los navegadores bloquean el audio hasta entonces. */
        function activarSonido() {
            try {
                audio ??= new (window.AudioContext || window.webkitAudioContext)();
                audio.resume();
                state.sonido = true;
            } catch { /* sin Web Audio */ }
            mantenerEncendida();
        }

        /** Nota corta sintetizada (sin archivos de audio). */
        function nota(frecuencia, inicio, duracion, volumen = 0.25, tipo = 'triangle') {
            const t = audio.currentTime + inicio;
            const osc = audio.createOscillator();
            const vol = audio.createGain();
            osc.type = tipo;
            osc.frequency.setValueAtTime(frecuencia, t);
            vol.gain.setValueAtTime(0.0001, t);
            vol.gain.exponentialRampToValueAtTime(volumen, t + 0.02);
            vol.gain.exponentialRampToValueAtTime(0.0001, t + duracion);
            osc.connect(vol).connect(audio.destination);
            osc.start(t);
            osc.stop(t + duracion + 0.05);
        }

        /** Fanfarria ascendente para un gol. */
        function sonarGol() {
            if (!state.sonido || !audio) return;
            [523, 659, 784].forEach((f, i) => nota(f, i * 0.14, 0.22));
            nota(1047, 0.42, 0.9, 0.3);
            nota(523, 0.42, 0.9, 0.15, 'sawtooth');
        }

        /** Silbato corto para tarjetas y la sexta falta. */
        function sonarTarjeta() {
            if (!state.sonido || !audio) return;
            nota(2100, 0, 0.18, 0.12, 'square');
            nota(2100, 0.24, 0.35, 0.12, 'square');
        }

        /** Acordes de cierre para el resultado final. */
        function sonarFinal() {
            if (!state.sonido || !audio) return;
            [392, 523, 659, 784].forEach((f, i) => nota(f, i * 0.18, 0.5, 0.2));
            nota(1047, 0.8, 1.4, 0.25);
        }

        const mismoPartido = (a, b) =>
            (a.partidoKey && a.partidoKey === b.partidoKey) ||
            (a.local?.nombre === b.local?.nombre && a.visitor?.nombre === b.visitor?.nombre);

        // ---------- Eventos: goles, tarjetas y faltas ----------

        let quitarAlertaFaltas = null;
        function anunciar(eventos) {
            eventos.forEach(e => {
                if (e.tipo === 'gol') colaGoles.push(e);
                else if (e.tipo === 'roja') avisar(textoEvento(e), '#ef4444');
                else if (e.tipo === 'amarilla') avisar(textoEvento(e), '#facc15');
                else if (e.tipo === 'faltas') {
                    avisar(`${e.equipo} llegó a ${FALTAS_AVISO} faltas`, '#ef4444');
                    state.alertaFaltas = e.lado;
                    clearTimeout(quitarAlertaFaltas);
                    quitarAlertaFaltas = setTimeout(() => { state.alertaFaltas = null; }, 6000);
                }
            });
            siguienteGol();
        }

        function siguienteGol() {
            if (mostrandoGol || colaGoles.length === 0) return;
            mostrandoGol = true;
            const g = colaGoles.shift();
            state.gol = g;
            state.bump = g.lado;
            sonarGol();
            setTimeout(() => {
                state.gol = null;
                state.bump = null;
                mostrandoGol = false;
                setTimeout(siguienteGol, 300);
            }, DURACION_GOL);
        }

        function avisar(texto, color) {
            sonarTarjeta();
            const id = Date.now() + Math.random();
            state.avisos.push({ id, texto, color });
            setTimeout(() => { state.avisos = state.avisos.filter(a => a.id !== id); }, 5000);
        }

        // ---------- Resultado final ----------

        /** Confeti en CSS: piezas con posición, color, giro y retraso al azar. */
        function lanzarConfeti() {
            state.confeti = Array.from({ length: 90 }, (_, i) => ({
                id: i,
                left: Math.random() * 100,
                color: COLORES_CONFETI[i % COLORES_CONFETI.length],
                delay: Math.random() * 2.5,
                dur: 3.5 + Math.random() * 3,
                giro: Math.round(Math.random() * 720 - 360),
                ancho: 0.5 + Math.random() * 0.6,
                deriva: Math.round(Math.random() * 16 - 8),
            }));
        }

        watch(estado, (nuevo, viejo) => {
            if (nuevo === 'finished') {
                lanzarConfeti();
                sonarFinal();
            } else state.confeti = [];
            // Al terminar un partido, el carrusel empieza por la tabla ya actualizada de su torneo
            if (nuevo === 'waiting' && viejo !== 'waiting') {
                const t = torneoPorNombre(state.torneos, anterior?.torneo || ultimoTorneo);
                const i = t ? laminas.value.findIndex(l => l.id === 'tabla:' + t.id) : -1;
                state.iLamina = Math.max(0, i);
                programarLamina();
            }
        });
        let ultimoTorneo = null;
        watch(() => state.partido?.torneo, (t) => { if (t) ultimoTorneo = t; });

        // ---------- Helpers de la vista ----------

        const faltas = (lado) => faltasDe(state.partido, lado);

        /** Goleadores primero; expulsados al final. */
        const ordenados = (lado) => [...(state.partido?.[lado]?.jugadores || [])]
            .sort((a, b) => (a.rojas ? 1 : 0) - (b.rojas ? 1 : 0) || (b.goles || 0) - (a.goles || 0));

        const anotadores = (lado) => goleadoresDelPartido(state.partido, lado);

        const diaHoy = diaDeHoy();

        /** Partidos de hoy que faltan por jugar, a partir de la hora actual (con 30 min de margen). */
        const proximos = computed(() => {
            const ahora = new Date(state.ahora);
            const minutos = ahora.getHours() * 60 + ahora.getMinutes() - 30;
            const esDomingo = ahora.getDay() === 0;
            return Object.entries(state.jornada)
                .map(([key, v]) => ({
                    key,
                    dia: key.split('-')[0],
                    hora: key.split('-').slice(1).join('-'),
                    local: v.local?.nombre, visitor: v.visitor?.nombre, torneo: v.nombreTorneo,
                    finalizado: v.status === 'finalizado',
                }))
                .filter(p => p.dia === diaHoy && p.visitor && !p.finalizado)
                .filter(p => {
                    if (esDomingo) return true;
                    const [h, m] = p.hora.split(':').map(Number);
                    return h * 60 + m >= minutos;
                })
                .sort((a, b) => a.hora.localeCompare(b.hora))
                .slice(0, 4)
                .map(p => ({ ...p, falta: esDomingo ? null : textoCuentaRegresiva(minutosPara(p.hora, ahora)) }));
        });

        /** Los 5 partidos terminados más recientes de los torneos de esta cancha. */
        const ultimos = computed(() =>
            state.torneos.flatMap(t => (t.games || []).map(g => ({ ...g, torneo: t.nombre })))
                .filter(g => g.timestamp && g.local?.nombre && g.visitor?.nombre)
                .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
                .slice(0, 5)
                .map(g => ({
                    key: g.timestamp + g.local.nombre,
                    local: g.local.nombre,
                    visitor: g.visitor.nombre,
                    golesLocal: golesDe(g.local),
                    golesVisitor: golesDe(g.visitor),
                    ganador: ganadorDe(g),
                    shootouts: !!g.ganadorShootouts,
                    mvp: g.mvp?.nombre || null,
                    torneo: g.torneo,
                    cuando: cuando(g.timestamp),
                })));

        /** "Hoy 21:20", "Ayer 19:40" o "lun 2 nov". */
        function cuando(ts) {
            const f = new Date(ts);
            const hoy = new Date(state.ahora);
            const dias = Math.round((new Date(hoy.toDateString()) - new Date(f.toDateString())) / 86400000);
            const hora = f.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
            if (dias === 0) return `Hoy ${hora}`;
            if (dias === 1) return `Ayer ${hora}`;
            return f.toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');
        }

        const pantallaCompleta = () => {
            activarSonido();
            if (document.fullscreenElement) document.exitFullscreen();
            else document.documentElement.requestFullscreen?.();
        };

        // ---------- Patrocinadores ----------
        const logosVisibles = computed(() => state.patrocinadores.filter(p => !state.logosRotos[p.id]));
        /** Logo de la barra superior: rota entre los patrocinadores cada pocos segundos. */
        const patrocinador = computed(() => patrocinadorEnTurno(logosVisibles.value, state.rotacion));
        const logoRoto = (id) => { state.logosRotos = { ...state.logosRotos, [id]: true }; };

        // ---------- Carrusel de espera ----------

        const laminas = computed(() => laminasDeEspera({
            proximos: proximos.value, ultimos: ultimos.value, torneos: state.torneos,
            patrocinadores: logosVisibles.value.length,
        }));
        const lamina = computed(() => laminas.value[state.iLamina % laminas.value.length]);
        const torneoLamina = computed(() => state.torneos.find(t => t.id === lamina.value?.torneoId) || null);
        const tablaLamina = computed(() => {
            if (lamina.value?.tipo !== 'tabla' || !torneoLamina.value) return null;
            const r = tablaConMovimiento(torneoLamina.value, state.ahora);
            return { ...r, filas: r.filas.slice(0, FILAS_TABLA), mas: Math.max(0, r.filas.length - FILAS_TABLA) };
        });
        const figurasLamina = computed(() =>
            lamina.value?.tipo === 'figuras' && torneoLamina.value ? figurasDeTorneo(torneoLamina.value) : null);
        /** El patrocinador grande y la promo cambian en cada vuelta del carrusel. */
        const patrocinadorLamina = computed(() => {
            const l = logosVisibles.value;
            return l.length ? l[state.pasada % l.length] : null;
        });
        const promo = computed(() => PROMOS[state.pasada % PROMOS.length]);
        const host = location.host;

        let temporizadorLamina = null;
        function programarLamina() {
            clearTimeout(temporizadorLamina);
            temporizadorLamina = setTimeout(() => {
                // Solo avanza en la pantalla de espera; en vivo se queda esperando
                if (estado.value === 'waiting') {
                    const n = laminas.value.length;
                    const siguiente = (state.iLamina % n) + 1;
                    if (siguiente >= n) state.pasada++;
                    state.iLamina = siguiente % n;
                }
                programarLamina();
            }, lamina.value?.dur || 12000);
        }

        // ---------- Marquesina ----------

        const marquesina = computed(() => itemsMarquesina({
            otras: OTRAS_CANCHAS.map(c => ({ cancha: c, partido: estadoDe(state.otras[c.id], state.ahora) === 'live' ? state.otras[c.id] : null })),
            proximos: estado.value === 'waiting' ? [] : proximos.value,
            ultimos: ultimos.value,
            patrocinadores: logosVisibles.value,
        }));
        /** La velocidad no cambia con el largo: unos 9 s por elemento. */
        const duracionMarquesina = computed(() => `${Math.max(20, marquesina.value.length * 9)}s`);

        const iconoEvento = { gol: 'fa-solid fa-futbol', amarilla: 'tarjeta y', roja: 'tarjeta r', faltas: 'fa-solid fa-triangle-exclamation' };

        return {
            ...toRefs(state), cancha: CANCHA, canchas: CANCHAS, cambiarCancha, estado, faltas, ordenados, anotadores,
            proximos, ultimos, diaHoy, iniciales, pantallaCompleta, activarSonido, logosVisibles, patrocinador, logoRoto,
            laminas, lamina, torneoLamina, tablaLamina, figurasLamina, patrocinadorLamina, promo, host,
            marquesina, duracionMarquesina, textoEvento, iconoEvento, FALTAS_AVISO,
        };
    }
}).mount('#app');
