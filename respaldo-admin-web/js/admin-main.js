import Tournaments from './components/Tournaments.js';
import WEklyView from './components/WEklyView.js';
import Games from './components/Games.js';
import { db } from './firebase-config.js';
import { collection, onSnapshot, query, where, doc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { obtenerIdSemana } from './admin-wEk/config.js';

const { createApp, ref, shallowRef, onMounted, reactive } = Vue;

const app = createApp({
    setup() {
        const currentView = shallowRef('Tournaments');
        const torneos = ref([]);
        const partidosSemana = ref({});
        const loading = reactive({
            torneos: true,
            jornada: true
        });

        const ID_SEMANA_ACTUAL = obtenerIdSemana();

        const setView = (viewName) => {
            currentView.value = viewName;
            window.location.hash = viewName.toLowerCase();
        };

        // --- LISTENERS GLOBALES (Snapshot) ---
        
        onMounted(() => {
            // 1. Escuchar Torneos (Activos o en Liguilla)
            const qTorneos = query(collection(db, "torneos"), where("status", "!=", "inactivo"));
            onSnapshot(qTorneos, (snapshot) => {
                torneos.value = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
                loading.torneos = false;
            });

            // 2. Escuchar Jornada de la Semana Actual
            const docJornada = doc(db, "jornadas_semanales", ID_SEMANA_ACTUAL);
            onSnapshot(docJornada, (snap) => {
                if (snap.exists()) {
                    partidosSemana.value = snap.data().partidos || {};
                } else {
                    partidosSemana.value = {};
                }
                loading.jornada = false;
            });

            // Manejar Hash inicial
            const hash = window.location.hash.replace('#', '');
            if (hash === 'wEklyview') setView('WEklyView');
            else if (hash === 'games') setView('Games');
            else setView('Tournaments');
        });

        return {
            currentView,
            setView,
            torneos,
            partidosSemana,
            loading
        };
    }
});

app.component('Tournaments', Tournaments);
app.component('WEklyView', WEklyView);
app.component('Games', Games);

app.mount('#app');