// Juego gacha: pantalla del modo historia (100 niveles en 10 capítulos). Se registra en secciones.js.
import { ganar, azarDe } from './economia.js';
import { diaDe, nuevoJugador, jugadorParaPartido, poderJugador, POR_EQUIPO } from './reglas.js';
import {
    HISTORIA, CAPITULOS, nivelHistoria, historiaGanada, nivelAbierto, historiaHoy, estrellasNivel, totalEstrellas, motivoHistoria,
    resultadoHistoria, ventajaPoder,
} from './historia.js';
import { ENERGIA_JUEGO, energiaJuego } from './energia.js';
import { ordenarConPortero, mediaEquipo } from '../estadisticas.js';
import { PORTERO_GIGANTE } from './turnos.js';
import { simularTurnos } from '../simulacion.js';

/** Simular un nivel ya ganado varias veces seguidas (cada partido gasta 1 de energía). */
export const SIMULAR_VECES = Object.freeze([3, 15]);

/** `c`: { esc, fmt, sonar, sesion, secciones, mediaDe, unPartido({ ... }), finUnico(), textoPremio(dado) }. */
export function crearHistoria(c) {
    const { esc, fmt, sonar, sesion, secciones } = c;
    const u = () => sesion.usuario;
    const hoy = () => diaDe(Date.now());
    const { boton } = secciones;
    /** Poder de tus 6 titulares (el mismo del home). */
    function poderMio() {
        const m = sesion.porId(), usr = u();
        return (usr.alineacion || []).reduce((t, id) => t + (m.get(id) && usr.jugadores[id] ? poderJugador(m.get(id).media, usr.jugadores[id]) : 0), 0);
    }

    /** Rival del nivel: 6 del catálogo (siempre los mismos para el mismo nivel), más fuertes conforme avanzas. */
    function rivalHistoria(n) {
        const h = nivelHistoria(n);
        const rnd = azarDe(`historia-${n}`);
        const mios = new Set(u().alineacion);
        const lista = [...sesion.catalogo].filter(j => !mios.has(j.id)).sort((a, b) => a.media - b.media);
        const desde = Math.floor(Math.min(0.85, (n - 1) / 110) * lista.length);
        const franja = lista.slice(desde, Math.max(desde + POR_EQUIPO * 3, desde + POR_EQUIPO));
        const elegidos = [];
        while (elegidos.length < POR_EQUIPO && franja.length) elegidos.push(franja.splice(Math.floor(rnd() * franja.length), 1)[0]);
        // Catálogo chico (pocos jugadores fuera de tu equipo): se completa con refuerzos, como en la Copa
        const base = elegidos.length ? elegidos : [...sesion.catalogo];
        for (let k = 1; elegidos.length < POR_EQUIPO && base.length; k++) {
            const b = base[(k - 1) % base.length];
            elegidos.push({ ...b, id: `${b.id}_r${k}`, nombre: `Refuerzo ${k}` });
        }
        const jugadores = ordenarConPortero(elegidos.map(b => jugadorParaPartido(b, { ...nuevoJugador(), categoria: h.categoria, nivel: h.nivel }, c.mediaDe, { nivelCuenta: u().nivelCuenta })));
        // Jefe: su portero es el doble de grande y ataja más (turnos.js → PORTERO_GIGANTE)
        if (h.jefe && jugadores[0]) jugadores[0] = { ...jugadores[0], tamano: PORTERO_GIGANTE.tamano, nombre: `${jugadores[0].nombre} (gigante)` };
        return {
            h, rival: {
                nombre: h.rival, lema: `${h.jefe ? 'Jefe · portero gigante · ' : ''}Poder ${fmt(h.poder)} · categoría ${h.categoria}, nivel ${h.nivel}`, jugadores, media: mediaEquipo(jugadores),
                poder: h.poder, ventaja: ventajaPoder(poderMio(), h.poder),
            },
        };
    }

    /** Qué tan difícil se ve: con la mitad de poder o menos es casi imposible. */
    const proporcion = (mio, suyo) => (suyo > 0 ? mio / suyo : 1);
    const claseVentaja = (mio, suyo) => { const r = proporcion(mio, suyo); return r >= 1 ? 'facil' : r >= 0.75 ? 'parejo' : r > 0.5 ? 'dificil' : 'imposible'; };
    const textoVentaja = (mio, suyo) => ({
        facil: 'Tienes más poder: tus tiros pegan más fuerte',
        parejo: 'Parejo: se puede ganar',
        dificil: 'Difícil: sus tiros pegan más fuerte que los tuyos',
        imposible: 'Casi imposible: necesitas mucho más poder',
    })[claseVentaja(mio, suyo)];
    const estrellas = (n) => `<span class="gacha-estrellas">${[1, 2, 3].map(k => `<i class="fa-solid fa-star ${k <= n ? 'si' : ''}"></i>`).join('')}</span>`;

    function pintarHistoria(arg) {
        const usr = u(), ganados = historiaGanada(usr);
        const actual = Math.min(HISTORIA.niveles, ganados + 1);
        const sel = nivelAbierto(usr, Number(arg)) ? Number(arg) : actual;
        const cap = Math.ceil(sel / HISTORIA.porCapitulo);
        const capitulos = CAPITULOS.map((cp, k) => {
            const abierto = k * HISTORIA.porCapitulo < actual;
            return `<button class="gacha-cap ${k + 1 === cap ? 'activo' : ''} ${abierto ? '' : 'cerrado'}" data-accion="historia-cap" data-id="${k + 1}" ${abierto ? '' : 'disabled'} title="${esc(cp.nombre)}">
              <i class="fa-solid ${abierto ? cp.icono : 'fa-lock'}"></i><small>${k + 1}</small></button>`;
        }).join('');
        const niveles = Array.from({ length: HISTORIA.porCapitulo }, (_, k) => {
            const n = (cap - 1) * HISTORIA.porCapitulo + k + 1, h = nivelHistoria(n);
            const abierto = nivelAbierto(usr, n), ganado = n <= ganados;
            return `<li><button class="gacha-nivel-historia ${h.jefe ? 'jefe' : ''} ${ganado ? 'ganado' : abierto ? 'siguiente' : 'cerrado'}" data-accion="historia-ver" data-id="${n}" ${abierto ? '' : 'disabled'}>
              <b>${abierto ? n : '<i class="fa-solid fa-lock"></i>'}</b>${h.jefe ? '<i class="fa-solid fa-skull corona"></i>' : ''}${ganado ? estrellas(estrellasNivel(usr, n)) : ''}</button>
              ${ganado ? `<button class="gacha-barrido" data-accion="historia-simular" data-id="${n}" data-veces="${SIMULAR_VECES[0]}" title="Simular el nivel ${n} ×${SIMULAR_VECES[0]} (${SIMULAR_VECES[0] * ENERGIA_JUEGO.costo.historia} de energía)" aria-label="Simular el nivel ${n} ${SIMULAR_VECES[0]} veces"><i class="fa-solid fa-forward-fast"></i>×${SIMULAR_VECES[0]}</button>` : ''}</li>`;
        }).join('');
        const h = nivelHistoria(sel);
        const mio = poderMio();
        const motivo = motivoHistoria(usr, h.n, hoy());
        const premio = h.n <= ganados ? HISTORIA.premioRepetir : h.premio;
        // Pantalla dividida: el mapa de niveles siempre a la vista; el rival (con Jugar) y el capítulo en pestañas
        const html = c.secciones.dividido({
            izquierda: `<div class="gacha-caps">${capitulos}</div>
          <ol class="gacha-mapa-historia">${niveles}</ol>
          ${ganados ? `<p class="nota gacha-barrido-nota"><i class="fa-solid fa-forward-fast"></i> Toca ×${SIMULAR_VECES[0]} debajo de un nivel ganado para simularlo sin abrirlo. ${boton('historia-simular', `Barrer el nivel ${ganados} ×${SIMULAR_VECES[1]} · <i class="fa-solid fa-bolt"></i> ${SIMULAR_VECES[1] * ENERGIA_JUEGO.costo.historia}`, '', `data-id="${ganados}" data-veces="${SIMULAR_VECES[1]}"`, 'ok')}</p>` : ''}`,
            pestanas: [
                { id: 'rival', icono: 'fa-futbol', texto: 'Rival y jugar', inicio: true, html: `<div class="gacha-historia-rival ${h.jefe ? 'jefe' : ''}">
            <p><b>Nivel ${h.n}${h.jefe ? ' · ¡Jefe!' : ''}</b> — ${esc(h.rival)}</p>
            <p class="gacha-historia-poder ${claseVentaja(mio, h.poder)}"><i class="fa-solid fa-bolt"></i> Poder del rival <b>${fmt(h.poder)}</b> · el tuyo <b>${fmt(mio)}</b><small>${textoVentaja(mio, h.poder)}</small></p>
            ${h.jefe ? '<p class="nota gacha-jefe-portero"><i class="fa-solid fa-hand"></i> Portero <b>gigante</b>: el doble de grande y más difícil de meterle gol.</p>' : ''}
            <p class="nota">Categoría <b>${h.categoria}</b> nivel ${h.nivel} · inteligencia ${h.inteligencia}/5${h.n <= ganados ? ` · tus estrellas: ${estrellas(estrellasNivel(usr, h.n))}` : ''}</p>
            <p class="nota">Premio${h.n <= ganados ? ' (repetido)' : ''}: ${esc(c.textoPremio(premio))}</p>
            ${boton('historia-jugar', `<i class="fa-solid fa-futbol"></i> Jugar nivel ${h.n} · <i class="fa-solid fa-bolt"></i> ${ENERGIA_JUEGO.costo.historia}`, motivo, `data-id="${h.n}"`)}
            ${h.n <= ganados ? `<div class="gacha-historia-simular">${SIMULAR_VECES.map(v => boton('historia-simular', `<i class="fa-solid fa-forward-fast"></i> Simular ×${v} · <i class="fa-solid fa-bolt"></i> ${v * ENERGIA_JUEGO.costo.historia}`, '', `data-id="${h.n}" data-veces="${v}"`)).join('')}</div>` : ''}
            <p class="nota"><i class="fa-solid fa-bolt"></i> Energía: <b>${energiaJuego(usr, Date.now()).valor}/${ENERGIA_JUEGO.maxima}</b> (1 cada ${ENERGIA_JUEGO.minutos} min; si no alcanza, se compra con diamantes).</p>
          </div>` },
                { id: 'capitulo', icono: 'fa-book-open', texto: 'Capítulo y estrellas', html: `${c.secciones.hero({ icono: CAPITULOS[cap - 1].icono, titulo: esc(CAPITULOS[cap - 1].nombre), sub: `Capítulo ${cap} de ${CAPITULOS.length}`, tono: 'especial',
            dato: `<i class="fa-solid fa-star"></i> ${totalEstrellas(usr)}`, datoSub: `de ${HISTORIA.niveles * 3}`,
            chips: `<span class="cc-hero-avance"><i class="cc-progreso premio" style="--v:${Math.round(Math.min(HISTORIA.porCapitulo, Math.max(0, ganados - (cap - 1) * HISTORIA.porCapitulo)) / HISTORIA.porCapitulo * 100)}%"></i><small>${Math.min(HISTORIA.porCapitulo, Math.max(0, ganados - (cap - 1) * HISTORIA.porCapitulo))}/${HISTORIA.porCapitulo} niveles</small></span>` })}
          <p class="nota"><i class="fa-solid fa-star"></i> 1 estrella al ganar, 2 ganando por 2 o más, 3 sin recibir gol. Niveles nuevos hoy: ${historiaHoy(usr, hoy())}/${HISTORIA.porDia}.</p>` },
            ],
        });
        return { titulo: 'Modo historia', html };
    }

    async function jugar(n) {
        sonar('boton');
        // Cada partido de la historia gasta 1 de energía (si no alcanza, se ofrece comprar)
        if (!(await c.usarEnergia(ENERGIA_JUEGO.costo.historia))) return;
        const { h, rival } = rivalHistoria(n);
        c.unPartido({
            rival, nivel: h.inteligencia, titulo: `Historia · nivel ${n}`,
            alTerminar: async ({ abandono }) => {
                if (abandono) return secciones.abrir('historia', String(n));
                const r = c.resultadoUltimo() || { gano: false };
                const res = resultadoHistoria(sesion.usuario, n, r, hoy());
                let usuario = res.usuario, texto = r.gano ? '¡Ganaste!' : 'Perdiste: inténtalo otra vez.';
                if (res.premio) {
                    const g = ganar(usuario, res.premio);
                    usuario = g.usuario;
                    texto = `${res.nuevo ? `¡Nivel ${n} superado!${n < HISTORIA.niveles ? ` Se abrió el nivel ${n + 1}.` : ' ¡Terminaste la historia!'}` : `Nivel ${n} repetido.`} ${'★'.repeat(res.estrellas)}${'☆'.repeat(3 - res.estrellas)} · ${c.textoPremio(g.dado)}`;
                }
                await sesion.guardarLocal(usuario, { evento: res.nuevo && nivelHistoria(n).jefe });
                c.finUnico(r.gano ? (h.jefe ? '¡Jefe derrotado!' : '¡Nivel superado!') : 'Nivel perdido', texto, !!r.gano, 'historia');
            },
        });
    }

    /**
     * Simula `veces` partidos seguidos de un nivel ya ganado: gasta 1 de energía por partido y cada uno da
     * lo mismo que jugarlo (XP de cuenta, monedas, XP de jugadores, misiones, fichas y, si gana, el premio
     * repetido y mejores estrellas). Al final, un resumen.
     */
    async function simularVarias(n, veces) {
        sonar('boton');
        if (!(n <= historiaGanada(u())) || !SIMULAR_VECES.includes(veces)) return;
        if (!(await c.usarEnergia(veces * ENERGIA_JUEGO.costo.historia))) return;
        const { h, rival } = rivalHistoria(n);
        const mios = c.equipoPartido();
        let ganados = 0, favor = 0, contra = 0, mejor = 0;
        const premioTotal = {};
        await c.simulados(async (alPartido) => {
            for (let k = 0; k < veces; k++) {
                const usr = u();
                const r = simularTurnos({
                    mios, rivales: rival.jugadores, formacion: usr.formacion || '2-1-2', semilla: ((Date.now() ^ (k * 7919)) >>> 0) + k,
                    energiaInicial: usr.energiaInicial || 3, nivelCuenta: usr.nivelCuenta, nivel: h.inteligencia, ventaja: rival.ventaja,
                });
                const gano = r.resultado.ganador === 0;
                const [gf, gc] = r.goles;
                favor += gf; contra += gc;
                alPartido({ gano, nivel: h.inteligencia, golesFavor: gf, golesContra: gc, golesPor: r.golesPor, jugadas: r.gacha?.usadas?.[0] || 0 });
                if (!gano) continue;
                ganados++;
                const res = resultadoHistoria(u(), n, { gano, golesFavor: gf, golesContra: gc }, hoy());
                mejor = Math.max(mejor, res.estrellas);
                let usuario = res.usuario;
                if (res.premio) {
                    const g = ganar(usuario, res.premio);
                    usuario = g.usuario;
                    for (const [rk, v] of Object.entries(g.dado)) if (typeof v === 'number') premioTotal[rk] = (premioTotal[rk] || 0) + v;
                }
                await sesion.guardarLocal(usuario);
            }
            const texto = `Nivel ${n} simulado ${veces} veces: ganaste ${ganados} y perdiste ${veces - ganados} (goles ${favor}–${contra}).${ganados ? ` Mejor resultado: ${'★'.repeat(mejor)}${'☆'.repeat(3 - mejor)}.` : ''}${Object.keys(premioTotal).length ? ` Premio de la historia: ${c.textoPremio(premioTotal)}.` : ''}`;
            c.finUnico(ganados ? `¡${ganados} de ${veces} ganados!` : 'Sin victorias', texto, ganados > 0, 'historia');
        });
    }

    async function accion(a, b) {
        if (a === 'historia-cap') { sonar('boton'); secciones.abrir('historia', String((Number(b.dataset.id) - 1) * HISTORIA.porCapitulo + 1)); return true; }
        if (a === 'historia-ver') { sonar('boton'); secciones.elegirPestana('rival'); secciones.abrir('historia', b.dataset.id); return true; }
        if (a === 'historia-jugar') { jugar(Number(b.dataset.id)); return true; }
        if (a === 'historia-simular') { simularVarias(Number(b.dataset.id), Number(b.dataset.veces)); return true; }
        return false;
    }

    secciones.registrar({ pintores: { historia: pintarHistoria }, accion });
    return { rivalHistoria };
}
