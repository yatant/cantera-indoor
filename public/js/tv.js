import { db } from './firebase-config.js';
import { collection, doc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { obtenerIdSemana, diaDeHoy, iniciales } from './public-index/utils.js';
import { golesDe, ganadorDe } from './public-index/stats-engine.js';

const { createApp, reactive, computed, onMounted, toRefs } = Vue;

/**
 * Pantalla de la cancha. La app Android publica el marcador en Firestore `en_vivo/partido`:
 * { status: 'live' | 'finished', torneo, local: { nombre, goles, jugadores[] }, visitor: {…}, winner, actualizado }
 */
const VIVO_CADUCA_MS = 3 * 60 * 60 * 1000;
/**
 * La app borra el resultado final 20 s después de mostrarlo; si se cerró antes de borrarlo,
 * la TV vuelve sola a la pantalla de espera pasado este tiempo (con margen por relojes desfasados).
 */
const FINAL_CADUCA_MS = 90 * 1000;
const DURACION_GOL = 4500;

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

        });

        let anterior = null;
        const colaGoles = [];
        let mostrandoGol = false;

        const estado = computed(() => {
            const p = state.partido;
            if (!p) return 'waiting';
            const edad = p.actualizado ? state.ahora - new Date(p.actualizado) : 0;
            if (p.status === 'live') return edad > VIVO_CADUCA_MS ? 'waiting' : 'live';
            if (p.status === 'finished') return edad > FINAL_CADUCA_MS ? 'waiting' : 'finished';
            return 'waiting';
        });

        onMounted(() => {
            onSnapshot(doc(db, "en_vivo", "partido"), { includeMetadataChanges: true }, snap => {
                state.sinConexion = snap.metadata.fromCache && !navigator.onLine;
                const data = snap.data() || null;
                if (data?.status === 'live' && anterior?.status === 'live' && mismoPartido(data, anterior)) {
                    detectarEventos(data, anterior);
                }
                anterior = data ? JSON.parse(JSON.stringify(data)) : null;
                state.partido = data;
            }, e => {
                console.error("Marcador en vivo:", e);
                state.sinConexion = true;
            });

            onSnapshot(doc(db, "jornadas_semanales", obtenerIdSemana()), snap => {
                state.jornada = snap.data()?.partidos || {};
            }, e => console.error("Jornada:", e));

            onSnapshot(collection(db, "torneos"), snap => {
                state.torneos = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            }, e => console.error("Torneos:", e));

            const tic = () => {
                state.ahora = Date.now();
                state.reloj = new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
            };
            tic();
            setInterval(tic, 1000 * 15);
            window.addEventListener('online', () => { state.sinConexion = false; });
            window.addEventListener('offline', () => { state.sinConexion = true; });
            document.addEventListener('fullscreenchange', () => { state.esPantallaCompleta = !!document.fullscreenElement; });

            mantenerEncendida();
            // El bloqueo se pierde al cambiar de pestaña o minimizar; se pide de nuevo al volver
            document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') mantenerEncendida(); });
        });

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

        /** Silbato corto para tarjetas. */
        function sonarTarjeta() {
            if (!state.sonido || !audio) return;
            nota(2100, 0, 0.18, 0.12, 'square');
            nota(2100, 0.24, 0.35, 0.12, 'square');
        }

        const mismoPartido = (a, b) =>
            (a.partidoKey && a.partidoKey === b.partidoKey) ||
            (a.local?.nombre === b.local?.nombre && a.visitor?.nombre === b.visitor?.nombre);

        // ---------- Eventos: goles y tarjetas ----------

        function detectarEventos(nuevo, viejo) {
            ['local', 'visitor'].forEach(lado => {
                const antes = Object.fromEntries((viejo[lado]?.jugadores || []).map(j => [j.jugadorId || j.nombre, j]));
                let golesDeJugadores = 0;
                (nuevo[lado]?.jugadores || []).forEach(j => {
                    const prev = antes[j.jugadorId || j.nombre] || {};
                    const g = (j.goles || 0) - (prev.goles || 0);
                    for (let i = 0; i < g; i++) colaGoles.push({ lado, jugador: j.nombre, equipo: nuevo[lado].nombre });
                    if (g > 0) golesDeJugadores += g;
                    if ((j.rojas || 0) > (prev.rojas || 0)) avisar(`Roja · ${j.nombre}`, '#ef4444');
                    else if ((j.amarillas || 0) > (prev.amarillas || 0)) avisar(`Amarilla · ${j.nombre}`, '#facc15');
                });
                // Por si el marcador sube sin un jugador identificado
                const extra = (nuevo[lado]?.goles || 0) - (viejo[lado]?.goles || 0) - golesDeJugadores;
                for (let i = 0; i < extra; i++) colaGoles.push({ lado, jugador: null, equipo: nuevo[lado].nombre });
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

        // ---------- Helpers de la vista ----------

        const faltas = (lado) => (state.partido?.[lado]?.jugadores || []).reduce((s, j) => s + (j.faltas || 0), 0);

        /** Goleadores primero; expulsados al final. */
        const ordenados = (lado) => [...(state.partido?.[lado]?.jugadores || [])]
            .sort((a, b) => (a.rojas ? 1 : 0) - (b.rojas ? 1 : 0) || (b.goles || 0) - (a.goles || 0));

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
                .slice(0, 3);
        });

        /** Los 3 partidos terminados más recientes de todos los torneos. */
        const ultimos = computed(() =>
            state.torneos.flatMap(t => (t.games || []).map(g => ({ ...g, torneo: t.nombre })))
                .filter(g => g.timestamp && g.local?.nombre && g.visitor?.nombre)
                .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
                .slice(0, 3)
                .map(g => ({
                    key: g.timestamp + g.local.nombre,
                    local: g.local.nombre,
                    visitor: g.visitor.nombre,
                    golesLocal: golesDe(g.local),
                    golesVisitor: golesDe(g.visitor),
                    ganador: ganadorDe(g),
                    shootouts: !!g.ganadorShootouts,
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

        return { ...toRefs(state), estado, faltas, ordenados, proximos, ultimos, diaHoy, iniciales, pantallaCompleta, activarSonido };
    }
}).mount('#app');
