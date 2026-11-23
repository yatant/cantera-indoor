// Copa Cantera: pantallas del juego (inicio, práctica, selección, previa, partido, penales, resultado,
// fin, top 10, reto del día, logros, vestidor y 2 jugadores) y el flujo del torneo. La lógica está en
// estadisticas.js, puntos.js, penales.js, motor.js, guardado.js, practica.js, compartir.js, logros.js,
// vestidor.js y reto.js. Firestore se usa lo menos posible: lecturas al abrir (jugadores, elecciones
// y goleadores), el top 10 solo al verlo (2 minutos en caché) y los goles se escriben al terminar.
import {
    calcularEstadisticas, armarRivales, ordenarConPortero, mediaEquipo, leyendas, POR_EQUIPO, NIVELES,
    RIVALES, dificultadDe, DIFICULTAD,
} from './estadisticas.js';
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
import { iniciarPartida, alternarVoz, vozActiva, configGraficos, siguienteGraficos } from './partida.js';
import { CLAVE_TORNEO, serializarTorneo, restaurarTorneo } from './guardado.js';
import { LOGROS, CLAVE_LOGROS, nuevoResumen, registrarEvento, logrosNuevos } from './logros.js';
import {
    UNIFORMES_PROPIOS, BALONES, CLAVE_PUNTOS_TOTALES, CLAVE_VESTIDOR, desbloqueado, elegido, siguienteDesbloqueo, uniformeRival,
} from './vestidor.js';
import { diaReto, textoDia, equiposDelDia, nivelReto } from './reto.js';
import { FORMACIONES, NOMBRES_FORMACION, formacionRival } from './cancha.js';
import { PASOS, CLAVE_PRACTICA, DURACION_PRACTICA, crearPractica, avanzarPractica } from './practica.js';
import { compartirResultado, resumenTorneo, hastaDonde } from './compartir.js';
import {
    activar as activarSonido, sonar, alternarSilencio, estaSilenciado, iniciarMusica, detenerMusica, alternarMusica, musicaActiva,
} from './sonido.js';
import { corto, UNIFORMES } from './dibujo.js';
import { PODERES, PODERES_DEFENSA, ENFRIAMIENTO_DEFENSA } from './poderes.js';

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
};

// ---------------------------------------------------------------- Almacenamiento local
const leerLocal = (clave) => { try { return localStorage.getItem(clave); } catch { return null; } };
const escribirLocal = (clave, valor) => { try { localStorage.setItem(clave, valor); } catch { /* sin almacenamiento */ } };
const borrarLocal = (clave) => { try { localStorage.removeItem(clave); } catch { /* sin almacenamiento */ } };

/** Guarda el torneo para seguirlo después (`nivel` = el siguiente partido por jugar). */
function guardarTorneo(t, nivel = t.nivel, enJuego = null) {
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
    botonA: $('boton-a'), botonB: $('boton-b'), botonC: $('boton-c'),
});

// ---------------------------------------------------------------- Navegación

function ir(pantalla) {
    document.querySelectorAll('.pantalla').forEach(p => p.classList.toggle('activa', p.id === `p-${pantalla}`));
    document.body.classList.toggle('horizontal', pantalla === 'partido');
    if (pantalla === 'seleccion') { if (estado.torneo) estado.torneo = null; pintarSeleccion(); }
    if (pantalla === 'top') pintarTop();
    if (pantalla === 'inicio') pintarInicio();
    if (pantalla === 'ayuda') pintarAyuda();
    if (pantalla === 'reto') pintarReto();
    if (pantalla === 'logros') pintarLogros();
    if (pantalla === 'vestidor') pintarVestidor();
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
        estado.jugadores = calcularEstadisticas(crudos);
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
      <div class="nombre">${esc(j.nombre)}</div>
      <div class="registro">${r.partidos} PJ · ${r.goles} G · ${r.mvp} MVP · ${r.campeonatos} <i class="fa-solid fa-trophy"></i></div>
      <div class="barras">${ETIQUETAS_STATS.map(([k, t]) => `<div>${t}<b>${j[k]}</b><i style="--v:${j[k]}%;--c:${colorStat(j[k])}"></i></div>`).join('')}</div>
      <div class="veces"><span>${veces ? `Elegido ${fmt(veces)} ${veces === 1 ? 'vez' : 'veces'}` : 'Nadie lo ha elegido todavía'}${golesCopa ? ` · <b class="goles-copa"><i class="fa-solid fa-futbol"></i> ${fmt(golesCopa)} en la Copa</b>` : ''}</span>${chipPoder(j.poder)}${chipPoder(j.poderDef, PODERES_DEFENSA)}</div>
    </button>`;
}

function pintarSeleccion() {
    const lista = ordenados();
    $('lista-jugadores').innerHTML = lista.length
        ? lista.map(carta).join('')
        : '<p class="vacio">Ningún jugador con ese nombre.</p>';
    pintarElegidos();
}

function pintarElegidos() {
    const n = estado.seleccion.length;
    $('contador').textContent = `${n} de ${POR_EQUIPO}`;
    if (!estado.seleccion.includes(estado.porteroId)) estado.porteroId = null;
    const elegidos = estado.seleccion.map(id => estado.jugadores.find(j => j.id === id));
    if (!estado.porteroId && elegidos.length) estado.porteroId = ordenarConPortero(elegidos)[0].id;
    $('elegidos').innerHTML = elegidos.length
        ? elegidos.map(j => `<span class="elegido ${j.id === estado.porteroId ? 'es-portero' : ''}">${esc(corto(j.nombre))}
            <button class="portero" data-portero="${esc(j.id)}" aria-label="Poner de portero a ${esc(j.nombre)}" title="Portero"><i class="fa-solid fa-hand"></i></button></span>`).join('')
        : '<p class="nota">Toca las cartas para armar tu equipo.</p>';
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
    $('previa-nivel').textContent = `${RONDAS[t.nivel - 1]} · Partido ${t.nivel} de ${NIVELES}`;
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
}

/** Chips para elegir la formación de tu equipo (se recuerda en el teléfono). */
function pintarFormaciones(deRival) {
    estado.formacion = estado.formacion || leerLocal('copaCanteraFormacion') || '2-1-2';
    $('formaciones').innerHTML = Object.keys(FORMACIONES).map(f =>
        `<button class="chip ${f === estado.formacion ? 'on' : ''}" data-formacion="${f}">${f} <small>${NOMBRES_FORMACION[f]}</small></button>`).join('');
    $('formacion-rival').textContent = deRival ? `El rival juega ${deRival} (${NOMBRES_FORMACION[deRival]})` : '';
}
$('formaciones').addEventListener('click', (e) => {
    const b = e.target.closest('[data-formacion]');
    if (!b) return;
    estado.formacion = b.dataset.formacion;
    escribirLocal('copaCanteraFormacion', estado.formacion);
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

async function pantallaCompletaHorizontal() {
    await pantallaCompleta();
    try { await screen.orientation?.lock?.('landscape'); } catch { /* iPhone y navegadores sin bloqueo: se pide girar el teléfono */ }
}

/** Al salir del partido se suelta la orientación, pero se queda en pantalla completa. */
function salirPantallaCompleta() {
    try { screen.orientation?.unlock?.(); } catch { /* nada */ }
}

// ---------------------------------------------------------------- Partido

let avance = null;
function jugarPartido() {
    const t = estado.torneo;
    const rival = t.rivales[t.nivel - 1];
    ir('partido');
    estado.resumenPartido = nuevoResumen();
    estado.partida = iniciarPartida({
        controles, miEquipo: t.equipo, rival, nivel: t.nivel, semilla: t.semilla + t.nivel * 7919, duracion: DURACION_PRUEBA,
        nombreRival: rival.nombre, uniformes: uniformesContra(t.nivel), estiloBalon: balonMio(),
        formaciones: [estado.formacion || '2-1-2'],
        alEvento: (e, partido) => registrarEvento(estado.resumenPartido, e, partido),
        alTerminar: (partido) => {
            clearInterval(avance);
            estado.partida = null;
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

function pausar() {
    if (!estado.partida || estado.partida.terminado) return;
    estado.partida.pausar();
    $('btn-sonido').querySelector('span').textContent = estaSilenciado() ? 'Activar sonido' : 'Silenciar';
    $('btn-voz').querySelector('span').textContent = vozActiva() ? 'Quitar voz del narrador' : 'Voz del narrador';
    $('btn-abandonar').querySelector('span').textContent = estado.practica ? 'Terminar práctica' : estado.reto ? 'Salir del reto' : estado.dos ? 'Terminar partido' : 'Abandonar torneo';
    $('btn-graficos').querySelector('span').textContent = `Gráficos: ${{ auto: 'automáticos', alta: 'altos', baja: 'ligeros' }[configGraficos()]}`;
    $('btn-musica').querySelector('span').textContent = musicaActiva() ? 'Quitar música y público' : 'Música y público';
    $('modal-pausa').hidden = false;
}

$('btn-pausa').addEventListener('click', pausar);
$('btn-reanudar').addEventListener('click', () => {
    $('modal-pausa').hidden = true;
    estado.partida?.reanudar();
});
$('btn-sonido').addEventListener('click', () => {
    const silencio = alternarSilencio();
    $('btn-sonido').querySelector('span').textContent = silencio ? 'Activar sonido' : 'Silenciar';
});
$('btn-voz').addEventListener('click', () => {
    const v = alternarVoz();
    $('btn-voz').querySelector('span').textContent = v ? 'Quitar voz del narrador' : 'Voz del narrador';
});
$('btn-graficos').addEventListener('click', () => {
    const g = siguienteGraficos();
    $('btn-graficos').querySelector('span').textContent = `Gráficos: ${{ auto: 'automáticos', alta: 'altos', baja: 'ligeros' }[g]}`;
    estado.partida?.calidad(g);
});
$('btn-musica').addEventListener('click', () => {
    const on = alternarMusica();
    $('btn-musica').querySelector('span').textContent = on ? 'Quitar música y público' : 'Música y público';
});
$('btn-abandonar').addEventListener('click', () => {
    $('modal-pausa').hidden = true;
    if (estado.practica) return terminarPractica();
    if (estado.reto) return terminarReto(null);
    if (estado.dos) return terminarDos(null);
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
    const t = estado.torneo;
    const rival = t.rivales[t.nivel - 1];
    ir('penales');
    document.body.classList.add('horizontal');
    const instruccion = $('penal-instruccion');
    const tirador = (lado, ronda) => (lado === 'mio' ? t.equipo : rival.jugadores)[1 + (ronda % 5)];
    estado.penales = jugarTanda({
        canvas: $('canvas-penal'), rnd: partido.rnd,
        tiradores: tirador,
        porteros: { mio: t.equipo[0], suyo: rival.jugadores[0] },
        reflejos: { mio: dificultadDe(0).reflejos, suyo: dificultadDe(t.nivel).reflejos },
        uniformes: uniformesContra(t.nivel),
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
    // Los goles se juntan y se mandan a Firestore al terminar el torneo; el torneo se guarda para seguir
    juntarGoles(partido.golesPor);
    if (p.gano && t.nivel < NIVELES) guardarTorneo(t, t.nivel + 1); else borrarTorneo();
    setTimeout(() => revisarLogros(estado.resumenPartido, { golesFavor: gf, golesContra: gc, ganoPenales }), 900);
    const rival = t.rivales[t.nivel - 1];
    salirPantallaCompleta();
    if (p.gano && t.nivel === NIVELES) {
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
    $('res-nivel').textContent = `Partido ${t.nivel} de ${NIVELES} · ${rival.nombre}`;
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
    const sigue = p.gano && t.nivel < NIVELES;
    const btn = $('btn-continuar');
    btn.innerHTML = sigue
        ? `Siguiente: ${esc(t.rivales[t.nivel].nombre)} <i class="fa-solid fa-arrow-right"></i>`
        : 'Ver puntuación final <i class="fa-solid fa-flag-checkered"></i>';
    btn.onclick = () => {
        sonar('boton');
        if (sigue) { t.nivel++; antesDelPartido(); } else terminarTorneo(p.gano && t.nivel === NIVELES);
    };
}

// ---------------------------------------------------------------- Fin del torneo y top 10

async function terminarTorneo(campeon, abandono = false) {
    const t = estado.torneo;
    if (!t) return ir('inicio');
    salirPantallaCompleta();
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
        const detalle = r.ganados === undefined ? esc(r.equipo || '') : `${r.campeon ? '🏆 Campeón · ' : `${r.ganados} ganados · `}${esc(r.equipo || '')}`;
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
    const fila = (k, v) => `<tr><td>${ETIQUETAS[k]}</td><td>${v > 0 ? '+' : ''}${fmt(v)}</td></tr>`;
    const grupos = [
        ['Ataque', ['gol', 'asistencia', 'tiroPuerta', 'tiroPoste', 'tiroFuerte', 'tiroLejano']],
        ['Pases', ['pase', 'paseAdelante', 'paseLargo', 'paseFiltrado', 'paseCortado']],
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
        controles, miEquipo: equipo, rival, nivel, semilla, duracion: DURACION_PRUEBA,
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
    estado.partida = iniciarPartida({
        controles: mandos[0], controles2: mandos[1], dosJugadores: true, miEquipo: uno,
        rival: { nombre: 'Jugador 2', jugadores: dos }, nivel: 0, difRival: dificultadDe(0), semilla: Date.now() >>> 0,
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
    const [a, b] = partido.goles;
    $('dos-titulo').textContent = a > b ? '¡Ganó el Jugador 1!' : b > a ? '¡Ganó el Jugador 2!' : 'Empate';
    $('dos-marcador').textContent = `Jugador 1  ${a} – ${b}  Jugador 2`;
    $('modal-dos').hidden = false;
}
$('btn-revancha').addEventListener('click', () => { $('modal-dos').hidden = true; sonar('boton'); jugarDos(); });
$('btn-dos-menu').addEventListener('click', () => { $('modal-dos').hidden = true; sonar('boton'); ir('inicio'); });

cargar();
