// Juego gacha: subasta del evento MVP (subasta.js). Recuadro del evento en el home y la sección «subasta»
// (se registra en secciones.js): sobres del evento, fragmentos del MVP, tu lugar, la tabla y los premios.
// Las cartas, los fragmentos del MVP y el lugar los lleva el Worker (/sobre/evento y /subasta).
import { desbloqueado, textoCandado } from './progreso.js';
import { avanzarMisiones, agruparCartas } from './economia.js';
import { registrarAvance } from './temporada.js';
import { diaDe } from './reglas.js';
import { MVP, PODERES_MVP, mvpActivo } from './mvp.js';
import {
    SOBRE_EVENTO, OBJETIVO_CARTAS, PREMIOS_SUBASTA, premioSubasta, siguienteMinimo, textoLugares, fragmentosPremio,
} from './subasta.js';
import { bustoJugador } from './avatar.js';
import { iconoRecurso, revelarSobre, sobreArte, esqueletoFilas } from './visual.js';
import { morfar } from '../reactivo.js';
import { cuentaAtras } from './efectos.js';
import { mensajeError } from './servidor.js';

/** Cada cuánto se vuelve a pedir la subasta al pintar el home o la sección. */
const REFRESCO_MS = 60000;

/** «3 d 4 h», «5 h 12 min» o «8 min». */
export function textoRestante(ms) {
    const m = Math.max(0, Math.floor(ms / 60000));
    const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), min = m % 60;
    if (d) return `${d} d ${h} h`;
    if (h) return `${h} h ${min} min`;
    return `${Math.max(1, min)} min`;
}

/**
 * `c`: { $, esc, fmt, sonar, toast, sesion, secciones, confirmar(titulo, texto, boton, botonNo), refuerzo(id) }.
 */
export function crearSubasta(c) {
    const { $, esc, fmt, sonar, toast, sesion, secciones } = c;
    const u = () => sesion.usuario;
    const base = (id) => sesion.porId().get(id) || c.refuerzo(id);
    const { candado, hero } = secciones;
    let cargando = false, error = '', ultimo = null;

    /** El MVP del evento que corre ahora (del catálogo bajado), o null. */
    const mvpAhora = () => mvpActivo(sesion.mvps || [], Date.now());

    /** Pide /subasta si hace falta y vuelve a pintar el recuadro del home y la sección. */
    async function cargar(forzar = false) {
        const s = sesion.subasta;
        if (cargando || (!forzar && s && Date.now() - s.leido < REFRESCO_MS)) return;
        cargando = true;
        const r = await sesion.leerSubasta();
        cargando = false;
        error = r.ok ? '' : mensajeError(r);
        pintarRecuadro();
        if (secciones.actual.tipo === 'subasta' && $('p-gacha-seccion')?.classList.contains('activa')) secciones.pintar();
    }

    /** Fragmentos del MVP que tiene la cuenta (sueltos o ya en el jugador) y si ya es suyo. */
    function fragmentosMios(id) {
        const usr = u();
        if (usr.jugadores[id]) return { tiene: true, fragmentos: usr.jugadores[id].fragmentos || 0 };
        return { tiene: false, fragmentos: usr.inventario?.fragmentos?.[id] || 0 };
    }

    // ------------------------------------------------------------ Recuadro del home

    function pintarRecuadro() {
        const caja = $('gacha-evento-mvp');
        if (!caja) return;
        const usr = u();
        const mvp = mvpAhora();
        const s = sesion.subasta;
        // Se ve mientras corre el evento y, ya terminado, los días que el Worker muestra sus resultados
        const terminado = !mvp && s?.evento?.terminado ? s.evento : null;
        const jugador = mvp || (terminado ? sesion.porId().get(terminado.jugador) : null);
        if (!usr || !desbloqueado(usr.nivelCuenta, 'sobres') || !jugador) { caja.hidden = true; caja.innerHTML = ''; return; }
        const cat = jugador.mvp?.categoria || terminado?.categoria;
        const fin = mvp ? mvp.mvp.fin : terminado.fin;
        const inicio = mvp ? mvp.mvp.inicio : terminado.inicio;
        const mio = s?.evento && s.evento.jugador === jugador.id ? s.mio : null;
        const estado = terminado
            ? (mio ? `Terminó · quedaste <b>${mio.lugar}.º</b> · premio en tu buzón` : 'Terminó · mira los resultados')
            : (mio ? `Vas <b>${mio.lugar}.º</b> de ${fmt(s.total)} · ${fmt(mio.cartas)} cartas` : '¡Abre sobres del evento y gánalo en la subasta!');
        caja.hidden = false;
        caja.style.setProperty('--c', MVP[cat]?.color || '#facc15');
        morfar(caja, `<span class="gh-evento-busto cat-${esc(cat)}">${bustoJugador(jugador)}</span>
          <span class="gh-evento-texto">
            <small><i class="fa-solid fa-crown"></i> Subasta MVP ${esc(cat)} · ${esc(jugador.mvp?.nombreEvento || terminado?.nombre || '')}</small>
            <b>${esc(jugador.nombre)}</b>
            <span class="gh-evento-estado">${estado}</span>
          </span>
          <span class="gh-evento-reloj">${terminado ? '<i class="fa-solid fa-flag-checkered"></i><b>Final</b>' : `<span class="gh-anillo" data-inicio="${inicio || ''}" data-anillo="${fin}"><i class="fa-regular fa-clock"></i></span><b data-fin="${fin}">${textoRestante(fin - Date.now())}</b>`}</span>`);
        ponerAnillos(caja);
        caja.title = terminado ? 'Resultados de la subasta MVP' : 'Abrir la subasta MVP';
    }

    // ------------------------------------------------------------ Sección

    function pintarSubasta() {
        const usr = u();
        if (!desbloqueado(usr.nivelCuenta, 'sobres')) return { titulo: 'Subasta MVP', html: candado(textoCandado('sobres')) };
        cargar();
        const s = sesion.subasta;
        const mvp = mvpAhora();
        if (!s?.evento && !mvp) {
            const texto = cargando || (!s && !error) ? esqueletoFilas(3, 'Buscando el evento…')
                : error ? `<p class="nota">${esc(error)}</p>` : '<p class="nota">No hay ningún evento MVP corriendo. Cuando el administrador abra uno, aparece un recuadro en el inicio del gacha.</p>';
            return { titulo: 'Subasta MVP', html: texto };
        }
        const ev = s?.evento || { id: mvp.mvp.evento, nombre: mvp.mvp.nombreEvento, categoria: mvp.mvp.categoria, jugador: mvp.id, inicio: mvp.mvp.inicio, fin: mvp.mvp.fin, terminado: false };
        const jugador = base(ev.jugador);
        const reclutar = s?.reclutar || MVP[ev.categoria]?.reclutar || 0;
        const mio = s?.evento ? s.mio : null;
        const total = s?.total || 0;
        const d = usr.recursos.diamantes || 0;
        const f = fragmentosMios(ev.jugador);
        const color = MVP[ev.categoria]?.color || '#facc15';
        const premio = mio ? premioSubasta(mio.lugar, mio.cartas, reclutar) : null;
        const sig = mio ? siguienteMinimo(mio.lugar, mio.cartas) : null;
        const poderes = (jugador.mvp?.poderes || []).map(p => esc(PODERES_MVP[p]?.nombre || p)).join(' · ');
        const textoPremio = (p) => `${p.parte === 1 ? 'El MVP completo' : `${Math.round(p.parte * 100)} % del MVP`} (${fmt(fragmentosPremio(p, reclutar))} frag.)${p.diamantes ? ` + ${fmt(p.diamantes)} ${iconoRecurso('diamantes')}` : ''}`;

        const cabeza = hero({
            arte: `<span class="cc-subasta-busto cat-${esc(ev.categoria)}">${bustoJugador(jugador)}</span>`, tono: 'especial',
            sub: `<i class="fa-solid fa-crown"></i> ${esc(ev.nombre)} · ${ev.terminado ? 'terminó' : `termina en <b data-fin="${ev.fin}">${textoRestante(ev.fin - Date.now())}</b>`}`,
            titulo: `${esc(jugador.nombre)} · ${esc(ev.categoria)}`,
            chips: poderes ? `<span class="cc-etiqueta">${poderes}</span>` : '',
            dato: mio ? `${mio.lugar}.º` : '—', datoSub: mio ? `de ${fmt(total)}` : 'sin lugar',
        });

        const progreso = `<div class="cc-panel cc-subasta-mvp">
            <div class="cc-subasta-fila"><span><i class="fa-solid fa-puzzle-piece"></i> Fragmentos del MVP</span><b>${f.tiene ? '¡Ya es tuyo!' : `${fmt(f.fragmentos)} / ${fmt(reclutar)}`}</b></div>
            <i class="cc-progreso premio ${f.tiene || f.fragmentos >= reclutar ? 'lleno' : ''}" style="--v:${f.tiene ? 100 : Math.min(100, Math.round(f.fragmentos / Math.max(1, reclutar) * 100))}%"></i>
            <div class="cc-subasta-fila"><span><i class="fa-solid fa-layer-group"></i> Cartas del evento abiertas</span><b>${fmt(mio?.cartas || 0)}${mio?.objetivo && !f.tiene ? ` / ${fmt(mio.objetivo)}` : ''}</b></div>
            ${!f.tiene && f.fragmentos >= reclutar ? '<button class="btn ok chico" data-accion="subasta-equipo"><i class="fa-solid fa-user-plus"></i> Reclutarlo en Equipo</button>' : ''}
            <p class="nota">Cada carta del evento da sus fragmentos normales y, además, fragmentos del MVP: con ${OBJETIVO_CARTAS.min} a ${OBJETIVO_CARTAS.max} cartas${mio?.objetivo ? ` (las tuyas: ${mio.objetivo})` : ''} juntas los ${fmt(reclutar)} para reclutarlo.</p>
          </div>`;

        const sobre = (tipo, nombre, detalle, etiqueta = '') => {
            const costo = SOBRE_EVENTO[tipo].diamantes;
            const motivo = ev.terminado ? 'El evento terminó' : d < costo ? 'Faltan diamantes' : '';
            return `<article class="cc-sobre evento">
              ${etiqueta ? `<span class="cc-etiqueta llena">${etiqueta}</span>` : ''}
              <div class="cc-sobre-arte">${sobreArte('evento')}</div>
              <b>${nombre}</b><small>${detalle}</small>
              ${secciones.boton(`subasta-${tipo}`, `Abrir ${iconoRecurso('diamantes')} ${fmt(costo)}`, motivo)}</article>`;
        };
        const sobres = `<div class="cc-sobres cc-sobres-evento">
            ${sobre('uno', 'Sobre MVP', '1 carta + fragmentos del MVP')}
            ${sobre('diez', 'Sobre MVP ×10', '10 cartas · 1 épico seguro + fragmentos del MVP', 'Subasta')}
          </div>`;

        const tuPremio = `<div class="cc-panel cc-subasta-tu">
            <small>${ev.terminado ? 'Tu premio' : 'Si terminara ahora'}</small>
            ${mio ? (premio ? `<b>${textoPremio(premio.fila)}</b>${premio.bajo ? `<span class="nota">Es el premio de ${textoLugares(premio.fila)}: no llegas al mínimo de tu lugar.</span>` : ''}` : '<b>Sin premio</b>')
                : `<b>Sin lugar todavía</b><span class="nota">Abre al menos ${PREMIOS_SUBASTA.at(-1).minimo} cartas del evento para entrar a los premios.</span>`}
            ${sig && !ev.terminado ? `<span class="cc-rank-sube"><i class="fa-solid fa-arrow-trend-up"></i> Abre <b>${fmt(sig.faltan)}</b> cartas más para cobrar el premio de tu lugar (mínimo ${fmt(sig.minimo)}).</span>` : ''}
            ${ev.terminado && mio ? `<span class="nota">${mio.premiado ? 'Se mandó a tu buzón: cóbralo al abrir el gacha.' : 'Se manda a tu buzón en unos minutos.'}</span>` : ''}
          </div>`;

        const tabla = `<h3 class="titulo-top">Premios por lugar</h3>
          <ul class="cc-lista cc-subasta-premios">${PREMIOS_SUBASTA.map(p => {
            const aqui = mio && mio.lugar >= p.desde && mio.lugar <= p.hasta;
            return `<li class="cc-fila ${aqui ? 'mio' : ''}"><span class="cc-subasta-lugar">${p.hasta === Infinity ? `${p.desde}.º+` : textoLugares(p)}</span>
              <span class="cc-fila-texto"><b>${textoPremio(p)}</b><small>Mínimo ${fmt(p.minimo)} cartas del evento</small></span></li>`;
        }).join('')}</ul>
          <p class="nota">Si no abriste el mínimo de cartas de tu lugar, recibes el premio del mejor lugar cuyo mínimo sí cumples. Con las mismas cartas, va primero quien llegó antes. Los premios llegan al buzón al terminar el evento.</p>`;

        const top = s?.top || [];
        const fila = (x) => `<li class="cc-fila ${x.mio ? 'mio' : ''}"><span class="cc-subasta-lugar">${x.lugar}.º</span>
            <span class="cc-fila-texto"><b>${esc(x.mio ? `${x.nombre} (tú)` : x.nombre)}</b><small>${fmt(x.cartas)} cartas</small></span>
            <span class="cc-etiqueta">${(() => { const p = premioSubasta(x.lugar, x.cartas, reclutar); return p ? (p.fila.parte === 1 ? 'MVP' : `${Math.round(p.fila.parte * 100)} %`) : '—'; })()}</span></li>`;
        const ranking = `<h3 class="titulo-top">Subasta · quién abre más (${fmt(total)})</h3>
          ${top.length ? `<ol class="cc-lista cc-subasta-ranking">${top.map(fila).join('')}</ol>
            ${mio && !top.some(x => x.mio) ? `<ul class="cc-lista cc-subasta-ranking">${fila({ lugar: mio.lugar, nombre: usr.nombre || 'Tú', cartas: mio.cartas, mio: true })}</ul>` : ''}`
            : cargando ? esqueletoFilas(4) : `<p class="nota">${error ? esc(error) : 'Nadie ha abierto sobres del evento todavía: ¡sé el primero!'}</p>`}`;

        const html = `<div class="cc-subasta" style="--c:${color}">${cabeza}
          <div class="cc-subasta-cols"><div>${progreso}${sobres}</div><div>${tuPremio}${tabla}</div></div>
          ${ranking}
          ${ultimo ? `<p class="nota cc-subasta-ultimo"><i class="fa-solid fa-crown"></i> Último sobre: +${fmt(ultimo.mvp)} fragmentos del MVP y ${fmt(ultimo.cartas)} ${ultimo.cartas === 1 ? 'carta' : 'cartas'}.</p>` : ''}</div>`;
        return { titulo: 'Subasta MVP', html };
    }

    async function abrirSobre(tipo) {
        const costo = SOBRE_EVENTO[tipo].diamantes;
        if (!(await c.confirmar(tipo === 'diez' ? 'Sobre MVP ×10' : 'Sobre MVP', `${SOBRE_EVENTO[tipo].cartas === 1 ? '1 carta' : '10 cartas con 1 épico seguro'} más fragmentos del MVP por ${fmt(costo)} diamantes (tienes ${fmt(u().recursos.diamantes || 0)}). Cada carta cuenta para la subasta.`, 'Abrir', 'Cancelar'))) return;
        $('gacha-seccion-cuerpo').querySelectorAll('[data-accion^="subasta-"]').forEach(x => { x.disabled = true; });
        const r = await sesion.abrirSobreEvento(tipo);
        if (!r.ok) { toast(esc(r.datos?.error || (r.status === 0 ? 'Sin conexión: los sobres necesitan internet' : 'No se pudo abrir el sobre'))); secciones.pintar(); return; }
        await sesion.guardarLocal(registrarAvance(avanzarMisiones(sesion.usuario, { sobre1: 1 }), { sobres: 1 }, Date.now(), diaDe(Date.now())));
        const cartas = tipo === 'diez' ? agruparCartas(r.recibio) : r.recibio;
        // La carta dorada del MVP va al final, con los fragmentos que le tocaron
        const lista = r.mvp?.fragmentos > 0 ? [...cartas, { id: r.mvp.id, rareza: 'mvp', cantidad: r.mvp.fragmentos }] : cartas;
        ultimo = { cartas: SOBRE_EVENTO[tipo].cartas, mvp: r.mvp?.fragmentos || 0 };
        await revelarSobre(lista, { nombreDe: (id) => base(id).nombre, arteDe: (id) => bustoJugador(base(id)), tipo: 'evento', sonar });
        await cargar(true);
        secciones.pintar();
    }

    async function accion(a) {
        if (a === 'subasta-uno' || a === 'subasta-diez') { abrirSobre(a.slice(8)); return true; }
        if (a === 'subasta-equipo') { sonar('boton'); secciones.abrir('equipo'); return true; }
        if (a === 'subasta-abrir') { sonar('boton'); secciones.abrir('subasta'); return true; }
        return false;
    }

    /** Anillo de la cuenta regresiva: se vacía con el tiempo y en la última hora se pone rojo y late. */
    function ponerAnillos(raiz = document) {
        for (const el of raiz.querySelectorAll('[data-anillo]')) {
            const fin = Number(el.dataset.anillo), inicio = Number(el.dataset.inicio) || fin - 7 * 86400000;
            const c = cuentaAtras(inicio, fin, Date.now());
            el.style.setProperty('--queda', String(c.queda));
            el.classList.toggle('urgente', c.urgente);
            el.closest('.gh-evento-mvp')?.classList.toggle('urgente', c.urgente);
        }
    }

    // El reloj del recuadro y de la sección baja solo (cada 30 s)
    setInterval(() => {
        for (const el of document.querySelectorAll('[data-fin]')) el.textContent = textoRestante(Number(el.dataset.fin) - Date.now());
        ponerAnillos();
    }, 30000);

    secciones.registrar({ pintores: { subasta: pintarSubasta }, accion });

    return {
        /** Al pintar el home: el recuadro con lo que ya se sabe y, si hay evento, pide la subasta (sin bloquear). */
        alMenu() {
            pintarRecuadro();
            if (mvpAhora() || sesion.subasta?.evento) cargar().catch(() => {});
        },
        /** Al abrir el gacha: pide la subasta para saber si hay resultados de un evento que terminó. */
        alAbrir() { cargar(true).catch(() => {}); },
        pintarRecuadro,
    };
}
