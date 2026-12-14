// Panel del administrador del juego gacha (/juego/admin/). Habla con las rutas /admin del Worker
// (gacha-worker/src/admin.js). El token de administrador se guarda solo en la pestaña (sessionStorage):
// al cerrarla hay que volver a entrar. La contraseña nunca se guarda.
import { urlApi } from '../gacha/config.js';
import { MVP, PODERES_MVP, LISTA_PODERES_MVP, poderesDe } from '../gacha/mvp.js';
import { ESTILOS } from '../gacha/catalogo.js';
import { NOMBRE_REGALO, TOPE_REGALO, textoRegalo } from '../gacha/regalos.js';
import { BASES, topeDeBase } from '../gacha/progreso.js';
// Los <select> con el menú propio
import '../../selector.js';

const API = urlApi();
const CLAVE_TOKEN = 'copaGachaAdmin';
const $ = (id) => document.getElementById(id);

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (n) => Number(n || 0).toLocaleString('es-MX');
const fecha = (ms) => (ms ? new Date(ms).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' }) : '—');

let sesion = null;
try { sesion = JSON.parse(sessionStorage.getItem(CLAVE_TOKEN) || 'null'); } catch { sesion = null; }
if (sesion && sesion.vence < Date.now()) sesion = null;

function aviso(texto, malo = false) {
    const el = $('aviso');
    el.textContent = texto;
    el.classList.toggle('malo', malo);
    el.hidden = false;
    clearTimeout(aviso.t);
    aviso.t = setTimeout(() => { el.hidden = true; }, 3500);
}

async function pedir(ruta, { metodo = 'GET', cuerpo } = {}) {
    const r = await fetch(`${API}${ruta}`, {
        method: metodo,
        headers: { 'Content-Type': 'application/json', ...(sesion ? { Authorization: `Bearer ${sesion.token}` } : {}) },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    });
    const datos = await r.json().catch(() => ({}));
    if (r.status === 401 && sesion) { salir(); throw new Error('La sesión venció; entra otra vez'); }
    if (!r.ok) throw new Error(datos.error || `Error ${r.status}`);
    return datos;
}

// ——— Entrada ———
$('form-entrar').addEventListener('submit', async (e) => {
    e.preventDefault();
    const boton = e.submitter || e.target.querySelector('button');
    $('error-entrar').textContent = '';
    boton.disabled = true;
    try {
        sesion = await pedir('/admin/entrar', { metodo: 'POST', cuerpo: { usuario: $('usuario').value.trim(), password: $('password').value } });
        sessionStorage.setItem(CLAVE_TOKEN, JSON.stringify(sesion));
        $('password').value = '';
        mostrarPanel();
    } catch (err) {
        $('error-entrar').textContent = API ? err.message : 'El juego no tiene servidor configurado';
    } finally { boton.disabled = false; }
});

function salir() {
    sesion = null;
    sessionStorage.removeItem(CLAVE_TOKEN);
    $('panel').hidden = true;
    $('entrada').hidden = false;
}
$('btn-salir').addEventListener('click', salir);

function mostrarPanel() {
    $('entrada').hidden = true;
    $('panel').hidden = false;
    $('yo').textContent = sesion.usuario;
    abrirTab('estado');
}

// ——— Pestañas ———
const CARGAR = { estado: cargarEstado, usuarios: () => buscar($('buscar').value), clubes: cargarClubes, catalogo: cargarCatalogo, eventos: cargarEventos, registro: cargarRegistro };
function abrirTab(nombre) {
    document.querySelectorAll('.ja-tab').forEach((b) => b.classList.toggle('activa', b.dataset.tab === nombre));
    document.querySelectorAll('.ja-seccion').forEach((s) => { s.hidden = s.id !== `tab-${nombre}`; });
    CARGAR[nombre]().catch((err) => aviso(err.message, true));
}
document.querySelector('.ja-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('.ja-tab');
    if (b) abrirTab(b.dataset.tab);
});

// ——— Estado ———
async function cargarEstado() {
    const e = await pedir('/admin/estado');
    const tarjetas = [
        ['fa-users', 'Cuentas', e.usuarios], ['fa-bolt', 'Activas hoy', e.activosHoy], ['fa-calendar-week', 'Activas 7 días', e.activosSemana],
        ['fa-user-plus', 'Nuevas 7 días', e.nuevosSemana], ['fa-flag', 'Clubes', e.clubes], ['fa-box-open', 'Sobres abiertos', e.cartasSobres],
        ['fa-ban', 'Bloqueadas', e.bloqueados],
    ];
    $('tarjetas').innerHTML = tarjetas.map(([ico, t, n]) => `<div class="ja-tarjeta"><i class="fa-solid ${ico}"></i><b>${num(n)}</b><span>${t}</span></div>`).join('');
    const r = e.resumen;
    $('resumen-texto').textContent = r?.fecha ? `Último: ${r.fecha} (hasta ${fecha(r.hasta)}). El Cron lo arma solo cada día a las 00:15.` : 'Todavía no se ha armado ningún resumen.';
}
$('btn-resumen').addEventListener('click', async (e) => {
    e.target.disabled = true;
    try {
        const r = await pedir('/admin/resumen', { metodo: 'POST' });
        aviso(`Resumen ${r.fecha}: ${r.perfiles} perfiles en ${r.paginas} páginas`);
        await cargarEstado();
    } catch (err) { aviso(err.message, true); } finally { e.target.disabled = false; }
});

// ——— Jugadores ———
let usuarios = [];
async function buscar(q = '') {
    ({ usuarios } = await pedir(`/admin/usuarios?q=${encodeURIComponent(q.trim())}`));
    $('lista-usuarios').innerHTML = usuarios.length ? usuarios.map((u) => `
      <tr data-uid="${esc(u.uid)}" class="${u.bloqueado ? 'bloqueado' : ''}">
        <td><b>${esc(u.nombre || '(sin nombre)')}</b><small>${esc(u.uid)}</small></td>
        <td>${num(u.nivelCuenta)}</td><td>${num(u.monedas)}</td><td>${num(u.diamantes)}</td>
        <td>${fecha(u.ultimaSync)}</td><td>${u.bloqueado ? '<span class="ja-etq malo">Bloqueada</span>' : '<span class="ja-etq">Activa</span>'}</td>
      </tr>`).join('') : '<tr><td colspan="6" class="ja-vacio">No hay cuentas con esa búsqueda</td></tr>';
}
$('form-buscar').addEventListener('submit', (e) => { e.preventDefault(); $('detalle').hidden = true; buscar($('buscar').value).catch((err) => aviso(err.message, true)); });
$('lista-usuarios').addEventListener('click', (e) => {
    const fila = e.target.closest('tr[data-uid]');
    if (fila) verUsuario(fila.dataset.uid).catch((err) => aviso(err.message, true));
});

async function verUsuario(uid) {
    const u = await pedir(`/admin/usuario/${encodeURIComponent(uid)}`);
    const d = u.datos || {}, rec = d.recursos || {};
    const jugadores = Object.keys(d.jugadores || {}).length;
    const el = $('detalle');
    el.hidden = false;
    el.innerHTML = `
      <div class="ja-detalle-top">
        <h2>${esc(d.nombre || '(sin nombre)')} ${u.bloqueado ? '<span class="ja-etq malo">Bloqueada</span>' : ''}</h2>
        <button class="ja-btn chico" data-accion="cerrar"><i class="fa-solid fa-xmark"></i></button>
      </div>
      <dl class="ja-datos">
        <dt>uid</dt><dd><code>${esc(u.uid)}</code></dd>
        <dt>Llave</dt><dd><code data-llave="${esc(u.llave)}">••••-••••-••••</code> <button class="ja-btn chico" data-accion="llave">Mostrar</button></dd>
        <dt>Creada</dt><dd>${fecha(d.creado)}</dd>
        <dt>Última subida</dt><dd>${fecha(u.ultimaSync)} · versión ${num(u.version)}</dd>
        <dt>Nivel</dt><dd>${num(d.nivelCuenta)} (${num(d.xpCuenta)} XP)</dd>
        <dt>Monedas / diamantes</dt><dd>${num(rec.monedas)} / ${num(rec.diamantes)}</dd>
        <dt>Jugadores</dt><dd>${num(jugadores)}</dd>
        <dt>Historia</dt><dd>nivel ${num(d.progreso?.historiaCapitulo)} · torre piso ${num(d.progreso?.torrePiso)}</dd>
        <dt>Club</dt><dd>${u.club ? `${esc(u.club.nombre)} (${esc(u.club.id)})` : '—'}</dd>
        <dt>Sobres (servidor)</dt><dd>${u.sobres ? `${num(u.sobres.gastado)} diamantes gastados · garantía ${num(u.sobres.contador)}` : '—'}</dd>
      </dl>
      <form class="ja-regalo" data-uid="${esc(u.uid)}">
        <h3><i class="fa-solid fa-gift"></i> Regalar recursos</h3>
        <p class="ja-sub">Le llega a su buzón y lo cobra la próxima vez que abra el gacha (no cuenta contra los topes por día).</p>
        <div class="ja-regalo-campos">${Object.keys(NOMBRE_REGALO).map(k => `<label>${esc(NOMBRE_REGALO[k])}<input type="number" min="0" max="${TOPE_REGALO[k]}" step="1" name="${k}" placeholder="0" inputmode="numeric"></label>`).join('')}</div>
        <label>Mensaje (opcional) <input name="mensaje" maxlength="140" placeholder="p. ej. ¡Gracias por jugar!"></label>
        <button class="ja-btn primario" type="submit"><i class="fa-solid fa-paper-plane"></i> Enviar regalo</button>
      </form>
      <h3>Regalos enviados</h3>
      <ul class="ja-regalos">${(u.regalos || []).length ? u.regalos.map(g => `<li><span>${esc(textoRegalo(g.recursos))}${g.mensaje ? ` · «${esc(g.mensaje)}»` : ''}<small>${fecha(g.creado)}</small></span>${g.cobrado ? `<span class="ja-etq">Cobrado ${fecha(g.cobrado)}</span>` : '<span class="ja-etq nuevo">En su buzón</span>'}</li>`).join('') : '<li class="ja-vacio">Todavía no le has regalado nada</li>'}</ul>
      <details><summary>Datos completos (JSON)</summary><pre>${esc(JSON.stringify(d, null, 2))}</pre></details>
      <div class="ja-acciones">
        <button class="ja-btn" data-accion="bloquear">${u.bloqueado ? '<i class="fa-solid fa-unlock"></i> Desbloquear' : '<i class="fa-solid fa-ban"></i> Bloquear'}</button>
        <button class="ja-btn peligro" data-accion="borrar"><i class="fa-solid fa-trash"></i> Borrar cuenta</button>
      </div>`;
    el.dataset.uid = u.uid;
    el.dataset.bloqueado = u.bloqueado ? '1' : '';
    el.dataset.nombre = d.nombre || '';
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

$('detalle').addEventListener('submit', async (e) => {
    const form = e.target.closest('.ja-regalo');
    if (!form) return;
    e.preventDefault();
    const datos = new FormData(form);
    const recursos = {};
    for (const k of Object.keys(NOMBRE_REGALO)) { const n = Number(datos.get(k) || 0); if (n) recursos[k] = Math.floor(n); }
    if (!Object.keys(recursos).length) return aviso('Pon al menos un recurso', true);
    const nombre = $('detalle').dataset.nombre || form.dataset.uid;
    if (!confirm(`¿Regalar a «${nombre}»: ${textoRegalo(recursos)}?`)) return;
    try {
        await pedir(`/admin/usuario/${encodeURIComponent(form.dataset.uid)}/regalo`, { metodo: 'POST', cuerpo: { recursos, mensaje: datos.get('mensaje') || '' } });
        aviso('Regalo enviado a su buzón');
        await verUsuario(form.dataset.uid);
    } catch (err) { aviso(err.message, true); }
});

$('detalle').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-accion]');
    if (!b) return;
    const el = $('detalle'), uid = el.dataset.uid;
    try {
        if (b.dataset.accion === 'cerrar') el.hidden = true;
        if (b.dataset.accion === 'llave') {
            const c = el.querySelector('[data-llave]');
            const ver = b.textContent === 'Mostrar';
            c.textContent = ver ? c.dataset.llave : '••••-••••-••••';
            b.textContent = ver ? 'Ocultar' : 'Mostrar';
        }
        if (b.dataset.accion === 'bloquear') {
            const bloquear = !el.dataset.bloqueado;
            const motivo = bloquear ? prompt(`¿Por qué bloqueas a «${el.dataset.nombre || uid}»? (queda en el registro)`) : '';
            if (motivo === null) return;
            await pedir(`/admin/usuario/${encodeURIComponent(uid)}/bloquear`, { metodo: 'POST', cuerpo: { bloqueado: bloquear, motivo } });
            aviso(bloquear ? 'Cuenta bloqueada: ya no puede entrar ni subir' : 'Cuenta desbloqueada');
            await verUsuario(uid);
            await buscar($('buscar').value);
        }
        if (b.dataset.accion === 'borrar') {
            const escrito = prompt(`Esto borra para siempre la cuenta «${el.dataset.nombre || uid}» (progreso, llave, sobres y club).\nPara confirmar escribe su uid:\n${uid}`);
            if (escrito === null) return;
            await pedir(`/admin/usuario/${encodeURIComponent(uid)}/borrar`, { metodo: 'POST', cuerpo: { confirmar: escrito.trim() } });
            aviso('Cuenta borrada');
            el.hidden = true;
            await buscar($('buscar').value);
        }
    } catch (err) { aviso(err.message, true); }
});

// ——— Clubes ———
async function cargarClubes() {
    const { clubes } = await pedir('/admin/clubes');
    $('lista-clubes').innerHTML = clubes.length ? clubes.map((c) => `
      <tr><td><code>${esc(c.id)}</code></td><td>${esc(c.nombre)}</td><td>${num(c.miembros)}</td><td><small>${esc(c.lider)}</small></td><td>${fecha(c.creado)}</td>
      <td><button class="ja-btn chico peligro" data-club="${esc(c.id)}" data-nombre="${esc(c.nombre)}"><i class="fa-solid fa-trash"></i></button></td></tr>`).join('')
        : '<tr><td colspan="6" class="ja-vacio">Todavía no hay clubes</td></tr>';
}
$('lista-clubes').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-club]');
    if (!b) return;
    const escrito = prompt(`Esto borra el club «${b.dataset.nombre}» y saca a todos sus miembros.\nPara confirmar escribe su código: ${b.dataset.club}`);
    if (escrito === null) return;
    try {
        await pedir(`/admin/club/${encodeURIComponent(b.dataset.club)}/borrar`, { metodo: 'POST', cuerpo: { confirmar: escrito.trim().toUpperCase() } });
        aviso('Club borrado');
        await cargarClubes();
    } catch (err) { aviso(err.message, true); }
});

// ——— Registro ———
async function cargarRegistro() {
    const { registro } = await pedir('/admin/registro');
    $('lista-registro').innerHTML = registro.length ? registro.map((r) => `
      <tr><td>${fecha(r.cuando)}</td><td>${esc(r.usuario)}</td><td>${esc(r.accion)}</td><td><small>${esc(r.detalle)}</small></td></tr>`).join('')
        : '<tr><td colspan="4" class="ja-vacio">Sin movimientos</td></tr>';
}

// ——— Catálogo de jugadores en Cloudflare ———
// Esta página lee Firebase (resumen/jugadores) una vez al abrir la pestaña y calcula el catálogo igual que
// el juego (calcularEstadisticas + armarCatalogo). El juego después solo lo baja del Worker.
const LOTE = 60;
let enNube = null, deFirebase = null;

async function catalogoDeFirebase() {
    const [{ cargarJugadores }, { calcularEstadisticas }, { armarCatalogo }] = await Promise.all([
        import('../datos.js'), import('../estadisticas.js'), import('../gacha/catalogo.js'),
    ]);
    const { jugadores: crudos } = await cargarJugadores();
    return armarCatalogo(calcularEstadisticas(crudos), crudos);
}

async function cargarCatalogo() {
    $('catalogo-progreso').textContent = '';
    enNube = await pedir('/admin/catalogo');
    pintarCatalogo();
    if (!deFirebase) {
        $('catalogo-estado').textContent += ' · Leyendo jugadores de Firebase…';
        try { deFirebase = await catalogoDeFirebase(); } catch (err) { aviso(`No se pudo leer Firebase: ${err.message}`, true); }
        pintarCatalogo();
    }
}

function pintarCatalogo() {
    const ids = new Set(enNube.jugadores.map(j => j.id));
    const nuevos = deFirebase ? deFirebase.filter(j => !ids.has(j.id)) : [];
    $('catalogo-estado').textContent = `En Cloudflare: ${enNube.total} jugadores${enNube.actualizado ? ` (última subida ${fecha(enNube.actualizado)})` : ' (todavía nada: el gacha usa los de Firebase)'}`
        + (deFirebase ? ` · En Firebase: ${deFirebase.length} (${nuevos.length} nuevos)` : '');
    $('btn-cat-nuevos').disabled = !nuevos.length;
    $('btn-cat-nuevos').innerHTML = `<i class="fa-solid fa-user-plus"></i> Guardar nuevos (${nuevos.length})`;
    $('btn-cat-todos').disabled = !deFirebase?.length;
    $('btn-cat-todos').innerHTML = `<i class="fa-solid fa-cloud-arrow-up"></i> Guardar todos (${deFirebase?.length || 0}, actualiza estadísticas)`;
    const filas = [...(deFirebase || []).map(j => ({ ...j, estado: ids.has(j.id) ? 'nube' : 'nuevo' })),
        ...enNube.jugadores.filter(j => !deFirebase?.some(f => f.id === j.id)).map(j => ({ ...j, estado: deFirebase ? 'solo' : 'nube' }))]
        .sort((a, b) => b.media - a.media);
    const etiqueta = { nube: '<span class="ja-etq">En Cloudflare</span>', nuevo: '<span class="ja-etq nuevo">Nuevo</span>', solo: '<span class="ja-etq fin">Ya no está en Firebase</span>' };
    const baseDe = new Map(enNube.jugadores.map(j => [j.id, j.base || 'C']));
    // Base: solo para los que ya están en Cloudflare (marca hasta dónde ascienden: UR o SSS)
    const selectBase = (j) => (ids.has(j.id)
        ? `<select class="ja-base" data-id="${esc(j.id)}" title="Llega hasta ${topeDeBase(baseDe.get(j.id))}">${BASES.map(b => `<option ${b === baseDe.get(j.id) ? 'selected' : ''}>${b}</option>`).join('')}</select> <small>hasta ${topeDeBase(baseDe.get(j.id))}</small>`
        : '<small>Guárdalo primero</small>');
    $('lista-catalogo').innerHTML = filas.length ? filas.map(j => `<tr><td><b>${esc(j.nombre)}</b><small>${esc(j.id)}</small></td><td>${num(j.media)}</td><td>${esc(ESTILOS[j.estilo]?.nombre || j.estilo || '')}</td><td>${selectBase(j)}</td><td>${etiqueta[j.estado]}</td></tr>`).join('')
        : '<tr><td colspan="5" class="ja-vacio">Sin jugadores</td></tr>';
}

async function subirCatalogo(modo) {
    const ids = new Set(enNube.jugadores.map(j => j.id));
    const lista = modo === 'nuevos' ? deFirebase.filter(j => !ids.has(j.id)) : deFirebase;
    if (!lista.length) return;
    if (modo === 'todos' && !confirm(`Se guardan los ${lista.length} jugadores con sus estadísticas de hoy. Los teléfonos bajarán el catálogo nuevo la próxima vez que abran el gacha. ¿Seguir?`)) return;
    $('btn-cat-nuevos').disabled = $('btn-cat-todos').disabled = true;
    let guardados = 0;
    try {
        for (let i = 0; i < lista.length; i += LOTE) {
            $('catalogo-progreso').textContent = `Subiendo ${Math.min(i + LOTE, lista.length)} de ${lista.length}…`;
            guardados += (await pedir('/admin/catalogo', { metodo: 'POST', cuerpo: { jugadores: lista.slice(i, i + LOTE), modo } })).guardados;
        }
        aviso(`Listo: ${guardados} jugadores guardados en Cloudflare`);
        $('catalogo-progreso').textContent = '';
        enNube = await pedir('/admin/catalogo');
    } catch (err) { aviso(err.message, true); $('catalogo-progreso').textContent = `Se detuvo: ${err.message}`; }
    pintarCatalogo();
}
$('btn-cat-nuevos').addEventListener('click', () => subirCatalogo('nuevos'));
$('lista-catalogo').addEventListener('change', async (e) => {
    const s = e.target.closest('select.ja-base');
    if (!s) return;
    s.disabled = true;
    try {
        await pedir('/admin/catalogo/base', { metodo: 'POST', cuerpo: { id: s.dataset.id, base: s.value } });
        const j = enNube.jugadores.find(x => x.id === s.dataset.id);
        if (j) j.base = s.value;
        aviso(`Base ${s.value}: llega hasta ${topeDeBase(s.value)}`);
    } catch (err) { aviso(err.message, true); }
    pintarCatalogo();
});
$('btn-cat-todos').addEventListener('click', () => subirCatalogo('todos'));

// ——— Eventos MVP ———
const categoriaElegida = () => document.querySelector('input[name="ev-cat"]:checked').value;
const aLocal = (ms) => { const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };
const deLocal = (texto) => new Date(texto).getTime();

function pintarPoderes(marcados = null) {
    const cat = categoriaElegida(), m = MVP[cat], abiertos = new Set(poderesDe(cat));
    const antes = marcados || [...document.querySelectorAll('#ev-poderes input:checked')].map(x => x.value);
    $('ev-reglas').textContent = `${cat}: nivel máximo ${m.nivelMaximo} · +${Math.round(m.porNivel * 100)} % de estadísticas por nivel (normal 1 %) · entrenar cuesta ×${m.costoEntrenar} · ${m.reclutar} fragmentos para reclutarlo · furia ×${m.furia} · hasta ${m.maxPoderes} poder(es).`;
    $('ev-poderes').innerHTML = '<legend>Poderes (de menos a más rotos)</legend>' + LISTA_PODERES_MVP.map((p, k) => {
        const d = PODERES_MVP[p], ok = abiertos.has(p);
        const titulo = k === 0 || PODERES_MVP[LISTA_PODERES_MVP[k - 1]].desde !== d.desde
            ? `<h3 class="ja-grupo">Desde ${d.desde} · ${LISTA_PODERES_MVP.filter(x => PODERES_MVP[x].desde === d.desde).length} poderes${ok ? '' : ' (no para esta categoría)'}</h3>` : '';
        return `${titulo}<label class="${ok ? '' : 'bloqueado'}"><input type="checkbox" value="${p}" ${ok ? '' : 'disabled'} ${ok && antes.includes(p) ? 'checked' : ''}>
          <span><i class="fa-solid ${d.icono}"></i> ${esc(d.nombre)}<span class="tier">desde ${d.desde}</span><small>${esc(d.detalle)}</small></span></label>`;
    }).join('');
    limitarPoderes();
}
function limitarPoderes() {
    const max = MVP[categoriaElegida()].maxPoderes, abiertos = new Set(poderesDe(categoriaElegida()));
    const marcados = document.querySelectorAll('#ev-poderes input:checked').length;
    document.querySelectorAll('#ev-poderes input').forEach(x => { x.disabled = !abiertos.has(x.value) || (!x.checked && marcados >= max); });
}
document.querySelectorAll('input[name="ev-cat"]').forEach(x => x.addEventListener('change', () => pintarPoderes()));
$('ev-poderes').addEventListener('change', limitarPoderes);

function limpiarEvento() {
    const ahora = Date.now();
    $('form-evento').reset();
    $('ev-id').readOnly = false;
    $('ev-inicio').value = aLocal(ahora);
    $('ev-fin').value = aLocal(ahora + 7 * 86400000);
    setTimeout(() => pintarPoderes([]), 0);
}
$('ev-limpiar').addEventListener('click', (e) => { e.preventDefault(); limpiarEvento(); });

async function cargarEventos() {
    enNube = await pedir('/admin/catalogo');
    const jugadores = [...enNube.jugadores].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    const actual = $('ev-jugador').value;
    $('ev-jugador').innerHTML = jugadores.length ? jugadores.map(j => `<option value="${esc(j.id)}">${esc(j.nombre)} · media ${num(j.media)}</option>`).join('')
        : '<option value="">Primero guarda el catálogo en Cloudflare</option>';
    if (actual) $('ev-jugador').value = actual;
    if (!$('ev-inicio').value) limpiarEvento(); else pintarPoderes();
    const nombre = new Map(enNube.jugadores.map(j => [j.id, j.nombre]));
    const ahora = Date.now();
    $('lista-eventos').innerHTML = enNube.eventos.length ? enNube.eventos.map(e => {
        const estado = e.fin <= ahora ? '<span class="ja-etq fin">Terminado</span>' : e.inicio > ahora ? '<span class="ja-etq nuevo">Próximo</span>' : '<span class="ja-etq curso">En curso</span>';
        return `<tr><td><b>${esc(e.nombre)}</b><small>${esc(e.id)}</small></td><td>${esc(nombre.get(e.jugador) || e.jugador)} <span class="ja-etq curso">${esc(e.categoria)}</span></td>
          <td><small>${e.poderes.map(p => esc(PODERES_MVP[p]?.nombre || p)).join('<br>')}</small></td><td><small>${fecha(e.inicio)}<br>${fecha(e.fin)}</small></td><td>${estado}</td>
          <td><button class="ja-btn chico" data-ev="editar" data-id="${esc(e.id)}"><i class="fa-solid fa-pen"></i></button>
            ${e.inicio > ahora ? `<button class="ja-btn chico peligro" data-ev="borrar" data-id="${esc(e.id)}"><i class="fa-solid fa-trash"></i></button>`
              : e.fin > ahora ? `<button class="ja-btn chico peligro" data-ev="terminar" data-id="${esc(e.id)}">Terminar</button>` : ''}</td></tr>`;
    }).join('') : '<tr><td colspan="6" class="ja-vacio">Sin eventos MVP</td></tr>';
}

$('form-evento').addEventListener('submit', async (e) => {
    e.preventDefault();
    const evento = {
        id: $('ev-id').value.trim().toLowerCase(), nombre: $('ev-nombre').value.trim(), jugador: $('ev-jugador').value, categoria: categoriaElegida(),
        poderes: [...document.querySelectorAll('#ev-poderes input:checked')].map(x => x.value),
        inicio: deLocal($('ev-inicio').value), fin: deLocal($('ev-fin').value),
    };
    try {
        await pedir('/admin/evento', { metodo: 'POST', cuerpo: evento });
        aviso(`Evento «${evento.nombre}» guardado`);
        limpiarEvento();
        await cargarEventos();
    } catch (err) { aviso(err.message, true); }
});

$('lista-eventos').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-ev]');
    if (!b) return;
    const ev = enNube.eventos.find(x => x.id === b.dataset.id);
    if (!ev) return;
    try {
        if (b.dataset.ev === 'editar') {
            $('ev-id').value = ev.id; $('ev-id').readOnly = true;
            $('ev-nombre').value = ev.nombre; $('ev-jugador').value = ev.jugador;
            document.querySelector(`input[name="ev-cat"][value="${ev.categoria}"]`).checked = true;
            $('ev-inicio').value = aLocal(ev.inicio); $('ev-fin').value = aLocal(ev.fin);
            pintarPoderes(ev.poderes);
            $('form-evento').scrollIntoView({ behavior: 'smooth' });
            return;
        }
        const texto = b.dataset.ev === 'borrar' ? `¿Borrar el evento «${ev.nombre}»? Todavía no empieza.` : `¿Terminar ahora «${ev.nombre}»? Quienes ya tienen al MVP lo conservan.`;
        if (!confirm(texto)) return;
        await pedir(`/admin/evento/${ev.id}/${b.dataset.ev}`, { metodo: 'POST' });
        aviso(b.dataset.ev === 'borrar' ? 'Evento borrado' : 'Evento terminado');
        await cargarEventos();
    } catch (err) { aviso(err.message, true); }
});

if (sesion) mostrarPanel();
