// Juego gacha, fases 3 y 4: secciones del menú (una sola pantalla, p-gacha-seccion, que se pinta según la
// sección): equipo (jugadores por poder · ficha · menú de mejoras · botones), formación (cancha y banca
// para arrastrar, química), sobres, tiendas, misiones, taller (equipo y artefactos), torre, reto diario y evento.
// Todo se guarda en el teléfono (sesion.guardarLocal); los sobres los abre el Worker.
import {
    nivelMaximoJugador, nivelTopeTotal, NIVEL_DIAMANTE, costoNivelDiamante, bonoNivelAlto, motivoNivelDiamante, subirNivelDiamante, desbloqueado, textoCandado, nivelPara, COSTO_ESTRELLA, NIVEL_POR_ESTRELLAS, FRAGMENTOS_RECLUTAR, motivoEstrella, subirEstrella,
    ESTRELLAS_MAX, estrellasHtml, nombreEstrella, bonoEstrellas,
    ASCENSOS, siguienteCategoria, motivoAscenso, ascender, baseDe, topeDeBase, aceptaGlobales, motivoGlobales, usarGlobales, costoEntrenar, costoHabilidad, motivoHabilidad, mejorarHabilidad,
    PUERTAS, PUERTAS_MAX, puntosPuerta, puntosPotencial, puntosPotencialTotal, BONO_POTENCIAL_MAX, motivoPotencial, usarPotencial, quimica,
} from './progreso.js';
import {
    TIENDAS, tiendaAbierta, candadoTienda, articulosDe, motivoCompra, comprar, articuloVigente, NIVEL_MAX_ARTEFACTO, comprasVigentes, proximoReinicio, dar,
    SOBRES, GARANTIA_LEYENDA, costoArma, motivoArma, mejorarArma, REQ_DESPERTAR, costoDespertar, motivoDespertar, despertarArma,
    ARTEFACTOS, costoArtefacto, motivoArtefacto, mejorarArtefacto, EQUIPO, costoEquipo, motivoEquipo, mejorarEquipo, NIVEL_MAX_EQUIPO, nivelEquipo, nivelArtefacto, mejorarVarias,
    pisoTorre, PISOS_POR_DIA, MISIONES, PREMIO_TODAS,
    avanzarMisiones, leyendasDe, FICHAJE_SONADO, estadoMision, probabilidadesSobre, agruparCartas, eventoDe, jugadorDelEvento, lesionActiva, minutosLesion, motivoCurar, curarLesion,
} from './economia.js';
import { nuevoJugador, sumarXpJugador, xpParaSubir, poderJugador, diaDe, jugadorParaPartido } from './reglas.js';
import { JUGADAS_ESTILO, LESION } from './combate.js';
import { ESTILOS, TALENTOS } from './catalogo.js';
import { SUPER } from '../superpoderes.js';
import { iconoRecurso, contar, lluvia, revelarSobre, sobreArte, particulasHtml, estallido, cofre } from './visual.js';
import { marcoDe, tieneHolo, posicionDe, NOMBRE_POSICION, etiquetasTienda, segmentosProbabilidad, medidorGarantia, direccionSeccion } from './efectos.js';
import {
    PASE, avancePase, premioPase, cobrarPase, temporadaDe, semanalesDe, estadoSemanal, cobrarSemanal, cobrarDiaria, registrarAvance, LOGROS, estadoLogro, premioLogro,
    cobrarLogros, porCobrar,
} from './temporada.js';
import { bustoJugador, bustoPorDefecto } from './avatar.js';
import { icono3d, iconoObjeto } from '../objetos3d.js';
import { MAX_JUGADORES, plantillaLlena, anotarInversion, devolucionDe, motivoDespedir, despedirJugador, motivoReclutar } from './plantilla.js';
import { morfar } from '../reactivo.js';
import { chipCuenta, pildoraEnergia, pintarEnergiaEn, verDiamantes } from './barra.js';
import { MVP, PODERES_MVP, mvpActivo, fragmentosParaReclutar } from './mvp.js';
import {
    ALMAS_LEYENDA, LISTA_ALMAS_LEYENDA, ESTRELLAS_ALMA, MEJORA_MAX, ESPACIOS_ALMA, FRAGMENTOS_CONVERTIR, PRECIOS_ALMA, ARTICULO_ELEGIDA, efectosAlma, textoEfectos,
    misAlmas, leerClave, almaDe, motivoFusion, fusionarAlmas, convertirAlmas, costoMejoraAlma, motivoMejoraAlma, mejorarAlma, motivoEquipar, equiparAlmaLeyenda,
    eventoAlmas, articulosAlmas, comprasEventoAlmas, motivoCompraAlma, comprarAlma, almaAlAzar,
} from './almas.js';
import { LISTA_FORMACIONES, NOMBRES_FORMACION, papelesFormacion, CORTO_PAPEL, lugaresFormacion, cambiarJugadores, ordenarPorPoder, MENU_MEJORAS } from './formacion.js';
import {
    agregarHistorial, resumenHistorial, conFavoritos, alternarFavorito, filtrarJugadores, vistaPoder, subirAlMaximo, compararJugadores,
    recomendarFormacion, autoAcomodar, sugerenciasQuimica, fusionarTodas, equiparMejores, comprarLoQueAlcanza,
} from './ayudas.js';

/** Datos que solo viven en este teléfono (favoritos, historial de sobres): no se suben a la nube. */
const local = {
    leer(k, def) { try { return JSON.parse(localStorage.getItem(`copaGacha.${k}`)) ?? def; } catch { return def; } },
    guardar(k, v) { try { localStorage.setItem(`copaGacha.${k}`, JSON.stringify(v)); } catch { /* sin espacio */ } },
};
const ORDEN_CATEGORIAS = ['C', 'B', 'A', 'S', 'SR', 'SSR', 'UR', 'SP', 'SS', 'SSS'];

const NOMBRE_RECURSO = {
    monedas: ['fa-coins', 'monedas'], diamantes: ['fa-gem', 'diamantes'], materialAscenso: ['fa-arrow-up-wide-short', 'material de ascenso'],
    materialPotencial: ['fa-dharmachakra', 'esencias de potencial'], libroHabilidad: ['fa-book', 'libros de habilidad'],
    medallasTorre: ['fa-medal', 'medallas de torre'], fichasEvento: ['fa-ticket', 'fichas de evento'],
    puntosArena: ['fa-ranking-star', 'puntos de arena'], monedasClub: ['fa-people-group', 'monedas de club'], tokensGuerra: ['fa-flag', 'tokens de guerra'],
    fragmentosGlobales: ['fa-puzzle-piece', 'fragmentos globales'], fragmentosAlma: ['fa-ghost', 'fragmentos de alma'], diamantesArtefacto: ['fa-diamond', 'diamantes de artefacto'],
};
const RAREZA = { normal: 'Normal', epico: 'Épico', leyenda: 'Leyenda' };

/**
 * `c`: { $, esc, fmt, ir, sonar, toast, sesion, mediaDe, refuerzo(id), equipoPartido(), jugarTorre(piso), jugarReto(),
 *        retoDelDia(), elegirFragmento(de), confirmar(titulo, texto, boton), irVestidor() }.
 */
export function crearSecciones(c) {
    const { $, esc, fmt, sonar, toast, sesion } = c;
    let actual = { tipo: null, arg: null };
    let sel = null;             // Equipo: jugador elegido en la lista (su ficha sale en la 2.ª columna)
    let menu = 'nivel';         // Equipo: qué mejorar (MENU_MEJORAS) → sus botones en la 4.ª columna
    let tocado = null;          // Formación: jugador tocado; al tocar otro se cambian
    let volteada = false; // Equipo: la carta del jugador elegido está volteada (se conserva al repintar)
    let eligiendoEspacio = null; // Equipo → Almas: espacio (0–3) para el que se está eligiendo alma
    let ultimoSobre = null;     // lo que salió en el último sobre
    let festejar = null;        // { id, que: 'estrella' | 'nivel' | 'categoria' } para el estallido después de pintar
    let filtro = { categoria: '', estilo: '', posicion: '' }, orden = 'poder'; // Equipo: filtros de la lista
    let comparar = '';          // Equipo: jugador con el que se compara el elegido
    let vistaMisiones = 'diarias'; // Misiones: diarias, semanales, logros o el pase
    let eligiendoDeseado = false;  // Sobres: lista para elegir el fichaje soñado
    let verHistorial = false;   // Sobres: historial de las últimas 100 cartas

    const u = () => sesion.usuario;
    const favoritos = () => local.leer(`favoritos.${u()?.uid}`, []);
    /** Categoría del MVP del evento que corre ahora (sus fragmentos cuestan más), o null. */
    const mvpCategoria = (ahora) => mvpActivo(sesion.mvps || [], ahora)?.mvp?.categoria || null;
    const base = (id) => sesion.porId().get(id) || c.refuerzo(id);
    const recurso = (k, n) => `<span class="gacha-rec">${iconoRecurso(k, NOMBRE_RECURSO[k]?.[0] || 'fa-circle')} ${fmt(n)} ${esc(NOMBRE_RECURSO[k]?.[1] || k)}</span>`;
    // Barra superior global, versión compacta (barra.js): chip de la cuenta, energía, monedas y diamantes.
    // Las píldoras recuerdan el último valor para animar el cambio.
    const vistos = {};
    function pintarBarra() {
        const usr = u();
        morfar($('gacha-seccion-cuenta'), chipCuenta(usr, esc));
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
        <span class="cc-hero-ico">${arte || icono3d(icono)}</span>
        <span class="cc-hero-texto">${sub ? `<small>${sub}</small>` : ''}<b>${titulo}</b>${chips ? `<span class="cc-hero-chips">${chips}</span>` : ''}</span>
        ${dato !== '' ? `<span class="cc-hero-dato"><b>${dato}</b>${datoSub ? `<small>${datoSub}</small>` : ''}</span>` : ''}</div>`;
    /** Fila de jugador con busto, categoría, nivel y estrellas (listas de duelo, partido doble, amigos…). */
    const filaJugador = (id, j, derecha = '', clase = '') => `<li class="cc-fila cc-fila-jugador ${clase}">
        <span class="cc-fila-busto cat-${esc(j?.categoria || 'C')} marco-${marcoDe(j?.categoria)} pos-${posicionDe(base(id).estilo)}">${bustoJugador(base(id), { categoria: j?.categoria })}<span class="gacha-cat cat-${esc(j?.categoria || 'C')}">${esc(j?.categoria || 'C')}</span></span>
        <span class="cc-fila-texto"><b>${esc(base(id).nombre)}</b><small>Nv. ${j?.nivel || 1} · ${estrellasHtml(j?.estrellas || 1)}</small></span>${derecha}</li>`;
    /** Tiempo hasta la medianoche (los retos y límites del día se reinician con diaDe, en hora local). */
    const hastaManana = () => { const a = new Date(), m = new Date(a); m.setHours(24, 0, 0, 0); const f = m - a; return `${Math.floor(f / 3600000)} h ${Math.floor((f % 3600000) / 60000)} min`; };
    /** Premios como chips con icono. */
    const chipsPremio = (premio) => Object.entries(premio).map(([k, v]) => `<span class="cc-etiqueta premio-chip">${k === 'alma' ? '<i class="fa-solid fa-wand-sparkles"></i> Alma' : `${iconoRecurso(k, NOMBRE_RECURSO[k]?.[0] || 'fa-circle')} ${fmt(v)}`}</span>`).join('');
    /** Interruptor del modo compacto (listas largas con filas más bajas); se recuerda en el teléfono. */
    /**
     * Pantalla dividida (como la guerra de recursos): `izquierda` es lo principal y siempre está a la vista;
     * a la derecha, pestañas solo con ícono y el contenido de la elegida (cada lado se desplaza solo, no la pantalla).
     * `pestanas`: [{ id, icono, texto, html, inicio?, aviso? }]; las que no traen html no salen. La pestaña elegida
     * se recuerda por sección; `inicio` marca la que se abre primero (si no, la primera).
     */
    const pestanaDividida = {};
    function dividido({ izquierda, pestanas = [], clase = '' }) {
        const lista = pestanas.filter(p => p && p.html);
        const tipo = actual?.tipo || '';
        let act = pestanaDividida[tipo];
        if (!lista.some(p => p.id === act)) act = (lista.find(p => p.inicio) || lista[0])?.id;
        const barra = lista.length > 1 ? `<div class="cc-pestanas cc-div-pestanas" role="tablist">${lista.map(p => `<button class="cc-pestana ${p.id === act ? 'on' : ''} ${p.aviso ? 'aviso' : ''}" role="tab" data-accion="div-pestana" data-id="${p.id}" title="${esc(p.texto)}" aria-label="${esc(p.texto)}${p.aviso ? ' (tiene algo pendiente)' : ''}" aria-selected="${p.id === act}"><i class="fa-solid ${p.icono}"></i></button>`).join('')}</div>` : '';
        const panel = lista.find(p => p.id === act)?.html || '';
        return `<div class="cc-dividido ${clase}"><div class="cc-div-izq" data-scroll="div-izq">${izquierda}</div>
          <div class="cc-div-lado">${barra}<div class="cc-div-panel" data-scroll="div-panel-${act || ''}">${panel}</div></div></div>`;
    }
    /** Abre una pestaña de la pantalla dividida desde código (por ejemplo, al tocar algo de la izquierda). */
    const elegirPestana = (id) => { pestanaDividida[actual?.tipo || ''] = id; };

    const botonCompacto = () => { const on = !!local.leer('compacto', false); return `<button class="cc-pestana cc-compacto-btn ${on ? 'on' : ''}" data-accion="compacto" aria-pressed="${on}" title="Modo compacto: ver más filas"><i class="fa-solid fa-compress"></i> Compacto</button>`; };
    const boton = (accion, texto, motivo = '', extra = '', clase = 'primario') => `<button class="btn ${motivo ? '' : clase} gacha-accion" data-accion="${accion}" ${extra} ${motivo ? 'disabled' : ''}>${texto}</button>${motivo ? `<small class="nota gacha-motivo">${esc(motivo)}</small>` : ''}`;

    async function guardar(nuevo, { evento = false, mejora = false, inversion = mejora, texto = '' } = {}) {
        // Lo gastado en un jugador se anota en él: es lo que regresa (90 %) si un día se despide (plantilla.js)
        let n = inversion ? anotarInversion(u(), nuevo) : nuevo;
        if (mejora) n = registrarAvance(avanzarMisiones(n, { mejora1: 1 }), { mejoras: 1 }, Date.now(), diaDe(Date.now()));
        await sesion.guardarLocal(n, { evento });
        if (texto) toast(texto);
        sonar('boton');
        pintar();
    }

    function abrir(tipo, arg = null) {
        // Transición: desliza hacia un lado según el orden de las secciones (solo si ya estabas en una)
        const yaEstaba = $('p-gacha-seccion')?.classList.contains('activa');
        // La ficha de un jugador (p. ej. desde el home) es la sección Equipo con ese jugador elegido
        if (tipo === 'jugador' || (tipo === 'equipo' && arg)) { sel = arg; tipo = 'equipo'; arg = null; }
        const dir = yaEstaba ? direccionSeccion(actual.tipo, tipo) : null;
        actual = { tipo, arg };
        if (tipo !== 'formacion') tocado = null;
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
        // Repintar la misma sección (p. ej. después de subir algo) solo cambia lo distinto: sin parpadeos ni
        // animaciones que vuelven a empezar. Las columnas que se desplazan solas (data-scroll) conservan su lugar.
        const cuerpo = $('gacha-seccion-cuerpo'), misma = cuerpo.dataset.tipo === actual.tipo;
        const scroll = misma ? Object.fromEntries([...cuerpo.querySelectorAll('[data-scroll]')].map(el => [el.dataset.scroll, el.scrollTop])) : {};
        if (misma) morfar(cuerpo, html); else cuerpo.innerHTML = html;
        cuerpo.dataset.tipo = actual.tipo;
        cuerpo.classList.toggle('compacto', !!local.leer('compacto', false));
        for (const el of cuerpo.querySelectorAll('[data-scroll]')) if (scroll[el.dataset.scroll] && el.scrollTop !== scroll[el.dataset.scroll]) el.scrollTop = scroll[el.dataset.scroll];
        if (festejar) {
            const f = festejar; festejar = null;
            const el = $('gacha-seccion-cuerpo').querySelector(f.que === 'estrella' ? '.ccg-estrellas-ficha' : '.gacha-ficha-avatar');
            if (el) requestAnimationFrame(() => estallido(el, f.que === 'categoria' ? 'var(--cc-anil-claro)' : 'var(--cc-oro)'));
        }
    }

    // ------------------------------------------------------------ Equipo: jugadores · ficha · mejorar · botones

    const estrellasAlma = (n) => `<span class="cc-alma-estrellas" aria-label="${n} estrellas">${'★'.repeat(n)}<i>${'★'.repeat(ESTRELLAS_ALMA - n)}</i></span>`;
    /** Mini ilustración de un alma: su propio retrato fantasma (cara sacada de su id), aura del color de sus estrellas y su insignia. */
    const retratoAlma = (id, n = 1) => `<span class="cc-alma-ico e${n}" title="${esc(ALMAS_LEYENDA[id]?.nombre || '')}"><span class="cc-alma-cara">${bustoPorDefecto(`alma-${id}`)}</span><i class="fa-solid ${ALMAS_LEYENDA[id]?.icono || 'fa-ghost'} cc-alma-insignia"></i></span>`;

    const poderDe = (id) => poderJugador(base(id).media, u().jugadores[id]);
    const motivoEntrenar = (usr, j, max) => j.nivel >= max
        ? max >= NIVEL_DIAMANTE.desde ? `Desde el nivel ${max} se sube con diamantes` : j.mvp ? 'Llegó a su nivel máximo' : (j.estrellas < 7 && max === NIVEL_POR_ESTRELLAS[j.estrellas] ? 'Sube de estrella para pasar del nivel ' + max : 'Llegó a su nivel máximo: asciende de categoría')
        : (usr.recursos.monedas < costoEntrenar(j.nivel, j.mvp, j.categoria) ? 'Faltan monedas' : '');
    const pista = (icono, texto) => `<p class="cc-eq-pista"><i class="fa-solid ${icono}"></i>${texto}</p>`;

    /** Columna 1 (20 %): todos tus jugadores con su avatar, del más poderoso al más débil, y los por reclutar. */
    /** ¿Tiene algo listo para subir (nivel, estrellas o categoría)? Para el punto de «puedes mejorar». */
    function puedeMejorar(usr, id) {
        const j = usr.jugadores[id], b = base(id), max = nivelMaximoJugador(j), sig = siguienteCategoria(j.categoria);
        return (j.nivel < max && !motivoEntrenar(usr, j, max)) || (j.estrellas < ESTRELLAS_MAX && !motivoEstrella(j, usr.nivelCuenta))
            || (!j.mvp && sig && ASCENSOS[sig] && j.categoria !== topeDeBase(b.base) && !motivoAscenso(usr, id, b.base));
    }
    const infoJugador = (usr) => (id) => { const j = usr.jugadores[id], b = base(id); return { categoria: j.categoria, estilo: b.estilo, posicion: posicionDe(b.estilo), nivel: j.nivel, estrellas: j.estrellas, poder: poderDe(id) }; };

    function columnaJugadores(usr) {
        const todos = Object.keys(usr.jugadores), favs = favoritos();
        const ids = conFavoritos(filtrarJugadores(todos, infoJugador(usr), filtro, orden), favs);
        const opciones = (campo, valores, nombre) => `<select class="cc-filtro" data-filtro="${campo}" aria-label="${nombre}"><option value="">${{ categoria: 'Rango', estilo: 'Estilo', posicion: 'Lugar' }[campo]}</option>${valores.map(v => `<option value="${esc(v)}" ${filtro[campo] === v ? 'selected' : ''}>${esc(campo === 'posicion' ? NOMBRE_POSICION[v] || v : campo === 'estilo' ? ESTILOS[v]?.nombre || v : v)}</option>`).join('')}</select>`;
        const presentes = (f) => [...new Set(todos.map(id => infoJugador(usr)(id)[f]))];
        const filtros = `<div class="cc-filtros">
            ${opciones('categoria', ORDEN_CATEGORIAS.filter(x => presentes('categoria').includes(x)), 'Categoría')}
            ${opciones('estilo', presentes('estilo').sort(), 'Estilo')}
            ${opciones('posicion', presentes('posicion').sort(), 'Posición')}
            <span class="cc-pestanas cc-orden" role="group" aria-label="Ordenar">${[['poder', 'fa-bolt', 'Poder'], ['nivel', 'fa-arrow-up', 'Nivel'], ['estrellas', 'fa-star', 'Estrellas']].map(([k, ico, t]) => `<button class="cc-pestana ${orden === k ? 'on' : ''}" data-accion="orden-equipo" data-id="${k}" title="Ordenar por ${t.toLowerCase()}" aria-pressed="${orden === k}"><i class="fa-solid ${ico}"></i></button>`).join('')}</span></div>`;
        const filas = ids.map(id => {
            const j = usr.jugadores[id], b = base(id), herido = lesionActiva(j, Date.now());
            const lugar = usr.alineacion.indexOf(id), cat = esc(j.categoria);
            return `<li><button class="cc-eq-jugador cat-${cat} borde-${marcoDe(j.categoria)} ${sel === id ? 'on' : ''} ${herido ? 'lesionado' : ''}" data-accion="ver" data-id="${esc(id)}" aria-pressed="${sel === id}">
              <span class="cc-fila-busto cat-${cat} marco-${marcoDe(j.categoria)} pos-${posicionDe(b.estilo, lugar === 0)}">${bustoJugador(b, { portero: lugar === 0, categoria: j.categoria })}<span class="gacha-cat cat-${cat}">${cat}</span></span>
              <span class="cc-eq-texto"><b>${esc(b.nombre)}</b><small>Nv ${j.nivel} · <i class="fa-solid fa-bolt"></i> ${fmt(poderDe(id))}</small></span>
              ${lugar >= 0 ? `<i class="fa-solid ${lugar === 0 ? 'fa-hand' : 'fa-shirt'} cc-eq-titular" title="${lugar === 0 ? 'Portero titular' : 'Titular'}"></i>` : ''}${herido ? `<i class="fa-solid fa-kit-medical gacha-icono-lesion" title="Lesionado: ${minutosLesion(j, Date.now())} min"></i>` : ''}
              ${favs.includes(id) ? '<i class="fa-solid fa-star cc-eq-favorito" title="Favorito"></i>' : ''}${puedeMejorar(usr, id) ? '<i class="gh-punto" title="Puedes mejorarlo" aria-label="Puedes mejorarlo"></i>' : ''}
            </button></li>`;
        }).join('');
        const sueltos = Object.entries(usr.inventario?.fragmentos || {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
        const lleno = motivoReclutar(usr);
        const reclutar = !desbloqueado(usr.nivelCuenta, 'fragmentos') ? '' : sueltos.length ? `<h3 class="cc-eq-titulo"><i class="fa-solid fa-user-plus"></i> Por reclutar</h3>${lleno ? `<p class="nota cc-eq-lleno">${esc(lleno)}. Al despedirlo regresa el 90 % de lo invertido.</p>` : ''}<ul class="cc-eq-reclutar">${sueltos.map(([id, n]) => {
            const pide = fragmentosParaReclutar(base(id), FRAGMENTOS_RECLUTAR);
            return `<li><span class="cc-fila-busto">${bustoJugador(base(id))}</span><span class="cc-eq-texto"><b>${base(id).mvp ? `<span class="gacha-mvp-chip">MVP ${esc(base(id).mvp.categoria)}</span> ` : ''}${esc(base(id).nombre)}</b><small>${n}/${pide} fragmentos</small></span>
              ${n >= pide ? `<button class="btn chico primario" data-accion="reclutar" data-id="${esc(id)}" ${lleno ? 'disabled' : ''}>Reclutar</button>` : ''}</li>`; }).join('')}</ul>` : '';
        return `<h3 class="cc-eq-titulo"><i class="fa-solid fa-people-group"></i> Jugadores <span class="cc-eq-cupo ${todos.length >= MAX_JUGADORES ? 'lleno' : ''}">${todos.length}/${MAX_JUGADORES}</span>${ids.length !== todos.length ? ` · ${ids.length} con filtro` : ''}</h3>${filtros}<ol class="cc-eq-lista">${filas || '<li class="nota">Ninguno con ese filtro.</li>'}</ol>${reclutar}`;
    }

    /** Columna 2 (25 %): la carta que se voltea, sus datos y estadísticas. */
    function columnaFicha(usr, id) {
        const j = usr.jugadores[id], b = base(id), nc = usr.nivelCuenta, max = nivelMaximoJugador(j), est = ESTILOS[b.estilo];
        const enPartido = usr.alineacion.includes(id) ? c.equipoPartido().find(x => x.id === id) : jugadorParaPartido(b, j, c.mediaDe, { nivelCuenta: nc });
        const stats = ['tiro', 'velocidad', 'pase', 'defensa', 'control', 'porteria'];
        // Al frente el busto (marco por categoría, fondo por posición, partículas y holográfico en las altas)
        // y atrás el poder y sus estadísticas
        const cat = esc(j.categoria), portero = usr.alineacion[0] === id, pos = posicionDe(b.estilo, portero);
        const frente = `<span class="gacha-ficha-avatar cat-${cat} marco-${marcoDe(j.categoria)} pos-${pos} ${tieneHolo(j.categoria) ? 'ccg-holo' : ''}">${bustoJugador(b, { portero, categoria: j.categoria })}${particulasHtml(j.categoria)}<span class="gacha-cat cat-${cat}">${cat}</span></span>`;
        const reverso = `<span class="ccg-reverso cat-${cat} marco-${marcoDe(j.categoria)}"><b>${fmt(poderJugador(b.media, j))}</b><small>Poder</small>
            <span class="ccg-reverso-stats">${stats.map(s => `<span><small>${s.slice(0, 3).toUpperCase()}</small><b>${Math.round(enPartido[s])}</b></span>`).join('')}</span></span>`;
        return `<div class="gacha-ficha cat-${cat}">
            <button class="ccg-volteable ${volteada ? 'volteada' : ''}" data-accion="voltear-ficha" aria-pressed="${volteada}" aria-label="Voltear la carta de ${esc(b.nombre)}" title="Toca para voltear"><span class="ccg-cara-ficha frente">${frente}</span><span class="ccg-cara-ficha reverso">${reverso}</span></button>
            <div><h2>${esc(b.nombre)}</h2>
              <p class="nota"><span class="cc-etiqueta pos-${pos}"><i class="fa-solid fa-location-crosshairs"></i> ${NOMBRE_POSICION[pos]}</span></p>
              <p class="nota"><span class="ccg-estrellas-ficha">${estrellasHtml(j.estrellas, true)}</span> · Nv ${j.nivel}/${nivelTopeTotal(j)}</p>
            </div>
          </div>
          <p class="nota"><i class="fa-solid ${est?.icono || 'fa-futbol'}"></i> ${esc(est?.nombre || '')}${b.vinculo ? ` · ${esc(b.vinculo)}` : ''} · <i class="fa-solid fa-bolt"></i> Poder <b>${fmt(poderJugador(b.media, j))}</b></p>
          <div class="gacha-fila-botones"><button class="btn chico ${favoritos().includes(id) ? 'premio' : ''}" data-accion="favorito" data-id="${esc(id)}" aria-pressed="${favoritos().includes(id)}"><i class="fa-${favoritos().includes(id) ? 'solid' : 'regular'} fa-star"></i> ${favoritos().includes(id) ? 'Favorito' : 'Marcar favorito'}</button>
            <select class="cc-filtro" data-filtro="comparar" aria-label="Comparar con"><option value="">Comparar con…</option>${ordenarPorPoder(Object.keys(usr.jugadores).filter(x => x !== id), poderDe).map(x => `<option value="${esc(x)}" ${comparar === x ? 'selected' : ''}>${esc(base(x).nombre)} · ${fmt(poderDe(x))}</option>`).join('')}</select>
            <button class="btn chico peligro" data-accion="despedir" data-id="${esc(id)}" title="${esc(motivoDespedir(usr, id) || 'Sale del equipo y regresa el 90 % de lo invertido')}"><i class="fa-solid fa-user-minus"></i> Despedir</button></div>
          ${comparar && usr.jugadores[comparar] && comparar !== id ? tablaComparar(usr, id, comparar, enPartido) : ''}
          ${b.mvp ? `<p class="gacha-mvp-titulo" style="--c:${MVP[b.mvp.categoria]?.color}"><i class="fa-solid fa-crown"></i> MVP ${esc(b.mvp.categoria)} · ${esc(b.mvp.nombreEvento || '')}</p>` : ''}
          <div class="barras gacha-barras">${stats.map(s => `<div>${s.slice(0, 3).toUpperCase()}<b>${Math.round(enPartido[s])}</b><i style="--v:${Math.min(100, enPartido[s])}%;--c:var(--cc-anil-claro)"></i></div>`).join('')}</div>
          <p class="nota">Crítico ${Math.round((enPartido.combate?.critico || 0) * 100)} % · Precisión ${enPartido.combate?.precision} · Resistencia ${enPartido.combate?.resistencia}</p>
          <p class="nota">${desbloqueado(nc, 'talento') ? `<i class="fa-solid fa-dna"></i> Talento: ${esc(TALENTOS[b.talento]?.nombre || '')} — ${esc(TALENTOS[b.talento]?.detalle || '')}` : `<i class="fa-solid fa-lock"></i> Talento innato: ${esc(textoCandado('talento'))}`}</p>
          <p class="nota"><i class="fa-solid fa-shield-heart"></i> La resistencia aguanta los balonazos: en 0 de aguante sale lesionado ${LESION.horas} h.</p>
          ${lesionActiva(j, Date.now()) ? `<div class="gacha-aviso-lesion"><i class="fa-solid fa-kit-medical"></i> Lesionado: sana en ${minutosLesion(j, Date.now())} min. Mientras, juega con la mitad de aguante.
            ${boton('curar', `Curar ya (${fmt(LESION.costoCurar)} <i class="fa-solid fa-coins"></i>)`, motivoCurar(usr, id, Date.now()))}</div>` : ''}
          ${b.mvp ? `<h3 class="cc-eq-titulo">Poderes MVP</h3><ul class="gacha-lista-simple gacha-mvp-poderes">${b.mvp.poderes.map(p => `<li><span><i class="fa-solid ${PODERES_MVP[p]?.icono || 'fa-crown'}"></i> <b>${esc(PODERES_MVP[p]?.nombre || p)}</b> — ${esc(PODERES_MVP[p]?.detalle || '')}</span></li>`).join('')}</ul>
            <p class="nota">Su furia se llena ×${MVP[b.mvp.categoria].furia} más rápido; con varios poderes, cada súper usa el siguiente. Cada nivel le sube ${Math.round(MVP[b.mvp.categoria].porNivel * 100)} % (un jugador normal, 1 %) y entrenarlo cuesta ×${MVP[b.mvp.categoria].costoEntrenar}.</p>` : ''}`;
    }

    /** Dos jugadores lado a lado: estadísticas para partido, poder y estilo. */
    function tablaComparar(usr, a, b, enA) {
        const enB = usr.alineacion.includes(b) ? c.equipoPartido().find(x => x.id === b) : jugadorParaPartido(base(b), usr.jugadores[b], c.mediaDe, { nivelCuenta: usr.nivelCuenta });
        const filas = compararJugadores(enA, enB);
        const fila = (t, x, y, g) => `<tr><td class="${g === 'a' ? 'gana' : ''}">${x}</td><th>${t}</th><td class="${g === 'b' ? 'gana' : ''}">${y}</td></tr>`;
        const pa = poderDe(a), pb = poderDe(b);
        return `<table class="cc-comparar"><thead><tr><th>${esc(base(a).nombre)}</th><th></th><th>${esc(base(b).nombre)}</th></tr></thead><tbody>
          ${fila('Poder', fmt(pa), fmt(pb), pa > pb ? 'a' : pb > pa ? 'b' : '')}
          ${fila('Estilo', esc(ESTILOS[base(a).estilo]?.nombre || ''), esc(ESTILOS[base(b).estilo]?.nombre || ''), '')}
          ${filas.map(f => fila(f.stat.slice(0, 3).toUpperCase(), f.a, f.b, f.gana)).join('')}</tbody></table>`;
    }
    /** «+1,234 de poder» para una mejora (vacío si no cambia). */
    const masPoder = (id, cambio) => { const v = vistaPoder(base(id).media, u().jugadores[id], cambio); return v.sube > 0 ? ` <small class="cc-mas-poder">+${fmt(v.sube)} <i class="fa-solid fa-bolt"></i></small>` : ''; };

    /** Lo que se puede mejorar de un jugador: el dato corto del menú, si hay algo listo y los botones. */
    function mejorasDe(usr, id) {
        const j = usr.jugadores[id], b = base(id), nc = usr.nivelCuenta, max = nivelMaximoJugador(j);
        const sig = siguienteCategoria(j.categoria), asc = sig ? ASCENSOS[sig] : null;
        const nombresJugadas = (JUGADAS_ESTILO[b.estilo] || []).map(x => x.nombre);
        const sigPuerta = (j.potencial || 0) + 1, mias = misAlmas(usr);
        const puedeAscender = !j.mvp && asc && j.categoria !== topeDeBase(b.base);
        return {
            nivel: (() => {
                // Del 100 al 200 (progreso.js → NIVEL_DIAMANTE): cada nivel con diamantes, cada vez más caro y con más poder
                const tope = nivelTopeTotal(j), alto = max >= NIVEL_DIAMANTE.desde, sigue = j.nivel + 1;
                const extra = alto && j.nivel < tope ? Math.round((0.01 + bonoNivelAlto(sigue) - bonoNivelAlto(j.nivel)) * 1000) / 10 : 0;
                return {
                    dato: `Nv ${j.nivel}/${tope}`, listo: !motivoEntrenar(usr, j, max) || (alto && !motivoNivelDiamante(usr, id)),
                    html: `<p class="nota">Nivel <b>${j.nivel}</b> de ${tope}${j.nivel < max ? ` · XP ${fmt(j.xp)}/${fmt(xpParaSubir(j.nivel))}` : ''}</p>
                      <i class="gacha-barra" style="--v:${j.nivel >= max ? Math.round(j.nivel / tope * 100) : Math.round(j.xp / xpParaSubir(j.nivel) * 100)}%"></i>
                      ${j.nivel < max || !alto ? boton('entrenar', `Entrenar +1 nivel (${fmt(costoEntrenar(j.nivel, j.mvp, j.categoria))} <i class="fa-solid fa-coins"></i>)${masPoder(id, { nivel: j.nivel + 1 })}`, motivoEntrenar(usr, j, max)) : ''}
                      ${j.nivel < max ? (() => { const r = subirAlMaximo(usr, id); return r.niveles > 1 ? boton('nivel-maximo', `<i class="fa-solid fa-angles-up"></i> Al máximo: +${r.niveles} niveles (${fmt(r.costo)} <i class="fa-solid fa-coins"></i>)${masPoder(id, { nivel: r.usuario.jugadores[id].nivel })}`, '', '', 'ok') : ''; })() : ''}
                      ${alto ? `<p class="nota"><i class="fa-solid fa-gem"></i> Del nivel ${max} al ${NIVEL_DIAMANTE.hasta} se sube con diamantes: cada nivel cuesta más, pero da más poder.${extra ? ` El nivel ${sigue} le sube <b>+${extra} %</b> a sus estadísticas.` : ''}</p>
                        ${j.nivel < tope ? boton('nivel-diamante', `Nivel ${sigue} · ${iconoRecurso('diamantes')} ${fmt(costoNivelDiamante(j.nivel))}`, motivoNivelDiamante(usr, id), '', 'premio') : ''}` : ''}`,
                };
            })(),
            estrellas: {
                dato: `${estrellasHtml(j.estrellas)}`, listo: j.estrellas < ESTRELLAS_MAX && !motivoEstrella(j, nc),
                html: `<p class="nota"><span class="ccg-estrellas-ficha">${estrellasHtml(j.estrellas, true)}</span> · <b>${fmt(j.fragmentos)}</b> fragmentos</p>
                  ${j.estrellas >= 7 ? `<p class="nota"><i class="fa-solid fa-star"></i> Después de las 7★ vienen 7 amarillas (+1 % c/u), 7 rojas (+2 %) y 7 doradas (+3 %) a todas sus estadísticas.${bonoEstrellas(j.estrellas) ? ` Ahora: <b>+${Math.round(bonoEstrellas(j.estrellas) * 100)} %</b>.` : ''}</p>` : ''}
                  ${j.estrellas < ESTRELLAS_MAX ? boton('estrella', `Subir a ${nombreEstrella(j.estrellas + 1)} (${fmt(COSTO_ESTRELLA[j.estrellas + 1])} fragmentos)${masPoder(id, { estrellas: j.estrellas + 1 })}`, motivoEstrella(j, nc)) : '<p class="nota">7★ doradas: el máximo.</p>'}
                  ${aceptaGlobales(j, b.base) ? `<p class="nota"><i class="fa-solid fa-puzzle-piece"></i> Fragmentos globales: tienes <b>${fmt(usr.recursos.fragmentosGlobales || 0)}</b>. Sirven para cualquier jugador de base C a SSR.</p>
                    <div class="gacha-fila-botones">${boton('globales-1', 'Usar 1 global', motivoGlobales(usr, id, b.base, 1))}${boton('globales-10', 'Usar 10 globales', motivoGlobales(usr, id, b.base, 10))}</div>` : ''}`,
            },
            categoria: {
                dato: `${esc(j.categoria)}${puedeAscender ? ` → ${sig}` : ''}`, listo: !!puedeAscender && !motivoAscenso(usr, id, b.base),
                html: j.mvp ? `<p class="nota">MVP ${esc(j.mvp)}: nació en su categoría y no asciende.</p>` : `<p class="nota"><i class="fa-solid fa-layer-group"></i> Base <b>${esc(baseDe(b.base))}</b>: llega hasta <b>${topeDeBase(b.base)}</b> con artefacto.</p>
                  ${puedeAscender ? `<p class="nota">Para subir a ${sig}: nivel ${asc.nivel} · ${asc.fragmentos} fragmentos · ${fmt(asc.monedas)} monedas${asc.material ? ` · ${asc.material} material de ascenso` : ''}${asc.artefacto ? ` · artefacto nivel ${asc.artefacto}` : ''}</p>${boton('ascender', `Ascender a ${sig}${masPoder(id, { categoria: sig })}`, motivoAscenso(usr, id, b.base))}` : '<p class="nota">Ya llegó a la categoría más alta de su base.</p>'}`,
            },
            habilidades: {
                dato: `${j.habilidades.reduce((t, n) => t + n, 0)}/40`, listo: j.habilidades.some((n, k) => n < 10 && !motivoHabilidad(usr, id, k)),
                html: `<ul class="gacha-lista-simple cc-eq-habilidades">${['1', '2', '3', 'S'].map((t, k) => {
                    const n = j.habilidades[k], costo = costoHabilidad(n, j.categoria);
                    const nombre = k < 3 ? `${t} · ${nombresJugadas[k] || 'Jugada'}` : `Súper · ${b.mvp ? b.mvp.poderes.map(p => PODERES_MVP[p]?.nombre).join(' / ') : SUPER[b.super]?.nombre || ''}`;
                    return `<li><span>${esc(nombre)} <b>Nv ${n}/10</b></span>${n < 10 ? boton(`habilidad-${k}`, `+1 (${costo.libros} <i class="fa-solid fa-book"></i> · ${fmt(costo.monedas)} <i class="fa-solid fa-coins"></i>)`, motivoHabilidad(usr, id, k)) : ''}</li>`;
                }).join('')}</ul>`,
            },
            potencial: (() => {
                // 7 puertas que se llenan con esencia de potencial (sale en la torre); cada esencia sube un poco sus estadísticas
                const p = j.potencial || 0, pts = j.potencialPuntos || 0, pide = p < PUERTAS_MAX ? puntosPuerta(p + 1, j.categoria) : 0;
                const tengo = usr.recursos.materialPotencial || 0, total = puntosPotencialTotal(j.categoria);
                const bono = Math.round(BONO_POTENCIAL_MAX * Math.min(1, puntosPotencial(j) / total) * 1000) / 10;
                return {
                    dato: `${p}/${PUERTAS_MAX}${p < PUERTAS_MAX ? ` · ${Math.floor(pts / pide * 100)} %` : ''}`, listo: false,
                    html: `<div class="gacha-puertas">${Array.from({ length: PUERTAS_MAX }, (_, k) => `<span class="gacha-puerta ${k < p ? 'abierta' : ''}" title="${esc(PUERTAS[k + 1])}">${k + 1}</span>`).join('')}</div>
                      ${p < PUERTAS_MAX ? `<p class="nota">Puerta ${p + 1}: ${esc(PUERTAS[p + 1])}</p>
                        <span class="cc-potencial-avance"><i class="cc-progreso" style="--v:${Math.round(pts / pide * 100)}%"></i><small>${fmt(pts)} / ${fmt(pide)}</small></span>` : '<p class="nota">Las 7 puertas abiertas.</p>'}
                      <p class="nota"><i class="fa-solid fa-dharmachakra"></i> Tienes <b>${fmt(tengo)}</b> esencias de potencial (salen en la torre). Cada una es un punto y sube sus estadísticas: ahora <b>+${bono} %</b> de +${BONO_POTENCIAL_MAX * 100} %. Las 7 puertas de un ${esc(j.categoria)} piden ${fmt(total)}; un rango más alto pide más.</p>
                      ${p < PUERTAS_MAX ? `<div class="gacha-fila-botones">${[1, 10, 100].map(n => boton(`potencial-${n}`, `+${fmt(n)}`, motivoPotencial(usr, id, n))).join('')}${boton('potencial-todo', `Usar ${fmt(Math.min(tengo, pide - pts))}`, motivoPotencial(usr, id, 1), '', 'premio')}</div>` : ''}`,
                };
            })(),
            botin: {
                dato: `Nv ${j.arma?.nivel || 0}/10`, listo: ((j.arma?.nivel || 0) < 10 && !motivoArma(usr, id)) || ((j.arma?.despertar || 0) < 3 && !motivoDespertar(usr, id)),
                html: `<p class="nota">Nivel ${j.arma?.nivel || 0}/10 (+2 % a todo por nivel) · Despertar ${j.arma?.despertar || 0}/3 (+10 % al súper)</p>
                  ${(j.arma?.nivel || 0) < 10 ? boton('arma', `Mejorar botín (${fmt(costoArma(j.arma?.nivel || 0).monedas)} <i class="fa-solid fa-coins"></i> · ${costoArma(j.arma?.nivel || 0).fragmentos} frag.)`, motivoArma(usr, id)) : ''}
                  ${(j.arma?.despertar || 0) < 3 ? boton('despertar', `Despertar (botín nivel ${REQ_DESPERTAR[(j.arma?.despertar || 0) + 1]} · ${costoDespertar((j.arma?.despertar || 0) + 1).material} material · ${fmt(costoDespertar((j.arma?.despertar || 0) + 1).monedas)} <i class="fa-solid fa-coins"></i>)`, motivoDespertar(usr, id)) : ''}`,
            },
            equipamiento: (() => {
                // Uniforme, espinilleras y tacos de este jugador: hasta nivel 100, solo le suman a él
                const total = Object.keys(EQUIPO).reduce((t, k) => t + nivelEquipo(j, k), 0);
                return {
                    dato: `${total}/${Object.keys(EQUIPO).length * NIVEL_MAX_EQUIPO}`, listo: Object.keys(EQUIPO).some(k => !motivoEquipo(usr, id, k)),
                    html: `<ul class="gacha-lista-simple cc-eq-piezas">${Object.entries(EQUIPO).map(([k, e]) => {
                        const n = nivelEquipo(j, k);
                        return `<li><span><i class="fa-solid ${e.icono}"></i> <b>${esc(e.nombre)}</b> Nv ${n}/${NIVEL_MAX_EQUIPO}<small>${Object.entries(e.bono).map(([s, v]) => `${s} +${Math.round(v * 1000 * n) / 10} %`).join(', ')}${e.estamina ? `, estamina +${Math.round(e.estamina * n)}` : ''}</small></span>
                          ${n < NIVEL_MAX_EQUIPO ? `<span class="cc-eq-pieza-botones">${boton('equipo', `+1 · ${fmt(costoEquipo(n))} <i class="fa-solid fa-coins"></i>`, motivoEquipo(usr, id, k), `data-id="${k}"`)}${boton('equipo-10', '+10', motivoEquipo(usr, id, k), `data-id="${k}"`, 'ok')}</span>` : '<span class="cc-hecho"><i class="fa-solid fa-check"></i> Máximo</span>'}</li>`;
                    }).join('')}</ul><p class="nota">Solo mejora a ${esc(b.nombre)}.</p>`,
                };
            })(),
            artefactos: (() => {
                const total = Object.keys(ARTEFACTOS).reduce((t, k) => t + nivelArtefacto(j, k), 0);
                return {
                    dato: `${total}/${Object.keys(ARTEFACTOS).length * NIVEL_MAX_ARTEFACTO}`, listo: Object.keys(ARTEFACTOS).some(k => !motivoArtefacto(usr, id, k)),
                    html: `<ul class="gacha-lista-simple cc-eq-piezas">${Object.entries(ARTEFACTOS).map(([k, a]) => {
                        const n = nivelArtefacto(j, k), costo = costoArtefacto(n);
                        return `<li><span><i class="fa-solid ${a.icono}"></i> <b>${esc(a.nombre)}</b> Nv ${n}/${NIVEL_MAX_ARTEFACTO}<small>${Object.entries(a.bono).map(([s, v]) => `${s} +${Math.round(v * 1000 * n) / 10} %`).join(', ')}</small></span>
                          ${n < NIVEL_MAX_ARTEFACTO ? `<span class="cc-eq-pieza-botones">${boton('artefacto', `+1 · ${fmt(costo.monedas)} <i class="fa-solid fa-coins"></i> · ${fmt(costo.diamantes)} <i class="fa-solid fa-diamond"></i>`, motivoArtefacto(usr, id, k), `data-id="${k}"`)}${boton('artefacto-10', '+10', motivoArtefacto(usr, id, k), `data-id="${k}"`, 'ok')}</span>` : '<span class="cc-hecho"><i class="fa-solid fa-check"></i> Máximo</span>'}</li>`;
                    }).join('')}</ul>${recurso('diamantesArtefacto', usr.recursos.diamantesArtefacto || 0)}
                    <p class="nota">Solo mejoran a ${esc(b.nombre)}. Su mejor artefacto abre los ascensos: SSR 5, UR 25, SP 50, SS 75 y SSS 100.</p>`,
                };
            })(),
            almas: (() => {
                // 4 medallones: el alma puesta (nivel, estrellas y nombre) o «+» con punto rojo si hay alguna libre
                const libresPara = (k) => mias.filter(x => x.clave !== (j.almas || [])[k] && !motivoEquipar(usr, id, k, x.clave));
                const hayLibres = Array.from({ length: ESPACIOS_ALMA }, (_, k) => !(j.almas || [])[k] && libresPara(k).length > 0);
                const medallas = Array.from({ length: ESPACIOS_ALMA }, (_, k) => {
                    const a = leerClave((j.almas || [])[k] || '');
                    if (!a) return `<button class="cc-alma-medalla libre" data-accion="alma-espacio" data-k="${k}" aria-label="Agregar alma en el espacio ${k + 1}">
                        <span class="cc-alma-aro"><i class="fa-solid fa-plus"></i>${hayLibres[k] ? '<i class="gh-punto" aria-label="Tienes almas para poner"></i>' : ''}</span><b>Agregar alma</b></button>`;
                    const al = almaDe(usr, a.id, a.estrellas) || { mejora: 1, copias: 1 };
                    const sube = !motivoMejoraAlma(usr, a.id, a.estrellas) || !motivoFusion(usr, a.id, a.estrellas);
                    return `<button class="cc-alma-medalla e${a.estrellas}" data-accion="alma-espacio" data-k="${k}" aria-label="${esc(ALMAS_LEYENDA[a.id].nombre)} ★${a.estrellas}, nivel ${al.mejora}">
                        <span class="cc-alma-aro">${retratoAlma(a.id, a.estrellas)}<span class="cc-alma-nv">${al.mejora}</span>${sube ? '<i class="gh-punto" aria-label="Se puede subir"></i>' : ''}</span>
                        ${estrellasAlma(a.estrellas)}<b>${esc(ALMAS_LEYENDA[a.id].leyenda)}</b><small>${esc(textoEfectos(efectosAlma(a.id, a.estrellas, al.mejora)))}</small></button>`;
                }).join('');
                return {
                    dato: `${(j.almas || []).filter(Boolean).length}/${ESPACIOS_ALMA}`, listo: hayLibres.some(Boolean),
                    html: `<p class="nota">Toca un espacio para agregar, subir o quitar su alma.</p><div class="cc-alma-medallas">${medallas}</div>
                      ${hayLibres.some(Boolean) ? boton('almas-auto', '<i class="fa-solid fa-wand-magic-sparkles"></i> Equipar las mejores en los espacios libres', '', '', 'ok') : ''}
                      ${mias.length ? '' : '<p class="nota">No tienes almas todavía.</p>'}<button class="btn gacha-accion" data-accion="ir-almas"><i class="fa-solid fa-ghost"></i> Ver almas y tienda</button>`,
                };
            })(),
        };
    }

    /** Cuadro de diálogo de un espacio de alma: el alma puesta con Mejorar, Fusionar y Quitar, y las que puedes poner. */
    function dialogoAlma(usr, id, k) {
        const j = usr.jugadores[id], puesta = (j.almas || [])[k] || '', a = leerClave(puesta);
        const libres = misAlmas(usr).filter(x => x.clave !== puesta && !motivoEquipar(usr, id, k, x.clave));
        let cabeza = '';
        if (a) {
            const al = almaDe(usr, a.id, a.estrellas) || { mejora: 1, copias: 1 }, costo = costoMejoraAlma(al.mejora);
            const fr = usr.recursos?.fragmentosAlma || 0;
            cabeza = `<div class="cc-alma-dlg-cabeza e${a.estrellas}">${retratoAlma(a.id, a.estrellas)}<span><b>${esc(ALMAS_LEYENDA[a.id].nombre)}</b>${estrellasAlma(a.estrellas)}
                <small>Nivel ${al.mejora}/${MEJORA_MAX} · ${esc(textoEfectos(efectosAlma(a.id, a.estrellas, al.mejora)))}</small>
                ${al.mejora < MEJORA_MAX ? `<small>Al subir: ${esc(textoEfectos(efectosAlma(a.id, a.estrellas, al.mejora + 1)))}</small>` : ''}</span></div>
              <div class="cc-alma-dlg-botones">
                ${al.mejora < MEJORA_MAX ? boton('alma-mejorar', `<i class="fa-solid fa-arrow-up"></i> Subir a ${al.mejora + 1} · ${iconoRecurso('fragmentosAlma', 'fa-ghost')} ${fmt(costo.fragmentos)}/${fmt(fr)} · ${fmt(costo.monedas)} <i class="fa-solid fa-coins"></i>`, motivoMejoraAlma(usr, a.id, a.estrellas), `data-id="${esc(a.id)}" data-estrellas="${a.estrellas}"`) : '<p class="nota">Nivel máximo.</p>'}
                ${a.estrellas < ESTRELLAS_ALMA ? boton('alma-fusionar', `<i class="fa-solid fa-object-group"></i> Fusionar a ★${a.estrellas + 1} (${al.copias}/2 iguales)`, motivoFusion(usr, a.id, a.estrellas), `data-id="${esc(a.id)}" data-estrellas="${a.estrellas}"`) : ''}
                <button class="btn chico" data-accion="alma-quitar" data-k="${k}"><i class="fa-solid fa-xmark"></i> Quitar</button>
              </div>`;
        }
        const lista = libres.length ? `<div class="cc-alma-elegir">${libres.map(x => `<button class="cc-alma-opcion e${x.estrellas}" data-accion="alma-poner" data-id="${esc(x.clave)}" data-k="${k}">${retratoAlma(x.id, x.estrellas)}<b>${esc(ALMAS_LEYENDA[x.id].leyenda)}</b>${estrellasAlma(x.estrellas)}<small>Nv ${x.mejora} · ${esc(textoEfectos(efectosAlma(x.id, x.estrellas, x.mejora)))}</small></button>`).join('')}</div>`
            : '<p class="nota">No tienes almas libres para este espacio (cada alma va en un solo jugador y no se repite en el mismo).</p><button class="btn gacha-accion" data-accion="ir-almas"><i class="fa-solid fa-ghost"></i> Conseguir almas</button>';
        return `<div class="cc-alma-dlg-fondo" data-accion="alma-espacio" data-k="">
            <div class="cc-alma-dlg" data-accion="alma-dlg" role="dialog" aria-modal="true" aria-label="Espacio de alma ${k + 1}" data-scroll="dialogo-alma">
              <header><h3><i class="fa-solid fa-ghost"></i> ${a ? 'Alma' : 'Agregar alma'} · espacio ${k + 1}</h3><button class="cc-alma-dlg-cerrar" data-accion="alma-espacio" data-k="" aria-label="Cerrar"><i class="fa-solid fa-xmark"></i></button></header>
              ${cabeza}
              <h4>${a ? 'Cambiar por' : 'Elige un alma'}</h4>${lista}
            </div></div>`;
    }

    function pintarEquipo() {
        const usr = u();
        // Por defecto, el más poderoso (el primero de la lista) y «Nivel»
        if (!sel || !usr.jugadores[sel]) sel = ordenarPorPoder(Object.keys(usr.jugadores), poderDe)[0] || null;
        if (!menu) menu = 'nivel';
        const mejoras = sel ? mejorasDe(usr, sel) : null;
        const opcion = MENU_MEJORAS.find(o => o.id === menu);
        const abierta = (o) => !o.clave || desbloqueado(usr.nivelCuenta, o.clave);
        const menuHtml = mejoras ? `<h3 class="cc-eq-titulo"><i class="fa-solid fa-sliders"></i> Mejorar</h3><div class="cc-eq-menu-lista">${MENU_MEJORAS.map(o => `<button class="cc-eq-op ${menu === o.id ? 'on' : ''} ${abierta(o) ? '' : 'cerrada'}" data-accion="menu-mejora" data-id="${o.id}" aria-pressed="${menu === o.id}">
              <i class="fa-solid ${abierta(o) ? o.icono : 'fa-lock'}"></i><span><b>${o.nombre}</b><small>${abierta(o) ? mejoras[o.id].dato : esc(textoCandado(o.clave))}</small></span>
              ${abierta(o) && mejoras[o.id].listo ? '<i class="gh-punto" aria-label="Se puede mejorar"></i>' : '<i class="fa-solid fa-chevron-right cc-eq-flecha"></i>'}</button>`).join('')}</div>`
            : pista('fa-hand-pointer', 'Elige un jugador para ver qué puedes mejorar.');
        const accionesHtml = !mejoras ? pista('fa-arrow-up-wide-short', 'Aquí salen los botones para subir lo que elijas.')
            : !opcion ? pista('fa-hand-pointer', 'Toca Nivel, Estrellas, Categoría, Habilidades, Potencial, Botín o Almas.')
            : `<h3 class="cc-eq-titulo"><i class="fa-solid ${opcion.icono}"></i> ${opcion.nombre} · ${esc(base(sel).nombre)}</h3>${abierta(opcion) ? mejoras[opcion.id].html : candado(textoCandado(opcion.clave))}`;
        const html = `<div class="cc-equipo4">
            <section class="cc-eq-col cc-eq-jugadores" data-scroll="jugadores" aria-label="Tus jugadores">${columnaJugadores(usr)}</section>
            <section class="cc-eq-col cc-eq-ficha" data-clave="${esc(sel || '')}" data-scroll="ficha" aria-label="Ficha del jugador">${sel ? columnaFicha(usr, sel) : pista('fa-id-card', 'Toca un jugador de la lista para ver su información.')}</section>
            <section class="cc-eq-col cc-eq-menu" data-scroll="menu" aria-label="Qué mejorar">${menuHtml}</section>
            <section class="cc-eq-col cc-eq-acciones" data-clave="${esc(`${sel || ''}-${menu}`)}" data-scroll="acciones" aria-label="Botones para subir">${accionesHtml}</section>
          </div>${sel && menu === 'almas' && eligiendoEspacio !== null ? dialogoAlma(usr, sel, eligiendoEspacio) : ''}`;
        return { titulo: 'Equipo', html };
    }

    // ------------------------------------------------------------ Formación (cancha y banca para arrastrar)

    function pintarFormacion() {
        const usr = u(), lugares = lugaresFormacion(usr.formacion), papeles = papelesFormacion(usr.formacion), ahora = Date.now();
        const lugar = (id, i) => {
            const j = usr.jugadores[id], b = base(id), cat = esc(j.categoria), herido = lesionActiva(j, ahora);
            return `<button class="cc-form-lugar cat-${cat} ${tocado === id ? 'on' : ''} ${herido ? 'lesionado' : ''}" data-accion="formacion-tocar" data-id="${esc(id)}" data-arrastre style="left:${lugares[i].left}%;top:${lugares[i].top}%" aria-label="${esc(b.nombre)}, ${NOMBRE_POSICION[papeles[i]]}">
              <span class="cc-fila-busto cat-${cat} marco-${marcoDe(j.categoria)} pos-${papeles[i]}">${bustoJugador(b, { portero: i === 0, categoria: j.categoria })}<span class="gacha-cat cat-${cat}">${cat}</span></span>
              <span class="cc-form-papel">${CORTO_PAPEL[papeles[i]]}</span>
              <span class="cc-form-placa">${esc(b.nombre.split(' ')[0])}${herido ? ' <i class="fa-solid fa-kit-medical gacha-icono-lesion"></i>' : ''}</span></button>`;
        };
        const banca = ordenarPorPoder(Object.keys(usr.jugadores).filter(id => !usr.alineacion.includes(id)), poderDe);
        const carta = (id) => {
            const j = usr.jugadores[id], b = base(id), cat = esc(j.categoria), pos = posicionDe(b.estilo), herido = lesionActiva(j, ahora);
            return `<li><button class="cc-banca-carta cat-${cat} ${tocado === id ? 'on' : ''} ${herido ? 'lesionado' : ''}" data-accion="formacion-tocar" data-id="${esc(id)}" data-arrastre>
              <span class="cc-fila-busto cat-${cat} marco-${marcoDe(j.categoria)} pos-${pos}">${bustoJugador(b, { categoria: j.categoria })}<span class="gacha-cat cat-${cat}">${cat}</span></span>
              <span class="cc-eq-texto"><b>${esc(b.nombre)}</b><small>${CORTO_PAPEL[pos]} · Nv ${j.nivel} · <i class="fa-solid fa-bolt"></i> ${fmt(poderDe(id))}</small></span>${herido ? '<i class="fa-solid fa-kit-medical gacha-icono-lesion"></i>' : ''}</button></li>`;
        };
        const q = quimica(usr.alineacion.map(base), usr.formacion, usr.nivelCuenta);
        const recomendada = recomendarFormacion(usr.alineacion.map(base), usr.formacion);
        const sugerencias = sugerenciasQuimica(usr.alineacion.map(base), banca.map(base), usr.nivelCuenta);
        const poder = usr.alineacion.reduce((t, id) => t + poderDe(id), 0);
        const html = `<div class="cc-formacion">
            <div class="cc-form-izq">
              <div class="cc-pestanas cc-form-chips" role="group" aria-label="Formación">${LISTA_FORMACIONES.map(f => `<button class="cc-pestana ${f === usr.formacion ? 'on' : ''}" data-accion="formacion-elegir" data-id="${f}" aria-pressed="${f === usr.formacion}">${f} <small>${NOMBRES_FORMACION[f]}</small></button>`).join('')}</div>
              <div class="cc-form-cancha" aria-label="Cancha con tus titulares">
                <i class="cc-form-raya"></i><i class="cc-form-circulo"></i><i class="cc-form-area"></i><i class="cc-form-porteria"></i>
                ${usr.alineacion.map(lugar).join('')}
              </div>
              <p class="cc-form-poder"><i class="fa-solid fa-bolt"></i> Poder titular <b>${fmt(poder)}</b></p>
              <div class="gacha-fila-botones">
                ${recomendada !== usr.formacion ? `<button class="btn chico ok" data-accion="formacion-elegir" data-id="${recomendada}"><i class="fa-solid fa-lightbulb"></i> Recomendada: ${recomendada} ${esc(NOMBRES_FORMACION[recomendada] || '')}</button>` : `<span class="cc-etiqueta oferta"><i class="fa-solid fa-lightbulb"></i> Ya usas la que más química da</span>`}
                <button class="btn chico" data-accion="formacion-auto" title="El mejor portero a la portería y los demás por poder"><i class="fa-solid fa-wand-magic-sparkles"></i> Auto-acomodar</button></div>
            </div>
            <div class="cc-form-der" data-scroll="banca">
              <h3 class="cc-eq-titulo"><i class="fa-solid fa-chair"></i> Banca · ${banca.length}</h3>
              <p class="nota">${tocado ? `Toca a quién cambias por <b>${esc(base(tocado).nombre)}</b>.` : 'Arrastra un jugador de la banca sobre un titular para cambiarlos, o toca uno y luego el otro. Entre titulares cambian de lugar.'}</p>
              ${banca.length ? `<ol class="cc-banca">${banca.map(carta).join('')}</ol>` : '<p class="nota">Consigue más jugadores con fragmentos (sobres, tiendas, reto diario).</p>'}
              <h3 class="cc-eq-titulo"><i class="fa-solid fa-link"></i> Química · ${esc(usr.formacion)}</h3>
              <ul class="gacha-lista-simple">${q.lineas.map(l => `<li class="${l.abierto ? '' : 'cerrado'}">${l.abierto ? '<i class="fa-solid fa-link"></i>' : '<i class="fa-solid fa-lock"></i>'} ${esc(l.texto)}${l.abierto ? '' : ` <small>(nivel ${l.nivel})</small>`}</li>`).join('') || '<li class="nota">Sin bonos: junta 3 del mismo estilo o 2 de la misma generación.</li>'}</ul>
              ${sugerencias.length ? `<h3 class="cc-eq-titulo"><i class="fa-solid fa-lightbulb"></i> Para más química</h3><ul class="gacha-lista-simple">${sugerencias.map(x => `<li><span>${esc(x.texto)}${x.id ? ` · <b>${esc(base(x.id).nombre)}</b> de tu banca` : ' · no tienes en la banca'}</span>${x.id ? `<button class="btn chico" data-accion="quimica-poner" data-id="${esc(x.id)}">Poner</button>` : ''}</li>`).join('')}</ul>` : ''}
            </div>
          </div>`;
        return { titulo: 'Formación', html };
    }

    /** Cambia a dos jugadores (formacion.js → cambiarJugadores) y avisa quién entró. */
    function hacerCambio(a, b) {
        const usr = u(), n = cambiarJugadores(usr, a, b);
        tocado = null;
        if (n === usr) return false;
        const dentroA = usr.alineacion.includes(a), dentroB = usr.alineacion.includes(b);
        const [entra, sale] = dentroA ? [b, a] : [a, b];
        guardar(n, { texto: dentroA && dentroB ? 'Cambiaron de lugar' : `<i class="fa-solid fa-right-left"></i> Entra ${esc(base(entra).nombre)} por ${esc(base(sale).nombre)}` });
        return true;
    }

    // Arrastrar en la cancha: un fantasma con el avatar sigue al dedo y al soltar sobre otro jugador se cambian.
    // Con el dedo, la banca deja desplazar la lista hacia arriba y abajo (touch-action: pan-y), así que el
    // arrastre empieza al moverlo de lado, hacia la cancha.
    let arrastre = null, sinClicHasta = 0;
    function empezarArrastre(e) {
        if (actual.tipo !== 'formacion' || e.button > 0) return;
        const el = e.target.closest('[data-arrastre]');
        if (el) arrastre = { el, id: el.dataset.id, x: e.clientX, y: e.clientY, fantasma: null, destino: null };
    }
    function moverArrastre(e) {
        const a = arrastre;
        if (!a) return;
        if (!a.fantasma) {
            if (Math.hypot(e.clientX - a.x, e.clientY - a.y) < 8) return;
            a.fantasma = document.createElement('div');
            a.fantasma.className = 'cc-fantasma';
            a.fantasma.innerHTML = a.el.querySelector('.cc-fila-busto')?.outerHTML || '';
            document.body.append(a.fantasma);
            a.el.classList.add('arrastrando');
        }
        e.preventDefault();
        a.fantasma.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
        const debajo = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-arrastre]');
        const destino = debajo && debajo !== a.el && (u().alineacion.includes(a.id) || u().alineacion.includes(debajo.dataset.id)) ? debajo : null;
        if (destino !== a.destino) { a.destino?.classList.remove('destino'); destino?.classList.add('destino'); a.destino = destino; }
    }
    function soltarArrastre(e) {
        const a = arrastre;
        arrastre = null;
        if (!a?.fantasma) return;
        a.fantasma.remove();
        a.el.classList.remove('arrastrando');
        a.destino?.classList.remove('destino');
        sinClicHasta = performance.now() + 350;
        if (e.type !== 'pointercancel' && a.destino) hacerCambio(a.id, a.destino.dataset.id);
    }

    // ------------------------------------------------------------ Almas de leyenda (colección, mis almas, tienda y evento)

    let pestanaAlmas = 'mias';


    function pintarAlmas() {
        const usr = u(), ahora = Date.now();
        if (!desbloqueado(usr.nivelCuenta, 'almas')) return { titulo: 'Almas', html: candado(textoCandado('almas')) };
        const mias = misAlmas(usr), ev = eventoAlmas(ahora);
        const dias = Math.max(1, Math.ceil((ev.fin - ahora) / 86400000));
        const pest = [['mias', 'fa-ghost', `Mis almas · ${mias.length}`], ['tienda', 'fa-store', 'Tienda'], ['coleccion', 'fa-book-open', `Colección · ${LISTA_ALMAS_LEYENDA.length}`]];
        let cuerpo = '';
        if (pestanaAlmas === 'mias') {
            const fusionables = fusionarTodas(usr).fusiones.length;
            cuerpo = (fusionables ? `<div class="gacha-fila-botones">${boton('almas-fusionar-todas', `<i class="fa-solid fa-object-group"></i> Fusionar todas las repetidas (${fusionables})`, '', '', 'premio')}</div>` : '') + (mias.length ? `<ul class="cc-almas-lista">${mias.map(a => {
                const def = ALMAS_LEYENDA[a.id], c = costoMejoraAlma(a.mejora), repetidas = a.copias - 1;
                const datos = `data-id="${esc(a.id)}" data-estrellas="${a.estrellas}"`;
                return `<li class="cc-alma e${a.estrellas}">
                  ${retratoAlma(a.id, a.estrellas)}
                  <span class="cc-alma-texto"><b>${esc(def.nombre)}</b>${estrellasAlma(a.estrellas)}
                    <small>Mejora <b>${a.mejora}/${MEJORA_MAX}</b> · ${esc(textoEfectos(efectosAlma(a.id, a.estrellas, a.mejora)))}</small>
                    <small>${a.puesta ? `<i class="fa-solid fa-user"></i> La lleva ${esc(base(a.puesta).nombre)}` : 'Sin equipar'}${repetidas ? ` · <b>${repetidas}</b> repetida${repetidas === 1 ? '' : 's'}` : ''}</small></span>
                  <span class="cc-alma-botones">
                    ${a.mejora < MEJORA_MAX ? boton('alma-mejorar', `+1 (${fmt(c.fragmentos)} <i class="fa-solid fa-ghost"></i> · ${fmt(c.monedas)} <i class="fa-solid fa-coins"></i>)`, motivoMejoraAlma(usr, a.id, a.estrellas), datos) : ''}
                    ${a.estrellas < ESTRELLAS_ALMA ? boton('alma-fusionar', `<i class="fa-solid fa-object-group"></i> Fusionar 2 → ★${a.estrellas + 1}`, motivoFusion(usr, a.id, a.estrellas), datos, 'premio') : ''}
                    ${repetidas ? boton('alma-convertir', `<i class="fa-solid fa-recycle"></i> Repetida → ${fmt(FRAGMENTOS_CONVERTIR[a.estrellas - 1])} fragmentos`, '', datos, '') : ''}
                  </span></li>`;
            }).join('')}</ul>` : '<p class="nota">Todavía no tienes almas: cómpralas en la tienda o gánalas en la torre.</p>');
        } else if (pestanaAlmas === 'tienda') {
            const compras = comprasEventoAlmas(usr, ahora), arts = articulosAlmas(ahora);
            const tarjeta = (art) => {
                const quedan = art.limite ? art.limite - (compras[art.id] || 0) : null;
                const ico = art.da.alma ? retratoAlma(art.da.alma, art.da.estrellas) : art.da.azar ? '<span class="cc-alma-ico e1"><i class="fa-solid fa-dice"></i></span>' : '<span class="cc-alma-ico e3"><i class="fa-solid fa-ghost"></i></span>';
                return `<article class="cc-alma-art ${art.evento ? 'evento' : ''}">${ico}<b>${esc(art.nombre)}</b>
                  ${art.da.alma ? `<small>${esc(textoEfectos(efectosAlma(art.da.alma, art.da.estrellas, 1)))}</small>` : art.da.azar ? '<small>Una de las 50 leyendas</small>' : '<small>Para mejorar tus almas</small>'}
                  ${quedan !== null ? `<small class="cc-alma-quedan">Quedan ${quedan} de ${art.limite}</small>` : ''}
                  ${boton('alma-comprar', `${iconoRecurso('diamantes')} ${fmt(art.precio)}`, motivoCompraAlma(usr, art, ahora), `data-id="${esc(art.id)}"`)}</article>`;
            };
            cuerpo = `<div class="cc-panel cc-alma-evento">
                <span class="cc-alma-evento-cabeza"><i class="fa-solid fa-fire-flame-curved"></i><span><b>Evento de almas: ${ev.destacadas.map(id => esc(ALMAS_LEYENDA[id].leyenda)).join(' y ')}</b>
                <small>Sus almas salen ya en ★5 por ${fmt(PRECIOS_ALMA.eventoCinco)} diamantes (4 hacen una ★7). Termina en ${dias} ${dias === 1 ? 'día' : 'días'}.</small></span></span>
                <div class="cc-almas-tienda">${arts.filter(a => a.evento).map(tarjeta).join('')}</div></div>
              <h3 class="cc-eq-titulo"><i class="fa-solid fa-store"></i> Tienda de almas</h3>
              <div class="cc-almas-tienda">${arts.filter(a => !a.evento).map(tarjeta).join('')}</div>
              <p class="nota"><i class="fa-solid fa-circle-info"></i> Dos almas iguales de las mismas estrellas se fusionan en una de una estrella más (hasta ★7): una ★7 pide 64 de ★1, unos ${fmt(64 * PRECIOS_ALMA.azar)} diamantes. Solo hay una de cada alma por estrellas en tu cuenta; las repetidas sirven para fusionar o se vuelven fragmentos. Para elegir una alma ★1 en particular (${fmt(PRECIOS_ALMA.elegida)} diamantes), tócala en la Colección.</p>`;
        } else {
            const tengo = usr.almas || {};
            cuerpo = `<div class="cc-almas-coleccion">${LISTA_ALMAS_LEYENDA.map(id => {
                const def = ALMAS_LEYENDA[id], mias = Object.keys(tengo[id] || {}).map(Number).sort((a, b) => b - a);
                return `<article class="cc-alma-carta ${mias.length ? 'tengo' : ''} e${mias[0] || 1}">${retratoAlma(id, mias[0] || 1)}<b>${esc(def.leyenda)}</b>
                  <small>${esc(textoEfectos(def.efectos))} <span class="nota">(★1)</span></small>
                  <small class="cc-alma-tengo">${mias.length ? mias.map(e => `★${e}`).join(' · ') : 'No la tienes'}</small>
                  ${boton('alma-elegir', `Comprar ★1 · ${iconoRecurso('diamantes')} ${fmt(PRECIOS_ALMA.elegida)}`, motivoCompraAlma(usr, ARTICULO_ELEGIDA, ahora, { elegida: id }), `data-id="${esc(id)}"`, '')}</article>`;
            }).join('')}</div>`;
        }
        const html = `${hero({ icono: 'fa-ghost', titulo: 'Almas de leyenda', sub: 'Colección', tono: 'especial', dato: fmt(usr.recursos.fragmentosAlma || 0), datoSub: 'fragmentos de alma',
            chips: `<span class="cc-etiqueta"><i class="fa-solid fa-fire-flame-curved"></i> Evento: ${ev.destacadas.map(id => esc(ALMAS_LEYENDA[id].leyenda)).join(' y ')}</span><span class="cc-etiqueta"><i class="fa-solid fa-user"></i> 4 espacios por jugador</span>` })}
          <div class="cc-pestanas" role="tablist">${pest.map(([id, ico, txt]) => `<button class="cc-pestana ${pestanaAlmas === id ? 'on' : ''}" role="tab" aria-selected="${pestanaAlmas === id}" data-accion="almas-pestana" data-id="${id}"><i class="fa-solid ${ico}"></i> ${txt}</button>`).join('')}</div>
          ${cuerpo}`;
        return { titulo: 'Almas', html };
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
        const historial = local.leer(`sobres.${usr.uid}`, []);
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
        // Pantalla dividida: los 4 sobres siempre a la vista; lo que salió, probabilidades e historial en pestañas
        const html = dividido({
            izquierda: `${avisoMvp}${plantillaLlena(usr) ? `<p class="cc-panel cc-eq-lleno"><i class="fa-solid fa-people-group"></i> Tu equipo está lleno (${MAX_JUGADORES}): los sobres dan fragmentos de los jugadores que ya tienes.</p>` : ''}${fichajeSonado(usr)}
          <div class="cc-sobres">
            ${sobre('gratis', 'Sobre gratis', '1 carta · 1 al día', '<i class="fa-solid fa-gift"></i> Abrir gratis', gratis ? '' : 'Ya lo abriste hoy', gratis ? 'Hoy' : '')}
            ${sobre('uno', 'Sobre', `1 carta · <b class="cc-gar-chip"><i class="fa-solid fa-crown"></i> leyenda segura en ${falta}</b>`, precio(SOBRES.uno.diamantes), d < SOBRES.uno.diamantes ? 'Faltan diamantes' : '')}
            ${sobre('diez', 'Sobre ×10', '10 cartas · 1 épico seguro', precio(SOBRES.diez.diamantes), d < SOBRES.diez.diamantes ? 'Faltan diamantes' : '', 'Mejor precio')}
            ${sobre('cien', 'Sobre ×100', '100 cartas · 10 épicos seguros', precio(SOBRES.cien.diamantes), d < SOBRES.cien.diamantes ? 'Faltan diamantes' : '', 'Más cartas')}
          </div>`,
            pestanas: [
                { id: 'salio', icono: 'fa-star', texto: 'Te salió', inicio: true, html: ultimoSobre ? `${ultimoSobre ? `<h3 class="titulo-top">Te salió</h3><div class="cc-cartas-mini">${ultimoSobre.map((r, i) => `<div class="cc-mini-carta rareza-${r.rareza}" style="--i:${i}">
              <span class="cc-mini-busto">${bustoJugador(base(r.id))}</span><small>${RAREZA[r.rareza]}</small><b>${esc(base(r.id).nombre)}</b><span>+${r.cantidad} frag.</span>${r.veces > 1 ? `<em class="ccg-veces">×${r.veces}</em>` : ''}</div>`).join('')}</div>` : ''}` : '' },
                { id: 'info', icono: 'fa-percent', texto: 'Probabilidades y leyenda segura', html: `<div class="cc-panel cc-sobres-info">
            <div class="cc-probabilidad" role="img" aria-label="Probabilidades: normal ${p.normal} %, épico ${p.epico} %, leyenda ${p.leyenda} %">${segmentosProbabilidad(p).map(x => `<span class="rareza-${x.rareza}" style="flex-basis:${x.ancho}%"></span>`).join('')}</div>
            <div class="cc-rarezas">
              <span class="cc-etiqueta rareza-normal">Normal ${p.normal} % · 5 frag.</span>
              <span class="cc-etiqueta rareza-epico">Épico ${p.epico} % · 10 frag.</span>
              <span class="cc-etiqueta rareza-leyenda">Leyenda ${p.leyenda} % · 20 frag.</span>
            </div>
            <div class="cc-garantia ${gar.cerca ? 'cerca' : ''}"><span><i class="fa-solid fa-crown"></i> Leyenda segura en <b>${falta}</b> ${falta === 1 ? 'carta' : 'cartas'}</span>
              <span class="cc-medidor" role="progressbar" aria-valuemin="0" aria-valuemax="${GARANTIA_LEYENDA}" aria-valuenow="${llevas}" aria-label="Avance a la leyenda segura">${Array.from({ length: 10 }, (_, k) => `<i class="${k < gar.llenas ? 'llena' : ''}"></i>`).join('')}</span></div>
            <p class="nota">Cada carta da fragmentos de un jugador; con ${FRAGMENTOS_RECLUTAR} de uno que no tienes, lo reclutas si hay lugar. Los sobres se abren en el servidor (necesitas internet) y los diamantes salen de los regalos, las misiones, el pase, los logros y la Gira. Con un fichaje soñado elegido, la mitad de tus leyendas son de ese jugador y la otra mitad se reparte entre las demás; la probabilidad de leyenda no cambia. Caben ${MAX_JUGADORES} jugadores: con el equipo lleno, las cartas son solo de los que ya tienes (la leyenda, de los mejores que tienes) y el fichaje soñado cuenta si ya es tuyo.</p>
          </div>` },
                { id: 'historial', icono: 'fa-clock-rotate-left', texto: `Historial de sobres · ${historial.length}`, html: pintarHistorial(historial) },
            ],
        });
        return { titulo: 'Sobres', html };
    }

    /** Fichaje soñado: eliges a uno de los que salen en leyenda y te toca la mitad de las veces. */
    function fichajeSonado(usr) {
        const lista = leyendasDe(sesion.catalogo);
        if (lista.length < 2) return '';
        const id = lista.some(j => j.id === usr.gacha?.deseado) ? usr.gacha.deseado : null, pct = Math.round(FICHAJE_SONADO * 100);
        const tiene = !!usr.jugadores[id], frag = id ? (tiene ? usr.jugadores[id].fragmentos : usr.inventario?.fragmentos?.[id]) || 0 : 0;
        return `<div class="cc-panel cc-sonado ${id ? 'con' : ''}">
            <span class="cc-sonado-cara">${id ? bustoJugador(base(id)) : '<i class="fa-solid fa-heart"></i>'}</span>
            <span class="cc-sonado-texto"><b>${id ? esc(base(id).nombre) : 'Elige tu fichaje soñado'}</b><small>${id ? `${pct} % de tus leyendas · ${fmt(frag)}${tiene ? '' : `/${FRAGMENTOS_RECLUTAR}`} fragmentos` : `Te toca en el ${pct} % de tus cartas de leyenda`}</small></span>
            <button class="btn" data-accion="deseado-lista" aria-expanded="${eligiendoDeseado}">${eligiendoDeseado ? 'Cerrar' : id ? 'Cambiar' : 'Elegir'}</button>
            ${eligiendoDeseado ? `<div class="cc-sonado-lista">${lista.map(j => `<button class="cc-sonado-op ${j.id === id ? 'on' : ''}" data-accion="deseado" data-id="${esc(j.id)}" aria-pressed="${j.id === id}"><span>${bustoJugador(base(j.id))}</span><small>${esc(j.nombre)}</small></button>`).join('')}</div>` : ''}</div>`;
    }

    /** Las últimas 100 cartas con fecha y rareza. */
    function pintarHistorial(h) {
        if (!h.length) return '<p class="nota">Todavía no hay cartas en tu historial (se guarda en este teléfono).</p>';
        const r = resumenHistorial(h);
        return `<div class="cc-panel cc-historial-sobres" data-scroll="historial">
          <p class="nota">Últimas ${h.length}: <span class="cc-etiqueta rareza-leyenda">${r.leyenda} leyenda</span> <span class="cc-etiqueta rareza-epico">${r.epico} épico</span> <span class="cc-etiqueta rareza-normal">${r.normal} normal</span></p>
          <ol class="cc-lista cc-compacta">${h.map(x => `<li class="cc-fila rareza-${x.r}"><span class="cc-mini-busto">${bustoJugador(base(x.id))}</span>
            <span class="cc-fila-texto"><b>${esc(base(x.id).nombre)}</b><small>${RAREZA[x.r] || ''} · +${x.n} frag. · ${new Date(x.t).toLocaleString('es-MX', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</small></span></li>`).join('')}</ol></div>`;
    }

    async function abrirSobre(tipo) {
        if (tipo === 'cien' && !(await c.confirmar('Sobre ×100', `100 cartas con 10 épicos seguros por ${fmt(SOBRES.cien.diamantes)} diamantes (tienes ${fmt(u().recursos.diamantes || 0)}).`, 'Abrir', 'Cancelar'))) return;
        const b = $('gacha-seccion-cuerpo').querySelectorAll('[data-accion^="sobre-"]');
        b.forEach(x => { x.disabled = true; });
        const r = await sesion.abrirSobre(tipo);
        if (!r.ok) { toast(esc(r.datos?.error || (r.status === 0 ? 'Sin conexión: los sobres necesitan internet' : 'No se pudo abrir el sobre'))); pintar(); return; }
        // El de 100 junta las cartas por jugador (fragmentos sumados y cuántas veces salió)
        ultimoSobre = tipo === 'cien' ? agruparCartas(r.recibio) : r.recibio;
        local.guardar(`sobres.${u().uid}`, agregarHistorial(local.leer(`sobres.${u().uid}`, []), r.recibio, tipo, Date.now()));
        await sesion.guardarLocal(registrarAvance(avanzarMisiones(sesion.usuario, { sobre1: 1 }), { sobres: 1 }, Date.now(), diaDe(Date.now())));
        // Apertura animada: el sobre explota en luz y las cartas se voltean
        await revelarSobre(ultimoSobre, { nombreDe: (id) => base(id).nombre, arteDe: (id) => bustoJugador(base(id)), tipo, sonar });
        pintar();
    }

    // ------------------------------------------------------------ Tiendas

    const REINICIO = { diario: 'Diaria', semanal: 'Semanal', evento: 'Por evento', '8h': 'Cada 8 h' };
    const tiempoCorto = (ms) => (ms > 86400000 ? `${Math.ceil(ms / 86400000)} d` : `${Math.floor(ms / 3600000)} h ${Math.ceil((ms % 3600000) / 60000)} min`);
    function pintarTiendas() {
        const usr = u();
        const html = `<div class="cc-tiendas">${Object.entries(TIENDAS).map(([id, t], i) => {
            const abierta = tiendaAbierta(usr.nivelCuenta, id);
            const nota = abierta ? esc(t.nota || (t.moneda ? `Se paga con ${NOMBRE_RECURSO[t.moneda][1]}` : t.sobres ? 'Sobres de jugadores' : 'Mejoras de artefactos')) : esc(candadoTienda(id));
            return `<button class="cc-tarjeta cc-tienda cc-entrar ${abierta ? '' : 'bloqueada'}" style="--i:${i}" data-accion="tienda" data-id="${id}" ${abierta ? '' : 'disabled'}>
              <span class="cc-tienda-ico">${icono3d(abierta ? t.icono : 'fa-lock')}</span>
              <span class="cc-tienda-texto"><b>${esc(t.nombre)}</b><small>${nota}</small></span>
              ${abierta && REINICIO[t.reinicio] ? `<span class="cc-etiqueta">${REINICIO[t.reinicio]}${(() => { const r = comprasVigentes(usr.tiendas?.[id], t.reinicio, Date.now()).reinicio; return r ? ` · <i class="fa-regular fa-clock"></i> ${tiempoCorto(r - Date.now())}` : ''; })()}</span>` : ''}</button>`;
        }).join('')}</div>`;
        return { titulo: 'Tiendas', html };
    }

    /** Icono de un artículo de tienda según lo que da. */
    function iconoArticulo(a) {
        const k = Object.keys(a.da || {}).find(x => x !== 'de' && x !== 'escalaMvp');
        if (k === 'fragmentos') return '<i class="fa-solid fa-puzzle-piece"></i>';
        if (k === 'alma') return iconoObjeto('fantasma', 'fa-wand-sparkles');
        return NOMBRE_RECURSO[k] ? iconoRecurso(k, NOMBRE_RECURSO[k][0]) : '<i class="fa-solid fa-box-open"></i>';
    }

    function pintarTienda(id) {
        const usr = u(), t = TIENDAS[id], ahora = Date.now();
        if (t.sobres) { setTimeout(() => abrir('sobres'), 0); return { titulo: t.nombre, html: '' }; }
        if (t.artefactos) { menu = 'artefactos'; setTimeout(() => abrir('equipo'), 0); return { titulo: t.nombre, html: '' }; }
        if (!t.articulos && !t.misterioso) return { titulo: t.nombre, html: `<div class="cc-panel cc-aviso">${icono3d(t.icono)}<p>${esc(t.nota || '')}</p>${id === 'guardarropa' ? '<button class="btn" data-accion="vestidor"><i class="fa-solid fa-shirt"></i> Ir al vestidor</button>' : ''}</div>` };
        const { compras, reinicio } = comprasVigentes(usr.tiendas?.[id], t.reinicio, ahora);
        const falta = reinicio ? Math.max(0, reinicio - ahora) : 0;
        const cuando = falta > 86400000 ? `${Math.ceil(falta / 86400000)} días` : `${Math.floor(falta / 3600000)} h ${Math.ceil((falta % 3600000) / 60000)} min`;
        const extra = id === 'eventos' ? `<p class="nota"><i class="fa-solid fa-star"></i> Jugador del evento: <b>${esc(base(jugadorDelEvento(sesion.catalogo, ahora, sesion.mvps)).nombre)}</b></p>` : '';
        const saldo = ['monedas', 'diamantes'].includes(t.moneda) ? '' : `<span class="ccg-pildora" title="${esc(NOMBRE_RECURSO[t.moneda][1])}">${iconoRecurso(t.moneda, NOMBRE_RECURSO[t.moneda][0])}<b>${fmt(usr.recursos[t.moneda] || 0)}</b></span>`;
        const lote = t.moneda !== 'diamantes' ? comprarLoQueAlcanza(usr, id, ahora, { mvpCategoria: mvpCategoria(ahora), elegir: c.elegirFragmento }) : null;
        // Pantalla dividida: los artículos siempre a la vista; saldo, reinicio y «Comprar todo» a la derecha
        const html = dividido({
            izquierda: `<div class="cc-productos">${(() => {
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
          })()}</div>`,
            pestanas: [{ id: 'resumen', icono: 'fa-cart-shopping', texto: 'Saldo y compras', html: `<div class="cc-tienda-cabeza">${saldo}<span class="cc-etiqueta especial"><i class="fa-regular fa-clock"></i> Se reinicia en ${cuando}</span>
            ${lote ? boton('comprar-lote', `<i class="fa-solid fa-cart-shopping"></i> Comprar todo lo que alcanza${lote.compras ? ` (${lote.compras} · ${fmt(lote.gasto)})` : ''}`, lote.compras ? '' : 'Nada que alcance', '', 'ok') : ''}</div>${extra}` }],
            clase: 'cc-div-tienda',
        });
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
            : r.tipo === 'alma' ? `${ALMAS_LEYENDA[r.alma]?.nombre || 'Alma'} ★1` : `+${r.cantidad} ${NOMBRE_RECURSO[r.recurso]?.[1] || r.recurso}`).join(' · ');
    }

    // ------------------------------------------------------------ Misiones

    /** Misiones, logros y pase: la vista elegida a la izquierda; el pase de temporada siempre a la vista a la derecha. */
    function pintarMisiones() {
        const usr = u(), ahora = Date.now();
        const lista = porCobrar(usr, ahora), conMisiones = desbloqueado(usr.nivelCuenta, 'misiones');
        const premioHtml = (p, puntos = 0) => `<span class="cc-premios">${Object.entries(p).map(([k, v]) => `<span>${k === 'alma' ? '<i class="fa-solid fa-wand-sparkles"></i> Alma' : iconoRecurso(k, NOMBRE_RECURSO[k]?.[0] || 'fa-circle')} ${fmt(v)}</span>`).join('')}${puntos ? `<span class="cc-puntos-pase"><i class="fa-solid fa-ticket"></i> ${puntos}</span>` : ''}</span>`;
        const fila = ({ e, icono, nombre, premio, puntos = 0, accion, id, i, clase = '', texto = '' }) => `<li class="cc-mision cc-entrar ${e.estado} ${clase}" data-clave="${accion}-${id}" style="--i:${i}">
              <span class="cc-mision-ico"><i class="fa-solid ${e.estado === 'cobrada' ? 'fa-check' : icono}"></i></span>
              <span class="cc-mision-texto"><b>${esc(nombre)}</b>${texto ? `<small class="cc-mision-sub">${texto}</small>` : ''}<span class="cc-mision-avance"><i class="cc-progreso ${e.estado === 'pendiente' ? '' : 'ok'}" style="--v:${e.pct}%"></i><small>${fmt(Math.min(e.valor, e.meta))}/${fmt(e.meta)}</small></span>${premioHtml(premio, puntos)}</span>
              <span class="cc-mision-accion ${e.estado === 'lista' ? 'cc-listo' : ''}">${e.estado === 'cobrada' ? '<span class="cc-hecho"><i class="fa-solid fa-check"></i> Cobrada</span>'
        : boton(accion, '<i class="fa-solid fa-gift"></i> Cobrar', e.estado === 'lista' ? '' : 'En progreso', `data-id="${id}"`, 'premio')}</span></li>`;
        const vistas = {
            diarias: () => (conMisiones ? `${lista.diarias > 1 ? `<div class="gacha-fila-botones">${boton('cobrar-todas', `<i class="fa-solid fa-gifts"></i> Cobrar las ${lista.diarias}`, '', '', 'premio')}</div>` : ''}<ul class="cc-misiones">
                ${[...MISIONES, 'todas'].map((m, i) => (m === 'todas' ? fila({ e: estadoMision(usr, m), icono: 'fa-trophy', nombre: 'Todas las misiones', premio: PREMIO_TODAS, puntos: PASE.todas, accion: 'cobrar', id: 'todas', i, clase: 'todas' })
        : fila({ e: estadoMision(usr, m), icono: 'fa-bullseye', nombre: m.nombre, premio: m.premio, puntos: PASE.diaria, accion: 'cobrar', id: m.id, i }))).join('')}</ul>
                <p class="nota"><i class="fa-regular fa-clock"></i> Se reinician en ${hastaManana()}.</p>` : candado(textoCandado('misiones'))),
            semanales: () => `<ul class="cc-misiones">${semanalesDe(ahora).map((m, i) => fila({ e: estadoSemanal(usr, m, ahora), icono: m.icono, nombre: m.nombre, premio: m.premio, puntos: PASE.semanal, accion: 'cobrar-semanal', id: m.id, i })).join('')}</ul>
                <p class="nota"><i class="fa-regular fa-clock"></i> Cambian cada lunes.</p>`,
            logros: () => `${lista.logros > 1 ? `<div class="gacha-fila-botones">${boton('cobrar-logros', `<i class="fa-solid fa-gifts"></i> Cobrar los ${lista.logros}`, '', '', 'premio')}</div>` : ''}<ul class="cc-misiones">${LOGROS.map(l => ({ l, x: estadoLogro(usr, l) }))
        .sort((p, q) => (q.x.porCobrar > 0) - (p.x.porCobrar > 0) || p.x.completo - q.x.completo || q.x.pct - p.x.pct)
        .map(({ l, x }, i) => fila({ e: { valor: x.valor, meta: x.meta, pct: x.pct, estado: x.completo ? 'cobrada' : x.porCobrar ? 'lista' : 'pendiente' }, icono: l.icono, nombre: `${l.nombre} ${['I', 'II', 'III', 'IV', 'V'][Math.min(4, x.cobrados)]}`, texto: esc(l.texto), premio: premioLogro(Math.min(l.metas.length, x.cobrados + 1)), accion: 'cobrar-logro', id: l.id, i })).join('')}</ul>`,
        };
        const chip = (id, icono, texto) => `<button class="cc-pestana ${vistaMisiones === id ? 'on' : ''} ${lista[id] ? 'aviso' : ''}" role="tab" aria-selected="${vistaMisiones === id}" data-accion="mis-vista" data-id="${id}"><i class="fa-solid ${icono}"></i> ${texto}</button>`;
        // Pase: el nivel, lo que sigue y los 40 premios
        const t = temporadaDe(ahora), a = avancePase(usr, ahora), dias = Math.max(1, Math.ceil((t.fin - ahora) / 86400000));
        const nivelesPase = Array.from({ length: PASE.niveles - a.cobrado }, (_, k) => {
            const n = a.cobrado + k + 1, estado = n <= a.nivel ? 'listo' : n === a.nivel + 1 ? 'sigue' : '';
            return `<li class="cc-pase-nivel ${estado} ${n % 10 === 0 ? 'mayor' : n % 5 === 0 ? 'medio' : ''}"><b>${n}</b>${premioHtml(premioPase(n))}</li>`;
        }).join('');
        const html = dividido({
            clase: 'cc-metas',
            izquierda: `<div class="cc-pestanas cc-metas-pestanas" role="tablist">${chip('diarias', 'fa-sun', 'Hoy')}${chip('semanales', 'fa-calendar-week', 'Semana')}${chip('logros', 'fa-medal', 'Logros')}</div>
              <div class="cc-metas-lista" data-clave="${vistaMisiones}">${vistas[vistaMisiones]()}</div>`,
            pestanas: [{ id: 'pase', icono: 'fa-ticket', texto: 'Pase de temporada', html: `<div class="cc-pase">
              <div class="cc-pase-cabeza"><span class="cc-pase-num">${a.nivel}</span><span class="cc-pase-texto"><small>Temporada ${t.t} · ${dias === 1 ? 'último día' : `quedan ${dias} días`}</small><b>${esc(t.nombre)}</b>
                <i class="cc-progreso premio" style="--v:${Math.round(a.avance * 100)}%"></i><small>${a.lleno ? '¡Pase completo!' : `Faltan ${a.faltan} puntos para el nivel ${a.nivel + 1}`}</small></span></div>
              ${boton('cobrar-pase', a.porCobrar ? `<i class="fa-solid fa-gifts"></i> Cobrar ${a.porCobrar} ${a.porCobrar === 1 ? 'nivel' : 'niveles'}` : '<i class="fa-solid fa-gift"></i> Cobrar', a.porCobrar ? '' : a.lleno ? 'Ya cobraste todo' : 'Junta puntos para el siguiente nivel', '', 'premio')}
              ${a.cobrado ? `<p class="nota"><i class="fa-solid fa-check"></i> ${a.cobrado} de ${PASE.niveles} niveles cobrados</p>` : ''}
              <ol class="cc-pase-niveles" data-scroll="pase">${nivelesPase}</ol>
              <p class="nota">Gratis para todos. Cada partido da ${PASE.partido} puntos (hasta ${PASE.topePartidos} al día) y cada misión, los que marca <i class="fa-solid fa-ticket"></i>. Lo que no cobres se te entrega solo al terminar la temporada.</p></div>` }],
        });
        return { titulo: 'Misiones y pase', html };
    }

    // ------------------------------------------------------------ Taller (equipo y artefactos)

    function pintarTaller() {
        const usr = u();
        // Pantalla dividida: equipo y almas a la izquierda; tus materiales a la derecha
        const html = dividido({
            izquierda: `<p class="nota"><i class="fa-solid fa-shirt"></i> El equipamiento (uniforme, espinilleras y tacos) y los artefactos ahora son de cada jugador: se mejoran en <b>Equipo</b>, en su ficha, hasta nivel 100.</p>
          <button class="btn gacha-accion" data-accion="ir-equipo"><i class="fa-solid fa-users"></i> Ir a Equipo</button>
          <h3 class="titulo-top">Almas</h3>
          ${desbloqueado(usr.nivelCuenta, 'almas') ? `<p class="nota">Tienes ${misAlmas(usr).length} almas de leyenda. Se equipan en Equipo → Almas (4 espacios por jugador).</p><button class="btn gacha-accion" data-accion="ir-almas"><i class="fa-solid fa-ghost"></i> Ver almas y tienda</button>` : candado(textoCandado('almas'))}`,
            pestanas: [{ id: 'materiales', icono: 'fa-boxes-stacked', texto: 'Materiales', html: `<h3 class="titulo-top">Materiales</h3>
          <div class="gacha-recursos-lista">${['materialAscenso', 'materialPotencial', 'libroHabilidad', 'fragmentosGlobales', 'fragmentosAlma', 'diamantesArtefacto', 'medallasTorre', 'fichasEvento'].map(k => recurso(k, usr.recursos[k] || 0)).join('')}</div>` }],
        });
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
          ${boton('torre', `<i class="fa-solid fa-futbol"></i> Jugar el piso ${piso}`, hoy >= PISOS_POR_DIA ? `Ya subiste ${PISOS_POR_DIA} pisos hoy: vuelve mañana` : '')}
          ${hoy < PISOS_POR_DIA && c.subirTorre ? boton('torre-seguir', `<i class="fa-solid fa-forward-fast"></i> Seguir subiendo (simulado) hasta perder o los ${PISOS_POR_DIA - hoy} de hoy`, '', '', 'ok') : ''}`;
        return { titulo: 'Torre', html };
    }

    // ------------------------------------------------------------ Reto diario (dojo)

    function pintarReto() {
        const usr = u();
        if (!desbloqueado(usr.nivelCuenta, 'reto')) return { titulo: 'Reto diario', html: candado(textoCandado('reto')) };
        const r = c.retoDelDia();
        const jugado = usr.progreso?.retoDia === diaDe(Date.now());
        const estrella = base(r.estrella);
        const html = `${hero({ arte: bustoJugador(estrella), titulo: `El equipo de ${esc(estrella.nombre)}`, sub: 'Reto de hoy · béisbol', tono: 'accion',
            chips: `<span class="cc-etiqueta"><i class="fa-regular fa-clock"></i> Nuevo reto en ${hastaManana()}</span>${jugado ? '<span class="cc-etiqueta oferta"><i class="fa-solid fa-check"></i> Completado</span>' : ''}` })}
          <div class="cc-panel cc-modo-info">
            <span class="cc-modo-fila"><i class="fa-solid fa-trophy"></i> Si ganas: <span class="cc-etiqueta premio-chip"><i class="fa-solid fa-puzzle-piece"></i> 10 fragmentos de ${esc(estrella.nombre)}</span></span>
            <span class="cc-modo-fila"><i class="fa-solid fa-handshake-angle"></i> Si pierdes: <span class="cc-etiqueta premio-chip"><i class="fa-solid fa-puzzle-piece"></i> 3 fragmentos</span></span>
            <span class="cc-modo-fila"><i class="fa-solid fa-calendar-day"></i> 7 entradas de béisbol, una vez al día <i class="cc-progreso ok" style="--v:${jugado ? 100 : 0}%"></i></span>
          </div>
          ${boton('reto', '<i class="fa-solid fa-baseball-bat-ball"></i> Jugar el reto', jugado ? 'Ya jugaste el reto de hoy' : '')}`;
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
        equipo: pintarEquipo, formacion: pintarFormacion, almas: pintarAlmas, sobres: pintarSobres, tiendas: pintarTiendas, tienda: pintarTienda,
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
        if (a === 'voltear-ficha') { const v = volteada = b.classList.toggle('volteada'); b.setAttribute('aria-pressed', String(v)); sonar('boton'); return; }
        if (a === 'div-pestana') { pestanaDividida[actual.tipo] = id; sonar('boton'); return pintar(); }
        if (a === 'compacto') { local.guardar('compacto', !local.leer('compacto', false)); sonar('boton'); return pintar(); }
        if (a === 'orden-equipo') { orden = id; sonar('boton'); return pintar(); }
        if (a === 'favorito') { local.guardar(`favoritos.${usr.uid}`, alternarFavorito(favoritos(), id)); sonar('boton'); return pintar(); }
        if (a === 'sobres-historial') { verHistorial = !verHistorial; sonar('boton'); return pintar(); }
        if (a === 'torre-seguir') return c.subirTorre();
        if (a === 'nivel-maximo') {
            const r = subirAlMaximo(usr, sel);
            if (!r.niveles) return;
            if (!(await c.confirmar('Subir al máximo', `${base(sel).nombre}: +${r.niveles} niveles (hasta el ${r.usuario.jugadores[sel].nivel}) por ${fmt(r.costo)} monedas.`, 'Subir'))) return;
            festejar = { id: sel, que: 'nivel' };
            return guardar(r.usuario, { mejora: true, texto: `<i class="fa-solid fa-angles-up"></i> Nivel ${r.usuario.jugadores[sel].nivel}` });
        }
        if (a === 'almas-auto') {
            const r = equiparMejores(usr, sel);
            if (!r.puestas) return toast('No hay almas libres para sus espacios');
            return guardar(r.usuario, { texto: `<i class="fa-solid fa-ghost"></i> ${r.puestas} ${r.puestas === 1 ? 'alma equipada' : 'almas equipadas'}` });
        }
        if (a === 'almas-fusionar-todas') {
            const r = fusionarTodas(usr);
            if (!r.fusiones.length) return;
            if (!(await c.confirmar('Fusionar todas', `Se harán ${r.fusiones.length} fusiones (2 iguales → 1 de una estrella más). Las almas puestas siguen en su jugador.`, 'Fusionar'))) return;
            const altas = r.fusiones.filter(f => f.estrellas >= 5).length;
            return guardar(r.usuario, { evento: altas > 0, texto: `<i class="fa-solid fa-object-group"></i> ${r.fusiones.length} fusiones${altas ? ` · ${altas} de ★5 o más` : ''}` });
        }
        if (a === 'formacion-auto') {
            const al = autoAcomodar(usr.alineacion, (x) => ({ porteria: base(x).porteria || 0, poder: poderDe(x) }));
            if (al.join() === usr.alineacion.join()) return toast('Ya están bien acomodados');
            return guardar({ ...usr, alineacion: al }, { texto: `<i class="fa-solid fa-wand-magic-sparkles"></i> ${esc(base(al[0]).nombre)} a la portería` });
        }
        if (a === 'quimica-poner') {
            // Entra por el titular de campo con menos poder
            const sale = usr.alineacion.slice(1).sort((x, y) => poderDe(x) - poderDe(y))[0];
            if (sale) hacerCambio(id, sale);
            return;
        }
        if (a === 'cobrar-todas') {
            let n = usr;
            const total = {};
            for (const m of [...MISIONES, 'todas']) {
                const mid = m === 'todas' ? 'todas' : m.id;
                if (estadoMision(n, m).estado !== 'lista') continue;
                const x = cobrarDiaria(n, mid, Date.now());
                if (!x) continue;
                n = x;
                for (const [k, v] of Object.entries(m === 'todas' ? PREMIO_TODAS : m.premio)) total[k] = (total[k] || 0) + v;
            }
            if (n === usr) return;
            premioAlCofre(Object.entries(total).map(([recurso, cantidad]) => ({ tipo: 'recurso', recurso, cantidad })));
            return guardar(n, { texto: `<i class="fa-solid fa-gifts"></i> ${Object.entries(total).map(([k, v]) => `+${fmt(v)} ${esc(NOMBRE_RECURSO[k]?.[1] || k)}`).join(' · ')}` });
        }
        if (a === 'mis-vista') { vistaMisiones = id; sonar('boton'); return pintar(); }
        if (['cobrar-pase', 'cobrar-semanal', 'cobrar-logro', 'cobrar-logros'].includes(a)) {
            const r = a === 'cobrar-pase' ? cobrarPase(usr, Date.now()) : a === 'cobrar-semanal' ? cobrarSemanal(usr, id, Date.now()) : cobrarLogros(usr, id || null);
            if (!r) return;
            const lista = Object.entries(r.dado).map(([k, v]) => (k === 'alma' ? { tipo: 'alma', cantidad: v.length } : { tipo: 'recurso', recurso: k, cantidad: v }));
            premioAlCofre(lista);
            return guardar(r.usuario, { texto: `<i class="fa-solid fa-gifts"></i> ${lista.map(x => (x.tipo === 'alma' ? `${x.cantidad} ${x.cantidad === 1 ? 'alma' : 'almas'}` : `+${fmt(x.cantidad)} ${esc(NOMBRE_RECURSO[x.recurso]?.[1] || x.recurso)}`)).join(' · ')}${a === 'cobrar-semanal' ? ` · +${PASE.semanal} puntos del pase` : ''}` });
        }
        if (a === 'deseado-lista') { eligiendoDeseado = !eligiendoDeseado; sonar('boton'); return pintar(); }
        if (a === 'deseado') { eligiendoDeseado = false; return guardar({ ...usr, gacha: { ...usr.gacha, deseado: id } }, { texto: `<i class="fa-solid fa-heart"></i> Tu fichaje soñado: ${esc(base(id).nombre)}` }); }
        if (a === 'comprar-lote') {
            const id0 = actual.arg, ahora = Date.now(), t = TIENDAS[id0];
            const previa = comprarLoQueAlcanza(usr, id0, ahora, { mvpCategoria: mvpCategoria(ahora), elegir: c.elegirFragmento });
            if (!previa.compras) return;
            if (!(await c.confirmar('Comprar todo lo que alcanza', `${previa.compras} compras por ${fmt(previa.gasto)} ${NOMBRE_RECURSO[t.moneda]?.[1] || t.moneda} en total (del más barato al más caro).`, 'Comprar'))) return;
            const r = comprarLoQueAlcanza(u(), id0, ahora, { mvpCategoria: mvpCategoria(ahora), elegir: c.elegirFragmento });
            premioAlCofre(r.recibio);
            return guardar(r.usuario, { texto: `<i class="fa-solid fa-cart-shopping"></i> ${r.compras} compras · ${fmt(r.gasto)} ${esc(NOMBRE_RECURSO[t.moneda]?.[1] || t.moneda)}` });
        }
        if (a === 'ver') { if (actual.tipo !== 'equipo') return abrir('equipo', id); sel = id; eligiendoEspacio = null; volteada = false; sonar('boton'); return pintar(); }
        if (a === 'menu-mejora') { menu = id; eligiendoEspacio = null; sonar('boton'); return pintar(); }
        if (a === 'alma-dlg') return; // clic dentro del cuadro (no en un botón): no lo cierra
        if (a === 'ir-almas') { eligiendoEspacio = null; return abrir('almas'); }
        if (a === 'ir-equipo') { menu = 'equipamiento'; return abrir('equipo'); }
        if (a === 'alma-espacio') { const k = b.dataset.k === '' ? null : Number(b.dataset.k); eligiendoEspacio = eligiendoEspacio === k ? null : k; sonar('boton'); return pintar(); }
        if (a === 'alma-poner' || a === 'alma-quitar') {
            const k = Number(b.dataset.k), clave = a === 'alma-poner' ? id : null;
            const n = equiparAlmaLeyenda(usr, sel, k, clave);
            if (n === usr) return toast(esc(motivoEquipar(usr, sel, k, clave) || 'No se pudo'));
            eligiendoEspacio = null;
            return guardar(n, { texto: clave ? '<i class="fa-solid fa-ghost"></i> Alma agregada' : 'Alma quitada' });
        }
        if (a === 'almas-pestana') { pestanaAlmas = id; sonar('boton'); return pintar(); }
        if (a === 'alma-mejorar') return guardar(mejorarAlma(usr, id, Number(b.dataset.estrellas)), { texto: '<i class="fa-solid fa-ghost"></i> Alma mejorada' });
        if (a === 'alma-fusionar') {
            const e = Number(b.dataset.estrellas);
            if (!(await c.confirmar('Fusionar almas', `2 × ${ALMAS_LEYENDA[id].nombre} ★${e} → 1 de ★${e + 1}.`, 'Fusionar'))) return;
            return guardar(fusionarAlmas(usr, id, e), { evento: e + 1 >= 5, texto: `<i class="fa-solid fa-object-group"></i> ¡${esc(ALMAS_LEYENDA[id].nombre)} ★${e + 1}!` });
        }
        if (a === 'alma-convertir') {
            const e = Number(b.dataset.estrellas);
            return guardar(convertirAlmas(usr, id, e, 1), { texto: `+${fmt(FRAGMENTOS_CONVERTIR[e - 1])} fragmentos de alma` });
        }
        if (a === 'alma-comprar' || a === 'alma-elegir') {
            const ahora = Date.now();
            const art = a === 'alma-elegir' ? ARTICULO_ELEGIDA : articulosAlmas(ahora).find(x => x.id === id);
            const opciones = a === 'alma-elegir' ? { elegida: id } : {};
            if (!art || motivoCompraAlma(usr, art, ahora, opciones)) return;
            const nombre = a === 'alma-elegir' ? `${ALMAS_LEYENDA[id].nombre} ★1` : art.nombre;
            if (!(await c.confirmar('Comprar', `${nombre}\nPor ${fmt(art.precio)} diamantes.`, 'Comprar'))) return;
            const r = comprarAlma(usr, art, ahora, opciones);
            if (!r) return;
            const texto = r.recibio.fragmentosAlma ? `+${fmt(r.recibio.fragmentosAlma)} fragmentos de alma` : `<i class="fa-solid fa-ghost"></i> ${esc(ALMAS_LEYENDA[r.recibio.alma].nombre)} ★${r.recibio.estrellas}`;
            return guardar(r.usuario, { evento: true, texto });
        }
        if (a === 'formacion-elegir') return id === usr.formacion ? undefined : guardar({ ...usr, formacion: id }, { texto: `Formación ${esc(id)} · ${esc(NOMBRES_FORMACION[id] || '')}` });
        if (a === 'formacion-tocar') {
            if (performance.now() < sinClicHasta) return;
            if (tocado && tocado !== id && hacerCambio(tocado, id)) return;
            tocado = tocado === id ? null : id;
            sonar('boton');
            return pintar();
        }
        if (a === 'tienda') return abrir('tienda', id);
        if (a === 'vestidor') return c.irVestidor();
        if (a === 'despedir') {
            const motivo = motivoDespedir(usr, id);
            if (motivo) return toast(esc(motivo));
            const j = usr.jugadores[id], nombre = base(id).nombre, almas = (j.almas || []).filter(Boolean).length;
            const lista = Object.entries(devolucionDe(j)).map(([r, n]) => `• ${fmt(n)} ${r === 'fragmentos' ? `fragmentos de ${nombre}` : NOMBRE_RECURSO[r]?.[1] || r}`).join('\n');
            if (!(await c.confirmar(`¿Despedir a ${nombre}?`, `Sale de tu equipo (${j.categoria}, nivel ${j.nivel}) y pierdes su avance. Te regresa el 90 % de lo que le invertiste:\n${lista}${almas ? `\n• Sus ${almas === 1 ? 'alma vuelve' : `${almas} almas vuelven`} a tu colección` : ''}`, 'Despedir', 'Se queda'))) return;
            const r = despedirJugador(u(), id);
            if (r.usuario === u()) return;
            local.guardar(`favoritos.${usr.uid}`, favoritos().filter(x => x !== id));
            sel = null; comparar = null;
            if (r.regresa.monedas) premioAlCofre([{ tipo: 'recurso', recurso: 'monedas', cantidad: r.regresa.monedas }]);
            return guardar(r.usuario, { evento: true, texto: `<i class="fa-solid fa-hand"></i> ${esc(nombre)} dejó tu equipo: regresó el 90 % de lo invertido` });
        }
        if (a === 'reclutar') {
            if (motivoReclutar(usr)) return toast(esc(motivoReclutar(usr)));
            const sueltos = { ...usr.inventario.fragmentos };
            const b = base(id), pide = fragmentosParaReclutar(b, FRAGMENTOS_RECLUTAR);
            if ((sueltos[id] || 0) < pide) return;
            const resto = sueltos[id] - pide;
            delete sueltos[id];
            // Un MVP nace en su categoría (SP, SS o SSS) y no asciende
            const nuevo = { ...nuevoJugador(), ...(b.mvp ? { categoria: b.mvp.categoria, mvp: b.mvp.categoria } : {}), fragmentos: resto, invertido: {}, fichado: Date.now() };
            return guardar({ ...usr, inventario: { ...usr.inventario, fragmentos: sueltos }, jugadores: { ...usr.jugadores, [id]: nuevo } },
                { evento: true, texto: `<i class="fa-solid fa-user-plus"></i> ¡${esc(base(id).nombre)} se une a tu club!` });
        }
        const jid = actual.tipo === 'equipo' ? sel : actual.arg;
        if (a === 'entrenar') {
            const j = usr.jugadores[jid], costo = costoEntrenar(j.nivel, j.mvp, j.categoria);
            const { jugador } = sumarXpJugador(j, xpParaSubir(j.nivel) - j.xp);
            festejar = { id: jid, que: 'nivel' };
            return guardar({ ...usr, recursos: { ...usr.recursos, monedas: usr.recursos.monedas - costo }, jugadores: { ...usr.jugadores, [jid]: jugador } }, { mejora: true, texto: `Nivel ${jugador.nivel}` });
        }
        if (a === 'nivel-diamante') {
            if (motivoNivelDiamante(usr, jid)) return;
            festejar = { id: jid, que: 'nivel' };
            return guardar(subirNivelDiamante(usr, jid), { mejora: true, texto: `<i class="fa-solid fa-gem"></i> Nivel ${usr.jugadores[jid].nivel + 1}` });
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
        if (a.startsWith('potencial-')) {
            const j = usr.jugadores[jid], p = j.potencial || 0;
            const n = a === 'potencial-todo' ? puntosPuerta(p + 1, j.categoria) - (j.potencialPuntos || 0) : Number(a.slice(10));
            const r = usarPotencial(usr, jid, n), abrio = (r.jugadores[jid].potencial || 0) > p;
            if (abrio) festejar = { id: jid, que: 'nivel' };
            return guardar(r, { mejora: true, texto: abrio ? `<i class="fa-solid fa-dharmachakra"></i> ¡Puerta ${r.jugadores[jid].potencial} abierta!` : `+${fmt(usr.recursos.materialPotencial - r.recursos.materialPotencial)} de potencial` });
        }
        if (a === 'arma') return guardar(mejorarArma(usr, jid), { mejora: true, texto: 'Botín mejorado' });
        if (a === 'curar') return guardar(curarLesion(usr, jid, Date.now()), { mejora: true, inversion: false, texto: '<i class="fa-solid fa-kit-medical"></i> ¡Curado!' });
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
            const r = comprar(usr, jid, art, Date.now(), { elegir: c.elegirFragmento, mvpCategoria: cat, almaAlAzar: () => almaAlAzar() });
            premioAlCofre(r.recibio);
            return guardar(r.usuario, { texto: esc(textoRecibio(r.recibio)) });
        }
        if (a === 'cobrar') {
            const n = cobrarDiaria(usr, id, Date.now());
            if (n) { const p = id === 'todas' ? PREMIO_TODAS : MISIONES.find(m => m.id === id)?.premio || {}; premioAlCofre(Object.entries(p).map(([recurso, cantidad]) => ({ tipo: 'recurso', recurso, cantidad }))); }
            if (n) return guardar(n, { texto: '<i class="fa-solid fa-gem"></i> Premio cobrado' });
            return;
        }
        if (a === 'equipo' || a === 'equipo-10') {
            const r = mejorarVarias(usr, x => motivoEquipo(x, jid, id), x => mejorarEquipo(x, jid, id), a === 'equipo' ? 1 : 10);
            return guardar(r.u, { mejora: true, texto: `${EQUIPO[id].nombre} +${r.subidos}` });
        }
        if (a === 'artefacto' || a === 'artefacto-10') {
            const r = mejorarVarias(usr, x => motivoArtefacto(x, jid, id), x => mejorarArtefacto(x, jid, id), a === 'artefacto' ? 1 : 10);
            return guardar(r.u, { mejora: true, texto: `${ARTEFACTOS[id].nombre} +${r.subidos}` });
        }
        if (a === 'torre') return c.jugarTorre((usr.progreso?.torrePiso || 0) + 1);
        if (a === 'reto') return c.jugarReto();
    }


    /** Flecha de regreso: de la ficha al equipo, de una tienda a las tiendas; si no, al menú. */
    function volver() {
        sonar('boton');
        if (actual.tipo === 'tienda' && actual.arg !== 'eventos') return abrir('tiendas');
        if (actual.tipo === 'tienda') return abrir('evento');
        if (VOLVER_A[actual.tipo]) return abrir(VOLVER_A[actual.tipo]);
        c.ir('inicio');
    }

    $('btn-gacha-seccion-volver').addEventListener('click', volver);
    $('gacha-seccion-cuerpo').addEventListener('click', accion);
    // Filtros de Equipo y «comparar con»: listas desplegables
    $('gacha-seccion-cuerpo').addEventListener('change', (e) => {
        const f = e.target.closest('[data-filtro]');
        if (!f) return;
        if (f.dataset.filtro === 'comparar') comparar = f.value;
        else filtro = { ...filtro, [f.dataset.filtro]: f.value };
        sonar('boton');
        pintar();
    });
    // Escape cierra el cuadro de un espacio de alma
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && eligiendoEspacio !== null && actual?.tipo === 'equipo') { eligiendoEspacio = null; pintar(); } });
    $('gacha-seccion-cuerpo').addEventListener('pointerdown', empezarArrastre);
    addEventListener('pointermove', moverArrastre, { passive: false });
    addEventListener('pointerup', soltarArrastre);
    addEventListener('pointercancel', soltarArrastre);

    const VOLVER_A = {};
    /** Fase 5: agrega secciones (pintores), a dónde regresa cada una y quién atiende sus botones. */
    function registrar({ pintores, volver = {}, accion: fn }) {
        Object.assign(PINTORES, pintores);
        Object.assign(VOLVER_A, volver);
        if (fn) accionesExtra.push(fn);
    }

    return { abrir, pintar, registrar, guardar, boton, candado, hero, filaJugador, get actual() { return actual; }, textoRecibio, recurso, NOMBRE_RECURSO, abrirSobre, botonCompacto, dividido, elegirPestana };
}

export { NOMBRE_RECURSO };
