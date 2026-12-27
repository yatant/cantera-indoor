// Juego gacha: pantalla de la Gira de leyendas (gira.js). Una sola sección que cambia con la fase de la gira: antes de
// empezar, camino, cartas, mercado, vestidor, evento y cofre final. Se registra en secciones.js. La gira en curso vive
// en la cuenta (progreso.gira.actual), así que se puede cerrar el juego y seguir después.
import {
    GIRA, FAMILIAS, RAREZAS, CARTAS, RASGOS, NODOS, nuevaGira, opcionesParada, elegirParada, fuerzaRival, inteligenciaRival, modsRival, rivalGigante,
    familiasDe, modsGira, ofertaCartas, costoOtras, pedirOtras, resultadoParada, tomarCarta, ofertaMercado, comprarEnMercado, salirMercado, usarVestidor,
    eventoDeParada, resolverEvento, abandonarGira, paradasHechas, cofreGira, giraDe, guardarGira, cerrarGira,
} from './gira.js';
import { ganar } from './economia.js';
import { diaDe, nuevoJugador, jugadorParaPartido } from './reglas.js';
import { registrarAvance } from './temporada.js';
import { iconoRecurso, cofre, confeti } from './visual.js';
import { coloresConfeti } from './efectos.js';
import { azarTurnos, PORTERO_GIGANTE } from './turnos.js';
import { mediaEquipo } from '../estadisticas.js';
import { icono3d } from '../objetos3d.js';

const DIFICIL = ['Amistosa', 'Regional', 'Nacional', 'Continental', 'Mundial', 'Élite', 'Maestra', 'Extrema', 'Brutal', 'Imposible', 'Legendaria'];

/** `c`: { esc, fmt, sonar, sesion, secciones, mediaDe, unPartido, usarEnergia, confirmar, resultadoUltimo, equipoPartido, textoPremio }. */
export function crearGira(c) {
    const { esc, fmt, sonar, sesion, secciones } = c;
    const { boton, hero, dividido } = secciones;
    const u = () => sesion.usuario;
    const hoy = () => diaDe(Date.now());
    const estado = () => giraDe(u(), hoy());
    let dificultad = null;     // la elegida antes de empezar
    let ultimo = null;         // lo que dio el último cofre { premio, victoria, … } hasta tocar «Listo»

    // ------------------------------------------------------------ Piezas

    const corazones = (g) => `<span class="gira-animo" role="img" aria-label="Ánimo: ${g.animo} de ${GIRA.animoMax}">${Array.from({ length: GIRA.animoMax }, (_, k) => `<i class="fa-solid fa-heart ${k < g.animo ? 'si' : ''}"></i>`).join('')}</span>`;
    const fichas = (n) => `<span class="gira-fichas"><i class="fa-solid fa-coins"></i> ${fmt(n)}</span>`;
    const chipsPremio = (p) => `<span class="cc-premios">${Object.entries(p).map(([k, v]) => `<span>${k === 'alma' ? '<i class="fa-solid fa-wand-sparkles"></i> Alma' : iconoRecurso(k, secciones.NOMBRE_RECURSO[k]?.[0] || 'fa-circle')} ${Array.isArray(v) ? v.length : fmt(v)}</span>`).join('')}</span>`;
    const rasgos = (nodo) => (nodo.rasgos || []).map(r => `<span class="gira-rasgo" title="${esc(RASGOS[r].texto)}"><i class="fa-solid ${RASGOS[r].icono}"></i> ${esc(RASGOS[r].nombre)}: ${esc(RASGOS[r].texto.toLowerCase())}</span>`).join('');
    /** Carta para elegir o comprar. `llevas`: cuántas tienes ya de su familia. */
    function carta(id, { accion, extra = '', pie = '', motivo = '' } = {}) {
        const k = CARTAS[id], f = FAMILIAS[k.familia], n = familiasDe(estado().actual || { cartas: [] }).find(x => x.id === k.familia).n;
        const activa = f.bonos.find(b => b.con === n + 1);
        return `<button class="gira-carta rar-${k.rareza} fam-${k.familia}" data-clave="${id}" data-accion="${accion}" data-id="${id}" ${extra} ${motivo ? 'disabled' : ''} title="${esc(motivo)}">
            <span class="gira-carta-ico">${icono3d(k.icono)}</span><small>${RAREZAS[k.rareza].nombre}</small><b>${esc(k.nombre)}</b><span class="gira-carta-texto">${esc(k.texto)}</span>
            <span class="gira-carta-fam ${activa ? 'activa' : ''}"><i class="fa-solid ${f.icono}"></i> ${f.nombre} ${n + 1}${!activa ? '' : pie ? ' · ¡bono!' : ` · ¡${esc(activa.texto)}!`}</span>${pie}</button>`;
    }
    const mapa = (g) => `<ol class="gira-mapa" aria-label="Parada ${g.parada} de ${GIRA.paradas}">${Array.from({ length: GIRA.paradas }, (_, k) => {
        const n = k + 1, jefe = GIRA.jefes.includes(n), hecha = n <= paradasHechas(g);
        return `<li class="${hecha ? 'hecha' : n === g.parada && g.fase !== 'fin' ? 'aqui' : ''} ${jefe ? 'jefe' : ''}"><i class="fa-solid ${hecha ? 'fa-check' : jefe ? 'fa-crown' : 'fa-circle'}"></i></li>`;
    }).join('')}</ol>`;
    const cabeza = (g) => `<div class="gira-cabeza"><b>Parada ${g.parada}/${GIRA.paradas}</b>${corazones(g)}${fichas(g.fichas)}</div>${mapa(g)}${g.aviso ? `<p class="gira-aviso" role="status" data-clave="${esc(g.aviso)}${g.parada}">${esc(g.aviso)}</p>` : ''}`;

    /** Lado derecho mientras corre: familias, tus cartas y salir. */
    function lado(g) {
        const familias = familiasDe(g).sort((a, b) => b.n - a.n).map(f => `<li class="fam-${f.id} ${f.n ? '' : 'vacia'}"><span class="gira-fam-ico"><i class="fa-solid ${FAMILIAS[f.id].icono}"></i></span>
            <span><b>${FAMILIAS[f.id].nombre} · ${f.n}</b>${f.bonos.map(b => `<small class="${b.activo ? 'activo' : ''}">${b.activo ? '<i class="fa-solid fa-check"></i>' : `${b.con}:`} ${esc(b.texto)}</small>`).join('')}</span></li>`).join('');
        const cartas = g.cartas.map(id => `<li class="rar-${CARTAS[id].rareza}"><i class="fa-solid ${CARTAS[id].icono}"></i><span><b>${esc(CARTAS[id].nombre)}</b><small>${esc(CARTAS[id].texto)}</small></span></li>`).join('');
        return [
            { id: 'cartas', icono: 'fa-layer-group', texto: `Tus cartas (${g.cartas.length})`, inicio: true, html: `<h3 class="titulo-top">Tus cartas · ${g.cartas.length}</h3>${cartas ? `<ul class="gira-mias">${cartas}</ul>` : '<p class="nota">Gana un partido para elegir tu primera carta. Las cartas duran solo esta gira.</p>'}` },
            { id: 'familias', icono: 'fa-object-group', texto: 'Familias', html: `<h3 class="titulo-top">Familias</h3><p class="nota">Junta 3 y 5 cartas de la misma familia y se activa un bono.</p><ul class="gira-familias">${familias}</ul>` },
            { id: 'salir', icono: 'fa-flag', texto: 'Terminar la gira', html: `<h3 class="titulo-top">Terminar aquí</h3><p class="nota">Dificultad ${DIFICIL[g.dificultad]} · ${fmt(g.puntos)} puntos. Si terminas ahora cobras el cofre de ${paradasHechas(g)} ${paradasHechas(g) === 1 ? 'parada' : 'paradas'}.</p>${chipsPremio(cofreGira({ paradas: paradasHechas(g), dificultad: g.dificultad }, estado().hoy < GIRA.cofresDia))}
                ${boton('gira-terminar', '<i class="fa-solid fa-flag-checkered"></i> Terminar la gira', '', '', '')}` },
        ];
    }

    // ------------------------------------------------------------ Vistas por fase

    function antes(e) {
        const d = Math.min(dificultad ?? e.abierta, e.abierta), quedan = Math.max(0, GIRA.cofresDia - e.hoy);
        return dividido({
            clase: 'gira', izquierda: `${hero({ icono: 'fa-bus', titulo: 'Gira de leyendas', sub: '10 paradas · nunca sale igual', tono: 'especial', dato: fmt(e.record), datoSub: 'récord' })}
              <ul class="gira-pasos"><li><i class="fa-solid fa-route"></i><span><b>Elige tu camino</b> partido, élite, mercado, vestidor o ¿?</span></li>
                <li><i class="fa-solid fa-layer-group"></i><span><b>Gana cartas</b> cambian las reglas de tus partidos; junta familias</span></li>
                <li><i class="fa-solid fa-heart"></i><span><b>Cuida el ánimo</b> con ${GIRA.animo} derrotas se acaba la gira</span></li></ul>
              ${boton('gira-empezar', `<i class="fa-solid fa-bus"></i> Empezar · <i class="fa-solid fa-bolt"></i> ${GIRA.energia}`, '', `data-id="${d}"`)}`,
            pestanas: [
                { id: 'dificultad', icono: 'fa-gauge-high', texto: 'Dificultad y premio', inicio: true, html: `<h3 class="titulo-top">Dificultad: ${DIFICIL[d]}</h3>
                  <div class="gira-dificultades">${DIFICIL.map((n, k) => `<button class="${k === d ? 'on' : ''}" data-accion="gira-dificultad" data-id="${k}" ${k > e.abierta ? 'disabled' : ''} title="${n}" aria-label="${n}" aria-pressed="${k === d}">${k > e.abierta ? '<i class="fa-solid fa-lock"></i>' : k}</button>`).join('')}</div>
                  <p class="nota">Ganar la más alta que tienes abre la siguiente. El rival se arma a la medida de tu equipo.</p>
                  <div class="cc-panel"><b>Cofre si la ganas completa</b>${chipsPremio(cofreGira({ paradas: GIRA.paradas, dificultad: d, victoria: true }, quedan > 0))}
                  <p class="nota">${quedan ? `Te ${quedan === 1 ? 'queda 1 cofre completo' : `quedan ${quedan} cofres completos`} hoy; después, los cofres dan solo monedas.` : 'Ya cobraste los cofres completos de hoy: ahora dan solo monedas.'}</p></div>` },
                { id: 'cuenta', icono: 'fa-chart-simple', texto: 'Tu historial', html: `<h3 class="titulo-top">Tu historial</h3><p class="nota">Giras ganadas: <b>${fmt(e.completas)}</b> · récord: <b>${fmt(e.record)}</b> puntos · dificultad abierta: <b>${DIFICIL[e.abierta]}</b></p>` },
            ],
        });
    }

    function camino(g) {
        const nodos = opcionesParada(g).map((n, k) => {
            const juega = ['partido', 'elite', 'jefe'].includes(n.tipo), f = juega ? fuerzaRival(g, n) : 0;
            const nivel = f >= 1.25 ? ['dificil', 'Muy fuerte'] : f >= 1.05 ? ['dificil', 'Más fuerte que tú'] : f >= 0.94 ? ['parejo', 'Parejo'] : ['facil', 'Más débil que tú'];
            return `<button class="gira-nodo ${n.tipo}" data-clave="${g.parada}-${g.intento}-${k}" data-accion="gira-ir" data-id="${k}"><span class="gira-nodo-ico">${icono3d(NODOS[n.tipo].icono)}</span>
                <small>${NODOS[n.tipo].nombre}</small><b>${esc(n.nombre || NODOS[n.tipo].nombre)}</b>${juega ? `<span class="gira-fuerza ${nivel[0]}">${nivel[1]}</span>` : ''}${rasgos(n)}<span class="gira-nodo-detalle">${NODOS[n.tipo].detalle}</span></button>`;
        }).join('');
        return `${cabeza(g)}<div class="gira-nodos">${nodos}</div>`;
    }
    const partido = (g) => `${cabeza(g)}<div class="cc-panel gira-listo"><small>${NODOS[g.nodo.tipo].nombre}</small><h3>${esc(g.nodo.nombre)}</h3>${rasgos(g.nodo)}
        ${boton('gira-jugar', '<i class="fa-solid fa-futbol"></i> Jugar')}</div>`;
    const cartas = (g) => `${cabeza(g)}<h3 class="titulo-top">Elige una carta</h3><div class="gira-cartas">${ofertaCartas(g).map(id => carta(id, { accion: 'gira-carta' })).join('')}</div>
        <div class="gacha-fila-botones gira-otras">${boton('gira-otras', `<i class="fa-solid fa-rotate"></i> Otras 3 · ${costoOtras(g)}`, g.fichas < costoOtras(g) ? 'Faltan fichas' : '', '', '')}${boton('gira-saltar', `Ninguna · +${GIRA.fichas.saltar} fichas`, '', '', '')}</div>`;
    const mercado = (g) => `${cabeza(g)}<h3 class="titulo-top">Mercado</h3><div class="gira-cartas cuatro">${ofertaMercado(g).map(id => {
        const precio = GIRA.precio[CARTAS[id].rareza], ya = g.cartas.includes(id);
        return carta(id, { accion: 'gira-comprar', motivo: ya ? 'Ya es tuya' : g.fichas < precio ? 'Faltan fichas' : '', pie: `<span class="gira-precio">${ya ? '<i class="fa-solid fa-check"></i> Tuya' : fichas(precio)}</span>` });
    }).join('')}</div>
        <div class="gacha-fila-botones gira-otras">${boton('gira-comprar', `<i class="fa-solid fa-heart"></i> +1 de ánimo · ${GIRA.precioAnimo}`, g.comprado.includes('animo') ? 'Ya compraste ánimo aquí' : g.animo >= GIRA.animoMax ? 'Ánimo lleno' : g.fichas < GIRA.precioAnimo ? 'Faltan fichas' : '', 'data-id="animo"', '')}${boton('gira-salir-mercado', 'Seguir <i class="fa-solid fa-arrow-right"></i>')}</div>`;
    const vestidor = (g) => `${cabeza(g)}<h3 class="titulo-top">Vestidor</h3><div class="gira-nodos">
        <button class="gira-nodo vestidor" data-accion="gira-vestidor" data-id="descansar" ${g.animo >= GIRA.animoMax ? 'disabled' : ''}><span class="gira-nodo-ico"><i class="fa-solid fa-heart"></i></span><b>Descansar</b><span class="gira-nodo-detalle">${g.animo >= GIRA.animoMax ? 'Ánimo lleno' : '+1 de ánimo'}</span></button>
        <button class="gira-nodo elite" data-accion="gira-vestidor" data-id="entrenar"><span class="gira-nodo-ico"><i class="fa-solid fa-dumbbell"></i></span><b>Entrenar</b><span class="gira-nodo-detalle">Elige 1 de 3 cartas raras o épicas</span></button></div>`;
    function evento(g) {
        const e = eventoDeParada(g);
        return `${cabeza(g)}<div class="cc-panel gira-evento"><h3><i class="fa-solid fa-question"></i> ${esc(e.titulo)}</h3><p>${esc(e.texto)}</p>${e.opciones.map((o, k) => boton('gira-evento', esc(o.texto), '', `data-id="${k}"`, k ? '' : 'primario')).join('')}</div>`;
    }
    function fin(g) {
        const p = paradasHechas(g);
        return `<div class="cc-panel gira-final ${g.victoria ? 'gano' : ''}"><span class="gira-final-ico">${icono3d(g.victoria ? 'fa-trophy' : 'fa-flag-checkered')}</span><h3>${g.victoria ? '¡Ganaste la Gira!' : 'Fin de la gira'}</h3>
            <p>${g.aviso ? `${esc(g.aviso)}. ` : ''}${p} de ${GIRA.paradas} paradas · ${g.goles} goles · ${g.perfectos} tiros perfectos</p><p class="gira-puntos"><b>${fmt(g.puntos)}</b> puntos${g.puntos > estado().record ? ' · <em>¡récord!</em>' : ''}</p>
            ${boton('gira-cobrar', `<i class="fa-solid fa-gift"></i> ${p ? 'Abrir el cofre' : 'Volver'}`, '', '', 'premio')}</div>`;
    }
    const cobrado = (r) => `<div class="cc-panel gira-final ${r.victoria ? 'gano' : ''}"><div class="confeti"></div><i class="fa-solid fa-gift"></i><h3>Tu cofre</h3>${Object.keys(r.dado).length ? chipsPremio(r.dado) : '<p>Supera una parada para ganar cofre.</p>'}
        ${r.abrio ? `<p class="gira-abrio"><i class="fa-solid fa-unlock"></i> ¡Se abrió la dificultad <b>${DIFICIL[r.abierta]}</b>!</p>` : ''}${r.record ? '<p>¡Nuevo récord de puntos!</p>' : ''}
        ${boton('gira-listo', 'Listo')}</div>`;

    function pintarGira() {
        const e = estado(), g = e.actual;
        if (ultimo) return { titulo: 'Gira de leyendas', html: `<div class="gira">${cobrado(ultimo)}</div>` };
        if (!g) return { titulo: 'Gira de leyendas', html: antes(e) };
        if (g.fase === 'fin') return { titulo: 'Gira de leyendas', html: `<div class="gira">${fin(g)}</div>` };
        const vista = { camino, partido, cartas, mercado, vestidor, evento }[g.fase] || camino;
        return { titulo: `Gira · ${DIFICIL[g.dificultad]}`, html: dividido({ clase: 'gira en-curso', izquierda: vista(g), pestanas: lado(g) }) };
    }

    // ------------------------------------------------------------ Partido

    /** El rival de la parada: caras del catálogo con las estadísticas de tu equipo; la fuerza va en `ventaja`. */
    function rivalGira(g, mios) {
        const rnd = azarTurnos(g.semilla + g.parada * 977 + g.intento);
        const usados = new Set(mios.map(j => j.id)), pool = sesion.catalogo.filter(j => !usados.has(j.id));
        const jugadores = mios.map((m, i) => {
            const b = pool.length ? pool.splice(Math.floor(rnd() * pool.length), 1)[0] : { ...m, id: `${m.id}_r`, nombre: `Rival ${i + 1}` };
            const cara = jugadorParaPartido(b, nuevoJugador(), c.mediaDe, { nivelCuenta: u().nivelCuenta });
            const stats = Object.fromEntries(['tiro', 'velocidad', 'pase', 'defensa', 'control', 'porteria', 'media', 'combate', 'kit'].map(k => [k, m[k]]));
            return { ...cara, ...stats, mvp: null, lesionado: false, ...(i === 0 && rivalGigante(g.nodo) ? { tamano: PORTERO_GIGANTE.tamano } : {}) };
        });
        const f = fuerzaRival(g);
        return { nombre: g.nodo.nombre, lema: NODOS[g.nodo.tipo].nombre, jugadores, media: mediaEquipo(jugadores), ventaja: [1 / Math.sqrt(f), Math.sqrt(f)] };
    }
    function jugar(g) {
        const mios = c.equipoPartido();
        c.unPartido({
            equipo: mios, rival: rivalGira(g, mios), nivel: inteligenciaRival(g), titulo: `Gira · parada ${g.parada}`, directo: true,
            opciones: { mods: [modsGira(g), modsRival(g.nodo)], posesiones: GIRA.posesiones },
            alTerminar: async ({ abandono }) => {
                const r = (!abandono && c.resultadoUltimo()) || { gano: false };
                const n = resultadoParada(estado().actual, { gano: !!r.gano, golesFavor: r.golesFavor, golesContra: r.golesContra, perfectos: r.pulso?.perfectos });
                await poner(n);
                secciones.elegirPestana('cartas');
                secciones.abrir('gira');
            },
        });
    }

    // ------------------------------------------------------------ Acciones

    /** Guarda la gira en curso y anota las paradas nuevas que se superaron (misiones, logros y pase). */
    async function poner(g) {
        const antesG = estado().actual, nuevas = antesG ? paradasHechas(g) - paradasHechas(antesG) : 0;
        let n = guardarGira(u(), { actual: g });
        if (nuevas > 0) n = registrarAvance(n, { paradas: nuevas }, Date.now(), hoy());
        await sesion.guardarLocal(n);
    }
    async function accion(a, b) {
        if (!a.startsWith('gira-')) return false;
        const id = b.dataset.id, g = estado().actual;
        sonar('boton');
        if (a === 'gira-dificultad') { dificultad = Number(id); secciones.pintar(); return true; }
        if (a === 'gira-empezar') {
            if (g || !(await c.usarEnergia(GIRA.energia))) return true;
            await poner(nuevaGira((Math.random() * 2 ** 32) >>> 0, Math.min(Number(id), estado().abierta)));
            secciones.elegirPestana('cartas');
            secciones.pintar();
            return true;
        }
        if (a === 'gira-listo') { ultimo = null; secciones.pintar(); return true; }
        if (!g) return true;
        if (a === 'gira-cobrar') {
            const r = cerrarGira(u(), hoy());
            if (!r) return true;
            const dado = ganar(r.usuario, r.premio);
            const conPremio = Object.fromEntries(Object.entries(dado.dado).filter(([, v]) => (Array.isArray(v) ? v.length : v > 0)));
            dificultad = null;
            ultimo = paradasHechas(g) ? { dado: conPremio, victoria: g.victoria, abrio: r.abrio, record: r.record, abierta: giraDe(r.usuario).abierta } : null;
            await sesion.guardarLocal(dado.usuario, { evento: g.victoria });
            const k = conPremio.diamantes ? 'diamantes' : 'monedas';
            if (conPremio[k]) cofre(iconoRecurso(k), conPremio[k], { sonar });
            secciones.pintar();
            if (g.victoria) confeti(document.querySelector('.gira-final .confeti'), coloresConfeti());
            return true;
        }
        if (a === 'gira-terminar') {
            if (!(await c.confirmar('Terminar la gira', 'Tus cartas y fichas se pierden; cobras el cofre de las paradas que ya superaste.', 'Terminar', 'Seguir jugando'))) return true;
            await poner(abandonarGira(g));
            secciones.pintar();
            return true;
        }
        const n = a === 'gira-ir' ? elegirParada(g, Number(id)) : a === 'gira-carta' ? tomarCarta(g, id) : a === 'gira-saltar' ? tomarCarta(g, null)
            : a === 'gira-otras' ? pedirOtras(g) : a === 'gira-comprar' ? comprarEnMercado(g, id) : a === 'gira-salir-mercado' ? salirMercado(g)
                : a === 'gira-vestidor' ? usarVestidor(g, id) : a === 'gira-evento' ? resolverEvento(g, Number(id)) : g;
        if (n !== g) await poner(n);
        if (n.fase === 'partido' && (a === 'gira-ir' || a === 'gira-jugar')) { jugar(n); return true; }
        secciones.pintar();
        return true;
    }

    secciones.registrar({ pintores: { gira: pintarGira }, accion });
    return {
        /** Aviso para el menú. */
        aviso() {
            const e = estado();
            return e.actual ? (e.actual.fase === 'fin' ? 'Abre tu cofre' : `Seguir: parada ${e.actual.parada} de ${GIRA.paradas}`) : e.hoy < GIRA.cofresDia ? `${GIRA.cofresDia - e.hoy} ${GIRA.cofresDia - e.hoy === 1 ? 'cofre' : 'cofres'} hoy` : `Récord ${fmt(e.record)}`;
        },
        pendiente: () => { const e = estado(); return !!e.actual || e.hoy < GIRA.cofresDia; },
    };
}
