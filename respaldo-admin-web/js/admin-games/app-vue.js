import { rtdb, db } from '../firebase-config.js';
import { ref as rtRef, set, remove, get } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js";
import { doc, getDoc, updateDoc, arrayUnion } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { obtenerIdSemana } from '../admin-wEk/config.js';

const { createApp, ref, reactive, computed, onMounted } = Vue;

// --- COMPONENTE PLAYER CARD ---
const PlayerCard = {
    template: '#player-card-template',
    props: ['player'],
    emits: ['update'],
    setup(props, { emit }) {
        const updateStat = (stat, delta) => {
            if (!props.player.asistencia && delta > 0) props.player.asistencia = true;
            props.player[stat] = Math.max(0, (props.player[stat] || 0) + delta);
            
            if (stat === 'faltas') {
                if (props.player.faltas === 3 && props.player.amarillas < 1) props.player.amarillas = 1;
                if (props.player.faltas >= 6) props.player.rojas = 1;
            }
            emit('update');
        };

        const addTarjeta = (tipo) => {
            if (!props.player.asistencia) return;
            if (tipo === 'amarilla') {
                props.player.amarillas = (props.player.amarillas || 0) + 1;
                if (props.player.amarillas >= 2) {
                    props.player.rojas = 1;
                    props.player.amarillas = 0;
                }
            } else {
                props.player.rojas = 1;
            }
            emit('update');
        };

        const quitarTarjeta = (tipo) => {
            props.player[tipo] = Math.max(0, (props.player[tipo] || 0) - 1);
            emit('update');
        };

        const resetStatsIfAbsent = () => {
            if (!props.player.asistencia) {
                props.player.goles = 0;
                props.player.faltas = 0;
                props.player.amarillas = 0;
                props.player.rojas = 0;
            }
            emit('update');
        };

        return { updateStat, addTarjeta, quitarTarjeta, resetStatsIfAbsent };
    }
};

// --- APP PRINCIPAL ---
export default {
    components: {
        'player-card': PlayerCard
    },
    template: `
    <div>
        <!-- NAVBAR DÍAS -->
        <nav class="bg-white/80 backdrop-blur-md border-b border-slate-200 sticky top-0 z-20">
            <div class="flex p-2 gap-2 max-w-5xl mx-auto overflow-x-auto no-scrollbar">
                <button v-for="dia in diasSemana" :key="dia" @click="cambiarDia(dia)" class="flex-1 py-3 px-4 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all" :class="diaSeleccionado === dia ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:bg-slate-50'">{{ dia }}</button>
            </div>
        </nav>

        <!-- GRID PARTIDOS -->
        <div class="max-w-7xl mx-auto p-6">
            <div v-if="loading" class="text-center py-20 text-slate-400 font-bold">Cargando...</div>
            <div v-else-if="partidosFiltrados.length === 0" class="text-center py-20 text-slate-400 font-bold">No hay partidos para el {{ diaSeleccionado }}</div>
            <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                <div v-for="p in partidosFiltrados" :key="p.key" @click="!p.finalizado && abrirModal(p)" class="p-6 rounded-2xl border transition-all flex flex-col justify-betwEn min-h-[160px]" :class="p.finalizado ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed' : 'bg-white border-slate-200 hover:shadow-lg hover:-translate-y-1 cursor-pointer'">
                    <div class="flex justify-betwEn items-start">
                        <span class="text-xs font-bold bg-slate-100 text-slate-600 px-2 py-1 rounded-md">{{ p.hora }}</span>
                        <span class="text-xs font-bold text-indigo-600">{{ p.nombreTorneo || 'LIBRE' }}</span>
                    </div>
                    <div class="text-center my-2">
                        <p class="font-bold text-lg">{{ p.local.nombre }}</p>
                        <p class="text-sm text-slate-400 my-1">vs</p>
                        <p class="font-bold text-lg">{{ p.visitor.nombre }}</p>
                    </div>
                    <div class="text-center text-xs font-bold" :class="p.finalizado ? 'text-grEn-600' : 'text-slate-400'">{{ p.finalizado ? 'Finalizado' : 'Pendiente' }}</div>
                </div>
            </div>
        </div>

        <!-- MODAL PARTIDO -->
        <div v-if="partidoActivo" class="fixed inset-0 z-50 bg-slate-900 flex flex-col">
            <div class="shrink-0 px-6 py-4 border-b border-slate-800 flex items-center justify-betwEn">
                <span class="text-[10px] font-black tracking-[0.3em] uppercase text-indigo-400">{{ partidoActivo.nombreTorneo }}</span>
                <div class="flex items-center gap-6 text-white">
                    <h3 class="text-2xl font-900 uppercase italic">{{ partidoActivo.local.nombre }}</h3>
                    <div class="text-6xl font-900 italic">{{ totalGoles('local') }}</div>
                    <span class="text-2xl text-slate-600">-</span>
                    <div class="text-6xl font-900 italic">{{ totalGoles('visitor') }}</div>
                    <h3 class="text-2xl font-900 uppercase italic">{{ partidoActivo.visitor.nombre }}</h3>
                </div>
                <button @click="cerrarModal" class="text-slate-500 hover:text-white transition-colors text-2xl">&times;</button>
            </div>
            <div class="flex-1 grid grid-cols-2 gap-px bg-slate-800 overflow-y-auto">
                <div class="bg-slate-900 p-6">
                    <div class="flex gap-2 mb-4">
                        <input v-model="nuevoJugador.local" @keyup.enter="agregarRefuerzo('local')" placeholder="REFUERZO..." class="flex-1 text-xs px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white font-bold uppercase placeholder:text-slate-600">
                        <button @click="agregarRefuerzo('local')" class="bg-indigo-600 text-white w-10 h-10 rounded-lg font-black">+</button>
                    </div>
                    <div class="space-y-2"><player-card v-for="(j, idx) in jugadores.local" :key="idx" :player="j" @update="syncLive"></player-card></div>
                </div>
                <div class="bg-slate-900 p-6">
                    <div class="flex gap-2 mb-4">
                        <input v-model="nuevoJugador.visitor" @keyup.enter="agregarRefuerzo('visitor')" placeholder="REFUERZO..." class="flex-1 text-xs px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white font-bold uppercase placeholder:text-slate-600">
                        <button @click="agregarRefuerzo('visitor')" class="bg-indigo-600 text-white w-10 h-10 rounded-lg font-black">+</button>
                    </div>
                    <div class="space-y-2"><player-card v-for="(j, idx) in jugadores.visitor" :key="idx" :player="j" @update="syncLive"></player-card></div>
                </div>
            </div>
            <div class="shrink-0 p-4 border-t border-slate-800 bg-slate-900/50">
                <div v-if="mostrarShootout" class="mb-4 text-center animate-fade-in">
                    <p class="text-amber-400 font-bold mb-2">¡EMPATE! Define al ganador:</p>
                    <div class="flex justify-center gap-4">
                        <button @click="seleccionarGanadorShootout('local')" class="px-6 py-3 rounded-lg font-bold transition-all" :class="ganadorShootout === partidoActivo.local.nombre ? 'bg-amber-500 text-white ring-2 ring-amber-300' : 'bg-slate-700 text-white'">LOCAL</button>
                        <button @click="seleccionarGanadorShootout('visitor')" class="px-6 py-3 rounded-lg font-bold transition-all" :class="ganadorShootout === partidoActivo.visitor.nombre ? 'bg-amber-500 text-white ring-2 ring-amber-300' : 'bg-slate-700 text-white'">visitor</button>
                    </div>
                </div>
                <div class="flex justify-center gap-4">
                    <button v-if="!enVivo" @click="iniciarTV" class="w-64 py-4 bg-emerald-600 text-white rounded-lg font-bold uppercase hover:bg-emerald-500 transition-all">Iniciar TV <i class="fa-solid fa-satellite-dish ml-2"></i></button>
                    <button v-else @click="finalizarJuego" class="w-64 py-4 bg-indigo-600 text-white rounded-lg font-bold uppercase hover:bg-indigo-500 transition-all">Confirmar Resultado</button>
                </div>
            </div>
        </div>
    </div>
    `,
    setup() {
        const state = reactive({
            loading: true, partidosSemana: {}, diaSeleccionado: 'Lunes', diasSemana: ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"],
            partidoActivo: null, jugadores: { local: [], visitor: [] }, nuevoJugador: { local: '', visitor: '' }, enVivo: false,
            mostrarShootout: false, ganadorShootout: null, dataTorneo: null, nuevosJugadoresLocal: [], nuevosJugadoresvisitor: [],
        });
        const ID_SEMANA_ACTUAL = obtenerIdSemana();

        const debounce = (func, delay) => { let timeout; return function(...args) { clearTimeout(timeout); timeout = setTimeout(() => func.apply(this, args), delay); }; };

        const partidosFiltrados = computed(() => Object.entries(state.partidosSemana).filter(([key]) => key.toLowerCase().startsWith(state.diaSeleccionado.toLowerCase().substring(0,3))).map(([key, value]) => ({ key, ...value, hora: key.split('-')[1] || '00:00', finalizado: value.status === 'finalizado' })));
        const totalGoles = (equipo) => (state.jugadores[equipo] || []).reduce((acc, p) => acc + (p.goles || 0), 0);
        const cambiarDia = (dia) => state.diaSeleccionado = dia;
        
        const abrirModal = async (partido) => {
            state.partidoActivo = partido; state.enVivo = false; state.mostrarShootout = false; state.ganadorShootout = null;
            try {
                const snap = await getDoc(doc(db, "torneos", partido.torneoId));
                if (!snap.exists()) throw new Error("Torneo no encontrado");
                state.dataTorneo = snap.data();
                const initPlayer = (p) => ({ nombre: p.nombre || p, goles: 0, faltas: 0, amarillas: 0, rojas: 0, asistencia: true });
                state.jugadores.local = state.dataTorneo.equipos.find(e => e.nombre === partido.local.nombre)?.jugadores.map(initPlayer) || [];
                state.jugadores.visitor = state.dataTorneo.equipos.find(e => e.nombre === partido.visitor.nombre)?.jugadores.map(initPlayer) || [];
                const liveSnap = await get(rtRef(rtdb, 'live_match'));
                const liveData = liveSnap.val();
                if (liveData && liveData.local.nombre === partido.local.nombre) state.enVivo = true;
            } catch (e) { console.error(e); }
        };
        const cerrarModal = () => state.partidoActivo = null;
        
        const agregarRefuerzo = (lado) => {
            const nombre = state.nuevoJugador[lado].trim().toUpperCase();
            if (!nombre) return;
            state.jugadores[lado].push({ nombre, goles: 0, faltas: 0, amarillas: 0, rojas: 0, asistencia: true });
            state.nuevoJugador[lado] = '';
            syncLive();
        };

        const actualizarEstadoEnVivo = async () => {
            if (!state.enVivo) return;
            const matchData = { status: "live", torneo: state.partidoActivo.nombreTorneo, local: { nombre: state.partidoActivo.local.nombre, goles: totalGoles('local'), jugadores: state.jugadores.local.filter(j => j.asistencia) }, visitor: { nombre: state.partidoActivo.visitor.nombre, goles: totalGoles('visitor'), jugadores: state.jugadores.visitor.filter(j => j.asistencia) } };
            await set(rtRef(rtdb, 'live_match'), matchData);
        };
        
        const syncLive = debounce(actualizarEstadoEnVivo, 350);

        const iniciarTV = async () => {
            if (!confirm("¿Iniciar transmisión?")) return;
            state.enVivo = true;
            await actualizarEstadoEnVivo(); // Llamada directa e inmediata
        };
        
        const finalizarJuego = async () => {
            const golesLocal = totalGoles('local'); const golesvisitor = totalGoles('visitor');
            if (golesLocal === golesvisitor && !state.ganadorShootout) { state.mostrarShootout = true; return; }
            if (!confirm("¿Guardar resultado?")) return;
            try {
                const gameData = { timestamp: new Date().toISOString(), local: { nombre: state.partidoActivo.local.nombre, jugadores: state.jugadores.local.filter(j => j.asistencia) }, visitor: { nombre: state.partidoActivo.visitor.nombre, jugadores: state.jugadores.visitor.filter(j => j.asistencia) } };
                if (state.ganadorShootout) gameData.ganadorShootouts = state.ganadorShootout;
                const equiposActualizados = [...state.dataTorneo.equipos];
                await updateDoc(doc(db, "torneos", state.partidoActivo.torneoId), { games: arrayUnion(gameData), equipos: equiposActualizados });
                await updateDoc(doc(db, "jornadas_semanales", ID_SEMANA_ACTUAL), { [`partidos.${state.partidoActivo.key}.status`]: "finalizado" });
                if (state.enVivo) { await set(rtRef(rtdb, 'live_match'), { status: "finished", winner: state.ganadorShootout || (golesLocal > golesvisitor ? state.partidoActivo.local.nombre : state.partidoActivo.visitor.nombre), local: { nombre: state.partidoActivo.local.nombre, goles: golesLocal }, visitor: { nombre: state.partidoActivo.visitor.nombre, goles: golesvisitor } }); setTimeout(() => remove(rtRef(rtdb, 'live_match')), 20000); }
                cerrarModal(); await cargarJornada();
            } catch (e) { console.error(e); }
        };
        const seleccionarGanadorShootout = (lado) => { state.ganadorShootout = state.partidoActivo[lado].nombre; finalizarJuego(); };
        const cargarJornada = async () => {
            try { const snap = await getDoc(doc(db, "jornadas_semanales", ID_SEMANA_ACTUAL)); if (snap.exists()) state.partidosSemana = snap.data().partidos || {}; } finally { state.loading = false; }
        };

        onMounted(() => { cargarJornada(); state.diaSeleccionado = ["Lunes", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"][new Date().getDay()]; });

        return { ...Vue.toRefs(state), partidosFiltrados, totalGoles, cambiarDia, abrirModal, cerrarModal, agregarRefuerzo, syncLive, iniciarTV, finalizarJuego, seleccionarGanadorShootout };
    }
};