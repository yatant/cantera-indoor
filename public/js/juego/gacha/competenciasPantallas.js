// Juego gacha: pantallas de las competencias simuladas entre gamers (reglas en competencias.js):
// Liga de gamers (liga), Copa de gamers (copaGamers) y Rey de la cancha (rey). Como la arena, tu partido se
// simula solo con simularTurnos; los partidos de los demás entre sí se simulan con su poder.
import { desbloqueado, textoCandado } from './progreso.js';
import { ganar } from './economia.js';
import { diaDe, nuevoJugador, jugadorParaPartido, POR_EQUIPO } from './reglas.js';
import {
    azarDe, LIGA, ligaDe, jornadasAbiertas, rivalJornada, jugarJornada, tablaLiga, lugarLiga, premioLigaListo, premioJornadaLiga, calendarioLiga, rivalSemanaLiga, pronostico,
    COPA_GAMERS, copaGamersDe, vivosCopa, rivalCopa, jugarRondaCopa, copaTerminada, rondaAlcanzada, campeonCopa, ganoA, miIndiceCopa,
    REY, reyDe, reyPuedeEmpezar, resultadoRey, elegirRivales, diaSemana,
} from './competencias.js';
import { simularTurnos, simularPenales, ESPERA_SIMULACION } from '../simulacion.js';
import { ordenarConPortero, mediaEquipo } from '../estadisticas.js';
import { bustoCuenta } from './avatar.js';
import { actualizarRecords } from './ayudas.js';

/** Progreso con los récords actualizados. */
const conRecords = (progreso, datos) => ({ ...progreso, records: actualizarRecords(progreso.records, datos).records });

const ORDEN_CAT = ['C', 'B', 'A', 'S', 'SR', 'SSR', 'UR', 'SP'];

/**
 * `c`: { esc, fmt, sonar, toast, sesion, secciones, mediaDe, refuerzo(id), equipoPartido(), finUnico(), simulados(fn), equipoDePerfil(perfil, cual, n) }.
 */
export function crearCompetencias(c) {
    const { esc, fmt, sonar, toast, sesion, secciones } = c;
    const { boton, candado, hero } = secciones;
    const u = () => sesion.usuario;
    /** Apariencia del avatar de una cuenta: la tuya o la de su perfil público (Perfil → Avatar). */
    const aparienciaDe = (x) => (x?.uid && x.uid === u()?.uid ? u().apariencia : (x?.apariencia || sesion.perfiles?.[x?.uid]?.apariencia)) || null;
    const hoy = () => diaDe(Date.now());
    const miPoder = () => Math.max(1000, u().poderTotal || 0);
    let simulando = false;
    /** Equipo con el que juegas la copa de gamers ('A' = alineación, 'B' = segundo equipo). */
    let equipoCopa = 'A';
    const tieneB = () => (u().alineacionB || []).length >= POR_EQUIPO;

    /** Barra de pronóstico (ganas / empatas / pierdes) según los poderes. */
    function pronosticoHtml(rivalPoder, penales = false) {
        const p = pronostico(miPoder(), rivalPoder, { penales });
        return `<div class="cc-pronostico" title="Pronóstico según el poder de los dos equipos" aria-label="Pronóstico: ganas ${p.gana} %, empatas ${p.empata} %, pierdes ${p.pierde} %">
          <i class="g" style="--w:${p.gana}%"></i><i class="e" style="--w:${p.empata}%"></i><i class="p" style="--w:${p.pierde}%"></i>
          <small><b>${p.gana} %</b> ganas${penales ? '' : ` · ${p.empata} % empate`} · ${p.pierde} % pierdes</small></div>`;
    }
    /** Resumen de goles del partido simulado: «12' Fulano · 40' (rival) Zutano». */
    const resumenGoles = (m) => (m.goleadores?.length ? ` Goles: ${m.goleadores.map(g => `${g.minuto}' ${g.eq === 0 ? '' : '(rival) '}${g.nombre}`).join(' · ')}.` : '');

    // ------------------------------------------------------------ Equipos rivales

    /** Equipo de práctica con tu nivel por `fuerza` (0.7 = más débil que tú, 1.3 = más fuerte). */
    function equipoBot(semilla, fuerza, nombre) {
        const usr = u(), cat = [...sesion.catalogo].filter(j => !usr.alineacion.includes(j.id)).sort((a, b) => b.media - a.media);
        const r = azarDe(semilla);
        const mios = usr.alineacion.map(id => usr.jugadores[id]);
        const nivel = Math.max(1, Math.min(100, Math.round((mios.reduce((s, j) => s + j.nivel, 0) / mios.length) * fuerza)));
        const tope = Math.max(...mios.map(j => ORDEN_CAT.indexOf(j.categoria)));
        const categoria = ORDEN_CAT[Math.max(0, Math.min(ORDEN_CAT.length - 2, tope + (fuerza >= 1.2 ? 1 : fuerza < 0.8 ? -1 : 0)))];
        const elegidos = [];
        while (elegidos.length < POR_EQUIPO && cat.length) elegidos.push(cat.splice(Math.floor(r() * Math.min(cat.length, 40)), 1)[0]);
        const jugadores = ordenarConPortero(elegidos.map(b => jugadorParaPartido(b, { ...nuevoJugador(), categoria, nivel, estrellas: fuerza >= 1.15 ? 3 : 1 }, c.mediaDe, { nivelCuenta: usr.nivelCuenta })));
        return { nombre, jugadores, media: mediaEquipo(jugadores) };
    }
    /** Equipo para el partido de un participante ({ uid, nombre, poder, bot, fuerza }). */
    function equipoDe(x, semilla) {
        const perfil = !x.bot && sesion.perfiles[x.uid];
        if (perfil?.alineacion?.length) {
            const jugadores = ordenarConPortero(c.equipoDePerfil(perfil, 'alineacion', POR_EQUIPO));
            return { nombre: x.nombre, jugadores, media: mediaEquipo(jugadores) };
        }
        const f = x.fuerza || Math.sqrt(Math.max(1, x.poder) / miPoder());
        return equipoBot(semilla, Math.max(0.6, Math.min(1.6, f)), x.nombre);
    }

    /** Simula tu partido contra `rival` y da los premios de partido. Regresa { gf, gc, gano, penales }. */
    function simularMio(rival, semilla, { penales = false, cual = 'A' } = {}, alPartido) {
        const usr = u();
        const mios = c.equipoPartido(cual === 'B' && tieneB() ? usr.alineacionB : usr.alineacion);
        const r = simularTurnos({
            mios, rivales: rival.jugadores, formacion: usr.formacion || '2-1-2', formacionRival: '2-1-2', semilla: (Date.now() >>> 0) ^ (semilla * 7919),
            energiaInicial: usr.energiaInicial || 3, nivelCuenta: usr.nivelCuenta, nivel: 3,
        });
        const [gf, gc] = r.goles;
        let gano = r.resultado.ganador === 0, pen = null;
        if (penales && gf === gc) { gano = simularPenales(azarDe(`pen-${semilla}-${Date.now()}`), mios, rival.jugadores); pen = gano ? 'yo' : 'rival'; }
        alPartido({ gano, nivel: 3, golesFavor: gf, golesContra: gc, golesPor: r.golesPor, jugadas: r.gacha?.usadas?.[0] || 0 });
        return { gf, gc, gano, penales: pen, goleadores: r.goleadores || [] };
    }

    async function conSimulacion(texto, fn) {
        if (simulando) return;
        simulando = true;
        sonar('boton');
        secciones.pintar();
        toast(`<i class="fa-solid fa-forward-fast"></i> ${texto}`);
        try {
            await new Promise(res => setTimeout(res, ESPERA_SIMULACION));
            await c.simulados(fn);
        } finally {
            simulando = false;
        }
    }
    const premioTexto = (dado) => Object.entries(dado).filter(([, v]) => v > 0).map(([k, v]) => `+${fmt(v)} ${secciones.NOMBRE_RECURSO[k]?.[1] || k}`).join(' · ');
    const avatar = (x) => `<span class="cc-rank-avatar">${bustoCuenta(x.uid || 'x', aparienciaDe(x))}</span>`;

    // ------------------------------------------------------------ Liga de gamers

    function pintarLiga() {
        const usr = u();
        if (!desbloqueado(usr.nivelCuenta, 'liga')) return { titulo: 'Liga de gamers', html: candado(textoCandado('liga')) };
        const dia = hoy(), liga = ligaDe(usr, dia, sesion.perfiles, miPoder());
        const j = liga.resultados.length, abiertas = jornadasAbiertas(dia);
        const tabla = tablaLiga(liga), lugar = lugarLiga(liga);
        // Flechas: lugar de cada uno antes de la última jornada
        const antes = j ? new Map(tablaLiga({ ...liga, resultados: liga.resultados.slice(0, -1) }).map((x, i) => [x.i, i])) : null;
        const flecha = (x, i) => { if (!antes) return ''; const d = antes.get(x.i) - i; return d > 0 ? `<i class="fa-solid fa-caret-up cc-sube" title="Subió ${d}"></i>` : d < 0 ? `<i class="fa-solid fa-caret-down cc-baja" title="Bajó ${-d}"></i>` : '<i class="fa-solid fa-minus cc-igual"></i>'; };
        const rivalSemana = rivalSemanaLiga(liga);
        const terminada = j >= LIGA.jornadas;
        const rival = !terminada ? liga.equipos[rivalJornada(j)] : null;
        const fila = (x, i) => `<tr class="${x.yo ? 'mio' : ''}"><td><b>${i + 1}</b> ${flecha(x, i)}</td><td class="cc-liga-nombre">${esc(x.nombre)}${x.yo ? ' <span class="cc-etiqueta especial">Tú</span>' : x.bot ? ' <small>práctica</small>' : ''}${x.i === rivalSemana ? ' <span class="cc-etiqueta oferta" title="Ganarle da puntos dobles"><i class="fa-solid fa-fire"></i> Rival de la semana</span>' : ''}</td>
            <td>${x.pj}</td><td>${x.g}</td><td>${x.e}</td><td>${x.p}</td><td>${x.gf}:${x.gc}</td><td><b>${x.pts}</b></td></tr>`;
        const ultima = liga.resultados[j - 1];
        const partidoTxt = (p) => `<li class="${p.a === 0 || p.b === 0 ? 'mio' : ''}"><span>${esc(liga.equipos[p.a].nombre)}</span><b>${p.ga} – ${p.gb}</b><span>${esc(liga.equipos[p.b].nombre)}</span></li>`;
        const motivo = simulando ? 'Simulando…' : terminada ? 'La liga terminó' : j >= abiertas ? 'La siguiente jornada abre mañana' : '';
        // Pantalla dividida: la tabla siempre a la vista; jugar, resultados e info en pestañas
        const html = secciones.dividido({
            izquierda: `<table class="cc-liga-tabla"><thead><tr><th>#</th><th>Gamer</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>Goles</th><th>Pts</th></tr></thead><tbody>${tabla.map(fila).join('')}</tbody></table>`,
            pestanas: [
                { id: 'jugar', icono: 'fa-forward-fast', texto: 'Jornada', inicio: true, html: `${rival ? `<div class="cc-panel cc-comp-siguiente ${rivalJornada(j) === rivalSemana ? 'rivalidad' : ''}">${avatar(rival)}<span class="cc-fila-texto"><small>Jornada ${j + 1}${rivalJornada(j) === rivalSemana ? ' · <b><i class="fa-solid fa-fire"></i> rival de la semana: puntos dobles si ganas</b>' : ''}</small><b>Contra ${esc(rival.nombre)}</b><small>Poder ${fmt(rival.poder)} · tú ${fmt(miPoder())}</small>${pronosticoHtml(rival.poder)}</span>
            ${boton('liga-jugar', '<i class="fa-solid fa-forward-fast"></i> Simular jornada', motivo)}
            ${abiertas - j > 1 && !simulando ? boton('liga-todas', `<i class="fa-solid fa-angles-right"></i> Simular las ${abiertas - j} pendientes`, '', '', 'ok') : ''}</div>` : ''}
          ${premioLigaListo(liga) ? `<div class="cc-panel cc-comp-premio"><i class="fa-solid fa-trophy"></i><span class="cc-fila-texto"><b>¡Liga terminada! Quedaste ${lugar}.º</b><small>Premio: ${fmt(LIGA.premioFinal[lugar - 1])} monedas</small></span>${boton('liga-cobrar', 'Cobrar')}</div>` : ''}` || '<p class="nota">No hay jornada por jugar.</p>' },
                { id: 'resultados', icono: 'fa-list-ol', texto: 'Resultados de la jornada', html: ultima ? `${ultima ? `<h3 class="cc-subtitulo">Resultados de la jornada ${j}</h3><ul class="cc-comp-partidos">${ultima.map(partidoTxt).join('')}</ul>` : ''}` : '' },
                { id: 'info', icono: 'fa-circle-info', texto: 'Cómo funciona', html: `${hero({ icono: 'fa-table-list', titulo: 'Liga de gamers', sub: `Semana del ${liga.semana} · jornada ${Math.min(j + 1, LIGA.jornadas)} de ${LIGA.jornadas}`, tono: 'azul', dato: `${lugar}.º`, datoSub: 'en la tabla' })}
          <p class="nota">Liga de <b>${LIGA.equipos} gamers</b> con poder parecido al tuyo, todos contra todos. Una jornada por día (si faltas, te pones al corriente). En cada jornada se simulan <b>todos</b> los partidos: el tuyo con tu equipo y los de los demás entre sí. Puntos de arena por tu partido: ${LIGA.premioJornada.gana} si ganas, ${LIGA.premioJornada.empata} si empatas, ${LIGA.premioJornada.pierde} si pierdes; al final, monedas según tu lugar.</p>
          <p class="nota">Premios finales: ${LIGA.premioFinal.map((m, i) => `${i + 1}.º ${fmt(m)}`).join(' · ')} monedas.</p>` },
            ],
        });
        return { titulo: 'Liga de gamers', html };
    }

    async function jugarLiga() {
        const usr = u(), dia = hoy(), liga = ligaDe(usr, dia, sesion.perfiles, miPoder());
        const j = liga.resultados.length;
        if (j >= LIGA.jornadas || j >= jornadasAbiertas(dia)) return;
        const rival = liga.equipos[rivalJornada(j)];
        await conSimulacion(`Jornada ${j + 1}: simulando contra <b>${esc(rival.nombre)}</b>…`, async (alPartido) => {
            const m = simularMio(equipoDe(rival, `liga-${liga.semana}-${j}`), j + 1, {}, alPartido);
            const nueva = jugarJornada(liga, dia, m);
            if (!nueva) return;
            const g = ganar(u(), { puntosArena: premioJornadaLiga(liga, j, m.gf, m.gc) });
            await sesion.guardarLocal({ ...g.usuario, progreso: { ...g.usuario.progreso, liga: nueva } }, { evento: true });
            c.finUnico(m.gano ? '¡Ganaste la jornada!' : m.gf === m.gc ? 'Empate en la jornada' : 'Perdiste la jornada',
                `${m.gf}–${m.gc} contra ${rival.nombre}.${resumenGoles(m)} Vas ${lugarLiga(nueva)}.º de ${LIGA.equipos}. ${premioTexto(g.dado)}.`, m.gano, 'liga');
        });
    }

    /** Juega de corrido las jornadas que ya abrieron (si faltaste días). */
    async function jugarLigaPendientes() {
        const dia = hoy();
        await conSimulacion('Simulando las jornadas pendientes…', async (alPartido) => {
            let liga = ligaDe(u(), dia, sesion.perfiles, miPoder());
            const lineas = [];
            let puntos = 0;
            while (liga.resultados.length < Math.min(LIGA.jornadas, jornadasAbiertas(dia))) {
                const j = liga.resultados.length, rival = liga.equipos[rivalJornada(j)];
                const m = simularMio(equipoDe(rival, `liga-${liga.semana}-${j}`), j + 1, {}, alPartido);
                puntos += premioJornadaLiga(liga, j, m.gf, m.gc);
                liga = jugarJornada(liga, dia, m);
                lineas.push(`J${j + 1} ${m.gf}–${m.gc} ${rival.nombre}`);
            }
            const g = ganar(u(), { puntosArena: puntos });
            await sesion.guardarLocal({ ...g.usuario, progreso: { ...g.usuario.progreso, liga } }, { evento: true });
            c.finUnico('Liga al corriente', `${lineas.join(' · ')}. Vas ${lugarLiga(liga)}.º de ${LIGA.equipos}. ${premioTexto(g.dado)}.`, lugarLiga(liga) <= 3, 'liga');
        });
    }

    // ------------------------------------------------------------ Copa de gamers

    function pintarCopa() {
        const usr = u();
        if (!desbloqueado(usr.nivelCuenta, 'copaGamers')) return { titulo: 'Copa de gamers', html: candado(textoCandado('copaGamers')) };
        const copa = copaGamersDe(usr, hoy(), sesion.perfiles, miPoder());
        const r = copa.rondas.length, fin = copaTerminada(copa), yo = miIndiceCopa(copa);
        const rival = rivalCopa(copa) >= 0 ? copa.equipos[rivalCopa(copa)] : null;
        const alcanzada = rondaAlcanzada(copa), campeon = campeonCopa(copa);
        // Llave: una columna por ronda (16 → 8 → 4 → 2 → campeón)
        const columna = (k) => {
            // Rondas que todavía no llegan: lugares por definir
            if (k > copa.rondas.length) return `<div class="cc-llave-ronda"><h4>${COPA_GAMERS.rondas[k]}</h4><ul>${'<li><span>Por definir</span><span>Por definir</span></li>'.repeat(COPA_GAMERS.equipos >> (k + 1))}</ul></div>`;
            const vivos = vivosCopa(copa, k);
            const pares = [];
            for (let i = 0; i < vivos.length; i += 2) {
                const p = copa.rondas[k]?.[i / 2];
                const lado = (idx, goles, gana) => `<span class="${copa.equipos[idx].yo ? 'mio' : ''} ${p ? (gana ? 'gana' : 'pierde') : ''}">${esc(copa.equipos[idx].nombre)}${p ? `<b>${goles}</b>` : ''}</span>`;
                pares.push(`<li>${lado(vivos[i], p?.ga, p && ganoA(p))}${lado(vivos[i + 1], p?.gb, p && !ganoA(p))}${p?.penales ? '<small>penales</small>' : ''}</li>`);
            }
            return `<div class="cc-llave-ronda"><h4>${COPA_GAMERS.rondas[k]}</h4><ul>${pares.join('')}</ul></div>`;
        };
        const motivo = simulando ? 'Simulando…' : '';
        // Pantalla dividida: la llave siempre a la vista; el partido y la info en pestañas
        const html = secciones.dividido({
            izquierda: `<div class="cc-llave" data-scroll="llave">${COPA_GAMERS.rondas.map((_, k) => columna(k)).join('')}
            <div class="cc-llave-ronda campeon"><h4>Campeón</h4><ul><li><span class="${campeon === yo ? 'mio' : ''}">${campeon >= 0 ? `<i class="fa-solid fa-crown"></i> ${esc(copa.equipos[campeon].nombre)}` : '—'}</span></li></ul></div></div>`,
            pestanas: [
                { id: 'jugar', icono: 'fa-forward-fast', texto: 'Partido', inicio: true, html: `${rival ? `<div class="cc-pestanas" role="group" aria-label="Equipo para la copa">${['A', 'B'].map(x => `<button class="cc-pestana ${equipoCopa === x ? 'on' : ''}" data-accion="copa-g-equipo" data-id="${x}" ${x === 'B' && !tieneB() ? 'disabled title="Arma tu equipo B en Formación"' : ''}><i class="fa-solid fa-people-group"></i> Equipo ${x}</button>`).join('')}</div>
          <div class="cc-panel cc-comp-siguiente">${avatar(rival)}<span class="cc-fila-texto"><small>${COPA_GAMERS.rondas[r]} · juegas con tu equipo ${equipoCopa}</small><b>Contra ${esc(rival.nombre)}</b><small>Poder ${fmt(rival.poder)} · tú ${fmt(miPoder())}</small>${pronosticoHtml(rival.poder, true)}</span>
            ${boton('copa-g-jugar', '<i class="fa-solid fa-forward-fast"></i> Simular partido', motivo)}
            ${!simulando ? boton('copa-g-todo', '<i class="fa-solid fa-angles-right"></i> Simular hasta el final', '', '', 'ok') : ''}</div>` : ''}
          ${fin ? `<div class="cc-panel cc-comp-premio">${alcanzada >= 4 ? '<span class="cc-trofeo-3d" aria-hidden="true"><i class="fa-solid fa-trophy"></i><i class="fa-solid fa-trophy"></i></span>' : '<i class="fa-solid fa-medal"></i>'}<span class="cc-fila-texto"><b>${alcanzada >= 4 ? '¡Eres el campeón de la copa!' : `Campeón: ${esc(copa.equipos[campeon]?.nombre || '—')}`}</b><small>Premio: ${fmt(COPA_GAMERS.monedasRonda[alcanzada])} monedas · vuelve mañana por otra copa</small></span>
            ${boton('copa-g-cobrar', 'Cobrar', copa.cobrado ? 'Ya cobraste' : '')}</div>` : ''}` },
                { id: 'info', icono: 'fa-circle-info', texto: 'Cómo funciona', html: `${hero({ icono: 'fa-sitemap', titulo: 'Copa de gamers', sub: `Eliminatoria del día · ${COPA_GAMERS.equipos} gamers`, tono: 'premio', dato: fin ? (alcanzada >= 4 ? '¡Campeón!' : COPA_GAMERS.rondas[Math.min(3, alcanzada)]) : COPA_GAMERS.rondas[r], datoSub: fin ? 'llegaste a' : 'siguiente' })}
          <p class="nota">Llave de <b>${COPA_GAMERS.equipos}</b> gamers: octavos, cuartos, semifinal y final, todo simulado; si empatan, penales. Puntos de arena por partido ganado: ${COPA_GAMERS.premioGana.join(' / ')}; al terminar, monedas según la ronda a la que llegaste. Una copa nueva cada día.</p>` },
            ],
        });
        return { titulo: 'Copa de gamers', html };
    }

    async function jugarCopa() {
        const usr = u(), dia = hoy(), copa = copaGamersDe(usr, dia, sesion.perfiles, miPoder());
        const k = rivalCopa(copa);
        if (k < 0) return;
        const rival = copa.equipos[k], r = copa.rondas.length;
        await conSimulacion(`${COPA_GAMERS.rondas[r]}: simulando contra <b>${esc(rival.nombre)}</b>…`, async (alPartido) => {
            const m = simularMio(equipoDe(rival, `copa-${dia}-${r}`), r + 11, { penales: true, cual: equipoCopa }, alPartido);
            const nueva = jugarRondaCopa(copa, m);
            if (!nueva) return;
            const g = ganar(u(), { puntosArena: m.gano ? COPA_GAMERS.premioGana[r] : 0 });
            await sesion.guardarLocal({ ...g.usuario, progreso: { ...g.usuario.progreso, copaGamers: nueva } }, { evento: true });
            const campeon = m.gano && r === COPA_GAMERS.rondas.length - 1;
            c.finUnico(campeon ? '¡Campeón de la copa de gamers!' : m.gano ? `¡Pasas de ${COPA_GAMERS.rondas[r].toLowerCase()}!` : `Eliminado en ${COPA_GAMERS.rondas[r].toLowerCase()}`,
                `${m.gf}–${m.gc}${m.penales ? ` (penales: ${m.penales === 'yo' ? 'ganas' : 'pierdes'})` : ''} contra ${rival.nombre}.${resumenGoles(m)} ${premioTexto(g.dado) || 'Cobra tu premio en la copa.'}`, m.gano, 'copaGamers');
        });
    }

    /** Juega las rondas que falten hasta quedar eliminado o campeón. */
    async function jugarCopaCompleta() {
        const dia = hoy();
        await conSimulacion('Simulando la copa hasta el final…', async (alPartido) => {
            let copa = copaGamersDe(u(), dia, sesion.perfiles, miPoder());
            const lineas = [];
            let puntos = 0;
            while (!copaTerminada(copa)) {
                const r = copa.rondas.length, rival = copa.equipos[rivalCopa(copa)];
                const m = simularMio(equipoDe(rival, `copa-${dia}-${r}`), r + 11, { penales: true, cual: equipoCopa }, alPartido);
                copa = jugarRondaCopa(copa, m);
                if (m.gano) puntos += COPA_GAMERS.premioGana[r];
                lineas.push(`${COPA_GAMERS.rondas[r]}: ${m.gf}–${m.gc}${m.penales ? ' (pen.)' : ''} ${rival.nombre}`);
            }
            const g = ganar(u(), { puntosArena: puntos });
            await sesion.guardarLocal({ ...g.usuario, progreso: { ...g.usuario.progreso, copaGamers: copa } }, { evento: true });
            const campeon = rondaAlcanzada(copa) >= COPA_GAMERS.rondas.length;
            c.finUnico(campeon ? '¡Campeón de la copa de gamers!' : 'Copa terminada', `${lineas.join(' · ')}. ${premioTexto(g.dado) || ''} Cobra tu premio en la copa.`, campeon, 'copaGamers');
        });
    }

    // ------------------------------------------------------------ Rey de la cancha

    /** Rival n de la racha: el gamer con poder más cercano a tu poder × fuerza(n)², o uno de práctica. */
    function rivalRey(r) {
        const f = REY.fuerza(r.racha);
        const objetivo = miPoder() * f * f;
        const [x] = elegirRivales(sesion.perfiles, u().uid, objetivo, 1, `rey-${r.dia}-${r.intentos}-${r.racha}`);
        return x.bot ? { ...x, fuerza: f, poder: Math.round(objetivo) } : x;
    }

    function pintarRey() {
        const usr = u();
        if (!desbloqueado(usr.nivelCuenta, 'rey')) return { titulo: 'Rey de la cancha', html: candado(textoCandado('rey')) };
        const r = reyDe(usr, hoy());
        const puede = r.enCurso || reyPuedeEmpezar(r);
        const rival = puede ? rivalRey(r) : null;
        const motivo = simulando ? 'Simulando…' : !puede ? 'Sin intentos hoy: vuelve mañana' : '';
        const corona = r.racha >= 10 ? 'oro' : r.racha >= 6 ? 'plata' : r.racha >= 3 ? 'bronce' : '';
        // Pantalla dividida: tu racha y el rival a la izquierda; reglas e intentos en pestañas
        const html = secciones.dividido({
            izquierda: `${corona ? `<div class="cc-corona ${corona}" aria-label="Corona de ${corona}"><i class="fa-solid fa-crown"></i></div>` : ''}${hero({ icono: 'fa-crown', titulo: r.enCurso ? `Racha de ${r.racha}` : 'Rey de la cancha', sub: `Mejor racha de la semana: ${r.mejor}`, tono: 'especial', dato: `${REY.intentosDia - r.intentos}/${REY.intentosDia}`, datoSub: 'intentos hoy' })}
          <div class="cc-rey-escalera">${Array.from({ length: 10 }, (_, i) => `<span class="${i < r.racha ? 'hecho' : i === r.racha && r.enCurso ? 'actual' : ''}"><b>${i + 1}</b></span>`).join('')}</div>
          ${rival ? `<div class="cc-panel cc-comp-siguiente">${avatar(rival)}<span class="cc-fila-texto"><small>${r.enCurso ? `Rival ${r.racha + 1} de la racha` : 'Empieza un intento'}</small><b>${esc(rival.nombre)}</b><small>Poder ${fmt(rival.poder)} · tú ${fmt(miPoder())} · ${r.enCurso && r.comodin ? '<i class="fa-solid fa-heart-crack"></i> comodín usado' : '<i class="fa-solid fa-heart"></i> comodín disponible'}</small>${pronosticoHtml(rival.poder)}</span>
            ${boton('rey-jugar', `<i class="fa-solid fa-forward-fast"></i> ${r.enCurso ? 'Siguiente rival' : 'Empezar'}`, motivo)}</div>` : `<p class="nota">${motivo}</p>`}`,
            pestanas: [
                { id: 'info', icono: 'fa-circle-info', texto: 'Cómo funciona', inicio: true, html: `<p class="nota">Gana seguido contra gamers cada vez más fuertes (el primero tiene el ${Math.round(REY.fuerza(0) * 100)} % de tu fuerza y cada victoria sube ${Math.round((REY.fuerza(1) - REY.fuerza(0)) * 100)} %). <b>Una derrota y se acaba el intento</b>, salvo la primera: tu <b>comodín</b> la perdona una vez por intento (la racha sigue, sin premio). Cada victoria da ${REY.puntosVictoria} puntos de arena (las primeras ${REY.victoriasConPremio}) y ${fmt(REY.monedasVictoria)} monedas × tu racha.</p>` },
                { id: 'intentos', icono: 'fa-clock-rotate-left', texto: 'Tus intentos de la semana', html: r.historial.length ? `${r.historial.length ? `<h3 class="cc-subtitulo">Tus intentos de la semana</h3><ul class="cc-lista">${r.historial.map(h => `<li class="cc-fila"><i class="fa-solid fa-crown"></i><span class="cc-fila-texto"><b>Racha de ${h.racha}</b><small>Te ganó ${esc(h.rival)}</small></span></li>`).join('')}</ul>` : ''}` : '' },
            ],
        });
        return { titulo: 'Rey de la cancha', html };
    }

    async function jugarRey() {
        const usr = u(), r = reyDe(usr, hoy());
        if (!r.enCurso && !reyPuedeEmpezar(r)) return;
        const rival = rivalRey(r);
        await conSimulacion(`Rey de la cancha: simulando contra <b>${esc(rival.nombre)}</b>…`, async (alPartido) => {
            const m = simularMio(equipoDe(rival, `rey-${r.dia}-${r.intentos}-${r.racha}`), r.racha + 21, {}, alPartido);
            const x = resultadoRey(reyDe(u(), hoy()), m.gano, rival.nombre);
            const g = ganar(u(), { puntosArena: x.puntos, monedas: x.monedas });
            await sesion.guardarLocal({ ...g.usuario, progreso: conRecords({ ...g.usuario.progreso, rey: x.rey }, { reyRacha: x.racha }) }, { evento: true });
            c.finUnico(m.gano ? `¡Racha de ${x.racha}!` : x.salvado ? '¡Te salvó el comodín!' : `Se acabó la racha (${x.racha})`,
                `${m.gf}–${m.gc} contra ${rival.nombre}.${resumenGoles(m)} ${m.gano || x.salvado ? 'Sigue con el siguiente rival.' : `Tu mejor racha de la semana: ${x.rey.mejor}.`} ${premioTexto(g.dado)}`, m.gano || x.salvado, 'rey');
        });
    }

    // ------------------------------------------------------------ Botones

    async function accion(a, b) {
        if (a === 'liga-jugar') { await jugarLiga(); return true; }
        if (a === 'liga-todas') { await jugarLigaPendientes(); return true; }
        if (a === 'copa-g-todo') { await jugarCopaCompleta(); return true; }
        if (a === 'liga-cobrar') {
            const usr = u(), liga = ligaDe(usr, hoy(), sesion.perfiles, miPoder());
            if (!premioLigaListo(liga)) return true;
            const g = ganar(usr, { monedas: LIGA.premioFinal[lugarLiga(liga) - 1] });
            await secciones.guardar({ ...g.usuario, progreso: conRecords({ ...g.usuario.progreso, liga: { ...liga, cobrado: true } }, { ligaLugar: lugarLiga(liga) }) }, { evento: true, texto: `<i class="fa-solid fa-trophy"></i> ${premioTexto(g.dado)}` });
            return true;
        }
        if (a === 'copa-g-jugar') { await jugarCopa(); return true; }
        if (a === 'copa-g-cobrar') {
            const usr = u(), copa = copaGamersDe(usr, hoy(), sesion.perfiles, miPoder());
            if (!copaTerminada(copa) || copa.cobrado) return true;
            const g = ganar(usr, { monedas: COPA_GAMERS.monedasRonda[rondaAlcanzada(copa)] });
            await secciones.guardar({ ...g.usuario, progreso: conRecords({ ...g.usuario.progreso, copaGamers: { ...copa, cobrado: true } }, { copasGamers: rondaAlcanzada(copa) >= COPA_GAMERS.rondas.length ? 1 : 0 }) }, { evento: true, texto: `<i class="fa-solid fa-medal"></i> ${premioTexto(g.dado)}` });
            return true;
        }
        if (a === 'rey-jugar') { await jugarRey(); return true; }
        if (a === 'copa-g-equipo') { equipoCopa = b?.dataset.id === 'B' && tieneB() ? 'B' : 'A'; sonar('boton'); secciones.pintar(); return true; }
        return false;
    }

    secciones.registrar({ pintores: { liga: pintarLiga, copaGamers: pintarCopa, rey: pintarRey }, accion });

    return {
        /** Avisos para el home: { liga, copaGamers, rey } con texto corto ('' si no hay nada). */
        avisos(usr) {
            const dia = hoy(), out = {};
            if (desbloqueado(usr.nivelCuenta, 'liga')) {
                const l = usr.progreso?.liga;
                const jugadas = l?.semana && l.semana === ligaDe(usr, dia, {}, miPoder()).semana ? l.resultados.length : 0;
                out.liga = jugadas < jornadasAbiertas(dia) ? 'Jornada lista' : `Jornada ${Math.min(LIGA.jornadas, jugadas)} de ${LIGA.jornadas}`;
            }
            if (desbloqueado(usr.nivelCuenta, 'copaGamers')) out.copaGamers = usr.progreso?.copaGamers?.dia === dia ? (copaTerminada(usr.progreso.copaGamers) ? (usr.progreso.copaGamers.cobrado ? 'Mañana otra' : 'Premio listo') : 'En juego') : 'Copa nueva';
            if (desbloqueado(usr.nivelCuenta, 'rey')) { const r = reyDe(usr, dia); out.rey = r.enCurso ? `Racha de ${r.racha}` : reyPuedeEmpezar(r) ? `${REY.intentosDia - r.intentos} intentos` : `Mejor: ${r.mejor}`; }
            return out;
        },
        // (para las pruebas en el navegador)
        _diaSemana: diaSemana, _calendario: calendarioLiga,
    };
}
