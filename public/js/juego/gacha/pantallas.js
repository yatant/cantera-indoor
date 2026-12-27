// Juego gacha: pantallas (entrada, llave, cuenta nueva, equipo inicial, menú, perfil y fin de la Copa) y
// su flujo (pestaña «Inicio y acceso» del Excel). El partido es el de la Copa de siempre: juego.js lo
// corre con `empezarCopa` y avisa al terminar cada partido y la Copa. Nada de aquí escribe en Firestore.
import { urlApi } from './config.js';
import { crearSesion } from './sesion.js';
import { crearReactivo, morfar } from '../reactivo.js';
import { mensajeError } from './servidor.js';
import {
    ponerEquipoInicial, jugadorParaPartido, poderJugador, premiosPartido, aplicarPremios, avanceCuenta, xpParaSubir,
    limpiarLlave, llaveValida, faltaParaSync, POR_EQUIPO, diaDe, nuevoJugador,
} from './reglas.js';
import { armarCatalogo, mejorPortero, ESTILOS, TALENTOS } from './catalogo.js';
import { desbloqueado, textoCandado, quimica, nivelMaximoJugador, estrellasHtml, nivelPara, plantillaLlena, repartibles } from './progreso.js';
import {
    bonosEquipamiento, avanzarMisiones, eventoDe, fichasPartido, pisoTorre, ganar, PISOS_POR_DIA as PISOS_POR_DIA_TORRE, darFragmentos, jugadorDelEvento,
    azarDe, lesionar, lesionActiva,
} from './economia.js';
import { crearSecciones } from './secciones.js';
import { LESION } from './combate.js';
import { crearSocial } from './socialPantallas.js';
import { crearSubasta } from './subastaPantallas.js';
import { crearHistoria } from './historiaPantallas.js';
import { crearGira } from './giraPantallas.js';
import { registrarAvance, porCobrar as metasPorCobrar, avancePase } from './temporada.js';
import { crearGuerraRecursos } from './guerraRecursosPantallas.js';
import { crearCompetencias } from './competenciasPantallas.js';
import { ICONOS, contar, lluvia, particulasHtml, estallido, introVs, estrellasCaen, confeti, pantallaCarga, activarMovimiento, activarToques } from './visual.js';
import { mejorPorPoder, coloresConfeti, tieneHolo } from './efectos.js';
import { figuraJugador, bustoPorDefecto, figuraCuenta } from './avatar.js';
import { OPCIONES_APARIENCIA, NOMBRES_APARIENCIA, ETIQUETAS_APARIENCIA, limpiarApariencia, aparienciaAlAzar, alternarAccesorio, colorBota } from './apariencia.js';
import { pintarEnergiaEn, verDiamantes } from './barra.js';
import { historiaGanada, HISTORIA, estrellasDe } from './historia.js';
import { ayudaPendiente, usarAyuda, arenaDe } from './social.js';
import { ordenarConPortero, mediaEquipo } from '../estadisticas.js';
import { ALMAS_LEYENDA } from './almas.js';
import { textoRegalo, regaloDiarioPendiente, cobrarRegaloDiario, REGALO_DIARIO, RACHA_INGRESO, rachaIngreso } from './regalos.js';
import { simularTurnos, ESPERA_SIMULACION } from '../simulacion.js';
import { actualizarRecords, RECORDS } from './ayudas.js';
import { precargarAvatares3d } from './avatar3d.js';
import { icono3d, iconoObjeto } from '../objetos3d.js';
import { ENERGIA_JUEGO, energiaJuego, motivoEnergia, gastarEnergia, motivoCompraEnergia, comprarEnergia } from './energia.js';

/**
 * `ctx`: { $, esc, fmt, ir, sonar, toast, corto, mediaDe, base: () => { jugadores, crudos } (lo que el juego
 * ya leyó), empezarCopa({ equipo, formacion, catalogo, alPartido, alTerminar, alFormacion }) }.
 */
export function crearGacha(ctx) {
    // Avatares con el modelo 3D del partido: al llegar imágenes nuevas se repinta lo que esté a la vista
    let repintarAvatares = 0;
    document.addEventListener('avatares3d', () => {
        cancelAnimationFrame(repintarAvatares);
        repintarAvatares = requestAnimationFrame(() => {
            if (!sesion?.usuario) return;
            if ($('p-gacha-menu')?.classList.contains('activa')) pintarMenu();
            else if ($('p-gacha-seccion')?.classList.contains('activa')) secciones.pintar();
            else if ($('p-gacha-perfil')?.classList.contains('activa')) pintarAvatarPerfil();
        });
    });
    const { $, esc, fmt, ir, sonar, toast, corto } = ctx;
    // El mundo 3D del menú se arma la primera vez que se ve; `mundo` = null (sin pedir), promesa o el mundo
    let mundo = null;
    const url = urlApi();
    const disponible = !!url;
    const sesion = disponible ? crearSesion(url) : null;
    // Equipo inicial: estado reactivo (cambiarlo repinta la lista y los elegidos sin recrear las cartas)
    const reactivoEleccion = crearReactivo({ ids: [], portero: null, busqueda: '' });
    const eleccion = reactivoEleccion.estado;
    let copa = null;   // lo ganado en la Copa en curso: { partidos, xpCuenta, monedas, subieron }

    // ------------------------------------------------------------ Abrir

    /**
     * «Juego gacha»: al menú si ya hay cuenta en el teléfono; si no, la pregunta de la llave.
     * `destino` (al recargar la página, recargar.js): después del menú vuelve al perfil o a la sección.
     */
    async function abrir(destino = null) {
        sonar('boton');
        // Pantalla de carga con tips (solo si tarda): cuenta y catálogo
        const carga = pantallaCarga();
        let u;
        try {
            u = await sesion.cargar();
            if (!u) return irLlave();
            // El catálogo sale de Cloudflare; si el teléfono ya tiene uno, se revisa sin esperar
            if (sesion.catalogo.length) sesion.actualizarCatalogo().then(r => { if (r.cambio && $('p-gacha-menu').classList.contains('activa')) pintarMenu(); });
            else if (!(await tenerCatalogo())) return irLlave('Espera a que carguen los jugadores y vuelve a intentar.');
        } finally { carga.cerrar(); }
        if (!u.jugadoresIniciales?.length) return ir('gacha-elegir');
        // Avatares con el modelo 3D del partido: primero los titulares, luego el resto de tus jugadores
        precargarAvatares3d([...u.alineacion.map((id, i) => ({ id, portero: i === 0, dorsal: i === 0 ? 1 : i + 1, categoria: u.jugadores[id]?.categoria })), ...Object.entries(u.jugadores).map(([id, j]) => ({ id, categoria: j.categoria }))]);
        ir('gacha-menu');
        if (destino?.p === 'gacha-perfil') ir('gacha-perfil');
        if (destino?.p === 'gacha-seccion' && destino.s) secciones.abrir(destino.s.tipo, destino.s.arg);
        await revisarBuzon();
        await revisarRegaloDiario();
        sincronizar();
        social.alAbrir();
        subasta.alAbrir();
        // Guerra de recursos: lee el mapa para avisar en el home si te quitaron posiciones o hay producción
        if (sesion.club && desbloqueado(sesion.usuario.nivelCuenta, 'guerraRecursos')) guerraRecursos?.cargar().then(() => { if ($('p-gacha-menu').classList.contains('activa')) pintarMenu(); });
    }

    /** Regalos del administrador: se ofrecen uno por uno al abrir el gacha («Después» los deja en el buzón). */
    async function revisarBuzon() {
        const lista = await sesion.buzon();
        // Varios regalos: se pueden cobrar todos de una vez, con un resumen de lo recibido
        if (lista.length > 1 && await confirmar('Buzón', `Tienes ${lista.length} regalos esperando.`, `Cobrar los ${lista.length}`, 'Ver uno por uno')) {
            const total = {};
            let fallo = '';
            for (const regalo of lista) {
                const r = await sesion.cobrarRegalo(regalo.id);
                if (!r.ok) { fallo = mensajeError(r); break; }
                for (const [k, v] of Object.entries(r.recursos || {})) if (typeof v === 'number') total[k] = (total[k] || 0) + v;
            }
            if (Object.keys(total).length) { sonar('victoria'); toast(`<i class="fa-solid fa-gift"></i> ¡Recibiste ${esc(textoRegalo(total))}!`); }
            if (fallo) toast(esc(fallo));
            if ($('p-gacha-menu').classList.contains('activa')) pintarMenu();
            return;
        }
        for (const regalo of lista) {
            const texto = `${regalo.mensaje ? `«${regalo.mensaje}»\n\n` : ''}${textoRegalo(regalo.recursos)}`;
            if (!(await confirmar('Regalo del administrador', texto, 'Cobrar', 'Después'))) return;
            const r = await sesion.cobrarRegalo(regalo.id);
            if (!r.ok) { toast(esc(mensajeError(r))); return; }
            sonar('victoria');
            toast(`<i class="fa-solid fa-gift"></i> ¡Recibiste ${esc(textoRegalo(r.recursos))}!`);
            if ($('p-gacha-menu').classList.contains('activa')) pintarMenu();
        }
    }

    /** Regalo del día: el primer ingreso después de las 12:00 a. m. (10,000 monedas y 3,000 diamantes). */
    async function revisarRegaloDiario() {
        if (!regaloDiarioPendiente(sesion.usuario, Date.now())) return;
        const r = rachaIngreso(sesion.usuario, Date.now());
        const racha = `Racha de ingreso: día ${r.dia} de ${RACHA_INGRESO.dias} ${'●'.repeat(r.dia)}${'○'.repeat(RACHA_INGRESO.dias - r.dia)}`;
        const extra = r.premio ? `\n\n¡Séptimo día seguido! Premio de racha: ${textoRegalo(RACHA_INGRESO.premio)}` : `\n\nEntra ${RACHA_INGRESO.dias - r.dia} ${RACHA_INGRESO.dias - r.dia === 1 ? 'día' : 'días'} seguidos más por ${textoRegalo(RACHA_INGRESO.premio)}.`;
        if (!(await confirmar('Regalo del día', `Gracias por entrar hoy.\n\n${textoRegalo(REGALO_DIARIO)}\n\n${racha}${extra}`, 'Cobrar', 'Después'))) return;
        await sesion.guardarLocal(cobrarRegaloDiario(sesion.usuario, Date.now()), { evento: true });
        sonar('victoria');
        toast(`<i class="fa-solid fa-gift"></i> ¡Recibiste ${esc(textoRegalo(REGALO_DIARIO))}${r.premio ? ` y el premio de racha: ${esc(textoRegalo(RACHA_INGRESO.premio))}` : ''}!`);
        if ($('p-gacha-menu').classList.contains('activa')) pintarMenu();
    }

    function irLlave(aviso = '') {
        $('gacha-pregunta').hidden = false;
        $('form-gacha-llave').hidden = true;
        $('gacha-llave-estado').textContent = aviso;
        ir('gacha-llave');
    }

    /** Catálogo de Cloudflare; si el administrador todavía no lo sube, la copia de lo que el juego ya leyó. */
    async function tenerCatalogo() {
        const r = await sesion.actualizarCatalogo();
        if (sesion.catalogo.length >= POR_EQUIPO) return true;
        return r.vacio ? copiarCatalogo() : false;
    }

    /** Copia el catálogo de los jugadores que el juego ya leyó (no hace lecturas nuevas). */
    function copiarCatalogo() {
        const { jugadores, crudos } = ctx.base();
        if (!jugadores?.length || jugadores.length < POR_EQUIPO) return false;
        sesion.ponerCatalogo(armarCatalogo(jugadores, crudos));
        return true;
    }

    // ------------------------------------------------------------ Llave

    async function crearCuenta() {
        sonar('boton');
        if (!sesion.catalogo.length && !(await tenerCatalogo())) { $('gacha-llave-estado').textContent = 'Espera a que carguen los jugadores y vuelve a intentar.'; return; }
        $('gacha-llave-estado').textContent = 'Creando tu cuenta…';
        $('btn-gacha-no').disabled = true;
        const r = await sesion.crearCuenta();
        $('btn-gacha-no').disabled = false;
        if (!r.ok) { $('gacha-llave-estado').textContent = mensajeError(r); return; }
        $('gacha-llave-estado').textContent = '';
        $('gacha-nueva-llave').textContent = r.datos.llave;
        $('btn-gacha-guardada').disabled = true;
        $('gacha-nueva-estado').textContent = '';
        // Un momento para que la lea antes de poder seguir
        setTimeout(() => { $('btn-gacha-guardada').disabled = false; }, 1500);
        ir('gacha-nueva');
    }

    async function entrarConLlave(e) {
        e.preventDefault();
        const llave = limpiarLlave($('input-gacha-llave').value);
        if (!llaveValida(llave)) { $('gacha-llave-estado').textContent = 'La llave son 5 letras y luego 5 números, por ejemplo KXRTM48217.'; return; }
        sonar('boton');
        $('btn-gacha-entrar').disabled = true;
        $('gacha-llave-estado').textContent = 'Revisando tu llave…';
        const r = await sesion.entrar(llave);
        $('btn-gacha-entrar').disabled = false;
        if (!r.ok) { $('gacha-llave-estado').textContent = mensajeError(r); return; }
        if (!sesion.catalogo.length) await tenerCatalogo();
        $('gacha-llave-estado').textContent = '';
        $('input-gacha-llave').value = '';
        toast('<i class="fa-solid fa-cloud-arrow-down"></i> Se cargó tu progreso');
        ir(sesion.usuario.jugadoresIniciales?.length ? 'gacha-menu' : 'gacha-elegir');
    }

    // ------------------------------------------------------------ Equipo inicial

    const ETIQ = [['ataque', 'ATQ'], ['defensaTotal', 'DEF'], ['velocidad', 'VEL'], ['estamina', 'EST'], ['porteria', 'POR']];
    const color = (v) => (v >= 80 ? '#22c55e' : v >= 65 ? '#a3e635' : v >= 50 ? '#facc15' : '#ff5a5f');
    const normal = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

    function cartaCatalogo(j, extra = '') {
        const est = ESTILOS[j.estilo];
        const elegida = eleccion.ids.includes(j.id);
        return `<button class="carta gacha-carta ${elegida ? 'elegida' : ''}" data-gacha-id="${esc(j.id)}" aria-pressed="${elegida}">
          <div class="media">${j.media}</div>
          <div class="nombre">${esc(j.nombre)}</div>
          <div class="registro"><i class="fa-solid ${est.icono}"></i> ${esc(est.nombre)} · ${esc(TALENTOS[j.talento]?.nombre || '')}${j.vinculo ? ` · ${esc(j.vinculo)}` : ''}</div>
          <div class="barras gacha-barras">${ETIQ.map(([k, t]) => `<div>${t}<b>${j[k]}</b><i style="--v:${j[k]}%;--c:${color(j[k])}"></i></div>`).join('')}</div>
          ${extra}
        </button>`;
    }

    const elegidosDe = (e) => { const m = sesion.porId(); return e.ids.map(id => m.get(id)).filter(Boolean); };
    /** El portero elegido o, si no hay, el mejor portero de los elegidos. */
    const porteroDe = (e) => { const el = elegidosDe(e); return e.ids.includes(e.portero) ? e.portero : (el.length ? mejorPortero(el).id : null); };

    let vistasEleccion = false;
    /** Al entrar a la pantalla: registra las vistas la primera vez y repinta (el catálogo pudo cambiar). */
    function pintarElegir() {
        if (vistasEleccion) return reactivoEleccion.repintar(true);
        vistasEleccion = true;
        reactivoEleccion.vista($('gacha-lista'), (e) => {
            const q = normal(e.busqueda);
            const lista = [...sesion.catalogo].filter(j => !q || normal(j.nombre).includes(q)).sort((a, b) => b.media - a.media).slice(0, 120);
            return lista.map(j => cartaCatalogo(j)).join('') || '<p class="vacio">Ningún jugador con ese nombre.</p>';
        });
        reactivoEleccion.vista($('gacha-elegidos'), (e) => {
            const elegidos = elegidosDe(e), portero = porteroDe(e);
            return elegidos.length
                ? elegidos.map(j => `<span class="elegido ${j.id === portero ? 'es-portero' : ''}">${esc(corto(j.nombre))}
                    <button class="portero" data-gacha-portero="${esc(j.id)}" aria-label="Poner de portero a ${esc(j.nombre)}" title="Portero"><i class="fa-solid fa-hand"></i></button></span>`).join('')
                : '<p class="nota">Toca las cartas para armar tu equipo. Solo se elige una vez.</p>';
        });
        reactivoEleccion.efecto((e) => {
            const n = elegidosDe(e).length;
            $('gacha-contador').textContent = `${n} de ${POR_EQUIPO}`;
            $('btn-gacha-confirmar').disabled = n !== POR_EQUIPO;
        });
    }

    async function confirmarEquipo() {
        sonar('boton');
        const portero = porteroDe(eleccion), ids = [portero, ...eleccion.ids.filter(id => id !== portero)];
        let u;
        try { u = ponerEquipoInicial(sesion.usuario, ids); } catch (e) { toast(esc(e.message)); return; }
        $('btn-gacha-confirmar').disabled = true;
        await sesion.guardarLocal(u, { evento: true });
        eleccion.ids = []; eleccion.portero = null;
        ir('gacha-menu');
        await revisarRegaloDiario();
        sincronizar();
    }

    // ------------------------------------------------------------ Menú

    /** Tu equipo para el partido: progreso de cada jugador + química + botín, artefactos, equipo y almas. */
    function equipoPartido(ids = sesion.usuario.alineacion) {
        const u = sesion.usuario, m = sesion.porId();
        const bases = ids.map(id => m.get(id) || refuerzo(id));
        const q = quimica(bases, u.formacion, u.nivelCuenta);
        return bases.map(base => {
            const e = bonosEquipamiento(u, base.id);
            const mult = { ...e.mult };
            for (const [k, v] of Object.entries(q.porJugador[base.id] || {})) mult[k] = (mult[k] || 0) + v;
            const j = jugadorParaPartido(base, u.jugadores[base.id], ctx.mediaDe, { mult, combate: e.combate, estamina: e.estamina, nivelCuenta: u.nivelCuenta });
            // Lesionado por balonazos en otro partido: empieza con la mitad de aguante
            return lesionActiva(u.jugadores[base.id], Date.now()) ? { ...j, lesionado: true } : j;
        });
    }
    /**
     * Fase 5: si pidió ayuda de un amigo, el prestado entra por el jugador de campo más débil y la ayuda
     * se gasta en este partido (o Copa).
     */
    /**
     * Séptimo jugador para la cancha azul (7 vs 7): el mejor de tu banca que no esté lesionado. null si no
     * tienes banca (entonces juega un refuerzo, juego.js → equiposCancha).
     */
    function septimoJugador(equipo) {
        const u = sesion.usuario, m = sesion.porId(), usados = new Set([...(u.alineacion || []), ...equipo.map(j => j.id)]);
        const banca = Object.keys(u.jugadores || {}).filter(id => !usados.has(id) && m.has(id));
        const lista = banca.map(id => equipoPartido([id])[0]).filter(Boolean).sort((a, b) => (b.lesionado ? 0 : 1) - (a.lesionado ? 0 : 1) || b.media - a.media);
        return lista[0] || null;
    }

    function equipoConAyuda() {
        const equipo = equipoPartido();
        const u = sesion.usuario, ayuda = ayudaPendiente(u, diaDe(Date.now()));
        if (!ayuda) return equipo;
        const m = sesion.porId();
        const j = ayuda.jugador;
        const prestado = jugadorParaPartido(m.get(j.id) || refuerzo(j.id), { ...nuevoJugador(), categoria: j.categoria || 'C', nivel: j.nivel || 1, estrellas: j.estrellas || 1, habilidades: j.habilidades || [1, 1, 1, 1] }, ctx.mediaDe, { nivelCuenta: u.nivelCuenta });
        if (equipo.some(x => x.id === prestado.id)) return equipo;
        let peor = 1;
        for (let i = 2; i < equipo.length; i++) if (equipo[i].media < equipo[peor].media) peor = i;
        equipo[peor] = { ...prestado, prestado: true };
        sesion.guardarLocal(usarAyuda(u));
        setTimeout(() => toast(`<i class="fa-solid fa-handshake"></i> ${esc(prestado.nombre)} juega contigo (de ${esc(ayuda.de)})`), 300);
        return equipo;
    }

    /** Si un jugador ya no está en el catálogo (lo quitaron de la cancha), juega con estadísticas parejas. */
    function refuerzo(id) {
        const s = { tiro: 45, velocidad: 45, pase: 45, defensa: 45, control: 45, porteria: 45 };
        return { id, nombre: 'Jugador', ...s, media: ctx.mediaDe(s), poder: 'fuego', poderDef: 'guante', super: 'turbo', registros: {} };
    }

    let nivelVisto = null;      // para la explosión de luz al subir de nivel de cuenta
    function pintarMenu() {
        const u = sesion.usuario;
        if (!u) return;
        const a = avanceCuenta(u.xpCuenta);
        $('gacha-nivel').textContent = `Nivel ${a.nivel}`;
        if (nivelVisto !== null && a.nivel > nivelVisto) {
            const perfil = document.querySelector('.gh-perfil');
            perfil?.classList.remove('ccg-subio'); void perfil?.offsetWidth; perfil?.classList.add('ccg-subio');
            requestAnimationFrame(() => estallido($('gacha-nivel')));
            // ¡Nuevo modo desbloqueado! (los que se abrieron con esta subida)
            const nuevos = OPCIONES.filter(o => o.clave && nivelPara(o.clave) > nivelVisto && nivelPara(o.clave) <= a.nivel);
            if (nuevos.length) anunciarDesbloqueo(nuevos);
        }
        nivelVisto = a.nivel;
        $('gacha-xp').style.setProperty('--v', `${Math.round(a.avance * 100)}%`);
        const proximo = OPCIONES.filter(o => o.clave && nivelPara(o.clave) > a.nivel).sort((x, y) => nivelPara(x.clave) - nivelPara(y.clave))[0];
        $('gacha-xp-texto').textContent = `${a.siguiente ? `${fmt(a.faltan)} XP para el nivel ${a.siguiente}` : 'Nivel máximo'}${proximo ? ` · próximo: ${proximo.nombre} (Nv ${nivelPara(proximo.clave)})` : ''}`;
        $('gacha-xp').style.setProperty('--marca', proximo && nivelPara(proximo.clave) === a.siguiente ? '1' : '0');
        // Monedas y diamantes: el número sube y, si ganaste, vuelan a su píldora
        for (const [k, id] of [['monedas', 'gacha-monedas'], ['diamantes', 'gacha-diamantes']]) {
            const el = $(id), antes = Number(el.dataset.valor || 0), ahora = u.recursos[k] || 0;
            if (el.dataset.valor !== undefined && ahora > antes) lluvia(k, { x: innerWidth / 2, y: innerHeight * 0.6 }, el.parentElement, Math.min(10, 4 + Math.floor(Math.log10(ahora - antes + 1) * 2)));
            if (el.dataset.valor === undefined) { el.dataset.valor = String(ahora); el.textContent = fmt(ahora); } else contar(el, ahora);
        }
        $('gacha-diamantes-caja').hidden = !verDiamantes(u);
        $('gacha-nombre').textContent = u.nombre || 'Sin nombre';
        pintarOpciones(u);
        pintarResumen(u);
        subasta.alMenu();   // recuadro del evento MVP (subasta)
        $('gacha-avatar').innerHTML = bustoPorDefecto(u.uid || 'yo', { apariencia: u.apariencia });
        morfar($('gacha-copa-arte'), icono3d('fa-trophy'));
        morfar($('gacha-campana'), icono3d('fa-bell'));
        const m = sesion.porId();
        let poder = 0;
        // Escenario: los 6 titulares de pie sobre plataformas (atrás 3, adelante 3; el portero al centro de atrás).
        // El de más poder sale un poco más grande, con aura y corona; las categorías altas sueltan partículas.
        const poderes = u.alineacion.map((id) => ({ id, poder: poderJugador((m.get(id) || refuerzo(id)).media, u.jugadores[id]) }));
        const estrella = mejorPorPoder(poderes)?.id;
        const fichas = u.alineacion.map((id, i) => {
            const j = u.jugadores[id], b = m.get(id) || refuerzo(id);
            const p = poderes[i].poder;
            poder += p;
            const herido = lesionActiva(j, Date.now());
            const esEstrella = id === estrella;
            return `<button class="gh-ficha cat-${esc(j.categoria)} ${herido ? 'lesionado' : ''} ${esEstrella ? 'gh-estrella' : ''} ${tieneHolo(j.categoria) ? 'alta' : ''}" data-gacha-ver="${esc(id)}" style="--i:${i}" aria-label="Ver a ${esc(b.nombre)}${esEstrella ? ' (tu jugador más poderoso)' : ''}">
              <span class="gh-nombre">${esc(b.nombre.split(' ')[0])}</span>
              ${esEstrella ? '<i class="fa-solid fa-crown gh-corona" aria-hidden="true"></i><i class="gh-aura" aria-hidden="true"></i>' : ''}
              <span class="gh-figura">${figuraJugador(b, { portero: i === 0, dorsal: i === 0 ? 1 : i + 1, categoria: j.categoria })}${particulasHtml(j.categoria)}${herido ? '<i class="fa-solid fa-kit-medical gh-herido"></i>' : ''}</span>
              <span class="gh-plataforma"></span>
              <span class="gh-placa"><span class="gacha-cat cat-${esc(j.categoria)}">${esc(j.categoria)}</span><b>Nv.${j.nivel}</b><span class="gh-estrellas">${estrellasHtml(j.estrellas)}</span></span>
            </button>`;
        });
        // atrás: 2 · portero · 3 ; adelante: 4 · 5 · 6
        morfar($('gacha-equipo'), `<div class="gh-fila atras">${[fichas[1], fichas[0], fichas[2]].join('')}</div><div class="gh-fila adelante">${fichas.slice(3).join('')}</div>`);
        pintarMundo(u, estrella);
        $('gacha-poder').textContent = fmt(poder);
        pintarEnergia();
        pintarNube();
    }

    /** Tus titulares vivos en la isla 3D (mundo3d.js). Sin 3D o si falla, se quedan sus imágenes. */
    async function pintarMundo(u, estrella) {
        const pantalla = $('p-gacha-menu');
        mundo ??= import('./mundo3d.js').then(m => m.crearMundo({ lienzo: $('gacha-mundo'), pantalla, sonar, calidad: ctx.calidad, alListo: () => pantalla.classList.add('mundo-listo'), alCaer: () => { pantalla.classList.remove('mundo-listo'); mundo = Promise.resolve(null); } }))
            .catch((e) => { console.warn('Menú sin mundo 3D', e); return null; });
        const m = await mundo;
        if (!m || !pantalla.classList.contains('activa')) return;
        const hoy = Date.now(), actual = sesion.usuario || u;
        m.jugadores(actual.alineacion.map((id, i) => ({
            id, portero: i === 0, dorsal: i === 0 ? 1 : i + 1, categoria: actual.jugadores[id]?.categoria || 'C', estrella: id === estrella, herido: !!lesionActiva(actual.jugadores[id], hoy),
            el: [...pantalla.querySelectorAll('[data-gacha-ver].gh-ficha')].find(x => x.dataset.gachaVer === String(id)),
        })));
    }

    /** Pantalla de «¡Nuevo modo desbloqueado!» (se cierra sola o al tocarla). */
    function anunciarDesbloqueo(opciones) {
        const el = document.createElement('div');
        el.className = 'ccg-desbloqueo';
        el.setAttribute('role', 'status');
        el.innerHTML = `<div class="ccg-desbloqueo-caja"><small>¡Nuevo ${opciones.length === 1 ? 'modo desbloqueado' : 'contenido desbloqueado'}!</small>
          ${opciones.map(o => `<b><span class="ccg-desbloqueo-obj">${icono3d(o.icono)}</span> ${esc(o.nombre)}</b>`).join('')}<span class="nota">Toca para continuar</span></div>`;
        document.body.appendChild(el);
        sonar('victoria');
        requestAnimationFrame(() => estallido(el.querySelector('.ccg-desbloqueo-caja')));
        const cerrar = () => el.remove();
        el.addEventListener('click', cerrar);
        setTimeout(cerrar, 4500);
    }

    /**
     * Resumen del día (arriba de las tarjetas): lo que te falta hoy, con acceso directo. Abre el sobre gratis
     * en un toque y avisa de lesionados con su botón para curar.
     */
    function pintarResumen(u) {
        const hoy = diaDe(Date.now()), cosas = [];
        const chip = (ico, texto, attr, urgente = true) => cosas.push(`<button class="gh-resumen-chip ${urgente ? 'urgente' : ''}" ${attr}>${icono3d(ico)} ${esc(texto)}</button>`);
        const enCurso = copaGuardada();
        if (enCurso) cosas.push(`<button class="gh-resumen-chip urgente" data-gacha-accion="copa"><i class="fa-solid fa-trophy"></i> Reanudar la Copa (partido ${enCurso.siguiente} de 5)</button>`);
        if (desbloqueado(u.nivelCuenta, 'sobres') && u.gacha?.gratisDia !== new Date().toISOString().slice(0, 10)) chip('fa-gift', 'Abrir sobre gratis', 'data-gacha-accion="sobre-gratis"');
        if (gira?.pendiente()) chip('fa-bus', `Gira: ${gira.aviso()}`, 'data-gacha-seccion="gira"', !!u.progreso?.gira?.actual);
        const porCobrar = metasPorCobrar(u, Date.now()).total;
        if (porCobrar) chip('fa-list-check', `${porCobrar} ${porCobrar === 1 ? 'premio' : 'premios'} por cobrar`, 'data-gacha-seccion="misiones"');
        if (desbloqueado(u.nivelCuenta, 'reto') && u.progreso?.retoDia !== hoy) chip('fa-dumbbell', 'Reto diario', 'data-gacha-seccion="reto"');
        const av = competencias?.avisos(u) || {};
        if (/lista/.test(av.liga || '')) chip('fa-table-list', 'Jornada de liga', 'data-gacha-seccion="liga"');
        if (/nueva|Premio/.test(av.copaGamers || '')) chip('fa-sitemap', av.copaGamers === 'Copa nueva' ? 'Copa de gamers' : 'Premio de copa', 'data-gacha-seccion="copaGamers"');
        if (desbloqueado(u.nivelCuenta, 'rey') && /intentos/.test(av.rey || '')) chip('fa-crown', `Rey: ${av.rey}`, 'data-gacha-seccion="rey"', false);
        const guerra = sesion.club ? guerraRecursos?.aviso() : '';
        if (guerra) chip('fa-chess-board', guerra, 'data-gacha-seccion="guerraRecursos"');
        if (desbloqueado(u.nivelCuenta, 'torre') && (u.progreso?.torreDia === hoy ? u.progreso.torreHoy || 0 : 0) < PISOS_POR_DIA_TORRE) chip('fa-chess-rook', 'Pisos de torre', 'data-gacha-seccion="torre"', false);
        const m = sesion.porId();
        for (const id of u.alineacion || []) {
            const j = u.jugadores[id];
            if (lesionActiva(j, Date.now())) chip('fa-kit-medical', `${(m.get(id) || refuerzo(id)).nombre.split(' ')[0]} lesionado: curar`, `data-gacha-ver="${esc(id)}"`);
        }
        const caja = $('gacha-resumen');
        if (!caja) return;
        // Botón flotante con el número de pendientes; el panel se abre al tocarlo
        $('gacha-hoy').hidden = !cosas.length;
        $('gacha-hoy-num').textContent = String(cosas.length);
        if (!cosas.length) abrirHoy(false);
        morfar(caja, cosas.length ? `<span class="gh-resumen-titulo"><i class="fa-solid fa-calendar-check"></i> Hoy te falta</span>${cosas.join('')}` : '');
    }

    /** Abre o cierra el panel «Hoy te falta» (botón flotante de la campana). */
    function abrirHoy(abrir) {
        const panel = $('gacha-resumen'), btn = $('gacha-hoy-btn');
        if (!panel) return;
        panel.hidden = !abrir;
        btn.setAttribute('aria-expanded', String(!!abrir));
        $('gacha-hoy').classList.toggle('abierto', !!abrir);
    }

    /** Opciones del menú (fases 3 y 4) con candado y «Se desbloquea en nivel X». */
    // zona: 'tarjeta' (derecha, grandes), 'lado' (izquierda, redondos) o 'dock' (abajo)
    const OPCIONES = [
        { id: 'gira', icono: 'fa-bus', nombre: 'Gira de leyendas', clave: null, zona: 'tarjeta', grande: true, fuego: true },
        { id: 'historia', icono: 'fa-book-open', nombre: 'Modo historia', clave: null, zona: 'tarjeta', grande: true },
        { id: 'torre', icono: 'fa-chess-rook', nombre: 'Torre', clave: 'torre', zona: 'tarjeta' },
        { id: 'arena', icono: 'fa-ranking-star', nombre: 'Arena', clave: 'arena', zona: 'tarjeta' },
        { id: 'liga', icono: 'fa-table-list', nombre: 'Liga de gamers', clave: 'liga', zona: 'tarjeta' },
        { id: 'copaGamers', icono: 'fa-sitemap', objeto: 'trofeo', nombre: 'Copa de gamers', clave: 'copaGamers', zona: 'tarjeta' },
        { id: 'rey', icono: 'fa-crown', nombre: 'Rey de la cancha', clave: 'rey', zona: 'tarjeta' },
        { id: 'guerraRecursos', icono: 'fa-chess-board', nombre: 'Guerra de recursos', clave: 'guerraRecursos', zona: 'tarjeta' },
        { id: 'duelo', icono: 'fa-person-running', nombre: 'Duelo 1 vs 1', clave: 'duelo', zona: 'tarjeta' },
        { id: 'doble', icono: 'fa-people-arrows', nombre: 'Partido doble', clave: 'partidoDoble', zona: 'tarjeta' },
        { id: 'reto', icono: 'fa-dumbbell', nombre: 'Reto diario', clave: 'reto', zona: 'lado' },
        { id: 'evento', icono: 'fa-calendar-days', nombre: 'Evento', clave: 'eventos', zona: 'lado' },
        { id: 'ranking', icono: 'fa-list-ol', nombre: 'Ranking', clave: 'ranking', zona: 'lado' },
        { id: 'amigos', icono: 'fa-handshake', nombre: 'Amigos', clave: 'ayuda', zona: 'lado' },
        { id: 'club', icono: 'fa-shield-heart', nombre: 'Club', clave: 'club', zona: 'lado' },
        { id: 'equipo', icono: 'fa-people-group', nombre: 'Equipo', clave: null, zona: 'dock' },
        { id: 'formacion', icono: 'fa-chess-board', objeto: 'pizarra', nombre: 'Formación', clave: null, zona: 'dock' },
        { id: 'almas', icono: 'fa-ghost', nombre: 'Almas', clave: 'almas', zona: 'dock' },
        { id: 'sobres', icono: 'fa-envelope-open-text', nombre: 'Sobres', clave: 'sobres', zona: 'dock' },
        { id: 'tiendas', icono: 'fa-store', nombre: 'Tiendas', clave: null, zona: 'dock' },
        { id: 'misiones', icono: 'fa-list-check', nombre: 'Misiones', clave: null, zona: 'dock' },
        { id: 'taller', icono: 'fa-hammer', nombre: 'Taller', clave: 'equipo', zona: 'dock' },
    ];
    // Avisos que merecen punto rojo (algo para cobrar o hacer hoy)
    const URGENTE = new Set(['gira', 'misiones', 'sobres', 'reto', 'amigos', 'liga', 'copaGamers', 'guerraRecursos']);
    function pintarOpciones(u) {
        const porCobrar = metasPorCobrar(u, Date.now()).total;
        const aviso = {
            gira: gira?.aviso() || '',
            misiones: porCobrar ? `${porCobrar} por cobrar` : '',
            sobres: u.gacha?.gratisDia !== new Date().toISOString().slice(0, 10) ? 'Gratis hoy' : '',
            reto: u.progreso?.retoDia !== diaDe(Date.now()) ? 'Disponible' : '',
            evento: desbloqueado(u.nivelCuenta, 'eventos') ? eventoDe(Date.now()).nombre : '',
            amigos: ayudaPendiente(u, diaDe(Date.now())) ? 'Prestado listo' : u.progreso?.ayuda?.dia !== diaDe(Date.now()) ? 'Disponible' : '',
            club: sesion.club?.nombre || '',
            historia: historiaGanada(u) >= HISTORIA.niveles ? '¡Completa!' : `Nivel ${historiaGanada(u) + 1} de ${HISTORIA.niveles}`,
            arena: desbloqueado(u.nivelCuenta, 'arena') ? `Puesto ${arenaDe(u, diaDe(Date.now()), sesion.perfiles).puesto}` : '',
            guerraRecursos: sesion.club ? guerraRecursos?.aviso() || `Con ${sesion.club.nombre}` : 'Necesitas club',
            ...(competencias?.avisos(u) || {}),
        };
        const boton = (o) => {
            const abierta = !o.clave || desbloqueado(u.nivelCuenta, o.clave);
            const texto = abierta ? aviso[o.id] || '' : textoCandado(o.clave);
            // Liga y copa de gamers solo urgen si hay jornada, copa nueva o premio listo
            const listo = o.id === 'gira' ? !!gira?.pendiente() : !['liga', 'copaGamers', 'guerraRecursos'].includes(o.id) || /lista|nueva|Premio|quitaron|cobrar/.test(aviso[o.id] || '');
            const punto = abierta && listo && URGENTE.has(o.id) && aviso[o.id] ? '<i class="gh-punto" aria-label="Pendiente"></i>' : '';
            // En el home, el dock marca «Equipo» como la sección en la que estás
            return `<button class="gh-op ${o.zona === 'tarjeta' ? 'gh-tarjeta' : `gh-en-${o.zona}`} ${o.grande ? 'grande' : ''} ${o.fuego ? 'fuego' : ''} ${abierta ? '' : 'cerrada'} ${o.id === 'equipo' ? 'actual' : ''}" data-gacha-seccion="${o.id}" ${abierta ? '' : 'disabled'} title="${esc(texto)}">
              <span class="gh-op-ico">${abierta ? o.objeto ? iconoObjeto(o.objeto, o.icono) : icono3d(o.icono) : icono3d('fa-lock')}${punto}</span>
              <span class="gh-op-texto"><b>${esc(o.nombre)}</b><small>${esc(texto)}</small></span></button>`;
        };
        morfar($('gacha-opciones'), OPCIONES.filter(o => o.zona === 'tarjeta').map(boton).join(''));
        morfar($('gacha-lado'), OPCIONES.filter(o => o.zona === 'lado').map(boton).join(''));
        morfar($('gacha-dock'), OPCIONES.filter(o => o.zona === 'dock').map(boton).join(''));
    }

    // ------------------------------------------------------------ Torre y reto diario (un solo partido)

    /** Rival de la torre: 6 del catálogo (los mismos para el mismo piso) en la categoría y nivel del piso. */
    function rivalTorre(piso) {
        const t = pisoTorre(piso);
        const rnd = azarDe(`torre-${piso}`);
        const mios = new Set(sesion.usuario.alineacion);
        const lista = [...sesion.catalogo].filter(j => !mios.has(j.id)).sort((a, b) => a.media - b.media);
        const desde = Math.floor(Math.min(0.8, (piso - 1) / 40) * lista.length);
        const franja = lista.slice(desde, Math.max(desde + POR_EQUIPO * 3, desde + POR_EQUIPO));
        const elegidos = [];
        while (elegidos.length < POR_EQUIPO && franja.length) elegidos.push(franja.splice(Math.floor(rnd() * franja.length), 1)[0]);
        const jugadores = ordenarConPortero(elegidos.map(b => jugadorParaPartido(b, { ...nuevoJugador(), categoria: t.categoria, nivel: t.nivel }, ctx.mediaDe, { nivelCuenta: sesion.usuario.nivelCuenta })));
        return { t, rival: { nombre: 'Guardianes de la torre', lema: `Categoría ${t.categoria}, nivel ${t.nivel}`, jugadores, media: mediaEquipo(jugadores) } };
    }

    function jugarTorre(piso) {
        sonar('boton');
        const { t, rival } = rivalTorre(piso);
        unPartido({
            rival, nivel: t.inteligencia, titulo: `Torre · piso ${piso}`,
            alTerminar: async ({ campeon: gano, abandono }) => {
                if (abandono) return secciones.abrir('torre');
                let u = sesion.usuario;
                const hoy = diaDe(Date.now());
                let texto = 'Perdiste: el piso te espera.';
                if (gano) {
                    const g = ganar(u, t.premio);
                    const torreHoy = (u.progreso.torreDia === hoy ? u.progreso.torreHoy || 0 : 0) + 1;
                    u = { ...g.usuario, progreso: { ...g.usuario.progreso, torrePiso: piso, torreDia: hoy, torreHoy, records: actualizarRecords(g.usuario.progreso.records, { torrePiso: piso }).records } };
                    texto = `¡Piso ${piso} superado! ${textoPremio(g.dado)}`;
                }
                await sesion.guardarLocal(u, { evento: gano });
                finUnico(gano ? '¡Piso superado!' : 'Piso perdido', texto, gano, 'torre');
            },
        });
    }

    /** Torre «seguir subiendo»: simula piso tras piso (como la historia ×15) hasta perder o acabar los de hoy. */
    let subiendoTorre = false;
    async function subirTorre() {
        if (subiendoTorre) return;
        subiendoTorre = true;
        sonar('boton');
        toast('<i class="fa-solid fa-forward-fast"></i> Subiendo la torre…');
        try {
            await new Promise(res => setTimeout(res, ESPERA_SIMULACION));
            await simulados(async (alPartido) => {
                const hoy = diaDe(Date.now()), lineas = [], total = {};
                let perdio = false;
                for (let vuelta = 0; vuelta < PISOS_POR_DIA_TORRE; vuelta++) {
                    let u = sesion.usuario;
                    const torreHoy = u.progreso.torreDia === hoy ? u.progreso.torreHoy || 0 : 0;
                    if (torreHoy >= PISOS_POR_DIA_TORRE) break;
                    const piso = (u.progreso.torrePiso || 0) + 1;
                    const { t, rival } = rivalTorre(piso);
                    const r = simularTurnos({ mios: equipoPartido(), rivales: rival.jugadores, formacion: u.formacion || '2-1-2', formacionRival: '2-1-2', semilla: (Date.now() >>> 0) ^ (piso * 7919),
                        energiaInicial: u.energiaInicial || 3, nivelCuenta: u.nivelCuenta, nivel: t.inteligencia });
                    const [gf, gc] = r.goles, gano = r.resultado.ganador === 0;
                    alPartido({ gano, nivel: t.inteligencia, golesFavor: gf, golesContra: gc, golesPor: r.golesPor, jugadas: r.gacha?.usadas?.[0] || 0 });
                    if (!gano) { lineas.push(`Piso ${piso}: ${gf}–${gc}, perdiste`); perdio = true; break; }
                    u = sesion.usuario;
                    const g = ganar(u, t.premio);
                    for (const [k, v] of Object.entries(g.dado)) if (typeof v === 'number') total[k] = (total[k] || 0) + v;
                    const rec = actualizarRecords(g.usuario.progreso.records, { torrePiso: piso }).records;
                    await sesion.guardarLocal({ ...g.usuario, progreso: { ...g.usuario.progreso, torrePiso: piso, torreDia: hoy, torreHoy: torreHoy + 1, records: rec } }, { evento: true });
                    lineas.push(`Piso ${piso}: ${gf}–${gc}`);
                }
                const subidos = lineas.length - (perdio ? 1 : 0);
                finUnico(subidos ? `¡Subiste ${subidos} ${subidos === 1 ? 'piso' : 'pisos'}!` : 'La torre aguantó', `${lineas.join(' · ')}. ${textoPremio(total)}`, subidos > 0, 'torre');
            });
        } finally { subiendoTorre = false; }
    }

    /** Reto diario (dojo): el equipo de un jugador estrella del día; ganar = 10 fragmentos de él (3 si pierdes). */
    function retoDelDia() {
        const dia = diaDe(Date.now());
        const rnd = azarDe(`reto-${dia}-${sesion.usuario.uid}`);
        const titulares = new Set(sesion.usuario.alineacion);
        const orden = [...sesion.catalogo].filter(j => !titulares.has(j.id)).sort((a, b) => b.media - a.media);
        const top = orden.slice(0, Math.max(POR_EQUIPO, Math.round(orden.length * 0.3)));
        // Con el equipo lleno, la estrella del reto es uno de tus suplentes: sus fragmentos sí te sirven
        const suplentes = plantillaLlena(sesion.usuario) ? repartibles(sesion.usuario, orden) : [];
        const posibles = suplentes.length ? suplentes : top;
        const estrella = posibles[Math.floor(rnd() * posibles.length)];
        const resto = orden.filter(j => j.id !== estrella.id);
        const i = Math.max(0, resto.findIndex(j => j.media <= estrella.media));
        const cerca = resto.slice(Math.max(0, i - 8), i + 8);
        const otros = [];
        while (otros.length < POR_EQUIPO - 1 && cerca.length) otros.push(cerca.splice(Math.floor(rnd() * cerca.length), 1)[0]);
        // Sus jugadores juegan con la categoría y el nivel promedio de tu equipo
        const u = sesion.usuario, mios = u.alineacion.map(id => u.jugadores[id]);
        const nivel = Math.max(1, Math.round(mios.reduce((s, j) => s + j.nivel, 0) / mios.length));
        const categoria = mios.map(j => j.categoria).sort((a, b) => 'C B A S SR SSR UR SP'.split(' ').indexOf(b) - 'C B A S SR SSR UR SP'.split(' ').indexOf(a))[0];
        const jugadores = ordenarConPortero([estrella, ...otros].map(b => jugadorParaPartido(b, { ...nuevoJugador(), categoria, nivel: Math.min(nivel, 20 + 10 * 'C B A S SR SSR UR SP'.split(' ').indexOf(categoria)) }, ctx.mediaDe, { nivelCuenta: u.nivelCuenta })));
        return { estrella: estrella.id, rival: { nombre: `Equipo de ${corto(estrella.nombre)}`, lema: 'Reto diario', jugadores, media: mediaEquipo(jugadores) } };
    }

    function jugarReto() {
        sonar('boton');
        const { estrella, rival } = retoDelDia();
        unPartido({
            rival, nivel: 3, titulo: 'Reto diario',
            alTerminar: async ({ campeon: gano, abandono }) => {
                // Abandonar también gasta el reto del día (sin premio), para no repetirlo hasta ganar
                const n = abandono ? 0 : gano ? 10 : 3;
                let u = darFragmentos(sesion.usuario, estrella, n);
                u = { ...u, progreso: { ...u.progreso, retoDia: diaDe(Date.now()) } };
                await sesion.guardarLocal(u, { evento: true });
                if (abandono) return secciones.abrir('reto');
                const nombre = sesion.porId().get(estrella)?.nombre || 'Jugador';
                finUnico(gano ? '¡Reto superado!' : 'Reto perdido', `+${n} fragmentos de ${nombre}.`, gano, 'reto');
            },
        });
    }

    /** Pantalla «VS»: tu equipo contra el rival, con la media de cada uno y su mejor jugador. */
    function presentarVs(mios, rival, titulo) {
        const m = sesion.porId();
        const mejor = (lista) => [...lista].sort((x, y) => (y.media || 0) - (x.media || 0))[0];
        const fig = (j) => { try { return j ? figuraJugador(m.get(j.id) || j) : ''; } catch { return ''; } };
        const media = (lista) => { try { return lista?.length > 1 ? mediaEquipo(lista) : Math.round(lista?.[0]?.media || 0); } catch { return 0; } };
        introVs({
            mio: { nombre: sesion.usuario?.nombre || 'Tu equipo', dato: `Media ${media(mios)}`, figura: fig(mejor(mios)) },
            suyo: { nombre: rival?.nombre || 'Rival', dato: `Media ${media(rival?.jugadores || [])}`, figura: fig(mejor(rival?.jugadores || [])) },
            titulo,
        });
    }

    function unPartido({ rival, nivel, titulo, alTerminar, equipo = null, opciones = null, directo = false }) {
        const u = sesion.usuario;
        const mia = copa = nuevaCopa();
        const listo = equipo || equipoConAyuda();
        if (!directo) presentarVs(listo, rival, titulo);
        ctx.empezarPartido({
            opciones, directo,
            equipo: listo, septimo: septimoJugador(listo), formacion: u.formacion, energiaInicial: u.energiaInicial || 3, nivelCuenta: u.nivelCuenta,
            rival, nivel, titulo,
            alFormacion: (f) => { sesion.guardarLocal({ ...sesion.usuario, formacion: f }); },
            alPartido,
            // (en el partido doble, alTerminar ya empezó el segundo: no se borra su cuenta)
            alTerminar: async (r) => { await alTerminar(r); if (copa === mia) { copa = null; sincronizar(); } },
        });
    }

    /** Duelo 1 vs 1 (fase 5): penales mano a mano, con premios de partido. */
    function duelo({ jugador, rival, titulo, alTerminar }) {
        const mia = copa = nuevaCopa();
        presentarVs([jugador], { nombre: rival.nombre, jugadores: [rival.jugador] }, titulo);
        ctx.empezarDuelo({
            jugador, rival, titulo, alPartido,
            alTerminar: async (r) => { await alTerminar(r); if (copa === mia) { copa = null; sincronizar(); } },
        });
    }

    function finUnico(titulo, texto, gano, volverA) {
        const c = copa || nuevaCopa();
        $('gacha-fin-titulo').textContent = titulo;
        $('gacha-fin-icono').className = `trofeo ${gano ? '' : 'eliminado'}`;
        $('gacha-fin-detalle').textContent = texto;
        $('gacha-fin-premios').innerHTML = lineasCopa(c);
        $('btn-gacha-otra').hidden = true;
        $('btn-gacha-fin-volver').hidden = false;
        $('btn-gacha-fin-volver').dataset.seccion = volverA;
        ir('gacha-fin');
        sonar(gano ? 'victoria' : 'boton');
        festejoFin(gano, gano ? estrellasDe({ gano, ...(c.ultimo || {}) }) : 0);
        numerosFlotantes(c);
    }

    /** Números que suben y se desvanecen sobre el resultado: XP, monedas y fichas ganadas. */
    function numerosFlotantes(c) {
        const caja = $('gacha-fin-premios');
        if (!caja || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const lista = [['fa-star', c.xpCuenta, 'XP'], ['fa-coins', c.monedas, ''], ['fa-ticket', c.fichas, '']].filter(([, v]) => v > 0);
        lista.forEach(([ico, v, suf], i) => {
            const el = document.createElement('span');
            el.className = 'ccg-flota';
            el.style.setProperty('--i', i);
            el.innerHTML = `<i class="fa-solid ${ico}"></i> +${fmt(v)}${suf ? ` ${suf}` : ''}`;
            caja.parentElement.appendChild(el);
            setTimeout(() => el.remove(), 2600);
        });
    }

    /** Fin del partido o de la Copa: estrellas que caen (partido único), confeti del uniforme y titulares festejando. */
    function festejoFin(gano, estrellas = null) {
        const el = $('gacha-fin-estrellas');
        if (el) { if (estrellas === null) { el.hidden = true; el.innerHTML = ''; } else estrellasCaen(el, estrellas, { sonar }); }
        confeti($('gacha-fin-confeti'), gano ? coloresConfeti(ctx.uniforme?.()) : []);
        const caja = $('gacha-fin-festejo');
        if (!caja) return;
        const u = sesion.usuario, m = sesion.porId();
        if (!gano || !u?.alineacion?.length) { caja.innerHTML = ''; return; }
        const tres = [...u.alineacion].map(id => ({ id, poder: poderJugador((m.get(id) || refuerzo(id)).media, u.jugadores[id]) }))
            .sort((a, b) => b.poder - a.poder).slice(0, 3);
        caja.innerHTML = tres.map((x, k) => `<span class="ccg-festeja" style="--k:${k}">${figuraJugador(m.get(x.id) || refuerzo(x.id), { dorsal: k + 7 })}</span>`).join('');
    }

    function textoPremio(dado) {
        return Object.entries(dado).map(([k, v]) => k === 'alma' ? v.map(a => `${ALMAS_LEYENDA[a]?.nombre || 'Alma'} ★1`).join(', ') : `+${fmt(v)} ${secciones.NOMBRE_RECURSO[k]?.[1] || k}`).join(' · ');
    }

    async function pintarNube() {
        if (!sesion?.usuario) return;
        const n = await sesion.estadoNube();
        const cuando = n.ultimaSync ? hace(n.ultimaSync) : 'todavía no';
        const texto = n.rechazo ? `<i class="fa-solid fa-triangle-exclamation"></i> La nube no aceptó tu progreso: ${esc(n.rechazo)}`
            : `<i class="fa-solid fa-cloud"></i> Guardado en la nube: ${cuando}${n.sinSubir ? ' · hay cambios por subir' : ''}`;
        $('gacha-nube').innerHTML = texto;
        $('gacha-nube-perfil').innerHTML = texto;
        const falta = faltaParaSync(n.ultimaSync, Date.now());
        $('btn-gacha-subir').disabled = falta > 0;
        $('gacha-subir-nota').textContent = falta > 0 ? `Podrás volver a subir en ${Math.ceil(falta / 60000)} min (máximo 1 vez cada 2 horas).` : '';
        $('btn-gacha-bajar').hidden = !n.rechazo;
    }

    function hace(ms) {
        const min = Math.round((Date.now() - ms) / 60000);
        if (min < 1) return 'hace un momento';
        if (min < 60) return `hace ${min} min`;
        const h = Math.round(min / 60);
        if (h < 24) return `hace ${h} h`;
        return new Date(ms).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
    }

    // ------------------------------------------------------------ Sincronizar

    async function sincronizar(manual = false) {
        if (!sesion?.usuario) return;
        const r = await sesion.sincronizar({ manual });
        if (r.resultado === 'conflicto') return preguntarConflicto(r.servidor);
        if (manual) {
            const textos = {
                subido: '<i class="fa-solid fa-cloud-arrow-up"></i> Guardado en la nube',
                nada: 'Ya estaba guardado', esperar: 'Se subirá en cuanto pasen las 2 horas',
                sinConexion: 'Sin conexión: se sube al volver a abrir', rechazado: 'La nube no aceptó tu progreso', error: 'No se pudo guardar; inténtalo más tarde',
            };
            toast(textos[r.resultado] || '');
        }
        pintarNube();
    }

    function preguntarConflicto(servidor) {
        const s = servidor?.datos || {};
        $('gacha-conflicto-detalle').textContent = `En la nube: nivel ${s.nivelCuenta || 1}, ${fmt(s.recursos?.monedas || 0)} monedas. En este teléfono: nivel ${sesion.usuario.nivelCuenta}, ${fmt(sesion.usuario.recursos.monedas)} monedas.`;
        $('modal-gacha-conflicto').hidden = false;
        const elegir = async (cual) => {
            $('modal-gacha-conflicto').hidden = true;
            await sesion.resolverConflicto(cual, servidor);
            sonar('boton');
            if (document.querySelector('#p-gacha-menu.activa')) pintarMenu();
            if (document.querySelector('#p-gacha-perfil.activa')) pintarPerfil();
            toast(cual === 'nube' ? 'Se cargó el progreso de la nube' : 'Te quedas con el de este teléfono; se sube en cuanto se pueda');
        };
        $('btn-gacha-usar-nube').onclick = () => elegir('nube');
        $('btn-gacha-usar-local').onclick = () => elegir('local');
    }

    // ------------------------------------------------------------ Perfil

    let llaveVisible = false;
    // Pestaña elegida de Perfil y ajustes y grupo del editor del avatar (estado de la interfaz, no del DOM)
    let pestanaPerfil = 'avatar', grupoAvatar = 'cara';
    function pintarPerfil() {
        const u = sesion.usuario;
        if (!u) return;
        $('input-gacha-nombre').value = u.nombre || '';
        llaveVisible = false;
        pintarPestanaPerfil();
        pintarAvatarPerfil();
        pintarLlave();
        pintarNube();
        pintarRecords(u);
    }
    function pintarPestanaPerfil() {
        document.querySelectorAll('[data-perfil-pestana]').forEach(b => { const on = b.dataset.perfilPestana === pestanaPerfil; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
        document.querySelectorAll('[data-perfil-panel]').forEach(p => { p.hidden = p.dataset.perfilPanel !== pestanaPerfil; });
    }

    // ------------------------------------------------------------ Avatar de la cuenta (apariencia.js)
    // Lo que no eliges sale de tu uid (personaje3d.configDesdeId): se lee para marcar la opción vigente
    let configDesdeId = null;
    import('../personaje3d.js').then(m => { configDesdeId = m.configDesdeId; if ($('p-gacha-perfil')?.classList.contains('activa')) pintarAvatarPerfil(); }).catch(() => {});
    const GRUPOS_AVATAR = [
        { id: 'cara', texto: 'Cara', icono: 'fa-face-smile', campos: ['piel', 'expresion', 'ojos', 'iris', 'ceja', 'nariz'] },
        { id: 'pelo', texto: 'Pelo', icono: 'fa-scissors', campos: ['peinado', 'pelo'] },
        { id: 'cuerpo', texto: 'Cuerpo', icono: 'fa-person', campos: ['cuerpo', 'estatura', 'botas', 'accesorios'] },
    ];
    /** Apariencia que se ve: la del uid con lo que elegiste encima. */
    function aparienciaVigente(u) {
        const deId = configDesdeId ? configDesdeId(u.uid || 'yo') : {};
        return { ...deId, ...(u.apariencia || {}) };
    }
    function pintarAvatarPerfil() {
        const u = sesion.usuario;
        if (!u) return;
        const a = avanceCuenta(u.xpCuenta);
        morfar($('gacha-perfil-figura'), figuraCuenta(u.uid, u.apariencia));
        morfar($('gacha-perfil-nivel'), `<span class="cc-nivel">Nv. ${a.nivel}</span><span class="cc-hero-avance"><i class="gacha-barra" style="--v:${Math.round(a.avance * 100)}%"></i></span>`);
        const ef = aparienciaVigente(u);
        const grupo = GRUPOS_AVATAR.find(g => g.id === grupoAvatar) || GRUPOS_AVATAR[0];
        const opcion = (k, v) => {
            const on = k === 'accesorios' ? (ef.accesorios || []).includes(v) : String(ef[k]) === String(v);
            const nombre = ETIQUETAS_APARIENCIA[v] || v;
            return String(v).startsWith('#')
                ? `<button class="cc-ap-color ${on ? 'on' : ''}" style="--c:${k === 'botas' ? colorBota(v) : v}" data-ap="${k}" data-valor="${v}" aria-pressed="${on}" aria-label="${esc(NOMBRES_APARIENCIA[k])} ${k === 'botas' ? colorBota(v) : v}"></button>`
                : `<button class="cc-ap-chip ${on ? 'on' : ''}" data-ap="${k}" data-valor="${v}" aria-pressed="${on}">${esc(nombre)}</button>`;
        };
        morfar($('gacha-perfil-avatar'), `
          <div class="cc-ap-barra">
            <div class="cc-ap-grupos" role="tablist">${GRUPOS_AVATAR.map(g => `<button class="cc-ap-grupo ${g.id === grupo.id ? 'on' : ''}" role="tab" aria-selected="${g.id === grupo.id}" data-ap-grupo="${g.id}"><i class="fa-solid ${g.icono}"></i> ${g.texto}</button>`).join('')}</div>
            <button class="cc-ap-accion" data-ap-accion="azar" title="Al azar" aria-label="Al azar"><i class="fa-solid fa-dice"></i></button>
            <button class="cc-ap-accion" data-ap-accion="original" title="Volver al original" aria-label="Volver al original" ${u.apariencia ? '' : 'disabled'}><i class="fa-solid fa-rotate-left"></i></button>
          </div>
          <div class="cc-ap-filas" data-clave="${grupo.id}">${grupo.campos.map(k => `<div class="cc-ap-fila"><small>${esc(NOMBRES_APARIENCIA[k])}</small><div class="cc-ap-opciones">${OPCIONES_APARIENCIA[k].map(v => opcion(k, v)).join('')}</div></div>`).join('')}</div>
          <p class="nota">Se guarda al tocar. Tu avatar sale en tu perfil, los rankings, la arena y tu club.</p>`);
    }
    async function guardarApariencia(nueva) {
        const u = sesion.usuario;
        await sesion.guardarLocal({ ...u, apariencia: limpiarApariencia(nueva) });
        pintarAvatarPerfil();
        pintarNube();
    }
    function tocarAvatar(e) {
        const u = sesion.usuario;
        if (!u) return;
        const g = e.target.closest('[data-ap-grupo]');
        if (g) { sonar('boton'); grupoAvatar = g.dataset.apGrupo; return pintarAvatarPerfil(); }
        const acc = e.target.closest('[data-ap-accion]');
        if (acc && !acc.disabled) {
            sonar('boton');
            if (acc.dataset.apAccion === 'azar') return guardarApariencia(aparienciaAlAzar());
            toast('Avatar original');
            return guardarApariencia(null);
        }
        const op = e.target.closest('[data-ap]');
        if (!op) return;
        sonar('boton');
        const k = op.dataset.ap, v = k === 'estatura' ? Number(op.dataset.valor) : op.dataset.valor;
        const actual = { ...(u.apariencia || {}) };
        if (k === 'accesorios') {
            const lista = aparienciaVigente(u).accesorios || [];
            actual.accesorios = alternarAccesorio(lista, v);
        } else actual[k] = v;
        guardarApariencia(actual);
    }
    /** Récords personales: los guardados y los que se leen en vivo (arena de hoy y conquistas de la guerra). */
    function pintarRecords(u) {
        const r = { ...(u.progreso?.records || {}) };
        const enVivo = actualizarRecords(r, {
            torrePiso: u.progreso?.torrePiso || 0,
            arenaPuesto: desbloqueado(u.nivelCuenta, 'arena') ? arenaDe(u, diaDe(Date.now()), sesion.perfiles).puesto : 0,
            conquistas: guerraRecursos?.totales?.()?.capturas || 0,
        }).records;
        const caja = $('gacha-perfil-records');
        if (!caja) return;
        caja.innerHTML = Object.entries(RECORDS).map(([k, d]) => `<span class="cc-record ${enVivo[k] ? '' : 'vacio'}"><i class="fa-solid ${d.icono}"></i><b>${enVivo[k] ? `${fmt(enVivo[k])}${d.sufijo || ''}` : '—'}</b><small>${esc(d.nombre)}</small></span>`).join('');
    }
    function pintarLlave() {
        const llave = sesion.usuario?.claveAcceso || '';
        $('gacha-perfil-llave').textContent = llaveVisible ? llave : '•••••' + '•••••';
        $('btn-gacha-ver-llave').innerHTML = llaveVisible ? '<i class="fa-solid fa-eye-slash"></i> Ocultar' : '<i class="fa-solid fa-eye"></i> Mostrar';
    }

    async function copiar(texto, estado) {
        try { await navigator.clipboard.writeText(texto); estado.textContent = 'Llave copiada. Guárdala en un lugar seguro.'; } catch { estado.textContent = `Anótala: ${texto}`; }
    }

    /** Diálogo de confirmación del gacha (sin confirm() del navegador). */
    function confirmar(titulo, texto, boton, botonNo = 'Cancelar') {
        return new Promise((resolver) => {
            $('gacha-confirmar-titulo').textContent = titulo;
            $('gacha-confirmar-texto').textContent = texto;
            $('btn-gacha-confirmar-si').textContent = boton;
            $('btn-gacha-confirmar-no').textContent = botonNo;
            $('modal-gacha-confirmar').hidden = false;
            const cerrar = (si) => { $('modal-gacha-confirmar').hidden = true; sonar('boton'); resolver(si); };
            $('btn-gacha-confirmar-si').onclick = () => cerrar(true);
            $('btn-gacha-confirmar-no').onclick = () => cerrar(false);
        });
    }

    // ------------------------------------------------------------ Copa

    // ------------------------------------------------------------ Energía de juego (energia.js)

    /** Píldora del home: energía, reloj del siguiente punto y + para comprar. */
    function pintarEnergia() {
        const u = sesion.usuario;
        if (!u) return;
        // La misma píldora de la barra superior global en el home y en la sección abierta (barra.js)
        pintarEnergiaEn($('gacha-energia-caja'), u);
        pintarEnergiaEn($('gacha-seccion-energia'), u);
        // Aviso (una vez por llenado) cuando la energía llega al máximo, para no desperdiciarla
        const lleno = energiaJuego(u, Date.now()).valor >= ENERGIA_JUEGO.maxima;
        if (lleno && energiaLlena === false) toast(`<i class="fa-solid fa-bolt"></i> ¡Energía llena (${ENERGIA_JUEGO.maxima}/${ENERGIA_JUEGO.maxima})! Úsala en la historia o la Copa.`);
        energiaLlena = lleno;
        $('gacha-energia-caja')?.classList.toggle('llena', lleno);
    }
    let energiaLlena = null;
    setInterval(() => { if ($('p-gacha-menu')?.classList.contains('activa') || $('p-gacha-seccion')?.classList.contains('activa')) pintarEnergia(); }, 1000);

    /** Compra +10 de energía por 100 diamantes (pregunta antes). Regresa true si compró. */
    async function ofrecerEnergia(titulo = 'Comprar energía', extra = '') {
        const { compra } = ENERGIA_JUEGO;
        const motivo = motivoCompraEnergia(sesion.usuario, Date.now());
        if (motivo) { toast(esc(motivo)); return false; }
        if (!(await confirmar(titulo, `${extra}+${compra.da} de energía por ${compra.diamantes} diamantes (tienes ${fmt(sesion.usuario.recursos.diamantes || 0)}).\nHoy puedes comprar ${ENERGIA_JUEGO.compraDia - energiaJuego(sesion.usuario, Date.now()).hoy * compra.da} más (máximo ${ENERGIA_JUEGO.compraDia} por día).`, 'Comprar', 'Ahora no'))) return false;
        await sesion.guardarLocal(comprarEnergia(sesion.usuario, Date.now()));
        toast(`<i class="fa-solid fa-bolt"></i> +${compra.da} de energía`);
        pintarEnergia();
        return true;
    }

    /** Gasta `n` de energía antes de un partido; si no alcanza, ofrece comprar. Regresa true si se pudo. */
    async function usarEnergia(n) {
        let motivo = motivoEnergia(sesion.usuario, n, Date.now());
        while (motivo) {
            if (!(await ofrecerEnergia('Falta energía', `${motivo}.\n\n`))) return false;
            motivo = motivoEnergia(sesion.usuario, n, Date.now());
        }
        await sesion.guardarLocal(gastarEnergia(sesion.usuario, n, Date.now()));
        pintarEnergia();
        return true;
    }

    /** Copa en curso guardada en el teléfono (para reanudarla si se cerró a la mitad). */
    const claveCopa = () => `copaGacha.copaEnCurso.${sesion.usuario?.uid}`;
    const copaGuardada = () => { try { const c0 = JSON.parse(localStorage.getItem(claveCopa())); return c0?.dia === diaDe(Date.now()) && c0.siguiente ? c0 : null; } catch { return null; } };
    const guardarCopa = (v) => { try { if (v) localStorage.setItem(claveCopa(), JSON.stringify(v)); else localStorage.removeItem(claveCopa()); } catch { /* sin espacio */ } };

    async function jugarCopa() {
        sonar('boton');
        const guardada = copaGuardada();
        let reanudar = null;
        if (guardada && await confirmar('Copa a la mitad', `Te quedaste en el partido ${guardada.siguiente} de 5 (ganaste ${guardada.partidos.filter(p => p.gano).length}). Reanudarla no gasta energía.`, 'Reanudar', 'Empezar otra')) reanudar = guardada;
        if (!reanudar && !(await usarEnergia(ENERGIA_JUEGO.costo.copa))) return;
        guardarCopa(null);
        const u = sesion.usuario;
        copa = nuevaCopa();
        if (reanudar) { copa.partidos = reanudar.partidos.length; copa.ganados = reanudar.partidos.filter(p => p.gano).length; }
        const listo = equipoConAyuda();
        ctx.empezarCopa({
            reanudar,
            alAvance: (v) => guardarCopa(v.siguiente ? { ...v, dia: diaDe(Date.now()) } : null),
            equipo: listo, septimo: septimoJugador(listo),
            formacion: u.formacion,
            energiaInicial: u.energiaInicial || 3,
            nivelCuenta: u.nivelCuenta,
            catalogo: sesion.catalogo,
            alFormacion: (f) => { sesion.guardarLocal({ ...sesion.usuario, formacion: f }); },
            alPartido,
            alTerminar,
        });
    }

    const nuevaCopa = () => ({ partidos: 0, ganados: 0, xpCuenta: 0, monedas: 0, fichas: 0, fragmentos: {}, subieron: new Map(), subioCuenta: false, tope: false });

    /**
     * Al terminar cada partido: XP, nivel, monedas y fragmentos; misiones del día y fichas del evento.
     * Todo se guarda en el teléfono. Regresa el HTML de los premios.
     */
    function alPartido({ gano, nivel, golesFavor, golesContra, golesPor, campeon, jugadas = 0, lesionados = [], copa: esCopa = false, pulso = null }) {
        const u = lesionados.length ? lesionar(sesion.usuario, lesionados, Date.now()) : sesion.usuario;
        // La Copa gasta 3 de energía y da el triple de recursos
        const mult = esCopa ? ENERGIA_JUEGO.premioCopa : 1;
        const premios = premiosPartido({ gano, nivel, golesFavor, golesPor, equipoIds: u.alineacion, campeon, nivelCuenta: u.nivelCuenta, multiplicador: mult });
        const r = aplicarPremios(u, premios, Date.now());
        let n = avanzarMisiones(r.usuario, { jugar3: 1, ganar2: gano ? 1 : 0, goles5: golesFavor || 0, jugadas10: jugadas });
        // Cuenta de por vida, misiones de la semana y puntos del pase (temporada.js)
        const puntosAntes = avancePase(n, Date.now()).puntos;
        n = registrarAvance(n, {
            partidos: 1, victorias: gano ? 1 : 0, goles: golesFavor || 0, jugadas, cero: gano && !golesContra ? 1 : 0,
            perfectos: pulso?.perfectos || 0, adivinadas: pulso?.adivinadas || 0, lecturas: pulso?.lecturas || 0,
        }, Date.now(), diaDe(Date.now()));
        const pase = avancePase(n, Date.now());
        // Fichas del evento de la semana (se reinician al cambiar de evento)
        let fichas = 0;
        if (desbloqueado(n.nivelCuenta, 'eventos')) {
            const e = eventoDe(Date.now());
            const base = n.progreso?.evento === e.clave ? n.recursos.fichasEvento || 0 : 0;
            fichas = fichasPartido(e, { gano, golesFavor, golesContra, jugadas }) * mult;
            n = { ...n, recursos: { ...n.recursos, fichasEvento: base + fichas }, progreso: { ...n.progreso, evento: e.clave } };
        }
        sesion.guardarLocal(n, { evento: campeon });
        copa.partidos++; if (gano) copa.ganados++;
        copa.ultimo = { gano, golesFavor: golesFavor || 0, golesContra: golesContra || 0, pulso };
        copa.xpCuenta += r.real.xpCuenta; copa.monedas += r.real.monedas; copa.fichas += fichas;
        for (const [id, f] of Object.entries(premios.fragmentos || {})) copa.fragmentos[id] = (copa.fragmentos[id] || 0) + f;
        copa.subioCuenta ||= r.subioCuenta; copa.tope ||= r.tope;
        for (const s of r.subieron) copa.subieron.set(s.id, { de: copa.subieron.get(s.id)?.de ?? s.de, a: s.a });
        if (r.subioCuenta) setTimeout(() => toast(`<i class="fa-solid fa-arrow-up"></i> ¡Subiste a nivel <b>${r.usuario.nivelCuenta}</b> de cuenta!`), 1200);
        if (lesionados.length) copa.lesionados = [...new Set([...(copa.lesionados || []), ...lesionados])];
        return htmlPremios(r.real, r.subieron, r.tope, premios.fragmentos, fichas) + lineaPase(pase, pase.puntos - puntosAntes) + lineasLesion(lesionados);
    }
    /** Avance del pase de temporada en el resultado del partido. */
    const lineaPase = (a, mas) => `<div class="cc-pase-mini"><span><i class="fa-solid fa-ticket"></i> Pase nivel ${a.nivel}${mas ? ` · +${mas}` : ''}</span><i class="cc-progreso premio" style="--v:${Math.round(a.avance * 100)}%"></i>${a.porCobrar ? `<b>${a.porCobrar} por cobrar</b>` : ''}</div>`;
    const lineasLesion = (ids) => ids.map(id => `<li class="gacha-lesion"><span><i class="fa-solid fa-kit-medical"></i> ${esc(nombreDe(id))} lesionado</span><b>${LESION.horas} h</b></li>`).join('');

    const nombreDe = (id) => sesion.porId().get(id)?.nombre || 'Jugador';
    function htmlPremios(real, subieron, tope, fragmentos = {}, fichas = 0) {
        const lineas = [
            `<li><span><i class="fa-solid fa-star"></i> XP de cuenta</span><b>+${fmt(real.xpCuenta)}</b></li>`,
            `<li><span><i class="fa-solid fa-coins"></i> Monedas</span><b>+${fmt(real.monedas)}</b></li>`,
            ...Object.entries(fragmentos).map(([id, f]) => `<li><span><i class="fa-solid fa-puzzle-piece"></i> Fragmentos de ${esc(nombreDe(id))}</span><b>+${f}</b></li>`),
            ...(fichas ? [`<li><span><i class="fa-solid fa-ticket"></i> Fichas del evento</span><b>+${fmt(fichas)}</b></li>`] : []),
            ...subieron.map(s => `<li><span><i class="fa-solid fa-arrow-up"></i> ${esc(nombreDe(s.id))}</span><b>Nv ${s.de} → ${s.a}</b></li>`),
        ];
        return `<h3>Juego gacha</h3><ul class="desglose">${lineas.join('')}</ul>${tope ? '<p class="nota">Llegaste al tope de hoy: mañana sigues sumando.</p>' : ''}`;
    }

    function lineasCopa(c) {
        return [
            `<li><span><i class="fa-solid fa-star"></i> XP de cuenta</span><b>+${fmt(c.xpCuenta)}</b></li>`,
            `<li><span><i class="fa-solid fa-coins"></i> Monedas</span><b>+${fmt(c.monedas)}</b></li>`,
            ...Object.entries(c.fragmentos || {}).map(([id, f]) => `<li><span><i class="fa-solid fa-puzzle-piece"></i> Fragmentos de ${esc(nombreDe(id))}</span><b>+${f}</b></li>`),
            ...(c.fichas ? [`<li><span><i class="fa-solid fa-ticket"></i> Fichas del evento</span><b>+${fmt(c.fichas)}</b></li>`] : []),
            ...[...c.subieron].map(([id, s]) => `<li><span><i class="fa-solid fa-arrow-up"></i> ${esc(nombreDe(id))}</span><b>Nv ${s.de} → ${s.a}</b></li>`),
        ].join('');
    }

    function alTerminar({ campeon, abandono }) {
        const c = copa || nuevaCopa();
        copa = null;
        // Abandonar a propósito o terminar borra la copa guardada (cerrar la página no: así se puede reanudar)
        guardarCopa(null);
        $('gacha-fin-titulo').textContent = campeon ? '¡Campeón de la Copa!' : abandono ? 'Copa abandonada' : 'Fin de la Copa';
        $('gacha-fin-icono').className = `trofeo ${campeon ? '' : 'eliminado'}`;
        $('gacha-fin-detalle').textContent = `Ganaste ${c.ganados} de ${c.partidos} ${c.partidos === 1 ? 'partido' : 'partidos'}.`;
        $('gacha-fin-premios').innerHTML = lineasCopa(c);
        $('btn-gacha-otra').hidden = false;
        $('btn-gacha-fin-volver').hidden = true;
        ir('gacha-fin');
        sonar(campeon ? 'victoria' : 'boton');
        festejoFin(!!campeon, null);
        sincronizar();
    }

    // ------------------------------------------------------------ Eventos

    function conectar() {
        // Paralaje y brillo holográfico (puntero o inclinación) y vibración ligera al tocar
        activarMovimiento();
        activarToques();
        $('btn-entrar-gacha').addEventListener('click', () => abrir());
        $('btn-gacha-desde-inicio').addEventListener('click', () => abrir());
        $('btn-gacha-si').addEventListener('click', () => {
            sonar('boton');
            $('gacha-pregunta').hidden = true;
            $('form-gacha-llave').hidden = false;
            $('gacha-llave-estado').textContent = '';
            $('input-gacha-llave').focus();
        });
        $('btn-gacha-no').addEventListener('click', crearCuenta);
        $('input-gacha-llave').addEventListener('input', (e) => { e.target.value = limpiarLlave(e.target.value).slice(0, 10); });
        $('form-gacha-llave').addEventListener('submit', entrarConLlave);
        $('btn-gacha-copiar-nueva').addEventListener('click', () => { sonar('boton'); copiar($('gacha-nueva-llave').textContent, $('gacha-nueva-estado')); });
        $('btn-gacha-guardada').addEventListener('click', () => { sonar('boton'); eleccion.ids = []; eleccion.portero = null; ir('gacha-elegir'); });
        $('gacha-lista').addEventListener('click', (e) => {
            const c = e.target.closest('[data-gacha-id]');
            if (!c) return;
            const id = c.dataset.gachaId, ya = eleccion.ids.includes(id);
            if (!ya && eleccion.ids.length >= POR_EQUIPO) return;
            sonar('boton');
            eleccion.ids = ya ? eleccion.ids.filter(x => x !== id) : [...eleccion.ids, id];
        });
        $('gacha-elegidos').addEventListener('click', (e) => {
            const b = e.target.closest('[data-gacha-portero]');
            if (!b) return;
            eleccion.portero = b.dataset.gachaPortero;
            sonar('boton');
        });
        $('gacha-buscar').addEventListener('input', (e) => { eleccion.busqueda = e.target.value; });
        $('btn-gacha-confirmar').addEventListener('click', confirmarEquipo);
        $('btn-gacha-copa').addEventListener('click', jugarCopa);
        $('gacha-energia-caja').addEventListener('click', () => { sonar('boton'); ofrecerEnergia(); });
        // Un solo escucha para todo el home: opciones (tarjetas, lado y dock) y fichas del escenario
        $('p-gacha-menu').addEventListener('click', (e) => {
            if (e.target.closest('#gacha-hoy-btn')) { sonar('boton'); return abrirHoy($('gacha-resumen').hidden); }
            // Tocar fuera del panel o una de sus opciones lo cierra
            if (!e.target.closest('#gacha-resumen') || e.target.closest('button')) abrirHoy(false);
            const acc = e.target.closest('[data-gacha-accion]');
            if (acc?.dataset.gachaAccion === 'copa') return jugarCopa();
            if (acc?.dataset.gachaAccion === 'sobre-gratis') { sonar('boton'); secciones.abrir('sobres'); return secciones.abrirSobre('gratis'); }
            const op = e.target.closest('[data-gacha-seccion]');
            if (op && !op.disabled) { sonar('boton'); return secciones.abrir(op.dataset.gachaSeccion); }
            const f = e.target.closest('[data-gacha-ver]');
            if (f) { sonar('boton'); secciones.abrir('jugador', f.dataset.gachaVer); }
        });
        $('btn-gacha-fin-volver').addEventListener('click', (e) => { sonar('boton'); secciones.abrir(e.currentTarget.dataset.seccion || 'torre'); });
        $('btn-gacha-otra').addEventListener('click', jugarCopa);
        $('input-gacha-nombre').addEventListener('change', (e) => {
            const nombre = String(e.target.value || '').replace(/[<>&"'`]/g, '').trim().slice(0, 20);
            e.target.value = nombre;
            sesion.guardarLocal({ ...sesion.usuario, nombre }).then(pintarNube);
            toast('Nombre guardado');
        });
        $('gacha-perfil-avatar').addEventListener('click', tocarAvatar);
        $('gacha-perfil-pestanas').addEventListener('click', (e) => {
            const b = e.target.closest('[data-perfil-pestana]');
            if (!b) return;
            sonar('boton');
            pestanaPerfil = b.dataset.perfilPestana;
            pintarPestanaPerfil();
        });
        $('btn-gacha-ver-llave').addEventListener('click', () => { sonar('boton'); llaveVisible = !llaveVisible; pintarLlave(); });
        $('btn-gacha-copiar-llave').addEventListener('click', () => { sonar('boton'); copiar(sesion.usuario?.claveAcceso || '', $('gacha-perfil-estado')); });
        $('btn-gacha-subir').addEventListener('click', () => { sonar('boton'); sincronizar(true); });
        $('btn-gacha-bajar').addEventListener('click', async () => {
            if (!(await confirmar('Usar lo de la nube', 'Se reemplaza lo de este teléfono con lo último que se guardó en la nube.', 'Usar lo de la nube'))) return;
            const r = await sesion.bajarDeNube();
            toast(r.ok ? 'Se cargó el progreso de la nube' : esc(mensajeError(r)));
            pintarPerfil();
        });
        $('btn-gacha-nueva-llave').addEventListener('click', async () => {
            if (!(await confirmar('Generar nueva llave', 'Tu llave actual deja de servir. En tus otros teléfonos tendrás que teclear la nueva.', 'Generar'))) return;
            const r = await sesion.cambiarLlave();
            if (!r.ok) { $('gacha-perfil-estado').textContent = mensajeError(r); return; }
            llaveVisible = true;
            pintarLlave();
            $('gacha-perfil-estado').textContent = 'Llave nueva lista. Guárdala en un lugar seguro.';
        });
        $('btn-gacha-salir').addEventListener('click', async () => {
            await sincronizar();
            const n = await sesion.estadoNube();
            const texto = n.sinSubir
                ? `Tienes progreso que todavía no está en la nube (se sube máximo cada 2 horas${n.ultimaSync ? `; podrás en ${Math.max(1, Math.ceil(faltaParaSync(n.ultimaSync, Date.now()) / 60000))} min` : ''}). Si sales ahora, ese progreso se pierde.`
                : 'Tu progreso queda en la nube. Para volver necesitas tu llave: revisa que la tengas guardada.';
            if (!(await confirmar('Salir en este teléfono', texto, n.sinSubir ? 'Salir y perderlo' : 'Salir'))) return;
            await sesion.salir();
            ir('entrada');
        });
        document.addEventListener('visibilitychange', () => { if (!document.hidden && sesion?.usuario && !copa) sincronizar(); });
    }

    /** Fragmentos de la tienda: de tu equipo, del catálogo, de un jugador estrella o del jugador del evento. */
    function elegirFragmento(de) {
        const u = sesion.usuario;
        const azar = (lista) => lista[Math.floor(Math.random() * lista.length)];
        const cat = repartibles(u, sesion.catalogo);   // con el equipo lleno, solo de los que ya tienes
        if (de === 'equipo') return azar(Object.keys(u.jugadores));
        if (de === 'evento') return jugadorDelEvento(sesion.catalogo, Date.now(), sesion.mvps);
        if (de === 'top') return azar([...cat].sort((a, b) => b.media - a.media).slice(0, Math.max(1, Math.round(cat.length * 0.1)))).id;
        return azar(cat).id;
    }

    const secciones = disponible ? crearSecciones({
        $, esc, fmt, ir, sonar, toast, sesion, mediaDe: ctx.mediaDe, refuerzo, equipoPartido, jugarTorre, jugarReto, retoDelDia,
        elegirFragmento, confirmar, irVestidor: ctx.irVestidor, ofrecerEnergia: () => ofrecerEnergia(), subirTorre,
    }) : null;
    const social = disponible ? crearSocial({
        $, esc, fmt, sonar, toast, sesion, secciones, mediaDe: ctx.mediaDe, refuerzo, equipoPartido, unPartido, finUnico, confirmar,
        duelo, resultadoUltimo: () => copa?.ultimo || null, simulados,
    }) : null;
    // Guerra de recursos entre clubes y competencias simuladas entre gamers (liga, copa de gamers y rey)
    const guerraRecursos = disponible ? crearGuerraRecursos({ esc, fmt, sonar, toast, sesion, secciones }) : null;
    const competencias = disponible ? crearCompetencias({
        esc, fmt, sonar, toast, sesion, secciones, mediaDe: ctx.mediaDe, refuerzo, equipoPartido, finUnico, simulados, equipoDePerfil: social.equipoDePerfil,
    }) : null;
    // Subasta del evento MVP: recuadro en el home y sección «subasta» (subastaPantallas.js)
    const subasta = disponible ? crearSubasta({ $, esc, fmt, sonar, toast, sesion, secciones, confirmar, refuerzo }) : null;
    // Iconos dibujados (diamante, moneda y energía) en la barra del menú
    if (disponible) document.querySelectorAll('.ccg-ico-lugar').forEach(e => { e.outerHTML = ICONOS[e.dataset.icono] || ''; });
    /** Partidos simulados seguidos (historia ×3 y ×15): `fn(alPartido)` da los premios de cada uno como si se jugara. */
    async function simulados(fn) {
        const mia = copa = nuevaCopa();
        try { await fn(alPartido); } finally { if (copa === mia) { copa = null; sincronizar(); } }
    }
    if (disponible) crearHistoria({ esc, fmt, sonar, sesion, secciones, mediaDe: ctx.mediaDe, unPartido, finUnico, textoPremio, resultadoUltimo: () => copa?.ultimo || null, usarEnergia, equipoPartido, simulados });
    // Gira de leyendas (giraPantallas.js): el modo que cambia cada vez
    const gira = disponible ? crearGira({ esc, fmt, sonar, sesion, secciones, mediaDe: ctx.mediaDe, unPartido, usarEnergia, confirmar, resultadoUltimo: () => copa?.ultimo || null, equipoPartido, textoPremio }) : null;

    if (disponible) conectar();
    // En localhost: la sesión y las secciones del gacha para revisar pantallas desde la consola (no guarda nada por sí solo)
    if (disponible && ['localhost', '127.0.0.1'].includes(location.hostname)) window.copaGacha = { sesion, secciones, social, subasta, guerraRecursos, competencias };

    return {
        disponible,
        /** Abre el gacha (con `destino`, al recargar la página vuelve a donde estaba). */
        abrir: (destino) => (disponible ? abrir(destino) : null),
        /** Sección abierta `{ tipo, arg }` (para volver a ella al recargar). */
        seccionActual: () => (secciones?.actual?.tipo ? secciones.actual : null),
        /** Pinta la pantalla del gacha al entrar (lo llama ir() de juego.js). */
        alEntrar(pantalla) {
            if (pantalla === 'gacha-elegir') pintarElegir();
            if (pantalla === 'gacha-menu') pintarMenu();
            if (pantalla === 'gacha-perfil') pintarPerfil();
            if (pantalla === 'gacha-seccion') secciones.pintar();
        },
    };
}
