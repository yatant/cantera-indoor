import { db } from '../firebase-config.js';
import { collection, doc, updateDoc, deleteDoc, addDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

const { reactive, ref } = Vue;

export default {
    props: ['torneos'],
    template: `
    <div class="p-8 max-w-7xl mx-auto overflow-y-auto h-full">
        <div class="flex justify-betwEn items-center mb-8">
            <div>
                <h2 class="text-3xl font-900 uppercase italic text-slate-800 tracking-tighter">Torneos</h2>
                <p class="text-[10px] font-black uppercase text-slate-400 tracking-[0.2em] mt-1">Gestión de Categorías y Plantillas</p>
            </div>
            <button @click="abrirParaCrear" class="bg-indigo-600 text-white px-6 py-3 rounded-2xl font-bold hover:bg-indigo-500 shadow-lg shadow-indigo-500/30 transition-all active:scale-95 flex items-center gap-2">
                <i class="fa-solid fa-plus text-xs"></i> <span>Nuevo Torneo</span>
            </button>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pb-20">
            <div v-for="t in torneos" :key="t.id" class="bg-white p-6 rounded-[2.5rem] shadow-sm border border-slate-100 hover:shadow-xl hover:border-indigo-100 transition-all group relative overflow-hidden">
                <div class="flex justify-betwEn items-start mb-4">
                    <span class="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest"
                          :class="t.status === 'liguilla' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-50 text-emerald-600'">
                        {{ t.status }}
                    </span>
                    <div class="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button v-if="t.status === 'liguilla'" @click="avanzarRonda(t)" class="w-8 h-8 rounded-xl bg-grEn-50 text-grEn-600 hover:bg-grEn-500 hover:text-white transition-colors" title="Avanzar Ronda">
                            <i class="fa-solid fa-angles-right text-xs"></i>
                        </button>
                        <button @click="abrirLiguilla(t)" class="w-8 h-8 rounded-xl" 
                                :class="t.status === 'liguilla' ? 'bg-slate-50 text-slate-200' : 'bg-amber-50 text-amber-500 hover:bg-amber-500 hover:text-white'" 
                                :disabled="t.status === 'liguilla'" title="Iniciar Liguilla">
                            <i class="fa-solid fa-crown text-xs"></i>
                        </button>
                        <button @click="prepararEdicion(t)" class="w-8 h-8 rounded-xl bg-slate-50 text-slate-400 hover:bg-indigo-500 hover:text-white transition-colors" title="Editar"><i class="fa-solid fa-pen text-xs"></i></button>
                        <button @click="eliminarTorneo(t.id)" class="w-8 h-8 rounded-xl bg-slate-50 text-slate-400 hover:text-red-500 hover:bg-red-50 transition-all shadow-sm" title="Eliminar"><i class="fa-solid fa-trash text-xs"></i></button>
                    </div>
                </div>
                <h3 class="text-xl font-900 uppercase italic text-slate-800 mb-1 tracking-tighter">{{ t.nombre }}</h3>
                <p class="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{{ (t.equipos || []).length }} Equipos inscritos</p>
            </div>
        </div>

        <!-- MODAL: CREAR/EDITAR TORNEO -->
        <div v-if="modal.activo" class="fixed inset-0 z-[60] bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div class="bg-white w-full max-w-5xl h-[90vh] rounded-[3rem] overflow-hidden flex flex-col shadow-2xl relative">
                <div class="p-6 border-b flex justify-betwEn items-center bg-slate-50">
                    <h3 class="text-lg font-900 uppercase italic text-slate-800">{{ modal.esEdicion ? 'Editar' : 'Nuevo' }} Torneo</h3>
                    <button @click="cerrarModal" class="text-slate-400 hover:text-red-500 text-2xl transition-colors">&times;</button>
                </div>

                <div class="flex-1 overflow-y-auto p-8 grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div class="space-y-8">
                        <div class="grid grid-cols-2 gap-4">
                            <div>
                                <label class="block text-[10px] font-black uppercase text-slate-400 mb-2 tracking-widest">Nombre</label>
                                <input v-model="form.nombre" type="text" class="w-full bg-slate-50 border-none rounded-xl px-4 py-3 font-bold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500">
                            </div>
                            <div>
                                <label class="block text-[10px] font-black uppercase text-slate-400 mb-2 tracking-widest">Estado</label>
                                <select v-model="form.status" class="w-full bg-slate-50 border-none rounded-xl px-4 py-3 font-bold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500">
                                    <option value="activo">Activo</option>
                                    <option value="inactivo">Inactivo</option>
                                    <option value="liguilla">Liguilla</option>
                                </select>
                            </div>
                        </div>

                        <div>
                            <div class="flex justify-betwEn items-end mb-4">
                                <label class="block text-[10px] font-black uppercase text-slate-400 tracking-widest">Horarios Permitidos</label>
                                <span class="text-[10px] font-black text-indigo-500">{{ form.horariosPermitidos.length }} Seleccionados</span>
                            </div>
                            <div class="flex gap-1.5 mb-4 overflow-x-auto pb-2 no-scrollbar">
                                <button v-for="d in diasSemana" :key="d" @click="diaHorario = d" type="button"
                                        class="px-4 py-2 rounded-xl text-[10px] font-black uppercase transition-all shrink-0"
                                        :class="diaHorario === d ? 'bg-slate-800 text-white shadow-lg' : 'bg-slate-100 text-slate-400 hover:bg-slate-200'">
                                    {{ d }}
                                </button>
                            </div>
                            <div class="grid grid-cols-4 gap-2">
                                <button v-for="hora in esquemaHorarios[diaHorario]" :key="hora" @click="toggleHorario(diaHorario, hora)" type="button"
                                        class="py-2.5 rounded-xl text-[10px] font-black border-2 transition-all"
                                        :class="form.horariosPermitidos.includes(diaHorario + '-' + hora) ? 'bg-indigo-600 border-indigo-600 text-white shadow-md' : 'bg-white border-slate-100 text-slate-400 hover:border-indigo-200'">
                                    {{ hora }}
                                </button>
                            </div>
                        </div>
                    </div>

                    <div class="bg-slate-50 p-6 rounded-[2.5rem] border border-slate-100 flex flex-col h-full shadow-inner relative">
                        <label class="block text-[10px] font-black uppercase text-slate-400 mb-4 tracking-widest px-2">Equipos</label>
                        <div class="flex gap-2 mb-4">
                            <input v-model="nuevoEquipo" @keyup.enter="agregarEquipo" type="text" placeholder="NUEVO EQUIPO..." class="flex-1 bg-white border-none rounded-xl px-4 py-2 text-[10px] font-black uppercase outline-none focus:ring-2 focus:ring-indigo-500">
                            <button @click="agregarEquipo" class="bg-indigo-600 text-white w-10 h-10 rounded-xl font-bold shadow-lg shadow-indigo-500/20">+</button>
                        </div>
                        <div class="flex-1 overflow-y-auto space-y-2 pr-2 custom-scrollbar">
                            <div v-for="(eq, idx) in form.equipos" :key="idx" @click="abrirModalJugadores(idx)"
                                 class="flex justify-betwEn items-center bg-white p-4 rounded-2xl border border-slate-100 group cursor-pointer hover:border-indigo-300 hover:shadow-md transition-all">
                                <span class="text-xs font-black text-slate-700 uppercase tracking-tight">{{ eq.nombre }}</span>
                                <div class="flex items-center gap-3">
                                    <span class="text-[9px] font-bold text-slate-300 uppercase">{{ eq.jugadores?.length || 0 }} Jugadores</span>
                                    <button @click.stop="eliminarEquipo(idx)" class="text-red-200 hover:text-red-500 transition-colors">&times;</button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="p-6 border-t bg-slate-50 flex justify-end gap-4">
                    <button @click="guardarTorneo" class="px-12 py-4 rounded-[1.5rem] font-black uppercase text-xs tracking-widest bg-slate-900 text-white hover:bg-indigo-600 transition-all shadow-xl active:scale-95">Guardar Cambios</button>
                </div>
            </div>
        </div>

        <!-- MODAL INDEPENDIENTE: GESTIÓN DE JUGADORES -->
        <div v-if="modalJugadores.activo" class="fixed inset-0 z-[70] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4">
            <div class="bg-white w-full max-w-xl rounded-[3rem] overflow-hidden flex flex-col shadow-2xl">
                <div class="p-8 border-b flex justify-betwEn items-center bg-slate-50">
                    <div>
                        <h3 class="text-2xl font-900 uppercase italic text-slate-800 leading-tight">{{ form.equipos[modalJugadores.idx].nombre }}</h3>
                        <p class="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">Gestión de Plantilla</p>
                    </div>
                    <button @click="modalJugadores.activo = false" class="bg-slate-200 text-slate-500 w-10 h-10 rounded-full flex items-center justify-center hover:bg-red-500 hover:text-white transition-all">&times;</button>
                </div>
                <div class="p-8 flex flex-col h-[60vh]">
                    <div class="flex gap-2 mb-6">
                        <input v-model="nuevoJugador" @keyup.enter="agregarJugador" type="text" placeholder="NOMBRE JUGADOR..." class="flex-1 bg-slate-100 border-none rounded-2xl px-5 py-4 font-bold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500">
                        <button @click="agregarJugador" class="bg-indigo-600 text-white px-6 rounded-2xl font-bold shadow-lg shadow-indigo-500/20 hover:bg-indigo-500 transition-all">+</button>
                    </div>
                    <div class="flex-1 overflow-y-auto space-y-2 pr-2 custom-scrollbar">
                        <div v-for="(jug, jIdx) in form.equipos[modalJugadores.idx].jugadores" :key="jIdx" class="bg-slate-50 p-4 rounded-2xl flex justify-betwEn items-center border border-slate-100 group hover:border-indigo-200 transition-all">
                            <span class="text-xs font-black text-slate-600 uppercase tracking-tight">{{ jug }}</span>
                            <button @click="eliminarJugador(jIdx)" class="text-slate-300 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100">&times;</button>
                        </div>
                        <div v-if="form.equipos[modalJugadores.idx].jugadores.length === 0" class="h-full flex flex-col items-center justify-center opacity-20">
                            <i class="fa-solid fa-users text-5xl mb-4"></i>
                            <p class="font-black uppercase text-xs tracking-widest">Sin jugadores registrados</p>
                        </div>
                    </div>
                </div>
                <div class="p-6 bg-slate-50 text-center">
                    <button @click="modalJugadores.activo = false" class="w-full py-4 rounded-2xl font-black uppercase text-xs tracking-widest bg-slate-900 text-white hover:bg-indigo-600 transition-all">Cerrar Plantilla</button>
                </div>
            </div>
        </div>

        <!-- MODAL: INICIAR LIGUILLA -->
        <div v-if="liguilla.activo" class="fixed inset-0 z-[70] bg-slate-900/90 backdrop-blur-md flex items-center justify-center p-4">
            <div class="bg-white w-full max-w-md p-10 rounded-[3rem] text-center shadow-2xl animate-fade-in">
                <div class="w-20 h-20 bg-amber-50 text-amber-500 rounded-full flex items-center justify-center mx-auto mb-6">
                    <i class="fa-solid fa-crown text-3xl"></i>
                </div>
                <h3 class="text-2xl font-900 uppercase italic mb-2 text-slate-800">Iniciar Liguilla</h3>
                <p class="text-[10px] font-black text-slate-400 uppercase tracking-[0.3em] mb-8">{{ liguilla.nombreTorneo }}</p>
                <div class="text-left mb-8">
                    <label class="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1">Equipos a Clasificar</label>
                    <select v-model="liguilla.cantidad" class="w-full bg-slate-100 border-none rounded-2xl py-4 px-6 font-black text-center text-xl text-slate-700 outline-none focus:ring-2 focus:ring-amber-500 appearance-none">
                        <option value="4">4 Equipos (Directo a Semis)</option>
                        <option value="6">6 Equipos (1º y 2º bye)</option>
                        <option value="7">7 Equipos (1º bye)</option>
                        <option value="8">8 Equipos (Cuartos)</option>
                        <option value="12">12 Equipos (16avos)</option>
                        <option value="16">16 Equipos (Octavos)</option>
                    </select>
                </div>
                <div class="flex gap-4">
                    <button @click="liguilla.activo = false" class="flex-1 py-4 rounded-2xl font-black uppercase text-[10px] tracking-widest text-slate-400 hover:bg-slate-50 transition-all">Cancelar</button>
                    <button @click="confirmarLiguilla" class="flex-1 py-4 rounded-2xl font-black uppercase text-[10px] tracking-widest bg-amber-50 text-amber-600 hover:bg-amber-500 hover:text-white shadow-xl shadow-amber-500/10 transition-all active:scale-95">Comenzar</button>
                </div>
            </div>
        </div>

    </div>
    `,
    setup(props) {
        const modal = reactive({ activo: false, esEdicion: false, id: null });
        const modalJugadores = reactive({ activo: false, idx: null });
        const liguilla = reactive({ activo: false, id: null, nombreTorneo: '', cantidad: 8 });
        const form = reactive({ nombre: '', status: 'activo', equipos: [], horariosPermitidos: [] });
        const nuevoEquipo = ref('');
        const nuevoJugador = ref('');
        const diaHorario = ref('Lunes');

        const diasSemana = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
        const esquemaHorarios = {
            "Lunes": ["15:00", "15:50", "16:40", "17:30", "18:20", "19:10", "20:00", "20:50", "21:40"],
            "Martes": ["15:30", "16:45", "18:00", "18:50", "19:40", "20:30", "21:20", "22:10"],
            "Miércoles": ["15:30", "16:45", "18:00", "18:50", "19:40", "20:30", "21:20", "22:10"],
            "Jueves": ["15:15", "16:15", "17:10", "18:00", "18:50", "19:40", "20:30", "21:20", "22:10"],
            "Viernes": ["15:00", "15:50", "16:40", "17:30", "18:20", "19:10", "20:00", "20:50", "21:40"],
            "Sábado": ["09:00", "10:00", "10:50", "11:40", "12:30", "13:20", "14:10", "15:00", "16:00", "16:50", "17:40", "18:30", "19:20", "20:20"]
        };

        const abrirParaCrear = () => {
            Object.assign(form, { nombre: '', status: 'activo', equipos: [], horariosPermitidos: [] });
            modal.esEdicion = false;
            modal.activo = true;
        };

        const prepararEdicion = (t) => {
            Object.assign(form, JSON.parse(JSON.stringify(t)));
            modal.esEdicion = true;
            modal.id = t.id;
            modal.activo = true;
        };

        const cerrarModal = () => {
            modal.activo = false;
            modalJugadores.activo = false;
        };

        const toggleHorario = (dia, hora) => {
            const key = `${dia}-${hora}`;
            const idx = form.horariosPermitidos.indexOf(key);
            if (idx === -1) form.horariosPermitidos.push(key);
            else form.horariosPermitidos.splice(idx, 1);
        };

        const agregarEquipo = () => {
            if (!nuevoEquipo.value.trim()) return;
            form.equipos.push({ nombre: nuevoEquipo.value.trim().toUpperCase(), jugadores: [] });
            nuevoEquipo.value = '';
        };

        const eliminarEquipo = (idx) => form.equipos.splice(idx, 1);

        const abrirModalJugadores = (idx) => {
            modalJugadores.idx = idx;
            modalJugadores.activo = true;
        };

        const agregarJugador = () => {
            if (!nuevoJugador.value.trim()) return;
            form.equipos[modalJugadores.idx].jugadores.push(nuevoJugador.value.trim().toUpperCase());
            nuevoJugador.value = '';
        };

        const eliminarJugador = (idx) => form.equipos[modalJugadores.idx].jugadores.splice(idx, 1);

        const guardarTorneo = async () => {
            try {
                if (modal.esEdicion) await updateDoc(doc(db, "torneos", modal.id), form);
                else await addDoc(collection(db, "torneos"), form);
                cerrarModal();
            } catch (e) { console.error(e); }
        };

        const eliminarTorneo = async (id) => {
            if (confirm("¿Eliminar este torneo?")) await deleteDoc(doc(db, "torneos", id));
        };

        const abrirLiguilla = (t) => {
            liguilla.id = t.id;
            liguilla.nombreTorneo = t.nombre;
            liguilla.activo = true;
        };

        const confirmarLiguilla = async () => {
            const t = props.torneos.find(torneo => torneo.id === liguilla.id);
            const num = parseInt(liguilla.cantidad);
            if (!t.equipos || t.equipos.length < num) return alert(`El torneo solo tiene ${t.equipos.length} equipos.`);
            const clasificados = [...t.equipos].slice(0, num).map(e => e.nombre);
            let config = { rondaActual: "", equiposEnJuego: [], rondas: {} };
            const crearPartidos = (lista) => {
                let res = [];
                for (let i = 0, j = lista.length - 1; i < j; i++, j--) {
                    res.push({ local: lista[i], visitante: lista[j], ganador: null });
                }
                return res;
            };
            switch (num) {
                case 4: case 8: case 16:
                    config.rondaActual = num === 16 ? "Octavos de Final" : (num === 8 ? "Cuartos de Final" : "Semifinales");
                    config.equiposEnJuego = [...clasificados];
                    config.rondas[config.rondaActual] = crearPartidos(clasificados);
                    break;
                case 6:
                    config.rondaActual = "Cuartos de Final";
                    config.equiposEnJuego = clasificados.slice(2);
                    config.rondas["Cuartos de Final"] = crearPartidos(config.equiposEnJuego);
                    config.rondas["Semifinales"] = { equiposEsperando: [clasificados[0], clasificados[1]], partidos: [] };
                    break;
                case 7:
                    config.rondaActual = "Cuartos de Final";
                    config.equiposEnJuego = clasificados.slice(1);
                    config.rondas["Cuartos de Final"] = crearPartidos(config.equiposEnJuego);
                    config.rondas["Semifinales"] = { equiposEsperando: [clasificados[0]], partidos: [] };
                    break;
                case 12:
                    config.rondaActual = "Dieciseisavos";
                    config.equiposEnJuego = clasificados.slice(4);
                    config.rondas["Dieciseisavos"] = crearPartidos(config.equiposEnJuego);
                    config.rondas["Cuartos de Final"] = { equiposEsperando: clasificados.slice(0, 4), partidos: [] };
                    break;
            }
            try {
                await updateDoc(doc(db, "torneos", liguilla.id), {
                    status: "liguilla",
                    configLiguilla: { ...config, equiposClasificados: clasificados, fechaInicio: new Date().toISOString() }
                });
                liguilla.activo = false;
                alert("Liguilla iniciada 🏆");
            } catch (e) { console.error(e); }
        };

        const avanzarRonda = async (t) => {
            const { configLiguilla, games = [] } = t;
            const ronda = configLiguilla.rondaActual;
            const partidosRonda = configLiguilla.rondas[ronda];
            const getWinner = (g) => {
                const gL = (g.local.jugadores || []).reduce((s, j) => s + (j.goles || 0), 0);
                const gV = (g.visitor.jugadores || []).reduce((s, j) => s + (j.goles || 0), 0);
                if (gL > gV) return g.local.nombre;
                if (gV > gL) return g.visitor.nombre;
                return g.ganadorShootouts;
            };
            const ganadores = [];
            for (const p of partidosRonda) {
                const result = [...games].reverse().find(g => 
                    (g.local.nombre === p.local && g.visitor.nombre === p.visitante) ||
                    (g.local.nombre === p.visitante && g.visitor.nombre === p.local)
                );
                if (!result) return alert(`Falta el resultado de ${p.local} vs ${p.visitante}`);
                const w = getWinner(result);
                if (!w) return alert(`El partido ${p.local} vs ${p.visitante} no tiene ganador definido.`);
                ganadores.push(w);
            }
            const sequence = ["Dieciseisavos", "Octavos de Final", "Cuartos de Final", "Semifinales", "Final"];
            const nextIdx = sequence.indexOf(ronda) + 1;
            const siguiente = sequence[nextIdx];
            if (!siguiente) return alert("¡Torneo concluido!");
            let nextEquipos = [...ganadores];
            if (configLiguilla.rondas[siguiente]?.equiposEsperando) nextEquipos = [...configLiguilla.rondas[siguiente].equiposEsperando, ...ganadores];
            nextEquipos.sort((a, b) => configLiguilla.equiposClasificados.indexOf(a) - configLiguilla.equiposClasificados.indexOf(b));
            const nuevosPartidos = [];
            for (let i = 0, j = nextEquipos.length - 1; i < j; i++, j--) nuevosPartidos.push({ local: nextEquipos[i], visitante: nextEquipos[j], ganador: null });
            const newConfig = { ...configLiguilla, rondaActual: siguiente, equiposEnJuego: nextEquipos };
            newConfig.rondas[siguiente] = nuevosPartidos;
            if (!confirm(`¿Avanzar a ${siguiente}?`)) return;
            await updateDoc(doc(db, "torneos", t.id), { configLiguilla: newConfig });
            alert(`Avanzado a ${siguiente}`);
        };

        return {
            modal, modalJugadores, form, nuevoEquipo, nuevoJugador, diaHorario, diasSemana, esquemaHorarios,
            abrirParaCrear, prepararEdicion, cerrarModal, toggleHorario, agregarEquipo, eliminarEquipo, 
            abrirModalJugadores, agregarJugador, eliminarJugador, guardarTorneo, eliminarTorneo,
            liguilla, abrirLiguilla, confirmarLiguilla, avanzarRonda
        };
    }
};