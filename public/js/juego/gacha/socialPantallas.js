// Juego gacha, fase 5: secciones con otros usuarios (se registran en secciones.js). Los perfiles de los
// demás salen del resumen diario bajado al teléfono; los clubes, el jefe y la guerra viven en el Worker.
//   arena (formato de 4) · ranking · amigos (ayuda) · club (jefe y guerra) · partido doble · duelo 1 vs 1
import { desbloqueado, textoCandado, estrellasHtml } from './progreso.js';
import { ganar } from './economia.js';
import { diaDe, nuevoJugador, jugadorParaPartido, poderJugador, POR_EQUIPO } from './reglas.js';
import {
    ARENA, arenaDe, retablesArena, resultadoArena, diasParaReinicio, esBotArena, nombreBotArena, fuerzaBotArena, idBotArena, ranking, rankingJugadores, faltaParaSubir, ayudaDisponible, pedirAyuda, ayudaPendiente, JEFE, GUERRA,
    resultadoDoble, DUELO, duelosHoy, limpiarNombreClub, codigoValido, CLUB, azarTexto,
} from './social.js';
import { simularTurnos, ESPERA_SIMULACION } from '../simulacion.js';
import { mensajeError } from './servidor.js';
import { ordenarConPortero, mediaEquipo } from '../estadisticas.js';
import { bustoCuenta, bustoJugador } from './avatar.js';
import { esqueletoFilas } from './visual.js';
import { pronostico } from './competencias.js';
import { autoAcomodar, actualizarRecords } from './ayudas.js';
import { colorClub } from './guerraRecursosPantallas.js';

const ORDEN_CAT = ['C', 'B', 'A', 'S', 'SR', 'SSR', 'UR', 'SP'];

/**
 * `c`: { $, esc, fmt, sonar, toast, sesion, secciones, mediaDe, refuerzo(id), equipoPartido(), unPartido({ ... }),
 *        finUnico(titulo, texto, gano, volverA), confirmar(), empezarDuelo({ ... }), resultadoUltimo(), simulados(fn) }.
 */
export function crearSocial(c) {
    const { esc, fmt, sonar, toast, sesion, secciones } = c;
    const u = () => sesion.usuario;
    /** Apariencia del avatar de una cuenta: la tuya o la de su perfil público (Perfil → Avatar). */
    const aparienciaDe = (x) => (x?.uid && x.uid === u()?.uid ? u().apariencia : (x?.apariencia || sesion.perfiles?.[x?.uid]?.apariencia)) || null;
    const hoy = () => diaDe(Date.now());
    const base = (id) => sesion.porId().get(id) || c.refuerzo(id);
    const { boton, candado, hero, filaJugador } = secciones;
    let rankingCampo = 'poder';
    let estadoClub = { cargando: false, error: '', guerra: null };
    let amigoVisto = null;
    let dobleElegidos = null;
    let arenaVer = null;        // Arena: puesto cuyo equipo se está viendo
    let dueloJugador = null;    // Duelo: tu jugador elegido (luego se elige rival entre 3)

    /** Poder aproximado de un equipo ya listo (la media al cuadrado, como poderJugador) para el pronóstico. */
    const poderAprox = (jugadores) => Math.max(1, mediaEquipo(jugadores) ** 2 * jugadores.length);
    const barraPronostico = (mios, suyos) => {
        const p = pronostico(poderAprox(mios), poderAprox(suyos));
        return `<span class="cc-pronostico" aria-label="Pronóstico: ganas ${p.gana} %"><i class="g" style="--w:${p.gana}%"></i><i class="e" style="--w:${p.empata}%"></i><i class="p" style="--w:${p.pierde}%"></i><small><b>${p.gana} %</b> ganas · ${p.pierde} % pierdes</small></span>`;
    };
    /** «12' Fulano · 40' (rival) Zutano». */
    const resumenGoles = (r) => (r.goleadores?.length ? ` Goles: ${r.goleadores.map(g => `${g.minuto}' ${g.eq === 0 ? '' : '(rival) '}${g.nombre}`).join(' · ')}.` : '');

    // ------------------------------------------------------------ Equipos de otros usuarios

    /** Equipo para el partido a partir de un perfil público (sus jugadores del catálogo con su progreso). */
    function equipoDePerfil(perfil, cual = 'alineacion', n = POR_EQUIPO) {
        const lista = (perfil[cual]?.length ? perfil[cual] : perfil.alineacion || []).slice(0, n);
        return lista.map(j => jugadorParaPartido(base(j.id), {
            ...nuevoJugador(), categoria: ORDEN_CAT.includes(j.categoria) ? j.categoria : 'C', nivel: Math.max(1, Math.min(100, j.nivel || 1)),
            estrellas: j.estrellas || 1, habilidades: Array.isArray(j.habilidades) ? j.habilidades : [1, 1, 1, 1],
        }, c.mediaDe, { nivelCuenta: perfil.nivelCuenta || 1 }));
    }
    const rivalDe = (perfil, cual, n) => {
        const jugadores = ordenarConPortero(equipoDePerfil(perfil, cual, n));
        return { nombre: perfil.nombre || 'Rival', lema: `Nivel ${perfil.nivelCuenta || 1}${perfil.club ? ' · con club' : ''}`, jugadores, media: mediaEquipo(jugadores) };
    };

    /** Rivales de práctica (si todavía no hay perfiles bajados): equipos del catálogo con tu nivel. */
    function bots(cuantos, semilla) {
        const usr = u(), cat = [...sesion.catalogo].filter(j => !usr.alineacion.includes(j.id)).sort((a, b) => b.media - a.media);
        const r = azarTexto(`${semilla}`);
        const mios = usr.alineacion.map(id => usr.jugadores[id]);
        const nivel = Math.max(1, Math.round(mios.reduce((s, j) => s + j.nivel, 0) / mios.length));
        const categoria = mios.map(j => j.categoria).sort((a, b) => ORDEN_CAT.indexOf(b) - ORDEN_CAT.indexOf(a))[0];
        return Array.from({ length: cuantos }, (_, k) => {
            const ids = [];
            while (ids.length < POR_EQUIPO && cat.length) ids.push(cat.splice(Math.floor(r() * Math.min(cat.length, 40)), 1)[0].id);
            const al = ids.map(id => ({ id, categoria, nivel, estrellas: 1, habilidades: [1, 1, 1, 1] }));
            return { uid: `bot-${semilla}-${k}`, nombre: ['Club Sombra', 'Los Fantasmas', 'Atlético Eco', 'Real Espejo'][k % 4], nivelCuenta: usr.nivelCuenta, alineacion: al, alineacionB: al, bot: true };
        });
    }

    // ------------------------------------------------------------ Arena (nivel 15): escalera semanal de 100 puestos

    let arenaSimulando = false;

    /** Rival de práctica del puesto inicial `k`: equipo del catálogo con tu nivel por su fuerza (más fuerte arriba). */
    function botArena(k, semana) {
        const usr = u(), cat = [...sesion.catalogo].filter(j => !usr.alineacion.includes(j.id)).sort((a, b) => b.media - a.media);
        const r = azarTexto(`arena-${semana}-${k}`);
        const mios = usr.alineacion.map(id => usr.jugadores[id]);
        const f = fuerzaBotArena(k);
        const nivel = Math.max(1, Math.min(100, Math.round((mios.reduce((s, j) => s + j.nivel, 0) / mios.length) * f)));
        const tope = mios.map(j => ORDEN_CAT.indexOf(j.categoria)).sort((a, b) => b - a)[0];
        const categoria = ORDEN_CAT[Math.max(0, Math.min(ORDEN_CAT.length - 2, tope + (k <= 10 ? 1 : k > 70 ? -1 : 0)))];
        const ids = [];
        while (ids.length < ARENA.formato && cat.length) ids.push(cat.splice(Math.floor(r() * Math.min(cat.length, 40)), 1)[0].id);
        const al = ids.map(id => ({ id, categoria, nivel, estrellas: k <= 10 ? 3 : k <= 40 ? 2 : 1, habilidades: [1, 1, 1, 1] }));
        return { uid: idBotArena(k), nombre: nombreBotArena(k), nivelCuenta: usr.nivelCuenta, alineacion: al, bot: true };
    }
    /** Quién ocupa un puesto: el perfil del usuario, o un rival de práctica (también si su perfil ya no está bajado). */
    function ocupanteArena(uid, puesto, semana) {
        if (uid === u().uid) return { uid, nombre: u().nombre || 'Tú', yo: true };
        if (!esBotArena(uid) && sesion.perfiles[uid]?.alineacion?.length >= ARENA.formato) return sesion.perfiles[uid];
        const k = esBotArena(uid) ? Number(uid.slice(4)) : puesto;
        return { ...botArena(k, semana), uid };
    }

    function pintarArena() {
        const usr = u();
        if (!desbloqueado(usr.nivelCuenta, 'arena')) return { titulo: 'Arena', html: candado(textoCandado('arena')) };
        const dia = hoy(), a = arenaDe(usr, dia, sesion.perfiles);
        const quedan = ARENA.combatesDia - a.combates;
        const retables = retablesArena(a.puesto);
        const reinicio = diasParaReinicio(dia);
        const nombreDe = (uid, k) => (uid === usr.uid ? (usr.nombre || 'Tú') : esBotArena(uid) ? nombreBotArena(Number(uid.slice(4))) : sesion.perfiles[uid]?.nombre || nombreBotArena(k));
        const mios = c.equipoPartido().slice(0, ARENA.formato);
        const rivalArena = (k) => rivalDe(ocupanteArena(a.orden[k - 1], k, a.semana), 'alineacion', ARENA.formato);
        // El más débil a tu alcance (menor media de equipo)
        const debil = retables.length ? [...retables].sort((x, y) => rivalArena(x).media - rivalArena(y).media)[0] : null;
        const filaReto = (k) => {
            const p = ocupanteArena(a.orden[k - 1], k, a.semana), rv = rivalArena(k);
            return `<li class="cc-fila cc-rank-fila cc-arena-reto ${k === debil ? 'debil' : ''}"><b class="cc-rank-lugar">${k}</b><span class="cc-rank-avatar">${bustoCuenta(p.uid || 'x', aparienciaDe(p))}</span><span class="cc-fila-texto"><b>${esc(p.nombre || 'Sin nombre')}${k === debil ? ' <span class="cc-etiqueta oferta">El más débil</span>' : ''}</b><small>${p.bot ? 'Rival de práctica' : `Nivel ${p.nivelCuenta || 1}`} · sube ${a.puesto - k} ${a.puesto - k === 1 ? 'lugar' : 'lugares'} · media ${Math.round(rv.media)}</small>${barraPronostico(mios, rv.jugadores)}</span>
            <button class="btn chico" data-accion="arena-ver" data-id="${k}" aria-pressed="${arenaVer === k}"><i class="fa-solid fa-eye"></i> Equipo</button>
            ${boton('arena-jugar', '<i class="fa-solid fa-forward-fast"></i> Simular', quedan <= 0 ? 'Vuelve mañana' : arenaSimulando ? 'Simulando…' : '', `data-id="${k}"`)}</li>
            ${arenaVer === k ? `<li class="cc-arena-equipo"><ul class="cc-lista cc-lista-2">${rv.jugadores.map((j, i) => `<li class="cc-fila"><span class="cc-fila-texto"><b>${i === 0 ? '<i class="fa-solid fa-hand"></i> ' : ''}${esc(j.nombre)}</b><small>Media ${Math.round(j.media || 0)} · TIR ${Math.round(j.tiro || 0)} · DEF ${Math.round(j.defensa || 0)} · POR ${Math.round(j.porteria || 0)}</small></span></li>`).join('')}</ul></li>` : ''}`;
        };
        const espacios = a.orden.map((uid, i) => {
            const k = i + 1, yo = uid === usr.uid;
            return `<li class="cc-arena-espacio ${yo ? 'mio' : retables.includes(k) ? 'alcance' : ''} ${k > ARENA.puestos ? 'fuera' : ''}"><b>${k}</b><span>${esc(nombreDe(uid, k))}</span>${yo ? '<span class="cc-etiqueta especial">Tú</span>' : ''}</li>`;
        }).join('');
        // Pantalla dividida: a quién puedes retar siempre a la vista; tabla e info en pestañas
        const html = secciones.dividido({
            izquierda: `${debil && quedan > 0 ? boton('arena-jugar', `<i class="fa-solid fa-feather"></i> Retar al más débil a tu alcance (puesto ${debil})`, arenaSimulando ? 'Simulando…' : '', `data-id="${debil}"`, 'ok') : ''}
          ${retables.length ? `<h3 class="cc-subtitulo">Puedes retar</h3><ul class="cc-lista">${[...retables].reverse().map(filaReto).join('')}</ul>` : '<p class="nota"><i class="fa-solid fa-crown"></i> ¡Eres el número 1! Defiende tu lugar hasta el lunes.</p>'}`,
            pestanas: [
                { id: 'info', icono: 'fa-circle-info', texto: 'Tu puesto y reglas', inicio: true, html: `${hero({ icono: 'fa-ranking-star', titulo: `Puesto ${a.puesto}`, sub: `Arena semanal · mejor puesto ${a.mejor > ARENA.puestos ? '—' : a.mejor} · se reinicia en ${reinicio} ${reinicio === 1 ? 'día' : 'días'}`, tono: 'azul', dato: `${quedan}/${ARENA.combatesDia}`, datoSub: 'combates hoy' })}
          <p class="nota">Tabla de <b>${ARENA.puestos} puestos</b>: empiezas cada semana en el ${ARENA.inicio} y solo puedes retar hasta <b>${ARENA.alcance} lugares arriba</b> de ti. Los partidos son de 4 contra 4 y <b>se simulan solos</b>. Si ganas, cambias de puesto con tu rival. Ganar: ${ARENA.puntosGana} puntos de arena; perder: ${ARENA.puntosPierde}. Hoy te quedan <b>${quedan}</b> de ${ARENA.combatesDia}.</p>
          <button class="btn" data-accion="tienda" data-id="arena"><i class="fa-solid fa-store"></i> Tienda de arena</button>` },
                { id: 'tabla', icono: 'fa-list-ol', texto: `Los ${ARENA.puestos} puestos`, html: `<h3 class="cc-subtitulo">Los ${ARENA.puestos} puestos ${secciones.botonCompacto()}</h3>
          <ol class="cc-arena-tabla">${espacios}</ol>` },
            ],
        });
        return { titulo: 'Arena', html };
    }

    /** Reta al puesto `objetivo` (hasta 10 arriba): el partido se simula solo y, si ganas, cambias de lugar. */
    async function jugarArena(objetivo) {
        if (arenaSimulando) return;
        const usr = u(), dia = hoy(), a = arenaDe(usr, dia, sesion.perfiles);
        if (a.combates >= ARENA.combatesDia || !retablesArena(a.puesto).includes(objetivo)) return;
        sonar('boton');
        const perfil = ocupanteArena(a.orden[objetivo - 1], objetivo, a.semana);
        const rival = rivalDe(perfil, 'alineacion', ARENA.formato);
        const mios = c.equipoPartido().slice(0, ARENA.formato);
        arenaSimulando = true;
        secciones.pintar();
        toast(`<i class="fa-solid fa-forward-fast"></i> Simulando contra <b>${esc(rival.nombre)}</b>…`);
        try {
            await new Promise(res => setTimeout(res, ESPERA_SIMULACION));
            await c.simulados(async (alPartido) => {
                const r = simularTurnos({
                    mios, rivales: rival.jugadores, formacion: '2-1', formacionRival: '2-1', semilla: (Date.now() >>> 0) ^ (objetivo * 7919),
                    energiaInicial: usr.energiaInicial || 3, nivelCuenta: usr.nivelCuenta, nivel: 3,
                });
                const gano = r.resultado.ganador === 0;
                const [gf, gc] = r.goles;
                alPartido({ gano, nivel: 3, golesFavor: gf, golesContra: gc, golesPor: r.golesPor, jugadas: r.gacha?.usadas?.[0] || 0 });
                const actual = u(), estado = { ...arenaDe(actual, dia, sesion.perfiles), orden: a.orden, puesto: a.puesto, semana: a.semana };
                const res = resultadoArena(estado, objetivo, gano, dia);
                if (!res) return;
                const g = ganar(actual, { puntosArena: res.puntosArena });
                await sesion.guardarLocal({ ...g.usuario, progreso: { ...g.usuario.progreso, arena: res.arena, records: actualizarRecords(g.usuario.progreso.records, { arenaPuesto: res.puesto }).records } }, { evento: true });
                c.finUnico(gano ? '¡Victoria en la arena!' : 'Derrota en la arena',
                    `${gf}–${gc} contra ${rival.nombre}.${resumenGoles(r)} ${gano ? `Subes del puesto ${res.antes} al ${res.puesto}; ${rival.nombre} baja al ${res.antes}.` : `Sigues en el puesto ${res.puesto}.`} +${res.puntosArena} puntos de arena.`, gano, 'arena');
            });
        } finally {
            arenaSimulando = false;
        }
    }

    // ------------------------------------------------------------ Ranking (nivel 5)

    function miPerfil() {
        const usr = u();
        return { uid: usr.uid, nombre: usr.nombre || 'Tú', nivelCuenta: usr.nivelCuenta, poderTotal: usr.poderTotal || 0, arena: arenaDe(usr, hoy(), sesion.perfiles).puesto, arenaSemana: arenaDe(usr, hoy(), sesion.perfiles).semana, club: sesion.club?.id || null };
    }
    /** Poder de un jugador como en su carta, con la media del catálogo (null si no está; el MVP con su categoría). */
    function poderDe(id, j) {
        const b = sesion.porId().get(id);
        return b ? poderJugador(b.media, { ...j, mvp: j.mvp || b.mvp?.categoria }) : null;
    }
    /** Ranking ya armado para pintarlo igual en las tres pestañas: { lista, mio, total } con nombre, detalle y avatar. */
    function rankingVista(campo) {
        const usr = u();
        if (campo === 'jugadores') {
            const yo = { uid: usr.uid, nombre: usr.nombre || 'Tú', alineacion: (usr.alineacion || []).map(id => ({ id, ...usr.jugadores[id] })),
                alineacionB: (usr.alineacionB || []).map(id => ({ id, ...usr.jugadores[id] })) };
            const r = rankingJugadores(sesion.perfiles, yo, poderDe);
            const vista = (x) => x && ({ ...x, nombre: base(x.id).nombre, detalle: `de ${x.uid === usr.uid ? 'ti' : x.dueno} · ${x.categoria || 'C'} Nv. ${x.nivel}`,
                avatar: `<span class="cc-rank-avatar cat-${esc(x.categoria || 'C')}">${bustoJugador(base(x.id), { categoria: x.categoria })}</span>` });
            return { lista: r.lista.map(vista), mio: vista(r.mio), total: r.total };
        }
        const r = ranking(sesion.perfiles, miPerfil(), campo, 50, arenaDe(usr, hoy(), sesion.perfiles).semana);
        const vista = (x) => x && ({ ...x, detalle: `Nivel ${x.nivelCuenta}`, avatar: `<span class="cc-rank-avatar">${bustoCuenta(x.uid || 'x', aparienciaDe(x))}</span>` });
        return { lista: r.lista.map(vista), mio: vista(r.mio), total: r.total };
    }
    function pintarRanking() {
        const usr = u();
        if (!desbloqueado(usr.nivelCuenta, 'ranking')) return { titulo: 'Ranking', html: candado(textoCandado('ranking')) };
        if (rankingCampo === 'arena' && !desbloqueado(usr.nivelCuenta, 'arena')) rankingCampo = 'poder';
        const r = rankingVista(rankingCampo);
        const icono = { arena: '<i class="fa-solid fa-ranking-star"></i>', jugadores: '<i class="fa-solid fa-fire"></i>' }[rankingCampo] || '<i class="fa-solid fa-bolt"></i>';
        const valorTxt = (x) => (rankingCampo === 'arena' ? (x.valor > ARENA.puestos ? '—' : `#${x.valor}`) : fmt(x.valor));
        // En el de jugadores la fila es tuya si el jugador es tuyo (puedes tener varios en la lista)
        const tuyo = (x) => x.uid === usr.uid;
        const fila = (x, i = 0) => `<li class="cc-fila cc-rank-fila cc-entrar ${tuyo(x) ? 'mio' : ''}" style="--i:${Math.min(i, 12)}">
            <b class="cc-rank-lugar">${x.lugar}</b>${x.avatar}
            <span class="cc-rank-nombre"><b>${esc(x.nombre)}${tuyo(x) ? ' <span class="cc-etiqueta especial">Tú</span>' : ''}</b><small>${esc(x.detalle)}</small></span>
            <b class="cc-rank-valor">${icono} ${valorTxt(x)}</b></li>`;
        // Podio: 2.º a la izquierda, 1.º al centro y más alto, 3.º a la derecha
        const podio = [r.lista[1], r.lista[0], r.lista[2]].map((x, k) => x ? `<div class="cc-podio-lugar l${x.lugar} ${tuyo(x) ? 'mio' : ''}">
            ${x.lugar === 1 ? '<i class="fa-solid fa-crown cc-podio-corona"></i>' : ''}${x.avatar}
            <b class="cc-podio-nombre">${esc(x.nombre)}</b><small>${icono} ${valorTxt(x)}</small>
            ${rankingCampo === 'jugadores' ? `<small class="cc-podio-dueno">${esc(x.uid === usr.uid ? 'Tuyo' : x.dueno)}</small>` : ''}
            <span class="cc-podio-base"><b>${x.lugar}</b></span></div>` : `<div class="cc-podio-lugar vacio l${[2, 1, 3][k]}"><span class="cc-podio-base"><b>${[2, 1, 3][k]}</b></span></div>`).join('');
        const sube = faltaParaSubir(r);
        const jug = rankingCampo === 'jugadores';
        if (sube && jug) sube.dueno = r.lista[sube.lugar - 1]?.uid === usr.uid ? 'ti' : r.lista[sube.lugar - 1]?.dueno;
        const quien = jug && r.mio ? `Tu mejor jugador, ${esc(r.mio.nombre)}` : 'Tu lugar';
        const pestana = (campo, ico, texto) => `<button class="cc-pestana ${rankingCampo === campo ? 'on' : ''}" data-accion="ranking-campo" data-id="${campo}"><i class="fa-solid ${ico}"></i> ${texto}</button>`;
        // Pantalla dividida: el podio y tu lugar a la izquierda; qué ranking ver y la lista a la derecha
        const html = secciones.dividido({
            izquierda: `<div class="cc-rank-cabeza">
            <div class="cc-podio">${podio}</div>
            <div class="cc-panel cc-rank-tu">
              <small>${quien}</small>${r.mio ? `<b class="cc-rank-tu-lugar">${r.mio.lugar}<small> de ${fmt(r.total)}</small></b>
              ${sube ? `<span class="cc-rank-sube"><i class="fa-solid fa-arrow-trend-up"></i> ${jug ? 'Le' : 'Te'} faltan <b>${fmt(sube.falta)}</b>${rankingCampo === 'arena' ? (sube.falta === 1 ? ' puesto' : ' puestos') : ''} para pasar a ${esc(sube.nombre)}${jug ? ` de ${esc(sube.dueno)}` : ''} (${sube.lugar}.º)</span>` : `<span class="cc-rank-sube"><i class="fa-solid fa-crown"></i> ¡${jug ? 'Va' : 'Vas'} primero!</span>`}` : '<b class="cc-rank-tu-lugar">—</b>'}
              <button class="btn chico" data-accion="resumen-bajar"><i class="fa-solid fa-cloud-arrow-down"></i> Buscar resumen nuevo</button>
            </div>
          </div>`,
            pestanas: [{ id: 'lista', icono: 'fa-list-ol', texto: 'Lista', html: `<div class="cc-pestanas">
            ${pestana('poder', 'fa-bolt', 'Poder del equipo')}
            ${pestana('jugadores', 'fa-fire', 'Jugadores más poderosos')}
            ${desbloqueado(usr.nivelCuenta, 'arena') ? pestana('arena', 'fa-ranking-star', 'Puesto en la arena') : ''}${secciones.botonCompacto()}</div>
          <ol class="cc-lista cc-rank-lista">${r.lista.slice(3).map(fila).join('')}</ol>
          ${r.mio && r.mio.lugar > r.lista.length ? `<ul class="cc-lista cc-rank-lista">${fila(r.mio)}</ul>` : ''}
          <p class="nota">${rankingCampo === 'jugadores'
            ? 'Cada jugador titular de cada usuario cuenta aparte: el mismo jugador puede salir varias veces, una por cada usuario que lo tiene, con su propio nivel y estrellas. '
            : ''}Se arma con el resumen diario de los demás (se baja 1 vez al día).</p>` }],
        });
        return { titulo: 'Ranking del gacha', html };
    }

    // ------------------------------------------------------------ Amigos: ayuda (nivel 9)

    function listaAmigos() {
        const delClub = (sesion.club?.miembros || []).filter(m => m.uid !== u().uid && m.perfil).map(m => ({ ...m.perfil, uid: m.uid, delClub: true }));
        const otros = Object.values(sesion.perfiles).filter(p => !delClub.some(x => x.uid === p.uid))
            .sort((a, b) => (b.poderTotal || 0) - (a.poderTotal || 0)).slice(0, 30);
        return [...delClub, ...otros];
    }
    function pintarAmigos() {
        const usr = u();
        if (!desbloqueado(usr.nivelCuenta, 'ayuda')) return { titulo: 'Ayuda de amigos', html: candado(textoCandado('ayuda')) };
        const pend = ayudaPendiente(usr, hoy());
        if (pend) {
            return { titulo: 'Ayuda de amigos', html: `<p class="nota"><i class="fa-solid fa-handshake"></i> <b>${esc(base(pend.jugador.id).nombre)}</b> (de ${esc(pend.de)}, ${esc(pend.jugador.categoria)} nivel ${pend.jugador.nivel}) juega contigo en tu siguiente partido o Copa: entra por tu jugador de campo más débil.</p>` };
        }
        if (!ayudaDisponible(usr, hoy())) return { titulo: 'Ayuda de amigos', html: '<p class="nota">Ya usaste la ayuda de hoy. Vuelve mañana.</p>' };
        const amigos = listaAmigos();
        if (amigoVisto) {
            const p = amigos.find(x => x.uid === amigoVisto);
            if (p) {
                return { titulo: p.nombre || 'Amigo', html: `<p class="nota">Elige a quién te presta para tu siguiente partido (1 al día).</p>
                  <ul class="cc-lista cc-lista-2">${(p.alineacion || []).map((j, k) => filaJugador(j.id, j, `<button class="btn chico primario" data-accion="ayuda-pedir" data-id="${esc(p.uid)}" data-k="${k}">Pedir</button>`)).join('')}</ul>
                  <button class="btn" data-accion="ayuda-volver"><i class="fa-solid fa-arrow-left"></i> Otros amigos</button>` };
            }
        }
        const html = `${hero({ icono: 'fa-handshake', titulo: 'Ayuda de amigos', sub: 'Un jugador prestado al día', tono: 'ok' })}
          <p class="nota">Pide prestado un jugador de un compañero de club o de otro usuario: juega contigo en tu siguiente partido o Copa.</p>
          ${amigos.length ? `<ul class="cc-lista">${amigos.map(p => `<li class="cc-fila"><span class="cc-rank-avatar">${bustoCuenta(p.uid || 'x', aparienciaDe(p))}</span><span class="cc-fila-texto"><b>${esc(p.nombre || 'Sin nombre')}</b><small>${p.delClub ? 'De tu club · ' : ''}Nivel ${p.nivelCuenta || 1} · poder ${fmt(p.poderTotal || 0)}</small></span>
            <button class="btn chico" data-accion="ayuda-ver" data-id="${esc(p.uid)}">Ver equipo</button></li>`).join('')}</ul>` : '<p class="nota">Todavía no bajas perfiles de otros usuarios: el resumen llega una vez al día.</p>'}`;
        return { titulo: 'Ayuda de amigos', html };
    }

    // ------------------------------------------------------------ Club (20), jefe (24) y guerra (32)

    async function cargarClub(forzar = false) {
        if (estadoClub.cargando || (!forzar && estadoClub.leido)) return;
        estadoClub.cargando = true;
        const r = await sesion.leerClub();
        estadoClub = { ...estadoClub, cargando: false, leido: true, error: r.ok ? '' : mensajeError(r) };
        if (r.ok && sesion.club && desbloqueado(u().nivelCuenta, 'guerra')) {
            const g = await sesion.guerra();
            estadoClub.guerra = g.ok ? g.datos : null;
        }
        if (secciones.actual.tipo === 'club') secciones.pintar();
    }

    function pintarClub() {
        const usr = u();
        if (!desbloqueado(usr.nivelCuenta, 'club')) return { titulo: 'Club', html: candado(textoCandado('club')) };
        cargarClub();
        const cl = sesion.club;
        const aviso = estadoClub.error ? `<p class="gacha-motivo">${esc(estadoClub.error)}</p>` : '';
        if (!cl) {
            return { titulo: 'Club', html: `${aviso}${hero({ icono: 'fa-shield-heart', titulo: 'Clubes', sub: 'Juega en equipo', tono: 'azul' })}<p class="nota">Únete a un club con su código o crea el tuyo (hasta ${CLUB.maxMiembros} miembros). Con club tienes jefe de club (nivel 24), guerra de clubes (nivel 32) y su tienda.</p>
              <div class="gacha-form-linea"><input id="gacha-club-codigo" class="gacha-input" maxlength="6" placeholder="Código del club" autocapitalize="characters" autocomplete="off"><button class="btn primario" data-accion="club-unirse">Unirme</button></div>
              <div class="gacha-form-linea"><input id="gacha-club-nombre" class="gacha-input" maxlength="20" placeholder="Nombre de tu club" autocomplete="off"><button class="btn" data-accion="club-crear">Crear club</button></div>
              <p class="nota">Necesita internet. Si ya llegaste al nivel 20 pero el servidor no lo sabe, guarda en la nube desde tu perfil.</p>` };
        }
        const jefe = cl.jefe || { vida: JEFE.vida, danos: {}, dias: {}, cobrados: {} };
        const yaPego = jefe.dias?.[usr.uid] === new Date().toISOString().slice(0, 10);
        const jefeHtml = !desbloqueado(usr.nivelCuenta, 'jefeClub') ? candado(textoCandado('jefeClub')) : `
          <i class="gacha-barra gacha-vida" style="--v:${Math.round(Math.max(0, jefe.vida) / JEFE.vida * 100)}%"></i>
          <p class="nota">Vida: ${fmt(Math.max(0, jefe.vida))} de ${fmt(JEFE.vida)} · tu daño esta semana: ${fmt(jefe.danos?.[usr.uid] || 0)}. Cada miembro le pega 1 vez al día jugando un partido (más goles, más daño).</p>
          ${jefe.vida > 0 ? boton('jefe-jugar', '<i class="fa-solid fa-dragon"></i> Pegarle al jefe', yaPego ? 'Ya le pegaste hoy' : '')
            : boton('jefe-cobrar', '<i class="fa-solid fa-gift"></i> Cobrar el bono del jefe', jefe.cobrados?.[usr.uid] ? 'Ya lo cobraste' : !jefe.danos?.[usr.uid] ? 'Solo cobran los que le pegaron' : '')}`;
        const g = estadoClub.guerra;
        const guerraHtml = !desbloqueado(usr.nivelCuenta, 'guerra') ? candado(textoCandado('guerra')) : !g ? esqueletoFilas(3, 'Cargando la guerra…') : !g.rival
            ? '<p class="nota">Esta semana tu club no tiene rival (hacen falta al menos 2 clubes).</p>' : `
          <p class="nota"><b>${esc(cl.nombre)}</b> ${fmt(g.puntos)} – ${fmt(g.rival.puntos)} <b>${esc(g.rival.nombre)}</b></p>
          <p class="nota">Partido doble (tus dos equipos contra los de un miembro del club rival). Ganar: +${GUERRA.puntosGana} puntos para tu club y ${GUERRA.tokensGana} tokens de guerra; perder: +${GUERRA.puntosPierde} y ${GUERRA.tokensPierde}. ${GUERRA.combatesDia} al día.</p>
          ${boton('guerra-jugar', '<i class="fa-solid fa-flag"></i> Combate de guerra', (usr.alineacionB || []).length !== POR_EQUIPO ? 'Arma tu segundo equipo en Partido doble' : '')}
          <button class="btn" data-accion="tienda" data-id="guerra"><i class="fa-solid fa-store"></i> Tienda de guerra</button>`;
        // Pantalla dividida: tu club y sus miembros a la izquierda; jefe, guerras y tienda en pestañas
        const html = secciones.dividido({
            izquierda: `${aviso}${hero({ icono: 'fa-shield-heart', titulo: esc(cl.nombre), sub: 'Tu club', tono: 'azul', dato: `${cl.miembros.length}/${CLUB.maxMiembros}`, datoSub: 'miembros',
            chips: `<span class="cc-etiqueta especial">Código ${esc(cl.id)}</span><button class="btn chico" data-accion="club-copiar"><i class="fa-solid fa-copy"></i> Copiar</button>` })}
          <h3 class="titulo-top">Miembros (${cl.miembros.length}/${CLUB.maxMiembros})</h3>
          <ul class="cc-lista cc-lista-2">${cl.miembros.map(m => `<li class="cc-fila ${m.uid === usr.uid ? 'mio' : ''}"><span class="cc-rank-avatar">${bustoCuenta(m.uid || 'x', aparienciaDe(m))}</span><span class="cc-fila-texto"><b>${m.uid === cl.lider ? '<i class="fa-solid fa-crown"></i> ' : ''}${esc(m.perfil?.nombre || (m.uid === usr.uid ? usr.nombre || 'Tú' : 'Sin subir todavía'))}</b><small>${m.perfil ? `Nivel ${m.perfil.nivelCuenta} · poder ${fmt(m.perfil.poderTotal || 0)}` : ''}</small></span></li>`).join('')}</ul>`,
            pestanas: [
                { id: 'jefe', icono: 'fa-dragon', texto: 'Jefe de club', inicio: true, html: `<h3 class="titulo-top">Jefe de club</h3>${jefeHtml}` },
                { id: 'recursos', icono: 'fa-chess-board', texto: 'Guerra de recursos', html: `<h3 class="titulo-top">Guerra de recursos</h3>
          <p class="nota">Todos los clubes contra todos por 100 posiciones que producen diamantes, monedas y más cada hora para todo el club.</p>
          ${desbloqueado(usr.nivelCuenta, 'guerraRecursos') ? '<button class="btn primario" data-accion="abrir-guerra-recursos"><i class="fa-solid fa-chess-board"></i> Ir a la guerra de recursos</button>' : candado(textoCandado('guerraRecursos'))}` },
                { id: 'guerra', icono: 'fa-shield-halved', texto: 'Guerra de clubes', html: `<h3 class="titulo-top">Guerra de clubes</h3>${guerraHtml}` },
                { id: 'tienda', icono: 'fa-store', texto: 'Tienda y salir', html: `<h3 class="titulo-top">Tienda</h3><button class="btn" data-accion="tienda" data-id="club"><i class="fa-solid fa-store"></i> Tienda de club</button>
          <button class="btn fantasma" data-accion="club-salir"><i class="fa-solid fa-right-from-bracket"></i> Salir del club</button>` },
            ],
        });
        // Tema del club: su color (el mismo del mapa de la guerra) tiñe la sección
        return { titulo: 'Club', html: `<div class="cc-tema-club" style="--club:${colorClub(cl.id)}">${html}</div>` };
    }

    /** Equipo del jefe de la semana: los mejores del catálogo, en una categoría arriba de la tuya. */
    function equipoJefe() {
        const usr = u(), cat = [...sesion.catalogo].filter(j => !usr.alineacion.includes(j.id)).sort((a, b) => b.media - a.media).slice(0, POR_EQUIPO);
        const mios = usr.alineacion.map(id => usr.jugadores[id]);
        const tope = Math.max(...mios.map(j => ORDEN_CAT.indexOf(j.categoria)));
        const categoria = ORDEN_CAT[Math.min(ORDEN_CAT.length - 1, tope + 1)];
        const nivel = Math.max(...mios.map(j => j.nivel));
        const jugadores = ordenarConPortero(cat.map(b => jugadorParaPartido(b, { ...nuevoJugador(), categoria, nivel }, c.mediaDe, { nivelCuenta: usr.nivelCuenta })));
        return { nombre: 'Jefe de club', lema: `Todos contra el jefe · ${categoria} nivel ${nivel}`, jugadores, media: mediaEquipo(jugadores) };
    }

    function jugarJefe() {
        sonar('boton');
        c.unPartido({
            rival: equipoJefe(), nivel: 5, titulo: 'Jefe de club',
            alTerminar: async ({ campeon: gano, abandono }) => {
                if (abandono) return secciones.abrir('club');
                const ult = c.resultadoUltimo();
                const r = await sesion.golpeJefe(!!gano, ult?.golesFavor || 0);
                if (!r.ok) { c.finUnico('Jefe de club', `No se registró el golpe: ${mensajeError(r)}`, false, 'club'); return; }
                const g = ganar(u(), r.datos.premio);
                await sesion.guardarLocal(g.usuario, { evento: true });
                estadoClub.leido = false;
                c.finUnico(gano ? '¡Golpe al jefe!' : 'El jefe aguantó', `Le hiciste ${fmt(r.datos.dano)} de daño (le queda ${fmt(Math.max(0, r.datos.jefe.vida))}) · +${fmt(g.dado.monedasClub || 0)} monedas de club.`, !!gano, 'club');
            },
        });
    }

    // ------------------------------------------------------------ Partido doble (28)

    function pintarDoble() {
        const usr = u();
        if (!desbloqueado(usr.nivelCuenta, 'partidoDoble')) return { titulo: 'Partido doble', html: candado(textoCandado('partidoDoble')) };
        const banca = Object.keys(usr.jugadores).filter(id => !usr.alineacion.includes(id));
        const b = usr.alineacionB || [];
        if (dobleElegidos) {
            return { titulo: 'Equipo B', html: `<p class="nota">Elige 6 que no estén en tu equipo A (el primero es el portero). ${dobleElegidos.length}/6.</p>
              <ul class="cc-lista cc-lista-2">${banca.map(id => filaJugador(id, usr.jugadores[id], `${dobleElegidos[0] === id ? '<span class="cc-etiqueta"><i class="fa-solid fa-hand"></i> Portero</span>' : ''}<button class="btn chico ${dobleElegidos.includes(id) ? 'primario' : ''}" data-accion="doble-elegir" data-id="${esc(id)}">${dobleElegidos.includes(id) ? 'Quitar' : 'Elegir'}</button>`, dobleElegidos.includes(id) ? 'mio' : '')).join('')}</ul>
              ${boton('doble-guardar', 'Guardar equipo B', dobleElegidos.length === POR_EQUIPO ? '' : 'Faltan jugadores')}` };
        }
        // Pantalla dividida: tu equipo B a la izquierda; jugar (con los botones juntos) y reglas en pestañas
        const html = secciones.dividido({
            izquierda: `<h3 class="titulo-top">Tu equipo B</h3>
          ${b.length === POR_EQUIPO ? `<ol class="cc-lista cc-lista-2">${b.map(id => filaJugador(id, usr.jugadores[id])).join('')}</ol>`
            : `<ol class="cc-doble-vacios" aria-label="Equipo B vacío">${Array.from({ length: POR_EQUIPO }, (_, i) => `<li><i class="fa-solid ${i === 0 ? 'fa-hand' : 'fa-user-plus'}"></i><small>${i === 0 ? 'Portero' : `Jugador ${i + 1}`}</small></li>`).join('')}</ol>
              <p class="nota">${banca.length >= POR_EQUIPO ? 'Todavía no lo armas: usa «Armar equipo B» o «Armar automático».' : `Necesitas 12 jugadores (tienes ${Object.keys(usr.jugadores).length}): recluta con fragmentos.`}</p>`}`,
            pestanas: [
                { id: 'jugar', icono: 'fa-futbol', texto: 'Jugar', inicio: true, html: `${hero({ icono: 'fa-people-arrows', titulo: 'Partido doble', sub: 'A contra A y B contra B', tono: 'especial', dato: b.length === POR_EQUIPO ? '12' : `${b.length}/6`, datoSub: b.length === POR_EQUIPO ? 'jugadores' : 'equipo B' })}
          <div class="cc-doble-botones">${boton('doble-armar', '<i class="fa-solid fa-people-arrows"></i> Armar equipo B', banca.length >= POR_EQUIPO ? '' : 'Te faltan jugadores en la banca')}
          ${boton('doble-auto', '<i class="fa-solid fa-wand-magic-sparkles"></i> Armar automático', banca.length >= POR_EQUIPO ? '' : 'Te faltan jugadores en la banca', '', 'ok')}
          ${boton('doble-jugar', '<i class="fa-solid fa-futbol"></i> Jugar partido doble', b.length === POR_EQUIPO ? '' : 'Arma tu equipo B primero')}</div>` },
                { id: 'info', icono: 'fa-circle-info', texto: 'Cómo funciona', html: `<p class="nota">Partido de 12: tu equipo A contra su A y tu equipo B contra su B, uno tras otro. Gana quien gane los dos o, si quedan 1 y 1, el de más goles sumados. Lo usa también la guerra de clubes.</p>` },
            ],
        });
        return { titulo: 'Partido doble', html };
    }

    /** Equipo B para el partido (mismo cálculo que el A, con su química). */
    const equipoB = () => c.equipoPartido(u().alineacionB);

    /** Juega A contra A y luego B contra B; `alFinal(gano, [r1, r2])`. */
    function partidoDoble(perfil, titulo, alFinal, volverA) {
        const resultados = [];
        const segundo = () => c.unPartido({
            equipo: equipoB(), rival: rivalDe(perfil, 'alineacionB'), nivel: 4, titulo: `${titulo} · equipo B`,
            alTerminar: async ({ abandono }) => {
                if (abandono) return secciones.abrir(volverA);
                resultados.push(c.resultadoUltimo());
                await alFinal(resultadoDoble(resultados[0], resultados[1]), resultados);
            },
        });
        c.unPartido({
            rival: rivalDe(perfil, 'alineacion'), nivel: 4, titulo: `${titulo} · equipo A`,
            alTerminar: async ({ abandono }) => {
                if (abandono) return secciones.abrir(volverA);
                resultados.push(c.resultadoUltimo());
                segundo();
            },
        });
    }
    const marcadorDoble = (rs) => rs.map((r, i) => `${i ? 'B' : 'A'} ${r.golesFavor}-${r.golesContra}`).join(' · ');

    function jugarDoble() {
        sonar('boton');
        const perfiles = Object.values(sesion.perfiles).filter(p => p.alineacionB?.length === POR_EQUIPO);
        const perfil = perfiles.length ? perfiles[Math.floor(Math.random() * perfiles.length)] : bots(1, `doble-${Date.now()}`)[0];
        partidoDoble(perfil, 'Partido doble', async (gano, rs) => {
            c.finUnico(gano ? '¡Ganaste el partido doble!' : 'Perdiste el partido doble', `${marcadorDoble(rs)} contra ${perfil.nombre}.`, gano, 'doble');
        }, 'doble');
    }

    async function jugarGuerra() {
        const g = estadoClub.guerra;
        const rivales = (g?.rival?.miembros || []).filter(m => m.perfil?.alineacion?.length === POR_EQUIPO);
        if (!rivales.length) { toast('El club rival todavía no tiene equipos subidos a la nube'); return; }
        sonar('boton');
        const m = rivales[Math.floor(Math.random() * rivales.length)];
        partidoDoble({ ...m.perfil, uid: m.uid }, 'Guerra de clubes', async (gano, rs) => {
            const r = await sesion.combateGuerra(gano);
            if (!r.ok) { c.finUnico('Guerra de clubes', `${marcadorDoble(rs)} · no se registró: ${mensajeError(r)}`, false, 'club'); return; }
            const gn = ganar(u(), r.datos.premio);
            await sesion.guardarLocal(gn.usuario, { evento: true });
            estadoClub.leido = false;
            c.finUnico(gano ? '¡Victoria para tu club!' : 'Derrota en la guerra', `${marcadorDoble(rs)} contra ${m.perfil.nombre} · tu club suma ${fmt(r.datos.puntos)} · +${fmt(gn.dado.tokensGuerra || 0)} tokens de guerra.`, gano, 'club');
        }, 'club');
    }

    // ------------------------------------------------------------ Duelo 1 vs 1 (nivel 3)

    function pintarDuelo() {
        const usr = u();
        if (!desbloqueado(usr.nivelCuenta, 'duelo')) return { titulo: 'Duelo 1 vs 1', html: candado(textoCandado('duelo')) };
        const n = duelosHoy(usr, hoy());
        const mios = Object.keys(usr.jugadores).sort((a, b) => base(b).media - base(a).media);
        const hero0 = hero({ icono: 'fa-person-running', titulo: 'Duelo 1 vs 1', sub: 'Tanda de penales mano a mano', tono: 'accion', dato: `${n}/${DUELO.porDia}`, datoSub: 'hoy' });
        if (dueloJugador && usr.jugadores[dueloJugador]) {
            // Paso 2: elige rival entre 3 propuestos (uno más débil, uno parejo y uno más fuerte)
            const rivales = rivalesDuelo(dueloJugador), yo = c.equipoPartido([dueloJugador])[0];
            const nivel = ['Más débil', 'Parejo', 'Más fuerte'];
            return { titulo: 'Duelo 1 vs 1', html: `${hero0}
              <p class="nota">Tu jugador: <b>${esc(base(dueloJugador).nombre)}</b> (tiro ${Math.round(yo.tiro)}, portería ${Math.round(yo.porteria)}). Elige a tu rival:</p>
              <ul class="cc-lista">${rivales.map((x, i) => `<li class="cc-fila"><span class="cc-fila-busto">${bustoJugador(x.base)}</span><span class="cc-fila-texto"><b>${esc(x.base.nombre)} <span class="cc-etiqueta ${i === 0 ? 'oferta' : i === 2 ? 'especial' : ''}">${nivel[i]}</span></b><small>Tiro ${Math.round(x.jugador.tiro)} · portería ${Math.round(x.jugador.porteria)} · media ${Math.round(x.base.media)}</small></span>
                ${boton('duelo-rival', '<i class="fa-solid fa-futbol"></i> Retar', n >= DUELO.porDia ? 'Vuelve mañana' : '', `data-id="${esc(x.base.id)}"`)}</li>`).join('')}</ul>
              <button class="btn" data-accion="duelo-cambiar"><i class="fa-solid fa-arrow-left"></i> Elegir otro jugador</button>` };
        }
        const html = `${hero0}
          <p class="nota">Tu jugador tira y también ataja contra el de un rival. Ganar da XP y monedas como un partido. Elige a tu jugador y luego a tu rival entre 3:</p>
          <ul class="cc-lista cc-lista-2">${mios.map(id => filaJugador(id, usr.jugadores[id], boton('duelo-elegir', '<i class="fa-solid fa-futbol"></i> Elegir', n >= DUELO.porDia ? 'Vuelve mañana' : '', `data-id="${esc(id)}"`))).join('')}</ul>`;
        return { titulo: 'Duelo 1 vs 1', html };
    }

    /** 3 rivales para el duelo (los mismos durante el día): uno de media más baja, uno parecido y uno más alto. */
    function rivalesDuelo(id) {
        const usr = u(), j = usr.jugadores[id], m = base(id).media;
        const r = azarTexto(`duelo-${hoy()}-${usr.uid}-${id}-${duelosHoy(usr, hoy())}`);
        const cat = [...sesion.catalogo].filter(x => x.id !== id);
        const franja = (desde, hasta) => { const l = cat.filter(x => x.media - m >= desde && x.media - m < hasta); return l.length ? l[Math.floor(r() * l.length)] : null; };
        const cerca = [...cat].sort((a, b) => Math.abs(a.media - m) - Math.abs(b.media - m));
        const elegidos = [franja(-12, -3) || cerca[2] || base(id), franja(-3, 3) || cerca[0] || base(id), franja(3, 12) || cerca[1] || base(id)];
        return elegidos.map(b => ({ base: b, jugador: jugadorParaPartido(b, { ...nuevoJugador(), categoria: j.categoria, nivel: j.nivel }, c.mediaDe, { nivelCuenta: usr.nivelCuenta }) }));
    }

    function jugarDuelo(id, rivalId) {
        sonar('boton');
        const yo = c.equipoPartido([id])[0];
        const elegido = rivalesDuelo(id).find(x => x.base.id === rivalId) || rivalesDuelo(id)[1];
        const otro = elegido.base, rivalJugador = elegido.jugador;
        dueloJugador = null;
        c.duelo({
            jugador: yo, rival: { nombre: otro.nombre, jugador: rivalJugador }, titulo: 'Duelo 1 vs 1',
            alTerminar: async ({ campeon: gano, abandono }) => {
                const n = duelosHoy(u(), hoy()) + 1;
                await sesion.guardarLocal({ ...u(), progreso: { ...u().progreso, duelo: { dia: hoy(), n } } });
                if (abandono) return secciones.abrir('duelo');
                c.finUnico(gano ? '¡Ganaste el duelo!' : 'Perdiste el duelo', `${base(id).nombre} contra ${otro.nombre}.`, !!gano, 'duelo');
            },
        });
    }

    // ------------------------------------------------------------ Botones

    async function accion(a, b) {
        const id = b.dataset.id;
        if (a === 'arena-jugar') { jugarArena(Number(id)); return true; }
        if (a === 'ranking-campo') { rankingCampo = id; sonar('boton'); secciones.pintar(); return true; }
        if (a === 'resumen-bajar') {
            b.disabled = true;
            const n = await sesion.bajarResumen({ forzar: true });
            toast(n ? `<i class="fa-solid fa-cloud-arrow-down"></i> Llegaron ${fmt(n)} perfiles` : 'No hay resumen nuevo todavía');
            secciones.pintar();
            return true;
        }
        if (a === 'ayuda-ver') { amigoVisto = id; sonar('boton'); secciones.pintar(); return true; }
        if (a === 'ayuda-volver') { amigoVisto = null; sonar('boton'); secciones.pintar(); return true; }
        if (a === 'ayuda-pedir') {
            const p = listaAmigos().find(x => x.uid === id);
            const n = p && pedirAyuda(u(), p, Number(b.dataset.k), hoy());
            if (n) { amigoVisto = null; await secciones.guardar(n, { texto: '<i class="fa-solid fa-handshake"></i> Listo: juega contigo en tu siguiente partido' }); }
            return true;
        }
        if (a === 'club-unirse' || a === 'club-crear') {
            const crear = a === 'club-crear';
            const valor = document.getElementById(crear ? 'gacha-club-nombre' : 'gacha-club-codigo').value;
            if (crear && !limpiarNombreClub(valor)) { toast('El nombre lleva de 3 a 20 letras'); return true; }
            if (!crear && !codigoValido(valor.toUpperCase().trim())) { toast('El código son 6 letras y números'); return true; }
            b.disabled = true;
            const r = crear ? await sesion.crearClub(valor) : await sesion.unirseClub(valor.toUpperCase().trim());
            estadoClub.error = r.ok ? '' : mensajeError(r);
            if (r.ok) { estadoClub.leido = false; toast(crear ? '¡Club creado! Comparte el código' : '¡Te uniste al club!'); sonar('victoria'); cargarClub(true); }
            secciones.pintar();
            return true;
        }
        if (a === 'club-copiar') {
            try { await navigator.clipboard.writeText(sesion.club?.id || ''); toast('Código copiado'); } catch { toast(`Código: ${esc(sesion.club?.id || '')}`); }
            return true;
        }
        if (a === 'club-salir') {
            if (!(await c.confirmar('Salir del club', 'Dejas de pegarle al jefe y de jugar la guerra con este club. Puedes volver con el código.', 'Salir'))) return true;
            const r = await sesion.salirClub();
            if (!r.ok) toast(esc(mensajeError(r)));
            estadoClub = { cargando: false, error: '', guerra: null, leido: true };
            secciones.pintar();
            return true;
        }
        if (a === 'jefe-jugar') { jugarJefe(); return true; }
        if (a === 'jefe-cobrar') {
            const r = await sesion.cobrarJefe();
            if (!r.ok) { toast(esc(mensajeError(r))); return true; }
            const g = ganar(u(), r.datos.premio);
            estadoClub.leido = false;
            await secciones.guardar(g.usuario, { evento: true, texto: `+${fmt(g.dado.monedasClub || 0)} monedas de club` });
            cargarClub(true);
            return true;
        }
        if (a === 'guerra-jugar') { await jugarGuerra(); return true; }
        if (a === 'abrir-guerra-recursos') { sonar('boton'); secciones.abrir('guerraRecursos'); return true; }
        if (a === 'doble-armar') { dobleElegidos = [...(u().alineacionB || [])].filter(x => u().jugadores[x] && !u().alineacion.includes(x)); sonar('boton'); secciones.pintar(); return true; }
        if (a === 'doble-elegir') {
            const i = dobleElegidos.indexOf(id);
            if (i >= 0) dobleElegidos.splice(i, 1); else if (dobleElegidos.length < POR_EQUIPO) dobleElegidos.push(id);
            sonar('boton'); secciones.pintar();
            return true;
        }
        if (a === 'doble-guardar') {
            const al = dobleElegidos;
            dobleElegidos = null;
            await secciones.guardar({ ...u(), alineacionB: al }, { texto: 'Equipo B guardado' });
            return true;
        }
        if (a === 'doble-jugar') { jugarDoble(); return true; }
        if (a === 'duelo-elegir') { dueloJugador = id; sonar('boton'); secciones.pintar(); return true; }
        if (a === 'duelo-cambiar') { dueloJugador = null; sonar('boton'); secciones.pintar(); return true; }
        if (a === 'duelo-rival') { if (dueloJugador) jugarDuelo(dueloJugador, id); return true; }
        if (a === 'arena-ver') { arenaVer = arenaVer === Number(id) ? null : Number(id); sonar('boton'); secciones.pintar(); return true; }
        if (a === 'doble-auto') {
            const usr = u();
            const banca = Object.keys(usr.jugadores).filter(x => !usr.alineacion.includes(x)).sort((x, y) => poderJugador(base(y).media, usr.jugadores[y]) - poderJugador(base(x).media, usr.jugadores[x])).slice(0, POR_EQUIPO);
            if (banca.length < POR_EQUIPO) return true;
            const al = autoAcomodar(banca, (x) => ({ porteria: base(x).porteria || 0, poder: poderJugador(base(x).media, usr.jugadores[x]) }));
            dobleElegidos = null;
            await secciones.guardar({ ...usr, alineacionB: al }, { texto: `<i class="fa-solid fa-wand-magic-sparkles"></i> Equipo B armado · portero ${esc(base(al[0]).nombre)}` });
            return true;
        }
        return false;
    }

    secciones.registrar({
        pintores: { arena: pintarArena, ranking: pintarRanking, amigos: pintarAmigos, club: pintarClub, doble: pintarDoble, duelo: pintarDuelo },
        accion,
    });

    return {
        /** Al abrir el gacha: baja el resumen diario si falta (sin bloquear). */
        alAbrir() { sesion.bajarResumen().catch(() => {}); if (desbloqueado(u()?.nivelCuenta, 'club')) cargarClub(true); },
        equipoDePerfil,
    };
}
