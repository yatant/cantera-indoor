// Panel del administrador del juego gacha (/juego/admin/). Habla con las rutas /admin del Worker
// (gacha-worker/src/admin.js). El token de administrador se guarda solo en la pestaña (sessionStorage):
// al cerrarla hay que volver a entrar. La contraseña nunca se guarda.
import { urlApi } from '../gacha/config.js';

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
const CARGAR = { estado: cargarEstado, usuarios: () => buscar($('buscar').value), clubes: cargarClubes, registro: cargarRegistro };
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

if (sesion) mostrarPanel();
