// Juego gacha: pantallas (entrada, llave, cuenta nueva, equipo inicial, menú, perfil y fin de la Copa) y
// su flujo (pestaña «Inicio y acceso» del Excel). El partido es el de la Copa de siempre: juego.js lo
// corre con `empezarCopa` y avisa al terminar cada partido y la Copa. Nada de aquí escribe en Firestore.
import { urlApi } from './config.js';
import { crearSesion } from './sesion.js';
import { mensajeError } from './servidor.js';
import {
    ponerEquipoInicial, jugadorParaPartido, poderJugador, premiosPartido, aplicarPremios, avanceCuenta, xpParaSubir,
    nivelMaximoDe, limpiarLlave, llaveValida, faltaParaSync, POR_EQUIPO,
} from './reglas.js';
import { armarCatalogo, mejorPortero, ESTILOS, TALENTOS } from './catalogo.js';

/**
 * `ctx`: { $, esc, fmt, ir, sonar, toast, corto, mediaDe, base: () => { jugadores, crudos } (lo que el juego
 * ya leyó), empezarCopa({ equipo, formacion, catalogo, alPartido, alTerminar, alFormacion }) }.
 */
export function crearGacha(ctx) {
    const { $, esc, fmt, ir, sonar, toast, corto } = ctx;
    const url = urlApi();
    const disponible = !!url;
    const sesion = disponible ? crearSesion(url) : null;
    const eleccion = { ids: [], portero: null, busqueda: '' };
    let copa = null;   // lo ganado en la Copa en curso: { partidos, xpCuenta, monedas, subieron }

    // ------------------------------------------------------------ Abrir

    /** «Juego gacha»: al menú si ya hay cuenta en el teléfono; si no, la pregunta de la llave. */
    async function abrir() {
        sonar('boton');
        const u = await sesion.cargar();
        if (!u) return irLlave();
        if (!sesion.catalogo.length && !copiarCatalogo()) return irLlave('Espera a que carguen los jugadores y vuelve a intentar.');
        if (!u.jugadoresIniciales?.length) return ir('gacha-elegir');
        ir('gacha-menu');
        sincronizar();
    }

    function irLlave(aviso = '') {
        $('gacha-pregunta').hidden = false;
        $('form-gacha-llave').hidden = true;
        $('gacha-llave-estado').textContent = aviso;
        ir('gacha-llave');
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
        if (!copiarCatalogo()) { $('gacha-llave-estado').textContent = 'Espera a que carguen los jugadores y vuelve a intentar.'; return; }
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
        if (!sesion.catalogo.length) copiarCatalogo();
        $('gacha-llave-estado').textContent = '';
        $('input-gacha-llave').value = '';
        toast('<i class="fa-solid fa-cloud-arrow-down"></i> Se cargó tu progreso');
        ir(sesion.usuario.jugadoresIniciales?.length ? 'gacha-menu' : 'gacha-elegir');
    }

    // ------------------------------------------------------------ Equipo inicial

    const ETIQ = [['ataque', 'ATQ'], ['defensaTotal', 'DEF'], ['velocidad', 'VEL'], ['estamina', 'EST'], ['porteria', 'POR']];
    const color = (v) => (v >= 80 ? '#22c55e' : v >= 65 ? '#a3e635' : v >= 50 ? '#facc15' : '#f97316');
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

    function pintarElegir() {
        const q = normal(eleccion.busqueda);
        const lista = [...sesion.catalogo].filter(j => !q || normal(j.nombre).includes(q)).sort((a, b) => b.media - a.media).slice(0, 120);
        $('gacha-lista').innerHTML = lista.map(j => cartaCatalogo(j)).join('') || '<p class="vacio">Ningún jugador con ese nombre.</p>';
        pintarElegidos();
    }

    function pintarElegidos() {
        const m = sesion.porId();
        const elegidos = eleccion.ids.map(id => m.get(id)).filter(Boolean);
        if (!eleccion.ids.includes(eleccion.portero)) eleccion.portero = elegidos.length ? mejorPortero(elegidos).id : null;
        $('gacha-contador').textContent = `${elegidos.length} de ${POR_EQUIPO}`;
        $('gacha-elegidos').innerHTML = elegidos.length
            ? elegidos.map(j => `<span class="elegido ${j.id === eleccion.portero ? 'es-portero' : ''}">${esc(corto(j.nombre))}
                <button class="portero" data-gacha-portero="${esc(j.id)}" aria-label="Poner de portero a ${esc(j.nombre)}" title="Portero"><i class="fa-solid fa-hand"></i></button></span>`).join('')
            : '<p class="nota">Toca las cartas para armar tu equipo. Solo se elige una vez.</p>';
        $('btn-gacha-confirmar').disabled = elegidos.length !== POR_EQUIPO;
    }

    async function confirmarEquipo() {
        sonar('boton');
        const ids = [eleccion.portero, ...eleccion.ids.filter(id => id !== eleccion.portero)];
        let u;
        try { u = ponerEquipoInicial(sesion.usuario, ids); } catch (e) { toast(esc(e.message)); return; }
        $('btn-gacha-confirmar').disabled = true;
        await sesion.guardarLocal(u, { evento: true });
        eleccion.ids = []; eleccion.portero = null;
        ir('gacha-menu');
        sincronizar();
    }

    // ------------------------------------------------------------ Menú

    function equipoPartido() {
        const u = sesion.usuario, m = sesion.porId();
        return u.alineacion.map(id => {
            const base = m.get(id) || refuerzo(id);
            return jugadorParaPartido(base, u.jugadores[id], ctx.mediaDe);
        });
    }
    /** Si un jugador ya no está en el catálogo (lo quitaron de la cancha), juega con estadísticas parejas. */
    function refuerzo(id) {
        const s = { tiro: 45, velocidad: 45, pase: 45, defensa: 45, control: 45, porteria: 45 };
        return { id, nombre: 'Jugador', ...s, media: ctx.mediaDe(s), poder: 'fuego', poderDef: 'guante', super: 'turbo', registros: {} };
    }

    function pintarMenu() {
        const u = sesion.usuario;
        if (!u) return;
        const a = avanceCuenta(u.xpCuenta);
        $('gacha-nivel').textContent = `Nivel ${a.nivel}`;
        $('gacha-xp').style.setProperty('--v', `${Math.round(a.avance * 100)}%`);
        $('gacha-xp-texto').textContent = a.siguiente ? `${fmt(a.faltan)} XP para el nivel ${a.siguiente}` : 'Nivel máximo';
        $('gacha-monedas').textContent = fmt(u.recursos.monedas);
        $('gacha-nombre').textContent = u.nombre || 'Sin nombre';
        const m = sesion.porId();
        let poder = 0;
        $('gacha-equipo').innerHTML = u.alineacion.map((id, i) => {
            const j = u.jugadores[id], b = m.get(id) || refuerzo(id);
            const p = poderJugador(b.media, j);
            poder += p;
            const tope = j.nivel >= nivelMaximoDe(j.categoria);
            const avance = tope ? 100 : Math.round(j.xp / xpParaSubir(j.nivel) * 100);
            return `<li class="gacha-jugador">
              <span class="gacha-cat cat-${esc(j.categoria)}">${esc(j.categoria)}</span>
              <div><b>${i === 0 ? '<i class="fa-solid fa-hand"></i> ' : ''}${esc(b.nombre)}</b>
                <small>Nv ${j.nivel}${tope ? ' (tope)' : ''} · ${'★'.repeat(j.estrellas)} · ${esc(ESTILOS[b.estilo]?.nombre || '')}</small>
                <i class="gacha-barra" style="--v:${avance}%"></i></div>
              <strong>${fmt(p)}</strong></li>`;
        }).join('');
        $('gacha-poder').textContent = fmt(poder);
        pintarNube();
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
    function pintarPerfil() {
        const u = sesion.usuario;
        if (!u) return;
        $('input-gacha-nombre').value = u.nombre || '';
        llaveVisible = false;
        pintarLlave();
        pintarNube();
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
    function confirmar(titulo, texto, boton) {
        return new Promise((resolver) => {
            $('gacha-confirmar-titulo').textContent = titulo;
            $('gacha-confirmar-texto').textContent = texto;
            $('btn-gacha-confirmar-si').textContent = boton;
            $('modal-gacha-confirmar').hidden = false;
            const cerrar = (si) => { $('modal-gacha-confirmar').hidden = true; sonar('boton'); resolver(si); };
            $('btn-gacha-confirmar-si').onclick = () => cerrar(true);
            $('btn-gacha-confirmar-no').onclick = () => cerrar(false);
        });
    }

    // ------------------------------------------------------------ Copa

    function jugarCopa() {
        sonar('boton');
        const u = sesion.usuario;
        copa = { partidos: 0, ganados: 0, xpCuenta: 0, monedas: 0, subieron: new Map(), subioCuenta: false, tope: false };
        ctx.empezarCopa({
            equipo: equipoPartido(),
            formacion: u.formacion,
            energiaInicial: u.energiaInicial || 3,
            catalogo: sesion.catalogo,
            alFormacion: (f) => { sesion.guardarLocal({ ...sesion.usuario, formacion: f }); },
            alPartido,
            alTerminar,
        });
    }

    /** Al terminar cada partido: XP, nivel y monedas se guardan en el teléfono. Regresa el HTML de los premios. */
    function alPartido({ gano, nivel, golesFavor, golesPor, campeon }) {
        const u = sesion.usuario;
        const premios = premiosPartido({ gano, nivel, golesFavor, golesPor, equipoIds: u.alineacion, campeon });
        const r = aplicarPremios(u, premios, Date.now());
        sesion.guardarLocal(r.usuario, { evento: campeon });
        copa.partidos++; if (gano) copa.ganados++;
        copa.xpCuenta += r.real.xpCuenta; copa.monedas += r.real.monedas;
        copa.subioCuenta ||= r.subioCuenta; copa.tope ||= r.tope;
        for (const s of r.subieron) copa.subieron.set(s.id, { de: copa.subieron.get(s.id)?.de ?? s.de, a: s.a });
        if (r.subioCuenta) setTimeout(() => toast(`<i class="fa-solid fa-arrow-up"></i> ¡Subiste a nivel <b>${r.usuario.nivelCuenta}</b> de cuenta!`), 1200);
        return htmlPremios(r.real, r.subieron, r.tope);
    }

    function htmlPremios(real, subieron, tope) {
        const m = sesion.porId();
        const lineas = [
            `<li><span><i class="fa-solid fa-star"></i> XP de cuenta</span><b>+${fmt(real.xpCuenta)}</b></li>`,
            `<li><span><i class="fa-solid fa-coins"></i> Monedas</span><b>+${fmt(real.monedas)}</b></li>`,
            ...subieron.map(s => `<li><span><i class="fa-solid fa-arrow-up"></i> ${esc(m.get(s.id)?.nombre || 'Jugador')}</span><b>Nv ${s.de} → ${s.a}</b></li>`),
        ];
        return `<h3>Juego gacha</h3><ul class="desglose">${lineas.join('')}</ul>${tope ? '<p class="nota">Llegaste al tope de hoy: mañana sigues sumando.</p>' : ''}`;
    }

    function alTerminar({ campeon, abandono }) {
        const c = copa || { partidos: 0, ganados: 0, xpCuenta: 0, monedas: 0, subieron: new Map() };
        copa = null;
        $('gacha-fin-titulo').textContent = campeon ? '¡Campeón de la Copa!' : abandono ? 'Copa abandonada' : 'Fin de la Copa';
        $('gacha-fin-icono').className = `trofeo ${campeon ? '' : 'eliminado'}`;
        $('gacha-fin-detalle').textContent = `Ganaste ${c.ganados} de ${c.partidos} ${c.partidos === 1 ? 'partido' : 'partidos'}.`;
        const m = sesion.porId();
        $('gacha-fin-premios').innerHTML = [
            `<li><span><i class="fa-solid fa-star"></i> XP de cuenta</span><b>+${fmt(c.xpCuenta)}</b></li>`,
            `<li><span><i class="fa-solid fa-coins"></i> Monedas</span><b>+${fmt(c.monedas)}</b></li>`,
            ...[...c.subieron].map(([id, s]) => `<li><span><i class="fa-solid fa-arrow-up"></i> ${esc(m.get(id)?.nombre || 'Jugador')}</span><b>Nv ${s.de} → ${s.a}</b></li>`),
        ].join('');
        ir('gacha-fin');
        sonar(campeon ? 'victoria' : 'boton');
        sincronizar();
    }

    // ------------------------------------------------------------ Eventos

    function conectar() {
        $('btn-entrar-gacha').addEventListener('click', abrir);
        $('btn-gacha-desde-inicio').addEventListener('click', abrir);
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
            const id = c.dataset.gachaId, i = eleccion.ids.indexOf(id);
            if (i >= 0) eleccion.ids.splice(i, 1);
            else if (eleccion.ids.length < POR_EQUIPO) eleccion.ids.push(id);
            else return;
            sonar('boton');
            c.classList.toggle('elegida', i < 0);
            c.setAttribute('aria-pressed', String(i < 0));
            pintarElegidos();
        });
        $('gacha-elegidos').addEventListener('click', (e) => {
            const b = e.target.closest('[data-gacha-portero]');
            if (!b) return;
            eleccion.portero = b.dataset.gachaPortero;
            sonar('boton');
            pintarElegidos();
        });
        $('gacha-buscar').addEventListener('input', (e) => { eleccion.busqueda = e.target.value; pintarElegir(); });
        $('btn-gacha-confirmar').addEventListener('click', confirmarEquipo);
        $('btn-gacha-copa').addEventListener('click', jugarCopa);
        $('btn-gacha-otra').addEventListener('click', jugarCopa);
        $('input-gacha-nombre').addEventListener('change', (e) => {
            const nombre = String(e.target.value || '').replace(/[<>&"'`]/g, '').trim().slice(0, 20);
            e.target.value = nombre;
            sesion.guardarLocal({ ...sesion.usuario, nombre }).then(pintarNube);
            toast('Nombre guardado');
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

    if (disponible) conectar();

    return {
        disponible,
        /** Pinta la pantalla del gacha al entrar (lo llama ir() de juego.js). */
        alEntrar(pantalla) {
            if (pantalla === 'gacha-elegir') pintarElegir();
            if (pantalla === 'gacha-menu') pintarMenu();
            if (pantalla === 'gacha-perfil') pintarPerfil();
        },
    };
}
