// Panel web (admin/): marco común de todas las páginas.
// Cada página es admin/<sección>/<subsección>.html con su propio js/admin/<sección>/<subsección>.js, que llama a
// crearPagina({ seccion, sub, setup }). El marco pone el inicio de sesión, la barra de secciones,
// las pestañas de la sección, el tema, los avisos y el tooltip; la página solo pone su contenido.
// Al cambiar de sección no se recarga la página: el marco trae el HTML de la otra página, monta su app de Vue
// y cambia la URL (ver «Navegación sin recargar»). Firebase, Vue, la sesión y los estilos se quedan cargados.
import { registrarFormulario } from './formulario.js';
import { enEmulador, escucharSesion, entrar, salir, restablecer, msj } from './firebase.js';
import { cuantasCaben, cabenSecciones } from './barra-secciones.js';
import { confirmar } from './dialogo.js';
import { agrupar } from './grupos.js';
import { conexion, TEXTO_SIN_CONEXION } from './conexion.js';
import { registrarVisuales, siguienteTema, nombreTema, iconoTema, colorSeccion } from './visual.js';
import { registrarIlustraciones } from './ilustraciones.js';
// Todos los <select> del panel se ven con el menú propio (selector.js)
import '../../selector.js';
import { instalarAccesibilidad } from './accesibilidad.js';
import { instalarAtajos, instalarEnterSiguiente, guardarScroll, scrollGuardado, restaurarScroll, vibrar } from './gestos.js';

const { createApp, reactive, computed, watch, ref, nextTick, onMounted, onBeforeUnmount } = Vue;

/**
 * Secciones del panel (mismas que la app Android, AdminApp.kt · Seccion) y sus subsecciones.
 * `roles`: quién la ve. Agrega aquí una página nueva para que salga en la navegación.
 */
export const SECCIONES = [
    // Inicio: resumen del día según el rol (admin/index.html). Su página es /admin/, sin subsecciones.
    { id: 'inicio', nombre: 'Inicio', icono: 'fa-house', roles: ['admin', 'arbitro', 'cajero'], subs: [] },
    { id: 'torneos', nombre: 'Torneos', icono: 'fa-trophy', roles: ['admin'], subs: [] },
    { id: 'jornada', nombre: 'Jornada', icono: 'fa-calendar-days', roles: ['admin'], subs: [] },
    {
        id: 'partidos', nombre: 'Partidos', icono: 'fa-futbol', roles: ['admin', 'arbitro'], subs: [
            { id: 'index', nombre: 'Partidos', icono: 'fa-futbol', roles: ['admin', 'arbitro'] },
            // El marcador se abre desde la lista (no sale en las pestañas)
            { id: 'marcador', nombre: 'Marcador', icono: 'fa-stopwatch', roles: ['admin', 'arbitro'], oculta: true },
        ],
    },
    {
        id: 'tienda', nombre: 'Tienda', icono: 'fa-cash-register', roles: ['admin', 'cajero'],
        // Las pestañas van en grupos (arriba los grupos, abajo las pestañas del grupo abierto): mismo orden que
        // GrupoTienda y PestanaTienda en TiendaScreen.kt. Ajustes sale solo con el icono.
        grupos: [
            { id: 'vender', nombre: 'Vender', icono: 'fa-cart-shopping' },
            { id: 'productos', nombre: 'Productos', icono: 'fa-box-open' },
            { id: 'dinero', nombre: 'Dinero', icono: 'fa-dollar-sign' },
            { id: 'ajustes', nombre: 'Ajustes', icono: 'fa-gear', soloIcono: true },
        ],
        subs: [
            { id: 'caja', nombre: 'Caja', icono: 'fa-cash-register', grupo: 'vender', roles: ['admin', 'cajero'] },
            { id: 'ventas', nombre: 'Ventas', icono: 'fa-receipt', grupo: 'vender' },
            { id: 'cortes', nombre: 'Cortes', icono: 'fa-calculator', grupo: 'vender' },
            { id: 'catalogo', nombre: 'Catálogo', icono: 'fa-tags', grupo: 'productos' },
            { id: 'inventario', nombre: 'Inventario', icono: 'fa-boxes-stacked', grupo: 'productos' },
            { id: 'compras', nombre: 'Compras', icono: 'fa-truck-ramp-box', grupo: 'productos' },
            { id: 'proveedores', nombre: 'Proveedores', icono: 'fa-truck', grupo: 'productos' },
            { id: 'tablero', nombre: 'Tablero', icono: 'fa-gauge-high', grupo: 'dinero' },
            { id: 'estadisticas', nombre: 'Estadísticas', icono: 'fa-chart-column', grupo: 'dinero' },
            { id: 'resultados', nombre: 'Resultados', icono: 'fa-scale-balanced', grupo: 'dinero' },
            { id: 'gastos', nombre: 'Gastos', icono: 'fa-money-bill-wave', grupo: 'dinero' },
            // Puntos de venta: cada uno con su stock y su caja; los productos se comparten
            { id: 'puntos', nombre: 'Puntos', icono: 'fa-store', grupo: 'ajustes' },
        ],
    },
    {
        id: 'cobros', nombre: 'Cobros', icono: 'fa-file-invoice-dollar', roles: ['admin', 'cajero'], subs: [
            { id: 'equipos', nombre: 'Equipos', icono: 'fa-people-group', roles: ['admin', 'cajero'] },
            { id: 'rentas', nombre: 'Rentas', icono: 'fa-clock', roles: ['admin', 'cajero'] },
            // Rentas de pádel (canchas Negra y Azul): solo el admin
            { id: 'padel', nombre: 'Pádel', icono: 'fa-table-tennis-paddle-ball' },
            // Horas usadas de cada cancha contra su horario: solo el admin
            { id: 'ocupacion', nombre: 'Ocupación', icono: 'fa-chart-pie' },
            { id: 'historial', nombre: 'Historial', icono: 'fa-clock-rotate-left', roles: ['admin', 'cajero'] },
        ],
    },
    { id: 'escuela', nombre: 'Escuela', icono: 'fa-school', roles: ['admin'], subs: [] },
    {
        id: 'jugadores', nombre: 'Jugadores', icono: 'fa-users', roles: ['admin'], subs: [
            { id: 'index', nombre: 'Lista', icono: 'fa-list' },
            // Resumen por año de nacimiento y rango de edad (sale de resumen/jugadores, sin lecturas extra)
            { id: 'edades', nombre: 'Por edad', icono: 'fa-cake-candles' },
            // Parejas de jugadores que pueden ser la misma persona
            { id: 'duplicados', nombre: 'Posibles duplicados', icono: 'fa-clone' },
        ],
    },
    {
        id: 'cuenta', nombre: 'Cuenta', icono: 'fa-circle-user', roles: ['admin', 'arbitro', 'cajero'], subs: [
            { id: 'index', nombre: 'Mi cuenta', icono: 'fa-circle-user', roles: ['admin', 'arbitro', 'cajero'] },
            { id: 'usuarios', nombre: 'Usuarios', icono: 'fa-user-gear' },
            { id: 'bitacora', nombre: 'Bitácora', icono: 'fa-list-check' },
            // Logos de la TV y de la web pública
            { id: 'patrocinadores', nombre: 'Patrocinadores', icono: 'fa-handshake' },
            // Claves para transmitir en vivo desde la app (la transmisión es solo de Android)
            { id: 'claves', nombre: 'Claves de transmisión', icono: 'fa-key' },
            // Fallos de JavaScript de la web y del panel (los de la app están en Crashlytics)
            { id: 'errores', nombre: 'Errores de la web', icono: 'fa-bug' },
        ],
    },
];

/** Páginas que ya existen en la web. Las demás no salen en la navegación. */
const LISTAS = new Set([
    'inicio', 'torneos', 'jornada', 'partidos/index', 'partidos/marcador', 'cobros/equipos', 'cobros/rentas', 'cobros/padel', 'cobros/ocupacion', 'cobros/historial',
    'escuela', 'jugadores/index', 'jugadores/edades', 'jugadores/duplicados', 'cuenta/index', 'cuenta/usuarios', 'cuenta/bitacora', 'cuenta/patrocinadores', 'cuenta/claves', 'cuenta/errores',
    'tienda/caja', 'tienda/tablero', 'tienda/estadisticas', 'tienda/ventas', 'tienda/cortes', 'tienda/gastos', 'tienda/resultados', 'tienda/catalogo', 'tienda/inventario', 'tienda/compras', 'tienda/proveedores', 'tienda/puntos',
]);

/** Roles que ven una sección o subsección; sin `roles` es solo del admin. */
const rolesDe = (x) => x.roles || ['admin'];
const urlDe = (sec, sub) => (sec === 'inicio' ? '/admin/' : `/admin/${sec}${sub && sub !== 'index' ? '/' + sub : ''}`);

/** Secciones (con sus subsecciones) que [rol] puede abrir y que ya existen. */
export function seccionesPara(rol) {
    return SECCIONES.map(sec => {
        const permitidas = sec.subs.filter(sub => rolesDe(sub).includes(rol) && LISTAS.has(`${sec.id}/${sub.id}`))
            .map(sub => ({ ...sub, url: urlDe(sec.id, sub.id) }));
        const subs = permitidas.filter(sub => !sub.oculta);
        const sinSubs = !sec.subs.length && LISTAS.has(sec.id);
        if (!rolesDe(sec).includes(rol) || (!subs.length && !sinSubs)) return null;
        return { ...sec, subs, permitidas, url: subs[0]?.url || urlDe(sec.id) };
    }).filter(Boolean);
}

/** Primera página que [rol] puede abrir: el inicio (/admin/) para todos los roles con acceso. */
export const inicioPara = (rol) => seccionesPara(rol)[0]?.url || null;

// ---------- Utilidades de almacenamiento local (preferencias de la pantalla) ----------

export const guardado = (k, def) => { try { return localStorage.getItem(k) ?? def; } catch { return def; } };
export const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };

// ---------- Componente del marco ----------

const PLANTILLA = /* html */ `
<div :class="{ 'con-riel': ses.estado === 'ok' && rielAbierto }" @mouseover="mostrarTip" @mouseleave="ocultarTip" @focusin="mostrarTip" @focusout="ocultarTip">
  <div v-if="ses.destino" class="cargando-pagina" aria-hidden="true"></div>
  <div v-if="enEmulador" class="dev">Modo desarrollo · emuladores locales</div>
  <div v-if="ses.estado === 'cargando'" class="spinner"></div>

  <div v-else-if="ses.estado === 'login'" class="wrap">
    <div class="card login">
      <!-- Tema a la vista (espejo de BotonTema en LoginScreen.kt) -->
      <button type="button" class="icon-btn boton-tema en-tarjeta" @click="cambiarTema" :title="nombreTema(tema.v) + '. Cambiar tema'" :aria-label="nombreTema(tema.v) + '. Cambiar tema'"><i class="fa-solid" :class="iconoTema(tema.v)"></i></button>
      <ilustracion nombre="cancha"></ilustracion>
      <img src="/icons/logo.svg" alt="" width="56" height="56" class="login-logo">
      <h1>Panel Cantera</h1>
      <p class="muted" style="margin:0">Torneos, jornada, partidos, tienda, cobros, escuela y jugadores. Entra con tu cuenta.</p>
      <form @submit.prevent="hacerLogin">
        <label class="field">Correo<input v-model="login.email" type="email" autocomplete="username" required></label>
        <label class="field">Contraseña<input v-model="login.password" type="password" autocomplete="current-password" required></label>
        <button class="btn primary" :disabled="login.enviando">{{ login.enviando ? 'Entrando…' : 'Entrar' }}</button>
        <button type="button" class="link" @click="olvide">Olvidé mi contraseña</button>
        <div v-if="login.error" class="error" style="margin:0">{{ login.error }}</div>
      </form>
    </div>
  </div>

  <div v-else-if="ses.estado === 'sinAcceso'" class="wrap">
    <div class="card login" style="text-align:center">
      <button type="button" class="icon-btn boton-tema en-tarjeta" @click="cambiarTema" :title="nombreTema(tema.v) + '. Cambiar tema'" :aria-label="nombreTema(tema.v) + '. Cambiar tema'"><i class="fa-solid" :class="iconoTema(tema.v)"></i></button>
      <ilustracion nombre="candado"></ilustracion>
      <h1>Sin acceso</h1>
      <p class="faint">{{ ses.usuario?.email }}</p>
      <p class="muted">{{ ses.motivo }}</p>
      <div class="acciones" style="justify-content:center">
        <a v-if="inicio" class="btn primary" :href="inicio">Ir a mi panel</a>
        <button v-else class="btn primary" @click="reintentar">Reintentar</button>
        <button class="btn" @click="salirSeguro">Cerrar sesión</button>
      </div>
    </div>
  </div>

  <template v-else>
    <a class="saltar-contenido" href="#contenido">Saltar al contenido</a>
    <!-- Menú lateral en pantallas anchas (≥ 1280 px): todas las secciones a la vista, como el riel de la app en tablets.
         Ahí la barra de arriba esconde sus pestañas de secciones; en pantallas más chicas el riel no sale. -->
    <nav class="riel" aria-label="Secciones">
      <a class="brand" href="/admin/"><img src="/icons/logo.svg" alt=""><span class="brand-name">Cantera <span>Panel</span></span></a>
      <a v-for="x in secciones" :key="x.id" :href="x.url" :class="{ on: x.id === secVista }" :aria-current="x.id === secVista ? 'page' : null" :style="{ '--ac': colorSeccion(x.id) }"><i class="fa-solid" :class="x.icono" aria-hidden="true"></i><span>{{ etiqueta(x) }}</span></a>
      <div class="riel-pie">
        <avatar-ini :nombre="nombreUsuario" tam="chico"></avatar-ini>
        <div style="min-width:0"><b class="truncate" style="display:block">{{ nombreUsuario }}</b><chip-rol :rol="ses.usuario.rol"></chip-rol></div>
      </div>
    </nav>
    <header class="topbar">
      <div class="wrap">
        <!-- Abre y cierra el menú lateral (solo en pantallas de 1280 px o más; se recuerda en 'panel-riel'). Espejo del botón del riel en AdminApp.kt -->
        <button type="button" class="icon-btn boton-riel" @click="alternarRiel" :aria-expanded="rielAbierto" :title="rielAbierto ? 'Cerrar menú' : 'Abrir menú'" :aria-label="rielAbierto ? 'Cerrar menú' : 'Abrir menú'"><i class="fa-solid" :class="rielAbierto ? 'fa-angles-left' : 'fa-bars'"></i></button>
        <a class="brand" href="/admin/"><img src="/icons/logo.svg" alt=""><span class="brand-name">Cantera <span>Panel</span></span></a>
        <div class="hueco-secciones" ref="hueco">
          <nav class="tabs secciones" aria-label="Secciones">
            <a v-for="x in visibles" :key="x.id" :href="x.url" :class="{ on: x.id === secVista }" :style="{ '--ac': colorSeccion(x.id) }"><i class="fa-solid" :class="x.icono"></i><span>{{ etiqueta(x) }}</span></a>
            <div v-if="ocultas.length" class="mas-secciones" ref="masSecciones">
              <button type="button" :class="{ on: menuMas }" aria-haspopup="true" :aria-expanded="menuMas" @click="menuMas = !menuMas">
                <i class="fa-solid fa-bars"></i><span>Más</span><i class="fa-solid fa-chevron-down flecha"></i>
              </button>
              <div v-if="menuMas" class="menu-secciones card">
                <a v-for="x in ocultas" :key="x.id" :href="x.url" @click="menuMas = false" :style="{ '--ac': colorSeccion(x.id) }"><i class="fa-solid" :class="x.icono"></i>{{ etiqueta(x) }}</a>
              </div>
            </div>
          </nav>
          <!-- Copia invisible para medir cuánto ocupa cada sección y decidir cuáles caben -->
          <nav class="tabs secciones medir" ref="medir" aria-hidden="true">
            <a v-for="x in secciones" :key="x.id" tabindex="-1" :class="{ on: x.id === secVista }"><i class="fa-solid" :class="x.icono"></i><span>{{ etiqueta(x) }}</span></a>
            <button type="button" tabindex="-1"><i class="fa-solid fa-bars"></i><span>Más</span><i class="fa-solid fa-chevron-down flecha"></i></button>
          </nav>
        </div>
        <!-- Tema a la vista: automático → oscuro → claro (espejo de BotonTema en Common.kt) -->
        <button type="button" class="icon-btn boton-tema" @click="cambiarTema" :title="nombreTema(tema.v) + '. Cambiar tema'" :aria-label="nombreTema(tema.v) + '. Cambiar tema'"><i class="fa-solid" :class="iconoTema(tema.v)"></i></button>
        <a class="icon-btn" :href="urlPresentacion" target="_blank" rel="noopener" title="Presentación de la app" aria-label="Presentación de la app"><i class="fa-solid fa-person-chalkboard"></i></a>
        <!-- Menú de cuenta: avatar, nombre, correo, rol, tema y salir (espejo de AccountMenu en Common.kt) -->
        <div class="menu-cuenta theme" ref="menuCuentaEl">
          <button type="button" class="btn-cuenta" :aria-expanded="menuCuenta" aria-haspopup="true" aria-label="Cuenta" @click="menuCuenta = !menuCuenta">
            <avatar-ini :nombre="nombreUsuario" tam="chico"></avatar-ini>
          </button>
          <div v-if="menuCuenta" class="card menu-cuenta-caja" role="menu">
            <div class="menu-cuenta-yo">
              <avatar-ini :nombre="nombreUsuario"></avatar-ini>
              <div style="min-width:0">
                <b class="truncate" style="display:block">{{ nombreUsuario }}</b>
                <span class="faint truncate" style="display:block;font-size:12px">{{ ses.usuario.email }}</span>
                <chip-rol :rol="ses.usuario.rol" style="margin-top:6px"></chip-rol>
              </div>
            </div>
            <button type="button" role="menuitem" @click="cambiarTema"><i class="fa-solid" :class="iconoTema(tema.v)"></i>{{ nombreTema(tema.v) }}</button>
            <button type="button" role="menuitem" @click="salirSeguro"><i class="fa-solid fa-right-from-bracket"></i>Cerrar sesión</button>
          </div>
        </div>
      </div>
      <div v-if="actual && actual.subs.length > 1" class="subnav">
        <div v-if="agrupadas" class="wrap agrupadas">
          <nav class="pestanas grupos" aria-label="Grupos">
            <a v-for="g in agrupadas.grupos" :key="g.id" :href="g.url" :class="{ on: g.on, 'solo-icono': g.soloIcono }" :title="g.nombre" :aria-label="g.soloIcono ? g.nombre : null"><i class="fa-solid" :class="g.icono"></i><template v-if="!g.soloIcono">{{ g.nombre }}</template></a>
          </nav>
          <nav v-if="agrupadas.pestanas.length" class="pestanas sub">
            <a v-for="x in agrupadas.pestanas" :key="x.id" :href="x.url" :class="{ on: x.id === subVista }"><i class="fa-solid" :class="x.icono"></i>{{ x.nombre }}</a>
          </nav>
        </div>
        <div v-else class="wrap"><nav class="pestanas">
          <a v-for="x in actual.subs" :key="x.id" :href="x.url" :class="{ on: x.id === subVista }"><i class="fa-solid" :class="x.icono"></i>{{ x.nombre }}</a>
        </nav></div>
      </div>
    </header>

    <div v-if="!conexion.enLinea" class="sin-conexion" role="status"><i class="fa-solid fa-wifi"></i> {{ TEXTO_SIN_CONEXION }}</div>
    <main id="contenido" class="wrap" tabindex="-1"><slot></slot></main>

    <nav class="bottom-nav">
      <a v-for="x in enBarra" :key="x.id" :href="x.url" :class="{ on: x.id === secVista }" :style="{ '--ac': colorSeccion(x.id) }"><i class="fa-solid" :class="x.icono"></i>{{ etiqueta(x) }}</a>
      <button v-if="enMas.length" type="button" :class="{ on: enMas.some(x => x.id === secVista) }" @click="mas = !mas">
        <i class="fa-solid fa-ellipsis"></i>{{ enMas.find(x => x.id === secVista) ? etiqueta(enMas.find(x => x.id === secVista)) : 'Más' }}
      </button>
    </nav>
    <div v-if="mas" class="modal-bg" @click.self="mas = false">
      <div class="card modal hoja-mas">
        <a v-for="x in enMas" :key="x.id" :href="x.url" :class="{ on: x.id === secVista }" :style="{ '--ac': colorSeccion(x.id) }"><i class="fa-solid" :class="x.icono"></i>{{ etiqueta(x) }}</a>
      </div>
    </div>
  </template>

  <div v-if="ses.aviso" :key="ses.aviso.n" class="toast" :class="{ error: ses.aviso.error, 'con-accion': ses.aviso.deshacer }" :role="ses.aviso.error ? 'alert' : 'status'"><i class="fa-solid" :class="ses.aviso.error ? 'fa-circle-exclamation' : 'fa-circle-check'" aria-hidden="true"></i><span>{{ ses.aviso.texto }}</span><button v-if="ses.aviso.deshacer" type="button" class="toast-accion" @click="deshacerAviso">{{ ses.aviso.accion || 'Deshacer' }}</button></div>
  <div v-if="tip.visible" class="tip" :style="{ left: tip.x + 'px', top: tip.y + 'px' }">{{ tip.texto }}</div>
</div>`;

/** Estado de la sesión, compartido entre el marco y la página. */
const ses = reactive({
    estado: 'cargando',  // cargando | login | sinAcceso | ok
    motivo: '',
    usuario: null,       // { uid, nombre, email, rol }
    aviso: null,
    destino: null,       // ruta de la página que se está abriendo (el menú la marca al instante)
});
let avisoTimer = null;
/**
 * Aviso abajo de la pantalla (en la app, Snackbar). [opciones]: true (o { error: true }) lo pinta de error;
 * { deshacer: fn, accion: 'Deshacer' } agrega el botón para revertir lo que se acaba de hacer y dura 5 s
 * (en lugar de pedir confirmación antes de quitar algo). Los errores vibran en el teléfono.
 */
export function avisar(texto, opciones = false) {
    const o = typeof opciones === 'object' && opciones ? opciones : { error: !!opciones };
    ses.aviso = { texto, error: !!o.error, deshacer: o.deshacer || null, accion: o.accion || null, n: (ses.aviso?.n || 0) + 1 };
    if (o.error) vibrar('error');
    clearTimeout(avisoTimer);
    avisoTimer = setTimeout(() => (ses.aviso = null), o.deshacer ? 5000 : o.error ? 6000 : 4000);
}
/** Toca «Deshacer» del aviso: corre la función una sola vez y quita el aviso. */
function deshacerAviso() {
    const fn = ses.aviso?.deshacer;
    ses.aviso = null;
    clearTimeout(avisoTimer);
    try { fn?.(); } catch (e) { avisar(msj(e), true); }
}

const MAX_BARRA = 5;
/** Secciones que cupieron en la barra de la página anterior (la nueva arranca igual y no brinca). */
let ultimasCuantas = Infinity;

// ---------- Navegación sin recargar ----------

/** Página montada: { app, cerrar, salidas, url }. */
let pagina = null;
/** Elemento (todavía fuera del documento) donde se monta la página que se está abriendo. */
let montarEn = null;
let navegaciones = 0;
let cola = Promise.resolve();

/** HTML de las páginas ya traídas (son estáticas): ruta → Promise<string>. */
const htmls = new Map();
/** Script de página ya precargado y listo para ejecutarse: URL del script → { href, link }. */
const modulos = new Map();
let precargas = 0;

const esDelPanel = (u) => u.origin === location.origin && /^\/admin(\/|$)/.test(u.pathname);
/**
 * Carpeta de versión del código: `/v/<hash>` en lo publicado con `herramientas/construir-web.mjs`, vacía en
 * local. Si la página nueva trae otra (se publicó mientras el panel estaba abierto), se abre recargando para
 * no mezclar módulos de dos versiones (Firebase, sesión y marco se crearían dos veces).
 */
const carpetaVersion = (href) => (new URL(href).pathname.match(/^\/v\/[^/]+/) || [''])[0];
const MI_VERSION = carpetaVersion(import.meta.url);
const scriptDe = (doc, u) => {
    const src = doc.querySelector('script[type="module"][src]')?.getAttribute('src');
    return src ? new URL(src, u).href : null;
};
function traerHtml(ruta) {
    let p = htmls.get(ruta);
    if (!p) {
        p = fetch(ruta, { headers: { Accept: 'text/html' } }).then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.text(); });
        p.catch(() => htmls.delete(ruta));
        htmls.set(ruta, p);
    }
    return p;
}

/**
 * Trae de antemano el HTML y el script de otra página del panel (al pasar el mouse o tocar un enlace, y en
 * ratos libres con los del menú). Así al hacer clic ya no hay que esperar a la red. El script se descarga con
 * modulepreload bajo una URL nueva (?nav=p…), que se usa una sola vez para volver a ejecutarlo.
 */
export function precargar(url) {
    const u = new URL(url, location.href);
    if (!esDelPanel(u)) return;
    const ruta = u.pathname + u.search;
    if (ruta === location.pathname + location.search) return;
    traerHtml(ruta).then(texto => {
        const script = scriptDe(new DOMParser().parseFromString(texto, 'text/html'), u);
        if (!script || modulos.has(script) || carpetaVersion(script) !== MI_VERSION) return;
        const m = new URL(script);
        m.searchParams.set('nav', 'p' + (++precargas));
        const link = document.createElement('link');
        link.rel = 'modulepreload';
        link.href = m.href;
        document.head.append(link);
        modulos.set(script, { href: m.href, link });
    }).catch(() => {});
}
const precargarMenu = () => (window.requestIdleCallback || setTimeout)(() =>
    document.querySelectorAll('.secciones:not(.medir) a[href], .riel a[href], .bottom-nav a[href], .pestanas a[href]').forEach(a => precargar(a.href)));

const hayCambiosSinGuardar = () => !!pagina?.salidas.some(f => { try { return f(); } catch { return false; } });
addEventListener('beforeunload', (e) => { if (hayCambiosSinGuardar()) { e.preventDefault(); e.returnValue = ''; } });
/** Cerrar sesión: solo pregunta si hay cambios sin guardar (igual que la app con sus borradores). */
async function salirSeguro() {
    if (hayCambiosSinGuardar() && !await confirmar('Tienes cambios sin guardar y se perderán.', { titulo: '¿Cerrar sesión?', boton: 'Cerrar sesión', peligro: true })) return;
    salir();
}

/**
 * Abre otra página del panel sin recargar: trae su HTML, toma su #app y su script, monta la nueva app
 * y luego quita la anterior (así no parpadea la barra). Si algo falla, abre la página normal.
 * [reemplazar]: no agrega entrada al historial. [historial] false: la URL ya cambió (botón atrás).
 */
export function navegar(url, { reemplazar = false, historial = true } = {}) {
    return (cola = cola.then(() => abrirPagina(url, reemplazar, historial)).catch(() => {}));
}

async function abrirPagina(url, reemplazar, historial) {
    const u = new URL(url, location.href);
    if (hayCambiosSinGuardar() && !await confirmar('Tienes cambios sin guardar. ¿Salir de todos modos?', { titulo: 'Cambios sin guardar', boton: 'Salir', peligro: true })) {
        if (!historial && pagina) history.pushState(null, '', pagina.url);  // regresa la URL del botón atrás
        return;
    }
    const n = ++navegaciones;
    ses.destino = u.pathname + u.search;  // el menú marca el destino y aparece la barrita de carga
    try {
        const html = new DOMParser().parseFromString(await traerHtml(u.pathname + u.search), 'text/html');
        const nuevo = html.getElementById('app');
        const script = scriptDe(html, u);
        if (!nuevo || !script) throw new Error('No es una página del panel');
        if (carpetaVersion(script) !== MI_VERSION) throw new Error('Hay una versión nueva del panel');

        if (pagina) guardarScroll(pagina.url);  // para volver al mismo lugar con el botón atrás
        if (historial) history[reemplazar ? 'replaceState' : 'pushState'](null, '', u.href);
        const anterior = pagina;
        anterior?.cerrar();  // deja de escuchar Firestore y la sesión de la página anterior
        // El script de la página se vuelve a ejecutar con otra URL (?nav=n); sus imports (marco, Firebase,
        // datos) son los mismos módulos ya cargados. crearPagina monta en [montarEn].
        const el = document.importNode(nuevo, true);
        // Si ya se precargó, se usa esa URL (ya descargada); si no, una nueva.
        const pre = modulos.get(script);
        modulos.delete(script);
        pre?.link.remove();
        const modulo = new URL(pre?.href || script);
        if (!pre) modulo.searchParams.set('nav', n);
        montarEn = el;
        try { await import(modulo.href); } finally { montarEn = null; }

        const cambiar = () => {
            anterior?.app.unmount();
            document.getElementById('app').replaceWith(el);
            document.title = html.title;
            scrollTo(0, 0);
        };
        // Con el botón atrás se regresa a donde estabas en esa lista (cuando ya cargó)
        const volverA = historial ? 0 : scrollGuardado(u.href);
        // Fundido corto entre páginas (las barras se quedan quietas, ver admin.css). Sin soporte o con
        // «reducir movimiento», el cambio es directo.
        if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
            await document.startViewTransition(cambiar).updateCallbackDone;
        } else cambiar();
        restaurarScroll(volverA);
        ses.destino = null;
        precargarMenu();
    } catch (e) {
        console.warn('No se pudo abrir sin recargar; se abre normal.', e);
        location.assign(u.href);
    }
}

/**
 * Onda al tocar botones, pestañas y tarjetas que se pueden tocar (en la app la pone Material: ripple).
 * Con «reducir movimiento» no sale.
 */
document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const el = e.target.closest?.('.btn, .icon-btn, .pestanas a, .tabs a, .chips button, .seg button, .bottom-nav a, .bottom-nav button, .producto, .slots button');
    if (!el || el.disabled) return;
    const r = el.getBoundingClientRect();
    const t = Math.max(r.width, r.height) * 2;
    const onda = document.createElement('span');
    onda.className = 'onda';
    onda.style.cssText = `width:${t}px;height:${t}px;left:${e.clientX - r.left - t / 2}px;top:${e.clientY - r.top - t / 2}px`;
    el.appendChild(onda);
    onda.addEventListener('animationend', () => onda.remove(), { once: true });
}, { passive: true });

/** Enlaces internos del panel (/admin/...): se abren sin recargar. Ctrl/⌘-clic sigue abriendo otra pestaña. */
document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest?.('a[href]');
    if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
    const u = new URL(a.href, location.href);
    if (u.origin !== location.origin || !/^\/admin(\/|$)/.test(u.pathname)) return;
    e.preventDefault();
    if (u.pathname === location.pathname && u.search === location.search) return;  // ya estás ahí
    navegar(u.href);
});
// Al acercarse a un enlace del panel (mouse, dedo o teclado) se empieza a traer la página
for (const tipo of ['pointerover', 'touchstart', 'focusin']) {
    document.addEventListener(tipo, (e) => { const a = e.target.closest?.('a[href]'); if (a) precargar(a.href); }, { passive: true });
}
addEventListener('popstate', () => navegar(location.href, { historial: false }));
// Al recargar o salir del panel también se recuerda la posición (la recarga normal vuelve sola)
addEventListener('pagehide', () => guardarScroll(location.href));
instalarAtajos();
instalarEnterSiguiente();
instalarAccesibilidad();

/**
 * Monta la página. [setup](ctx) es como el setup de Vue y regresa lo que usa la plantilla de la página.
 * ctx: { ses, usuario(), avisar, msj, alEntrar(fn), avisarAlSalir(fn) }. alEntrar(fn) llama a fn(usuario) al iniciar
 * sesión (con permiso para esta página); si fn regresa funciones (o una lista), se llaman al cerrar sesión o al
 * cambiar de página. avisarAlSalir(fn): si fn() es true (cambios sin guardar), pide confirmar antes de salir.
 * [redirigir]: la página solo lleva a la primera subsección de [seccion] que el usuario puede abrir
 * (o a su primera página si no puede abrir esa sección). Así funcionan /admin/ y /admin/<sección>/.
 */
export function crearPagina({ seccion, sub = 'index', setup = () => ({}), redirigir = false }) {
    const alEntrarFns = [];
    const salidas = [];
    let quitar = [];
    let iniciada = false;  // ya corrió alEntrar en esta página
    const ctx = {
        ses, avisar, msj,
        usuario: () => ses.usuario,
        alEntrar: (fn) => alEntrarFns.push(fn),
        avisarAlSalir: (fn) => salidas.push(fn),
    };

    const Marco = {
        template: PLANTILLA,
        setup() {
            const login = reactive({ email: '', password: '', error: '', enviando: false });
            const secciones = computed(() => ses.usuario ? seccionesPara(ses.usuario.rol) : []);
            const actual = computed(() => secciones.value.find(x => x.id === seccion));
            const enBarra = computed(() => secciones.value.length > MAX_BARRA ? secciones.value.slice(0, MAX_BARRA - 1) : secciones.value);
            const enMas = computed(() => secciones.value.length > MAX_BARRA ? secciones.value.slice(MAX_BARRA - 1) : []);
            const inicio = computed(() => ses.usuario ? inicioPara(ses.usuario.rol) : null);
            // Al tocar el menú se marca la sección destino al instante, sin esperar a que cargue la página
            const partesDestino = computed(() => ses.destino ? ses.destino.split('?')[0].split('/').filter(Boolean) : null);
            // /admin/ es el inicio (sin segunda parte en la ruta)
            const secVista = computed(() => partesDestino.value ? partesDestino.value[1] || 'inicio' : seccion);
            const subVista = computed(() => partesDestino.value ? (partesDestino.value[1] === seccion ? partesDestino.value[2] || 'index' : null) : sub);
            // Pestañas en grupos (Tienda): cada grupo recuerda la última pestaña que abriste en él
            const subAbierta = SECCIONES.find(x => x.id === seccion)?.subs.find(x => x.id === sub);
            if (subAbierta?.grupo) guardar(`pestana:${seccion}:${subAbierta.grupo}`, sub);
            const agrupadas = computed(() => {
                const sec = actual.value;
                if (!sec?.grupos || sec.subs.length < 2) return null;
                const recordadas = Object.fromEntries(sec.grupos.map(g => [g.id, guardado(`pestana:${seccion}:${g.id}`, null)]));
                return agrupar(sec.subs, sec.grupos, subVista.value, recordadas);
            });
            // Menú lateral en pantallas anchas: abierto salvo que lo hayas cerrado (se recuerda al navegar y al volver)
            const rielAbierto = ref(guardado('panel-riel', '1') !== '0');
            const alternarRiel = () => {
                // La animación solo al tocar el botón (no al cargar cada página): html.riel-anima unos instantes
                const html = document.documentElement;
                html.classList.add('riel-anima');
                clearTimeout(alternarRiel.reloj);
                alternarRiel.reloj = setTimeout(() => html.classList.remove('riel-anima'), 400);
                rielAbierto.value = !rielAbierto.value; guardar('panel-riel', rielAbierto.value ? '1' : '0');
            };
            const etiqueta = (x) => (x.id === 'tienda' && ses.usuario?.rol === 'cajero' ? 'Caja' : x.nombre);

            async function hacerLogin() {
                login.error = ''; login.enviando = true;
                try { await entrar(login.email, login.password); login.password = ''; }
                catch (e) {
                    login.error = ['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email'].includes(e.code)
                        ? 'Correo o contraseña incorrectos.' : e.code === 'auth/too-many-requests' ? 'Demasiados intentos. Espera unos minutos.' : msj(e);
                } finally { login.enviando = false; }
            }
            async function olvide() {
                if (!login.email.trim()) { login.error = 'Escribe tu correo y vuelve a tocar "Olvidé mi contraseña".'; return; }
                try { await restablecer(login.email); avisar('Te enviamos un correo para elegir una contraseña nueva'); }
                catch (e) { login.error = msj(e); }
            }

            // Tooltip de las gráficas y botones con data-tip
            const tip = reactive({ texto: '', x: 0, y: 0, visible: false });
            function mostrarTip(ev) {
                const el = ev.target.closest?.('[data-tip]');
                if (!el) { tip.visible = false; return; }
                const r = el.getBoundingClientRect();
                tip.texto = el.dataset.tip; tip.x = r.left + r.width / 2; tip.y = r.top; tip.visible = true;
            }

            // Tema claro / oscuro (misma preferencia que la web pública: localStorage 'tema')
            const tema = reactive({ v: guardado('tema', null) });
            const oscuro = computed(() => tema.v ? tema.v === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches);
            // Automático → oscuro → claro (comun/visual.js · siguienteTema; en la app, PreferenciaTema)
            const cambiarTema = () => {
                tema.v = siguienteTema(tema.v);
                try { tema.v ? localStorage.setItem('tema', tema.v) : localStorage.removeItem('tema'); } catch { /* sin almacenamiento */ }
                if (tema.v) document.documentElement.dataset.theme = tema.v;
                else delete document.documentElement.dataset.theme;
                avisar(nombreTema(tema.v));
            };
            const menuCuenta = ref(false);
            const menuCuentaEl = ref(null);
            const nombreUsuario = computed(() => ses.usuario?.nombre || ses.usuario?.email?.split('@')[0] || '');
            const cerrarMenuCuenta = (e) => { if (menuCuenta.value && !menuCuentaEl.value?.contains(e.target)) menuCuenta.value = false; };
            onMounted(() => document.addEventListener('click', cerrarMenuCuenta));
            onBeforeUnmount(() => document.removeEventListener('click', cerrarMenuCuenta));

            const mas = ref(false);

            // Barra de secciones (escritorio): las que caben se ven; las demás van al menú «Más».
            // La sección abierta siempre se ve. Se recalcula al cambiar el ancho de la ventana.
            const hueco = ref(null), medir = ref(null), masSecciones = ref(null);
            const cuantas = ref(ultimasCuantas);
            const menuMas = ref(false);
            const visibles = computed(() => cabenSecciones(secciones.value, seccion, cuantas.value));
            const ocultas = computed(() => secciones.value.filter(x => !visibles.value.includes(x)));
            function acomodar() {
                // Mientras la página se arma fuera de pantalla no hay anchos que medir: se queda lo de la anterior
                if (!hueco.value?.isConnected || !medir.value) return;
                const hijos = [...medir.value.children];
                const anchos = hijos.slice(0, -1).map(el => el.offsetWidth);
                const anchoMas = hijos.at(-1).offsetWidth;
                cuantas.value = ultimasCuantas = cuantasCaben(anchos, secciones.value.findIndex(x => x.id === seccion), hueco.value.clientWidth, anchoMas);
            }
            const obs = new ResizeObserver(() => acomodar());
            watch(hueco, (el, antes) => { if (antes) obs.unobserve(antes); if (el) { obs.observe(el); nextTick(acomodar); } });
            watch(secciones, () => nextTick(acomodar));
            document.fonts?.ready.then(acomodar);
            const cerrarMenu = (e) => {
                if (!menuMas.value) return;
                if (e.type === 'keydown' ? e.key === 'Escape' : !masSecciones.value?.contains(e.target)) menuMas.value = false;
            };
            onMounted(() => { document.addEventListener('click', cerrarMenu, true); document.addEventListener('keydown', cerrarMenu); });
            onBeforeUnmount(() => { obs.disconnect(); document.removeEventListener('click', cerrarMenu, true); document.removeEventListener('keydown', cerrarMenu); });
            // La presentación lee la misma sesión y solo muestra lo del rol; en desarrollo sigue en los emuladores
            const urlPresentacion = '/presentacion' + (enEmulador ? '?emulador=' + (sessionStorage.getItem('pos-emulador') || '') : '');
            return {
                ses, login, secciones, actual, agrupadas, secVista, subVista, enBarra, enMas, inicio, etiqueta, seccion, sub, enEmulador,
                hacerLogin, olvide, salir, salirSeguro, tip, mostrarTip, ocultarTip: () => (tip.visible = false), oscuro, cambiarTema, tema, menuCuenta, menuCuentaEl, nombreUsuario, nombreTema, iconoTema,
                mas, urlPresentacion, hueco, medir, masSecciones, menuMas, visibles, ocultas, reintentar: () => location.reload(),
                conexion, TEXTO_SIN_CONEXION, colorSeccion, deshacerAviso, rielAbierto, alternarRiel,
            };
        },
    };

    const cerrar = () => { iniciada = false; quitar.forEach(f => { try { f(); } catch { /* ya cerrado */ } }); quitar = []; };
    const quitarSesion = escucharSesion((r) => {
        if (!r) { cerrar(); ses.estado = 'login'; ses.usuario = null; return; }
        const p = r.perfil;
        const rol = p?.rol || '';
        const nombre = p?.nombre || r.user.email.split('@')[0];
        const nuevo = { uid: r.user.uid, email: r.user.email, nombre, rol };
        // El perfil puede cambiar (nombre) sin salir: solo se reinicia si cambió el usuario, el rol o se desactivó
        if (iniciada && ses.estado === 'ok' && ses.usuario?.uid === nuevo.uid && ses.usuario?.rol === rol && p?.activo) {
            ses.usuario = nuevo;
            return;
        }
        cerrar();
        ses.usuario = nuevo;
        const permitida = redirigir || seccionesPara(rol).some(x => x.id === seccion && (!x.permitidas.length || x.permitidas.some(y => y.id === sub)));
        if (r.error || !p || !p.activo || !permitida) {
            ses.estado = 'sinAcceso';
            ses.motivo = r.error ? `No se pudo cargar tu cuenta: ${msj(r.error)}${r.error.code ? ` (${r.error.code})` : ''}`
                : !p && enEmulador ? 'Tu cuenta no existe en los emuladores locales (no son los datos reales). Corre node scripts/sembrar-emulador.mjs y entra con una de sus cuentas de prueba, o abre la página sin ?emulador.'
                : !p ? 'Tu cuenta no tiene un rol asignado. Pide a un administrador que te dé acceso.'
                : !p.activo ? 'Tu cuenta está desactivada. Habla con un administrador.'
                : !inicioPara(rol) ? 'Tu cuenta todavía no tiene secciones en la web; usa la app Android.'
                : 'Esta página no está disponible para tu cuenta.';
            return;
        }
        if (redirigir) {
            const destino = seccionesPara(rol).find(x => x.id === seccion)?.url || inicioPara(rol);
            navegar(destino + location.search, { reemplazar: true });
            return;
        }
        ses.estado = 'ok';
        iniciada = true;
        precargarMenu();
        for (const fn of alEntrarFns) {
            const r2 = fn(nuevo);
            if (typeof r2 === 'function') quitar.push(r2);
            else if (Array.isArray(r2)) quitar.push(...r2.filter(f => typeof f === 'function'));
        }
    });

    // Acento de la sección (comun/visual.js · colorSeccion; en la app, LocalAcento): lo usa admin.css como --acento
    document.documentElement.style.setProperty('--acento', colorSeccion(seccion));
    document.documentElement.dataset.seccion = seccion;

    const app = createApp({ setup: () => setup(ctx) || {} });
    app.config.errorHandler = (e) => (window.reportarError ? window.reportarError(e) : console.error(e));
    app.component('pos-marco', Marco);
    registrarVisuales(app);
    registrarIlustraciones(app);
    registrarFormulario(app);
    // v-foco: pone el cursor en el campo al abrir un diálogo (autofocus no sirve en elementos que Vue agrega después)
    app.directive('foco', { mounted: (el) => setTimeout(() => { el.focus(); el.select?.(); }, 0) });
    app.mount(montarEn || '#app');
    pagina = { app, salidas, url: location.href, cerrar: () => { cerrar(); quitarSesion(); } };
    return app;
}

export { watch };
