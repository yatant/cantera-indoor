// Juego gacha: pantalla de la guerra de recursos (reglas en guerraRecursos.js; el mapa vive en el Worker).
// Pestañas: Mapa (100 posiciones, ficha de la elegida y ataque) · Estadísticas de guerra · Clubes · Registro.
import { desbloqueado, textoCandado } from './progreso.js';
import {
    GUERRA_RECURSOS, ZONAS, zonaDe, STATS_GUERRA, LISTA_STATS_GUERRA, costoStatGuerra, TOPE_COBRO_DIA, PREMIO_TEMPORADA, TIENDA_GUERRA,
} from './guerraRecursos.js';
import { mensajeError } from './servidor.js';
import { iconoRecurso, lluvia } from './visual.js';

/** Esqueleto con brillo del mapa mientras carga (10×10 celdas). */
const esqueletoMapa = () => `<div class="cc-gr-mapa cc-esqueleto-mapa" aria-busy="true" aria-label="Cargando el mapa">${'<i class="cc-esqueleto"></i>'.repeat(100)}</div>`;

/** Color fijo de un club (por su id): el tuyo siempre verde. */
export function colorClub(id, mio) {
    if (mio) return 'hsl(142 70% 45%)';
    // Ángulo áureo por letra y lugar: códigos que solo cambian en una letra quedan lejos en el círculo de color
    let suma = 0;
    [...String(id || '')].forEach((ch, i) => { suma += ch.charCodeAt(0) * (i + 1) * 137.508; });
    let tono = Math.floor(suma % 360);
    if (tono > 80 && tono < 185) tono = (tono + 130) % 360;
    return `hsl(${tono} 75% 55%)`;
}
/** «1 h 05 min», «12 min 30 s». */
export function textoTiempo(ms) {
    const s = Math.max(0, Math.round(ms / 1000));
    const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
    if (d) return `${d} d ${h} h`;
    if (h) return `${h} h ${String(m).padStart(2, '0')} min`;
    return `${m} min ${String(s % 60).padStart(2, '0')} s`;
}

/**
 * `c`: { esc, fmt, sonar, toast, sesion, secciones }.
 */
export function crearGuerraRecursos(c) {
    const { esc, fmt, sonar, toast, sesion, secciones } = c;
    const { boton, candado, hero } = secciones;
    const u = () => sesion.usuario;
    let datos = null, leido = 0, cargando = false, error = '';
    let pestana = 'posicion', elegida = null, atacando = null, resultado = null, cobrando = false, soloGano = false, comprando = false;
    let horaVista = null;
    let reloj = null;

    async function cargar(forzar = false) {
        if (cargando || (!forzar && datos && Date.now() - leido < 60000)) return;
        cargando = true;
        const r = await sesion.guerraRecursos();
        cargando = false;
        const antes = datos;
        if (r.ok) { datos = r.datos; leido = Date.now(); error = ''; } else error = mensajeError(r);
        if (secciones.actual.tipo === 'guerraRecursos') secciones.pintar();
        destelloProduccion(antes);
    }

    /** Cuando llega una hora nueva: monedas y diamantes saltan de tus posiciones al panel de producción. */
    function destelloProduccion(antes) {
        const hora = Math.floor((Date.now() + (datos?.msHora || 0)) / GUERRA_RECURSOS.horaMs);
        const nueva = antes && horaVista !== null && hora !== horaVista;
        horaVista = hora;
        if (!nueva || !datos?.club) return;
        const meta = document.querySelector('[data-gr-pendiente]') || document.querySelector('.cc-gr-pestanas [data-id="cobro"]');
        const mias = [...document.querySelectorAll('.cc-gr-celda.club, .cc-gr-celda.mia')].slice(0, 6);
        mias.forEach((el, i) => { el.classList.add('produce'); setTimeout(() => el.classList.remove('produce'), 1200); lluvia(i % 2 ? 'diamantes' : 'monedas', el, meta, 2); });
    }

    /** Relojes (siguiente hora y fin de temporada): solo cambia su texto, sin repintar la sección. */
    function encenderReloj() {
        if (reloj) return;
        reloj = setInterval(() => {
            const cuerpo = document.getElementById('gacha-seccion-cuerpo');
            if (secciones.actual.tipo !== 'guerraRecursos' || !cuerpo || !datos) { clearInterval(reloj); reloj = null; return; }
            const pasado = Date.now() - leido;
            for (const el of cuerpo.querySelectorAll('[data-gr-reloj]')) {
                const falta = (el.dataset.grReloj === 'hora' ? datos.msHora : datos.msTemporada) - pasado;
                el.textContent = textoTiempo(falta);
                if (el.dataset.grReloj === 'hora' && falta <= 0) cargar(true);
            }
        }, 1000);
    }

    const chips = (recursos, sufijo = '') => Object.entries(recursos || {}).map(([k, v]) => `${secciones.recurso(k, v)}${sufijo}`).join(' ') || '<small class="nota">Nada todavía</small>';

    /** El mejor ataque de tus dos equipos (0 sin club o sin equipos en la nube). */
    const mejorAtaque = () => (datos.club ? Math.max(0, ...GUERRA_RECURSOS.equipos.map(c => (datos.yo.equipos[c].poder ? datos.yo.equipos[c].ataque : 0))) : 0);
    /** ¿Tu mejor equipo le gana hoy a esa posición? (sin escudo y de otro club o libre) */
    const alcanzable = (p) => !p.miClub && !(p.escudo > 0) && mejorAtaque() > p.defensa;
    /** La posición más valiosa (número más bajo) que puedes ganar ahora, o null. */
    const mejorObjetivo = () => datos.posiciones.find(alcanzable) || null;

    function celda(p) {
        const z = zonaDe(p.k);
        const estado = p.mia ? 'mia' : p.miClub ? 'club' : p.club ? 'otro' : 'libre';
        return `<button class="cc-gr-celda zona-${z.id} ${estado} ${alcanzable(p) ? 'alcanzable' : ''} ${elegida === p.k ? 'on' : ''} ${resultado?.k === p.k ? (resultado.gano ? 'gano' : 'perdio') : ''}" data-accion="gr-elegir" data-id="${p.k}"
            style="--c:${p.club ? colorClub(p.club, p.miClub) : 'transparent'}" title="${esc(`${p.k} · ${z.nombre}${p.club ? ` · ${p.nombreClub}` : ' · libre'}`)}" aria-label="Posición ${p.k}, ${esc(z.nombre)}${p.club ? `, de ${esc(p.nombreClub)}` : ', libre'}">
            <b>${p.k}</b><i class="fa-solid ${z.icono}"></i>${p.escudo > 0 ? '<i class="fa-solid fa-shield cc-gr-escudo"></i>' : ''}${p.mia ? '<i class="cc-gr-yo"></i>' : ''}</button>`;
    }

    function ficha(p) {
        const z = zonaDe(p.k), yo = datos.yo;
        const sinAtaques = yo.ataques <= 0, propia = p.miClub, escudo = p.escudo > 0;
        const lineaEquipo = (cual) => {
            const eq = yo.equipos[cual];
            const gana = eq.ataque > p.defensa;
            const motivo = !datos.club ? 'Únete a un club' : !eq.poder ? `Tu equipo ${cual} no está en la nube` : propia ? 'Ya es de tu club' : escudo ? 'Tiene escudo' : sinAtaques ? 'Sin ataques hoy' : atacando ? 'Atacando…' : '';
            const pct = Math.round(Math.max(4, Math.min(96, (eq.ataque / Math.max(1, eq.ataque + p.defensa)) * 100)));
            return `<div class="cc-gr-equipo">
              <span class="cc-gr-eq-nombre"><b>Equipo ${cual}</b><small>${eq.posicion ? `En la posición ${eq.posicion}` : 'Sin posición'}</small></span>
              <span class="cc-gr-choque ${gana ? 'gana' : 'pierde'}" style="--p:${pct}%"><i></i><small>${fmt(eq.ataque)} contra ${fmt(p.defensa)}</small></span>
              <span class="cc-etiqueta ${gana ? 'oferta' : ''}">${eq.poder ? (gana ? 'Ganas' : 'Pierdes') : '—'}</span>
              ${boton('gr-atacar', `<i class="fa-solid fa-flag"></i> Atacar`, motivo, `data-id="${p.k}" data-cual="${cual}"`, gana ? 'primario' : 'fantasma')}</div>`;
        };
        // Reforzar: tu equipo entra a la posición de tu club si es más fuerte que el que la defiende (no gasta ataques)
        const lineaRefuerzo = (cual) => {
            const eq = yo.equipos[cual];
            if (!eq.poder || (p.mia && p.cual === cual)) return '';
            const mas = Math.round(eq.poder) > p.poder;
            return `<div class="cc-gr-equipo"><span class="cc-gr-eq-nombre"><b>Equipo ${cual}</b><small>${eq.posicion ? `Deja la posición ${eq.posicion}` : 'Sin posición'}</small></span>
              <span class="nota">${fmt(eq.poder)} contra ${fmt(p.poder)} del que la defiende</span>
              ${boton('gr-reforzar', '<i class="fa-solid fa-people-arrows"></i> Reforzar', mas ? (atacando ? 'Moviendo…' : '') : 'No es más fuerte', `data-id="${p.k}" data-cual="${cual}"`, 'ok')}</div>`;
        };
        return `<section class="cc-panel cc-gr-ficha" data-clave="gr-${p.k}">
          <header><span class="cc-gr-ficha-ico zona-${z.id}"><i class="fa-solid ${z.icono}"></i></span>
            <span><small>Posición ${p.k}</small><b>${esc(z.nombre)}</b></span>
            <span class="cc-gr-produce">${chips(z.produce, '<small>/h</small>')}</span></header>
          <p class="nota">${p.club ? `<b style="color:${colorClub(p.club, p.miClub)}">${esc(p.nombreClub)}</b> · ${esc(p.nombre)} (equipo ${esc(p.cual)})${p.mia ? ' · <b>tu equipo</b>' : ''}` : 'Libre: la cuida una guarnición neutral.'}
            Defensa <b>${fmt(p.defensa)}</b>${escudo ? ` · <i class="fa-solid fa-shield"></i> escudo ${textoTiempo(p.escudo)}` : ''}.</p>
          ${resultado?.k === p.k ? `<div class="cc-gr-duelo ${resultado.gano ? 'gano' : 'perdio'}" aria-hidden="true"><i class="atk" style="--w:${Math.round(100 * resultado.ataque / Math.max(1, resultado.ataque + resultado.defensa))}%"></i><i class="def"></i><b>${fmt(resultado.ataque)}</b><b>${fmt(resultado.defensa)}</b></div><p class="cc-gr-resultado ${resultado.gano ? 'gano' : 'perdio'}"><i class="fa-solid ${resultado.gano ? 'fa-flag' : 'fa-shield-halved'}"></i> ${resultado.gano ? '¡Conquistada!' : 'Aguantó el ataque'} · ${fmt(resultado.ataque)} contra ${fmt(resultado.defensa)}</p>` : ''}
          ${propia ? `<p class="nota"><i class="fa-solid fa-shield-heart"></i> Es de tu club: produce para todos sus miembros cada hora.${p.mia ? ' Tu equipo la defiende con tu muralla.' : ''}</p>${GUERRA_RECURSOS.equipos.map(lineaRefuerzo).join('')}${p.mia ? lineaEscudo(p) : ''}` : GUERRA_RECURSOS.equipos.map(lineaEquipo).join('')}
        </section>`;
    }

    /** Escudo extra (tienda de insignias) en una posición que defiende tu equipo. */
    function lineaEscudo(p) {
        const a = TIENDA_GUERRA.escudo, ya = datos.yo.tienda?.escudo || 0;
        const motivo = ya >= a.porDia ? 'Ya usaste los de hoy' : datos.yo.insignias < a.costo ? `Faltan ${fmt(a.costo - datos.yo.insignias)} insignias` : comprando ? 'Comprando…' : '';
        return `<div class="cc-gr-herramientas">${boton('gr-comprar', `<i class="fa-solid fa-shield"></i> +${a.minutos} min de escudo · ${iconoRecurso('insignias')} ${a.costo}`, motivo, `data-id="escudo" data-k="${p.k}"`, 'fantasma')}</div>`;
    }

    /** Aviso de posiciones que te quitaron (últimas 24 h), con botón para ir a recuperarlas. */
    function avisoQuitadas() {
        const q = datos.yo.quitadas || [];
        if (!q.length) return '';
        return `<div class="cc-panel cc-gr-aviso" role="status"><i class="fa-solid fa-triangle-exclamation"></i>
          <span><b>Te ${q.length === 1 ? 'quitaron una posición' : `quitaron ${q.length} posiciones`}</b>
          <small>${q.slice(0, 3).map(x => `La ${x.k}: ${esc(x.por)} (${esc(x.club)})`).join(' · ')}</small></span>
          ${q.slice(0, 3).map(x => `<button class="btn chico" data-accion="gr-elegir" data-id="${x.k}"><i class="fa-solid fa-rotate-left"></i> Recuperar ${x.k}</button>`).join('')}</div>`;
    }

    // El mapa siempre a la vista (mitad izquierda); no es una pestaña
    function mapa() {
        return `<div class="cc-gr-mapa ${soloGano ? 'filtrar' : ''}" role="grid" aria-label="Mapa de la guerra de recursos">${datos.posiciones.map(celda).join('')}</div>`;
    }

    function pintarPosicion() {
        const lista = datos.posiciones;
        const p = elegida ? lista[elegida - 1] : null;
        const leyenda = ZONAS.map(z => `<span class="cc-gr-zona zona-${z.id}"><i class="fa-solid ${z.icono}"></i> ${esc(z.nombre)} <small>${z.desde}–${z.hasta}</small></span>`).join('');
        const mias = lista.filter(x => x.miClub).length;
        const ganables = lista.filter(alcanzable).length;
        // La ficha de la posición elegida (con los botones de atacar) y sus herramientas: va a la derecha del mapa
        return `${avisoQuitadas()}<div class="cc-gr-herramientas">
            ${boton('gr-objetivo', `<i class="fa-solid fa-crosshairs"></i> Mejor objetivo${ganables ? ` (${ganables})` : ''}`, ganables ? '' : 'Ninguna que ganes ahora', '', 'ok')}
            <button class="cc-pestana ${soloGano ? 'on' : ''}" data-accion="gr-filtro" aria-pressed="${soloGano}"><i class="fa-solid fa-filter"></i> Solo las que gano</button></div>
          ${p ? ficha(p) : '<section class="cc-panel cc-gr-ficha vacia"><p class="nota"><i class="fa-solid fa-hand-pointer"></i> Elige una posición del mapa para ver qué produce, quién la tiene y si tu equipo le gana. Las verdes las ganas hoy.</p></section>'}
          <details class="cc-gr-info"><summary><i class="fa-solid fa-circle-info"></i> ¿Cómo funciona?</summary>
            <div class="cc-gr-leyenda">${leyenda}</div>
            <p class="nota">Tu club tiene <b>${mias}</b> de ${GUERRA_RECURSOS.posiciones} posiciones. Toca una para verla. El más fuerte se queda con la posición; en empate se queda el que defiende. Las que tu mejor equipo gana hoy brillan en verde (<b>${ganables}</b>).</p>
            <p class="nota">Tope de cobro por día: ${Object.entries(TOPE_COBRO_DIA).map(([k, v]) => `${fmt(v)} ${esc(secciones.NOMBRE_RECURSO[k]?.[1] || k)}`).join(' · ')}. Lo que no cabe se queda para mañana.</p>
          </details>`;
    }

    function pintarStats() {
        const yo = datos.yo;
        const fila = (k) => {
            const s = STATS_GUERRA[k], n = yo.stats[k] || 0, max = n >= s.max, costo = costoStatGuerra(n);
            return `<li class="cc-fila cc-gr-stat">
              <span class="cc-gr-stat-ico"><i class="fa-solid ${s.icono}"></i></span>
              <span class="cc-fila-texto"><b>${esc(s.nombre)} <small>Nv. ${n}/${s.max}</small></b><small>${n ? esc(s.texto(n)) : 'Sin mejorar'}${max ? '' : ` → ${esc(s.texto(n + 1))}`}</small>
                <i class="gacha-barra" style="--v:${Math.round((n / s.max) * 100)}%"></i></span>
              ${boton('gr-mejorar', max ? 'Al máximo' : `<i class="fa-solid fa-medal"></i> ${fmt(costo)}`, max ? 'Nivel máximo' : yo.insignias < costo ? `Faltan ${fmt(costo - yo.insignias)}` : '', `data-id="${k}"`)}</li>`;
        };
        const t = yo.totales || {};
        const numero = (ico, texto, v) => `<span class="cc-gr-numero"><i class="fa-solid ${ico}"></i><b>${fmt(v || 0)}</b><small>${texto}</small></span>`;
        const cobrado = Object.fromEntries(Object.entries(t).filter(([k]) => k.startsWith('cobrado_')).map(([k, v]) => [k.slice(8), v]));
        return `<div class="cc-panel cc-gr-insignias">${iconoRecurso('insignias')}<b>${fmt(yo.insignias)}</b><small>insignias de guerra</small></div>
          <p class="nota"><b>Solo cuentan en la guerra de recursos</b>: no cambian tus partidos, la arena ni ningún otro modo. Las insignias salen de conquistar (+${GUERRA_RECURSOS.insigniasCaptura}), aguantar un ataque (+${GUERRA_RECURSOS.insigniasDefensa}) y de cada hora que tu equipo ocupa una posición. Se conservan entre temporadas.</p>
          <ul class="cc-lista">${LISTA_STATS_GUERRA.map(fila).join('')}</ul>
          <h3 class="cc-subtitulo">Tienda de insignias</h3>
          <ul class="cc-lista">${Object.entries(TIENDA_GUERRA).map(([id, a]) => {
              const ya = yo.tienda?.[id] || 0;
              const motivo = !datos.club ? 'Únete a un club' : ya >= a.porDia ? 'Ya compraste los de hoy' : yo.insignias < a.costo ? `Faltan ${fmt(a.costo - yo.insignias)}` : comprando ? 'Comprando…' : id === 'escudo' ? 'Se compra en la ficha de tu posición' : '';
              return `<li class="cc-fila"><span class="cc-gr-stat-ico"><i class="fa-solid ${a.icono}"></i></span>
                <span class="cc-fila-texto"><b>${esc(a.nombre)}</b><small>${esc(a.texto)} · ${ya}/${a.porDia} hoy</small></span>
                ${boton('gr-comprar', `${iconoRecurso('insignias')} ${a.costo}`, motivo, `data-id="${id}"`)}</li>`;
          }).join('')}</ul>
          <p class="nota">Zonas conquistadas esta temporada: ${ZONAS.map(z => `<span class="cc-etiqueta ${yo.zonas?.includes(z.id) ? 'oferta' : ''}"><i class="fa-solid ${z.icono}"></i> ${esc(z.nombre)}</span>`).join(' ')} · la primera conquista de cada zona da +${GUERRA_RECURSOS.insigniasPrimeraZona} insignias.</p>
          <h3 class="cc-subtitulo">Tus números de guerra</h3>
          <div class="cc-gr-numeros">${numero('fa-flag', 'conquistas', t.capturas)}${numero('fa-shield-halved', 'defensas', t.defensas)}${numero('fa-xmark', 'ataques fallidos', t.derrotas)}${numero('fa-person-walking-arrow-right', 'posiciones perdidas', t.perdidas)}${numero('fa-clock', 'horas ocupando', t.horas)}</div>
          <h3 class="cc-subtitulo">Lo que has cobrado</h3><p>${chips(cobrado)}</p>`;
    }

    function pintarClubes() {
        const r = datos.ranking;
        const fila = (x, i) => `<li class="cc-fila cc-rank-fila ${datos.club?.id === x.id ? 'mio' : ''}"><b class="cc-rank-lugar">${i + 1}</b>
            <span class="cc-gr-bandera" style="--c:${colorClub(x.id, datos.club?.id === x.id)}"><i class="fa-solid fa-flag"></i></span>
            <span class="cc-rank-nombre"><b>${esc(x.nombre)}${datos.club?.id === x.id ? ' <span class="cc-etiqueta especial">Tu club</span>' : ''}</b><small>${x.posiciones} ${x.posiciones === 1 ? 'posición' : 'posiciones'}</small></span>
            <b class="cc-rank-valor"><i class="fa-solid fa-star"></i> ${fmt(x.puntos)}</b></li>`;
        return `<p class="nota">La temporada termina en <b data-gr-reloj="temporada">${textoTiempo(datos.msTemporada)}</b>. Cada posición da puntos por hora a su club (más arriba, más puntos). Premio a <b>cada miembro</b>: ${PREMIO_TEMPORADA.map((p, i) => `${i + 1}.º ${fmt(p.diamantes)} diamantes y ${fmt(p.monedas)} monedas`).join(' · ')} (llega al buzón).</p>
          ${r.length ? `<ol class="cc-lista cc-rank-lista">${r.map(fila).join('')}</ol>` : '<p class="nota">Ningún club ha conquistado nada esta temporada. ¡Sé el primero!</p>'}`;
    }

    function pintarRegistro() {
        const r = datos.registro;
        if (!r.length) return '<p class="nota">Todavía no hay ataques esta temporada.</p>';
        return `<p>${secciones.botonCompacto()}</p><ul class="cc-lista">${r.map(e => `<li class="cc-fila cc-gr-evento ${e.gano ? 'gano' : 'perdio'}"><i class="fa-solid ${e.gano ? 'fa-flag' : 'fa-shield-halved'}"></i>
            <span class="cc-fila-texto"><b>${esc(e.atacante.nombre)} <small>(${esc(e.atacante.club)})</small> ${e.gano ? 'conquistó' : 'no pudo con'} la ${e.k}</b>
            <small>${e.defensor ? `${esc(e.defensor.nombre)} (${esc(e.defensor.club)})` : 'Guarnición neutral'} · ${fmt(e.ataque)} contra ${fmt(e.defensa)} · ${new Date(e.t).toLocaleString('es-MX', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}</small></span></li>`).join('')}</ul>`;
    }

    function pintar() {
        const usr = u();
        if (!desbloqueado(usr.nivelCuenta, 'guerraRecursos')) return { titulo: 'Guerra de recursos', html: candado(textoCandado('guerraRecursos')) };
        cargar();
        if (!datos) return { titulo: 'Guerra de recursos', html: error ? `<p class="gacha-motivo">${esc(error)}</p>${boton('gr-recargar', '<i class="fa-solid fa-rotate"></i> Reintentar')}` : esqueletoMapa() };
        encenderReloj();
        const yo = datos.yo, club = datos.club;
        const pendiente = Object.keys(yo.pendiente).length > 0;
        // Pestañas solo con ícono (el nombre va en title/aria-label) para que quepan junto al mapa
        const pestanaBtn = (id, ico, texto, aviso = false) => `<button class="cc-pestana ${pestana === id ? 'on' : ''} ${aviso ? 'aviso' : ''}" data-accion="gr-pestana" data-id="${id}" title="${texto}" aria-label="${texto}${aviso ? ' (hay algo por cobrar)' : ''}" aria-pressed="${pestana === id}"><i class="fa-solid ${ico}"></i></button>`;
        // Barra del club, avisos, pestañas y su contenido van todos a la derecha; el mapa ocupa la izquierda completa
        const mias = datos.posiciones.filter(x => x.miClub).length;
        // Pestaña «Producción y cobro»: lo que produce tu club, lo que tienes sin cobrar y el botón Cobrar
        const pintarCobro = () => club ? `<div class="cc-panel cc-gr-club">
              <span class="cc-gr-ataques" title="Ataques de hoy"><i class="fa-solid fa-chess-board"></i><b>${yo.ataques}/${yo.ataquesMax}</b><small>ataques hoy</small></span>
              <span class="cc-gr-ataques" title="Posiciones de tu club"><i class="fa-solid fa-flag"></i><b>${mias}/${GUERRA_RECURSOS.posiciones}</b><small>posiciones</small></span>
              <div class="cc-gr-cobrar">${boton('gr-cobrar', '<i class="fa-solid fa-hand-holding-dollar"></i> Cobrar', cobrando ? 'Cobrando…' : pendiente ? '' : 'Nada por cobrar')}</div></div>
            <div><small class="cc-gr-etq">${esc(club.nombre)} produce por hora</small><p class="cc-gr-chips">${chips(club.produccion, '<small>/h</small>')}</p></div>
            <div data-gr-pendiente><small class="cc-gr-etq">Para ti, sin cobrar${yo.botin > 1 ? ` (+${Math.round((yo.botin - 1) * 100)} % de botín)` : ''}</small><p class="cc-gr-chips">${chips(yo.pendiente)}</p></div>
            <p class="nota">Siguiente producción en <b data-gr-reloj="hora">${textoTiempo(datos.msHora)}</b>. Tope de cobro por día: ${Object.entries(TOPE_COBRO_DIA).map(([k, v]) => `${fmt(v)} ${esc(secciones.NOMBRE_RECURSO[k]?.[1] || k)}`).join(' · ')}.</p>`
            : `<p class="nota"><i class="fa-solid fa-circle-info"></i> Necesitas un club para atacar y cobrar. Mientras, puedes ver el mapa.</p>${boton('gr-ir-club', '<i class="fa-solid fa-shield-heart"></i> Ir a Club')}`;
        const arriba = `${error ? `<p class="gacha-motivo">${esc(error)}</p>` : ''}
          ${club && !yo.equipos.A.poder ? '<p class="nota gacha-motivo">El servidor todavía no conoce tu equipo: guarda en la nube desde tu perfil. Tu poder en la guerra es el de tu última subida.</p>' : ''}`;
        const cuerpo = { posicion: pintarPosicion, cobro: pintarCobro, stats: pintarStats, clubes: pintarClubes, registro: pintarRegistro }[pestana]();
        const html = `<div class="cc-gr-cuerpo">${mapa()}
            <div class="cc-gr-lado">
              ${arriba}
              <div class="cc-pestanas cc-gr-pestanas">${pestanaBtn('posicion', 'fa-location-dot', 'Posición')}${pestanaBtn('cobro', 'fa-hand-holding-dollar', 'Producción y cobro', club && pendiente)}${pestanaBtn('stats', 'fa-medal', 'Estadísticas')}${pestanaBtn('clubes', 'fa-trophy', 'Clubes')}${pestanaBtn('registro', 'fa-scroll', 'Registro')}<button class="cc-pestana" data-accion="gr-recargar" aria-label="Actualizar mapa" title="Actualizar mapa"><i class="fa-solid fa-rotate"></i></button></div>
              <div class="cc-gr-panel">${cuerpo}</div>
            </div>
          </div>`;
        return { titulo: 'Guerra de recursos', html: club ? `<div class="cc-tema-club" style="--club:${colorClub(club.id)}">${html}</div>` : html };
    }

    async function accion(a, b) {
        if (!a.startsWith('gr-')) return false;
        const id = b.dataset.id;
        if (a === 'gr-pestana') { pestana = id; sonar('boton'); secciones.pintar(); return true; }
        if (a === 'gr-elegir') { pestana = 'posicion'; elegida = Number(id); if (resultado?.k !== elegida) resultado = null; sonar('boton'); secciones.pintar(); return true; }
        if (a === 'gr-recargar') { sonar('boton'); await cargar(true); return true; }
        if (a === 'gr-filtro') { soloGano = !soloGano; sonar('boton'); secciones.pintar(); return true; }
        if (a === 'gr-objetivo') {
            const p = mejorObjetivo();
            if (p) { pestana = 'posicion'; elegida = p.k; resultado = null; sonar('boton'); secciones.pintar(); document.querySelector('.cc-gr-ficha')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
            return true;
        }
        if (a === 'gr-ir-club') { sonar('boton'); secciones.abrir('club'); return true; }
        if (a === 'gr-atacar') {
            if (atacando) return true;
            const k = Number(id), cual = b.dataset.cual;
            atacando = k; sonar('boton'); secciones.pintar();
            const r = await sesion.atacarPosicion(k, cual);
            atacando = null;
            if (!r.ok) { toast(esc(mensajeError(r))); await cargar(true); return true; }
            datos = r.datos.vista; leido = Date.now();
            resultado = { k, gano: r.datos.gano, ataque: r.datos.ataque, defensa: r.datos.defensa };
            sonar(r.datos.gano ? 'victoria' : 'boton');
            toast(r.datos.gano ? `<i class="fa-solid fa-flag"></i> ¡Conquistaste la posición ${k}!${r.datos.primeraZona ? ` +${GUERRA_RECURSOS.insigniasPrimeraZona} insignias por tu primera conquista en ${esc(zonaDe(k).nombre)}` : ''}` : `<i class="fa-solid fa-shield-halved"></i> La posición ${k} aguantó`);
            secciones.pintar();
            return true;
        }
        if (a === 'gr-cobrar') {
            if (cobrando) return true;
            cobrando = true; secciones.pintar();
            const r = await sesion.cobrarGuerraRecursos();
            cobrando = false;
            if (r.datos?.vista) { datos = r.datos.vista; leido = Date.now(); }
            if (!r.ok) toast(esc(mensajeError(r)));
            else if (r.cobrado) { sonar('victoria'); toast(`<i class="fa-solid fa-hand-holding-dollar"></i> Cobraste ${Object.entries(r.cobrado).map(([k, v]) => `${fmt(v)} ${esc(secciones.NOMBRE_RECURSO[k]?.[1] || k)}`).join(' · ')}`); }
            else toast('Hoy ya llegaste al tope de cobro');
            secciones.pintar();
            return true;
        }
        if (a === 'gr-reforzar') {
            if (atacando) return true;
            const k = Number(id), cual = b.dataset.cual;
            atacando = k; sonar('boton'); secciones.pintar();
            const r = await sesion.reforzarPosicion(k, cual);
            atacando = null;
            if (!r.ok) { toast(esc(mensajeError(r))); await cargar(true); return true; }
            datos = r.datos.vista; leido = Date.now();
            sonar('victoria');
            toast(`<i class="fa-solid fa-people-arrows"></i> Tu equipo ${cual} ahora defiende la ${k}${r.datos.dejo ? ` (dejó la ${r.datos.dejo})` : ''}`);
            secciones.pintar();
            return true;
        }
        if (a === 'gr-comprar') {
            if (comprando) return true;
            comprando = true; secciones.pintar();
            const r = await sesion.comprarGuerra(id, Number(b.dataset.k) || 0);
            comprando = false;
            if (!r.ok) { toast(esc(mensajeError(r))); secciones.pintar(); return true; }
            datos = r.datos.vista; leido = Date.now();
            sonar('superListo');
            toast(`<i class="fa-solid ${TIENDA_GUERRA[id].icono}"></i> ${esc(TIENDA_GUERRA[id].nombre)}: ${esc(TIENDA_GUERRA[id].texto)}`);
            secciones.pintar();
            return true;
        }
        if (a === 'gr-mejorar') {
            const r = await sesion.mejorarStatGuerra(id);
            if (!r.ok) { toast(esc(mensajeError(r))); return true; }
            datos = r.datos.vista; leido = Date.now();
            sonar('victoria');
            toast(`<i class="fa-solid ${STATS_GUERRA[id].icono}"></i> ${esc(STATS_GUERRA[id].nombre)} al nivel ${datos.yo.stats[id]}`);
            secciones.pintar();
            return true;
        }
        return false;
    }

    secciones.registrar({ pintores: { guerraRecursos: pintar }, accion });
    /** Aviso para el home (con lo último que se leyó): posiciones perdidas o producción por cobrar. */
    function aviso() {
        if (!datos?.club) return '';
        const q = datos.yo.quitadas?.length || 0;
        if (q) return `Te quitaron ${q === 1 ? 'una posición' : `${q} posiciones`}`;
        return Object.keys(datos.yo.pendiente || {}).length ? 'Producción por cobrar' : '';
    }
    return { cargar, aviso, totales: () => datos?.yo?.totales || null };
}
