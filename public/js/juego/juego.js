// Copa Cantera: pantallas del juego (inicio, práctica, selección, previa, partido, penales, resultado,
// fin, top 10, reto del día, logros, vestidor y 2 jugadores) y el flujo del torneo. La lógica está en
// estadisticas.js, puntos.js, penales.js, motor.js, guardado.js, practica.js, compartir.js, logros.js,
// vestidor.js y reto.js. Firestore se usa lo menos posible: lecturas al abrir (jugadores, elecciones
// y goleadores), el top 10 solo al verlo (2 minutos en caché) y los goles se escriben al terminar.
import {
    calcularEstadisticas, armarRivales, ordenarConPortero, mediaEquipo, leyendas, POR_EQUIPO, NIVELES,
    RIVALES, dificultadDe, DIFICULTAD, mediaDe,
} from './estadisticas.js';
// Las pantallas del gacha (gacha/pantallas.js y lo que arrastra, ~530 KB) se descargan aparte: ver cargarGacha()
import { urlApi } from './gacha/config.js';
import { destinoAlRecargar, leerPantalla, guardarPantalla } from './recargar.js';
import { iniciarPartidoTurnos } from './gacha/vistaTurnos.js';
import { morfar } from './reactivo.js';
// Los <select> del juego (filtros de cartas) con el menú propio
import '../selector.js';
import { crearPartido } from './motor.js';
import { simularTiempoReal, simularPenales, simularTurnos, ESPERA_SIMULACION } from './simulacion.js';
import {
    puntuarPartido, totalTorneo, entraEnTop, lugarEnTop, limpiarNombreJugador, anotar,
    ETIQUETAS, PUNTOS, FINAL, PUNTOS_MAXIMOS, puntosMaximos, golesDeMarcadores,
} from './puntos.js';
import { turno, marcadorTanda } from './penales.js';
import { jugarTanda } from './penalesVista.js';
import {
    cargarJugadores, cargarElecciones, sumarElecciones, cargarTop, guardarPuntuacion, cargarGoleadores, sumarGoles,
    cargarTopReto, guardarReto,
} from './datos.js';
import { crearControles, TECLAS_J1, TECLAS_J2 } from './controles.js';
import { iniciarPartida, alternarVoz, vozActiva, configGraficos, siguienteGraficos, configCamara, siguienteCamara, NOMBRES_CAMARA, configVista, siguienteVista, NOMBRES_VISTA } from './partida.js';
import { cargarTres, soportaWebGL, tresCargado } from './tres.js';
import { vistaQueSeUsa } from './vista3d.js';
import { climaDe, datosClima } from './clima.js';
import { estadisticasPartido, jugadorDelPartido, RESULTADOS_TIRO, conteoTiros } from './resumenPartido.js';
import { CLAVE_TORNEO, serializarTorneo, restaurarTorneo } from './guardado.js';
import { LOGROS, CLAVE_LOGROS, nuevoResumen, registrarEvento, logrosNuevos } from './logros.js';
import {
    UNIFORMES_PROPIOS, BALONES, CLAVE_PUNTOS_TOTALES, CLAVE_VESTIDOR, desbloqueado, elegido, siguienteDesbloqueo, uniformeRival,
} from './vestidor.js';
import { diaReto, textoDia, equiposDelDia, nivelReto } from './reto.js';
import { usarCancha, CANCHA_NORMAL, CANCHAS, canchaDe, FORMACION_7, FORMACIONES, NOMBRES_FORMACION, formacionRival, ANCHO as ANCHO_CANCHA, LARGO as LARGO_CANCHA, POSTE_IZQ, POSTE_DER, RADIO_AREA } from './cancha.js';
import { PASOS, CLAVE_PRACTICA, DURACION_PRACTICA, crearPractica, avanzarPractica } from './practica.js';
import { compartirResultado, resumenTorneo, hastaDonde } from './compartir.js';
import {
    activar as activarSonido, sonar, alternarSilencio, estaSilenciado, iniciarMusica, detenerMusica, alternarMusica, musicaActiva, vibrar,
} from './sonido.js';
import { ponerVibrar } from './gacha/visual.js';
import { direccionPantalla } from './gacha/efectos.js';
import { corto, UNIFORMES } from './dibujo.js';
import { PODERES, PODERES_DEFENSA, ENFRIAMIENTO_DEFENSA } from './poderes.js';
import { SUPER, CARGA_SUPER } from './superpoderes.js';
import { aplicarProgreso, siguienteNivel, bonusDe, NIVEL_MAXIMO } from './progreso.js';
import { CLAVE_HISTORIAL, leerHistorial, sumarPartido, sumarElegidos, ranking, rankingDe } from './historial.js';
import { crearAnfitrion, unirse } from './red.js';
import {
    fotoRed, aplicarFoto, interpolar, eventoParaInvitado, crearControlesRemotos, jugadorParaRed, equipoDeRed,
} from './enLinea.js';

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Math.round(n).toLocaleString('es-MX');
const normalizar = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Solo en localhost: ?duracion=15 acorta los partidos para probar el flujo completo.
const DURACION_PRUEBA = ['localhost', '127.0.0.1'].includes(location.hostname)
    ? Number(new URLSearchParams(location.search).get('duracion')) || undefined : undefined;

/** Nombre de cada ronda de la eliminación directa (un partido por ronda). */
const RONDAS = ['Ronda 1', 'Octavos', 'Cuartos', 'Semifinal', 'Final'];

const chipPoder = (clave, lista = PODERES) => {
    const p = lista[clave];
    return p ? `<span class="poder" style="--c:${p.color}"><i class="fa-solid ${p.icono}"></i> ${p.nombre}</span>` : '';
};

const estado = {
    jugadores: [],        // con estadísticas de juego
    base: { jugadores: [], crudos: [] },   // sin el bonus de «más elegidos»: catálogo del juego gacha
    elecciones: {},       // { id: veces }
    goleadores: {},       // { id: goles en la Copa }
    leyendasIds: new Set(),
    seleccion: [],        // ids en el orden en que se eligieron
    porteroId: null,
    orden: 'media',
    busqueda: '',
    torneo: null,         // { equipo, rivales, nivel, partidos: [puntuación], semilla }
    partida: null,
    top: [],
    practica: null,       // { pr } durante el partido de práctica
    guardado: null,       // torneo a medias guardado en el teléfono (ya rearmado)
    resumenPartido: null, // lo que pasó en el partido (para los logros)
    formacion: null,      // formación elegida para tu equipo
    reto: null,           // reto del día en juego
    dos: null,            // partido de 2 jugadores
    red: null,            // contra un amigo en otro teléfono: { rol, con, conectado, enPartido, … }
};

// ---------------------------------------------------------------- Almacenamiento local
const leerLocal = (clave) => { try { return localStorage.getItem(clave); } catch { return null; } };
const escribirLocal = (clave, valor) => { try { localStorage.setItem(clave, valor); } catch { /* sin almacenamiento */ } };
const borrarLocal = (clave) => { try { localStorage.removeItem(clave); } catch { /* sin almacenamiento */ } };

/** Guarda el torneo para seguirlo después (`nivel` = el siguiente partido por jugar). */
function guardarTorneo(t, nivel = t.nivel, enJuego = null) {
    if (t.gacha) return;   // la Copa del gacha da sus premios al terminar cada partido; no se continúa
    escribirLocal(CLAVE_TORNEO, JSON.stringify(serializarTorneo({ ...t, nivel }, Date.now(), enJuego)));
}
const leerJSON = (clave, defecto) => { try { return JSON.parse(leerLocal(clave) || 'null') ?? defecto; } catch { return defecto; } };

// Goles pendientes de escribir en Firestore (se juntan y se mandan al terminar el torneo o el reto)
const CLAVE_GOLES = 'copaCanteraGolesPendientes';
function juntarGoles(golesPor) {
    const p = leerJSON(CLAVE_GOLES, {});
    for (const [id, n] of Object.entries(golesPor)) p[id] = (p[id] || 0) + n;
    escribirLocal(CLAVE_GOLES, JSON.stringify(p));
    for (const [id, n] of Object.entries(golesPor)) estado.goleadores[id] = (estado.goleadores[id] || 0) + n;
}
async function mandarGoles() {
    const p = leerJSON(CLAVE_GOLES, {});
    if (!Object.keys(p).length) return;
    if (await sumarGoles(p)) borrarLocal(CLAVE_GOLES);
}

// Estadísticas del teléfono (historial.js): se suman al terminar cada partido, sin Firestore
const historial = () => leerHistorial(leerLocal(CLAVE_HISTORIAL));
function guardarEnHistorial(partido, cuenta = true) {
    if (!partido) return;
    const h = sumarPartido(historial(), {
        jugadores: partido.jugadores.map(j => ({ id: j.s.id, nombre: j.nombre })),
        registro: partido.registro || {}, goles: partido.goles, cuenta,
    });
    escribirLocal(CLAVE_HISTORIAL, JSON.stringify(h));
}

// Puntos de toda la vida (desbloquean uniformes y balones) y lo elegido en el vestidor
const puntosTotales = () => Number(leerLocal(CLAVE_PUNTOS_TOTALES)) || 0;
function sumarPuntosTotales(n) {
    const antes = puntosTotales();
    const ahora = antes + Math.max(0, Math.round(n));
    escribirLocal(CLAVE_PUNTOS_TOTALES, String(ahora));
    const nuevos = [...UNIFORMES_PROPIOS, ...BALONES].filter(x => !desbloqueado(x, antes) && desbloqueado(x, ahora));
    nuevos.forEach((x, i) => setTimeout(() => toast(`<i class="fa-solid fa-shirt"></i> Desbloqueaste: <b>${esc(x.nombre)}</b>`), 600 + i * 2600));
}
const vestidor = () => leerJSON(CLAVE_VESTIDOR, { uniforme: 'cantera', balon: 'clasico' });
const uniformeMio = () => elegido(UNIFORMES_PROPIOS, vestidor().uniforme, puntosTotales());
const balonMio = () => elegido(BALONES, vestidor().balon, puntosTotales());
/** Uniformes del partido: el tuyo y el del rival (si se parecen, el rival cambia). */
const uniformesContra = (nivel) => {
    const mio = uniformeMio();
    return [mio, uniformeRival(mio, UNIFORMES[Math.max(1, nivel)], UNIFORMES.slice(1))];
};

// Logros (en el teléfono)
function revisarLogros(resumen, resultado, torneo = null, extra = {}) {
    const tenidos = leerJSON(CLAVE_LOGROS, {});
    const nuevos = logrosNuevos(tenidos, resumen, resultado, torneo, extra);
    if (!nuevos.length) return;
    const hoy = new Date().toISOString().slice(0, 10);
    nuevos.forEach(id => { tenidos[id] = hoy; });
    escribirLocal(CLAVE_LOGROS, JSON.stringify(tenidos));
    nuevos.forEach((id, i) => {
        const l = LOGROS.find(x => x.id === id);
        setTimeout(() => toast(`<i class="fa-solid ${l.icono}"></i> Logro: <b>${esc(l.nombre)}</b>`), i * 2600);
    });
    sonar('victoria');
}

let tToast = null, colaToast = Promise.resolve();
/** Aviso chico arriba (logros y desbloqueos). */
function toast(html) {
    const t = $('toast');
    t.innerHTML = html;
    t.classList.add('ver');
    clearTimeout(tToast);
    tToast = setTimeout(() => t.classList.remove('ver'), 2400);
}
const borrarTorneo = () => { borrarLocal(CLAVE_TORNEO); estado.guardado = null; };

const controles = crearControles({
    zona: $('zona-joystick'), palanca: $('joystick-palanca'), base: $('joystick-base'),
    botonA: $('boton-a'), botonB: $('boton-b'), botonC: $('boton-c'), botonD: $('boton-d'),
});

// ---------------------------------------------------------------- Navegación

/** Pantallas del torneo que también usa el gacha (cuentan como gacha si el torneo es del gacha). */
const PANTALLAS_COMPARTIDAS = new Set(['previa', 'llaves', 'final', 'campeon', 'partido', 'penales', 'resultado']);
/** ¿Es teléfono? (táctil y pantalla chica): ahí el gacha se juega siempre acostado. */
const esTelefono = () => matchMedia('(pointer: coarse) and (max-width: 950px) and (max-height: 950px)').matches;

/** Sección abierta del gacha (se conecta cuando existe el gacha, al final del archivo). */
let seccionGacha = () => null;
/** Pantalla a la que volver cuando terminen de cargar los jugadores (recarga de la página). */
let pendienteRecargar = null;

// La vibración del gacha es la del juego (no vibra con el sonido apagado)
ponerVibrar(vibrar);
let pantallaActual = null;

function ir(pantalla) {
    // Juego gacha: al entrar a una pantalla desliza desde la derecha y al regresar desde la izquierda
    const dir = direccionPantalla(pantallaActual, pantalla);
    pantallaActual = pantalla;
    document.querySelectorAll('.pantalla').forEach(p => {
        const activa = p.id === `p-${pantalla}`;
        p.classList.toggle('activa', activa);
        p.classList.remove('entra-adelante', 'entra-atras');
        if (activa && dir) { void p.offsetWidth; p.classList.add(`entra-${dir}`); }
    });
    document.body.classList.toggle('horizontal', pantalla === 'partido');
    // Juego gacha: en teléfonos todo (home, secciones y partidos) va en horizontal; en vertical sale «Gira tu teléfono»
    const enGacha = pantalla.startsWith('gacha') || (PANTALLAS_COMPARTIDAS.has(pantalla) && !!estado.torneo?.gacha);
    const yaEstaba = document.body.classList.contains('gacha-horizontal');
    document.body.classList.toggle('gacha-horizontal', enGacha);
    if (enGacha && !yaEstaba && esTelefono()) pantallaCompletaHorizontal();
    // Para volver aquí si se recarga la página (recargar.js)
    guardarPantalla(pantalla, enGacha, pantalla === 'gacha-seccion' ? seccionGacha() : null);
    if (!enGacha && yaEstaba) salirPantallaCompleta();
    if (pantalla === 'seleccion') { if (estado.torneo) estado.torneo = null; pintarSeleccion(); }
    if (pantalla === 'top') pintarTop();
    if (pantalla === 'inicio') pintarInicio();
    if (pantalla === 'ayuda') pintarAyuda();
    if (pantalla === 'reto') pintarReto();
    if (pantalla === 'logros') pintarLogros();
    if (pantalla === 'vestidor') pintarVestidor();
    if (pantalla === 'estadisticas') pintarEstadisticas();
    if (pantalla === 'amigo') pintarAmigo();
    if (pantalla.startsWith('gacha')) gacha.alEntrar(pantalla);
    // Música en los menús; en el partido suena el público
    if (pantalla === 'partido' || pantalla === 'penales') detenerMusica(); else iniciarMusica();
}

document.addEventListener('click', (e) => {
    const destino = e.target.closest('[data-ir]');
    if (!destino) return;
    sonar('boton');
    ir(destino.dataset.ir);
});

// ---------------------------------------------------------------- Pantalla completa
// El navegador solo deja entrar a pantalla completa después de un toque: se pide con el primero.
// (En iPhone Safari no existe para páginas; ahí conviene agregar el juego a la pantalla de inicio.)
async function pantallaCompleta() {
    try {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
            await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
        }
    } catch { /* sin permiso o sin soporte */ }
}
const alPrimerToque = () => {
    pantallaCompleta();
    activarSonido();
    if (!document.body.classList.contains('horizontal')) iniciarMusica();
};
document.addEventListener('pointerdown', alPrimerToque, { once: true, capture: true });
document.addEventListener('keydown', alPrimerToque, { once: true, capture: true });

// ---------------------------------------------------------------- Carga

async function cargar() {
    const aviso = $('estado-carga'), reintentar = $('btn-reintentar');
    aviso.textContent = 'Cargando jugadores…';
    reintentar.hidden = true;
    $('btn-jugar').disabled = true;
    try {
        const [{ jugadores: crudos, deServidor }, elecciones, goleadores] = await Promise.all([cargarJugadores(), cargarElecciones(), cargarGoleadores()]);
        // Los más elegidos suben de nivel y de estadísticas (progreso.js; sale de juego/elecciones, ya leído)
        estado.base = { jugadores: calcularEstadisticas(crudos), crudos };
        estado.jugadores = aplicarProgreso(estado.base.jugadores, elecciones);
        estado.elecciones = elecciones;
        estado.goleadores = goleadores;
        estado.leyendasIds = new Set(leyendas(estado.jugadores).map(j => j.id));
        const n = estado.jugadores.length;
        if (n < POR_EQUIPO) {
            aviso.textContent = deServidor
                ? `Solo hay ${n} ${n === 1 ? 'jugador registrado' : 'jugadores registrados'}; se necesitan ${POR_EQUIPO}.`
                : `Sin conexión: solo hay ${n} ${n === 1 ? 'jugador guardado' : 'jugadores guardados'} en este teléfono. Conéctate y reintenta.`;
            reintentar.hidden = false;
            return;
        }
        aviso.textContent = deServidor ? `${n} jugadores listos` : `${n} jugadores listos (sin conexión, datos guardados)`;
        $('btn-jugar').disabled = false;
        try { estado.guardado = restaurarTorneo(JSON.parse(leerLocal(CLAVE_TORNEO) || 'null'), estado.jugadores); } catch { estado.guardado = null; }
        if (!estado.guardado) borrarLocal(CLAVE_TORNEO);
        pintarInicio();
        // Recargó en una pantalla que necesita los jugadores: ahora sí se vuelve a ella
        if (pendienteRecargar) { const p = pendienteRecargar; pendienteRecargar = null; if (document.querySelector('#p-inicio.activa, #p-entrada.activa')) ir(p); }
        mandarGoles();       // goles de una sesión anterior que no se alcanzaron a mandar
    } catch (e) {
        console.error(e);
        aviso.textContent = 'No se pudieron cargar los jugadores. Revisa tu conexión.';
        reintentar.hidden = false;
    }
}

$('btn-reintentar').addEventListener('click', cargar);

// ---------------------------------------------------------------- Torneo a medias

function pintarInicio() {
    pintarContinuar();
    const n = Object.keys(leerJSON(CLAVE_LOGROS, {})).length;
    $('btn-logros').querySelector('span').textContent = `Logros ${n}/${LOGROS.length}`;
    $('btn-musica-inicio').classList.toggle('apagado', !musicaActiva());
    // 2 jugadores solo con teclado (computadora)
    $('btn-dos').hidden = !matchMedia('(pointer: fine)').matches;
}

function pintarContinuar() {
    const g = estado.guardado, caja = $('continuar');
    caja.hidden = !g;
    if (!g) return;
    const ganados = g.partidos.length;
    if (g.abandonado) {
        $('continuar-detalle').textContent = `Saliste a media partida (${g.abandonado.marcador.replace('-', ' – ')}): cuenta como derrota.`;
        $('btn-continuar-torneo').innerHTML = '<i class="fa-solid fa-flag-checkered"></i> Ver resultado';
        $('btn-descartar-torneo').hidden = true;
        return;
    }
    $('btn-continuar-torneo').innerHTML = '<i class="fa-solid fa-play"></i> Continuar';
    $('btn-descartar-torneo').hidden = false;
    $('continuar-detalle').textContent = `${RONDAS[g.nivel - 1]} · ${ganados} ${ganados === 1 ? 'partido ganado' : 'partidos ganados'} · ${fmt(totalTorneo(g.partidos, false))} pts`;
}

$('btn-continuar-torneo').addEventListener('click', () => {
    if (!estado.guardado) return;
    activarSonido();
    sonar('boton');
    const g = estado.guardado;
    estado.torneo = g;
    estado.guardado = null;
    if (g.abandonado) {
        // Salió después del primer minuto: derrota con el marcador que llevaba y se cierra el torneo
        g.partidos.push({ total: 0, gano: false, marcador: g.abandonado.marcador, lineas: [] });
        borrarTorneo();
        terminarTorneo(false);
        return;
    }
    antesDelPartido();
});
$('btn-musica-inicio').addEventListener('click', () => {
    activarSonido();
    const on = alternarMusica();
    if (on) iniciarMusica();
    $('btn-musica-inicio').classList.toggle('apagado', !on);
});
$('btn-descartar-torneo').addEventListener('click', () => {
    sonar('boton');
    borrarTorneo();
    pintarContinuar();
});

// ---------------------------------------------------------------- Jugar (con práctica la primera vez)

$('btn-jugar').addEventListener('click', () => {
    sonar('boton');
    if (leerLocal(CLAVE_PRACTICA)) return ir('seleccion');
    $('modal-practica').hidden = false;
});
$('btn-practicar').addEventListener('click', async () => {
    escribirLocal(CLAVE_PRACTICA, '1');
    $('modal-practica').hidden = true;
    activarSonido();
    sonar('boton');
    await pantallaCompletaHorizontal();
    jugarPractica();
});
$('btn-sin-practica').addEventListener('click', () => {
    escribirLocal(CLAVE_PRACTICA, '1');
    $('modal-practica').hidden = true;
    sonar('boton');
    ir('seleccion');
});

/** Partido de práctica: tu equipo con jugadores de media normal contra un rival fácil, con pasos. */
function jugarPractica() {
    // Jugadores de media normal (sin los 6 mejores si alcanzan); con pocos registrados, de todos
    const porMedia = [...estado.jugadores].sort((a, b) => b.media - a.media);
    const medios = porMedia.length >= 12 ? porMedia.slice(6, 24) : porMedia;
    const elegidos = medios.sort(() => Math.random() - 0.5).slice(0, POR_EQUIPO);
    const equipo = ordenarConPortero(elegidos);
    const rival = armarRivales(estado.jugadores, equipo.map(j => j.id), Date.now() >>> 0)[0];
    const facil = { ...DIFICULTAD[1], reaccion: 0.65, velocidad: 0.85, entrada: 0.35, presion: 1, lectura: 0.3 };
    const pr = crearPractica();
    estado.practica = { pr };
    ir('partido');
    $('p-partido').classList.add('practicando');
    pintarPaso(pr);
    estado.partida = iniciarPartida({
        controles, miEquipo: equipo, rival, nivel: 1, semilla: Date.now() >>> 0, duracion: DURACION_PRUEBA || DURACION_PRACTICA,
        nombreRival: 'Práctica', difRival: facil,
        uniformes: uniformesContra(1), estiloBalon: balonMio(),
        alEvento: (e, partido) => { if (avanzarPractica(pr, e, partido)) { pintarPaso(pr); sonar('victoria'); if (pr.terminada) revisarLogros(null, null, null, { practica: true }); } },
        alTerminar: () => terminarPractica(),
    });
    // Los pasos que miran el partido (moverse, correr) se revisan cada cuadro
    const revisar = () => {
        if (!estado.practica || estado.practica.pr !== pr) return;
        if (estado.partida && !estado.partida.pausado && avanzarPractica(pr, null, estado.partida.partido)) {
            pintarPaso(pr); sonar('victoria');
            if (pr.terminada) revisarLogros(null, null, null, { practica: true });
        }
        requestAnimationFrame(revisar);
    };
    requestAnimationFrame(revisar);
}

function pintarPaso(pr) {
    $('practica-num').textContent = pr.terminada ? '¡Listo!' : `Paso ${pr.paso + 1} de ${PASOS.length - 1}`;
    $('practica-texto').innerHTML = PASOS[pr.paso].texto;
    $('practica-paso').classList.remove('nuevo');
    void $('practica-paso').offsetWidth;
    $('practica-paso').classList.add('nuevo');
}

function terminarPractica() {
    estado.partida?.detener();
    estado.partida = null;
    estado.practica = null;
    $('p-partido').classList.remove('practicando');
    $('modal-pausa').hidden = true;
    salirPantallaCompleta();
    ir('seleccion');
}
$('btn-terminar-practica').addEventListener('click', () => { sonar('boton'); terminarPractica(); });

// ---------------------------------------------------------------- Selección

const ETIQUETAS_STATS = [['tiro', 'TIR'], ['velocidad', 'VEL'], ['pase', 'PAS'], ['defensa', 'DEF'], ['control', 'CTL'], ['porteria', 'POR']];
const colorStat = (v) => (v >= 80 ? '#22c55e' : v >= 65 ? '#a3e635' : v >= 50 ? '#facc15' : '#f97316');

function ordenados() {
    const q = normalizar(estado.busqueda);
    let lista = estado.jugadores.filter(j => !q || normalizar(j.nombre).includes(q));
    const veces = (j) => estado.elecciones[j.id] || 0;
    const porOrden = {
        media: (a, b) => b.media - a.media,
        veces: (a, b) => veces(b) - veces(a) || b.media - a.media,
        goles: (a, b) => b.registros.goles - a.registros.goles || b.media - a.media,
        copa: (a, b) => (estado.goleadores[b.id] || 0) - (estado.goleadores[a.id] || 0) || b.media - a.media,
        nombre: (a, b) => a.nombre.localeCompare(b.nombre, 'es'),
    }[estado.orden];
    lista = lista.sort(porOrden);
    // Los elegidos siempre visibles arriba si no hay búsqueda
    return lista.slice(0, 120);
}

function carta(j) {
    const elegida = estado.seleccion.includes(j.id);
    const r = j.registros;
    const veces = estado.elecciones[j.id] || 0;
    const golesCopa = estado.goleadores[j.id] || 0;
    const clase = j.media >= 75 ? 'oro' : j.media >= 62 ? 'plata' : '';
    return `<button class="carta ${elegida ? 'elegida' : ''} ${estado.leyendasIds.has(j.id) ? 'leyenda' : ''}" data-id="${esc(j.id)}" aria-pressed="${elegida}">
      <div class="media ${clase}">${j.media}</div>
      ${nivelCarta(j)}
      <div class="nombre">${esc(j.nombre)}</div>
      <div class="registro">${r.partidos} PJ · ${r.goles} G · ${r.mvp} MVP · ${r.campeonatos} <i class="fa-solid fa-trophy"></i></div>
      <div class="barras">${ETIQUETAS_STATS.map(([k, t]) => `<div>${t}<b>${j[k]}</b><i style="--v:${j[k]}%;--c:${colorStat(j[k])}"></i></div>`).join('')}</div>
      <div class="veces"><span>${veces ? `Elegido ${fmt(veces)} ${veces === 1 ? 'vez' : 'veces'}` : 'Nadie lo ha elegido todavía'}${golesCopa ? ` · <b class="goles-copa"><i class="fa-solid fa-futbol"></i> ${fmt(golesCopa)} en la Copa</b>` : ''}</span><span class="chips-poder">${chipPoder(j.poder)}${chipPoder(j.poderDef, PODERES_DEFENSA)}${chipPoder(j.super, SUPER)}</span></div>
    </button>`;
}

/** Nivel del jugador (sube con las veces que lo eligen) y lo que le falta para el siguiente. */
function nivelCarta(j) {
    const sig = siguienteNivel(estado.elecciones[j.id] || 0);
    const titulo = sig.siguiente ? `Nivel ${sig.nivel}: le faltan ${sig.faltan} elecciones para el ${sig.siguiente}` : `Nivel máximo (${NIVEL_MAXIMO})`;
    return `<div class="nivel-jugador ${sig.nivel >= NIVEL_MAXIMO ? 'max' : ''}" title="${titulo}"><span>Nv ${sig.nivel}${j.bonus ? ` <b>+${j.bonus}</b>` : ''}</span><i style="--v:${Math.round(sig.avance * 100)}%"></i></div>`;
}

function pintarSeleccion() {
    const lista = ordenados();
    morfar($('lista-jugadores'), lista.length
        ? lista.map(carta).join('')
        : '<p class="vacio">Ningún jugador con ese nombre.</p>');
    pintarElegidos();
}

function pintarElegidos() {
    const n = estado.seleccion.length;
    $('contador').textContent = `${n} de ${POR_EQUIPO}`;
    if (!estado.seleccion.includes(estado.porteroId)) estado.porteroId = null;
    const elegidos = estado.seleccion.map(id => estado.jugadores.find(j => j.id === id));
    if (!estado.porteroId && elegidos.length) estado.porteroId = ordenarConPortero(elegidos)[0].id;
    morfar($('elegidos'), elegidos.length
        ? elegidos.map(j => `<span class="elegido ${j.id === estado.porteroId ? 'es-portero' : ''}">${esc(corto(j.nombre))}
            <button class="portero" data-portero="${esc(j.id)}" aria-label="Poner de portero a ${esc(j.nombre)}" title="Portero"><i class="fa-solid fa-hand"></i></button></span>`).join('')
        : '<p class="nota">Toca las cartas para armar tu equipo.</p>');
    $('btn-empezar').disabled = n !== POR_EQUIPO;
}

$('lista-jugadores').addEventListener('click', (e) => {
    const c = e.target.closest('.carta');
    if (!c) return;
    const id = c.dataset.id;
    const i = estado.seleccion.indexOf(id);
    if (i >= 0) estado.seleccion.splice(i, 1);
    else if (estado.seleccion.length < POR_EQUIPO) estado.seleccion.push(id);
    else return;
    sonar('boton');
    c.classList.toggle('elegida', i < 0);
    c.setAttribute('aria-pressed', String(i < 0));
    pintarElegidos();
});

$('elegidos').addEventListener('click', (e) => {
    const b = e.target.closest('[data-portero]');
    if (!b) return;
    estado.porteroId = b.dataset.portero;
    sonar('boton');
    pintarElegidos();
});

$('buscar').addEventListener('input', (e) => { estado.busqueda = e.target.value; pintarSeleccion(); });
document.querySelectorAll('[data-orden]').forEach(b => b.addEventListener('click', () => {
    estado.orden = b.dataset.orden;
    document.querySelectorAll('[data-orden]').forEach(o => o.classList.toggle('on', o === b));
    pintarSeleccion();
}));

$('btn-empezar').addEventListener('click', () => {
    activarSonido();
    sonar('boton');
    const elegidos = estado.seleccion.map(id => estado.jugadores.find(j => j.id === id));
    const equipo = ordenarConPortero(elegidos, estado.porteroId);
    const semilla = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
    estado.torneo = {
        equipo, semilla, nivel: 1, partidos: [],
        rivales: armarRivales(estado.jugadores, estado.seleccion, semilla),
    };
    // Cuenta las veces que se elige a cada jugador (una escritura por torneo)
    sumarElecciones(estado.seleccion);
    estado.seleccion.forEach(id => { estado.elecciones[id] = (estado.elecciones[id] || 0) + 1; });
    escribirLocal(CLAVE_HISTORIAL, JSON.stringify(sumarElegidos(historial(), equipo.map(j => ({ id: j.id, nombre: j.nombre })))));
    guardarTorneo(estado.torneo);
    estado.guardado = null;
    antesDelPartido();
});

// ---------------------------------------------------------------- Animaciones entre partidos

/** Llaves de eliminación directa y, antes de la final, la animación de la gran final. */
function antesDelPartido() {
    const t = estado.torneo;
    mostrarAnimacion('llaves', pintarLlaves, 4200, () => {
        if (t.nivel === NIVELES) mostrarAnimacion('final', pintarFinal, 4500, irAPrevia);
        else irAPrevia();
    });
}

function irAPrevia() { pintarPrevia(); ir('previa'); }

/** Muestra una pantalla animada; sigue sola después de `ms` o al tocarla. */
function mostrarAnimacion(nombre, pintar, ms, despues) {
    pintar();
    ir(nombre);
    const el = $(`p-${nombre}`);
    let listo = false;
    const seguir = () => {
        if (listo) return;
        listo = true;
        clearTimeout(tiempo);
        el.removeEventListener('click', seguir);
        sonar('boton');
        despues();
    };
    const tiempo = setTimeout(seguir, ms);
    // Un toque muy rápido no la salta por accidente
    setTimeout(() => el.addEventListener('click', seguir), 600);
}

function pintarLlaves() {
    const t = estado.torneo;
    $('llaves-titulo').textContent = t.nivel === NIVELES ? '¡A la final!' : RONDAS[t.nivel - 1];
    // Cruces de los demás equipos, la mitad arriba y la mitad abajo: tu camino queda en línea recta
    const fantasmas = [2, 2, 2, 0, 0];
    $('llaves').innerHTML = RONDAS.map((ronda, i) => {
        const rival = t.rivales[i];
        const jugado = t.partidos[i];
        const clase = jugado ? 'ganado' : i === t.nivel - 1 ? 'actual' : 'futuro';
        const marcador = jugado ? jugado.marcador.split('-') : ['', ''];
        const cruce = `<div class="cruce ${clase} ${i === NIVELES - 1 ? 'final' : ''}">
            <div class="${i === t.nivel - 1 ? 'tu-sube' : ''}"><span class="tu">Tú</span><b>${marcador[0]}</b></div>
            <div><span>${esc(i <= t.nivel - 1 ? rival.nombre : '?')}</span><b>${marcador[1]}</b></div></div>`;
        const otro = '<div class="cruce fantasma"><div><span>—</span></div><div><span>—</span></div></div>';
        const arriba = otro.repeat(fantasmas[i] / 2), abajo = arriba;
        return `<div class="ronda ${i === t.nivel - 1 ? 'actual' : ''}" style="animation-delay:${i * 0.12}s">
            <h4>${ronda}</h4>${arriba}${cruce}${abajo}</div>`;
    }).join('');
    sonar('silbato');
}

function pintarFinal() {
    const ley = estado.torneo.rivales[NIVELES - 1].jugadores;
    $('final-leyendas').innerHTML = ley.map((j, i) =>
        `<li style="animation-delay:${1.2 + i * 0.18}s">${esc(j.nombre)} · ${i === 0 ? j.porteria : j.media}</li>`).join('');
    sonar('victoria');
}

function pintarCampeon(marcador) {
    $('campeon-marcador').textContent = marcador;
    const colores = ['#facc15', '#e23b3e', '#22c55e', '#3b82f6', '#ffffff', '#f97316'];
    $('confeti').innerHTML = Array.from({ length: 70 }, (_, i) =>
        `<i style="left:${Math.random() * 100}%;background:${colores[i % colores.length]};animation-duration:${2.2 + Math.random() * 2.5}s;animation-delay:${Math.random() * 2}s"></i>`).join('');
    sonar('victoria');
}

// ---------------------------------------------------------------- Previa

function pintarPrevia() {
    const t = estado.torneo;
    const rival = t.rivales[t.nivel - 1];
    $('etapas').innerHTML = RIVALES.map((r, i) => {
        const clase = i + 1 < t.nivel ? 'hecha' : i + 1 === t.nivel ? 'actual' : '';
        return `<span class="${clase} ${i === NIVELES - 1 ? 'leyendas' : ''}" title="${esc(r.nombre)}"></span>`;
    }).join('');
    $('previa-nivel').textContent = t.gacha?.unico ? t.gacha.titulo : `${RONDAS[t.nivel - 1]} · Partido ${t.nivel} de ${NIVELES}`;
    $('etapas').hidden = !!t.gacha?.unico;
    $('previa-rival').textContent = rival.nombre;
    $('previa-lema').textContent = rival.lema;
    const estrellas = t.nivel;
    $('previa-dificultad').innerHTML = Array.from({ length: NIVELES }, (_, i) =>
        `<i class="fa-solid fa-brain ${i < estrellas ? '' : 'apagada'}"></i>`).join('') + '<span class="nota">&nbsp;inteligencia</span>';
    const icono = (j) => { const p = PODERES[j.poder]; return p ? `<i class="fa-solid ${p.icono} poder-icono" style="--c:${p.color}" title="${p.nombre}"></i>` : ''; };
    const fila = (j, k) => `<li><span>${k === 0 ? '<i class="fa-solid fa-hand"></i> ' : ''}${esc(j.nombre)}${icono(j)}</span><b>${k === 0 ? j.porteria : j.media}</b></li>`;
    $('plantilla-mia').innerHTML = t.equipo.map(fila).join('');
    $('plantilla-suya').innerHTML = rival.jugadores.map(fila).join('');
    $('media-mia').textContent = mediaEquipo(t.equipo);
    $('media-suya').textContent = rival.media;
    $('nombre-suyo').textContent = rival.nombre;
    pintarFormaciones(formacionRival(t.nivel));
    pintarCanchas();
    $('previa-clima').innerHTML = textoClima(climaDe(semillaPartido(t)));
    // Juego gacha: «Simular resultado» (el torneo actual no lo tiene)
    const sim = $('btn-simular-partido');
    sim.hidden = !t.gacha || !!t.gacha.duelo;
    sim.disabled = false;
    sim.innerHTML = '<i class="fa-solid fa-forward-fast"></i> Simular resultado';
}

// ---------------------------------------------------------------- Canchas del gacha (cancha.js → CANCHAS)

/** Cancha elegida para el partido del gacha (azul, verde o roja); null en el torneo de siempre y en el duelo. */
function canchaPartido(t = estado.torneo) {
    if (!t?.gacha || t.gacha.duelo) return null;
    estado.cancha = estado.cancha || leerLocal('copaGachaCancha') || 'verde';
    return canchaDe(estado.cancha);
}

/** Copia de un jugador para completar los 7 (sin banca, o el rival). */
function refuerzoDe(lista, nombre) {
    const campo = lista.slice(1);
    const base = campo.reduce((a, b) => ((b.media || 0) > (a.media || 0) ? b : a), campo[0] || lista[0]);
    return { ...base, id: `${base.id}_7`, nombre, refuerzo7: true };
}

/**
 * Equipos y formaciones según la cancha: en la azul juegan 7 (tu séptimo es el mejor de tu banca; el rival
 * suma un refuerzo) con la formación 2-2-2; en la verde y la roja, los 6 de siempre.
 */
function equiposCancha(t, rival, formacion = estado.formacion || '2-1-2') {
    const c = canchaPartido(t);
    const base = { cancha: c, mios: t.equipo, suyos: rival.jugadores, formaciones: [formacion, null], rivalConJugadores: rival };
    if (!c || c.jugadores !== 7 || t.equipo.length >= 7) return base;
    const septimo = t.gacha.septimo ? { ...t.gacha.septimo } : refuerzoDe(t.equipo, 'Refuerzo');
    const suyos = [...rival.jugadores, refuerzoDe(rival.jugadores, 'Refuerzo')];
    return { cancha: c, mios: [...t.equipo, septimo], suyos, formaciones: [FORMACION_7, FORMACION_7], rivalConJugadores: { ...rival, jugadores: suyos } };
}

/** Chips para elegir la cancha (solo en el gacha; se recuerda en el teléfono). */
function pintarCanchas() {
    const c = canchaPartido();
    $('canchas-gacha').hidden = !c;
    if (!c) return;
    morfar($('canchas'), Object.values(CANCHAS).map(k =>
        `<button class="chip cancha-${k.id} ${k.id === c.id ? 'on' : ''}" data-cancha="${k.id}" title="${k.detalle}"><i class="fa-solid fa-square"></i> ${k.nombre} <small>${k.detalle}</small></button>`).join(''));
    const t = estado.torneo;
    $('cancha-nota').textContent = c.jugadores === 7
        ? `Juegan 7: ${t.gacha.septimo ? `${t.gacha.septimo.nombre} (de tu banca)` : 'un refuerzo (no tienes banca)'} entra con tu equipo; formación 2-2-2.`
        : '';
}
$('canchas').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cancha]');
    if (!b) return;
    estado.cancha = b.dataset.cancha;
    escribirLocal('copaGachaCancha', estado.cancha);
    sonar('boton');
    pintarCanchas();
});

/** Chips para elegir la formación de tu equipo (se recuerda en el teléfono). */
function pintarFormaciones(deRival) {
    estado.formacion = estado.formacion || leerLocal('copaCanteraFormacion') || '2-1-2';
    morfar($('formaciones'), Object.keys(FORMACIONES).map(f =>
        `<button class="chip ${f === estado.formacion ? 'on' : ''}" data-formacion="${f}">${f} <small>${NOMBRES_FORMACION[f]}</small></button>`).join(''));
    $('formacion-rival').textContent = deRival ? `El rival juega ${deRival} (${NOMBRES_FORMACION[deRival]})` : '';
}
$('formaciones').addEventListener('click', (e) => {
    const b = e.target.closest('[data-formacion]');
    if (!b) return;
    estado.formacion = b.dataset.formacion;
    if (estado.torneo?.gacha) estado.torneo.gacha.alFormacion(estado.formacion);
    else escribirLocal('copaCanteraFormacion', estado.formacion);
    sonar('boton');
    document.querySelectorAll('[data-formacion]').forEach(o => o.classList.toggle('on', o === b));
});

$('btn-jugar-partido').addEventListener('click', async () => {
    activarSonido();
    sonar('boton');
    await pantallaCompletaHorizontal();
    jugarPartido();
});

$('btn-abandonar-previa').addEventListener('click', () => terminarTorneo(false, true));

/**
 * Juego gacha: «Simular resultado». La máquina juega el partido entero por los dos equipos, sin dibujarlo,
 * con las mismas reglas (habilidades, estadísticas, poderes y, en la historia, el poder del equipo); en
 * 1 segundo sale el resultado y sigue igual que un partido jugado (premios, resultado y siguiente ronda).
 */
$('btn-simular-partido').addEventListener('click', () => {
    const t = estado.torneo;
    if (!t?.gacha || t.gacha.duelo) return;
    activarSonido();
    sonar('boton');
    const btn = $('btn-simular-partido');
    btn.disabled = true;
    $('btn-jugar-partido').disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Simulando…';
    const rival = t.rivales[t.nivel - 1];
    const semilla = semillaPartido(t);
    const inicio = performance.now();
    estado.resumenPartido = nuevoResumen();
    // Un cuadro para que se vea «Simulando…» antes del cálculo
    setTimeout(() => {
        let partido, penales = null;
        const k = equiposCancha(t, rival);
        if (t.gacha.unico) {
            partido = simularTurnos({
                mios: k.mios, rivales: k.suyos, formacion: k.formaciones[0], formacionRival: k.formaciones[1] || '2-1-2', semilla,
                energiaInicial: t.gacha.energiaInicial, nivelCuenta: t.gacha.nivelCuenta, nivel: t.nivel, ventaja: rival.ventaja || [1, 1], ...(t.gacha.opciones || {}),
            });
        } else {
            partido = simularTiempoReal({
                miEquipo: k.mios, rival: k.rivalConJugadores, nivel: t.nivel, semilla, duracion: DURACION_PRUEBA, clima: climaDe(semilla),
                formaciones: k.formaciones.filter(Boolean), gacha: null, cancha: k.cancha?.medidas || null,
            }, (e, p) => registrarEvento(estado.resumenPartido, e, p));
            usarCancha(CANCHA_NORMAL);
            if (partido.resultado.empate) penales = simularPenales(partido.rnd, k.mios, k.suyos);
        }
        guardarTorneo(t, t.nivel, { tiempo: 999, goles: partido.goles });
        setTimeout(() => {
            $('btn-jugar-partido').disabled = false;
            cerrarPartido(partido, penales === null ? false : penales);
        }, Math.max(0, ESPERA_SIMULACION - (performance.now() - inicio)));
    }, 30);
});

async function pantallaCompletaHorizontal() {
    await pantallaCompleta();
    try { await screen.orientation?.lock?.('landscape'); } catch { /* iPhone y navegadores sin bloqueo: se pide girar el teléfono */ }
}

/** Al salir del partido se suelta la orientación, pero se queda en pantalla completa. */
function salirPantallaCompleta() {
    if (document.body.classList.contains('gacha-horizontal')) return;   // el gacha se queda acostado
    try { screen.orientation?.unlock?.(); } catch { /* nada */ }
}

// ---------------------------------------------------------------- Partido

/** Semilla del partido actual del torneo (de ella salen el azar y el clima). */
const semillaPartido = (t) => t.semilla + t.nivel * 7919;
/** Letrero del clima: ícono, nombre y qué cambia. */
const textoClima = (clima) => { const c = datosClima(clima); return `<i class="fa-solid ${c.icono}"></i> ${c.nombre} <span class="nota">· ${c.detalle}</span>`; };

let avance = null;
function jugarPartido() {
    const t = estado.torneo;
    const rival = t.rivales[t.nivel - 1];
    // Juego gacha: historia, torre y reto (partido único) van por turnos en la cancha completa
    // (gacha/vistaTurnos.js). La Copa del gacha se juega igual que el torneo actual, con tu equipo del gacha.
    if (t.gacha?.unico && !t.gacha.duelo) return jugarTurnosGacha(t, rival);
    ir('partido');
    estado.resumenPartido = nuevoResumen();
    const k = equiposCancha(t, rival);   // Copa del gacha: cancha azul (7), verde o roja
    estado.partida = iniciarPartida({
        controles, miEquipo: k.mios, rival: k.rivalConJugadores, nivel: t.nivel, semilla: semillaPartido(t), duracion: DURACION_PRUEBA,
        clima: climaDe(semillaPartido(t)), gacha: null, cancha: k.cancha?.medidas || null, pasto: k.cancha?.pasto || null,
        futbolistas: !!t.gacha,   // Copa y duelo del gacha: se dibujan los futbolistas de los avatares
        nombreRival: rival.nombre, uniformes: uniformesContra(t.nivel), estiloBalon: balonMio(),
        formaciones: k.formaciones.filter(Boolean),
        alEvento: (e, partido) => registrarEvento(estado.resumenPartido, e, partido),
        alTerminar: (partido) => {
            clearInterval(avance);
            estado.partida = null;
            if (!t.gacha) guardarEnHistorial(partido);
            guardarTorneo(t, t.nivel, { tiempo: 999, goles: partido.goles });   // en penales también cuenta
            if (partido.resultado.empate) iniciarPenales(partido);
            else cerrarPartido(partido, false);
        },
    });
    // Cada 2 s se guarda cómo va: si se cierra después del primer minuto, cuenta como derrota
    clearInterval(avance);
    const guardarAvance = () => { const p = estado.partida?.partido; if (p) guardarTorneo(t, t.nivel, { tiempo: p.tiempo, goles: p.goles }); };
    guardarAvance();
    avance = setInterval(guardarAvance, 2000);
}

/**
 * Partido del gacha por turnos: la misma pantalla, gráficos y botones del partido de siempre (con la
 * cancha completa); al terminar sigue el mismo camino del torneo (premios y resultado).
 */
function jugarTurnosGacha(t, rival) {
    ir('partido');
    estado.resumenPartido = nuevoResumen();
    const semilla = semillaPartido(t);
    const k = equiposCancha(t, rival);   // cancha azul (7), verde o roja
    estado.partida = iniciarPartidoTurnos({
        esc, mios: k.mios, rival: k.rivalConJugadores, formacion: k.formaciones[0], formacionRival: k.formaciones[1] || '2-1-2', semilla,
        cancha: k.cancha?.medidas || null, pasto: k.cancha?.pasto || null,
        energiaInicial: t.gacha.energiaInicial, nivelCuenta: t.gacha.nivelCuenta, nivel: t.nivel,
        uniformes: uniformesContra(t.nivel), estiloBalon: balonMio(), clima: climaDe(semilla),
        ventaja: rival.ventaja || [1, 1],   // modo historia: ventaja por poder (historia.js → ventajaPoder)
        ...(t.gacha.opciones || {}),         // Gira de leyendas: { mods, posesiones }
        alTerminar: (partido) => {
            estado.partida = null;
            guardarTorneo(t, t.nivel, { tiempo: 999, goles: partido.goles });
            cerrarPartido(partido, false);
        },
    });
}

function pausar(desdeRed = false) {
    if (!estado.partida || estado.partida.terminado) return;
    if (estado.partida.pausado && !$('modal-pausa').hidden) return;
    if (estado.red?.enPartido && !desdeRed) estado.red.con.enviar({ tipo: 'pausa' });
    estado.partida.pausar();
    textosAjustes();
    $('btn-abandonar').querySelector('span').textContent = estado.practica ? 'Terminar práctica' : estado.reto ? 'Salir del reto' : estado.dos || estado.red?.enPartido ? 'Terminar partido' : 'Abandonar torneo';
    $('modal-pausa').hidden = false;
}

$('btn-pausa').addEventListener('click', () => pausar());
function reanudar(desdeRed = false) {
    $('modal-pausa').hidden = true;
    if (estado.red?.enPartido && !desdeRed) estado.red.con.enviar({ tipo: 'seguir' });
    estado.partida?.reanudar();
}
$('btn-reanudar').addEventListener('click', () => reanudar());
/**
 * Ajustes: los mismos botones en el menú de pausa (btn-*) y en Perfil y ajustes del gacha (btn-ajuste-*).
 * Un solo lugar pone los textos de los dos juegos de botones.
 */
const NOMBRES_GRAFICOS = { auto: 'automáticos', alta: 'altos', baja: 'ligeros' };
function textosAjustes() {
    const poner = (nombre, texto) => {
        for (const id of [`btn-${nombre}`, `btn-ajuste-${nombre}`]) { const s = $(id)?.querySelector('span'); if (s) s.textContent = texto; }
    };
    poner('sonido', estaSilenciado() ? 'Activar sonido' : 'Silenciar');
    poner('voz', vozActiva() ? 'Quitar voz del narrador' : 'Voz del narrador');
    poner('graficos', `Gráficos: ${NOMBRES_GRAFICOS[configGraficos()]}`);
    poner('musica', musicaActiva() ? 'Quitar música y público' : 'Música y público');
    poner('camara', `Cámara: ${NOMBRES_CAMARA[configCamara()]}`);
    $('btn-ajuste-sonido')?.classList.toggle('apagado', estaSilenciado());
    $('btn-ajuste-voz')?.classList.toggle('apagado', !vozActiva());
    $('btn-ajuste-musica')?.classList.toggle('apagado', !musicaActiva());
    textoVista();
}
const AJUSTES = {
    sonido: () => alternarSilencio(),
    voz: () => alternarVoz(),
    // Primero se cambia (fuera del partido estado.partida es null y ?. no evaluaría el argumento)
    graficos: () => { const g = siguienteGraficos(); estado.partida?.calidad(g); },
    camara: () => { const c = siguienteCamara(); estado.partida?.camara(c); },
    vista: () => { siguienteVista(); estado.partida?.vista(); },
    musica: () => {
        const on = alternarMusica();
        $('btn-musica-inicio').classList.toggle('apagado', !on);
        if (on && !estado.partida) { activarSonido(); iniciarMusica(); }
    },
};
for (const [nombre, fn] of Object.entries(AJUSTES)) {
    for (const id of [`btn-${nombre}`, `btn-ajuste-${nombre}`]) $(id)?.addEventListener('click', () => { fn(); textosAjustes(); });
}
/** Texto del botón Vista: la elegida y, si no se puede ver en 3D, por qué. */
function textoVista() {
    const visible = soportaWebGL();
    const elegida = configVista();
    const real = estado.partida?.vistaActual;
    const extra = elegida === 'tresd' && real === 'clasica' ? ' (cargando…)' : '';
    for (const id of ['btn-vista', 'btn-ajuste-vista']) {
        const b = $(id);
        if (!b) continue;
        b.hidden = !visible;
        if (visible) b.querySelector('span').textContent = `Vista: ${NOMBRES_VISTA[elegida]}${extra}`;
    }
}
// La librería 3D se baja desde que se abre el juego, para que esté lista al primer partido
if (configVista() === 'tresd') cargarTres();
textosAjustes();
$('btn-abandonar').addEventListener('click', () => {
    $('modal-pausa').hidden = true;
    if (estado.practica) return terminarPractica();
    if (estado.reto) return terminarReto(null);
    if (estado.dos) return terminarDos(null);
    if (estado.red?.enPartido) { estado.red.con.enviar({ tipo: 'salir' }); return terminarRed(null, 'Terminaste el partido.'); }
    clearInterval(avance);
    estado.partida?.detener();
    estado.partida = null;
    terminarTorneo(false, true);
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pausar(); });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' || e.key === 'p') pausar(); });
// En vertical el partido se pausa solo
matchMedia('(orientation: portrait)').addEventListener('change', (e) => { if (e.matches) pausar(); });

// ---------------------------------------------------------------- Penales

function iniciarPenales(partido) {
    // Los penales siempre con la portería normal (también después de un partido del gacha)
    usarCancha(CANCHA_NORMAL);
    const t = estado.torneo;
    const rival = t.rivales[t.nivel - 1];
    ir('penales');
    document.body.classList.add('horizontal');
    const instruccion = $('penal-instruccion');
    // Con menos de 6 (arena de 4, duelo 1 vs 1) los tiradores dan la vuelta
    const tirador = (lado, ronda) => { const l = lado === 'mio' ? t.equipo : rival.jugadores; return l[1 + (ronda % Math.min(5, Math.max(1, l.length - 1)))]; };
    estado.penales = jugarTanda({
        canvas: $('canvas-penal'), rnd: partido.rnd,
        tiradores: tirador,
        porteros: { mio: t.equipo[0], suyo: rival.jugadores[0] },
        reflejos: { mio: dificultadDe(0).reflejos, suyo: dificultadDe(t.nivel).reflejos },
        uniformes: uniformesContra(t.nivel),
        // Vista 3D si el jugador la eligió y ya cargó la librería (si no, la de frente en 2D)
        tres: vistaQueSeUsa(configVista(), !!tresCargado()) === 'tresd' ? tresCargado() : null,
        clima: partido.clima, calidad: configGraficos() === 'baja' ? 'baja' : 'alta', gacha: !!t.gacha,
        alTirar: (tira, r) => {
            const marcador = partido.puntos;
            if (tira) anotar(marcador, r === 'gol' ? 'penalGol' : 'penalFallado');
            else if (r === 'atajado') anotar(marcador, 'penalParado');
        },
        alCambio: (tanda, ronda) => {
            const [gm, gs] = marcadorTanda(tanda);
            $('tanda-marcador').textContent = `${gm} – ${gs}`;
            const bolitas = (lista) => Array.from({ length: Math.max(5, lista.length) }, (_, i) =>
                `<span class="${lista[i] === undefined ? '' : lista[i] === 'gol' ? 'gol' : 'fallo'}"></span>`).join('');
            $('tanda-mia').innerHTML = bolitas(tanda.mios);
            $('tanda-suya').innerHTML = bolitas(tanda.suyos);
            if (tanda.terminado) { instruccion.textContent = ''; return; }
            const tira = turno(tanda) === 'mio';
            instruccion.innerHTML = tira
                ? `Tira <b>${esc(tirador('mio', ronda).nombre)}</b>: toca donde quieres tirar, mantén para cargar y suelta`
                : `Tira <b>${esc(tirador('suyo', ronda).nombre)}</b>: toca hacia dónde se lanza tu portero`;
        },
        alTerminar: (gano) => { estado.penales = null; setTimeout(() => cerrarPartido(partido, gano), 400); },
    });
}

// ---------------------------------------------------------------- Resultado

function cerrarPartido(partido, ganoPenales) {
    const t = estado.torneo;
    const [gf, gc] = partido.goles;
    const p = puntuarPartido(partido.puntos, { golesFavor: gf, golesContra: gc, ganoPenales }, t.nivel);
    p.marcador = `${gf}-${gc}`;
    t.partidos.push(p);
    if (t.gacha) {
        // Juego gacha: nada va a Firestore ni toca el torneo guardado; XP y monedas se guardan en la cuenta
        p.premiosGacha = t.gacha.alPartido({
            gano: p.gano, nivel: t.nivel, golesFavor: gf, golesContra: gc, golesPor: partido.golesPor || {},
            campeon: !t.gacha.unico && p.gano && t.nivel === NIVELES, jugadas: partido.gacha?.usadas?.[0] || 0, copa: !t.gacha.unico,
            pulso: partido.gacha?.pulso || null,   // tiros perfectos, atajadas adivinadas y planes leídos
            lesionados: (partido.gacha?.lesiones || []).filter(l => l.eq === 0).map(l => l.id),
        });
        // Copa del gacha: guarda por dónde va para poder reanudarla si se cierra a la mitad
        if (!t.gacha.unico) t.gacha.alAvance?.({ semilla: t.semilla, siguiente: p.gano && t.nivel < NIVELES ? t.nivel + 1 : null, partidos: t.partidos.map(({ premiosGacha, ...x }) => x) });
    } else {
        // Los goles se juntan y se mandan a Firestore al terminar el torneo; el torneo se guarda para seguir
        juntarGoles(partido.golesPor);
        if (p.gano && t.nivel < NIVELES) guardarTorneo(t, t.nivel + 1); else borrarTorneo();
        setTimeout(() => revisarLogros(estado.resumenPartido, { golesFavor: gf, golesContra: gc, ganoPenales }), 900);
    }
    const rival = t.rivales[t.nivel - 1];
    salirPantallaCompleta();
    if (p.gano && t.nivel === NIVELES && !t.gacha?.unico) {
        // Ganó la final: primero la celebración, luego sus puntos
        const texto = `Tú ${gf} – ${gc} Leyendas${gf === gc ? ' (penales)' : ''}`;
        mostrarAnimacion('campeon', () => pintarCampeon(texto), 7000, () => mostrarResultado(p, partido, ganoPenales));
        return;
    }
    mostrarResultado(p, partido, ganoPenales);
}

function mostrarResultado(p, partido, ganoPenales) {
    const t = estado.torneo;
    const [gf, gc] = partido.goles;
    const rival = t.rivales[t.nivel - 1];
    ir('resultado');
    sonar(p.gano ? 'victoria' : 'derrota');
    $('res-nivel').textContent = t.gacha?.unico ? `${t.gacha.titulo} · ${rival.nombre}` : `Partido ${t.nivel} de ${NIVELES} · ${rival.nombre}`;
    const titulo = $('res-titulo');
    titulo.textContent = p.gano ? (ganoPenales ? '¡Ganaste en penales!' : '¡Ganaste!') : (ganoPenales === false && gf === gc ? 'Perdiste en penales' : 'Perdiste');
    titulo.className = p.gano ? 'gano' : 'perdio';
    $('res-marcador').textContent = `Tú ${gf} – ${gc} ${rival.nombre}`;
    $('res-desglose').innerHTML = p.lineas.map(l => {
        const bono = l.clave === 'multiplicador';
        const veces = bono ? `×${l.veces}` : l.veces > 1 ? `×${l.veces}` : '';
        return `<li class="${bono ? 'bono' : ''}"><span>${ETIQUETAS[l.clave]} <span class="veces">${veces}</span></span><b class="${l.puntos < 0 ? 'neg' : ''}">${l.puntos > 0 ? '+' : ''}${fmt(l.puntos)}</b></li>`;
    }).join('') || '<li><span>Sin acciones con puntos</span><b>0</b></li>';
    $('res-total').textContent = fmt(p.total);
    $('res-acumulado').textContent = fmt(totalTorneo(t.partidos, false));
    pintarResumenPartido($('res-resumen'), partido, ['Tú', rival.nombre], !!partido.turnos);
    $('res-gacha').hidden = !p.premiosGacha;
    $('res-gacha').innerHTML = p.premiosGacha || '';
    const sigue = p.gano && t.nivel < NIVELES && !t.gacha?.unico;
    const btn = $('btn-continuar');
    btn.innerHTML = sigue
        ? `Siguiente: ${esc(t.rivales[t.nivel].nombre)} <i class="fa-solid fa-arrow-right"></i>`
        : t.gacha?.unico ? 'Continuar <i class="fa-solid fa-arrow-right"></i>' : 'Ver puntuación final <i class="fa-solid fa-flag-checkered"></i>';
    btn.onclick = () => {
        btn.onclick = null;   // un doble toque terminaría dos veces y mandaría a la pantalla de inicio
        sonar('boton');
        if (sigue) { t.nivel++; antesDelPartido(); } else terminarTorneo(t.gacha?.unico ? p.gano : p.gano && t.nivel === NIVELES);
    };
}

// ---------------------------------------------------------------- Resumen del partido

/**
 * Jugador del partido, estadísticas de los dos equipos (barras) y mapa de tiros, en `caja`.
 * `nombres` = [tu equipo, el rival]. El invitado en línea no tiene el registro ni el mapa (solo
 * le llegan las fotos), así que con `soloMarcador` se esconde.
 */
function pintarResumenPartido(caja, partido, nombres, soloMarcador = false) {
    if (!caja) return;
    if (!partido || soloMarcador) { caja.hidden = true; caja.innerHTML = ''; return; }
    caja.hidden = false;
    const mvp = jugadorDelPartido(partido);
    const filas = estadisticasPartido(partido);
    const mvpHtml = mvp ? `<div class="mvp ${mvp.eq === 0 ? 'mio' : 'suyo'}"><i class="fa-solid fa-star"></i><div><small>Jugador del partido</small>
        <b>${esc(mvp.nombre)}</b><span>${esc(nombres[mvp.eq])}${mvp.detalle ? ` · ${esc(mvp.detalle)}` : ''}</span></div></div>` : '';
    const stats = filas.map(f => {
        const total = f.valores[0] + f.valores[1];
        const ancho = total > 0 ? Math.round(f.valores[0] / total * 100) : 50;
        return `<li><span class="v">${f.textos[0]}</span><span class="n">${f.nombre}<i class="linea-stat" style="--p:${ancho}%"></i></span><span class="v">${f.textos[1]}</span></li>`;
    }).join('');
    const mios = conteoTiros(partido.mapaTiros, 0);
    const leyenda = Object.entries(RESULTADOS_TIRO).filter(([k]) => mios[k] > 0)
        .map(([k, r]) => `<span><i style="--c:${r.color}"></i>${r.nombre} ${mios[k]}</span>`).join('') || '<span>Sin tiros</span>';
    caja.innerHTML = `${mvpHtml}
        <div class="stats-equipos"><div class="stats-nombres"><b class="mio">${esc(nombres[0])}</b><b class="suyo">${esc(nombres[1])}</b></div><ul>${stats}</ul></div>
        <div class="mapa-tiros"><small>Tus tiros</small><canvas width="480" height="300" aria-label="Mapa de tus tiros"></canvas><div class="leyenda">${leyenda}</div></div>`;
    dibujarMapaTiros(caja.querySelector('canvas'), partido.mapaTiros || [], 0);
}

/** Media cancha de ataque vista desde arriba con un punto por cada tiro del equipo `eq` (color = cómo terminó). */
function dibujarMapaTiros(canvas, mapa, eq) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height, m = 14;
    const largo = LARGO_CANCHA / 2;   // solo la mitad rival
    const sx = (w - m * 2) / ANCHO_CANCHA, sy = (h - m * 2) / largo;
    // eq 0 ataca hacia y = 0: arriba en el mapa; eq 1, hacia y = LARGO (se voltea)
    const aMapa = (x, y) => ({ x: m + x * sx, y: m + (eq === 0 ? y : LARGO_CANCHA - y) * sy });
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#1f7a2f'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 6; i += 2) { ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.fillRect(m, m + i * (h - 2 * m) / 6, w - 2 * m, (h - 2 * m) / 6); }
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2;
    ctx.strokeRect(m, m, w - 2 * m, h - 2 * m);
    const c = aMapa(ANCHO_CANCHA / 2, 0);
    ctx.beginPath(); ctx.ellipse(c.x, c.y, RADIO_AREA * sx, RADIO_AREA * sy, 0, 0, Math.PI); ctx.stroke();
    const medio = aMapa(ANCHO_CANCHA / 2, largo);
    ctx.beginPath(); ctx.ellipse(medio.x, medio.y, 4 * sx, 4 * sy, 0, Math.PI, Math.PI * 2); ctx.stroke();
    const p1 = aMapa(POSTE_IZQ, 0), p2 = aMapa(POSTE_DER, 0);
    ctx.lineWidth = 5; ctx.strokeStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(p1.x, m - 2); ctx.lineTo(p2.x, m - 2); ctx.stroke();
    for (const t of mapa) {
        if (t.eq !== eq) continue;
        const ya = eq === 0 ? t.y : LARGO_CANCHA - t.y;
        const p = aMapa(t.x, Math.min(largo, ya));
        const color = (RESULTADOS_TIRO[t.r] || RESULTADOS_TIRO.fuera).color;
        ctx.globalAlpha = 0.35; ctx.strokeStyle = color; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(c.x + (t.x - ANCHO_CANCHA / 2) * sx * 0.2, m); ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = color; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, t.r === 'gol' ? 9 : 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        if (t.r === 'gol') { ctx.fillStyle = '#fff'; ctx.font = '900 10px Saira, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('G', p.x, p.y + 0.5); }
    }
}

// ---------------------------------------------------------------- Fin del torneo y top 10

async function terminarTorneo(campeon, abandono = false) {
    const t = estado.torneo;
    if (!t) return ir('inicio');
    salirPantallaCompleta();
    if (t.gacha) {
        clearInterval(avance);
        estado.torneo = null;
        estado.formacion = null;   // el torneo vuelve a usar la formación que tenía guardada
        return t.gacha.alTerminar({ campeon, abandono });
    }
    const ganados = t.partidos.filter(p => p.gano).length;
    const marcadores = t.partidos.map(p => p.marcador);
    const golesTorneo = golesDeMarcadores(marcadores);
    // Tope igual al de las reglas de Firestore (5,000 por gol + 15,000 por partido)
    const total = Math.min(totalTorneo(t.partidos, campeon), puntosMaximos(golesTorneo, ganados, campeon));
    clearInterval(avance);
    ir('fin');
    if (!t.cerrado) {
        sumarPuntosTotales(total);
        mandarGoles();
        if (campeon) revisarLogros(null, null, { campeon: true, mediaEquipo: mediaEquipo(t.equipo) });
    }
    $('fin-icono').className = `trofeo ${campeon ? '' : 'eliminado'}`;
    $('fin-icono').innerHTML = campeon ? '<i class="fa-solid fa-trophy"></i>' : '<i class="fa-solid fa-futbol"></i>';
    $('fin-titulo').textContent = campeon ? '¡Campeón de la Copa!' : abandono ? 'Torneo abandonado' : 'Fin del torneo';
    $('fin-detalle').textContent = campeon
        ? `Venciste a las Leyendas. Bono de campeón: +${fmt(FINAL.campeon)}.`
        : `Ganaste ${ganados} de ${NIVELES} partidos.`;
    $('fin-puntos').textContent = fmt(total);
    $('form-nombre').hidden = true;
    $('fin-aviso').textContent = 'Revisando las mejores puntuaciones…';
    $('fin-top').innerHTML = '';
    estado.torneo = { ...t, cerrado: true };
    borrarTorneo();
    $('btn-compartir').hidden = !t.partidos.length;
    $('btn-compartir').onclick = async () => {
        sonar('boton');
        const b = $('btn-compartir');
        b.disabled = true;
        const r = await compartirResultado({
            campeon, ronda: hastaDonde(t, RONDAS, campeon), puntos: total, partidos: resumenTorneo(t, RONDAS),
            equipo: t.equipo.map(j => corto(j.nombre)).join(' · '),
        }, `${location.origin}/juego`);
        b.disabled = false;
        if (r === 'descargado') $('fin-aviso').textContent = 'Imagen descargada y texto copiado: pégalo donde quieras.';
    };

    try {
        estado.top = await cargarTop();
        $('fin-aviso').textContent = '';
    } catch (e) {
        console.error(e);
        $('fin-aviso').textContent = 'No se pudo revisar el top 10 (sin conexión).';
        return;
    }
    pintarListaTop($('fin-top'), estado.top);
    const lugar = lugarEnTop(total, estado.top);
    if (!abandono && entraEnTop(total, estado.top)) {
        $('fin-lugar').textContent = `¡Entras en el lugar ${lugar} de los mejores 10! Escribe tu nombre:`;
        $('form-nombre').hidden = false;
        try { $('input-nombre').value = localStorage.getItem('copaCanteraNombre') || ''; } catch { /* nada */ }
        $('form-nombre').onsubmit = async (e) => {
            e.preventDefault();
            const nombre = limpiarNombreJugador($('input-nombre').value);
            if (!nombre) return;
            $('btn-guardar').disabled = true;
            try {
                localStorage.setItem('copaCanteraNombre', nombre);
            } catch { /* nada */ }
            try {
                const equipo = t.equipo.map(j => corto(j.nombre)).join(' · ').slice(0, 200);
                await guardarPuntuacion({ nombre, puntos: total, ganados, campeon, equipo, marcadores, goles: golesTorneo });
                $('form-nombre').hidden = true;
                $('fin-aviso').textContent = '¡Guardado!';
                estado.top = await cargarTop();
                pintarListaTop($('fin-top'), estado.top, { nombre, puntos: total });
            } catch (err) {
                console.error(err);
                $('fin-aviso').textContent = 'No se pudo guardar. Revisa tu conexión e inténtalo otra vez.';
            } finally {
                $('btn-guardar').disabled = false;
            }
        };
    }
}

function pintarListaTop(ol, top, mio = null) {
    let marcado = false;
    ol.innerHTML = top.map(r => {
        const tuyo = !marcado && mio && r.nombre === mio.nombre && r.puntos === mio.puntos;
        if (tuyo) marcado = true;
        const detalle = r.ganados === undefined ? esc(r.equipo || '') : `${r.campeon ? '<i class="fa-solid fa-trophy"></i> Campeón · ' : `${r.ganados} ganados · `}${esc(r.equipo || '')}`;
        return `<li class="${tuyo ? 'tuyo' : ''}"><span class="t-nombre">${esc(r.nombre)}</span><span class="t-puntos">${fmt(r.puntos)}</span><span class="t-detalle">${detalle}</span></li>`;
    }).join('') || '<p class="estado">Todavía nadie entra al top. ¡Sé el primero!</p>';
}

let vistaTop = 'puntos';
document.querySelectorAll('[data-top]').forEach(b => b.addEventListener('click', () => {
    vistaTop = b.dataset.top;
    document.querySelectorAll('[data-top]').forEach(o => o.classList.toggle('on', o === b));
    sonar('boton');
    pintarTop();
}));

/** Los 10 jugadores reales con más goles en la Copa. */
async function pintarGoleadores() {
    $('top-estado').textContent = 'Cargando…';
    estado.goleadores = { ...estado.goleadores, ...(await cargarGoleadores()) };
    const porId = new Map(estado.jugadores.map(j => [j.id, j]));
    const lista = Object.entries(estado.goleadores).filter(([id, n]) => n > 0 && porId.has(id))
        .sort((a, b) => b[1] - a[1]).slice(0, 10);
    $('top-estado').textContent = '';
    $('top-lista').innerHTML = lista.map(([id, n]) => {
        const j = porId.get(id);
        return `<li><span class="t-nombre">${esc(j.nombre)}</span><span class="t-puntos">${fmt(n)} <small>goles</small></span><span class="t-detalle">Media ${j.media} · ${j.registros.goles} goles reales</span></li>`;
    }).join('') || '<p class="estado">Todavía nadie anota en la Copa. ¡Juega y mete el primero!</p>';
}

async function pintarTop() {
    if (vistaTop === 'goleadores') return pintarGoleadores();
    $('top-estado').textContent = 'Cargando…';
    try {
        estado.top = await cargarTop();
        $('top-estado').textContent = '';
        pintarListaTop($('top-lista'), estado.top);
    } catch (e) {
        console.error(e);
        $('top-estado').textContent = 'No se pudo cargar el top 10. Revisa tu conexión.';
    }
}

// ---------------------------------------------------------------- Ayuda

function pintarAyuda() {
    const efectos = {
        fuego: 'muy rápido y con fuego; al portero le cuesta más.',
        chanfle: 'sale abierto y se cierra hacia la portería.',
        rayo: 'cambia de dirección en zigzag y electrocuta a quien toca (también al portero que lo pare): no se mueve de 1 a 5 segundos, al azar.',
        fantasma: 'se vuelve casi invisible a medio camino.',
        canon: 'el más fuerte; si el portero lo para, lo tumba.',
        hielo: 'congela a los rivales cerca de la línea del tiro y a quien lo tape (también al portero), de 1 a 5 segundos al azar.',
        gigante: 'el balón se hace enorme: tumba a los que toca y al portero le cuesta más pararlo.',
    };
    $('lista-poderes').innerHTML = Object.entries(PODERES).map(([k, p]) =>
        `<li style="--c:${p.color}"><i class="fa-solid ${p.icono}"></i><b>${p.nombre}:</b> ${efectos[k]}</li>`).join('');
    const efectosDefensa = {
        guante: 'tu portero se hace gigante 6 segundos y ataja casi todo.',
        iman: 'durante 2.5 segundos jala hacia ti el balón suelto y se lo arranca al rival que esté cerca.',
        viento: 'una ráfaga tumba a los rivales que tienes alrededor y les quita el balón.',
        lodo: 'deja un charco de lodo 6 segundos: los rivales que lo pisan van muy lento.',
        lento: 'los rivales se mueven en cámara lenta 3.5 segundos (y su tiro en camino se frena).',
    };
    $('lista-poderes-defensa').innerHTML = Object.entries(PODERES_DEFENSA).map(([k, p]) =>
        `<li style="--c:${p.color}"><i class="fa-solid ${p.icono}"></i><b>${p.nombre}:</b> ${efectosDefensa[k]}</li>`).join('');
    $('espera-defensa').textContent = ENFRIAMIENTO_DEFENSA;
    const efectosSuper = {
        barrida: 'una barrida enorme que tumba a todos los rivales del camino y se queda con el balón, sin falta.',
        turbo: '4 segundos corriendo muchísimo más rápido sin cansarte.',
        tornado: 'giras como remolino: avientas a los rivales cercanos y nadie te quita el balón.',
        teletransporte: 'con el balón apareces 8 metros más cerca de la portería rival; sin él, junto al rival que lo trae… y se lo quitas.',
        muralla: 'un muro de ladrillos frente a tu portería 6 segundos: rechaza los tiros rasos.',
        terremoto: 'tiembla la cancha: todos los rivales se caen y sueltan el balón.',
        meteoro: 'con el balón, un tiro que sube al cielo y cae en la portería (casi nadie lo para); sin él, le cae un meteoro al rival que lo trae.',
        humo: 'una nube de humo 5 segundos: los rivales que quedan adentro van lentos, no ven el balón ni pueden meter entrada.',
        escudo: '6 segundos en una burbuja: nadie te quita el balón y no te hacen nada los poderes.',
        coloso: 'creces casi al doble 6 segundos: llegas más lejos al balón, tiras más fuerte y tus entradas casi siempre salen.',
    };
    $('lista-super').innerHTML = Object.entries(SUPER).map(([k, p]) =>
        `<li style="--c:${p.color}"><i class="fa-solid ${p.icono}"></i><b>${p.nombre}:</b> ${efectosSuper[k]}</li>`).join('');
    $('carga-super').textContent = `${Math.round(100 / CARGA_SUPER.tiempo)} s`;
    const fila = (k, v) => `<tr><td>${ETIQUETAS[k]}</td><td>${v > 0 ? '+' : ''}${fmt(v)}</td></tr>`;
    const grupos = [
        ['Ataque', ['gol', 'asistencia', 'tiroPuerta', 'tiroPoste', 'tiroFuerte', 'tiroLejano']],
        ['Pases', ['pase', 'paseAdelante', 'paseLargo', 'paseFiltrado', 'paseHueco', 'pared', 'rachaPases', 'paseCortado']],
        ['Defensa', ['intercepcion', 'robo', 'parada', 'despeje', 'falta', 'golRecibido']],
        ['Penales', ['penalGol', 'penalParado', 'penalFallado']],
    ];
    $('tabla-puntos').innerHTML = grupos.map(([t, claves]) =>
        `<tr class="titulo"><td colspan="2">${t}</td></tr>${claves.map(k => fila(k, PUNTOS[k])).join('')}`).join('')
        + `<tr class="titulo"><td colspan="2">Al terminar el partido</td></tr>`
        + `<tr><td>Victoria</td><td>+${fmt(FINAL.victoria)}</td></tr>`
        + `<tr><td>Victoria en penales</td><td>+${fmt(FINAL.victoriaPenales)}</td></tr>`
        + `<tr><td>Por gol de diferencia (máx. 5)</td><td>+${fmt(FINAL.porGolDiferencia)}</td></tr>`
        + `<tr><td>Portería en cero</td><td>+${fmt(FINAL.porteriaCero)}</td></tr>`
        + `<tr><td>Juego limpio (0 faltas / 1 falta)</td><td>+${FINAL.juegoLimpio[0]} / +${FINAL.juegoLimpio[1]}</td></tr>`
        + `<tr><td>Sin perder el balón (3+ pases, ninguno cortado)</td><td>+${fmt(FINAL.sinPerderBalon)}</td></tr>`
        + `<tr><td>Campeón (ganar los 5)</td><td>+${fmt(FINAL.campeon)}</td></tr>`;
}

// ---------------------------------------------------------------- Reto del día

/** Pantalla del reto: los dos equipos del día y su top 10 (se lee al abrir, 2 minutos en caché). */
async function pintarReto() {
    const dia = diaReto();
    const { equipo, rival } = equiposDelDia(estado.jugadores, dia);
    $('reto-dia').textContent = `Reto del ${textoDia(dia)}`;
    $('reto-dificultad').innerHTML = Array.from({ length: NIVELES }, (_, i) =>
        `<i class="fa-solid fa-brain ${i < nivelReto(dia) ? '' : 'apagada'}"></i>`).join('');
    const fila = (j, k) => `<li><span>${k === 0 ? '<i class="fa-solid fa-hand"></i> ' : ''}${esc(j.nombre)}</span><b>${k === 0 ? j.porteria : j.media}</b></li>`;
    $('reto-mio').innerHTML = equipo.map(fila).join('');
    $('reto-suyo').innerHTML = rival.jugadores.map(fila).join('');
    const mejor = leerJSON('copaCanteraRetoMejor', null);
    $('reto-mejor').textContent = mejor && mejor.dia === dia ? `Tu mejor hoy: ${fmt(mejor.puntos)} pts (${mejor.marcador.replace('-', ' – ')})` : 'Todavía no juegas el reto de hoy.';
    $('reto-resultado').hidden = true;
    $('reto-estado').textContent = 'Cargando la tabla del día…';
    try {
        const top = await cargarTopReto(dia);
        $('reto-estado').textContent = '';
        pintarListaTop($('reto-top'), top.map(r => ({ ...r, equipo: r.marcador.replace('-', ' – ') })));
    } catch (e) {
        console.error(e);
        $('reto-estado').textContent = 'No se pudo cargar la tabla del día.';
    }
}

$('btn-jugar-reto').addEventListener('click', async () => {
    activarSonido();
    sonar('boton');
    await pantallaCompletaHorizontal();
    const dia = diaReto();
    const { equipo, rival, semilla } = equiposDelDia(estado.jugadores, dia);
    const nivel = nivelReto(dia);
    estado.reto = { dia, nivel, equipo };
    estado.resumenPartido = nuevoResumen();
    ir('partido');
    estado.partida = iniciarPartida({
        controles, miEquipo: equipo, rival, nivel, semilla, duracion: DURACION_PRUEBA, clima: climaDe(semilla),
        nombreRival: rival.nombre, uniformes: uniformesContra(nivel), estiloBalon: balonMio(),
        formaciones: [estado.formacion || '2-1-2'],
        alEvento: (e, partido) => registrarEvento(estado.resumenPartido, e, partido),
        alTerminar: (partido) => terminarReto(partido),
    });
});

/** Fin del reto: puntos del partido, tu mejor del día y, si entra, guardarlo en la tabla del día. */
async function terminarReto(partido) {
    const r = estado.reto;
    estado.partida?.detener();
    estado.partida = null;
    estado.reto = null;
    salirPantallaCompleta();
    ir('reto');
    if (!partido || !r) return;
    const [gf, gc] = partido.goles;
    guardarEnHistorial(partido);
    const p = puntuarPartido(partido.puntos, { golesFavor: gf, golesContra: gc }, r.nivel);
    const marcador = `${gf}-${gc}`;
    const total = Math.max(0, Math.min(p.total, puntosMaximos(gf, 0, false)));
    juntarGoles(partido.golesPor);
    mandarGoles();
    sumarPuntosTotales(total);
    revisarLogros(estado.resumenPartido, { golesFavor: gf, golesContra: gc }, null, { reto: true });
    const mejor = leerJSON('copaCanteraRetoMejor', null);
    if (!mejor || mejor.dia !== r.dia || total > mejor.puntos) escribirLocal('copaCanteraRetoMejor', JSON.stringify({ dia: r.dia, puntos: total, marcador }));
    $('reto-resultado').hidden = false;
    $('reto-res-titulo').textContent = gf > gc ? '¡Ganaste el reto!' : gf === gc ? 'Empate' : 'Perdiste';
    $('reto-res-detalle').textContent = `Tú ${gf} – ${gc} Rival del día · ${fmt(total)} puntos`;
    pintarResumenPartido($('reto-resumen'), partido, ['Tú', 'Rival']);
    $('form-reto').hidden = true;
    try {
        const top = await cargarTopReto(r.dia);
        if (total > 0 && entraEnTop(total, top)) {
            $('form-reto').hidden = false;
            $('reto-lugar').textContent = `¡Entras en el lugar ${lugarEnTop(total, top)} de hoy! Escribe tu nombre:`;
            $('input-reto').value = leerLocal('copaCanteraNombre') || '';
            $('form-reto').onsubmit = async (e) => {
                e.preventDefault();
                const nombre = limpiarNombreJugador($('input-reto').value);
                if (!nombre) return;
                $('btn-guardar-reto').disabled = true;
                escribirLocal('copaCanteraNombre', nombre);
                try {
                    await guardarReto({ nombre, puntos: total, goles: gf, marcador, dia: r.dia });
                    $('form-reto').hidden = true;
                    pintarReto();
                    $('reto-resultado').hidden = false;
                } catch (err) {
                    console.error(err);
                    $('reto-lugar').textContent = 'No se pudo guardar. Revisa tu conexión e inténtalo otra vez.';
                } finally {
                    $('btn-guardar-reto').disabled = false;
                }
            };
        }
    } catch { /* sin conexión: solo queda tu mejor del día */ }
}

// ---------------------------------------------------------------- Logros

function pintarLogros() {
    const tenidos = leerJSON(CLAVE_LOGROS, {});
    $('logros-cuenta').textContent = `${Object.keys(tenidos).length} de ${LOGROS.length}`;
    $('lista-logros').innerHTML = LOGROS.map(l => `<li class="${tenidos[l.id] ? 'ganado' : ''}">
        <i class="fa-solid ${l.icono}"></i><div><b>${esc(l.nombre)}</b><small>${esc(l.texto)}</small></div>
        <span>${tenidos[l.id] ? '<i class="fa-solid fa-check"></i>' : '<i class="fa-solid fa-lock"></i>'}</span></li>`).join('');
}

// ---------------------------------------------------------------- Estadísticas
// De la Copa (de todos): goleadores y más elegidos, con lo que el juego ya leyó al abrir. Del teléfono:
// goleadores, asistencias, faltistas, porteros, robos y tus más elegidos (historial.js).

const VISTAS_ESTADISTICAS = {
    copa: { titulo: 'Goleadores de la Copa', de: 'todos', unidad: 'goles' },
    elegidos: { titulo: 'Más elegidos', de: 'todos', unidad: 'veces' },
    goles: { titulo: 'Goleadores', campo: 'goles', unidad: 'goles' },
    asistencias: { titulo: 'Asistencias', campo: 'asistencias', unidad: 'asist.' },
    faltistas: { titulo: 'Más faltistas', campo: 'faltistas', unidad: 'pts' },
    atajadas: { titulo: 'Atajadas', campo: 'atajadas', unidad: 'atajadas' },
    robos: { titulo: 'Robos', campo: 'robos', unidad: 'robos' },
    supers: { titulo: 'Súper usados', campo: 'supers', unidad: 'súper' },
    misElegidos: { titulo: 'Tus más elegidos', campo: 'elegido', unidad: 'veces' },
};
let vistaEstadisticas = 'copa';

function pintarEstadisticas() {
    const h = historial();
    const v = VISTAS_ESTADISTICAS[vistaEstadisticas];
    document.querySelectorAll('[data-estad]').forEach(b => b.classList.toggle('on', b.dataset.estad === vistaEstadisticas));
    $('estad-resumen').innerHTML = h.partidos
        ? `<b>${fmt(h.partidos)}</b> partidos en este teléfono · <b>${h.ganados}</b> G · <b>${h.empatados}</b> E · <b>${h.perdidos}</b> P · ${fmt(h.golesFavor)} goles a favor, ${fmt(h.golesContra)} en contra`
        : 'Todavía no juegas partidos en este teléfono.';
    $('estad-nota').textContent = v.de === 'todos'
        ? 'De todos los que juegan la Copa.'
        : vistaEstadisticas === 'faltistas' ? 'En tus partidos (los dos equipos): falta = 1, amarilla = 1, roja = 3.' : 'En tus partidos (los dos equipos), guardado en este teléfono.';
    const porId = new Map(estado.jugadores.map(j => [j.id, j]));
    let filas;
    if (v.de === 'todos') {
        const fuente = vistaEstadisticas === 'copa' ? estado.goleadores : estado.elecciones;
        filas = rankingDe(fuente).filter(([id]) => porId.has(id)).map(([id, n]) => {
            const j = porId.get(id);
            const detalle = vistaEstadisticas === 'elegidos'
                ? `Nivel ${j.nivel || 1}${j.bonus ? ` · +${j.bonus} en todo` : ''} · media ${j.media}`
                : `Media ${j.media} · ${j.registros.goles} goles reales`;
            return { nombre: j.nombre, valor: n, detalle };
        });
    } else {
        filas = ranking(h, v.campo).map(r => {
            const extra = vistaEstadisticas === 'faltistas'
                ? `${r.faltas || 0} faltas · ${r.amarillas || 0} amarillas · ${r.rojas || 0} rojas`
                : `${r.pj || 0} PJ${r.goles ? ` · ${r.goles} G` : ''}${r.asistencias ? ` · ${r.asistencias} A` : ''}`;
            return { nombre: r.nombre, valor: r.valor, detalle: extra };
        });
    }
    $('estad-lista').innerHTML = filas.map(f => `<li><span class="t-nombre">${esc(f.nombre)}</span><span class="t-puntos">${fmt(f.valor)} <small>${v.unidad}</small></span><span class="t-detalle">${f.detalle}</span></li>`).join('')
        || '<p class="estado">Todavía no hay datos aquí. ¡A jugar!</p>';
}
document.querySelectorAll('[data-estad]').forEach(b => b.addEventListener('click', () => {
    vistaEstadisticas = b.dataset.estad;
    sonar('boton');
    pintarEstadisticas();
}));

// ---------------------------------------------------------------- Vestidor

function pintarVestidor() {
    const puntos = puntosTotales();
    const v = vestidor();
    const sig = siguienteDesbloqueo(puntos);
    $('vestidor-puntos').textContent = `${fmt(puntos)} puntos juntados`;
    $('vestidor-siguiente').textContent = sig ? `Te faltan ${fmt(sig.desde - puntos)} para desbloquear «${sig.nombre}».` : '¡Tienes todo desbloqueado!';
    const tarjeta = (x, tipo, sel, muestra) => {
        const libre = desbloqueado(x, puntos);
        return `<button class="prenda ${sel ? 'elegida' : ''} ${libre ? '' : 'bloqueada'}" data-${tipo}="${x.id}" ${libre ? '' : 'disabled'}>
            ${muestra}<b>${esc(x.nombre)}</b><small>${libre ? (sel ? 'Puesto' : 'Usar') : `<i class="fa-solid fa-lock"></i> ${fmt(x.desde)} pts`}</small></button>`;
    };
    $('lista-uniformes').innerHTML = UNIFORMES_PROPIOS.map(u => tarjeta(u, 'uniforme', u.id === elegido(UNIFORMES_PROPIOS, v.uniforme, puntos).id,
        `<span class="playera" style="--c:${u.camisa};--f:${u.franja || u.camisa};--s:${u.short}"></span>`)).join('');
    $('lista-balones').innerHTML = BALONES.map(b => tarjeta(b, 'balon', b.id === elegido(BALONES, v.balon, puntos).id,
        `<span class="pelota" style="--b:${b.base};--p:${b.parches[0]};--p2:${b.parches[1] || b.parches[0]}"></span>`)).join('');
}
$('p-vestidor').addEventListener('click', (e) => {
    const u = e.target.closest('[data-uniforme]'), b = e.target.closest('[data-balon]');
    if (!u && !b) return;
    const v = vestidor();
    if (u) v.uniforme = u.dataset.uniforme;
    if (b) v.balon = b.dataset.balon;
    escribirLocal(CLAVE_VESTIDOR, JSON.stringify(v));
    sonar('boton');
    pintarVestidor();
});

// ---------------------------------------------------------------- 2 jugadores (mismo teclado)

/** Dos equipos parejos: los mejores 12 repartidos en zigzag (1-2-2-1…). */
function equiposParejos(jugadores) {
    const lista = [...jugadores].sort((a, b) => b.media - a.media).slice(0, 12);
    const a = [], b = [];
    lista.forEach((j, i) => (((i % 2) ^ (Math.floor(i / 2) % 2)) ? b : a).push(j));
    const completar = (eq) => { for (const j of lista) { if (eq.length >= POR_EQUIPO) break; if (!eq.includes(j)) eq.push(j); } };
    completar(a); completar(b);
    return [ordenarConPortero(a.slice(0, POR_EQUIPO)), ordenarConPortero(b.slice(0, POR_EQUIPO))];
}

let mandos = null;
$('btn-dos').addEventListener('click', () => {
    activarSonido();
    sonar('boton');
    jugarDos();
});

function jugarDos() {
    const [uno, dos] = equiposParejos(estado.jugadores);
    controles.teclado(false);
    mandos = [crearControles({ teclas: TECLAS_J1 }), crearControles({ teclas: TECLAS_J2 })];
    estado.dos = true;
    document.body.classList.add('dos-jugadores');
    ir('partido');
    const semilla = Date.now() >>> 0;
    estado.partida = iniciarPartida({
        controles: mandos[0], controles2: mandos[1], dosJugadores: true, miEquipo: uno, clima: climaDe(semilla),
        rival: { nombre: 'Jugador 2', jugadores: dos }, nivel: 0, difRival: dificultadDe(0), semilla,
        duracion: DURACION_PRUEBA || 180, nombreRival: 'Jugador 2', nombreMio: 'Jugador 1',
        uniformes: [UNIFORMES[0], UNIFORMES[2]], estiloBalon: balonMio(),
        alTerminar: (partido) => terminarDos(partido),
    });
}

function terminarDos(partido) {
    estado.partida?.detener();
    estado.partida = null;
    estado.dos = null;
    mandos?.forEach(m => m.destruir());
    mandos = null;
    controles.teclado(true);
    document.body.classList.remove('dos-jugadores');
    if (!partido) return ir('inicio');
    guardarEnHistorial(partido, false);
    const [a, b] = partido.goles;
    $('dos-titulo').textContent = a > b ? '¡Ganó el Jugador 1!' : b > a ? '¡Ganó el Jugador 2!' : 'Empate';
    $('dos-marcador').textContent = `Jugador 1  ${a} – ${b}  Jugador 2`;
    pintarResumenPartido($('dos-resumen'), partido, ['Jugador 1', 'Jugador 2']);
    $('modal-dos').hidden = false;
}
$('btn-revancha').addEventListener('click', () => {
    $('modal-dos').hidden = true;
    sonar('boton');
    if (!estado.red) return jugarDos();
    if (!estado.red.conectado) return ir('amigo');
    if (estado.red.rol === 'anfitrion') return empezarRed();
    estado.red.con.enviar({ tipo: 'revancha' });
    ir('amigo');
    avisoAmigo('Le pediste la revancha a tu amigo. Esperando a que empiece…');
});
$('btn-dos-menu').addEventListener('click', () => { $('modal-dos').hidden = true; sonar('boton'); cerrarRed(); ir('inicio'); });

// ---------------------------------------------------------------- Contra un amigo (otro teléfono)
// red.js conecta los teléfonos con un código; enLinea.js arma las fotos del partido. El anfitrión
// corre el motor (su amigo es el «jugador 2») y el invitado solo dibuja y manda sus controles.

const FOTOS_POR_SEGUNDO = 30;
const avisoAmigo = (t) => { $('amigo-estado').textContent = t; };
const nombreLocal = () => leerLocal('copaCanteraNombre') || 'Amigo';
const limpioNombre = (t) => String(t || 'Amigo').replace(/[<>&"'`]/g, '').slice(0, 16) || 'Amigo';

function cerrarRed() {
    if (!estado.red) return;
    try { estado.red.con?.cerrar(); } catch { /* nada */ }
    estado.red = null;
}

function pintarAmigo() {
    if (estado.red?.conectado) return;
    cerrarRed();
    $('amigo-inicio').hidden = false;
    $('amigo-crear').hidden = $('amigo-unirme').hidden = $('amigo-respuesta').hidden = true;
    $('btn-empezar-amigo').hidden = $('btn-cancelar-amigo').hidden = true;
    ['codigo-mio', 'codigo-respuesta', 'codigo-anfitrion', 'codigo-invitado'].forEach(id => { $(id).value = ''; });
    avisoAmigo(typeof RTCPeerConnection === 'undefined' ? 'Este navegador no puede conectar dos teléfonos. Prueba con Chrome o Safari actualizados.' : '');
}

const opcionesRed = () => ({ alMensaje: mensajeRed, alEstado: estadoRed });

$('btn-crear-partida').addEventListener('click', async () => {
    sonar('boton');
    cerrarRed();
    $('amigo-inicio').hidden = true; $('amigo-crear').hidden = false; $('btn-cancelar-amigo').hidden = false;
    avisoAmigo('Creando tu código…');
    try {
        const con = await crearAnfitrion(opcionesRed());
        estado.red = { rol: 'anfitrion', con, conectado: false, enPartido: false, nombreAmigo: 'Amigo' };
        $('codigo-mio').value = con.codigo;
        avisoAmigo('Mándale el código a tu amigo y pega aquí el que te regrese.');
    } catch (e) { console.error(e); avisoAmigo(`No se pudo crear la partida: ${e.message}`); }
});

$('btn-conectar').addEventListener('click', async () => {
    if (estado.red?.rol !== 'anfitrion') return;
    sonar('boton');
    try {
        await estado.red.con.aceptar($('codigo-respuesta').value);
        avisoAmigo('Conectando…');
    } catch (e) { avisoAmigo(e.message || 'Ese código no sirve. Revisa que lo hayas copiado completo.'); }
});

$('btn-unirme').addEventListener('click', () => {
    sonar('boton');
    cerrarRed();
    $('amigo-inicio').hidden = true; $('amigo-unirme').hidden = false; $('btn-cancelar-amigo').hidden = false;
    avisoAmigo('Pega el código que te mandó tu amigo.');
});

$('btn-generar-respuesta').addEventListener('click', async () => {
    sonar('boton');
    cerrarRed();
    avisoAmigo('Generando tu código…');
    try {
        const con = await unirse($('codigo-anfitrion').value, opcionesRed());
        estado.red = { rol: 'invitado', con, conectado: false, enPartido: false, nombreAmigo: 'Amigo' };
        $('codigo-invitado').value = con.codigo;
        $('amigo-respuesta').hidden = false;
        avisoAmigo('Mándale este código a tu amigo. Se conectan en cuanto lo pegue.');
    } catch (e) { console.error(e); avisoAmigo(e.message || 'Ese código no sirve. Revisa que lo hayas copiado completo.'); }
});

$('btn-cancelar-amigo').addEventListener('click', () => { sonar('boton'); cerrarRed(); pintarAmigo(); });
$('btn-empezar-amigo').addEventListener('click', async () => { sonar('boton'); activarSonido(); await pantallaCompletaHorizontal(); empezarRed(); });

document.addEventListener('click', async (e) => {
    const copiar = e.target.closest('[data-copiar]'), compartir = e.target.closest('[data-compartir]');
    const el = copiar ? $(copiar.dataset.copiar) : compartir ? $(compartir.dataset.compartir) : null;
    if (!el || !el.value) return;
    sonar('boton');
    if (compartir && navigator.share) {
        try { await navigator.share({ text: el.value }); return; } catch { /* canceló: se copia */ }
    }
    try { await navigator.clipboard.writeText(el.value); avisoAmigo('Código copiado. Pégalo en WhatsApp o donde quieras.'); }
    catch { el.select(); avisoAmigo('Selecciona el código y cópialo.'); }
});

function estadoRed(e) {
    const r = estado.red;
    if (!r) return;
    if (e === 'conectado') {
        r.conectado = true;
        r.con.enviar({ tipo: 'hola', nombre: nombreLocal() });
        sonar('victoria');
        $('amigo-crear').hidden = $('amigo-unirme').hidden = true;
        if (r.rol === 'anfitrion') { $('btn-empezar-amigo').hidden = false; avisoAmigo('¡Conectados! Toca «Empezar partido».'); }
        else avisoAmigo('¡Conectados! Esperando a que tu amigo empiece el partido…');
    } else if (e === 'desconectado') {
        r.conectado = false;
        if (r.enPartido) terminarRed(null, 'Se perdió la conexión con tu amigo.');
        else { avisoAmigo('Se perdió la conexión. Vuelvan a crear la partida.'); $('btn-empezar-amigo').hidden = true; }
    }
}

function mensajeRed(m) {
    const r = estado.red;
    if (!r || !m || typeof m.tipo !== 'string') return;
    if (m.tipo === 'hola') r.nombreAmigo = limpioNombre(m.nombre);
    else if (m.tipo === 'inicio' && r.rol === 'invitado') empezarInvitado(m);
    else if (m.tipo === 'foto' && r.rol === 'invitado' && r.enPartido) { r.foto = m.f; }
    else if (m.tipo === 'ev' && r.rol === 'invitado' && r.enPartido && Array.isArray(m.e)) {
        for (const e of m.e.slice(0, 50)) { const ev = eventoParaInvitado(e); if (ev) r.eventos.push(ev); }
    } else if (m.tipo === 'entrada' && r.rol === 'anfitrion' && r.remotos && m.e) r.remotos.recibir(m.e);
    else if (m.tipo === 'pausa' && r.enPartido) pausar(true);
    else if (m.tipo === 'seguir' && r.enPartido) reanudar(true);
    else if (m.tipo === 'salir' && r.enPartido) terminarRed(null, 'Tu amigo terminó el partido.');
    else if (m.tipo === 'revancha' && r.rol === 'anfitrion' && !r.enPartido) { $('modal-dos').hidden = true; empezarRed(); }
}

/** Anfitrión: arma los equipos, le avisa al invitado y corre el partido mandando fotos y eventos. */
function empezarRed() {
    const r = estado.red;
    if (!r?.conectado) return ir('amigo');
    const [uno, dos] = equiposParejos(estado.jugadores);
    const semilla = Date.now() >>> 0, duracion = DURACION_PRUEBA || 180;
    r.remotos = crearControlesRemotos(); r.buffer = []; r.cuadro = 0; r.enPartido = true;
    r.con.enviar({ tipo: 'inicio', equipos: [uno.map(jugadorParaRed), dos.map(jugadorParaRed)], semilla, duracion });
    document.body.classList.add('en-linea');
    ir('partido');
    estado.partida = iniciarPartida({
        controles, controles2: r.remotos, dosJugadores: true, miEquipo: uno, clima: climaDe(semilla),
        rival: { nombre: r.nombreAmigo, jugadores: dos }, nivel: 0, difRival: dificultadDe(0), semilla, duracion,
        nombreRival: r.nombreAmigo, nombreMio: 'Tú', uniformes: [UNIFORMES[0], UNIFORMES[2]], estiloBalon: balonMio(),
        sinRepeticion: true,
        alEvento: (e) => { if (e.tipo !== 'puntos') r.buffer.push(e); },
        alCuadro: (partido) => {
            if (r.buffer.length) { r.con.enviar({ tipo: 'ev', e: r.buffer }); r.buffer = []; }
            const ahora = performance.now();
            if (!r.tFoto || ahora - r.tFoto >= 1000 / FOTOS_POR_SEGUNDO - 2) { r.tFoto = ahora; r.con.enviar({ tipo: 'foto', f: fotoRed(partido) }, true); }
        },
        alTerminar: (partido) => {
            if (r.buffer.length) { r.con.enviar({ tipo: 'ev', e: r.buffer }); r.buffer = []; }
            terminarRed(partido);
        },
    });
    estado.partida.partido.enLinea = true;
}

/** Invitado: arma el mismo partido con los equipos al revés y dibuja lo que manda el anfitrión. */
function empezarInvitado(m) {
    const r = estado.red;
    const uno = equipoDeRed(m.equipos?.[0]), dos = equipoDeRed(m.equipos?.[1]);
    if (!uno || !dos) return avisoAmigo('Llegó un partido incompleto. Pídele a tu amigo que lo empiece otra vez.');
    $('modal-dos').hidden = true;
    r.eventos = []; r.foto = null; r.aplicada = null; r.enPartido = true; r.tEnvio = 0;
    document.body.classList.add('en-linea');
    activarSonido();
    pantallaCompletaHorizontal();
    ir('partido');
    estado.partida = iniciarPartida({
        controles, miEquipo: dos, rival: { nombre: r.nombreAmigo, jugadores: uno }, nivel: 0,
        semilla: Number(m.semilla) >>> 0, duracion: Math.min(600, Math.max(10, Number(m.duracion) || 180)),
        clima: climaDe(Number(m.semilla) >>> 0),
        nombreRival: r.nombreAmigo, nombreMio: 'Tú', uniformes: [UNIFORMES[2], UNIFORMES[0]], estiloBalon: balonMio(),
        sinRepeticion: true,
        vista: { cuadro: cuadroInvitado },
        alTerminar: (partido) => terminarRed(partido),
    });
    estado.partida.partido.humanos = [true, true];
    estado.partida.partido.enLinea = true;
}

/** Cada cuadro del invitado: manda sus controles, pone la última foto (suavizada) y pasa los eventos. */
function cuadroInvitado(partido, entrada, dt) {
    const r = estado.red;
    if (!r) return;
    const ahora = performance.now();
    const toque = entrada.a || entrada.b || entrada.d || entrada.aSuelto || entrada.bSuelto;
    const firma = `${(entrada.mx || 0).toFixed(2)},${(entrada.my || 0).toFixed(2)},${+!!entrada.aSostenido}${+!!entrada.bSostenido}${+!!entrada.correr}`;
    if (toque || firma !== r.firma || ahora - r.tEnvio > 120) {
        r.con.enviar({ tipo: 'entrada', e: entrada });
        r.firma = firma; r.tEnvio = ahora;
    }
    if (r.foto && r.foto !== r.aplicada) {
        const antes = partido.jugadores.map(j => ({ x: j.x, y: j.y }));
        const balonAntes = { x: partido.balon.x, y: partido.balon.y };
        aplicarFoto(partido, r.foto);
        r.desde = { j: antes, b: balonAntes };
        r.hasta = { j: partido.jugadores.map(j => ({ x: j.x, y: j.y })), b: { x: partido.balon.x, y: partido.balon.y } };
        r.intervalo = Math.max(16, Math.min(120, ahora - (r.tAplicada || ahora - 33)));
        r.tAplicada = ahora;
        r.aplicada = r.foto;
    }
    if (r.desde && r.hasta) {
        // Suaviza entre la foto anterior y la nueva (si brincó mucho, como en un saque, va directo)
        const f = (ahora - r.tAplicada) / r.intervalo;
        const mover = (o, a, b) => {
            if (Math.hypot(b.x - a.x, b.y - a.y) > 4) { o.x = b.x; o.y = b.y; return; }
            o.x = interpolar(a.x, b.x, f); o.y = interpolar(a.y, b.y, f);
        };
        partido.jugadores.forEach((j, i) => mover(j, r.desde.j[i], r.hasta.j[i]));
        if (partido.balon.dueno === null) mover(partido.balon, r.desde.b, r.hasta.b);
        else {
            const o = partido.jugadores[partido.balon.dueno];
            if (o) { partido.balon.x = o.x + o.dir.x * 0.65; partido.balon.y = o.y + o.dir.y * 0.65; }
        }
    }
    if (r.eventos.length) { partido.eventos.push(...r.eventos); r.eventos = []; }
}

/** Fin del partido en línea (o se cortó): resultado y opción de revancha. */
function terminarRed(partido, aviso = '') {
    const r = estado.red;
    estado.partida?.detener();
    estado.partida = null;
    document.body.classList.remove('en-linea');
    $('modal-pausa').hidden = true;
    salirPantallaCompleta();
    if (r) r.enPartido = false;
    if (!partido) {
        ir('amigo');
        if (!r?.conectado) { cerrarRed(); pintarAmigo(); }
        avisoAmigo(aviso || 'Terminó el partido.');
        if (r?.conectado && r.rol === 'anfitrion') $('btn-empezar-amigo').hidden = false;
        return;
    }
    guardarEnHistorial(partido);
    const [a, b] = partido.goles;
    ir('amigo');
    $('dos-titulo').textContent = a > b ? '¡Le ganaste!' : b > a ? 'Te ganó tu amigo' : 'Empate';
    $('dos-marcador').textContent = `Tú  ${a} – ${b}  ${r?.nombreAmigo || 'Amigo'}`;
    pintarResumenPartido($('dos-resumen'), partido, ['Tú', r?.nombreAmigo || 'Amigo'], r?.rol === 'invitado');
    $('modal-dos').hidden = false;
    sonar(a >= b ? 'victoria' : 'derrota');
}

// ---------------------------------------------------------------- Juego gacha (gacha/pantallas.js)
// La Copa del gacha usa el mismo flujo del torneo (llaves, previa, partido, penales y resultado) con
// `torneo.gacha`: tu equipo sale de tu cuenta, los rivales del catálogo guardado en el teléfono, y no se
// escribe nada en Firestore (ni elecciones, ni goles, ni top 10) ni se toca el torneo guardado.

function empezarCopaGacha({ equipo, septimo = null, formacion, energiaInicial = 3, nivelCuenta = 1, catalogo, alPartido, alTerminar, alFormacion, alAvance, reanudar = null }) {
    activarSonido();
    // `reanudar` = { semilla, siguiente, partidos }: la misma llave (los rivales salen de la semilla) desde el partido que seguía
    const semilla = reanudar?.semilla ?? ((Date.now() ^ (Math.random() * 1e9)) >>> 0);
    const ids = equipo.map(j => j.id);
    estado.formacion = formacion;
    estado.torneo = {
        equipo, semilla, nivel: reanudar?.siguiente || 1, partidos: reanudar?.partidos || [],
        rivales: armarRivales(catalogo, ids, semilla),
        gacha: { alPartido, alTerminar, alFormacion, alAvance, energiaInicial, nivelCuenta, septimo },
    };
    antesDelPartido();
}

/**
 * Un solo partido del gacha (torre, reto diario): `rival` = { nombre, lema, jugadores, media }, `nivel` =
 * inteligencia 1..5 y `titulo` lo que se ve en la previa. `opciones` = { mods, posesiones } de la Gira y
 * `directo` se salta la previa. Al terminar llama alTerminar({ campeon: ganó }).
 */
function empezarPartidoGacha({ equipo, septimo = null, formacion, energiaInicial = 3, nivelCuenta = 1, rival, nivel, titulo, alPartido, alTerminar, alFormacion, opciones = null, directo = false }) {
    activarSonido();
    const semilla = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
    estado.formacion = formacion;
    const rivales = Array.from({ length: NIVELES }, () => rival);
    estado.torneo = {
        equipo, semilla, nivel: Math.max(1, Math.min(NIVELES, nivel)), partidos: [], rivales,
        gacha: { alPartido, alTerminar, alFormacion, energiaInicial, nivelCuenta, unico: true, titulo, septimo, opciones, directo },
    };
    // Gira: sin previa, directo a la cancha
    if (directo) { pantallaCompletaHorizontal().finally(() => jugarPartido()); return; }
    irAPrevia();
}

/**
 * Duelo 1 vs 1 del gacha (fase 5): una tanda de penales mano a mano; tu jugador tira y ataja, igual el
 * rival. Al terminar llama alTerminar({ campeon: ganó }) como un partido único.
 */
function empezarDueloGacha({ jugador, rival, titulo, nivel = 3, alPartido, alTerminar }) {
    activarSonido();
    const semilla = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
    const suyo = { nombre: rival.nombre, lema: titulo, jugadores: [rival.jugador, rival.jugador], media: rival.jugador.media };
    estado.torneo = {
        equipo: [jugador, jugador], semilla, nivel, partidos: [], rivales: Array.from({ length: NIVELES }, () => suyo),
        gacha: { alPartido, alTerminar, energiaInicial: 3, nivelCuenta: 1, unico: true, duelo: true, titulo },
    };
    const partido = crearPartido({ miEquipo: [jugador, jugador], rival: suyo, nivel, semilla, clima: climaDe(semilla) });
    iniciarPenales(partido);
}

/**
 * El gacha se descarga solo cuando hace falta (al abrirlo, al volver a él tras recargar o en un rato libre
 * después de arrancar), así el torneo normal no espera sus ~530 KB. `gacha` tiene la misma interfaz que
 * crearGacha(); `disponible` sale de la configuración sin descargar nada.
 */
let gachaCreado = null;
let gachaCargando = null;
function cargarGacha() {
    gachaCargando ??= import('./gacha/pantallas.js').then(({ crearGacha }) => (gachaCreado = crearGacha({
        $, esc, fmt, ir, sonar, toast, corto, mediaDe,
        calidad: configGraficos,
        base: () => estado.base,
        empezarCopa: empezarCopaGacha,
        empezarPartido: empezarPartidoGacha,
        empezarDuelo: empezarDueloGacha,
        irVestidor: () => ir('vestidor'),
        uniforme: () => uniformeMio(),
    }))).catch((e) => { gachaCargando = null; throw e; });
    return gachaCargando;
}
const gacha = {
    disponible: !!urlApi(),
    abrir(destino) {
        if (!this.disponible) return null;
        return cargarGacha().then(g => g.abrir(destino))
            .catch(() => toast('No se pudo abrir el juego gacha. Revisa tu conexión e inténtalo otra vez.'));
    },
    seccionActual: () => gachaCreado?.seccionActual() ?? null,
    alEntrar(pantalla) {
        if (gachaCreado) gachaCreado.alEntrar(pantalla);
        else cargarGacha().then(g => g.alEntrar(pantalla)).catch(() => {});
    },
};
seccionGacha = () => gacha.seccionActual();
// Los botones «Juego gacha» los conecta crearGacha(); si se tocan antes de que termine de descargarse,
// se abre desde aquí (una sola vez aunque se toque varias)
let abriendoGacha = false;
for (const id of ['btn-entrar-gacha', 'btn-gacha-desde-inicio']) {
    $(id).addEventListener('click', () => {
        if (gachaCreado || abriendoGacha) return;
        abriendoGacha = true;
        Promise.resolve(gacha.abrir()).finally(() => { abriendoGacha = false; });
    });
}
// En un rato libre se descarga de una vez para que «Juego gacha» abra sin esperar
if (gacha.disponible) {
    const precargar = () => cargarGacha().catch(() => {});
    if ('requestIdleCallback' in window) requestIdleCallback(precargar, { timeout: 8000 }); else setTimeout(precargar, 3000);
}
// Con el Worker conectado se abre primero la pantalla de entrada (Torneo actual / Juego gacha);
// si se recargó la página, se vuelve a donde estaba (recargar.js)
const recargo = destinoAlRecargar(leerPantalla());
if (gacha.disponible) $('btn-gacha-desde-inicio').hidden = false;
if (recargo?.gacha && gacha.disponible) gacha.abrir(recargo);
else if (recargo && !recargo.gacha) {
    ir(recargo.esperar ? (gacha.disponible ? 'entrada' : 'inicio') : recargo.p);
    if (recargo.esperar) pendienteRecargar = recargo.p;
} else if (gacha.disponible) ir('entrada');

// Solo en localhost: acceso al estado desde la consola para probar (p. ej. llenar la barra del súper).
if (['localhost', '127.0.0.1'].includes(location.hostname)) window.copaDepuracion = estado;

cargar();
