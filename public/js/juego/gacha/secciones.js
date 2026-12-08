// Juego gacha, fases 3 y 4: secciones del menú (una sola pantalla, p-gacha-seccion, que se pinta según la
// sección): equipo y química, ficha del jugador (entrenar, estrellas, ascenso, habilidades, potencial,
// botín y almas), sobres, tiendas, misiones, taller (equipo y artefactos), torre, reto diario y evento.
// Todo se guarda en el teléfono (sesion.guardarLocal); los sobres los abre el Worker.
import {
    nivelMaximoJugador, desbloqueado, textoCandado, nivelPara, COSTO_ESTRELLA, NIVEL_POR_ESTRELLAS, FRAGMENTOS_RECLUTAR, motivoEstrella, subirEstrella,
    ESTRELLAS_MAX, estrellasHtml, nombreEstrella, bonoEstrellas,
    ASCENSOS, siguienteCategoria, motivoAscenso, ascender, baseDe, topeDeBase, aceptaGlobales, motivoGlobales, usarGlobales, costoEntrenar, costoHabilidad, motivoHabilidad, mejorarHabilidad,
    PUERTAS, PUERTAS_CATEGORIA, COSTO_PUERTA, motivoPuerta, abrirPuerta, quimica,
} from './progreso.js';
import {
    TIENDAS, tiendaAbierta, candadoTienda, articulosDe, motivoCompra, comprar, articuloVigente, NIVEL_MAX_ARTEFACTO, comprasVigentes, proximoReinicio, dar,
    SOBRES, GARANTIA_LEYENDA, costoArma, motivoArma, mejorarArma, REQ_DESPERTAR, costoDespertar, motivoDespertar, despertarArma,
    ARTEFACTOS, costoArtefacto, motivoArtefacto, mejorarArtefacto, EQUIPO, costoEquipo, motivoEquipo, mejorarEquipo,
    ALMAS, LISTA_ALMAS, espaciosAlma, equiparAlma, pisoTorre, PISOS_POR_DIA, MISIONES, PREMIO_TODAS, misionCumplida, misionCobrada,
    cobrarMision, avanzarMisiones, estadoMision, probabilidadesSobre, agruparCartas, eventoDe, jugadorDelEvento, lesionActiva, minutosLesion, motivoCurar, curarLesion,
} from './economia.js';
import { nuevoJugador, sumarXpJugador, xpParaSubir, poderJugador, diaDe, jugadorParaPartido } from './reglas.js';
import { JUGADAS_ESTILO, LESION } from './combate.js';
import { ESTILOS, TALENTOS } from './catalogo.js';
import { SUPER } from '../superpoderes.js';
import { iconoRecurso, contar, lluvia, revelarSobre, sobreArte, particulasHtml, estallido, cofre } from './visual.js';
import { marcoDe, tieneHolo, posicionDe, NOMBRE_POSICION, etiquetasTienda, segmentosProbabilidad, medidorGarantia, direccionSeccion } from './efectos.js';
import { bustoJugador } from './avatar.js';
import { chipCuenta, pildoraEnergia, pintarEnergiaEn, verDiamantes } from './barra.js';
import { MVP, PODERES_MVP, mvpActivo, fragmentosParaReclutar } from './mvp.js';

const NOMBRE_RECURSO = {
    monedas: ['fa-coins', 'monedas'], diamantes: ['fa-gem', 'diamantes'], materialAscenso: ['fa-arrow-up-wide-short', 'material de ascenso'],
    materialPotencial: ['fa-dharmachakra', 'material de potencial'], libroHabilidad: ['fa-book', 'libros de habilidad'],
    medallasTorre: ['fa-medal', 'medallas de torre'], fichasEvento: ['fa-ticket', 'fichas de evento'],
    puntosArena: ['fa-ranking-star', 'puntos de arena'], monedasClub: ['fa-people-group', 'monedas de club'], tokensGuerra: ['fa-flag', 'tokens de guerra'],
    fragmentosGlobales: ['fa-puzzle-piece', 'fragmentos globales'], diamantesArtefacto: ['fa-diamond', 'diamantes de artefacto'],
};
const RAREZA = { normal: 'Normal', epico: 'Épico', leyenda: 'Leyenda' };

/**
 * `c`: { $, esc, fmt, ir, sonar, toast, sesion, mediaDe, refuerzo(id), equipoPartido(), jugarTorre(piso), jugarReto(),
 *        retoDelDia(), elegirFragmento(de), confirmar(titulo, texto, boton), irVestidor() }.
 */
export function crearSecciones(c) {
    const { $, esc, fmt, sonar, toast, sesion } = c;
    let actual = { tipo: null, arg: null };
    let cambio = null;          // id de la banca elegido para entrar al equipo
    let ultimoSobre = null;     // lo que salió en el último sobre
    let festejar = null;        // { id, que: 'estrella' | 'nivel' | 'categoria' } para el estallido después de pintar

    const u = () => sesion.usuario;
    /** Categoría del MVP del evento que corre ahora (sus fragmentos cuestan más), o null. */
    const mvpCategoria = (ahora) => mvpActivo(sesion.mvps || [], ahora)?.mvp?.categoria || null;
    const base = (id) => sesion.porId().get(id) || c.refuerzo(id);
    const recurso = (k, n) => `<span class="gacha-rec">${iconoRecurso(k, NOMBRE_RECURSO[k]?.[0] || 'fa-circle')} ${fmt(n)} ${esc(NOMBRE_RECURSO[k]?.[1] || k)}</span>`;
    // Barra superior global, versión compacta (barra.js): chip de la cuenta, energía, monedas y diamantes.
    // Las píldoras recuerdan el último valor para animar el cambio.
    const vistos = {};
    function pintarBarra() {
        const usr = u();
        $('gacha-seccion-cuenta').innerHTML = chipCuenta(usr, esc);
        const caja = $('gacha-seccion-recursos');
        const monedas = ['monedas', ...(verDiamantes(usr) ? ['diamantes'] : [])];
        caja.innerHTML = pildoraEnergia('gacha-seccion-energia') + monedas.map(k => `<span class="ccg-pildora" title="${esc(NOMBRE_RECURSO[k][1])}">${iconoRecurso(k)}<b data-k="${k}" data-valor="${vistos[k] ?? (usr.recursos[k] || 0)}">${fmt(vistos[k] ?? (usr.recursos[k] || 0))}</b></span>`).join('');
        pintarEnergiaEn($('gacha-seccion-energia'), usr);
        $('gacha-seccion-energia').addEventListener('click', async () => { sonar('boton'); if (await c.ofrecerEnergia?.()) pintarBarra(); });
        for (const b of caja.querySelectorAll('b[data-k]')) {
            const k = b.dataset.k, ahora = u().recursos[k] || 0;
            if (vistos[k] !== undefined && ahora > vistos[k]) lluvia(k, { x: innerWidth / 2, y: innerHeight * 0.55 }, b.parentElement, 6);
            contar(b, ahora);
            vistos[k] = ahora;
        }
    }
    const candado = (texto) => `<p class="gacha-candado"><i class="fa-solid fa-lock"></i> ${esc(texto)}</p>`;
    /** Cabecera de una sección de modo (sistema de diseño → .cc-hero). `tono`: accion, especial, premio, ok o azul.
     *  `arte` reemplaza al icono (p. ej. el busto de un jugador); `dato`/`datoSub` van a la derecha; `chips` debajo. */
    const hero = ({ icono = 'fa-futbol', arte = '', titulo, sub = '', tono = 'azul', dato = '', datoSub = '', chips = '' }) => `<div class="cc-hero ${tono}">
        <span class="cc-hero-ico">${arte || `<i class="fa-solid ${icono}"></i>`}</span>
        <span class="cc-hero-texto">${sub ? `<small>${sub}</small>` : ''}<b>${titulo}</b>${chips ? `<span class="cc-hero-chips">${chips}</span>` : ''}</span>
        ${dato !== '' ? `<span class="cc-hero-dato"><b>${dato}</b>${datoSub ? `<small>${datoSub}</small>` : ''}</span>` : ''}</div>`;
    /** Fila de jugador con busto, categoría, nivel y estrellas (listas de duelo, partido doble, amigos…). */
    const filaJugador = (id, j, derecha = '', clase = '') => `<li class="cc-fila cc-fila-jugador ${clase}">
        <span class="cc-fila-busto cat-${esc(j?.categoria || 'C')} marco-${marcoDe(j?.categoria)} pos-${posicionDe(base(id).estilo)}">${bustoJugador(base(id))}<span class="gacha-cat cat-${esc(j?.categoria || 'C')}">${esc(j?.categoria || 'C')}</span></span>
        <span class="cc-fila-texto"><b>${esc(base(id).nombre)}</b><small>Nv. ${j?.nivel || 1} · ${estrellasHtml(j?.estrellas || 1)}</small></span>${derecha}</li>`;
    /** Tiempo hasta la medianoche (los retos y límites del día se reinician con diaDe, en hora local). */
    const hastaManana = () => { const a = new Date(), m = new Date(a); m.setHours(24, 0, 0, 0); const f = m - a; return `${Math.floor(f / 3600000)} h ${Math.floor((f % 3600000) / 60000)} min`; };
    /** Premios como chips con icono. */
    const chipsPremio = (premio) => Object.entries(premio).map(([k, v]) => `<span class="cc-etiqueta premio-chip">${k === 'alma' ? '<i class="fa-solid fa-wand-sparkles"></i> Alma' : `${iconoRecurso(k, NOMBRE_RECURSO[k]?.[0] || 'fa-circle')} ${fmt(v)}`}</span>`).join('');
    const boton = (accion, texto, motivo = '', extra = '', clase = 'primario') => `<button class="btn ${motivo ? '' : clase} gacha-accion" data-accion="${accion}" ${extra} ${motivo ? 'disabled' : ''}>${texto}</button>${motivo ? `<small class="nota gacha-motivo">${esc(motivo)}</small>` : ''}`;

    async function guardar(nuevo, { evento = false, mejora = false, texto = '' } = {}) {
        let n = nuevo;
        if (mejora) n = avanzarMisiones(n, { mejora1: 1 });
        await sesion.guardarLocal(n, { evento });
        if (texto) toast(texto);
        sonar('boton');
        pintar();
    }

    function abrir(tipo, arg = null) {
        // Transición: desliza hacia un lado según el orden de las secciones (solo si ya estabas en una)
        const yaEstaba = $('p-gacha-seccion')?.classList.contains('activa');
        const dir = yaEstaba ? direccionSeccion(actual.tipo, tipo) : null;
        actual = { tipo, arg };
        if (tipo !== 'equipo') cambio = null;
        c.ir('gacha-seccion');
        const cuerpo = $('gacha-seccion-cuerpo');
        if (dir && cuerpo) { cuerpo.classList.remove('entra-adelante', 'entra-atras'); void cuerpo.offsetWidth; cuerpo.classList.add(`entra-${dir}`); }
    }

    function pintar() {
        if (!u()) return;
        const p = PINTORES[actual.tipo];
        if (!p) return;
        const { titulo, html } = p(actual.arg);
        $('gacha-seccion-titulo').textContent = titulo;
        pintarBarra();
        $('gacha-seccion-cuerpo').innerHTML = html;
        if (festejar) {
            const f = festejar; festejar = null;
            const el = $('gacha-seccion-cuerpo').querySelector(f.que === 'estrella' ? '.ccg-estrellas-ficha' : '.gacha-ficha-avatar');
            if (el) requestAnimationFrame(() => estallido(el, f.que === 'categoria' ? 'var(--cc-morado-claro)' : 'var(--cc-oro)'));
        }
    }

    // ------------------------------------------------------------ Equipo y química

    function pintarEquipo() {
        const usr = u();
        const filas = (ids, titulares) => ids.map((id, i) => {
            const j = usr.jugadores[id], b = base(id);
            const elegido = cambio === id;
            const herido = lesionActiva(j, Date.now());
            return `<li class="gacha-jugador ${elegido ? 'elegido' : ''} ${herido ? 'lesionado' : ''}">
              <span class="gacha-cat cat-${esc(j.categoria)}">${esc(j.categoria)}</span>
              <div><b>${titulares && i === 0 ? '<i class="fa-solid fa-hand"></i> ' : ''}${esc(b.nombre)}${herido ? ` <i class="fa-solid fa-kit-medical gacha-icono-lesion" title="Lesionado: ${minutosLesion(j, Date.now())} min"></i>` : ''}</b>
                <small>Nv ${j.nivel}/${nivelMaximoJugador(j)} · ${estrellasHtml(j.estrellas)} · ${fmt(j.fragmentos)} frag.</small></div>
              <div class="gacha-fila-botones">
                ${titulares ? (cambio ? `<button class="btn chico primario" data-accion="entrar" data-id="${esc(id)}">Cambiar</button>` : '')
                    : `<button class="btn chico" data-accion="elegir-cambio" data-id="${esc(id)}">${elegido ? 'Elegido' : 'Al equipo'}</button>`}
                <button class="btn chico" data-accion="ver" data-id="${esc(id)}"><i class="fa-solid fa-id-card"></i></button>
              </div></li>`;
        }).join('');
        const banca = Object.keys(usr.jugadores).filter(id => !usr.alineacion.includes(id))
            .sort((a, b) => poderJugador(base(b).media, usr.jugadores[b]) - poderJugador(base(a).media, usr.jugadores[a]));
        const sueltos = Object.entries(usr.inventario?.fragmentos || {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
        const q = quimica(usr.alineacion.map(base), usr.formacion, usr.nivelCuenta);
        const html = `
          <h3 class="titulo-top">Titulares</h3>
          ${cambio ? `<p class="nota">Toca <b>Cambiar</b> en el titular que sale por ${esc(base(cambio).nombre)}. El primero es el portero.</p>` : ''}
          <ol class="gacha-equipo">${filas(usr.alineacion, true)}</ol>
          <h3 class="titulo-top">Química (formación ${esc(usr.formacion)})</h3>
          <ul class="gacha-lista-simple">${q.lineas.map(l => `<li class="${l.abierto ? '' : 'cerrado'}">${l.abierto ? '<i class="fa-solid fa-link"></i>' : '<i class="fa-solid fa-lock"></i>'} ${esc(l.texto)}${l.abierto ? '' : ` <small>(nivel ${l.nivel})</small>`}</li>`).join('') || '<li class="nota">Sin bonos: junta 3 del mismo estilo o 2 de la misma generación.</li>'}</ul>
          <h3 class="titulo-top">Banca (${banca.length})</h3>
          ${banca.length ? `<ol class="gacha-equipo">${filas(banca, false)}</ol>` : '<p class="nota">Consigue más jugadores con fragmentos (sobres, tiendas, reto diario).</p>'}
          <h3 class="titulo-top">Por reclutar</h3>
          ${!desbloqueado(usr.nivelCuenta, 'fragmentos') ? candado(textoCandado('fragmentos')) : sueltos.length ? `<ul class="gacha-lista-simple">${sueltos.map(([id, n]) => { const pide = fragmentosParaReclutar(base(id), FRAGMENTOS_RECLUTAR); return `<li><span>${base(id).mvp ? `<span class="gacha-mvp-chip">MVP ${esc(base(id).mvp.categoria)}</span> ` : ''}${esc(base(id).nombre)} · <b>${n}/${pide}</b> fragmentos</span>
              ${n >= pide ? `<button class="btn chico primario" data-accion="reclutar" data-id="${esc(id)}">Reclutar</button>` : ''}</li>`; }).join('')}</ul>` : `<p class="nota">Con ${FRAGMENTOS_RECLUTAR} fragmentos de un jugador que no tienes, lo reclutas.</p>`}`;
        return { titulo: 'Equipo', html };
    }

    // ------------------------------------------------------------ Ficha del jugador

    function pintarJugador(id) {
        const usr = u(), j = usr.jugadores[id], b = base(id), nc = usr.nivelCuenta;
        if (!j) return { titulo: 'Jugador', html: '<p class="nota">Ya no está en tu equipo.</p>' };
        const max = nivelMaximoJugador(j);
        const est = ESTILOS[b.estilo];
        const enPartido = usr.alineacion.includes(id) ? c.equipoPartido().find(x => x.id === id) : jugadorParaPartido(b, j, c.mediaDe, { nivelCuenta: nc });
        const stats = ['tiro', 'velocidad', 'pase', 'defensa', 'control', 'porteria'];
        const sig = siguienteCategoria(j.categoria);
        const asc = sig ? ASCENSOS[sig] : null;
        const nombresJugadas = (JUGADAS_ESTILO[b.estilo] || []).map(x => x.nombre);
        const habil = ['1', '2', '3', 'S'].map((t, k) => {
            const n = j.habilidades[k], costo = costoHabilidad(n);
            const nombre = k < 3 ? `${t} · ${nombresJugadas[k] || 'Jugada'}` : `Súper · ${b.mvp ? b.mvp.poderes.map(p => PODERES_MVP[p]?.nombre).join(' / ') : SUPER[b.super]?.nombre || ''}`;
            return `<li><span>${esc(nombre)} <b>Nv ${n}/10</b></span>${n < 10 ? boton(`habilidad-${k}`, `+1 (${costo.libros} <i class="fa-solid fa-book"></i> · ${fmt(costo.monedas)} <i class="fa-solid fa-coins"></i>)`, motivoHabilidad(usr, id, k)) : ''}</li>`;
        }).join('');
        const puertas = Array.from({ length: 6 }, (_, k) => `<span class="gacha-puerta ${k < (j.potencial || 0) ? 'abierta' : k < PUERTAS_CATEGORIA[j.categoria] ? '' : 'cerrada'}" title="${esc(PUERTAS[k + 1])}">${k + 1}</span>`).join('');
        const sigPuerta = (j.potencial || 0) + 1;
        const espacios = espaciosAlma(j.categoria);
        const inv = usr.inventario?.almas || {};
        const almas = [0, 1, 2].map(k => {
            if (k >= espacios) return `<li class="cerrado"><i class="fa-solid fa-lock"></i> Espacio ${k + 1} (${['S', 'SSR', 'SP'][k]})</li>`;
            const puesta = j.almas?.[k];
            const opciones = ['<option value="">— Vacío —</option>', ...LISTA_ALMAS.filter(a => a === puesta || inv[a] > 0)
                .map(a => `<option value="${a}" ${a === puesta ? 'selected' : ''}>${esc(ALMAS[a].nombre)}${a === puesta ? '' : ` (${inv[a]})`}</option>`)].join('');
            return `<li><span>Espacio ${k + 1}</span><select class="gacha-select" data-alma="${k}" data-id="${esc(id)}">${opciones}</select></li>`;
        }).join('');
        // Carta que se voltea al tocarla: al frente el busto (marco por categoría, fondo por posición,
        // partículas y brillo holográfico en las altas) y atrás el poder y sus estadísticas
        const cat = esc(j.categoria), portero = usr.alineacion[0] === id, pos = posicionDe(b.estilo, portero);
        const frente = `<span class="gacha-ficha-avatar cat-${cat} marco-${marcoDe(j.categoria)} pos-${pos} ${tieneHolo(j.categoria) ? 'ccg-holo' : ''}">${bustoJugador(b, { portero })}${particulasHtml(j.categoria)}<span class="gacha-cat cat-${cat}">${cat}</span></span>`;
        const reverso = `<span class="ccg-reverso cat-${cat} marco-${marcoDe(j.categoria)}"><b>${fmt(poderJugador(b.media, j))}</b><small>Poder</small>
            <span class="ccg-reverso-stats">${stats.map(s => `<span><small>${s.slice(0, 3).toUpperCase()}</small><b>${Math.round(enPartido[s])}</b></span>`).join('')}</span></span>`;
        const html = `
          <div class="gacha-ficha cat-${cat}">
            <button class="ccg-volteable" data-accion="voltear-ficha" aria-pressed="false" aria-label="Voltear la carta de ${esc(b.nombre)}" title="Toca para voltear"><span class="ccg-cara-ficha frente">${frente}</span><span class="ccg-cara-ficha reverso">${reverso}</span></button>
            <div><h2>${esc(b.nombre)}</h2>
              <p class="nota"><span class="cc-etiqueta pos-${pos}"><i class="fa-solid fa-location-crosshairs"></i> ${NOMBRE_POSICION[pos]}</span> <span class="ccg-estrellas-ficha">${estrellasHtml(j.estrellas, true)}</span> · Nv ${j.nivel}/${max} · <i class="fa-solid ${est?.icono || 'fa-futbol'}"></i> ${esc(est?.nombre || '')}${b.vinculo ? ` · ${esc(b.vinculo)}` : ''}</p>
              ${b.mvp ? `<p class="gacha-mvp-titulo" style="--c:${MVP[b.mvp.categoria]?.color}"><i class="fa-solid fa-crown"></i> MVP ${esc(b.mvp.categoria)} · ${esc(b.mvp.nombreEvento || '')}</p>` : ''}
              <p class="nota">${desbloqueado(nc, 'talento') ? `<i class="fa-solid fa-dna"></i> Talento: ${esc(TALENTOS[b.talento]?.nombre || '')} — ${esc(TALENTOS[b.talento]?.detalle || '')}` : `<i class="fa-solid fa-lock"></i> Talento innato: ${esc(textoCandado('talento'))}`}</p>
            </div>
          </div>
          <div class="barras gacha-barras">${stats.map(s => `<div>${s.slice(0, 3).toUpperCase()}<b>${Math.round(enPartido[s])}</b><i style="--v:${Math.min(100, enPartido[s])}%;--c:var(--cc-morado-claro)"></i></div>`).join('')}</div>
          <p class="nota">Crítico ${Math.round((enPartido.combate?.critico || 0) * 100)} % · Precisión ${enPartido.combate?.precision} · Resistencia ${enPartido.combate?.resistencia} · Poder ${fmt(poderJugador(b.media, j))}</p>
          <p class="nota"><i class="fa-solid fa-shield-heart"></i> La resistencia aguanta los balonazos: con más resistencia, cada balonazo quita menos aguante (en 0 sale lesionado ${LESION.horas} h).</p>
          ${lesionActiva(j, Date.now()) ? `<div class="gacha-aviso-lesion"><i class="fa-solid fa-kit-medical"></i> Lesionado: sana en ${minutosLesion(j, Date.now())} min. Mientras, juega con la mitad de aguante.
            ${boton('curar', `Curar ya (${fmt(LESION.costoCurar)} <i class="fa-solid fa-coins"></i>)`, motivoCurar(usr, id, Date.now()))}</div>` : ''}
          ${b.mvp ? `<h3 class="titulo-top">Poderes MVP</h3><ul class="gacha-lista-simple gacha-mvp-poderes">${b.mvp.poderes.map(p => `<li><span><i class="fa-solid ${PODERES_MVP[p]?.icono || 'fa-crown'}"></i> <b>${esc(PODERES_MVP[p]?.nombre || p)}</b> — ${esc(PODERES_MVP[p]?.detalle || '')}</span></li>`).join('')}</ul>
            <p class="nota">Su furia se llena ×${MVP[b.mvp.categoria].furia} más rápido; con varios poderes, cada súper usa el siguiente. Cada nivel le sube ${Math.round(MVP[b.mvp.categoria].porNivel * 100)} % (un jugador normal, 1 %) y entrenarlo cuesta ×${MVP[b.mvp.categoria].costoEntrenar}.</p>` : ''}
          <h3 class="titulo-top">Nivel</h3>
          <i class="gacha-barra" style="--v:${j.nivel >= max ? 100 : Math.round(j.xp / xpParaSubir(j.nivel) * 100)}%"></i>
          ${boton('entrenar', `Entrenar +1 nivel (${fmt(costoEntrenar(j.nivel, j.mvp))} <i class="fa-solid fa-coins"></i>)`, j.nivel >= max ? j.mvp ? 'Llegó a su nivel máximo' : (j.estrellas < 7 && max === NIVEL_POR_ESTRELLAS[j.estrellas] ? 'Sube de estrella para pasar del nivel ' + max : 'Llegó a su nivel máximo: asciende de categoría') : (usr.recursos.monedas < costoEntrenar(j.nivel, j.mvp) ? 'Faltan monedas' : ''))}
          <h3 class="titulo-top">Estrellas · ${fmt(j.fragmentos)} fragmentos</h3>
          ${j.estrellas >= 7 ? `<p class="nota"><i class="fa-solid fa-star"></i> Después de las 7★ vienen 7 amarillas (+1 % c/u), 7 rojas (+2 %) y 7 doradas (+3 %) a todas sus estadísticas.${bonoEstrellas(j.estrellas) ? ` Ahora: <b>+${Math.round(bonoEstrellas(j.estrellas) * 100)} %</b>.` : ''}</p>` : ''}
          ${j.estrellas < ESTRELLAS_MAX ? boton('estrella', `Subir a ${nombreEstrella(j.estrellas + 1)} (${fmt(COSTO_ESTRELLA[j.estrellas + 1])} fragmentos)`, motivoEstrella(j, nc)) : '<p class="nota">7★ doradas: el máximo.</p>'}
          ${aceptaGlobales(j, b.base) ? `<p class="nota"><i class="fa-solid fa-puzzle-piece"></i> Fragmentos globales: tienes <b>${fmt(usr.recursos.fragmentosGlobales || 0)}</b>. Sirven para cualquier jugador de base C a SSR.</p>
            <div class="gacha-fila-botones">${boton('globales-1', 'Usar 1 global', motivoGlobales(usr, id, b.base, 1))}${boton('globales-10', 'Usar 10 globales', motivoGlobales(usr, id, b.base, 10))}</div>` : ''}
          <h3 class="titulo-top">Categoría</h3>
          ${j.mvp ? `<p class="nota">MVP ${esc(j.mvp)}: nació en su categoría y no asciende.</p>` : `<p class="nota"><i class="fa-solid fa-layer-group"></i> Base <b>${esc(baseDe(b.base))}</b>: llega hasta <b>${topeDeBase(b.base)}</b> con artefacto.</p>
            ${asc && sig !== null && j.categoria !== topeDeBase(b.base) ? `<p class="nota">Para subir a ${sig}: nivel ${asc.nivel} · ${asc.fragmentos} fragmentos · ${fmt(asc.monedas)} monedas${asc.material ? ` · ${asc.material} material de ascenso` : ''}${asc.artefacto ? ` · artefacto nivel ${asc.artefacto}` : ''}</p>${boton('ascender', `Ascender a ${sig}`, motivoAscenso(usr, id, b.base))}` : '<p class="nota">Ya llegó a la categoría más alta de su base.</p>'}`}
          <h3 class="titulo-top">Habilidades</h3>
          ${desbloqueado(nc, 'habilidades') ? `<ul class="gacha-lista-simple">${habil}</ul>` : candado(textoCandado('habilidades'))}
          <h3 class="titulo-top">Potencial</h3>
          ${desbloqueado(nc, 'potencial') ? `<div class="gacha-puertas">${puertas}</div>${sigPuerta <= 6 ? `<p class="nota">Puerta ${sigPuerta}: ${esc(PUERTAS[sigPuerta])} · ${COSTO_PUERTA[sigPuerta].material} material de potencial · ${fmt(COSTO_PUERTA[sigPuerta].monedas)} monedas</p>${boton('puerta', `Abrir puerta ${sigPuerta}`, motivoPuerta(usr, id))}` : ''}` : candado(textoCandado('potencial'))}
          <h3 class="titulo-top">Botín exclusivo</h3>
          ${desbloqueado(nc, 'arma') ? `<p class="nota">Nivel ${j.arma?.nivel || 0}/10 (+2 % a todo por nivel) · Despertar ${j.arma?.despertar || 0}/3 (+10 % al súper)</p>
             ${(j.arma?.nivel || 0) < 10 ? boton('arma', `Mejorar botín (${fmt(costoArma(j.arma?.nivel || 0).monedas)} <i class="fa-solid fa-coins"></i> · ${costoArma(j.arma?.nivel || 0).fragmentos} frag.)`, motivoArma(usr, id)) : ''}
             ${(j.arma?.despertar || 0) < 3 ? boton('despertar', `Despertar (botín nivel ${REQ_DESPERTAR[(j.arma?.despertar || 0) + 1]} · ${costoDespertar((j.arma?.despertar || 0) + 1).material} material · ${fmt(costoDespertar((j.arma?.despertar || 0) + 1).monedas)} <i class="fa-solid fa-coins"></i>)`, motivoDespertar(usr, id)) : ''}` : candado(textoCandado('arma'))}
          <h3 class="titulo-top">Almas</h3>
          ${desbloqueado(nc, 'almas') ? `<ul class="gacha-lista-simple">${almas}</ul>` : candado(textoCandado('almas'))}`;
        return { titulo: b.nombre, html };
    }

    // ------------------------------------------------------------ Sobres

    function pintarSobres() {
        const usr = u();
        if (!desbloqueado(usr.nivelCuenta, 'sobres')) return { titulo: 'Sobres', html: candado(textoCandado('sobres')) };
        const hoyUtc = new Date().toISOString().slice(0, 10);
        const gratis = usr.gacha?.gratisDia !== hoyUtc;
        const llevas = usr.gacha?.contadorGarantia || 0, falta = GARANTIA_LEYENDA - llevas;
        const d = usr.recursos.diamantes || 0;
        const p = probabilidadesSobre();
        const gar = medidorGarantia(llevas, GARANTIA_LEYENDA);
        const precio = (n) => `Abrir ${iconoRecurso('diamantes')} ${fmt(n)}`;
        const sobre = (tipo, nombre, detalle, texto, motivo, etiqueta = '') => `<article class="cc-sobre ${tipo}">
            ${etiqueta ? `<span class="cc-cinta ${tipo === 'gratis' ? 'gratis' : 'mejor'}">${etiqueta}</span>` : ''}
            <div class="cc-sobre-arte">${sobreArte(tipo)}</div>
            <b>${nombre}</b><small>${detalle}</small>
            ${boton(`sobre-${tipo}`, texto, motivo, '', tipo === 'gratis' ? 'ok' : 'primario')}</article>`;
        // Mientras corre un evento MVP, aviso con acceso a los sobres MVP de la subasta
        const mvpEv = mvpActivo(sesion.mvps || [], Date.now());
        const avisoMvp = mvpEv ? `<button class="cc-panel cc-aviso-subasta" data-accion="subasta-abrir" style="--c:${MVP[mvpEv.mvp.categoria]?.color}">
            <i class="fa-solid fa-gavel"></i><span><b>Subasta MVP: ${esc(mvpEv.nombre)}</b><small>Sobres MVP: cartas + fragmentos del MVP. Quien abra más, gana el MVP.</small></span><i class="fa-solid fa-chevron-right"></i></button>` : '';
        const html = `${avisoMvp}
          <div class="cc-sobres">
            ${sobre('gratis', 'Sobre gratis', '1 carta · 1 al día', '<i class="fa-solid fa-gift"></i> Abrir gratis', gratis ? '' : 'Ya lo abriste hoy', gratis ? 'Hoy' : '')}
            ${sobre('uno', 'Sobre', '1 carta', precio(SOBRES.uno.diamantes), d < SOBRES.uno.diamantes ? 'Faltan diamantes' : '')}
            ${sobre('diez', 'Sobre ×10', '10 cartas · 1 épico seguro', precio(SOBRES.diez.diamantes), d < SOBRES.diez.diamantes ? 'Faltan diamantes' : '', 'Mejor precio')}
            ${sobre('cien', 'Sobre ×100', '100 cartas · 10 épicos seguros', precio(SOBRES.cien.diamantes), d < SOBRES.cien.diamantes ? 'Faltan diamantes' : '', 'Más cartas')}
          </div>
          <div class="cc-panel cc-sobres-info">
            <div class="cc-probabilidad" role="img" aria-label="Probabilidades: normal ${p.normal} %, épico ${p.epico} %, leyenda ${p.leyenda} %">${segmentosProbabilidad(p).map(x => `<span class="rareza-${x.rareza}" style="flex-basis:${x.ancho}%"></span>`).join('')}</div>
            <div class="cc-rarezas">
              <span class="cc-etiqueta rareza-normal">Normal ${p.normal} % · 5 frag.</span>
              <span class="cc-etiqueta rareza-epico">Épico ${p.epico} % · 10 frag.</span>
              <span class="cc-etiqueta rareza-leyenda">Leyenda ${p.leyenda} % · 20 frag.</span>
            </div>
            <div class="cc-garantia ${gar.cerca ? 'cerca' : ''}"><span><i class="fa-solid fa-crown"></i> Leyenda segura en <b>${falta}</b> ${falta === 1 ? 'carta' : 'cartas'}</span>
              <span class="cc-medidor" role="progressbar" aria-valuemin="0" aria-valuemax="${GARANTIA_LEYENDA}" aria-valuenow="${llevas}" aria-label="Avance a la leyenda segura">${Array.from({ length: 10 }, (_, k) => `<i class="${k < gar.llenas ? 'llena' : ''}"></i>`).join('')}</span></div>
            <p class="nota">Cada carta da fragmentos de un jugador; con ${FRAGMENTOS_RECLUTAR} de uno que no tienes, lo reclutas. Los sobres se abren en el servidor (necesitas internet) y los diamantes salen de las misiones diarias.</p>
          </div>
          ${ultimoSobre ? `<h3 class="titulo-top">Te salió</h3><div class="cc-cartas-mini">${ultimoSobre.map((r, i) => `<div class="cc-mini-carta rareza-${r.rareza}" style="--i:${i}">
              <span class="cc-mini-busto">${bustoJugador(base(r.id))}</span><small>${RAREZA[r.rareza]}</small><b>${esc(base(r.id).nombre)}</b><span>+${r.cantidad} frag.</span>${r.veces > 1 ? `<em class="ccg-veces">×${r.veces}</em>` : ''}</div>`).join('')}</div>` : ''}`;
        return { titulo: 'Sobres', html };
    }

    async function abrirSobre(tipo) {
        if (tipo === 'cien' && !(await c.confirmar('Sobre ×100', `100 cartas con 10 épicos seguros por ${fmt(SOBRES.cien.diamantes)} diamantes (tienes ${fmt(u().recursos.diamantes || 0)}).`, 'Abrir', 'Cancelar'))) return;
        const b = $('gacha-seccion-cuerpo').querySelectorAll('[data-accion^="sobre-"]');
        b.forEach(x => { x.disabled = true; });
        const r = await sesion.abrirSobre(tipo);
        if (!r.ok) { toast(esc(r.datos?.error || (r.status === 0 ? 'Sin conexión: los sobres necesitan internet' : 'No se pudo abrir el sobre'))); pintar(); return; }
        // El de 100 junta las cartas por jugador (fragmentos sumados y cuántas veces salió)
        ultimoSobre = tipo === 'cien' ? agruparCartas(r.recibio) : r.recibio;
        await sesion.guardarLocal(avanzarMisiones(sesion.usuario, { sobre1: 1 }));
        // Apertura animada: el sobre explota en luz y las cartas se voltean
        await revelarSobre(ultimoSobre, { nombreDe: (id) => base(id).nombre, arteDe: (id) => bustoJugador(base(id)), tipo, sonar });
        pintar();
    }

    // ------------------------------------------------------------ Tiendas

    const REINICIO = { diario: 'Diaria', semanal: 'Semanal', evento: 'Por evento', '8h': 'Cada 8 h' };
    function pintarTiendas() {
        const usr = u();
        const html = `<div class="cc-tiendas">${Object.entries(TIENDAS).map(([id, t], i) => {
            const abierta = tiendaAbierta(usr.nivelCuenta, id);
            const nota = abierta ? esc(t.nota || (t.moneda ? `Se paga con ${NOMBRE_RECURSO[t.moneda][1]}` : t.sobres ? 'Sobres de jugadores' : 'Mejoras de artefactos')) : esc(candadoTienda(id));
            return `<button class="cc-tarjeta cc-tienda cc-entrar ${abierta ? '' : 'bloqueada'}" style="--i:${i}" data-accion="tienda" data-id="${id}" ${abierta ? '' : 'disabled'}>
              <span class="cc-tienda-ico"><i class="fa-solid ${abierta ? t.icono : 'fa-lock'}"></i></span>
              <span class="cc-tienda-texto"><b>${esc(t.nombre)}</b><small>${nota}</small></span>
              ${abierta && REINICIO[t.reinicio] ? `<span class="cc-etiqueta">${REINICIO[t.reinicio]}</span>` : ''}</button>`;
        }).join('')}</div>`;
        return { titulo: 'Tiendas', html };
    }

    /** Icono de un artículo de tienda según lo que da. */
    function iconoArticulo(a) {
        const k = Object.keys(a.da || {}).find(x => x !== 'de' && x !== 'escalaMvp');
        if (k === 'fragmentos') return '<i class="fa-solid fa-puzzle-piece"></i>';
        if (k === 'alma') return '<i class="fa-solid fa-wand-sparkles"></i>';
        return NOMBRE_RECURSO[k] ? iconoRecurso(k, NOMBRE_RECURSO[k][0]) : '<i class="fa-solid fa-box-open"></i>';
    }

    function pintarTienda(id) {
        const usr = u(), t = TIENDAS[id], ahora = Date.now();
        if (t.sobres) { setTimeout(() => abrir('sobres'), 0); return { titulo: t.nombre, html: '' }; }
        if (t.artefactos) { setTimeout(() => abrir('taller'), 0); return { titulo: t.nombre, html: '' }; }
        if (!t.articulos && !t.misterioso) return { titulo: t.nombre, html: `<div class="cc-panel cc-aviso"><i class="fa-solid ${t.icono}"></i><p>${esc(t.nota || '')}</p>${id === 'guardarropa' ? '<button class="btn" data-accion="vestidor"><i class="fa-solid fa-shirt"></i> Ir al vestidor</button>' : ''}</div>` };
        const { compras, reinicio } = comprasVigentes(usr.tiendas?.[id], t.reinicio, ahora);
        const falta = reinicio ? Math.max(0, reinicio - ahora) : 0;
        const cuando = falta > 86400000 ? `${Math.ceil(falta / 86400000)} días` : `${Math.floor(falta / 3600000)} h ${Math.ceil((falta % 3600000) / 60000)} min`;
        const extra = id === 'eventos' ? `<p class="nota"><i class="fa-solid fa-star"></i> Jugador del evento: <b>${esc(base(jugadorDelEvento(sesion.catalogo, ahora, sesion.mvps)).nombre)}</b></p>` : '';
        const saldo = ['monedas', 'diamantes'].includes(t.moneda) ? '' : `<span class="ccg-pildora" title="${esc(NOMBRE_RECURSO[t.moneda][1])}">${iconoRecurso(t.moneda, NOMBRE_RECURSO[t.moneda][0])}<b>${fmt(usr.recursos[t.moneda] || 0)}</b></span>`;
        const html = `<div class="cc-tienda-cabeza">${saldo}<span class="cc-etiqueta especial"><i class="fa-regular fa-clock"></i> Se reinicia en ${cuando}</span></div>${extra}
          <div class="cc-productos">${(() => {
            const lista = articulosDe(id, usr.uid, ahora);
            const cinta = etiquetasTienda(lista.map(a0 => articuloVigente(usr, id, a0, ahora, mvpCategoria(ahora))), compras);
            return lista.map((a0, i) => {
            const cat = mvpCategoria(ahora), a = articuloVigente(usr, id, a0, ahora, cat);
            const motivo = motivoCompra(usr, id, a0, ahora, cat);
            const n = compras[a.id] || 0, agotado = n >= a.limite;
            return `<article class="cc-producto cc-entrar ${agotado ? 'agotado' : ''}" style="--i:${i}">
              ${a.descuento ? `<span class="cc-etiqueta oferta">-${a.descuento} %</span>` : ''}
              ${cinta[a.id] && !agotado ? `<span class="cc-cinta ${cinta[a.id]}">${cinta[a.id] === 'mejor' ? 'Mejor valor' : 'Tu favorito'}</span>` : ''}
              <span class="cc-producto-ico">${iconoArticulo(a)}</span>
              <b>${esc(a.nombre)}</b>
              <small>${agotado ? '<i class="fa-solid fa-check"></i> Agotado' : `Quedan ${a.limite - n} de ${a.limite}`}</small>
              ${boton('comprar', `${iconoRecurso(t.moneda, NOMBRE_RECURSO[t.moneda][0])} ${fmt(a.precio)}`, motivo, `data-id="${esc(a.id)}"`)}</article>`;
            }).join('');
          })()}</div>`;
        return { titulo: t.nombre, html };
    }

    /** Lo que se recibió cae a un cofre (el recurso que más dio; los fragmentos con su pieza). */
    function premioAlCofre(recibio = []) {
        const r = [...recibio].filter(x => x.cantidad > 0 && x.tipo !== 'alma').sort((a, b) => (b.recurso === 'diamantes') - (a.recurso === 'diamantes') || b.cantidad - a.cantidad)[0];
        if (!r) return;
        const icono = r.tipo === 'fragmentos' ? '<i class="fa-solid fa-puzzle-piece ccg-ico-fa"></i>' : iconoRecurso(r.recurso, NOMBRE_RECURSO[r.recurso]?.[0] || 'fa-circle');
        cofre(icono, r.cantidad, { sonar });
    }

    function textoRecibio(recibio) {
        return recibio.map(r => r.tipo === 'fragmentos' ? `+${r.cantidad} fragmentos de ${base(r.id).nombre}`
            : r.tipo === 'alma' ? `${ALMAS[r.alma].nombre}` : `+${r.cantidad} ${NOMBRE_RECURSO[r.recurso]?.[1] || r.recurso}`).join(' · ');
    }

    // ------------------------------------------------------------ Misiones

    function pintarMisiones() {
        const usr = u();
        if (!desbloqueado(usr.nivelCuenta, 'misiones')) return { titulo: 'Misiones del día', html: candado(textoCandado('misiones')) };
        const premio = (p) => `<span class="cc-premios">${p.monedas ? `<span>${iconoRecurso('monedas')} ${fmt(p.monedas)}</span>` : ''}${p.diamantes ? `<span>${iconoRecurso('diamantes')} ${fmt(p.diamantes)}</span>` : ''}</span>`;
        const tarjeta = (m, nombre, p, i) => {
            const e = estadoMision(usr, m), mid = m === 'todas' ? 'todas' : m.id;
            const accion = e.estado === 'cobrada' ? '<span class="cc-hecho"><i class="fa-solid fa-check"></i> Cobrada</span>'
                : boton('cobrar', '<i class="fa-solid fa-gift"></i> Cobrar', e.estado === 'lista' ? '' : 'En progreso', `data-id="${mid}"`, 'premio');
            return `<li class="cc-mision cc-entrar ${e.estado}${m === 'todas' ? ' todas' : ''}" style="--i:${i}">
              <span class="cc-mision-ico"><i class="fa-solid ${e.estado === 'cobrada' ? 'fa-check' : m === 'todas' ? 'fa-trophy' : 'fa-bullseye'}"></i></span>
              <span class="cc-mision-texto"><b>${esc(nombre)}</b><span class="cc-mision-avance"><i class="cc-progreso ${e.estado === 'pendiente' ? '' : 'ok'}" style="--v:${e.pct}%"></i><small>${e.valor}/${e.meta}</small></span>${premio(p)}</span>
              <span class="cc-mision-accion ${e.estado === 'lista' ? 'cc-listo' : ''}">${accion}</span></li>`;
        };
        const html = `<ul class="cc-misiones">${MISIONES.map((m, i) => tarjeta(m, m.nombre, m.premio, i)).join('')}
            ${tarjeta('todas', 'Todas las misiones', PREMIO_TODAS, MISIONES.length)}</ul>
          <p class="nota"><i class="fa-regular fa-clock"></i> Se reinician cada día.</p>`;
        return { titulo: 'Misiones del día', html };
    }

    // ------------------------------------------------------------ Taller (equipo y artefactos)

    function pintarTaller() {
        const usr = u();
        const equipo = desbloqueado(usr.nivelCuenta, 'equipo')
            ? `<ul class="gacha-lista-simple">${Object.entries(EQUIPO).map(([id, e]) => {
                const n = usr.inventario?.equipo?.[id]?.nivel || 0;
                return `<li><span><i class="fa-solid ${e.icono}"></i> <b>${esc(e.nombre)}</b> Nv ${n}/10<small>${Object.entries(e.bono).map(([s, v]) => `${s} +${Math.round(v * 1000 * n) / 10} %`).join(', ')}${e.estamina ? `, estamina +${e.estamina * n}` : ''} a todo el equipo</small></span>
                  ${n < 10 ? boton('equipo', `${fmt(costoEquipo(n))} <i class="fa-solid fa-coins"></i>`, motivoEquipo(usr, id), `data-id="${id}"`) : ''}</li>`;
            }).join('')}</ul>` : candado(textoCandado('equipo'));
        const artef = tiendaAbierta(usr.nivelCuenta, 'artefactos')
            ? `<ul class="gacha-lista-simple">${Object.entries(ARTEFACTOS).map(([id, a]) => {
                const n = usr.artefactos?.[id] || 0, costo = costoArtefacto(n);
                return `<li><span><i class="fa-solid ${a.icono}"></i> <b>${esc(a.nombre)}</b> Nv ${n}/${NIVEL_MAX_ARTEFACTO}<small>${Object.keys(a.bono).join(' y ')} +${n} % a todo el equipo</small></span>
                  ${n < NIVEL_MAX_ARTEFACTO ? boton('artefacto', `${fmt(costo.monedas)} <i class="fa-solid fa-coins"></i> · ${fmt(costo.diamantes)} <i class="fa-solid fa-diamond"></i>`, motivoArtefacto(usr, id), `data-id="${id}"`) : ''}</li>`;
            }).join('')}</ul>${recurso('diamantesArtefacto', usr.recursos.diamantesArtefacto || 0)}
            <p class="nota">Cada nivel pide más diamantes de artefacto. Los ascensos a SSR, UR, SP, SS y SSS piden un artefacto nivel 1, 5, 10, 15 y 20. Base C a SSR llega hasta UR; solo base UR llega a SSS.</p>` : candado(candadoTienda('artefactos'));
        const almas = Object.entries(usr.inventario?.almas || {}).filter(([, n]) => n > 0);
        const html = `<h3 class="titulo-top">Equipo</h3>${equipo}
          <h3 class="titulo-top">Artefactos</h3>${artef}
          <h3 class="titulo-top">Almas sin equipar</h3>
          ${desbloqueado(usr.nivelCuenta, 'almas') ? (almas.length ? `<ul class="gacha-lista-simple">${almas.map(([a, n]) => `<li><span><i class="fa-solid ${ALMAS[a].icono}"></i> ${esc(ALMAS[a].nombre)}</span><b>×${n}</b></li>`).join('')}</ul><p class="nota">Se equipan en la ficha de cada jugador (S: 1 espacio, SSR: 2, SP: 3).</p>` : '<p class="nota">Salen en la torre y en las tiendas.</p>') : candado(textoCandado('almas'))}
          <h3 class="titulo-top">Materiales</h3>
          <div class="gacha-recursos-lista">${['materialAscenso', 'materialPotencial', 'libroHabilidad', 'fragmentosGlobales', 'diamantesArtefacto', 'medallasTorre', 'fichasEvento'].map(k => recurso(k, usr.recursos[k] || 0)).join('')}</div>`;
        return { titulo: 'Taller', html };
    }

    // ------------------------------------------------------------ Torre

    function pintarTorre() {
        const usr = u();
        if (!desbloqueado(usr.nivelCuenta, 'torre')) return { titulo: 'Torre', html: candado(textoCandado('torre')) };
        const piso = (usr.progreso?.torrePiso || 0) + 1;
        const hoy = usr.progreso?.torreDia === diaDe(Date.now()) ? usr.progreso.torreHoy || 0 : 0;
        const t = pisoTorre(piso);
        const html = `${hero({ icono: 'fa-chess-rook', titulo: `Piso ${piso}`, sub: `Pisos ganados: ${fmt(usr.progreso?.torrePiso || 0)}`, tono: 'premio', dato: `${hoy}/${PISOS_POR_DIA}`, datoSub: 'hoy' })}
          <div class="cc-panel cc-modo-info">
            <span class="cc-modo-fila"><i class="fa-solid fa-shield-halved"></i> Rival: categoría <span class="gacha-cat cat-${esc(t.categoria)}">${esc(t.categoria)}</span> nivel ${t.nivel} · inteligencia ${t.inteligencia} de 5</span>
            <span class="cc-modo-fila"><i class="fa-solid fa-gift"></i> Premio al ganar: <span class="cc-premios-chips">${chipsPremio(t.premio)}</span></span>
            <span class="cc-modo-fila"><i class="fa-solid fa-stairs"></i> Hoy <i class="cc-progreso premio" style="--v:${Math.round(hoy / PISOS_POR_DIA * 100)}%"></i></span>
          </div>
          ${boton('torre', `<i class="fa-solid fa-futbol"></i> Jugar el piso ${piso}`, hoy >= PISOS_POR_DIA ? `Ya subiste ${PISOS_POR_DIA} pisos hoy: vuelve mañana` : '')}`;
        return { titulo: 'Torre', html };
    }

    // ------------------------------------------------------------ Reto diario (dojo)

    function pintarReto() {
        const usr = u();
        if (!desbloqueado(usr.nivelCuenta, 'reto')) return { titulo: 'Reto diario', html: candado(textoCandado('reto')) };
        const r = c.retoDelDia();
        const jugado = usr.progreso?.retoDia === diaDe(Date.now());
        const estrella = base(r.estrella);
        const html = `${hero({ arte: bustoJugador(estrella), titulo: `El equipo de ${esc(estrella.nombre)}`, sub: 'Reto de hoy', tono: 'accion',
            chips: `<span class="cc-etiqueta"><i class="fa-regular fa-clock"></i> Nuevo reto en ${hastaManana()}</span>${jugado ? '<span class="cc-etiqueta oferta"><i class="fa-solid fa-check"></i> Completado</span>' : ''}` })}
          <div class="cc-panel cc-modo-info">
            <span class="cc-modo-fila"><i class="fa-solid fa-trophy"></i> Si ganas: <span class="cc-etiqueta premio-chip"><i class="fa-solid fa-puzzle-piece"></i> 10 fragmentos de ${esc(estrella.nombre)}</span></span>
            <span class="cc-modo-fila"><i class="fa-solid fa-handshake-angle"></i> Si pierdes: <span class="cc-etiqueta premio-chip"><i class="fa-solid fa-puzzle-piece"></i> 3 fragmentos</span></span>
            <span class="cc-modo-fila"><i class="fa-solid fa-calendar-day"></i> Un partido al día <i class="cc-progreso ok" style="--v:${jugado ? 100 : 0}%"></i></span>
          </div>
          ${boton('reto', '<i class="fa-solid fa-futbol"></i> Jugar el reto', jugado ? 'Ya jugaste el reto de hoy' : '')}`;
        return { titulo: 'Reto diario', html };
    }

    // ------------------------------------------------------------ Evento

    function pintarEvento() {
        const usr = u();
        if (!desbloqueado(usr.nivelCuenta, 'eventos')) return { titulo: 'Evento', html: candado(textoCandado('eventos')) };
        const e = eventoDe(Date.now());
        const mvpEvento = mvpActivo(sesion.mvps, Date.now());
        const dias = Math.ceil((e.fin - Date.now()) / 86400000);
        const html = `${hero({ icono: e.icono, titulo: esc(e.nombre), sub: 'Evento de la semana', tono: 'especial', dato: fmt(usr.recursos.fichasEvento || 0), datoSub: 'fichas',
            chips: `<span class="cc-etiqueta"><i class="fa-regular fa-clock"></i> Termina en ${dias} ${dias === 1 ? 'día' : 'días'}</span>` })}
          <p class="nota">${esc(e.detalle)} en cualquier partido del gacha. Las fichas que no gastes se pierden al terminar.</p>
          ${mvpEvento ? `<div class="gacha-mvp-evento" style="--c:${MVP[mvpEvento.mvp.categoria].color}"><span class="gacha-ficha-avatar cat-${esc(mvpEvento.mvp.categoria)}">${bustoJugador(mvpEvento)}</span>
            <div><small><i class="fa-solid fa-crown"></i> ${esc(mvpEvento.mvp.nombreEvento)} · termina en ${Math.max(1, Math.ceil((mvpEvento.mvp.fin - Date.now()) / 86400000))} día(s)</small><b>${esc(mvpEvento.nombre)} · ${esc(mvpEvento.mvp.categoria)}</b>
            <span>${mvpEvento.mvp.poderes.map(p => esc(PODERES_MVP[p]?.nombre || p)).join(' · ')}</span>
            <span class="nota">Junta ${MVP[mvpEvento.mvp.categoria].reclutar} fragmentos con los sobres MVP de la subasta, la tienda del evento o las cartas leyenda de los sobres para reclutarlo.</span></div></div>
            <button class="btn primario" data-accion="subasta-abrir"><i class="fa-solid fa-gavel"></i> Subasta MVP</button>`
            : `<p class="nota">Jugador del evento: <b>${esc(base(jugadorDelEvento(sesion.catalogo, Date.now(), sesion.mvps)).nombre)}</b></p>`}
          <button class="btn primario" data-accion="tienda" data-id="eventos"><i class="fa-solid fa-store"></i> Tienda del evento</button>`;
        return { titulo: 'Evento', html };
    }

    const PINTORES = {
        // las de la fase 5 se agregan con registrar() (socialPantallas.js)
        equipo: pintarEquipo, jugador: pintarJugador, sobres: pintarSobres, tiendas: pintarTiendas, tienda: pintarTienda,
        misiones: pintarMisiones, taller: pintarTaller, torre: pintarTorre, reto: pintarReto, evento: pintarEvento,
    };

    // ------------------------------------------------------------ Acciones

    const accionesExtra = [];
    async function accion(e) {
        const b = e.target.closest('[data-accion]');
        if (!b || b.disabled) return;
        const a = b.dataset.accion, id = b.dataset.id;
        for (const fn of accionesExtra) if (await fn(a, b, actual)) return;
        const usr = u();
        if (a === 'voltear-ficha') { const v = b.classList.toggle('volteada'); b.setAttribute('aria-pressed', String(v)); sonar('boton'); return; }
        if (a === 'ver') return abrir('jugador', id);
        if (a === 'tienda') return abrir('tienda', id);
        if (a === 'vestidor') return c.irVestidor();
        if (a === 'elegir-cambio') { cambio = cambio === id ? null : id; sonar('boton'); return pintar(); }
        if (a === 'entrar' && cambio) {
            const al = usr.alineacion.map(x => (x === id ? cambio : x));
            cambio = null;
            return guardar({ ...usr, alineacion: al }, { texto: 'Equipo cambiado' });
        }
        if (a === 'reclutar') {
            const sueltos = { ...usr.inventario.fragmentos };
            const b = base(id), pide = fragmentosParaReclutar(b, FRAGMENTOS_RECLUTAR);
            if ((sueltos[id] || 0) < pide) return;
            const resto = sueltos[id] - pide;
            delete sueltos[id];
            // Un MVP nace en su categoría (SP, SS o SSS) y no asciende
            const nuevo = b.mvp ? { ...nuevoJugador(), categoria: b.mvp.categoria, mvp: b.mvp.categoria, fragmentos: resto } : { ...nuevoJugador(), fragmentos: resto };
            return guardar({ ...usr, inventario: { ...usr.inventario, fragmentos: sueltos }, jugadores: { ...usr.jugadores, [id]: nuevo } },
                { evento: true, texto: `<i class="fa-solid fa-user-plus"></i> ¡${esc(base(id).nombre)} se une a tu club!` });
        }
        const jid = actual.arg;
        if (a === 'entrenar') {
            const j = usr.jugadores[jid], costo = costoEntrenar(j.nivel, j.mvp);
            const { jugador } = sumarXpJugador(j, xpParaSubir(j.nivel) - j.xp);
            festejar = { id: jid, que: 'nivel' };
            return guardar({ ...usr, recursos: { ...usr.recursos, monedas: usr.recursos.monedas - costo }, jugadores: { ...usr.jugadores, [jid]: jugador } }, { mejora: true, texto: `Nivel ${jugador.nivel}` });
        }
        if (a === 'estrella') festejar = { id: jid, que: 'estrella' };
        if (a === 'estrella') return guardar({ ...usr, jugadores: { ...usr.jugadores, [jid]: subirEstrella(usr.jugadores[jid]) } }, { mejora: true, texto: `<i class="fa-solid fa-star"></i> ${nombreEstrella(usr.jugadores[jid].estrellas + 1)}` });
        if (a === 'ascender') {
            const sig = siguienteCategoria(usr.jugadores[jid].categoria);
            if (!(await c.confirmar(`Ascender a ${sig}`, `Se gastan los fragmentos, monedas y material que pide. Solo 1 ascenso por día por jugador.`, 'Ascender'))) return;
            festejar = { id: jid, que: 'categoria' };
            return guardar(ascender(usr, jid), { evento: ['SSR', 'SP', 'SS', 'SSS'].includes(sig), mejora: true, texto: `<i class="fa-solid fa-arrow-up"></i> ¡Ahora es ${sig}!` });
        }
        if (a === 'globales-1' || a === 'globales-10') {
            const n = a === 'globales-1' ? 1 : 10;
            if (motivoGlobales(usr, jid, base(jid).base, n)) return;
            return guardar(usarGlobales(usr, jid, n), { mejora: true, texto: `<i class="fa-solid fa-puzzle-piece"></i> +${n} fragmentos` });
        }
        if (a.startsWith('habilidad-')) return guardar(mejorarHabilidad(usr, jid, Number(a.slice(10))), { mejora: true, texto: 'Habilidad mejorada' });
        if (a === 'puerta') return guardar(abrirPuerta(usr, jid), { mejora: true, texto: `Puerta ${(usr.jugadores[jid].potencial || 0) + 1} abierta` });
        if (a === 'arma') return guardar(mejorarArma(usr, jid), { mejora: true, texto: 'Botín mejorado' });
        if (a === 'curar') return guardar(curarLesion(usr, jid, Date.now()), { mejora: true, texto: '<i class="fa-solid fa-kit-medical"></i> ¡Curado!' });
        if (a === 'despertar') return guardar(despertarArma(usr, jid), { mejora: true, texto: '¡Botín despertado!' });
        if (a === 'sobre-gratis') return abrirSobre('gratis');
        if (a === 'sobre-uno') return abrirSobre('uno');
        if (a === 'sobre-diez') return abrirSobre('diez');
        if (a === 'sobre-cien') return abrirSobre('cien');
        if (a === 'comprar') {
            const art = articulosDe(jid, usr.uid, Date.now()).find(x => x.id === id);
            const cat = mvpCategoria(Date.now());
            if (!art || motivoCompra(usr, jid, art, Date.now(), cat)) return;
            const vigente = articuloVigente(usr, jid, art, Date.now(), cat), moneda = TIENDAS[jid].moneda;
            if (!(await c.confirmar('Comprar', `${vigente.nombre}\nPor ${fmt(vigente.precio)} ${NOMBRE_RECURSO[moneda]?.[1] || moneda}.`, 'Comprar'))) return;
            const r = comprar(usr, jid, art, Date.now(), { elegir: c.elegirFragmento, mvpCategoria: cat, almaAlAzar: () => LISTA_ALMAS[Math.floor(Math.random() * LISTA_ALMAS.length)] });
            premioAlCofre(r.recibio);
            return guardar(r.usuario, { texto: esc(textoRecibio(r.recibio)) });
        }
        if (a === 'cobrar') {
            const n = cobrarMision(usr, id);
            if (n) { const p = id === 'todas' ? PREMIO_TODAS : MISIONES.find(m => m.id === id)?.premio || {}; premioAlCofre(Object.entries(p).map(([recurso, cantidad]) => ({ tipo: 'recurso', recurso, cantidad }))); }
            if (n) return guardar(n, { texto: '<i class="fa-solid fa-gem"></i> Premio cobrado' });
            return;
        }
        if (a === 'equipo') return guardar(mejorarEquipo(usr, id), { mejora: true, texto: 'Equipo mejorado' });
        if (a === 'artefacto') return guardar(mejorarArtefacto(usr, id), { mejora: true, texto: 'Artefacto mejorado' });
        if (a === 'torre') return c.jugarTorre((usr.progreso?.torrePiso || 0) + 1);
        if (a === 'reto') return c.jugarReto();
    }

    async function cambiarAlma(e) {
        const s = e.target.closest('[data-alma]');
        if (!s) return;
        const n = equiparAlma(u(), s.dataset.id, Number(s.dataset.alma), s.value || null);
        await guardar(n, { texto: s.value ? 'Alma equipada' : 'Alma guardada' });
    }

    /** Flecha de regreso: de la ficha al equipo, de una tienda a las tiendas; si no, al menú. */
    function volver() {
        sonar('boton');
        if (actual.tipo === 'jugador') return abrir('equipo');
        if (actual.tipo === 'tienda' && actual.arg !== 'eventos') return abrir('tiendas');
        if (actual.tipo === 'tienda') return abrir('evento');
        if (VOLVER_A[actual.tipo]) return abrir(VOLVER_A[actual.tipo]);
        c.ir('gacha-menu');
    }

    $('btn-gacha-seccion-volver').addEventListener('click', volver);
    $('gacha-seccion-cuerpo').addEventListener('click', accion);
    $('gacha-seccion-cuerpo').addEventListener('change', cambiarAlma);

    const VOLVER_A = {};
    /** Fase 5: agrega secciones (pintores), a dónde regresa cada una y quién atiende sus botones. */
    function registrar({ pintores, volver = {}, accion: fn }) {
        Object.assign(PINTORES, pintores);
        Object.assign(VOLVER_A, volver);
        if (fn) accionesExtra.push(fn);
    }

    return { abrir, pintar, registrar, guardar, boton, candado, hero, filaJugador, get actual() { return actual; }, textoRecibio, recurso, NOMBRE_RECURSO };
}

export { NOMBRE_RECURSO };
