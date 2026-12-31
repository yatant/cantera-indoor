import { db, rtdb } from './firebase-config.js';
import { ref, onValue, goOffline, goOnline, set as rtdbSet, serverTimestamp } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-database.js";
import { collection, doc, getDoc, getDocFromCache, getDocs, getDocsFromCache, onSnapshot, query, where, orderBy, limit } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";
import {
    DIAS, obtenerIdSemana, diaDeHoy, diaDeJuego, fechasDeLaSemana, inicioDeSemana,
    normalizar, coincide, cercania, nombreDe, idDe, edad, coloresDeTorneos, iniciales,
} from './public-index/utils.js';
import { imagenResultado } from './public-index/imagen-resultado.js';
import { imagenJugador, textoJugador } from './public-index/imagen-jugador.js';
import { imagenTarjeta } from './public-index/imagen-tarjeta.js';
import { CANCHAS, RAPIDO, canchaDe, canchaDeTorneo, jornadaId, enVivoId } from './public-index/canchas.js';
import { expandirTorneo } from './public-index/partidos-compactos.js';
import { escucharConVersion, almacenVersiones, VERSION_TORNEOS, VERSION_JORNADAS } from './public-index/versiones.js';
import { RUTA_PATROCINADORES, patrocinadoresDe, activos as patrocinadoresActivos, hayQueRefrescar } from './public-index/patrocinadores.js';
import { partidosDelEquipo, icsPartidos, nombreArchivoIcs } from './public-index/calendario.js';
import { metaDeVista, aplicarMeta } from './public-index/seo.js';
import { resultadosOrdenados, paginar, buscarResultado, partidoDeResultado, claveResultado } from './public-index/resultados-torneo.js';
import { procesarEstadisticas, buscarResultadoPartido, cuadroLiguilla, golesDe, ganadorDe, historialJugador, mvpPorJugador } from './public-index/stats-engine.js';
import { colorEquipo, proximoPartido, partesCuenta, movimientoTabla, lugaresLiguilla, puntosRadar, podio, torneoDePortada, cifrasSemana, agruparPorEstado, franjaPortada, enlaceCompartirWhatsApp, textoCompartirPartido, textoCompartirJugador, fasesTorneo, temporadasSalon, campeonesDeTemporada } from './public-index/portada.js';
import { esCorto, TIPOS, tipoDe, tablasGrupos, clasificados, resolver, diasConPartidos } from './public-index/torneo-corto.js';
import { horariosRenta, mensajeRenta, horarioSemanal } from './public-index/renta.js';
import { RUTA_CONTACTO, contactoDe, contactoVencido, enlaceWhatsApp, telefonoBonito } from './public-index/contacto.js';
import { ESQUEMA } from './admin/comun/horarios.js';
import { faltaPara, textoTarjetas } from './admin/comun/interaccion.js';
import { leerRutaEquipo, rutaEquipo, resumenEquipo } from './public-index/equipo.js';
import { rutaDe, leerRuta } from './public-index/rutas.js';
import { leerRutaComparar, rutaComparar, compararJugadores, marcadorComparacion, frenteAFrente } from './public-index/comparar.js';
import { buscarTodo, MIN_LETRAS, partesResaltadas, agregarReciente, punterosDeTorneos } from './public-index/buscador.js';
import { vivoVigente, canchasEnVivo as canchasConVivo } from './public-index/en-vivo.js';
import { crearEscuchas, crearMedidor, lecturasDe, textoActualizado } from './public-index/escuchas.js';
import { terminoBusqueda, listasLideres, jugadorWeb, golesPorPartido, LIMITE_BUSQUEDA, MIN_LETRAS_JUGADOR, MIN_PARTIDOS_PROMEDIO } from './public-index/jugadores-web.js';
import {
    cifrasTorneo, disciplinaTorneo, mvpDelTorneo, previaPartido, figurasSemana, recordContraRivales,
} from './public-index/cifras-web.js';
import { conviene3D } from './public-index/visor3d.js';
import { salonDesdeResumen, historialDesdeResumen, frenteDesdeHistoriales, torneosDelResumen } from './public-index/resumenes-torneo.js';
import { CLAVE_QUINIELA, SIGNOS, clavePronostico, signoDe, cerrado as quinielaCerrada, calificar, limpiar as limpiarQuiniela, textoQuiniela, CLAVE_FICHAS_QUINIELA, fichaPartido, limpiarFichas, historialQuiniela } from './public-index/quiniela.js';
import {
    VOTO_HORAS, CLAVE_VOTANTE, CLAVE_MIS_VOTOS, FORMATO_VOTANTE, rutaVotos, nuevoVotante, candidatosDe,
    votacionAbierta, minutosRestantes, contarVotos,
} from './public-index/votos-mvp.js';
import { resumenCaraACara, zonaDeEquipo, resumenDeSemana, serieDeGoles, puntajeQuiniela, fotoVivo, avisosDeVivo } from './public-index/aficion.js';
import {
    salonDeTemporada, recordsDeJugadores, masFinales, mayorRacha, rutaTorneo, leerRutaTorneo, resumenTorneo, actividadReciente,
    tarjetaCampeon, tarjetaTabla, tarjetaGoleadores, tarjetaSemana, tarjetaQuiniela, quinielaPorTemporada, insigniasQuiniela, compararEquipos,
} from './public-index/historia-web.js';

const { createApp, reactive, computed, watch, watchEffect, onMounted, onUnmounted, nextTick, ref: refVue, toRefs, markRaw } = Vue;

/** Secciones de la web (cada una con su dirección: /torneos, /jugadores, /salon, /actividad). */
// 'renta' está oculta por ahora (aún no se decide si se implementa); /renta abre Partidos.
const SECCIONES = ['partidos', 'torneos', 'jugadores', 'salon', 'actividad' /* , 'renta' */];

/** Con «reducir movimiento» no hay animaciones de entrada, conteos ni transiciones entre vistas. */
const sinMovimiento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Cambia la vista con una transición suave (View Transitions API) donde el navegador la tiene;
 * en los demás, o con «reducir movimiento», cambia directo.
 */
function conTransicion(cambiar) {
    if (!document.startViewTransition || sinMovimiento()) { cambiar(); return; }
    // Si otra transición empieza antes de terminar, el navegador salta esta: no es un error
    const t = document.startViewTransition(async () => { cambiar(); await nextTick(); });
    [t.ready, t.finished, t.updateCallbackDone].forEach(pr => pr?.catch(() => {}));
}

/**
 * Cada cuánto se vuelven a pedir al servidor los resúmenes de torneos cerrados (resumen/salon,
 * historial_jugadores/{id}) y un torneo archivado abierto suelto. Casi no cambian: mientras tanto
 * se usan de la copia local (0 lecturas).
 */
const RESUMENES_VIGENCIA_MS = 24 * 60 * 60 * 1000;

/**
 * La web pública nunca baja la lista completa de jugadores: Jugadores abre con resumen/lideres (1 lectura,
 * copia de hasta 5 min), la ficha lee jugadores/{id} (1 lectura) y el buscador consulta al dar Enter, con
 * a lo más LIMITE_BUSQUEDA resultados (public-index/jugadores-web.js).
 */
const LIDERES_VIGENCIA_MS = 5 * 60 * 1000;
const CLAVE_RESUMENES_LEIDOS = 'resumenesLeidos';

/**
 * Medir lecturas de Firestore: abre la web con ?medir (se recuerda en la pestaña) y escribe
 * lecturasCantera() en la consola. Cuenta los documentos que llegan del servidor por sección.
 */
const MEDIR = (() => {
    try {
        if (new URLSearchParams(location.search).has('medir')) sessionStorage.setItem('medir', '1');
        return !!sessionStorage.getItem('medir');
    } catch { return false; }
})();
const medidor = crearMedidor((() => { try { return JSON.parse(sessionStorage.getItem('lecturas') || '{}'); } catch { return {}; } })());
if (MEDIR) window.lecturasCantera = () => { console.table(medidor.resumen()); return medidor.resumen(); };

/** Envuelve la respuesta de una escucha para contar sus lecturas en la sección indicada. */
function contando(seccion, alLlegar) {
    let primera = true, firma = null;
    return (snap) => {
        // Documento suelto: solo cuenta si su contenido cambió (no por un aviso del servidor sin cambios)
        let cambio = true;
        if (typeof snap.docChanges !== 'function' && !snap.metadata?.fromCache) {
            const nueva = JSON.stringify(snap.data() ?? null);
            cambio = nueva !== firma;
            firma = nueva;
        }
        const n = lecturasDe(snap, primera, cambio);
        if (!snap.metadata?.fromCache) primera = false;
        if (n) {
            medidor.sumar(seccion, n);
            try { sessionStorage.setItem('lecturas', JSON.stringify(medidor.datos())); } catch { /* sin almacenamiento */ }
            if (MEDIR) console.info(`[lecturas] ${seccion} +${n}`, medidor.resumen());
        }
        alLlegar(snap);
    };
}

/** Una jornada ya terminada se guarda: si se leyó del servidor después de que acabó, no se vuelve a pedir. */
const CLAVE_JORNADAS_LEIDAS = 'jornadasLeidas';

/** Enlace limpio a la ficha de un jugador: /jugador/{id}. */
const RUTA_JUGADOR = /^\/jugador\/([^/]+)\/?$/;

/** Lee un JSON guardado en el navegador (null si no hay o no se puede). */
function leerGuardado(clave) {
    try { return JSON.parse(localStorage.getItem(clave) || 'null'); } catch { return null; }
}
function guardar(clave, valor) {
    try { localStorage.setItem(clave, JSON.stringify(valor)); } catch { /* sin almacenamiento */ }
}

/** Equipo que sigue esta persona (solo en su navegador, sin cuenta): { torneoId, equipo }. */
function leerMiEquipo() {
    try {
        const v = JSON.parse(localStorage.getItem('miEquipo') || 'null');
        return v?.torneoId && v?.equipo ? { torneoId: String(v.torneoId), equipo: String(v.equipo) } : null;
    } catch { return null; }
}

const appVue = createApp({
    setup() {
        const state = reactive({
            seccion: 'partidos',          // partidos | torneos | jugadores | salon | actividad
            cancha: (() => { try { return canchaDe(localStorage.getItem('cancha')).id; } catch { return RAPIDO; } })(),
            dia: diaDeHoy(),
            busqueda: '',
            anioSalon: null, // temporada elegida en el salón de la fama (null = todas)
            busquedaJugador: '',
            // Búsquedas de jugadores enviadas con Enter: { termino, lista, cargando } por buscador
            busquedas: { jugadores: null, rival: null, global: null },
            cargandoJornada: true,
            cargandoTorneos: true,
            cargandoLideres: true,
            lideres: null,                // resumen/lideres: los primeros de cada categoría y la referencia de la carta
            jugadoresFaltan: {},          // ids que se buscaron y no existen (la ficha se cierra)
            cargandoVivo: true,
            jornada: {},
            torneos: {},             // solo activos y en liguilla (los inactivos no se descargan en cada visita)
            // La web nunca descarga torneos archivados en bloque: usa sus resúmenes (resumenes-torneo.js)
            salonResumen: null,      // resumen/salon (1 lectura): Salón de la fama y buscador
            historiales: {},         // historial_jugadores/{id} (1 lectura por jugador): ficha y comparar
            torneosSueltos: {},      // torneo archivado abierto suelto (página de equipo o resultado viejo): 1 lectura
            jugadores: {},           // solo los que se han visto: líderes, resultados de búsqueda y fichas abiertas
            vivos: {},               // marcador en vivo de cada cancha: { [cancha]: en_vivo/… }
            torneoSel: null,
            detalle: null,                // { tipo: 'partido', key } | { tipo: 'resultado', torneoId, clave } | { tipo: 'jugador', id } | { tipo: 'vivo' } | { tipo: 'miEquipo' }
                                          // | { tipo: 'equipo', torneoId, equipo } | { tipo: 'comparar', a, b } | { tipo: 'buscar' } | { tipo: 'quiniela' }
                                          // | { tipo: 'torneo', torneoId } (página de un torneo, también de temporadas pasadas)
            paginaResultados: 1,          // página de «Resultados» del torneo (de 5 en 5)
            pestanaDetalle: 'resumen',
            pestanaJugador: 'resumen',    // resumen | torneos | partidos
            miEquipo: leerMiEquipo(),
            tema: (() => { try { return localStorage.getItem('tema'); } catch { return null; } })(),
            aviso: null,
            semanaOffset: 0,              // 0 = esta semana, -1 = la anterior…
            generandoImagen: false,
            patrocinadores: [],
            contacto: { whatsapp: '' },
            ahora: Date.now(),            // reloj de la portada y de Renta (se mueve cada 30 s)
            golFlash: false,              // «¡GOL!» en el banner en vivo
            subActiva: 'tabla',           // sección visible del torneo (pestañas fijas)
            copa: null,                   // estadísticas de Copa Cantera por jugador (se cargan al abrir una ficha)
            sueltosListos: {},            // ya se intentó leer ese torneo archivado (exista o no)
            pestanaEquipo: 'resumen',     // resumen | plantilla | partidos | comparar
            rivalEquipo: null,            // equipo con el que se compara en la página de un equipo
            busquedaGlobal: '',
            recientesBusqueda: (() => { const v = leerGuardado('busquedasRecientes'); return Array.isArray(v) ? v : []; })(),
            busquedaRival: '',            // elegir con quién comparar
            pronosticos: limpiarQuiniela(leerGuardado(CLAVE_QUINIELA) || {}),
            fichasQuiniela: leerGuardado(CLAVE_FICHAS_QUINIELA) || {},
            votos: {},                    // votos del MVP de la afición del partido abierto (Realtime Database)
            cargandoVotos: false,
            misVotos: leerGuardado(CLAVE_MIS_VOTOS) || {},   // { ruta: clave del jugador votado }
            votando: false,
            actualizado: null,            // cuándo llegaron del servidor los últimos torneos o jornada
            desdeCache: false,            // lo que se ve es la copia local (aún no responde el servidor)
        });

        // ---------- Semana que se está viendo ----------

        /** Un día dentro de la semana elegida (hoy, movido N semanas). */
        const referencia = computed(() => {
            const hoy = new Date();
            return new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + state.semanaOffset * 7, 12);
        });
        const esEstaSemana = computed(() => state.semanaOffset === 0);
        const semana = computed(() => obtenerIdSemana(referencia.value));
        /** Semana de hoy (el pie la muestra aunque se esté viendo otra). */
        const semanaActual = computed(() => obtenerIdSemana(new Date(state.ahora)));
        const fechas = computed(() => fechasDeLaSemana(referencia.value));
        const desde = computed(() => inicioDeSemana(referencia.value));
        const hasta = computed(() => { const d = new Date(desde.value); d.setDate(d.getDate() + 7); return d; });

        /** "2 – 7 nov" (lunes a sábado de la semana elegida). */
        const rangoSemana = computed(() => {
            const f = fechas.value, ini = f[diasSemana.value[0]], fin = f[DIAS[DIAS.length - 1]];
            const mes = (d) => d.toLocaleDateString('es-MX', { month: 'short' }).replace('.', '');
            return ini.getMonth() === fin.getMonth()
                ? `${ini.getDate()} – ${fin.getDate()} ${mes(fin)}`
                : `${ini.getDate()} ${mes(ini)} – ${fin.getDate()} ${mes(fin)}`;
        });
        const diasSemana = computed(() => diasConPartidos(state.jornada, DIAS));
        const cambiarSemana = (delta) => {
            state.semanaOffset = Math.min(0, state.semanaOffset + delta);
            if (state.semanaOffset === 0) state.dia = diaDeHoy(); // al volver a esta semana se muestra hoy
        };
        const irAEstaSemana = () => cambiarSemana(-state.semanaOffset);

        // Una escucha por conjunto de datos; se pausan con la pestaña oculta (ver escuchas.js)
        const escuchas = crearEscuchas();

        /** Hora en que llegó del servidor lo último (torneos o jornada) y si lo que se ve es la copia local. */
        const marcarFrescura = (snap, alDia = false) => {
            if (snap.metadata?.fromCache && !alDia) { state.desdeCache = true; return; }
            state.desdeCache = false;
            state.actualizado = Date.now();
        };

        // Versión de torneos y jornadas en Realtime Database (public-index/versiones.js): si no cambió desde la
        // última descarga, se usa la copia local de Firestore y recargar la página no vuelve a cobrar lecturas.
        const versiones = almacenVersiones('versiones-publico');
        const suscribirVersion = (clave) => (cb, alFallar) =>
            onValue(ref(rtdb, `versiones/${clave}`), (snap) => cb(snap.val()), (e) => { console.warn('Versión:', e); alFallar?.(e); });

        let pedidoJornada = 0;
        function escucharJornada([sem, cancha]) {
            const id = jornadaId(sem, cancha);
            const pedido = ++pedidoJornada;
            state.cargandoJornada = true;
            state.jornada = {};
            const poner = (datos) => {
                if (pedido !== pedidoJornada) return; // ya se eligió otra semana
                const primera = state.cargandoJornada;
                state.jornada = datos?.partidos || {};
                state.cargandoJornada = false;
                // El domingo solo sale si tiene partidos (torneos cortos); ese día se abre en domingo
                if (primera && esEstaSemana.value && state.dia === diaDeHoy()) state.dia = diaDeJuego(state.jornada);
                if (!diasSemana.value.includes(state.dia)) state.dia = DIAS[0];
            };
            // Semanas pasadas: ya no cambian, se leen una vez (sin escucha) y, si este navegador ya
            // la descargó después de que terminó, de su copia local (0 lecturas).
            if (sem !== obtenerIdSemana(new Date())) {
                escuchas.cerrar('jornada');
                const ref = doc(db, "jornadas_semanales", id);
                const leidas = leerGuardado(CLAVE_JORNADAS_LEIDAS) || {};
                const delServidor = () => getDoc(ref).then(snap => {
                    contando('jornada', () => {})(snap);
                    guardar(CLAVE_JORNADAS_LEIDAS, { ...leidas, [id]: Date.now() });
                    poner(snap.data());
                });
                const terminada = hasta.value.getTime() + 24 * 60 * 60 * 1000;
                const pedir = (leidas[id] || 0) > terminada
                    ? getDocFromCache(ref).then(snap => poner(snap.data())).catch(delServidor)
                    : delServidor();
                pedir.catch(e => { console.error(e); if (pedido === pedidoJornada) state.cargandoJornada = false; });
                return;
            }
            const refJornada = doc(db, "jornadas_semanales", id);
            escuchas.escuchar('jornada', () => escucharConVersion({
                suscribirVersion: suscribirVersion(VERSION_JORNADAS), clave: 'jornada:' + id, guardado: versiones,
                abrir: (alServidor) => onSnapshot(refJornada, { includeMetadataChanges: true }, contando('jornada', snap => {
                    if (!snap.metadata.fromCache) alServidor();
                    marcarFrescura(snap);
                    poner(snap.data());
                }), e => { console.error(e); state.cargandoJornada = false; }),
                // Sin cambios desde la última descarga: de la copia local (0 lecturas)
                desdeCopia: () => getDocFromCache(refJornada).then(snap => { marcarFrescura(snap, true); poner(snap.data()); return true; }, () => false),
            }));
        }

        /**
         * Escucha el marcador de las tres canchas (Realtime Database no cobra por lectura; como la TV
         * con OTRAS_CANCHAS): así cada botón de cancha marca «En vivo» aunque no sea la elegida.
         */
        function escucharVivos() {
            const respondieron = new Set();
            const listo = (id) => { respondieron.add(id); if (respondieron.size === CANCHAS.length) state.cargandoVivo = false; };
            CANCHAS.forEach(c => onValue(ref(rtdb, `en_vivo/${enVivoId(c.id)}`), snap => {
                state.vivos = { ...state.vivos, [c.id]: snap.val() || null };
                listo(c.id);
            }, e => { console.error(e); listo(c.id); }));
        }

        // Con la pestaña oculta se cierra la conexión al marcador (el plan gratuito admite 100 a la vez)
        // y al volver se reabre y trae el marcador al día.
        document.addEventListener('visibilitychange', () => {
            const oculta = document.visibilityState === 'hidden';
            if (oculta) goOffline(rtdb); else goOnline(rtdb);
            escuchas.visibilidad(oculta);
        });

        // ---------- Cancha ----------

        const canchaActual = computed(() => canchaDe(state.cancha));
        watch(() => state.cancha, (c) => { try { localStorage.setItem('cancha', c); } catch { /* sin almacenamiento */ } });
        /** "shootouts" o "penales", según la cancha del torneo. */
        const desempate = (torneoId) => canchaDe(torneoPorId(torneoId)?.cancha).desempate;

        // ---------- Datos en tiempo real ----------

        onMounted(() => {
            watch(() => [semana.value, state.cancha], escucharJornada, { immediate: true });
            escucharVivos();

            // Solo torneos activos y en liguilla: los de temporadas pasadas no gastan lecturas en cada visita
            const consultaTorneos = query(collection(db, "torneos"), where("status", "in", ["activo", "liguilla"]));
            const alTorneos = (snap, alDia = false) => {
                marcarFrescura(snap, alDia);
                // Solo cambió de dónde vienen (copia local → servidor): no hay que recalcular tablas
                if (!state.cargandoTorneos && !snap.docChanges().length) return;
                // Los torneos son grandes (todos sus partidos): van sin proxies de Vue (markRaw) y los que no
                // cambiaron conservan su objeto, así sus tablas no se recalculan (ver statsPorTorneo).
                const cambiados = new Set(snap.docChanges().map(c => c.doc.id));
                const t = {};
                snap.forEach(d => {
                    const antes = state.torneos[d.id];
                    t[d.id] = antes && !cambiados.has(d.id) ? antes : markRaw(expandirTorneo({ id: d.id, ...d.data() }));
                });
                // Un enlace a un torneo abre la cancha de ese torneo
                if (state.cargandoTorneos && t[state.torneoSel]) state.cancha = canchaDeTorneo(t[state.torneoSel]);
                state.torneos = t;
                state.cargandoTorneos = false;
            };
            escuchas.escuchar('torneos', () => escucharConVersion({
                suscribirVersion: suscribirVersion(VERSION_TORNEOS), clave: 'torneos', guardado: versiones,
                abrir: (alServidor) => onSnapshot(consultaTorneos, { includeMetadataChanges: true }, contando('torneos', snap => {
                    if (!snap.metadata.fromCache) alServidor();
                    alTorneos(snap);
                }), e => { console.error(e); state.cargandoTorneos = false; }),
                // Sin cambios desde la última descarga: de la copia local (0 lecturas)
                desdeCopia: () => getDocsFromCache(consultaTorneos).then(snap => { if (snap.empty) return false; alTorneos(snap, true); return true; }),
            }));

            cargarPatrocinadores();
            cargarContacto();
            aplicarTema();
            setInterval(() => { state.ahora = Date.now(); }, 30_000);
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
        // ---------- WhatsApp del negocio (botón flotante, pie y Renta) ----------
        // Lo escribe el admin en Cuenta; a lo más 1 lectura cada 6 horas por visitante.

        const CLAVE_CONTACTO = 'contacto';
        async function cargarContacto() {
            let guardado = null;
            try { guardado = JSON.parse(localStorage.getItem(CLAVE_CONTACTO) || 'null'); } catch { /* sin almacenamiento */ }
            if (guardado) state.contacto = contactoDe(guardado);
            if (guardado && !contactoVencido(guardado.t, Date.now())) return;
            try {
                state.contacto = contactoDe((await getDoc(doc(db, ...RUTA_CONTACTO))).data());
                try { localStorage.setItem(CLAVE_CONTACTO, JSON.stringify({ t: Date.now(), ...state.contacto })); } catch { /* sin almacenamiento */ }
            } catch (e) { console.error('Contacto:', e); }
        }
        const whatsapp = (texto) => enlaceWhatsApp(state.contacto.whatsapp, texto);
        const MENSAJE_WHATSAPP = 'Hola, quiero información de La Cantera Indoor.';

        /** Un logo que no carga (enlace roto) no deja un hueco. */
        const ocultarPatrocinador = (id) => { state.patrocinadores = state.patrocinadores.filter(p => p.id !== id); };

        // ---------- Tema: automático (el del teléfono), oscuro o claro ----------

        const aplicarTema = () => {
            if (state.tema) document.documentElement.dataset.theme = state.tema;
            else delete document.documentElement.dataset.theme;
        };
        const oscuroActivo = () => state.tema ? state.tema === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
        /** Automático → oscuro → claro → automático. */
        const cambiarTema = () => {
            state.tema = state.tema === null ? 'dark' : state.tema === 'dark' ? 'light' : null;
            try { state.tema ? localStorage.setItem('tema', state.tema) : localStorage.removeItem('tema'); } catch { /* sin almacenamiento */ }
            conTransicion(aplicarTema);
            avisar(state.tema === 'dark' ? 'Tema oscuro' : state.tema === 'light' ? 'Tema claro' : 'Tema automático (el de tu teléfono)');
        };
        const iconoTema = computed(() => state.tema === 'dark' ? 'fa-moon' : state.tema === 'light' ? 'fa-sun' : 'fa-circle-half-stroke');
        const nombreTema = computed(() => state.tema === 'dark' ? 'Tema oscuro' : state.tema === 'light' ? 'Tema claro' : 'Tema automático');

        // ---------- Navegación con transición ----------

        const irA = (seccion) => conTransicion(() => {
            state.seccion = seccion;
            if (seccion === 'renta') irAEstaSemana();
            window.scrollTo({ top: 0 });
        });
        const elegirCancha = (id) => { if (id !== state.cancha) conTransicion(() => { state.cancha = id; }); };
        const elegirDia = (d) => { if (d !== state.dia) conTransicion(() => { state.dia = d; }); };

        // ---------- Interacción: deslizar entre días, hoy a la vista, foco y anuncios ----------

        /** Deslizar el dedo a los lados sobre los partidos cambia de día (como en la app). */
        const toque = { x: 0, y: 0, t: 0 };
        const inicioToque = (e) => { const p = e.changedTouches[0]; toque.x = p.clientX; toque.y = p.clientY; toque.t = Date.now(); };
        const finToque = (e) => {
            if (state.busqueda) return;
            const p = e.changedTouches[0];
            const dx = p.clientX - toque.x, dy = p.clientY - toque.y;
            if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5 || Date.now() - toque.t > 600) return;
            const i = diasSemana.value.indexOf(state.dia) + (dx < 0 ? 1 : -1);
            if (i >= 0 && i < diasSemana.value.length) elegirDia(diasSemana.value[i]);
        };
        /** La tira de días deja a la vista el día elegido (en teléfono no caben los seis). */
        // Mueve solo la tira de días, no la página (scrollIntoView la bajaba si la tira quedaba fuera de la pantalla)
        const centrarDia = () => nextTick(() => {
            const dia = document.querySelector('.days .day.on'), tira = dia?.closest('.days');
            if (!tira) return;
            const a = dia.getBoundingClientRect(), b = tira.getBoundingClientRect();
            tira.scrollBy({ left: a.left + a.width / 2 - b.left - b.width / 2, behavior: sinMovimiento() ? 'auto' : 'smooth' });
        });
        watch(() => state.dia, centrarDia);
        onMounted(() => setTimeout(centrarDia, 400));

        /** "en 2 h" junto a la hora de un partido de hoy que todavía no empieza. */
        const faltaTexto = (p) => {
            if (!esEstaSemana.value || p.resultado || esEnVivo(p) || !p.hora) return null;
            const f = fechas.value[p.dia];
            if (!f) return null;
            const [h, m] = p.hora.split(':').map(Number);
            const inicio = new Date(f.getFullYear(), f.getMonth(), f.getDate(), h, m || 0);
            if (inicio.toDateString() !== new Date(state.ahora).toDateString()) return null;
            return faltaPara((inicio - state.ahora) / 60000);
        };

        // Al abrir un detalle el foco pasa a su botón de cerrar; al cerrarlo regresa a donde estaba
        let focoAntes = null;
        watch(() => !!state.detalle, (abierto) => {
            if (abierto) {
                focoAntes = document.activeElement;
                nextTick(() => document.querySelector('.sheet .close')?.focus({ preventScroll: true }));
            } else if (focoAntes?.isConnected) {
                focoAntes.focus({ preventScroll: true });
                focoAntes = null;
            }
        });

        // Sin internet: aviso fijo arriba (los datos que ya se vieron siguen en la copia local)
        const enLinea = refVue(navigator.onLine !== false);
        addEventListener('online', () => { enLinea.value = true; });
        addEventListener('offline', () => { enLinea.value = false; });

        /** «Actualizado hace 3 min» (se mueve con el reloj de la portada, cada 30 s). */
        const actualizadoTexto = computed(() => textoActualizado(state.actualizado, state.ahora));

        /** Toca un equipo de la tabla: abre Partidos con sus partidos de la semana. */
        const verPartidosDe = (equipo) => conTransicion(() => { state.busqueda = equipo; state.seccion = 'partidos'; scrollTo({ top: 0 }); });
        const elegirTorneo = (id) => { if (id !== state.torneoSel) conTransicion(() => { state.torneoSel = id; }); };

        // ---------- Colores y estadísticas por torneo ----------

        const colores = computed(() => coloresDeTorneos(Object.keys(state.torneos)));
        const colorTorneo = (id) => colores.value[id] || '#737373';

        // Tabla de cada torneo, guardada por objeto: solo se recalcula el torneo que cambió
        const statsCache = new WeakMap();
        const statsDeTorneo = (t) => {
            if (!statsCache.has(t)) {
                const st = procesarEstadisticas(t.games || [], t.equipos || []);
                // Un torneo corto no tiene tabla general: tiene grupos o llave (`filas`: solo para las cifras)
                statsCache.set(t, { ...st, filas: st.tabla, tabla: esCorto(t) ? [] : st.tabla });
            }
            return statsCache.get(t);
        };
        const statsPorTorneo = computed(() => {
            const r = {};
            Object.values(state.torneos).forEach(t => { r[t.id] = statsDeTorneo(t); });
            return r;
        });
        /** Estadísticas de los torneos archivados abiertos sueltos (resultado o página de equipo). */
        const statsSueltos = computed(() => {
            const r = {};
            Object.values(state.torneosSueltos).forEach(t => { r[t.id] = procesarEstadisticas(t.games || [], t.equipos || []); });
            return r;
        });
        const SIN_STATS = { tabla: [], topGoleadores: [], juegoLimpio: [] };
        /** Estadísticas de un torneo activo o de uno archivado ya leído suelto. */
        const statsDe = (torneoId) => statsPorTorneo.value[torneoId] || statsSueltos.value[torneoId] || SIN_STATS;

        const torneosVisibles = computed(() =>
            Object.values(state.torneos)
                .filter(t => t.status !== 'inactivo' && canchaDeTorneo(t) === state.cancha)
                .sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '')));

        watch(torneosVisibles, (lista) => {
            if (state.cargandoTorneos) return; // mantiene el torneo del enlace hasta que carguen
            if (!lista.find(t => t.id === state.torneoSel)) state.torneoSel = lista[0]?.id || null;
        }, { immediate: true });

        // ---------- En vivo ----------

        /** Partido en vivo de la cancha elegida (null si no hay o caducó). */
        const vivoActivo = computed(() => vivoVigente(state.vivos[state.cancha], state.ahora));
        /** { [cancha]: true } de las canchas con partido en vivo (aviso en sus botones). */
        const canchasEnVivo = computed(() => canchasConVivo(state.vivos, state.ahora));

        /** ¿Se muestran la cancha y la copa en 3D? Si algo falla se apaga y quedan los dibujos de siempre. */
        const hay3D = refVue(conviene3D());

        const anuncioVivo = refVue('');
        // «¡GOL!» en el banner cuando sube el marcador del mismo partido
        let temporizadorGol = null;
        watch(() => vivoActivo.value ? [vivoActivo.value.partidoKey || vivoActivo.value.local?.nombre, (vivoActivo.value.local?.goles || 0) + (vivoActivo.value.visitor?.goles || 0)] : null,
            (nuevo, viejo) => {
                if (!nuevo || !viejo || nuevo[0] !== viejo[0] || nuevo[1] <= viejo[1]) return;
                state.golFlash = true;
                // Lectores de pantalla: «Gol. Tigres 2, Pumas 1» (región aria-live de index.html)
                const v = vivoActivo.value;
                anuncioVivo.value = `Gol. ${v.local?.nombre || 'Local'} ${v.local?.goles || 0}, ${v.visitor?.nombre || 'Visitante'} ${v.visitor?.goles || 0}`;
                clearTimeout(temporizadorGol);
                temporizadorGol = setTimeout(() => { state.golFlash = false; }, 2600);
            });

        const esEnVivo = (p) => {
            const v = vivoActivo.value;
            if (!v || !esEstaSemana.value || p.esResultado) return false;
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
                    finalizado: v.status === 'finalizado', corto: v.corto || '', porDefinir: !!v.porDefinir,
                };
                const t = state.torneos[p.torneoId];
                p.resultado = p.finalizado && t ? (p.corto && t.games || []).find(g => g.corto === p.corto) || buscarResultadoPartido(t.games, p.local, p.visitor, desde.value, hasta.value) : null;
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

        // ---------- Portada: siguiente partido de la cancha que se ve ----------

        const proximo = computed(() => esEstaSemana.value ? proximoPartido(partidos.value, fechas.value, state.ahora) : null);
        /** "Hoy 18:00", "Mañana 18:00" o "Jueves 11 · 18:00". */
        const cuandoEs = (p) => {
            if (!p?.fecha) return '';
            const hoy = new Date(state.ahora), f = p.fecha;
            const dias = Math.round((new Date(f.getFullYear(), f.getMonth(), f.getDate()) - new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())) / 86400000);
            return dias === 0 ? `Hoy · ${p.hora}` : dias === 1 ? `Mañana · ${p.hora}` : `${p.dia} ${f.getDate()} · ${p.hora}`;
        };
        const verJornada = () => document.getElementById('jornada')?.scrollIntoView({ behavior: sinMovimiento() ? 'auto' : 'smooth', block: 'start' });
        const abrirProximo = () => {
            const p = proximo.value;
            if (!p) return;
            state.dia = p.dia;
            abrirPartido(p);
        };

        /** [goles local, goles visitante] según la orientación del partido programado. */
        const marcador = (p) => {
            if (esEnVivo(p)) return [vivoActivo.value.local?.goles || 0, vivoActivo.value.visitor?.goles || 0];
            const g = p.resultado;
            if (!g) return null;
            return normalizar(g.local.nombre) === normalizar(p.local)
                ? [golesDe(g.local), golesDe(g.visitor)]
                : [golesDe(g.visitor), golesDe(g.local)];
        };

        // ---------- Portada: cifras, tabla corta y goleador (de los torneos ya cargados, sin lecturas nuevas) ----------
        const portadaVisible = computed(() => state.seccion === 'partidos' && esEstaSemana.value && !state.busqueda);
        const cifras = computed(() => cifrasSemana(partidos.value, marcador));
        /** Goleador de la semana y partido con más goles, de la jornada cargada. */
        const figuras = computed(() => figurasSemana(partidos.value));
        const resumenPortada = computed(() => {
            const t = torneoDePortada(torneosVisibles.value, state.miEquipo?.torneoId);
            if (!t) return null;
            const st = statsPorTorneo.value[t.id] || { tabla: [], topGoleadores: [] };
            return { torneo: t, tabla: st.tabla.slice(0, 5), total: st.tabla.length, zona: lugaresLiguilla(t), goleador: st.topGoleadores[0] || null };
        });

        /** Lo mejor de la semana (portada): sale de los partidos con resultado que ya están cargados. */
        const resumenSemana = computed(() => portadaVisible.value && !state.cargandoJornada
            ? resumenDeSemana(partidos.value, marcador, (p) => ['local', 'visitor'].flatMap(lado =>
                jugadoresDelPartido(p, lado).map(j => ({ ...j, equipo: lado === 'local' ? p.local : p.visitor }))))
            : null);

        const ganadorPartido = (p) => p.resultado ? ganadorDe(p.resultado) : null;
        const esHoy = (dia) => esEstaSemana.value && dia === ['Domingo', ...DIAS][new Date().getDay()];
        // Lista del día partida por estado (En vivo · Por jugar · Finalizados); con búsqueda va en una sola lista
        const gruposDelDia = computed(() => state.busqueda.trim()
            ? [{ id: 'busqueda', titulo: '', partidos: partidosDelDia.value }]
            : agruparPorEstado(partidosDelDia.value, estadoPartido));
        // Franja «Hoy en La Cantera» de la portada: sale de la jornada ya cargada (no lee nada)
        const franja = computed(() => esEstaSemana.value && !state.cargandoJornada
            ? franjaPortada(partidos.value, new Date().getDay() === 0 ? 'Domingo' : diaDeHoy(), estadoPartido)
            : { hoy: [], recientes: [] });
        const fechaCorta = (dia) => fechas.value[dia]?.getDate();
        const mesDe = (dia) => fechas.value[dia]?.toLocaleDateString('es-MX', { month: 'short' }).replace('.', '');

        /** Torneos activos (los únicos que la web descarga completos). */
        const activos = computed(() => Object.values(state.torneos));
        const torneoPorId = (id) => state.torneos[id] || state.torneosSueltos[id] || null;

        // ---------- Detalle de un partido ----------

        /** Partido de la jornada o, si se abrió desde «Resultados» del torneo, un partido ya jugado. */
        const partidoAbierto = computed(() => {
            const d = state.detalle;
            if (d?.tipo === 'partido') return partidos.value.find(p => p.key === d.key) || null;
            if (d?.tipo === 'resultado') {
                const t = torneoPorId(d.torneoId);
                const g = buscarResultado(t?.games, d.clave);
                return g ? partidoDeResultado(g, t) : null;
            }
            return null;
        });

        // Un partido sin jugar abre en «Previa» (la pestaña de resumen): cómo llegan los dos equipos
        const abrirPartido = (p) => {
            state.detalle = { tipo: 'partido', key: p.key };
            state.pestanaDetalle = 'resumen';
        };
        /** Abre un partido ya jugado ([g] o una fila del historial con su timestamp) del torneo [torneoId]. */
        const abrirResultado = (g, torneoId = state.torneoSel) => {
            const clave = claveResultado(g);
            if (!clave || !torneoId) return;
            state.detalle = { tipo: 'resultado', torneoId, clave };
            state.pestanaDetalle = 'resumen';
        };
        const abrirJugador = (id) => {
            if (!id) return;
            pedirJugadores([id]);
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
            const t = torneoPorId(torneoId);
            const eq = (t?.equipos || []).find(e => normalizar(e.nombre) === normalizar(equipoNombre));
            if (!eq) return [];
            const goleadores = statsDe(torneoId).topGoleadores;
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

        /** Previa del partido abierto si aún no se juega: lugar, puntos, racha y goles de cada uno y su frente a frente. */
        const previaAbierta = computed(() => {
            const p = partidoAbierto.value;
            if (!p || marcador(p)) return null;
            return previaPartido({
                tabla: statsPorTorneo.value[p.torneoId]?.tabla,
                games: Object.values(state.torneos).flatMap(t => t.games || []),
                local: p.local, visitor: p.visitor,
            });
        });
        /** Cara a cara del partido abierto: se calcula una vez (no en cada repintado). */
        const caraACara = computed(() => {
            const p = partidoAbierto.value;
            if (!p) return null;
            const lista = historialEntre(p.local, p.visitor);
            return { lista, ...resumenCaraACara(lista, p.local) };
        });

        const posicionEnTabla = (torneoId, equipo) => {
            const tabla = statsPorTorneo.value[torneoId]?.tabla || [];
            const i = tabla.findIndex(t => normalizar(t.nombre) === normalizar(equipo));
            return i < 0 ? null : i + 1;
        };

        // ---------- Torneos ----------

        const torneoActual = computed(() => state.torneos[state.torneoSel] || null);
        const statsActual = computed(() => statsPorTorneo.value[state.torneoSel] || { tabla: [], topGoleadores: [], juegoLimpio: [] });
        /** Lugares que subió o bajó cada equipo con la última fecha: { [nombre normalizado]: cambio }. */
        const movimientoActual = computed(() => torneoActual.value ? movimientoTabla(torneoActual.value.games, torneoActual.value.equipos) : {});
        const movimiento = (nombre) => movimientoActual.value[normalizar(nombre)] || 0;
        const hayMovimiento = computed(() => Object.keys(movimientoActual.value).length > 0);
        const zonaLiguilla = computed(() => lugaresLiguilla(torneoActual.value));
        const podioActual = computed(() => podio(statsActual.value.topGoleadores.slice(0, 10)));
        /** Cifras del torneo (promedio de goles, mejor ataque y defensa), disciplina y MVP: de sus partidos, sin lecturas. */
        const cifrasActual = computed(() => cifrasTorneo(torneoActual.value?.games, statsActual.value.filas || []));
        const disciplinaActual = computed(() => disciplinaTorneo(torneoActual.value?.games, torneoActual.value?.equipos).slice(0, 10));
        const mvpActual = computed(() => mvpDelTorneo(torneoActual.value?.games, torneoActual.value?.equipos).slice(0, 5));

        // Pestañas fijas del torneo: la que se ve en pantalla queda marcada
        const SUBSECCIONES = [['liguilla', 'Liguilla'], ['tabla', 'Tabla'], ['goleadores', 'Goleadores'], ['cifras', 'Cifras'], ['resultados', 'Resultados']];
        const subsecciones = computed(() => SUBSECCIONES
            .filter(([id]) => (id === 'liguilla' ? cuadroLiguilla(torneoActual.value).length : id !== 'tabla' || tipoDe(torneoActual.value) !== 'directa'))
            .map(([id, n]) => [id, !esCorto(torneoActual.value) ? n : id === 'liguilla' ? 'Eliminatorias' : id === 'tabla' ? 'Grupos' : n]));
        // Torneos cortos: tablas de grupos y tercer lugar
        const gruposActual = computed(() => (tipoDe(torneoActual.value) === 'mundial' ? tablasGrupos(torneoActual.value) : []));
        const pasanActual = computed(() => new Set(gruposActual.value.length ? clasificados(torneoActual.value) : []));
        const terceroActual = computed(() => (esCorto(torneoActual.value) && torneoActual.value.corto ? resolver(torneoActual.value).find(p => p.id === 'T') || null : null));
        const faseTexto = (t) => (t.configLiguilla?.campeon ? 'Finalizado' : esCorto(t) ? `${TIPOS[tipoDe(t)]} · ${t.configLiguilla?.rondaActual || (tipoDe(t) === 'mundial' ? 'Fase de grupos' : 'Por empezar')}`
            : t.status === 'liguilla' ? 'Liguilla' : 'Temporada regular');
        const irASub = (id) => {
            state.subActiva = id;
            document.getElementById('t-' + id)?.scrollIntoView({ behavior: sinMovimiento() ? 'auto' : 'smooth', block: 'start' });
        };
        let observador = null;
        watch(() => [state.seccion, state.torneoSel, subsecciones.value.length, state.cargandoTorneos], async () => {
            observador?.disconnect();
            if (state.seccion !== 'torneos' || !('IntersectionObserver' in window)) return;
            await nextTick();
            observador = new IntersectionObserver((entradas) => {
                const visible = entradas.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
                if (visible) state.subActiva = visible.target.id.slice(2);
            }, { rootMargin: '-130px 0px -55% 0px' });
            subsecciones.value.forEach(([id]) => { const el = document.getElementById('t-' + id); if (el) observador.observe(el); });
        });
        const cuadroActual = computed(() => cuadroLiguilla(torneoActual.value));
        /** Todos los partidos jugados del torneo, de 5 en 5 (el más reciente primero). */
        const resultadosTorneo = computed(() => resultadosOrdenados(torneoActual.value?.games));
        const paginaResultados = computed(() => paginar(resultadosTorneo.value, state.paginaResultados));
        watch(() => state.torneoSel, () => { state.paginaResultados = 1; });
        const irAPaginaResultados = (n) => {
            state.paginaResultados = paginar(resultadosTorneo.value, n).pagina;
            document.getElementById('t-resultados')?.scrollIntoView({ behavior: sinMovimiento() ? 'auto' : 'smooth', block: 'start' });
        };
        const proximosDelTorneo = computed(() =>
            (esEstaSemana.value ? partidos.value : []).filter(p => p.torneoId === state.torneoSel && !p.finalizado)
                .sort((a, b) => DIAS.indexOf(a.dia) - DIAS.indexOf(b.dia) || a.hora.localeCompare(b.hora)));

        // ---------- Jugadores ----------

        /**
         * MVP contados desde los partidos de los torneos activos. El MVP de cada jugador es el mayor entre
         * esto y lo que acumuló la app (resumen/jugadores), que no suma MVP de nombres sin vincular.
         */
        const mvpDePartidos = computed(() => mvpPorJugador(activos.value));
        const conMvp = (j) => j && ({ ...j, mvp: Math.max(j.mvp || 0, mvpDePartidos.value[j.id] || 0) });
        const listaJugadores = computed(() => Object.values(state.jugadores).map(conMvp));

        const lideres = computed(() => {
            const l = listasLideres(state.lideres);
            return [
                { campo: 'goles', titulo: 'Goleadores', icono: 'fa-futbol', ilu: 'balon', unidad: 'goles', lista: l.goles },
                { campo: 'partidos', titulo: 'Más partidos', icono: 'fa-person-running', ilu: 'cronometro', unidad: 'PJ', lista: l.partidos },
                { campo: 'campeonatos', titulo: 'Campeonatos', icono: 'fa-trophy', ilu: 'trofeo', unidad: 'títulos', lista: l.campeonatos },
                { campo: 'campeonGoleador', titulo: 'Campeón goleador', icono: 'fa-medal', ilu: 'medalla', unidad: 'veces', lista: l.campeonGoleador },
                { campo: 'mvp', titulo: 'Jugador del partido', icono: 'fa-star', ilu: 'estrella', unidad: 'MVP', lista: l.mvp },
                {
                    campo: 'promedio', titulo: 'Goles por partido', nota: `Mínimo ${MIN_PARTIDOS_PROMEDIO} partidos`, icono: 'fa-bullseye', ilu: 'balon', unidad: 'por PJ',
                    lista: l.promedio, valor: (j) => golesPorPartido(j).toFixed(2),
                },
            ].filter(x => x.lista.length > 0);
        });

        const jugadorAbierto = computed(() => state.detalle?.tipo === 'jugador' ? conMvp(state.jugadores[state.detalle.id]) || null : null);

        // Carta del jugador con las mismas estadísticas de Copa Cantera (js/juego/estadisticas.js).
        // El módulo del juego se descarga solo la primera vez que alguien abre una ficha.
        let modCopa = null;
        /** La ficha y la comparación muestran la carta: el módulo del juego se baja solo entonces. */
        const necesitaCopa = computed(() => !!jugadorAbierto.value || state.detalle?.tipo === 'comparar');
        // La carta se mide contra todos con la referencia de resumen/lideres (copa), sin bajar la lista
        watch(() => [necesitaCopa.value, listaJugadores.value, state.lideres?.copa], async ([necesita, , referencia]) => {
            if (!necesita || !referencia) return;
            try {
                modCopa ??= await import('./juego/estadisticas.js');
                const porId = {};
                const anio = new Date().getFullYear();
                listaJugadores.value.forEach(j => { modCopa.calcularEstadisticas([j], anio, referencia).forEach(e => { porId[e.id] = e; }); });
                state.copa = porId;
            } catch (e) { console.error('Copa:', e); }
        });
        const ATRIBUTOS = [['tiro', 'TIR'], ['velocidad', 'VEL'], ['pase', 'PAS'], ['defensa', 'DEF'], ['control', 'CON'], ['porteria', 'POR']];
        /** Carta de Copa Cantera de un jugador (null mientras no carga el módulo del juego). */
        const cartaDe = (id) => {
            const e = id && state.copa?.[id];
            if (!e) return null;
            return {
                media: e.media,
                atributos: ATRIBUTOS.map(([k, corto]) => ({ k, corto, valor: e[k] })),
                radar: puntosRadar(ATRIBUTOS.map(([k]) => e[k]), 74, 100, 100),
                nivel: e.media >= 80 ? 'oro' : e.media >= 65 ? 'plata' : 'bronce',
            };
        };
        const cartaAbierta = computed(() => cartaDe(jugadorAbierto.value?.id));
        const ejesRadar = ATRIBUTOS.map((_, i) => {
            const a = -Math.PI / 2 + (2 * Math.PI * i) / ATRIBUTOS.length;
            return { x: +(100 + 74 * Math.cos(a)).toFixed(1), y: +(100 + 74 * Math.sin(a)).toFixed(1), tx: +(100 + 90 * Math.cos(a)).toFixed(1), ty: +(100 + 90 * Math.sin(a)).toFixed(1) };
        });
        const anillosRadar = [25, 50, 75, 100].map(v => puntosRadar(ATRIBUTOS.map(() => v), 74, 100, 100));

        // Lo de temporadas pasadas sale de resúmenes, nunca de descargar los torneos archivados:
        // resumen/salon (Salón de la fama y buscador), historial_jugadores/{id} (ficha y comparar) y, solo
        // al abrir la página de un equipo o un resultado de un torneo archivado, ese torneo suelto.
        /** Lee un documento una vez; si se leyó del servidor hace menos de RESUMENES_VIGENCIA_MS, de la copia local. */
        function leerResumen(ref, clave, seccion, vigencia = RESUMENES_VIGENCIA_MS) {
            let leidos = {};
            try { leidos = JSON.parse(localStorage.getItem(CLAVE_RESUMENES_LEIDOS) || '{}'); } catch { /* sin almacenamiento */ }
            const delServidor = () => getDoc(ref).then(snap => {
                contando(seccion, () => {})(snap);
                leidos[clave] = Date.now();
                // Solo las 200 más recientes, para no llenar el almacenamiento
                const recientes = Object.entries(leidos).sort((a, b) => b[1] - a[1]).slice(0, 200);
                try { localStorage.setItem(CLAVE_RESUMENES_LEIDOS, JSON.stringify(Object.fromEntries(recientes))); } catch { /* sin almacenamiento */ }
                return snap;
            });
            // Una copia de un documento que aún no existía no sirve: puede que ya se haya creado
            return Date.now() - (leidos[clave] || 0) < vigencia ? getDocFromCache(ref).then(c => (c.exists() ? c : delServidor()), delServidor) : delServidor();
        }

        /** Guarda jugadores ya leídos (de líderes, búsquedas o fichas) para no volver a pedirlos. */
        const guardarJugadores = (lista) => { lista.forEach(j => { state.jugadores[j.id] = j; }); };

        /** resumen/lideres: 1 lectura (0 si la copia guardada tiene menos de 5 min). */
        let leyendoLideres = null;
        function cargarLideres() {
            if (leyendoLideres) return leyendoLideres;
            leyendoLideres = leerResumen(doc(db, 'resumen', 'lideres'), 'lideres', 'jugadores', LIDERES_VIGENCIA_MS)
                .then(snap => {
                    state.lideres = snap.exists() ? snap.data() : null;
                    // Los líderes ya traen sus cifras: su ficha abre sin otra lectura
                    guardarJugadores(Object.entries(state.lideres?.jugadores || {}).filter(([id]) => !state.jugadores[id]).map(([id, d]) => jugadorWeb(id, d)));
                })
                .catch(e => console.error('Líderes:', e))
                .finally(() => { state.cargandoLideres = false; leyendoLideres = null; });
            return leyendoLideres;
        }
        watch(() => ['jugadores', 'salon'].includes(state.seccion) || ['jugador', 'comparar', 'buscar'].includes(state.detalle?.tipo),
            (hace) => { if (hace) cargarLideres(); }, { immediate: true });

        /**
         * Fichas jugadores/{id} que falten: 1 lectura por jugador (getDoc suelto; las reglas solo dejan
         * consultar la colección de 5 en 5).
         */
        const pidiendo = new Set();
        function pedirJugadores(ids) {
            const faltan = [...new Set(ids)].filter(id => id && !state.jugadores[id] && !state.jugadoresFaltan[id] && !pidiendo.has(id));
            return Promise.all(faltan.map(async (id) => {
                pidiendo.add(id);
                try {
                    const snap = await getDoc(doc(db, 'jugadores', id));
                    contando('jugadores', () => {})(snap);
                    if (snap.exists()) guardarJugadores([jugadorWeb(snap.id, snap.data())]);
                    else state.jugadoresFaltan[id] = true;
                } catch (e) { console.error('Jugadores:', e); }
                finally { pidiendo.delete(id); }
            }));
        }

        /**
         * Busca jugadores al dar Enter (nunca por letra): where('prefijos', 'array-contains', …), los de más
         * goles primero, a lo más LIMITE_BUSQUEDA (= lecturas). Lo ya buscado no se vuelve a pedir.
         */
        const buscados = new Map();
        async function buscarJugadores(clave, texto) {
            const termino = terminoBusqueda(texto);
            if (!termino) { state.busquedas[clave] = { termino: null, lista: [], cargando: false }; return; }
            if (state.busquedas[clave]?.termino === termino && !state.busquedas[clave].error) return;
            state.busquedas[clave] = { termino, lista: [], cargando: true };
            try {
                let ids = buscados.get(termino);
                if (!ids) {
                    const snap = await getDocs(query(collection(db, 'jugadores'), where('prefijos', 'array-contains', termino), orderBy('goles', 'desc'), limit(LIMITE_BUSQUEDA)));
                    contando('jugadores', () => {})(snap);
                    const lista = snap.docs.map(d => jugadorWeb(d.id, d.data()));
                    guardarJugadores(lista);
                    ids = lista.map(j => j.id);
                    buscados.set(termino, ids);
                }
                if (state.busquedas[clave]?.termino !== termino) return;   // ya se buscó otra cosa
                state.busquedas[clave] = { termino, lista: ids.map(id => state.jugadores[id]).filter(Boolean), cargando: false };
            } catch (e) {
                console.error('Buscar jugadores:', e);
                state.busquedas[clave] = { termino, lista: [], cargando: false, error: true };
            }
        }
        /** Al borrar lo escrito se vuelven a ver los líderes. */
        watch(() => state.busquedaJugador, (v) => { if (!v.trim()) state.busquedas.jugadores = null; });
        watch(() => state.busquedaRival, (v) => { if (!v.trim()) state.busquedas.rival = null; });
        watch(() => state.busquedaGlobal, (v) => { if (terminoBusqueda(v) !== state.busquedas.global?.termino) state.busquedas.global = null; });
        const resultadoJugadores = computed(() => state.busquedas.jugadores?.termino ? { ...state.busquedas.jugadores, lista: state.busquedas.jugadores.lista.map(conMvp) } : null);

        const pedidos = new Set();
        function pedirSalon() {
            if (pedidos.has('salon')) return;
            pedidos.add('salon');
            leerResumen(doc(db, 'resumen', 'salon'), 'salon', 'salon')
                .then(snap => { state.salonResumen = markRaw(snap.exists() ? snap.data() : { torneos: {} }); })
                .catch(e => { console.error(e); pedidos.delete('salon'); state.salonResumen = { torneos: {} }; });
        }
        function pedirHistorial(id) {
            if (!id || pedidos.has('h:' + id)) return;
            pedidos.add('h:' + id);
            leerResumen(doc(db, 'historial_jugadores', id), 'h:' + id, 'historial')
                .then(snap => { state.historiales[id] = markRaw(snap.exists() ? snap.data() : { torneos: {} }); })
                .catch(e => { console.error(e); pedidos.delete('h:' + id); state.historiales[id] = { torneos: {} }; });
        }
        function pedirTorneo(id) {
            if (!id || state.torneos[id] || pedidos.has('t:' + id)) return;
            pedidos.add('t:' + id);
            leerResumen(doc(db, 'torneos', id), 't:' + id, 'historial')
                .then(snap => { if (snap.exists()) state.torneosSueltos[id] = markRaw(expandirTorneo({ id, ...snap.data() })); })
                .catch(e => { console.error(e); pedidos.delete('t:' + id); })
                .finally(() => { state.sueltosListos[id] = true; });
        }
        watch(jugadorAbierto, (j) => { if (j) pedirHistorial(j.id); });

        /** Equipos donde está inscrito un jugador: los de torneos activos primero y luego los de su historial. */
        const equiposDeJugador = (id) => [
            ...activos.value.flatMap(t => (t.equipos || [])
                .filter(eq => (eq.jugadores || []).some(j => idDe(j) === id))
                .map(eq => ({ torneo: t.nombre, torneoId: t.id, equipo: eq.nombre, activo: t.status !== 'inactivo' }))),
            ...Object.entries(state.historiales[id]?.torneos || {})
                .filter(([tid, e]) => !state.torneos[tid] && e.eq)
                .map(([tid, e]) => ({ torneo: e.n, torneoId: tid, equipo: e.eq, activo: false })),
        ].sort((a, b) => Number(b.activo) - Number(a.activo));

        const promedio = (total, partidos) => partidos ? ((total || 0) / partidos).toFixed(2) : '0.00';
        const promedioGoles = (j) => promedio(j.goles, j.partidos);
        const promedioFaltas = (j) => promedio(j.faltas, j.partidos);

        /** Torneos y partidos del jugador abierto: activos al momento y los pasados de su historial guardado. */
        const historialAbierto = computed(() => {
            const j = jugadorAbierto.value;
            if (!j) return { porTorneo: [], partidos: [] };
            return historialDesdeResumen(state.historiales[j.id], activos.value, historialJugador(j.id, activos.value));
        });

        /** Goles en sus últimos 10 partidos (minigráfica de la ficha). */
        const serieJugador = computed(() => jugadorAbierto.value ? serieDeGoles(historialAbierto.value.partidos) : null);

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

        /** Color de Mi equipo: la portada lo toma (barra, tarjeta y día elegido). */
        const colorMiEquipo = computed(() => state.miEquipo ? colorEquipo(state.miEquipo.equipo) : null);
        watchEffect(() => {
            const raiz = document.documentElement;
            if (colorMiEquipo.value) { raiz.style.setProperty('--mi', colorMiEquipo.value); raiz.classList.add('con-equipo'); }
            else { raiz.style.removeProperty('--mi'); raiz.classList.remove('con-equipo'); }
        });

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
            const hoy = DIAS.indexOf(diaDeJuego(state.jornada));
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
                    juego: ultimoJuego,   // tocarlo abre ese resultado
                };
            }

            const campeon = t.configLiguilla?.campeon;
            return {
                zona: t.status === 'activo' ? zonaDeEquipo(tabla, lugaresLiguilla(t), eq.nombre) : null,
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

        // ---------- Página de equipo (/equipo/{torneo}/{nombre}) ----------
        // Sale del torneo que ya está cargado; si es de una temporada pasada, se lee solo ese torneo (1 lectura).

        const equipoAbierto = computed(() => {
            const d = state.detalle;
            return d?.tipo === 'equipo' ? resumenEquipo(torneoPorId(d.torneoId), d.equipo) : null;
        });
        watch(() => state.detalle?.tipo === 'equipo' && !state.cargandoTorneos && !state.torneos[state.detalle.torneoId],
            (falta) => { if (falta) pedirTorneo(state.detalle.torneoId); }, { immediate: true });
        watch(() => state.detalle?.tipo === 'resultado' && !state.cargandoTorneos && !state.torneos[state.detalle.torneoId],
            (falta) => { if (falta) pedirTorneo(state.detalle.torneoId); }, { immediate: true });
        const abrirEquipo = (torneoId, equipo) => {
            if (!torneoId || !equipo) return;
            state.pestanaEquipo = 'resumen';
            state.rivalEquipo = null;
            state.detalle = { tipo: 'equipo', torneoId, equipo };
        };
        /** Comparar con otro equipo del mismo torneo (pestaña «Comparar»): 0 lecturas. */
        const rivalesDeEquipo = computed(() => {
            const e = equipoAbierto.value;
            if (!e) return [];
            return (torneoPorId(e.torneoId)?.equipos || []).map(x => x?.nombre).filter(n => n && normalizar(n) !== normalizar(e.equipo));
        });
        const comparacionEquipos = computed(() => {
            const e = equipoAbierto.value;
            if (!e || state.pestanaEquipo !== 'comparar') return null;
            const rival = state.rivalEquipo && rivalesDeEquipo.value.find(n => normalizar(n) === normalizar(state.rivalEquipo));
            return rival ? compararEquipos(torneoPorId(e.torneoId), e.equipo, rival) : null;
        });

        // ---------- Página de un torneo (/torneo/{id}): tabla final, goleadores y campeón ----------
        // Activo: sale de lo que ya se escucha. De una temporada pasada: se lee solo ese torneo (1 lectura,
        // la misma que la página de un equipo, guardada 24 h en el navegador).
        const torneoAbierto = computed(() => state.detalle?.tipo === 'torneo' ? resumenTorneo(torneoPorId(state.detalle.torneoId)) : null);
        watch(() => state.detalle?.tipo === 'torneo' && !state.cargandoTorneos && !state.torneos[state.detalle.torneoId],
            (falta) => { if (falta) pedirTorneo(state.detalle.torneoId); }, { immediate: true });
        const abrirTorneoPagina = (torneoId) => { if (torneoId) state.detalle = { tipo: 'torneo', torneoId }; };
        const canchaDeTorneoAbierto = computed(() => torneoAbierto.value ? canchaDe(canchaDeTorneo(torneoPorId(torneoAbierto.value.torneoId))) : null);
        const compartirTorneoPagina = (rt) => compartir(`${rt.nombre} · Cantera Indoor`, { detalle: { tipo: 'torneo', torneoId: rt.torneoId } });
        const canchaDeEquipo = computed(() => equipoAbierto.value ? canchaDe(canchaDeTorneo(torneoPorId(equipoAbierto.value.torneoId))) : null);
        /** Partidos del equipo en la jornada que está cargada (si es la de su cancha y de esta semana). */
        const equipoEstaSemana = computed(() => {
            const e = equipoAbierto.value;
            if (!e || !esEstaSemana.value || canchaDeEquipo.value?.id !== state.cancha) return [];
            return partidos.value
                .filter(p => p.torneoId === e.torneoId && [normalizar(p.local), normalizar(p.visitor)].includes(normalizar(e.equipo)))
                .sort((a, b) => DIAS.indexOf(a.dia) - DIAS.indexOf(b.dia) || a.hora.localeCompare(b.hora));
        });
        /** Qué tan cerca está de la zona de liguilla (solo en temporada regular). */
        const zonaEquipo = computed(() => {
            const e = equipoAbierto.value, t = e && state.torneos[e.torneoId];
            return t?.status === 'activo' ? zonaDeEquipo(statsDeTorneo(t).tabla, lugaresLiguilla(t), e.equipo) : null;
        });
        /** Plantilla con los goles de cada quien en el torneo y su ficha. */
        const plantillaEquipo = computed(() => {
            const e = equipoAbierto.value;
            if (!e) return [];
            return e.plantilla.map(j => {
                const g = e.goleadores.find(x => (j.id && x.jugadorId === j.id) || normalizar(x.nombre) === normalizar(j.nombre));
                const ficha = j.id ? state.jugadores[j.id] : null;
                return { nombre: j.nombre, id: j.id, goles: g?.goles || 0, ficha, edad: edad(ficha?.anioNacimiento) };
            }).sort((a, b) => b.goles - a.goles || a.nombre.localeCompare(b.nombre));
        });
        // Plantillas: la edad y los goles de carrera salen de la ficha de cada uno (1 lectura por jugador, solo al ver la pestaña)
        watch(() => state.detalle && state.pestanaDetalle === 'plantillas' && partidoAbierto.value
            ? ['local', 'visitor'].flatMap(l => plantilla(partidoAbierto.value.torneoId, partidoAbierto.value[l]).map(j => j.id)) : null,
            (ids) => { if (ids) pedirJugadores(ids); });
        watch(() => state.detalle?.tipo === 'equipo' && state.pestanaEquipo === 'plantilla' && equipoAbierto.value
            ? equipoAbierto.value.plantilla.map(j => j.id) : null,
            (ids) => { if (ids) pedirJugadores(ids); });
        /** Récord del equipo contra cada rival del torneo. */
        const rivalesEquipo = computed(() => equipoAbierto.value ? recordContraRivales(equipoAbierto.value.partidos) : []);
        const compartirEquipo = (e) => compartir(`${e.equipo} · ${e.torneo} · Cantera Indoor`, { detalle: { tipo: 'equipo', torneoId: e.torneoId, equipo: e.equipo } });
        /** Abre Partidos con los de esta semana del equipo (en su cancha). */
        const verSemanaDe = (e) => conTransicion(() => {
            state.detalle = null;
            if (canchaDeEquipo.value) state.cancha = canchaDeEquipo.value.id;
            state.semanaOffset = 0;
            state.busqueda = e.equipo;
            state.seccion = 'partidos';
            scrollTo({ top: 0 });
        });

        // ---------- Comparar jugadores (/jugador/{a}/vs/{b}) ----------

        const comparacion = computed(() => {
            const d = state.detalle;
            if (d?.tipo !== 'comparar') return null;
            const a = conMvp(state.jugadores[d.a]);
            if (!a) return null;
            const b = d.b ? conMvp(state.jugadores[d.b]) || null : null;
            if (!b) return { a, b: null, cartaA: cartaDe(a.id) };
            const filas = compararJugadores(a, b);
            return { a, b, filas, marcador: marcadorComparacion(filas), frente: frenteCompleto(a.id, b.id), cartaA: cartaDe(a.id), cartaB: cartaDe(b.id) };
        });
        /** Frente a frente en torneos activos más los pasados, cruzando los historiales guardados de los dos. */
        function frenteCompleto(idA, idB) {
            const partidos = [
                ...frenteAFrente(idA, idB, activos.value).partidos,
                ...frenteDesdeHistoriales(state.historiales[idA], state.historiales[idB], activos.value),
            ].sort((x, y) => (y.timestamp || '').localeCompare(x.timestamp || ''));
            return {
                partidos,
                ganaA: partidos.filter(p => p.ganador === 'a').length,
                ganaB: partidos.filter(p => p.ganador === 'b').length,
                empates: partidos.filter(p => !p.ganador).length,
            };
        }
        // Una ficha abierta por enlace (/jugador/{id}) o desde cualquier lista: 1 lectura si no se tiene
        watch(() => state.detalle?.tipo === 'jugador' ? state.detalle.id : null, (id) => { if (id) pedirJugadores([id]); }, { immediate: true });
        // Al comparar: la ficha de cada uno si no se tiene (1 lectura) y su historial cuando ya están los dos
        watch(() => state.detalle?.tipo === 'comparar' ? [state.detalle.a, state.detalle.b] : null,
            (ids) => { if (ids) pedirJugadores(ids); }, { immediate: true });
        watch(() => state.detalle?.tipo === 'comparar' && state.detalle.b ? [state.detalle.a, state.detalle.b] : null,
            (ids) => { if (ids) ids.forEach(pedirHistorial); }, { immediate: true });
        const abrirComparar = (id) => { state.busquedaRival = ''; state.detalle = { tipo: 'comparar', a: id, b: null }; };
        const elegirRival = (id) => { if (state.detalle?.tipo === 'comparar' && id !== state.detalle.a) state.detalle = { ...state.detalle, b: id }; };
        const cambiarRival = () => { if (state.detalle?.tipo === 'comparar') { state.busquedaRival = ''; state.detalle = { ...state.detalle, b: null }; } };
        /** Con quién comparar: lo encontrado al dar Enter o, sin búsqueda, los líderes de goleo. */
        const rivalesSugeridos = computed(() => {
            const a = state.detalle?.tipo === 'comparar' ? state.detalle.a : null;
            const b = state.busquedas.rival;
            const lista = b?.termino ? b.lista : listasLideres(state.lideres, 8).goles;
            return lista.filter(j => j.id !== a);
        });
        const compartirComparacion = (c) => compartir(`${c.a.nombre} vs ${c.b.nombre} · Cantera Indoor`, { detalle: { tipo: 'comparar', a: c.a.id, b: c.b.id } });

        // ---------- Buscador de toda la web ----------
        // Equipos y torneos se filtran en memoria al escribir (los pasados salen de resumen/salon, 1 lectura);
        // los jugadores se consultan al dar Enter (a lo más 5 lecturas).

        const resultadosBusqueda = computed(() => {
            if (state.detalle?.tipo !== 'buscar') return null;
            const r = buscarTodo(state.busquedaGlobal, { jugadores: [], torneos: [...activos.value, ...torneosDelResumen(state.salonResumen, activos.value)] });
            // Los torneos pasados no se abren en Torneos (solo están los activos)
            const torneos = r.torneos.filter(t => state.torneos[t.id]);
            const b = state.busquedas.global;
            const jugadores = b?.termino ? b.lista : [];
            return { ...r, jugadores, torneos, buscoJugadores: !!b?.termino, cargandoJugadores: !!b?.cargando, total: jugadores.length + r.equipos.length + torneos.length };
        });
        // Sin texto todavía: sugerencias con lo que ya está cargado (torneos, goleadores, líderes) y búsquedas recientes
        const sugerenciasBuscador = computed(() => {
            if (state.detalle?.tipo !== 'buscar') return null;
            const orden = (t) => CANCHAS.findIndex(c => c.id === canchaDeTorneo(t));
            const torneos = Object.values(state.torneos).filter(t => t.status !== 'inactivo')
                .sort((a, b) => orden(a) - orden(b) || (a.nombre || '').localeCompare(b.nombre || ''))
                .map(t => ({ id: t.id, nombre: t.nombre, cancha: canchaDe(canchaDeTorneo(t)) }));
            const goleadores = (lideres.value.find(l => l.campo === 'goles')?.lista || [])
                .map(j => ({ ...j, equipo: equiposDeJugador(j.id)[0]?.equipo || '' }));
            return { torneos, goleadores, punteros: punterosDeTorneos(torneos, statsPorTorneo.value) };
        });
        const resaltar = (texto) => partesResaltadas(texto, state.busquedaGlobal);
        /** Guarda lo escrito al abrir un resultado (solo en este navegador). */
        const recordarBusqueda = () => {
            state.recientesBusqueda = agregarReciente(state.recientesBusqueda, state.busquedaGlobal);
            guardar('busquedasRecientes', state.recientesBusqueda);
        };
        const borrarRecientes = () => { state.recientesBusqueda = []; guardar('busquedasRecientes', []); };
        const abrirBuscador = () => {
            pedirSalon();
            state.detalle = { tipo: 'buscar' };
            setTimeout(() => document.getElementById('buscar-todo')?.focus(), 60);
        };
        window.addEventListener('keydown', e => {
            const escribiendo = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
            if (e.key === '/' && !state.detalle && !escribiendo) { e.preventDefault(); abrirBuscador(); }
        });

        // ---------- Quiniela de la semana (solo en este navegador) ----------

        watch(() => state.pronosticos, (v) => guardar(CLAVE_QUINIELA, v));
        /** Partidos de esta semana en la cancha que se ve, con su pronóstico y si ya cerró. */
        const partidosQuiniela = computed(() => {
            if (!esEstaSemana.value) return [];
            return partidos.value.filter(p => !p.porDefinir).map(p => {
                const m = p.finalizado && p.resultado ? marcador(p) : null;
                return {
                    p, clave: clavePronostico(semana.value, state.cancha, p.key),
                    marcador: m, finalizado: !!m, real: signoDe(m),
                    cerrado: quinielaCerrada({ fecha: fechas.value[p.dia], hora: p.hora, finalizado: p.finalizado, enVivo: esEnVivo(p) }, state.ahora),
                };
            }).sort((a, b) => DIAS.indexOf(a.p.dia) - DIAS.indexOf(b.p.dia) || a.p.hora.localeCompare(b.p.hora));
        });
        const quiniela = computed(() => calificar(state.pronosticos, partidosQuiniela.value));
        const pendientesQuiniela = computed(() => partidosQuiniela.value.filter(q => !q.cerrado && !state.pronosticos[q.clave]).length);
        /** Elige L, E o V; tocar otra vez el mismo lo quita. */
        const pronosticar = (q, signo) => {
            if (q.cerrado || !SIGNOS.includes(signo)) return;
            const nuevo = { ...state.pronosticos };
            if (nuevo[q.clave] === signo) delete nuevo[q.clave]; else nuevo[q.clave] = signo;
            state.pronosticos = nuevo;
        };
        // Equipos de cada partido pronosticado de esta semana: con eso se califican las semanas pasadas
        // usando los torneos que ya se escuchan (0 lecturas). Solo se guarda cuando algo cambia.
        watch([partidosQuiniela, () => state.pronosticos], () => {
            const nuevas = limpiarFichas(state.fichasQuiniela, state.pronosticos);
            partidosQuiniela.value.forEach(q => { if (state.pronosticos[q.clave]) nuevas[q.clave] = fichaPartido(q.p, desde.value); });
            if (JSON.stringify(nuevas) !== JSON.stringify(state.fichasQuiniela)) {
                state.fichasQuiniela = nuevas;
                guardar(CLAVE_FICHAS_QUINIELA, nuevas);
            }
        });
        /** Marcador [local, visitante] de un partido guardado, con los juegos del torneo ya cargado. */
        const resultadoDeFicha = (f) => {
            const t = state.torneos[f.t];
            if (!t || !f.s) return null;
            const [a, m, d] = f.s.split('-').map(Number);
            const ini = new Date(a, m - 1, d), fin = new Date(a, m - 1, d + 7);
            const g = buscarResultadoPartido(t.games, f.l, f.v, ini, fin);
            if (!g) return null;
            return normalizar(g.local.nombre) === normalizar(f.l) ? [golesDe(g.local), golesDe(g.visitor)] : [golesDe(g.visitor), golesDe(g.local)];
        };
        const historialQ = computed(() => state.detalle?.tipo === 'quiniela'
            ? historialQuiniela(state.pronosticos, state.fichasQuiniela, resultadoDeFicha, semana.value).map(h => {
                // "7 – 12 dic": lunes a sábado, igual que el selector de semana
                let rango = null;
                if (h.inicio) {
                    const ini = new Date(h.inicio), fin = new Date(h.inicio);
                    ini.setDate(ini.getDate() + 1); fin.setDate(fin.getDate() + 6);
                    const mes = (d) => d.toLocaleDateString('es-MX', { month: 'short' }).replace('.', '');
                    rango = ini.getMonth() === fin.getMonth() ? `${ini.getDate()} – ${fin.getDate()} ${mes(fin)}` : `${ini.getDate()} ${mes(ini)} – ${fin.getDate()} ${mes(fin)}`;
                }
                return { ...h, rango, canchaInfo: canchaDe(h.cancha) };
            })
            : []);
        const puntajeQ = computed(() => state.detalle?.tipo === 'quiniela' ? puntajeQuiniela(historialQ.value, quiniela.value) : null);
        // Por temporada e insignias: con lo guardado en el navegador (0 lecturas)
        const temporadasQ = computed(() => state.detalle?.tipo === 'quiniela' ? quinielaPorTemporada(historialQ.value, { semana: semana.value, ...quiniela.value }) : []);
        const insigniasQ = computed(() => state.detalle?.tipo === 'quiniela' ? insigniasQuiniela(historialQ.value, quiniela.value) : []);
        const abrirQuiniela = () => { if (!esEstaSemana.value) irAEstaSemana(); state.detalle = { tipo: 'quiniela' }; };
        async function compartirQuiniela() {
            const url = location.origin + '/?quiniela' + (state.cancha !== RAPIDO ? '&c=' + state.cancha : '');
            const texto = textoQuiniela({ semana: semana.value, cancha: canchaActual.value.nombre, aciertos: quiniela.value.aciertos, calificados: quiniela.value.calificados, url });
            if (navigator.share) {
                try { await navigator.share({ title: 'Quiniela · Cantera Indoor', text: texto }); return; }
                catch (e) { if (e.name === 'AbortError') return; }
            }
            try { await navigator.clipboard.writeText(texto); avisar('Texto copiado'); } catch { prompt('Copia este texto:', texto); }
        }

        // ---------- MVP de la afición (votos en Realtime Database, sin lecturas de Firestore) ----------

        const votante = (() => {
            let v = null;
            try { v = localStorage.getItem(CLAVE_VOTANTE); } catch { /* sin almacenamiento */ }
            if (FORMATO_VOTANTE.test(v || '')) return v;
            v = nuevoVotante();
            try { localStorage.setItem(CLAVE_VOTANTE, v); } catch { /* sin almacenamiento */ }
            return v;
        })();
        const rutaVotoAbierto = computed(() => {
            const p = partidoAbierto.value;
            return p?.resultado ? rutaVotos(p.torneoId, p.resultado) : null;
        });
        // Solo se escuchan los votos del partido abierto, y se deja de escuchar al cerrarlo
        let dejarDeEscucharVotos = null;
        watch(rutaVotoAbierto, (ruta) => {
            dejarDeEscucharVotos?.();
            dejarDeEscucharVotos = null;
            state.votos = {};
            if (!ruta) return;
            state.cargandoVotos = true;
            dejarDeEscucharVotos = onValue(ref(rtdb, ruta), snap => {
                state.votos = snap.val() || {};
                state.cargandoVotos = false;
            }, e => { console.error('Votos:', e); state.cargandoVotos = false; });
        }, { immediate: true });

        const votacion = computed(() => {
            const p = partidoAbierto.value, ruta = rutaVotoAbierto.value;
            if (!p?.resultado || !ruta) return null;
            const g = p.resultado;
            const conteo = contarVotos(state.votos, g);
            if (!conteo.lista.length) return null; // sin jugadores registrados no hay por quién votar
            return {
                ruta, ...conteo,
                abierta: votacionAbierta(g, state.ahora),
                minutos: minutosRestantes(g, state.ahora),
                miVoto: state.misVotos[ruta] || state.votos[votante]?.j || null,
            };
        });
        async function votarMvp(clave) {
            const v = votacion.value;
            if (!v?.abierta || v.miVoto || state.votando) return;
            state.votando = true;
            try {
                await rtdbSet(ref(rtdb, `${v.ruta}/${votante}`), { j: clave, t: serverTimestamp() });
                // Se recuerdan los últimos 40 votos (lo guardado no crece sin fin)
                state.misVotos = Object.fromEntries([...Object.entries(state.misVotos), [v.ruta, clave]].slice(-40));
                guardar(CLAVE_MIS_VOTOS, state.misVotos);
                avisar('¡Gracias por votar!');
            } catch (e) {
                console.error('Voto:', e);
                avisar(enLinea.value ? 'No se pudo guardar tu voto' : 'Sin conexión: tu voto no se guardó');
            } finally { state.votando = false; }
        }
        /** Partidos de esta semana (cancha que se ve) con la votación abierta y sin tu voto: van en la portada. */
        const votacionesPendientes = computed(() => (esEstaSemana.value ? partidos.value : [])
            .filter(p => p.resultado && (p.resultado.local?.jugadores?.length || p.resultado.visitor?.jugadores?.length) && votacionAbierta(p.resultado, state.ahora))
            .filter(p => { const r = rutaVotos(p.torneoId, p.resultado); return r && !state.misVotos[r]; })
            .slice(0, 2));
        const minutosVoto = (p) => minutosRestantes(p.resultado, state.ahora);

        // ---------- Avisos de Mi equipo (con la página abierta, del marcador en vivo que ya se escucha) ----------

        const avisoEquipo = refVue(null);   // { tipo, texto } del último aviso (banner arriba)
        let temporizadorAvisoEquipo = null;
        // Solo cambios mientras la página está abierta: al cargar o al cambiar de cancha no se avisa nada
        watch(() => ({ foto: fotoVivo(state.vivo), listo: !state.cargandoVivo, cancha: state.cancha }), (n, o) => {
            const equipo = state.miEquipo?.equipo;
            if (!equipo || !n.listo || !o?.listo || n.cancha !== o.cancha) return;
            const avisos = avisosDeVivo(o.foto, n.foto, equipo);
            if (!avisos.length) return;
            const a = avisos[avisos.length - 1];
            avisoEquipo.value = a;
            anuncioVivo.value = a.texto;
            if (a.tipo === 'gol' && !sinMovimiento()) navigator.vibrate?.([120, 60, 120]);
            clearTimeout(temporizadorAvisoEquipo);
            temporizadorAvisoEquipo = setTimeout(() => { avisoEquipo.value = null; }, 7000);
        });
        const cerrarAvisoEquipo = () => { clearTimeout(temporizadorAvisoEquipo); avisoEquipo.value = null; };

        /** .ics de un solo partido programado (hoja del partido): sale de la jornada cargada, sin lecturas. */
        function calendarioDePartido(p) {
            const f = fechas.value[p.dia];
            const [h, m] = (p.hora || '').split(':').map(Number);
            if (!f || !Number.isFinite(h)) return;
            const inicio = new Date(f.getFullYear(), f.getMonth(), f.getDate(), h, m || 0);
            const ics = icsPartidos({ partidos: [{ key: p.key, semana: semana.value, inicio, local: p.local, visitor: p.visitor, torneo: p.torneo }], equipo: p.local, cancha: canchaActual.value, ahora: new Date() });
            const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
            const a = Object.assign(document.createElement('a'), { href: url, download: nombreArchivoIcs(`${p.local} vs ${p.visitor}`) });
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            avisar('Abre el archivo para agregar el partido a tu calendario');
        }

        // ---------- Salón de la fama (/salon) ----------

        // 1 lectura (resumen/salon) más los torneos activos que ya están cargados, haya 10 o 1,000 torneos
        const salonTodas = computed(() => state.seccion === 'salon' ? salonDesdeResumen(state.salonResumen, activos.value) : null);
        // Temporadas del salón: con una elegida, campeones, récords, hat-tricks y títulos solo de ese año (en memoria, no lee nada)
        const temporadas = computed(() => temporadasSalon(salonTodas.value?.campeones));
        const salon = computed(() => state.anioSalon == null || !salonTodas.value ? salonTodas.value : salonDeTemporada(state.salonResumen, activos.value, state.anioSalon));
        const campeonesVisibles = computed(() => campeonesDeTemporada(salon.value?.campeones, state.anioSalon));
        // Copa 3D: el campeón de su placa. Empieza con el más reciente; cambia con las flechas o al tocar un campeón
        const copaDe = refVue(null);
        const campeonCopa = computed(() => campeonesVisibles.value.find(c => c.torneoId === copaDe.value) || campeonesVisibles.value[0] || null);
        const pasarCopa = (d) => {
            const l = campeonesVisibles.value, i = l.indexOf(campeonCopa.value);
            copaDe.value = l[(i + d + l.length) % l.length]?.torneoId ?? null;
        };
        // Récords de jugadores de todos los tiempos (resumen/lideres, que el Salón ya pide) y de equipos
        const recordsJugadores = computed(() => recordsDeJugadores(listasLideres(state.lideres)));
        const recordFinales = computed(() => masFinales(salon.value?.equipos));
        const anioActual = computed(() => new Date(state.ahora).getFullYear());
        // La racha sale de los partidos de los torneos activos (los resúmenes de los archivados no guardan el orden)
        const recordRacha = computed(() => state.seccion === 'salon' && (state.anioSalon == null || state.anioSalon === anioActual.value) ? mayorRacha(activos.value) : null);

        // ---------- Actividad (/actividad): resultados recientes, destacados y novedades ----------
        // Sale de los torneos activos que ya se escuchan: 0 lecturas.
        const actividad = computed(() => state.seccion === 'actividad'
            ? actividadReciente(activos.value, { ahora: state.ahora, canchaDe: canchaDeTorneo })
            : null);
        const fasesActual = computed(() => fasesTorneo(torneoActual.value));
        watch(() => state.seccion, (s) => { if (s === 'salon') pedirSalon(); }, { immediate: true });

        // ---------- Renta tu cancha y pie de página ----------

        const rentaSemana = computed(() => horariosRenta({ jornada: state.jornada, esquema: ESQUEMA, fechas: fechas.value, ahora: state.ahora }));
        const linkRenta = (d, h) => whatsapp(mensajeRenta({ cancha: canchaActual.value.nombre, dia: d.dia, fecha: d.fecha, hora: h.hora }));
        const horario = horarioSemanal(ESQUEMA);
        const diaHoyNombre = computed(() => ['Domingo', ...DIAS][new Date(state.ahora).getDay()]);

        const irATorneo = (id) => {
            if (state.torneos[id]) state.cancha = canchaDeTorneo(state.torneos[id]);
            state.torneoSel = id; state.seccion = 'torneos'; state.detalle = null; window.scrollTo({ top: 0 }); };

        // ---------- Enlaces (la URL refleja lo que se ve, para compartir) ----------
        // Direcciones limpias: /cancha/f7, /torneos/f7/{torneo}, /partido/f7/{partido}, /jugadores… (public-index/rutas.js)

        let aplicandoURL = false;

        /** Solo se muestra la hoja cuando su contenido ya cargó (un enlace puede llegar antes que los datos). */
        const detalleVisible = computed(() => !!(partidoAbierto.value || jugadorAbierto.value || equipoAbierto.value || comparacion.value || torneoAbierto.value
            || (state.detalle?.tipo === 'vivo' && vivoActivo.value) || ['miEquipo', 'buscar', 'quiniela'].includes(state.detalle?.tipo)));
        watch(detalleVisible, (v) => { document.body.style.overflow = v ? 'hidden' : ''; document.body.classList.toggle('con-hoja', v); });

        function leerURL() {
            aplicandoURL = true;
            const rutaComparar = leerRutaComparar(location.pathname);
            const rutaEq = leerRutaEquipo(location.pathname);
            const rutaTor = leerRutaTorneo(location.pathname);
            const rutaJugador = rutaComparar ? null : RUTA_JUGADOR.exec(location.pathname);
            // /cancha/f7, /torneos/f7/{torneo}, /partido/f7/{partido}… (o un enlace de antes con ?s=…)
            const r = leerRuta(location.pathname, location.search);
            state.seccion = SECCIONES.includes(r.seccion) ? r.seccion : (rutaJugador || rutaComparar || r.detalle?.tipo === 'jugador' ? 'jugadores' : rutaEq ? 'torneos' : rutaTor ? 'salon' : 'partidos');
            if (r.torneo) state.torneoSel = r.torneo;
            // Un partido o el en vivo sin cancha eran de fútbol rápido (enlaces de antes)
            if (r.cancha || ['partido', 'vivo'].includes(r.detalle?.tipo)) state.cancha = canchaDe(r.cancha).id;
            state.semanaOffset = offsetDe(r.semana);
            if (rutaComparar) state.detalle = { tipo: 'comparar', a: rutaComparar.a, b: rutaComparar.b };
            else if (rutaEq) state.detalle = { tipo: 'equipo', torneoId: rutaEq.torneoId, equipo: rutaEq.equipo };
            else if (rutaTor) state.detalle = { tipo: 'torneo', torneoId: rutaTor };
            else if (rutaJugador) state.detalle = { tipo: 'jugador', id: decodeURIComponent(rutaJugador[1]) };
            else if (r.detalle?.tipo === 'quiniela') { state.semanaOffset = 0; state.detalle = { tipo: 'quiniela' }; }
            else state.detalle = r.detalle;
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
            if (detalle?.tipo === 'comparar') return detalle.b ? rutaComparar(detalle.a, detalle.b) : `/jugador/${encodeURIComponent(detalle.a)}`;
            if (detalle?.tipo === 'equipo') return rutaEquipo(detalle.torneoId, detalle.equipo);
            if (detalle?.tipo === 'torneo') return rutaTorneo(detalle.torneoId);
            const conRuta = ['partido', 'resultado', 'vivo', 'quiniela'].includes(detalle?.tipo) ? detalle : null;
            // Un torneo o un resultado van con la cancha de su torneo (aunque se vea otra)
            const delTorneo = torneoPorId(detalle?.tipo === 'resultado' ? detalle.torneoId : seccion === 'torneos' ? torneo : null);
            return rutaDe({
                seccion, torneo: seccion === 'torneos' ? torneo : null, detalle: conRuta,
                cancha: delTorneo ? canchaDeTorneo(delTorneo) : state.cancha,
                semana: state.semanaOffset !== 0 && (seccion === 'partidos' || detalle?.tipo === 'partido') ? isoDe(desde.value) : null,
            });
        }

        leerURL();
        // Un enlace de antes (?s=torneos&c=f7…) se cambia por su dirección limpia
        if (location.search && !new URLSearchParams(location.search).has('medir')) history.replaceState(history.state, '', urlDe());
        window.addEventListener('popstate', leerURL);

        // Título, descripción y dirección canónica de lo que se ve (para Google y al compartir)
        watchEffect(() => aplicarMeta(document, metaDeVista({
            seccion: state.seccion,
            torneo: state.seccion === 'torneos' ? torneoActual.value : null,
            jugador: jugadorAbierto.value,
            partido: partidoAbierto.value,
            equipo: equipoAbierto.value,
            torneoPagina: torneoAbierto.value,
            comparacion: comparacion.value?.b ? comparacion.value : null,
        })));

        watch(() => [state.seccion, state.torneoSel, state.detalle, state.semanaOffset, state.cancha], ([, , detalle], [, , antes]) => {
            if (aplicandoURL) return;
            const url = urlDe();
            if (url === location.pathname + location.search) return;
            // Abrir un detalle agrega una entrada al historial (el botón atrás lo cierra); lo demás la reemplaza.
            // También se apila pasar de una ficha o un equipo a un partido, de un equipo a un jugador, elegir
            // con quién comparar y abrir algo desde el buscador: al cerrarlo se vuelve a donde estaba.
            const apilar = detalle && (!antes || antes.tipo === 'buscar'
                || (['jugador', 'equipo'].includes(antes.tipo) && detalle.tipo === 'resultado')
                || (antes.tipo === 'equipo' && detalle.tipo === 'jugador')
                || (antes.tipo === 'jugador' && detalle.tipo === 'equipo')
                || (antes.tipo === 'torneo' && ['equipo', 'resultado', 'jugador'].includes(detalle.tipo))
                || (antes.tipo === 'comparar' && !antes.b && detalle.tipo === 'comparar' && detalle.b));
            if (apilar) history.pushState({ detalle: true }, '', url);
            else history.replaceState(history.state, '', url);
        });

        // Un enlace a algo que ya no existe (partido de otra semana, jugador borrado) no deja la hoja vacía abierta
        watch(() => [state.cargandoJornada, Object.keys(state.jugadoresFaltan).length, state.detalle, state.cargandoVivo, vivoActivo.value, partidos.value.length, state.sueltosListos, !!equipoAbierto.value, !!comparacion.value, !!torneoAbierto.value], () => {
            const d = state.detalle;
            if (!d) return;
            const falta = (d.tipo === 'partido' && !state.cargandoJornada && !partidoAbierto.value)
                || (d.tipo === 'resultado' && !state.cargandoTorneos && (state.torneos[d.torneoId] || state.sueltosListos[d.torneoId]) && !partidoAbierto.value)
                || (d.tipo === 'jugador' && state.jugadoresFaltan[d.id])
                || (d.tipo === 'vivo' && !state.cargandoVivo && !vivoActivo.value)
                || (d.tipo === 'equipo' && !state.cargandoTorneos && (state.torneos[d.torneoId] || state.sueltosListos[d.torneoId]) && !equipoAbierto.value)
                || (d.tipo === 'torneo' && !state.cargandoTorneos && (state.torneos[d.torneoId] || state.sueltosListos[d.torneoId]) && !torneoAbierto.value)
                || (d.tipo === 'comparar' && (state.jugadoresFaltan[d.a] || (d.b && state.jugadoresFaltan[d.b])));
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

        const compartirPartido = (p) => compartir(`${p.local} vs ${p.visitor} · Cantera Indoor`, {
            detalle: p.esResultado ? { tipo: 'resultado', torneoId: p.torneoId, clave: claveResultado(p.resultado) } : { tipo: 'partido', key: p.key } });
        const compartirVivo = (v) => compartir(`${v.local?.nombre || 'Local'} vs ${v.visitor?.nombre || 'Visitante'} en vivo · Cantera Indoor`, { detalle: { tipo: 'vivo' } });
        // WhatsApp directo con el texto armado (marcador o fecha, y el enlace del partido o del jugador)
        const whatsPartido = (p) => enlaceCompartirWhatsApp(textoCompartirPartido(p, marcador(p), location.origin + urlDe({
            detalle: p.esResultado ? { tipo: 'resultado', torneoId: p.torneoId, clave: claveResultado(p.resultado) } : { tipo: 'partido', key: p.key } })));
        const whatsJugador = (j) => enlaceCompartirWhatsApp(textoCompartirJugador(j, location.origin + urlDe({ detalle: { tipo: 'jugador', id: j.id } })));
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
                    fecha: p.fechaTexto || `${p.dia} ${fechaCorta(p.dia)} ${mesDe(p.dia)} · ${p.hora}`,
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

        // ---------- Tarjetas para compartir (campeón, tabla, goleadores, semana y quiniela) ----------
        /** Dibuja la tarjeta [t] (de historia-web.js) y la comparte o la descarga. */
        function compartirTarjeta(t, texto = '') {
            if (!t) return;
            return conImagen(async () => {
                const blob = await imagenTarjeta(t);
                await compartirArchivo(blob, t.archivo, `${t.etiqueta} · ${t.titulo}`, texto);
            });
        }
        // Color del piso de cada cancha (css/cantera.css → --piso-*): fondo de las tarjetas de torneos archivados, semana y quiniela
        const PISO = { rapido: '#16a34a', mini6: '#d22a2d', f7: '#2563eb' };
        const colorDeTorneo = (id) => colores.value[id] || PISO[canchaDeTorneo(torneoPorId(id))] || '#d22a2d';
        const tarjetaDeCampeon = (rt) => compartirTarjeta(tarjetaCampeon(rt, colorDeTorneo(rt.torneoId)));
        const tarjetaDeTabla = (id, nombre, tabla) => compartirTarjeta(tarjetaTabla(nombre, tabla, colorDeTorneo(id)));
        const tarjetaDeGoleadores = (id, nombre, goleadores) => compartirTarjeta(tarjetaGoleadores(nombre, goleadores, colorDeTorneo(id)));
        const tarjetaDeSemana = () => compartirTarjeta(tarjetaSemana(resumenSemana.value, { cancha: canchaActual.value.nombre, rango: rangoSemana.value, color: PISO[state.cancha] || '#d22a2d' }));
        const tarjetaDeQuiniela = () => compartirTarjeta(tarjetaQuiniela({
            semana: semana.value, cancha: canchaActual.value.nombre, actual: quiniela.value, puntaje: puntajeQ.value, color: PISO[state.cancha] || '#d22a2d',
        }));

        const fechaPartido = (ts) => ts ? new Date(ts).toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }) : '';

        // Cada sección tiene su par de colores (css/index.css → «Segunda tanda»)
        watchEffect(() => { document.documentElement.dataset.seccion = state.seccion; });
        // Cada cancha pinta la página con el color de su piso: rápido verde, 6vs6 rojo, 7vs7 azul
        watchEffect(() => { document.documentElement.dataset.cancha = state.cancha; });

        return {
            ...toRefs(state),
            SECCIONES, CANCHAS, canchaDeTorneo, canchaActual, desempate, textoTarjetas,
            DIAS, diasSemana, gruposActual, pasanActual, terceroActual, faseTexto, tipoDe, semana, semanaActual, iniciales, esEstaSemana, rangoSemana, cambiarSemana, irAEstaSemana, edad, golesDe, ganadorDe, normalizar,
            cambiarTema, oscuroActivo, iconoTema, nombreTema, irA, elegirCancha, elegirDia, elegirTorneo,
            colorEquipo, proximo, cuandoEs, verJornada, abrirProximo, movimiento, hayMovimiento, zonaLiguilla, podioActual, subsecciones, irASub,
            cartaAbierta, ejesRadar, anillosRadar, colorMiEquipo, rentaSemana, linkRenta, horario, diaHoyNombre,
            whatsapp, MENSAJE_WHATSAPP, telefonoBonito,
            colorTorneo, torneosVisibles, statsPorTorneo, statsDe, torneoPorId, lugaresLiguilla,
            vivoActivo, canchasEnVivo, esEnVivo, portadaVisible, cifras, resumenPortada,
            partidosDelDia, gruposDelDia, franja, whatsPartido, whatsJugador, cuentaPorDia, estadoPartido, marcador, ganadorPartido, esHoy, fechaCorta, mesDe,
            partidoAbierto, abrirPartido, abrirJugador, abrirVivo, cerrarDetalle,
            jugadoresDelPartido, anotadores, plantilla, historialEntre, posicionEnTabla,
            torneoActual, statsActual, cuadroActual, resultadosTorneo, paginaResultados, irAPaginaResultados, abrirResultado, proximosDelTorneo,
            lideres, resultadoJugadores, buscarJugadores, LIMITE_BUSQUEDA, MIN_LETRAS_JUGADOR, golesPorPartido,
            cifrasActual, disciplinaActual, mvpActual, previaAbierta, figuras, rivalesEquipo, compartirVivo, jugadorAbierto, equiposDeJugador, promedioGoles, promedioFaltas,
            irATorneo, fechaPartido, historialAbierto, fechaLarga,
            esMiEquipo, elegirMiEquipo, abrirElegirEquipo, torneosParaElegir, miEquipoInfo, descargarCalendario, ocultarPatrocinador,
            detalleVisible, compartirPartido, compartirJugador, compartirTorneo, compartirImagen,
            inicioToque, finToque, faltaTexto, enLinea, actualizadoTexto, verPartidosDe, anuncioVivo,
            equipoAbierto, abrirEquipo, canchaDeEquipo, equipoEstaSemana, plantillaEquipo, compartirEquipo, verSemanaDe,
            comparacion, abrirComparar, elegirRival, cambiarRival, rivalesSugeridos, compartirComparacion, anillosComparar: anillosRadar,
            resultadosBusqueda, abrirBuscador, MIN_LETRAS, sugerenciasBuscador, resaltar, recordarBusqueda, borrarRecientes,
            SIGNOS, partidosQuiniela, quiniela, pendientesQuiniela, pronosticar, abrirQuiniela, compartirQuiniela, historialQ,
            votacion, votarMvp, votacionesPendientes, minutosVoto, VOTO_HORAS,
            caraACara, zonaEquipo, resumenSemana, serieJugador, puntajeQ, avisoEquipo, cerrarAvisoEquipo, calendarioDePartido,
            hay3D, copaDe, campeonCopa, pasarCopa,
            salon, temporadas, campeonesVisibles, fasesActual, abrirResultadoDe: (r) => abrirResultado({ timestamp: r.timestamp }, r.torneoId),
            recordsJugadores, recordFinales, recordRacha, actividad,
            torneoAbierto, abrirTorneoPagina, canchaDeTorneoAbierto, compartirTorneoPagina,
            rivalesDeEquipo, comparacionEquipos, temporadasQ, insigniasQ,
            tarjetaDeCampeon, tarjetaDeTabla, tarjetaDeGoleadores, tarjetaDeSemana, tarjetaDeQuiniela,
        };
    }
})
    // Cuenta regresiva al siguiente partido: lleva su propio reloj de 1 s para no repintar toda la página
    .component('cuenta-regresiva', {
        props: { destino: { type: [Date, Number, String], required: true } },
        setup(props) {
            const ahora = refVue(Date.now());
            let t = null;
            onMounted(() => { t = setInterval(() => { ahora.value = Date.now(); }, 1000); });
            onUnmounted(() => clearInterval(t));
            const p = computed(() => partesCuenta(props.destino, ahora.value));
            const dos = (n) => String(n).padStart(2, '0');
            return { p, dos };
        },
        template: `<div class="cuenta" role="timer" aria-live="off">
            <div v-if="p.dias"><b>{{ p.dias }}</b><span>{{ p.dias === 1 ? 'día' : 'días' }}</span></div>
            <div><b>{{ dos(p.horas) }}</b><span>horas</span></div>
            <div><b>{{ dos(p.min) }}</b><span>min</span></div>
            <div v-if="!p.dias"><b>{{ dos(p.seg) }}</b><span>seg</span></div>
        </div>`,
    })
    .component('cancha-3d', {
        props: { cancha: { type: Object, required: true }, vivo: { type: Object, default: null } },
        emits: ['fallo'],
        setup: (props, { emit }) => usar3D(emit, () => import('./public-index/cancha3d.js').then(m => m.montarCancha),
            (escena) => escena.mostrar(props.cancha, props.vivo),
            () => [props.cancha.id, props.vivo?.local?.nombre, props.vivo?.local?.goles, props.vivo?.visitor?.nombre, props.vivo?.visitor?.goles]),
        template: `<div ref="caja" class="cancha-3d" :class="{ listo }" role="img" :aria-label="'Maqueta 3D de la cancha de ' + cancha.nombre"></div>`,
    })
    .component('copa-3d', {
        props: { campeon: { type: Object, default: null } },
        emits: ['fallo'],
        setup: (props, { emit }) => usar3D(emit, () => import('./public-index/copa3d.js').then(m => m.montarCopa),
            (escena) => escena.mostrar(props.campeon), () => props.campeon),
        template: `<div ref="caja" class="copa-3d" :class="{ listo }" role="img" :aria-label="campeon ? 'Copa de ' + campeon.campeon + ', campeón de ' + campeon.torneo : 'Copa de La Cantera Indoor'"></div>`,
    })
    // v-contar: el número sube desde 0 (o desde el valor anterior) al aparecer o cambiar
    .directive('contar', {
        mounted(el, { value }) { contar(el, 0, value); },
        updated(el, { value, oldValue }) { if (value !== oldValue) contar(el, Number(oldValue) || 0, value); },
    })
    // v-rebote: pequeño brinco al tocar (botones de compartir)
    .directive('rebote', {
        mounted(el) {
            el.addEventListener('click', () => { el.classList.remove('rebote'); void el.offsetWidth; el.classList.add('rebote'); });
            el.addEventListener('animationend', () => el.classList.remove('rebote'));
        },
    });
// Los errores que Vue atrapa también se reportan (errores-web.js)
appVue.config.errorHandler = (e) => (window.reportarError ? window.reportarError(e) : console.error(e));
appVue.mount('#app');

/**
 * Lo común de las escenas 3D: espera a que la página esté desocupada, monta la escena en `caja`, la actualiza
 * cuando cambia lo que muestra y la libera al salir. Si algo falla avisa con `fallo` y queda el dibujo de siempre.
 */
function usar3D(emit, pedirMontar, mostrar, fuentes) {
    const caja = refVue(null), listo = refVue(false);
    let escena = null, fuera = false;
    const fallo = (e) => { if (fuera) return; if (e) console.warn('3D:', e); emit('fallo'); };
    const actualizar = async () => { try { const lista = await mostrar(escena); if (!fuera && lista !== false) listo.value = true; } catch (e) { fallo(e); } };
    onMounted(async () => {
        await new Promise(ok => window.requestIdleCallback ? requestIdleCallback(ok, { timeout: 2500 }) : setTimeout(ok, 600));
        try {
            const montar = await pedirMontar();
            if (fuera) return;
            escena = await montar(caja.value, { alPerder: () => fallo() });
            if (fuera) { escena?.destruir(); return; }
            if (!escena) { fallo(); return; }
        } catch (e) { fallo(e); return; }
        await actualizar();
    });
    watch(fuentes, () => { if (escena) actualizar(); });
    onUnmounted(() => { fuera = true; escena?.destruir(); });
    return { caja, listo };
}

// Onda al tocar: un círculo que crece desde el dedo en botones, pestañas y tarjetas
const SELECTOR_ONDA = '.btn-hero, .share-btn, .tabs button, .bottom-nav button, .canchas button, .day, .t-chip, .me-cta, .match, .player, .subnav button, .sheet-tabs button, .week-nav button, .promo-juego';
document.addEventListener('pointerdown', (e) => {
    const el = e.target.closest?.(SELECTOR_ONDA);
    if (!el || el.disabled || sinMovimiento()) return;
    const r = el.getBoundingClientRect();
    const d = Math.max(r.width, r.height) * 2;
    const onda = document.createElement('span');
    onda.className = 'onda';
    onda.setAttribute('aria-hidden', 'true');
    onda.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
    el.appendChild(onda);
    setTimeout(() => onda.remove(), 650);
});

/** Anima el texto de [el] de [desde] a [hasta]; respeta decimales ("1.25") y «reducir movimiento». */
function contar(el, desde, hasta) {
    const texto = String(hasta ?? '');
    const fin = Number(hasta);
    if (!Number.isFinite(fin) || sinMovimiento() || desde === fin) { el.textContent = texto; return; }
    const decimales = (texto.split('.')[1] || '').length;
    const inicio = performance.now(), DUR = 700;
    cancelAnimationFrame(el._contar);
    const paso = (t) => {
        const k = Math.min(1, (t - inicio) / DUR), suave = 1 - Math.pow(1 - k, 3);
        el.textContent = k >= 1 ? texto : (desde + (fin - desde) * suave).toFixed(decimales);
        if (k < 1) el._contar = requestAnimationFrame(paso);
    };
    el._contar = requestAnimationFrame(paso);
}

// Permite instalar la web como app y abrirla sin conexión (ver sw.js)
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(e => console.warn('Service worker:', e)));
}
