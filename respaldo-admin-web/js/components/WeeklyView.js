import { db } from '../firebase-config.js';
import { doc, setDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { obtenerIdSemana } from '../admin-wEk/config.js';

const { reactive, computed, ref, onMounted, watch } = Vue;

export default {
    props: ['torneos', 'partidosSemana'],
    template: `
    <div class="flex h-full bg-slate-50 relative overflow-hidden">
        
        <!-- Panel de Equipos (Izquierda) - SCROLL INDEPENDIENTE -->
        <div class="w-64 bg-white border-r border-slate-100 p-3 flex flex-col h-full shrink-0">
            <input v-model="filtroEquipos" type="text" placeholder="Filtrar equipos..." class="w-full bg-slate-100 border-none rounded-lg px-3 py-2 mb-3 text-[10px] font-black uppercase text-slate-600 outline-none focus:ring-2 focus:ring-indigo-200">
            <div class="flex-1 overflow-y-auto space-y-1.5 pr-1 custom-scrollbar">
                <div v-for="equipo in equiposFiltrados" :key="equipo.id"
                     draggable="true" @dragstart="onDragStart($event, equipo)"
                     class="p-2 border rounded-md cursor-grab bg-white border-slate-100 hover:border-indigo-300 transition-all shadow-sm"
                     :class="{'opacity-40 bg-slate-50 grayscale border-transparent': equipo.juegos > 0}">
                    <p class="font-bold text-[10px] text-slate-700 uppercase leading-tight truncate">{{ equipo.nombre }}</p>
                    <p class="text-[8px] font-bold text-indigo-500 uppercase tracking-wide truncate">{{ equipo.nombreTorneo }}</p>
                </div>
            </div>
        </div>

        <!-- Panel del Calendario (Derecha) - SCROLL INDEPENDIENTE -->
        <div class="flex-1 overflow-auto p-4 h-full bg-slate-50">
            <div class="flex gap-3 min-w-max pb-4">
                <div v-for="dia in diasSemana" :key="dia" class="w-48 shrink-0 bg-white p-2 rounded-xl shadow-sm border border-slate-100 flex flex-col h-fit">
                    <h3 class="font-900 text-center uppercase mb-2 text-slate-600 bg-slate-100 py-1.5 rounded-lg text-xs">{{ dia }}</h3>
                    <div class="space-y-1.5">
                        <div v-for="hora in esquemaHorarios[dia]" :key="hora"
                             @dragover.prevent @drop="onDrop($event, dia, hora)"
                             class="p-2 border rounded-lg min-h-[75px] transition-all relative group flex flex-col justify-center"
                             :class="asignacionesLocales[dia + '-' + hora] ? 'bg-indigo-50 border-indigo-200 shadow-sm' : 'bg-white border-slate-100 border-dashed hover:border-indigo-300'">
                            
                            <div v-if="asignacionesLocales[dia + '-' + hora]">
                                <button @click="quitarAsignacion(dia, hora)" class="absolute -top-1.5 -right-1.5 w-5 h-5 bg-white text-red-500 border border-red-200 rounded-full text-[10px] font-bold shadow-sm opacity-0 group-hover:opacity-100 transition-all">&times;</button>
                                <p class="text-[8px] font-black text-indigo-500 uppercase tracking-widest truncate">{{ asignacionesLocales[dia + '-' + hora].nombreTorneo }}</p>
                                <p class="text-[10px] font-bold text-slate-800 leading-tight truncate mt-1">{{ asignacionesLocales[dia + '-' + hora].local.nombre }}</p>
                                <p class="text-[8px] text-slate-400 italic my-0.5">vs</p>
                                <p class="text-[10px] font-bold text-slate-800 leading-tight truncate">{{ asignacionesLocales[dia + '-' + hora].visitor?.nombre || '...' }}</p>
                            </div>
                            <div v-else class="text-slate-300 text-[10px] font-black text-center">{{ hora }}</div>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <!-- Botones Flotantes -->
        <div class="absolute bottom-6 right-6 z-20 flex flex-col gap-3">
            <button @click="autogenerarJornada" class="w-14 h-14 bg-indigo-600 text-white rounded-full shadow-xl hover:scale-110 transition-all flex items-center justify-center" title="Autogenerar"><i class="fa-solid fa-wand-magic-sparkles"></i></button>
            <button @click="publicarJornada" class="w-14 h-14 bg-emerald-500 text-white rounded-full shadow-xl hover:scale-110 transition-all flex items-center justify-center" title="Publicar a Firestore"><i class="fa-solid fa-cloud-arrow-up"></i></button>
            <button @click="limpiarJornada" class="w-14 h-14 bg-red-500 text-white rounded-full shadow-xl hover:scale-110 transition-all flex items-center justify-center" title="Limpiar Localmente"><i class="fa-solid fa-trash-can"></i></button>
        </div>
    </div>
    `,
    setup(props) {
        const filtroEquipos = ref('');
        const asignacionesLocales = ref({});
        const diasSemana = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
        const esquemaHorarios = {
            "Lunes": ["15:00", "15:50", "16:40", "17:30", "18:20", "19:10", "20:00", "20:50", "21:40"],
            "Martes": ["15:30", "16:45", "18:00", "18:50", "19:40", "20:30", "21:20", "22:10"],
            "Miércoles": ["15:30", "16:45", "18:00", "18:50", "19:40", "20:30", "21:20", "22:10"],
            "Jueves": ["15:15", "16:15", "17:10", "18:00", "18:50", "19:40", "20:30", "21:20", "22:10"],
            "Viernes": ["15:00", "15:50", "16:40", "17:30", "18:20", "19:10", "20:00", "20:50", "21:40"],
            "Sábado": ["09:00", "10:00", "10:50", "11:40", "12:30", "13:20", "14:10", "15:00", "16:00", "16:50", "17:40", "18:30", "19:20", "20:20"]
        };

        const ID_SEMANA_ACTUAL = obtenerIdSemana();

        watch(() => props.partidosSemana, (newVal) => {
            asignacionesLocales.value = { ...newVal };
        }, { immediate: true });

        const equiposFiltrados = computed(() => {
            const conteo = {};
            Object.values(asignacionesLocales.value).forEach(p => {
                if (p.local) conteo[p.local.nombre] = (conteo[p.local.nombre] || 0) + 1;
                if (p.visitor) conteo[p.visitor.nombre] = (conteo[p.visitor.nombre] || 0) + 1;
            });

            const lista = [];
            props.torneos.forEach(t => {
                (t.equipos || []).forEach(eq => {
                    lista.push({ 
                        ...eq, 
                        id: `${t.id}-${eq.nombre}`, 
                        torneoId: t.id, 
                        nombreTorneo: t.nombre,
                        juegos: conteo[eq.nombre] || 0
                    });
                });
            });

            return lista.filter(eq => eq.nombre.toLowerCase().includes(filtroEquipos.value.toLowerCase()));
        });

        const onDragStart = (e, equipo) => e.dataTransfer.setData('text/plain', JSON.stringify(equipo));

        const onDrop = (e, dia, hora) => {
            const key = `${dia}-${hora}`;
            const equipo = JSON.parse(e.dataTransfer.getData('text/plain'));
            const slot = asignacionesLocales.value[key];

            if (!slot) {
                asignacionesLocales.value[key] = { local: equipo, visitor: null, torneoId: equipo.torneoId, nombreTorneo: equipo.nombreTorneo };
            } else if (!slot.visitor) {
                if (slot.torneoId === equipo.torneoId && slot.local.nombre !== equipo.nombre) {
                    slot.visitor = equipo;
                }
            }
        };

        const quitarAsignacion = (dia, hora) => {
            delete asignacionesLocales.value[`${dia}-${hora}`];
        };

        const autogenerarJornada = () => {
            if (props.torneos.length === 0) return alert("No hay torneos cargados.");
            let temp = { ...asignacionesLocales.value };
            
            // 1. Ordenar torneos: Liguilla tiene prioridad sobre temporada regular
            const listaTorneos = [...props.torneos].sort((a, b) => (a.status === 'liguilla' ? -1 : 1));

            listaTorneos.forEach(torneo => {
                const tId = torneo.id;
                const gamesHistory = torneo.games || [];

                // Función auxiliar para obtener estadísticas históricas de un equipo en este torneo
                const getStats = (teamName) => {
                    let total = 0;
                    const opponents = {};
                    gamesHistory.forEach(g => {
                        if (g.local?.nombre === teamName || g.visitor?.nombre === teamName) {
                            total++;
                            const opp = g.local.nombre === teamName ? g.visitor.nombre : g.local.nombre;
                            opponents[opp] = (opponents[opp] || 0) + 1;
                        }
                    });
                    return { total, opponents };
                };

                // Identificar equipos ya asignados esta semana (respeta drag & drop manual)
                const equiposEnTablero = new Set();
                Object.values(temp).forEach(p => {
                    if (p.local) equiposEnTablero.add(p.local.nombre);
                    if (p.visitor) equiposEnTablero.add(p.visitor.nombre);
                });

                if (torneo.status === 'liguilla' && torneo.configLiguilla) {
                    // LÓGICA DE LIGUILLA
                    const ronda = torneo.configLiguilla.rondaActual;
                    const cruces = torneo.configLiguilla.rondas[ronda] || [];
                    cruces.forEach(cruce => {
                        const yaExiste = Object.values(temp).some(a => a.torneoId === tId && a.local.nombre === cruce.local && a.visitor?.nombre === cruce.visitante);
                        if (yaExiste) return;
                        const slots = torneo.horariosPermitidos || [];
                        for (const slotKey of slots) {
                            if (!temp[slotKey]) {
                                temp[slotKey] = { local: { nombre: cruce.local }, visitor: { nombre: cruce.visitante }, torneoId: tId, nombreTorneo: `${torneo.nombre} - ${ronda}` };
                                break;
                            }
                        }
                    });
                } else {
                    // LÓGICA DE TEMPORADA REGULAR (Emparejamiento Inteligente)
                    let disponibles = (torneo.equipos || []).filter(e => !equiposEnTablero.has(e.nombre));
                    
                    // A. Completar visitantes para slots que ya tienen local (Drag & Drop manual)
                    Object.keys(temp).forEach(key => {
                        const p = temp[key];
                        if (p.torneoId === tId && p.local && !p.visitor && disponibles.length > 0) {
                            const statsLocal = getStats(p.local.nombre);
                            // Buscar el mejor oponente: el que menos haya jugado contra él, luego el que menos juegos totales tenga
                            disponibles.sort((a, b) => {
                                const countAgainstA = statsLocal.opponents[a.nombre] || 0;
                                const countAgainstB = statsLocal.opponents[b.nombre] || 0;
                                if (countAgainstA !== countAgainstB) return countAgainstA - countAgainstB;
                                return getStats(a.nombre).total - getStats(b.nombre).total;
                            });
                            const visitor = disponibles.shift();
                            p.visitor = { nombre: visitor.nombre };
                        }
                    });

                    // B. Crear nuevos emparejamientos en los horarios permitidos del torneo
                    const slots = torneo.horariosPermitidos || [];
                    
                    // Ordenar disponibles por menos juegos totales para dar prioridad a los que han jugado menos
                    disponibles.sort((a, b) => getStats(a.nombre).total - getStats(b.nombre).total);

                    while (disponibles.length >= 2) {
                        const slotKey = slots.find(s => !temp[s]);
                        if (!slotKey) break; // No hay más horarios disponibles para este torneo

                        const local = disponibles.shift();
                        const statsLocal = getStats(local.nombre);

                        // Buscar el mejor visitante para este equipo local
                        disponibles.sort((a, b) => {
                            const countAgainstA = statsLocal.opponents[a.nombre] || 0;
                            const countAgainstB = statsLocal.opponents[b.nombre] || 0;
                            if (countAgainstA !== countAgainstB) return countAgainstA - countAgainstB;
                            return getStats(a.nombre).total - getStats(b.nombre).total;
                        });
                        const visitor = disponibles.shift();

                        temp[slotKey] = { local: { nombre: local.nombre }, visitor: { nombre: visitor.nombre }, torneoId: tId, nombreTorneo: torneo.nombre };
                    }
                }
            });
            asignacionesLocales.value = temp;
        };

        const publicarJornada = async () => {
            if (!confirm("¿Deseas guardar cambios en Firestore?")) return;
            try {
                await setDoc(doc(db, "jornadas_semanales", ID_SEMANA_ACTUAL), { 
                    partidos: asignacionesLocales.value,
                    ultimaActualizacion: new Date().toISOString()
                });
                alert("¡Jornada publicada!");
            } catch (e) { console.error(e); }
        };
        
        const limpiarJornada = () => { if(confirm("¿Limpiar localmente?")) asignacionesLocales.value = {}; };

        return { filtroEquipos, asignacionesLocales, diasSemana, esquemaHorarios, equiposFiltrados, onDragStart, onDrop, quitarAsignacion, autogenerarJornada, publicarJornada, limpiarJornada };
    }
};