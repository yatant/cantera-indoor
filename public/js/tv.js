import { db, rtdb } from './firebase-config.js';
import { collection, doc, getDoc, getDocFromCache, getDocs, getDocsFromCache, onSnapshot, query, where, orderBy, limit } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";
import { ref, onValue } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-database.js";
import { obtenerIdSemana, diaDeJuego, iniciales, DIAS } from './public-index/utils.js';
import { ESQUEMA } from './admin/comun/horarios.js';
import { golesDe, ganadorDe, cuadroLiguilla } from './public-index/stats-engine.js';
import { tablasGrupos } from './public-index/torneo-corto.js';
import { CANCHAS, canchaDe, canchaDeTorneo, jornadaId, enVivoId } from './public-index/canchas.js';
import { expandirTorneo } from './public-index/partidos-compactos.js';
import { escucharConVersion, almacenVersiones, VERSION_TORNEOS, VERSION_JORNADAS } from './public-index/versiones.js';
import { RUTA_PATROCINADORES, patrocinadoresDe, activos as patrocinadoresActivos } from './public-index/patrocinadores.js';
import {
    PROMOS, FILAS_TABLA, ANTI_QUEMADO_MS, FALTAS_AVISO,
    minutosPara, textoCuentaRegresiva, tablaConMovimiento, figurasDeTorneo, laminasDeEspera, torneoPorNombre,
    eventosNuevos, eventosIniciales, textoEvento, agregarEventos, claveDePartido, faltasDe,
    goleadoresDelPartido, itemsMarquesina,
    PREVIA_MIN, REVISAR_VERSION_MS, previaDePartido, recordsDeTorneos, esHorarioNocturno, esquemaConJornada, proximaApertura, firmaDeTexto,
    copaParaTV, COPA_CADA_MS,
} from './public-index/tv-pantalla.js';
import { canchaDeTV, sinNocturnoTV, rutaTV } from './public-index/rutas.js';

const { createApp, reactive, computed, onMounted, toRefs, watch } = Vue;

/**
 * Pantalla de una cancha: /tv/rapido, /tv/mini6 o /tv/f7 (una TV por cancha; también lee el ?cancha= de antes).
 * Sin cancha se abre la última cancha elegida en ese aparato (o fútbol rápido la primera vez),
 * así cada TV se configura una sola vez desde el selector en pantalla o con las teclas 1, 2 y 3.
 * La app Android publica el marcador en Realtime Database `en_vivo/{partido|mini6|f7}`:
 * { status: 'live' | 'finished', torneo, local: { nombre, goles, jugadores[] }, visitor: {…}, winner, desempate, mvp: { nombre, equipo }, actualizado }
 *
 * Sin partido, la pantalla de espera es un carrusel (próximos, tabla y figuras de cada torneo,
 * resultados, patrocinador y promo; antes del siguiente partido, su previa). Abajo corre una
 * marquesina con las otras canchas en vivo, rachas y récords. Fuera del horario de la cancha entra en
 * modo nocturno (`/tv/{cancha}/sin-nocturno` lo desactiva). Se recarga sola si hay versión nueva o cambia el día.
 */
const CLAVE_CANCHA = 'tvCancha';
const CLAVE_LINEA = 'tvLinea';
const leer = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };

const SIN_NOCTURNO_URL = sinNocturnoTV(location.pathname, location.search);
const CANCHA = canchaDe(canchaDeTV(location.pathname, location.search) ?? leer(CLAVE_CANCHA));
guardar(CLAVE_CANCHA, CANCHA.id);
// La dirección siempre muestra la cancha, para poder copiarla o guardarla como favorito en esa TV
history.replaceState(null, '', rutaTV(CANCHA.id, SIN_NOCTURNO_URL) + location.hash);
document.title = `Cantera Indoor TV · ${CANCHA.nombre}`;
const OTRAS_CANCHAS = CANCHAS.filter(c => c.id !== CANCHA.id);
const VIVO_CADUCA_MS = 3 * 60 * 60 * 1000;
/**
 * La app borra el resultado final 20 s después de mostrarlo; si se cerró antes de borrarlo,
 * la TV vuelve sola a la pantalla de espera pasado este tiempo (con margen por relojes desfasados).
 */
const FINAL_CADUCA_MS = 90 * 1000;
const DURACION_GOL = 4500;
/** Domingo a sábado, como Date.getDay (DIAS no trae domingo: la semana de juego es de lunes a sábado). */
const DIAS_SEMANA = ['Domingo', ...DIAS];
/** Archivos de la TV: si alguno cambia en el servidor, hay versión nueva. */
const ARCHIVOS_VERSION = [location.pathname, '/js/tv.js', '/js/public-index/tv-pantalla.js', '/js/public-index/stats-engine.js',
    '/js/public-index/utils.js', '/js/public-index/canchas.js', '/js/public-index/patrocinadores.js', '/js/admin/comun/horarios.js', '/css/cantera.css', '/css/tv.css'];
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

const app = createApp({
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
            copa: null,             // Copa Cantera (el juego): { top, goleadores }, cada 2 horas
            logosRotos: {},         // id → true si su imagen no cargó
            otras: {},              // canchaId → marcador en vivo de las demás canchas
            linea: [],              // eventos del partido en vivo (línea de tiempo)
            alertaFaltas: null,     // 'local' | 'visitor' mientras parpadea su marcador de faltas
            iLamina: 0,             // lámina del carrusel de espera
            pasada: 0,              // vueltas completas del carrusel (rota patrocinador y promo)
            confeti: [],
            desplazamiento: { x: 0, y: 0 },
            posNocturno: { x: 50, y: 50 }, // en %, se mueve cada minuto en modo nocturno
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

            // Jornada y torneos con su versión en Realtime Database (public-index/versiones.js): si no cambiaron
            // desde la última descarga, de la copia local; así encender o recargar la TV no vuelve a cobrar lecturas
            const versiones = almacenVersiones('versiones-publico');
            const suscribirVersion = (clave) => (cb, alFallar) =>
                onValue(ref(rtdb, `versiones/${clave}`), (snap) => cb(snap.val()), (e) => { console.warn('Versión:', e); alFallar?.(e); });
            const idJornada = jornadaId(obtenerIdSemana(), CANCHA.id);
            const refJornada = doc(db, "jornadas_semanales", idJornada);
            const ponerJornada = (snap) => { state.jornada = snap.data()?.partidos || {}; };
            escucharConVersion({
                suscribirVersion: suscribirVersion(VERSION_JORNADAS), clave: 'jornada:' + idJornada, guardado: versiones,
                abrir: (alServidor) => onSnapshot(refJornada, { includeMetadataChanges: true }, snap => {
                    if (!snap.metadata.fromCache) alServidor();
                    ponerJornada(snap);
                }, e => console.error("Jornada:", e)),
                desdeCopia: () => getDocFromCache(refJornada).then(snap => { ponerJornada(snap); return true; }, () => false),
            });

            // Solo torneos activos y en liguilla (los de temporadas pasadas no gastan lecturas)
            const consultaTorneos = query(collection(db, "torneos"), where("status", "in", ["activo", "liguilla"]));
            const ponerTorneos = (snap) => {
                state.torneos = snap.docs.map(d => expandirTorneo({ id: d.id, ...d.data() })).filter(t => canchaDeTorneo(t) === CANCHA.id);
            };
            escucharConVersion({
                suscribirVersion: suscribirVersion(VERSION_TORNEOS), clave: 'torneos', guardado: versiones,
                abrir: (alServidor) => onSnapshot(consultaTorneos, { includeMetadataChanges: true }, snap => {
                    if (!snap.metadata.fromCache) alServidor();
                    ponerTorneos(snap);
                }, e => console.error("Torneos:", e)),
                desdeCopia: () => getDocsFromCache(consultaTorneos).then(snap => { if (snap.empty) return false; ponerTorneos(snap); return true; }),
            });

            // Patrocinadores: 1 lectura al abrir y otra cada vez que el admin cambia la lista
            onSnapshot(doc(db, ...RUTA_PATROCINADORES), snap => {
                state.patrocinadores = patrocinadoresActivos(patrocinadoresDe(snap.data()));
            }, e => console.error("Patrocinadores:", e));

            // Copa Cantera (el juego): top 5 y goleadores cada 2 horas (5 a 7 lecturas, sin escuchar cambios)
            const cargarCopa = async () => {
                try {
                    const [top, gol] = await Promise.all([
                        getDocs(query(collection(db, 'juego_puntuaciones'), orderBy('puntos', 'desc'), limit(5))),
                        getDoc(doc(db, 'juego', 'goleadores')),
                    ]);
                    const goles = gol.get('goles') || {};
                    let nombres = {};
                    if (Object.keys(goles).length) {
                        // Solo las fichas (jugadores/{id}) de los 8 con más goles: la TV muestra 5 (1 lectura cada una)
                        const ids = Object.entries(goles).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id]) => id);
                        const fichas = await Promise.all(ids.map(id => getDoc(doc(db, 'jugadores', id)).catch(() => null)));
                        nombres = Object.fromEntries(fichas.filter(f => f?.exists()).map(f => [f.id, f.get('nombre')]).filter(([, n]) => n));
                    }
                    state.copa = copaParaTV(top.docs.map(d => d.data()), goles, nombres);
                } catch (e) { console.warn('Copa Cantera:', e); }
            };
            cargarCopa();
            setInterval(cargarCopa, COPA_CADA_MS);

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

            // Modo nocturno: el bloque del reloj cambia de lugar cada minuto (protector de pantalla)
            setInterval(() => {
                if (nocturno.value) state.posNocturno = { x: 25 + Math.random() * 50, y: 25 + Math.random() * 45 };
            }, 60 * 1000);

            revisarVersion(true);
            setInterval(() => revisarVersion(false), REVISAR_VERSION_MS);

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

        // ---------- Actualización automática ----------

        const diaDeCarga = new Date().toDateString();
        let firmaInicial = null;
        let recargaPendiente = false;

        async function firmaActual() {
            const textos = await Promise.all(ARCHIVOS_VERSION.map(u =>
                fetch(u, { cache: 'no-store' }).then(r => (r.ok ? r.text() : Promise.reject(new Error(u))))));
            return firmaDeTexto(textos.join('\n'));
        }

        /** Nunca recarga a media jugada: espera a la pantalla de espera (o al modo nocturno). */
        const puedeRecargar = () => estado.value === 'waiting' && !state.gol && !state.eligiendoCancha;
        function recargarSiToca() {
            if (recargaPendiente && puedeRecargar()) location.reload();
        }

        /** Recarga si se publicó una versión nueva o cambió el día (la jornada es de la semana en curso). */
        async function revisarVersion(primera) {
            try {
                const firma = await firmaActual();
                if (primera || firmaInicial == null) firmaInicial = firma;
                else if (firma !== firmaInicial) recargaPendiente = true;
            } catch { /* sin conexión: se intenta en la siguiente vuelta */ }
            if (!primera && new Date().toDateString() !== diaDeCarga) recargaPendiente = true;
            recargarSiToca();
        }

        // ---------- Cancha de esta TV ----------

        /** Cambia la cancha de esta TV y la recuerda para la próxima vez que se abra. */
        function cambiarCancha(id) {
            state.eligiendoCancha = false;
            if (id === CANCHA.id) return;
            guardar(CLAVE_CANCHA, id);
            // Se recarga para dejar de escuchar el marcador, la jornada y los torneos de la cancha anterior
            location.href = rutaTV(id, SIN_NOCTURNO_URL);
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
            recargarSiToca();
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

        /** Día de la jornada (los domingos sin partidos ya muestra el lunes). */
        const diaHoy = computed(() => diaDeJuego(state.jornada, new Date(state.ahora)));

        /** Partidos de hoy que faltan por jugar, a partir de la hora actual (con 30 min de margen). */
        const proximos = computed(() => {
            const ahora = new Date(state.ahora);
            const minutos = ahora.getHours() * 60 + ahora.getMinutes() - 30;
            const esDomingo = ahora.getDay() === 0 && diaHoy.value !== 'Domingo';
            return Object.entries(state.jornada)
                .map(([key, v]) => ({
                    key,
                    dia: key.split('-')[0],
                    hora: key.split('-').slice(1).join('-'),
                    local: v.local?.nombre, visitor: v.visitor?.nombre, torneo: v.nombreTorneo,
                    finalizado: v.status === 'finalizado',
                }))
                .filter(p => p.dia === diaHoy.value && p.visitor && !p.finalizado)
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
        const logoRoto = (id) => { state.logosRotos = { ...state.logosRotos, [id]: true }; };

        // ---------- Carrusel de espera ----------

        /** Previa del siguiente partido: sale PREVIA_MIN minutos antes y hasta que empieza. */
        const previa = computed(() => {
            const p = proximos.value[0];
            if (!p || !p.falta) return null;
            const min = minutosPara(p.hora, new Date(state.ahora));
            if (min == null || min > PREVIA_MIN || min < -15) return null;
            const datos = previaDePartido(torneoPorNombre(state.torneos, p.torneo), p.local, p.visitor);
            return datos && { ...datos, hora: p.hora, falta: p.falta };
        });

        const laminas = computed(() => laminasDeEspera({
            proximos: proximos.value, ultimos: ultimos.value, torneos: state.torneos,
            patrocinadores: logosVisibles.value.length, previa: !!previa.value, copa: !!state.copa,
        }));
        const lamina = computed(() => laminas.value[state.iLamina % laminas.value.length]);
        const torneoLamina = computed(() => state.torneos.find(t => t.id === lamina.value?.torneoId) || null);
        const tablaLamina = computed(() => {
            if (lamina.value?.tipo !== 'tabla' || !torneoLamina.value) return null;
            const r = tablaConMovimiento(torneoLamina.value, state.ahora);
            return { ...r, filas: r.filas.slice(0, FILAS_TABLA), mas: Math.max(0, r.filas.length - FILAS_TABLA) };
        });
        const gruposLamina = computed(() => (lamina.value?.tipo === 'grupos' && torneoLamina.value ? tablasGrupos(torneoLamina.value) : null));
        const llaveLamina = computed(() => (lamina.value?.tipo === 'llave' && torneoLamina.value ? cuadroLiguilla(torneoLamina.value) : null));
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

        /** Rachas y récords: solo cambian cuando cambian los torneos. */
        const records = computed(() => recordsDeTorneos(state.torneos, Date.now()));

        const marquesina = computed(() => itemsMarquesina({
            otras: OTRAS_CANCHAS.map(c => ({ cancha: c, partido: estadoDe(state.otras[c.id], state.ahora) === 'live' ? state.otras[c.id] : null })),
            proximos: estado.value === 'waiting' ? [] : proximos.value,
            ultimos: ultimos.value,
            patrocinadores: logosVisibles.value,
            records: records.value,
        }));
        /** La velocidad no cambia con el largo: unos 9 s por elemento. */
        const duracionMarquesina = computed(() => `${Math.max(20, marquesina.value.length * 9)}s`);

        // ---------- Modo nocturno ----------

        /** Horas de juego del día real: el esquema de la cancha más los partidos de la jornada de hoy. */
        const horasHoy = computed(() => {
            const dia = DIAS_SEMANA[new Date(state.ahora).getDay()];
            const deJornada = Object.keys(state.jornada).filter(k => k.split('-')[0] === dia).map(k => k.split('-').slice(1).join('-'));
            return [...(ESQUEMA[dia] || []), ...deJornada];
        });
        const nocturno = computed(() => !SIN_NOCTURNO_URL && estado.value === 'waiting' && esHorarioNocturno(state.ahora, horasHoy.value));
        const apertura = computed(() => {
            const a = proximaApertura(state.ahora, esquemaConJornada(state.ahora, ESQUEMA, state.jornada, DIAS_SEMANA), DIAS_SEMANA);
            if (!a) return null;
            return a.hoy ? `Abrimos hoy a las ${a.hora}` : `Abrimos el ${a.dia.toLowerCase()} a las ${a.hora}`;
        });

        const iconoEvento = { gol: 'fa-solid fa-futbol', amarilla: 'tarjeta y', roja: 'tarjeta r', faltas: 'fa-solid fa-triangle-exclamation' };

        return {
            ...toRefs(state), cancha: CANCHA, canchas: CANCHAS, cambiarCancha, estado, faltas, ordenados, anotadores,
            proximos, ultimos, diaHoy, iniciales, pantallaCompleta, activarSonido, logosVisibles, logoRoto,
            laminas, lamina, torneoLamina, tablaLamina, gruposLamina, llaveLamina, figurasLamina, patrocinadorLamina, promo, host,
            marquesina, duracionMarquesina, textoEvento, iconoEvento, FALTAS_AVISO, previa, nocturno, apertura,
        };
    }
});
// Los errores que Vue atrapa también se reportan (errores-web.js)
app.config.errorHandler = (e) => (window.reportarError ? window.reportarError(e) : console.error(e));
app.mount('#app');
