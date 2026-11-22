// Copa Cantera: pantallas del juego (inicio, selección, previa, partido, penales, resultado, fin y
// top 10) y el flujo del torneo. La lógica está en estadisticas.js, puntos.js, penales.js y motor.js.
import {
    calcularEstadisticas, armarRivales, ordenarConPortero, mediaEquipo, leyendas, POR_EQUIPO, NIVELES,
    RIVALES, dificultadDe,
} from './estadisticas.js';
import {
    puntuarPartido, totalTorneo, entraEnTop, lugarEnTop, limpiarNombreJugador, anotar,
    ETIQUETAS, PUNTOS, FINAL, PUNTOS_MAXIMOS,
} from './puntos.js';
import { crearTanda, turno, zonaMaquina, tirarPenal, registrar, marcadorTanda } from './penales.js';
import { cargarJugadores, cargarElecciones, sumarElecciones, cargarTop, guardarPuntuacion } from './datos.js';
import { crearControles } from './controles.js';
import { iniciarPartida } from './partida.js';
import { activar as activarSonido, sonar, alternarSilencio, estaSilenciado } from './sonido.js';
import { corto } from './dibujo.js';

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Math.round(n).toLocaleString('es-MX');
const normalizar = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Solo en localhost: ?duracion=15 acorta los partidos para probar el flujo completo.
const DURACION_PRUEBA = ['localhost', '127.0.0.1'].includes(location.hostname)
    ? Number(new URLSearchParams(location.search).get('duracion')) || undefined : undefined;

const estado = {
    jugadores: [],        // con estadísticas de juego
    elecciones: {},       // { id: veces }
    leyendasIds: new Set(),
    seleccion: [],        // ids en el orden en que se eligieron
    porteroId: null,
    orden: 'media',
    busqueda: '',
    torneo: null,         // { equipo, rivales, nivel, partidos: [puntuación], semilla }
    partida: null,
    top: [],
};

const controles = crearControles({
    zona: $('zona-joystick'), palanca: $('joystick-palanca'), base: $('joystick-base'),
    botonA: $('boton-a'), botonB: $('boton-b'),
});

// ---------------------------------------------------------------- Navegación

function ir(pantalla) {
    document.querySelectorAll('.pantalla').forEach(p => p.classList.toggle('activa', p.id === `p-${pantalla}`));
    document.body.classList.toggle('horizontal', pantalla === 'partido');
    if (pantalla === 'seleccion') { if (estado.torneo) estado.torneo = null; pintarSeleccion(); }
    if (pantalla === 'top') pintarTop();
    if (pantalla === 'ayuda') pintarAyuda();
}

document.addEventListener('click', (e) => {
    const destino = e.target.closest('[data-ir]');
    if (!destino) return;
    sonar('boton');
    ir(destino.dataset.ir);
});

// ---------------------------------------------------------------- Carga

async function cargar() {
    const aviso = $('estado-carga'), reintentar = $('btn-reintentar');
    aviso.textContent = 'Cargando jugadores…';
    reintentar.hidden = true;
    $('btn-jugar').disabled = true;
    try {
        const [{ jugadores: crudos, deServidor }, elecciones] = await Promise.all([cargarJugadores(), cargarElecciones()]);
        estado.jugadores = calcularEstadisticas(crudos);
        estado.elecciones = elecciones;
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
    } catch (e) {
        console.error(e);
        aviso.textContent = 'No se pudieron cargar los jugadores. Revisa tu conexión.';
        reintentar.hidden = false;
    }
}

$('btn-reintentar').addEventListener('click', cargar);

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
    const clase = j.media >= 75 ? 'oro' : j.media >= 62 ? 'plata' : '';
    return `<button class="carta ${elegida ? 'elegida' : ''} ${estado.leyendasIds.has(j.id) ? 'leyenda' : ''}" data-id="${esc(j.id)}" aria-pressed="${elegida}">
      <div class="media ${clase}">${j.media}</div>
      <div class="nombre">${esc(j.nombre)}</div>
      <div class="registro">${r.partidos} PJ · ${r.goles} G · ${r.mvp} MVP · ${r.campeonatos} <i class="fa-solid fa-trophy"></i></div>
      <div class="barras">${ETIQUETAS_STATS.map(([k, t]) => `<div>${t}<b>${j[k]}</b><i style="--v:${j[k]}%;--c:${colorStat(j[k])}"></i></div>`).join('')}</div>
      <div class="veces">${veces ? `Elegido ${fmt(veces)} ${veces === 1 ? 'vez' : 'veces'}` : 'Nadie lo ha elegido todavía'}</div>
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
    pintarPrevia();
    ir('previa');
});

// ---------------------------------------------------------------- Previa

function pintarPrevia() {
    const t = estado.torneo;
    const rival = t.rivales[t.nivel - 1];
    $('etapas').innerHTML = RIVALES.map((r, i) => {
        const clase = i + 1 < t.nivel ? 'hecha' : i + 1 === t.nivel ? 'actual' : '';
        return `<span class="${clase} ${i === NIVELES - 1 ? 'leyendas' : ''}" title="${esc(r.nombre)}"></span>`;
    }).join('');
    $('previa-nivel').textContent = t.nivel === NIVELES ? 'Final · Partido 5 de 5' : `Partido ${t.nivel} de ${NIVELES}`;
    $('previa-rival').textContent = rival.nombre;
    $('previa-lema').textContent = rival.lema;
    const estrellas = t.nivel;
    $('previa-dificultad').innerHTML = Array.from({ length: NIVELES }, (_, i) =>
        `<i class="fa-solid fa-brain ${i < estrellas ? '' : 'apagada'}"></i>`).join('') + '<span class="nota">&nbsp;inteligencia</span>';
    const fila = (j, k) => `<li><span>${k === 0 ? '<i class="fa-solid fa-hand"></i> ' : ''}${esc(j.nombre)}</span><b>${k === 0 ? j.porteria : j.media}</b></li>`;
    $('plantilla-mia').innerHTML = t.equipo.map(fila).join('');
    $('plantilla-suya').innerHTML = rival.jugadores.map(fila).join('');
    $('media-mia').textContent = mediaEquipo(t.equipo);
    $('media-suya').textContent = rival.media;
    $('nombre-suyo').textContent = rival.nombre;
}

$('btn-jugar-partido').addEventListener('click', async () => {
    activarSonido();
    sonar('boton');
    await pantallaCompletaHorizontal();
    jugarPartido();
});

$('btn-abandonar-previa').addEventListener('click', () => terminarTorneo(false, true));

async function pantallaCompletaHorizontal() {
    try {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
            await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
        }
        await screen.orientation?.lock?.('landscape');
    } catch { /* iPhone y navegadores sin bloqueo: se pide girar el teléfono */ }
}

function salirPantallaCompleta() {
    try { screen.orientation?.unlock?.(); } catch { /* nada */ }
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
}

// ---------------------------------------------------------------- Partido

function jugarPartido() {
    const t = estado.torneo;
    const rival = t.rivales[t.nivel - 1];
    ir('partido');
    estado.partida = iniciarPartida({
        controles, miEquipo: t.equipo, rival, nivel: t.nivel, semilla: t.semilla + t.nivel * 7919, duracion: DURACION_PRUEBA,
        nombreRival: rival.nombre,
        alTerminar: (partido) => {
            estado.partida = null;
            if (partido.resultado.empate) iniciarPenales(partido);
            else cerrarPartido(partido, false);
        },
    });
}

function pausar() {
    if (!estado.partida || estado.partida.terminado) return;
    estado.partida.pausar();
    $('btn-sonido').querySelector('span').textContent = estaSilenciado() ? 'Activar sonido' : 'Silenciar';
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
$('btn-abandonar').addEventListener('click', () => {
    $('modal-pausa').hidden = true;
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
    const tanda = crearTanda();
    const rnd = partido.rnd;
    let ronda = 0;
    ir('penales');
    document.body.classList.add('horizontal');

    const arco = $('arco-penal'), portero = $('portero-penal'), balon = $('balon-penal');
    const instruccion = $('penal-instruccion'), resultado = $('penal-resultado');

    function pintar() {
        const [gm, gs] = marcadorTanda(tanda);
        $('tanda-marcador').textContent = `${gm} – ${gs}`;
        const bolitas = (lista) => {
            const total = Math.max(5, lista.length);
            return Array.from({ length: total }, (_, i) =>
                `<span class="${lista[i] === undefined ? '' : lista[i] === 'gol' ? 'gol' : 'fallo'}"></span>`).join('');
        };
        $('tanda-mia').innerHTML = bolitas(tanda.mios);
        $('tanda-suya').innerHTML = bolitas(tanda.suyos);
        const tira = turno(tanda) === 'mio';
        const tirador = tira ? t.equipo[1 + (ronda % 5)] : rival.jugadores[1 + (ronda % 5)];
        instruccion.innerHTML = tira
            ? `Tira <b>${esc(tirador.nombre)}</b>: elige a dónde`
            : `Tira <b>${esc(tirador.nombre)}</b>: elige hacia dónde se lanza tu portero`;
        portero.style.transform = ''; balon.style.transform = '';
        arco.querySelectorAll('button').forEach(b => b.classList.remove('elegida'));
        arco.classList.remove('bloqueado');
    }

    const desplazamiento = { izquierda: -1, centro: 0, derecha: 1 };
    arco.onclick = (e) => {
        const b = e.target.closest('[data-zona]');
        if (!b || arco.classList.contains('bloqueado') || tanda.terminado) return;
        arco.classList.add('bloqueado');
        b.classList.add('elegida');
        const zona = b.dataset.zona;
        const tira = turno(tanda) === 'mio';
        const tirador = tira ? t.equipo[1 + (ronda % 5)] : rival.jugadores[1 + (ronda % 5)];
        const elPortero = tira ? rival.jugadores[0] : t.equipo[0];
        const reflejos = (tira ? dificultadDe(t.nivel) : dificultadDe(0)).reflejos;
        const zonaTiro = tira ? zona : zonaMaquina(rnd);
        const zonaPortero = tira ? zonaMaquina(rnd) : zona;
        const r = tirarPenal(rnd, tirador, elPortero, reflejos, zonaTiro, zonaPortero);
        const ancho = arco.clientWidth / 3;
        portero.style.transform = `translateX(${desplazamiento[zonaPortero] * ancho}px) rotate(${desplazamiento[zonaPortero] * 70}deg)`;
        const dx = desplazamiento[zonaTiro] * ancho * (r === 'fuera' ? 1.6 : 1);
        balon.style.transform = `translate(${dx}px, ${r === 'fuera' ? -arco.clientHeight - 60 : -arco.clientHeight * 0.6}px)`;
        sonar('tiro');
        const marcador = partido.puntos;
        if (tira) {
            if (r === 'gol') anotar(marcador, 'penalGol'); else anotar(marcador, 'penalFallado');
        } else if (r === 'atajado') anotar(marcador, 'penalParado');
        registrar(tanda, r);
        if (!tira) ronda++;
        setTimeout(() => {
            const textos = { gol: '¡Gol!', atajado: '¡Atajado!', fuera: '¡Fuera!' };
            resultado.textContent = textos[r];
            sonar(r === 'gol' ? (tira ? 'gol' : 'golContra') : (tira ? 'golContra' : 'atajada'));
        }, 350);
        setTimeout(() => {
            resultado.textContent = '';
            if (tanda.terminado) {
                arco.onclick = null;
                cerrarPartido(partido, tanda.gano);
            } else pintar();
        }, 1700);
    };
    resultado.textContent = '';
    pintar();
}

// ---------------------------------------------------------------- Resultado

function cerrarPartido(partido, ganoPenales) {
    const t = estado.torneo;
    const [gf, gc] = partido.goles;
    const p = puntuarPartido(partido.puntos, { golesFavor: gf, golesContra: gc, ganoPenales }, t.nivel);
    t.partidos.push(p);
    const rival = t.rivales[t.nivel - 1];
    salirPantallaCompleta();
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
        if (sigue) { t.nivel++; pintarPrevia(); ir('previa'); } else terminarTorneo(p.gano && t.nivel === NIVELES);
    };
}

// ---------------------------------------------------------------- Fin del torneo y top 10

async function terminarTorneo(campeon, abandono = false) {
    const t = estado.torneo;
    if (!t) return ir('inicio');
    salirPantallaCompleta();
    const ganados = t.partidos.filter(p => p.gano).length;
    const total = Math.min(PUNTOS_MAXIMOS, totalTorneo(t.partidos, campeon));
    ir('fin');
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
                await guardarPuntuacion({ nombre, puntos: total, ganados, campeon, equipo });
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
        const detalle = `${r.campeon ? '🏆 Campeón · ' : `${r.ganados} ganados · `}${esc(r.equipo || '')}`;
        return `<li class="${tuyo ? 'tuyo' : ''}"><span class="t-nombre">${esc(r.nombre)}</span><span class="t-puntos">${fmt(r.puntos)}</span><span class="t-detalle">${detalle}</span></li>`;
    }).join('') || '<p class="estado">Todavía nadie entra al top. ¡Sé el primero!</p>';
}

async function pintarTop() {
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

cargar();
