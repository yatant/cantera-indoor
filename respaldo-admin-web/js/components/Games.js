import { db, rtdb } from '../firebase-config.js';
import { get, ref as rtRef, remove, set } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js";
import { arrayUnion, doc, getDoc, updateDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { obtenerIdSemana } from '../admin-wEk/config.js';

// CORREGIDO: Añadido onMounted a la desestructuración
const { reactive, computed, ref, onMounted } = Vue;

const PlayerCard = {
    template: `
    <div class="p-3 bg-slate-800 border border-slate-700 rounded-2xl shadow-sm flex items-center gap-4 transition-all" :class="{'opacity-40': !player.asistencia}">
        <div class="flex-1 flex items-center gap-3 overflow-hidden">
            <label class="relative inline-flex items-center cursor-pointer shrink-0">
                <input type="checkbox" v-model="player.asistencia" @change="resetStatsIfAbsent" class="sr-only pEr">
                <div class="w-9 h-5 bg-slate-600 rounded-full pEr pEr-checked:after:translate-x-full after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all pEr-checked:bg-emerald-500 after:absolute after:top-0.5 after:left-[2px]"></div>
            </label>
            <span class="text-xs font-black text-slate-300 uppercase truncate tracking-tighter">{{ player.nombre }}</span>
        </div>
        <div class="flex gap-1 shrink-0">
            <div v-for="n in player.amarillas" class="w-3 h-4 bg-yellow-400 rounded-sm shadow-md" @click="quitarTarjeta('amarillas')"></div>
            <div v-if="player.rojas" class="w-3 h-4 bg-red-500 rounded-sm shadow-md" @click="quitarTarjeta('rojas')"></div>
        </div>
        <div class="flex items-center gap-2 shrink-0">
            <div class="flex items-center bg-slate-700 rounded-xl p-0.5 overflow-hidden border border-slate-600">
                <button @click="updateStat('faltas', -1)" class="h-7 w-7 text-slate-400 hover:bg-slate-600 rounded-lg transition-colors">-</button>
                <div class="px-2 min-w-[2.5rem] text-center">
                    <span class="text-[10px] font-black text-white italic"><i class="fa-solid fa-hand mr-1 opacity-40"></i>{{ player.faltas || 0 }}</span>
                </div>
                <button @click="updateStat('faltas', 1)" class="h-7 w-7 text-white hover:bg-slate-600 rounded-lg transition-colors">+</button>
            </div>
            <div class="flex items-center bg-slate-700 rounded-xl p-0.5 overflow-hidden border border-slate-600">
                <button @click="updateStat('goles', -1)" class="h-7 w-7 text-slate-400 hover:bg-slate-600 rounded-lg transition-colors">-</button>
                <div class="px-2 min-w-[2.5rem] text-center">
                    <span class="text-[10px] font-black text-white italic"><i class="fa-solid fa-futbol mr-1 opacity-40"></i>{{ player.goles || 0 }}</span>
                </div>
                <button @click="updateStat('goles', 1)" class="h-7 w-7 bg-indigo-600 text-white rounded-lg hover:bg-indigo-500 transition-colors">+</button>
            </div>
        </div>
        <div class="flex flex-col gap-1 shrink-0">
            <button @click="addTarjeta('amarilla')" class="w-6 h-3 bg-yellow-400/20 hover:bg-yellow-400 rounded text-[6px] text-yellow-400 hover:text-black font-black uppercase transition-colors">Y</button>
            <button @click="addTarjeta('roja')" class="w-6 h-3 bg-red-500/20 hover:bg-red-500 rounded text-[6px] text-red-500 hover:text-white font-black uppercase transition-colors">R</button>
        </div>
    </div>
    `,
    props: ['player'],
    emits: ['update'],
    setup(props, {emit}) {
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
                if (props.player.amarillas >= 2) { props.player.rojas = 1; props.player.amarillas = 0; }
            } else { props.player.rojas = 1; }
            emit('update');
        };
        const quitarTarjeta = (stat) => { props.player[stat] = Math.max(0, (props.player[stat] || 0) - 1); emit('update'); };
        const resetStatsIfAbsent = () => { if (!props.player.asistencia) { props.player.goles = 0; props.player.faltas = 0; props.player.amarillas = 0; props.player.rojas = 0; } emit('update'); };
        return {updateStat, addTarjeta, resetStatsIfAbsent, quitarTarjeta};
    }
};

export default {
    props: ['partidosSemana'],
    components: {'player-card': PlayerCard},
    template: `
    <div class="h-full flex flex-col bg-slate-50">
        <nav class="shrink-0 bg-white border-b border-slate-200 px-4 py-2 flex gap-2 overflow-x-auto no-scrollbar">
            <button v-for="dia in diasSemana" :key="dia" @click="diaSeleccionado = dia" 
                    class="px-5 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all"
                    :class="diaSeleccionado === dia ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-400 hover:bg-slate-100'">
                {{ dia }}
            </button>
        </nav>

        <div class="flex-1 overflow-y-auto p-6">
            <div v-if="partidosFiltrados.length === 0" class="h-full flex items-center justify-center text-slate-300 font-black uppercase tracking-widest text-xs italic">No hay partidos hoy</div>
            <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                <div v-for="p in partidosFiltrados" :key="p.key" @click="!p.finalizado && abrirModal(p)" 
                     class="bg-white p-6 rounded-[2.5rem] border border-slate-100 shadow-sm transition-all cursor-pointer group"
                     :class="p.finalizado ? 'opacity-40 grayscale cursor-default' : 'hover:shadow-xl hover:border-indigo-100 hover:-translate-y-1'">
                    <div class="flex justify-betwEn items-center mb-4 text-[10px] font-black uppercase tracking-widest">
                        <span class="text-indigo-600 bg-indigo-50 px-2 py-1 rounded-lg">{{ p.hora }} HS</span>
                        <span class="text-slate-400">{{ p.nombreTorneo }}</span>
                    </div>
                    <div class="space-y-1 text-center py-2">
                        <p class="text-sm font-900 uppercase italic text-slate-800 tracking-tighter">{{ p.local.nombre }}</p>
                        <p class="text-[10px] font-black text-slate-200 italic">VS</p>
                        <p class="text-sm font-900 uppercase italic text-slate-800 tracking-tighter">{{ p.visitor.nombre }}</p>
                    </div>
                    <div v-if="p.finalizado" class="mt-4 pt-4 border-t border-slate-50 text-center text-[10px] font-black text-indigo-500 italic uppercase">Finalizado</div>
                </div>
            </div>
        </div>

        <div v-if="partidoActivo" class="fixed inset-0 z-[100] bg-slate-950 flex flex-col animate-fade-in">
            <div class="shrink-0 px-8 py-10 bg-slate-900 text-white flex items-center justify-betwEn relative overflow-hidden">
                <div class="absolute inset-0 bg-gradient-to-r from-indigo-600/20 to-transparent opacity-50"></div>
                <div class="relative z-10 flex-1 flex items-center justify-end gap-10">
                    <h3 class="text-2xl font-900 uppercase italic tracking-tighter">{{ partidoActivo.local.nombre }}</h3>
                    <span class="text-8xl font-900 italic tabular-nums drop-shadow-lg">{{ totalGoles('local') }}</span>
                </div>
                <div class="relative z-10 px-10 flex flex-col items-center">
                    <span class="text-[10px] font-black text-indigo-400 uppercase tracking-[0.4em] mb-2">{{ partidoActivo.nombreTorneo }}</span>
                    <div class="h-10 w-px bg-white/10"></div>
                    <button @click="cerrarModal" class="mt-4 text-[10px] font-black text-slate-500 hover:text-white transition-colors uppercase tracking-widest">Salir</button>
                </div>
                <div class="relative z-10 flex-1 flex items-center justify-start gap-10">
                    <span class="text-8xl font-900 italic tabular-nums drop-shadow-lg">{{ totalGoles('visitor') }}</span>
                    <h3 class="text-2xl font-900 uppercase italic tracking-tighter">{{ partidoActivo.visitor.nombre }}</h3>
                </div>
            </div>

            <div class="flex-1 grid grid-cols-2 gap-px bg-white/5 overflow-hidden">
                <div class="p-8 overflow-y-auto no-scrollbar space-y-3 bg-slate-900/50">
                    <div class="flex gap-2 mb-4">
                        <input v-model="nuevoJugador.local" @keyup.enter="agregarRefuerzo('local')" placeholder="REFUERZO LOCAL..." class="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-xs font-black uppercase text-white outline-none focus:ring-2 focus:ring-indigo-500">
                        <button @click="agregarRefuerzo('local')" class="bg-indigo-600 text-white w-12 h-12 rounded-xl font-black hover:bg-indigo-500 transition-all">+</button>
                    </div>
                    <player-card v-for="(j, idx) in jugadores.local" :key="'l-'+idx" :player="j" @update="syncLive"></player-card>
                </div>
                <div class="p-8 overflow-y-auto no-scrollbar space-y-3 bg-slate-900/50">
                    <div class="flex gap-2 mb-4">
                        <input v-model="nuevoJugador.visitor" @keyup.enter="agregarRefuerzo('visitor')" placeholder="REFUERZO VISITANTE..." class="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-xs font-black uppercase text-white outline-none focus:ring-2 focus:ring-indigo-500">
                        <button @click="agregarRefuerzo('visitor')" class="bg-indigo-600 text-white w-12 h-12 rounded-xl font-black hover:bg-indigo-500 transition-all">+</button>
                    </div>
                    <player-card v-for="(j, idx) in jugadores.visitor" :key="'v-'+idx" :player="j" @update="syncLive"></player-card>
                </div>
            </div>

            <div class="shrink-0 p-6 bg-slate-900 border-t border-white/5 flex justify-center gap-4">
                <div v-if="mostrarShootout" class="mb-4 text-center animate-fade-in absolute bottom-24 bg-slate-800 p-6 rounded-3xl border border-white/10 shadow-2xl">
                    <p class="text-amber-400 font-black uppercase tracking-widest mb-4">¡EMPATE! Define al ganador:</p>
                    <div class="flex justify-center gap-4">
                        <button @click="seleccionarGanadorShootout('local')" class="px-8 py-3 rounded-xl font-black uppercase text-xs transition-all" :class="ganadorShootout === partidoActivo.local.nombre ? 'bg-amber-500 text-white ring-4 ring-amber-500/20' : 'bg-slate-700 text-slate-400'">{{ partidoActivo.local.nombre }}</button>
                        <button @click="seleccionarGanadorShootout('visitor')" class="px-8 py-3 rounded-xl font-black uppercase text-xs transition-all" :class="ganadorShootout === partidoActivo.visitor.nombre ? 'bg-amber-500 text-white ring-4 ring-amber-500/20' : 'bg-slate-700 text-slate-400'">{{ partidoActivo.visitor.nombre }}</button>
                    </div>
                </div>
                <button v-if="!enVivo" @click="iniciarTV" class="px-10 py-4 bg-emerald-600 text-white rounded-2xl font-900 text-xs uppercase tracking-widest italic hover:bg-emerald-500 transition-all shadow-xl shadow-emerald-500/20">Iniciar Transmisión TV</button>
                <button v-else @click="finalizarJuego()" class="px-10 py-4 bg-indigo-600 text-white rounded-2xl font-900 text-xs uppercase tracking-widest italic hover:bg-indigo-500 transition-all shadow-xl shadow-indigo-500/20">Guardar y Finalizar</button>
            </div>
        </div>
    </div>
    `,
    setup(props) {
        const state = reactive({
            diaSeleccionado: 'Lunes',
            diasSemana: ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"],
            partidoActivo: null,
            jugadores: {local: [], visitor: []},
            nuevoJugador: {local: '', visitor: ''},
            enVivo: false,
            mostrarShootout: false,
            ganadorShootout: null,
            dataTorneo: null,
            nuevosJugadores: {local: [], visitor: []}
        });

        const ID_SEMANA_ACTUAL = obtenerIdSemana();

        const partidosFiltrados = computed(() => {
            return Object.entries(props.partidosSemana)
                .filter(([key]) => key.startsWith(state.diaSeleccionado))
                .map(([key, value]) => ({ key, ...value, hora: key.split('-')[1], finalizado: value.status === 'finalizado' }))
                .sort((a, b) => a.hora.localeCompare(b.hora));
        });

        const totalGoles = (equipo) => (state.jugadores[equipo] || []).reduce((acc, p) => acc + (p.goles || 0), 0);

        const abrirModal = async (partido) => {
            state.partidoActivo = partido;
            state.mostrarShootout = false;
            state.ganadorShootout = null;
            const snap = await getDoc(doc(db, "torneos", partido.torneoId));
            state.dataTorneo = snap.data();
            const initP = (p) => ({ nombre: p.nombre || p, goles: 0, faltas: 0, amarillas: 0, rojas: 0, asistencia: true });
            state.jugadores.local = state.dataTorneo.equipos.find(e => e.nombre === partido.local.nombre)?.jugadores.map(initP) || [];
            state.jugadores.visitor = state.dataTorneo.equipos.find(e => e.nombre === partido.visitor.nombre)?.jugadores.map(initP) || [];
            state.nuevosJugadores = {local: [], visitor: []};
            
            const liveSnap = await get(rtRef(rtdb, 'live_match'));
            if (liveSnap.val()?.local.nombre === partido.local.nombre) state.enVivo = true;
        };

        const cerrarModal = () => { state.partidoActivo = null; state.enVivo = false; };

        const syncLive = async () => {
            if (!state.enVivo) return;
            await set(rtRef(rtdb, 'live_match'), {
                status: 'live',
                torneo: state.partidoActivo.nombreTorneo,
                local: { nombre: state.partidoActivo.local.nombre, goles: totalGoles('local'), jugadores: state.jugadores.local.filter(j => j.asistencia) },
                visitor: { nombre: state.partidoActivo.visitor.nombre, goles: totalGoles('visitor'), jugadores: state.jugadores.visitor.filter(j => j.asistencia) }
            });
        };

        const iniciarTV = async () => { if(confirm("¿Iniciar TV?")) { state.enVivo = true; await syncLive(); } };

        const finalizarJuego = async (ganadorS = null) => {
            const golesL = totalGoles('local');
            const golesV = totalGoles('visitor');

            if (golesL === golesV && !ganadorS) {
                state.mostrarShootout = true;
                return;
            }

            if(!confirm("¿Finalizar partido y guardar resultados?")) return;

            try {
                const procesarJugadores = (jugadores) => jugadores
                    .filter(j => j.asistencia === true || j.goles > 0)
                    .map(j => {
                        const d = { nombre: j.nombre };
                        if (j.goles > 0) d.goles = j.goles;
                        return d;
                    });

                const gameData = {
                    timestamp: new Date().toISOString(),
                    local: { nombre: state.partidoActivo.local.nombre, jugadores: procesarJugadores(state.jugadores.local) },
                    visitor: { nombre: state.partidoActivo.visitor.nombre, jugadores: procesarJugadores(state.jugadores.visitor) }
                };

                if (ganadorS) gameData.ganadorShootouts = ganadorS;

                const equiposActualizados = [...state.dataTorneo.equipos];
                const teamL = equiposActualizados.find(e => e.nombre === state.partidoActivo.local.nombre);
                if (teamL && state.nuevosJugadores.local.length) teamL.jugadores = [...teamL.jugadores, ...state.nuevosJugadores.local];
                const teamV = equiposActualizados.find(e => e.nombre === state.partidoActivo.visitor.nombre);
                if (teamV && state.nuevosJugadores.visitor.length) teamV.jugadores = [...teamV.jugadores, ...state.nuevosJugadores.visitor];

                await updateDoc(doc(db, "torneos", state.partidoActivo.torneoId), { 
                    games: arrayUnion(gameData),
                    equipos: equiposActualizados 
                });
                await updateDoc(doc(db, "jornadas_semanales", ID_SEMANA_ACTUAL), { [`partidos.${state.partidoActivo.key}.status`]: 'finalizado' });
                
                if (state.enVivo) {
                    await set(rtRef(rtdb, 'live_match'), { 
                        status: 'finished', 
                        winner: ganadorS || (golesL > golesV ? state.partidoActivo.local.nombre : state.partidoActivo.visitor.nombre), 
                        local: { nombre: state.partidoActivo.local.nombre, goles: golesL }, 
                        visitor: { nombre: state.partidoActivo.visitor.nombre, goles: golesV } 
                    });
                    setTimeout(() => remove(rtRef(rtdb, 'live_match')), 20000);
                }
                cerrarModal();
            } catch (e) { console.error(e); }
        };

        const seleccionarGanadorShootout = (lado) => {
            state.ganadorShootout = state.partidoActivo[lado].nombre;
            finalizarJuego(state.ganadorShootout);
        };

        const agregarRefuerzo = (lado) => {
            const nombre = state.nuevoJugador[lado].trim().toUpperCase();
            if (!nombre) return;
            state.jugadores[lado].push({ nombre, goles: 0, faltas: 0, amarillas: 0, rojas: 0, asistencia: true });
            state.nuevosJugadores[lado].push(nombre);
            state.nuevoJugador[lado] = '';
            syncLive();
        };

        onMounted(() => {
            const d = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
            state.diaSeleccionado = d[new Date().getDay()];
            if (state.diaSeleccionado === "Domingo") state.diaSeleccionado = "Lunes";
        });

        return { ...Vue.toRefs(state), partidosFiltrados, totalGoles, abrirModal, cerrarModal, syncLive, iniciarTV, finalizarJuego, seleccionarGanadorShootout, agregarRefuerzo };
    }
};