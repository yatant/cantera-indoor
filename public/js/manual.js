// Manual de usuario (public/manual.html): pide iniciar sesión y muestra solo las secciones del rol
// del usuario (`usuarios/{uid}.rol`). Sin sesión se puede ver la guía pública.
//
// Cada bloque del manual lleva data-roles="admin arbitro cajero publico". Ocultar no es seguridad:
// el manual no tiene datos privados; los permisos reales están en firestore.rules.
import { app, db } from './firebase-config.js';
import { doc, getDoc, connectFirestoreEmulator } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
import {
    getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, sendPasswordResetEmail, connectAuthEmulator,
} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';

const auth = getAuth(app);
let observadorToc = null;

// Desarrollo: http://localhost:5050/manual?emulador usa los emuladores locales.
if (['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).has('emulador')) {
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
}

const ROLES = {
    admin:   { nombre: 'Administrador', icono: 'fa-user-shield', titulo: 'Manual del administrador',
               intro: 'Todo lo que puedes hacer en la app Android y en la web: torneos, jornada, partidos, jugadores, tienda, escuelita y usuarios.' },
    arbitro: { nombre: 'Árbitro', icono: 'fa-flag', titulo: 'Manual del árbitro',
               intro: 'Cómo llevar el marcador de los partidos en la app: asistencia, goles, faltas, tarjetas, refuerzos, TV y resultado final.' },
    cajero:  { nombre: 'Cajero', icono: 'fa-cash-register', titulo: 'Manual del cajero',
               intro: 'Cómo cobrar en la caja de la app, también sin internet.' },
    publico: { nombre: 'Público', icono: 'fa-futbol', titulo: 'Guía para jugadores y público',
               intro: 'Cómo seguir tus torneos, resultados y estadísticas en la web de La Cantera Indoor.' },
};

const $ = (id) => document.getElementById(id);
const vistas = ['vista-cargando', 'vista-login', 'vista-manual'];
const mostrarVista = (id) => vistas.forEach(v => { $(v).hidden = v !== id; });

let modoPublico = false;

function mensaje(texto, tipo = 'error') {
    const el = $('login-msg');
    el.textContent = texto;
    el.className = `msg ${tipo}`;
    el.hidden = !texto;
}

function textoError(e) {
    switch (e?.code) {
        case 'auth/invalid-credential':
        case 'auth/wrong-password':
        case 'auth/user-not-found':
        case 'auth/invalid-email':
            return 'Correo o contraseña incorrectos.';
        case 'auth/too-many-requests':
            return 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.';
        case 'auth/network-request-failed':
            return 'Sin conexión. Revisa tu internet.';
        default:
            return 'No se pudo iniciar sesión. Inténtalo de nuevo.';
    }
}

/** Muestra solo lo que corresponde al rol y arma el índice. */
function pintarManual(rol, usuario) {
    const info = ROLES[rol];
    document.querySelectorAll('[data-roles]').forEach(el => {
        el.hidden = !el.dataset.roles.split(/\s+/).includes(rol);
    });

    $('manual-titulo').textContent = info.titulo;
    $('manual-intro').textContent = info.intro;
    document.title = `${info.titulo} · Cantera`;

    const toc = $('toc');
    toc.replaceChildren();
    document.querySelectorAll('#contenido > section').forEach(sec => {
        if (sec.hidden) return;
        const a = document.createElement('a');
        a.href = `#${sec.id}`;
        a.textContent = sec.dataset.titulo;
        toc.append(a);
    });
    // El índice marca la sección que se está leyendo
    observadorToc?.disconnect();
    observadorToc = new IntersectionObserver((entradas) => {
        const visible = entradas.filter(e => e.isIntersecting).sort((x, y) => x.boundingClientRect.top - y.boundingClientRect.top)[0];
        if (!visible) return;
        toc.querySelectorAll('a').forEach(a => {
            const es = a.getAttribute('href') === '#' + visible.target.id;
            a.classList.toggle('actual', es);
            if (es) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
        });
    }, { rootMargin: '-90px 0px -60% 0px' });
    document.querySelectorAll('#contenido > section').forEach(sec => { if (!sec.hidden) observadorToc.observe(sec); });

    $('barra-usuario').hidden = !usuario;
    $('barra-publico').hidden = !!usuario;
    if (usuario) {
        $('usuario-nombre').textContent = usuario.nombre;
        $('usuario-rol').innerHTML = `<i class="fa-solid ${info.icono}"></i> ${info.nombre}`;
    }
    document.dispatchEvent(new CustomEvent('manual:rol', { detail: { rol, usuario } }));
    mostrarVista('vista-manual');
    if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
}

onAuthStateChanged(auth, async (user) => {
    if (!user) {
        $('aviso-sin-acceso').hidden = true;
        if (modoPublico) pintarManual('publico', null);
        else mostrarVista('vista-login');
        return;
    }
    mostrarVista('vista-cargando');
    let perfil = null;
    try {
        const snap = await getDoc(doc(db, 'usuarios', user.uid));
        perfil = snap.exists() ? snap.data() : null;
    } catch (e) {
        console.error('No se pudo leer el perfil', e);
    }
    const activo = perfil?.activo === true && ROLES[perfil.rol] && perfil.rol !== 'publico';
    $('aviso-sin-acceso').hidden = !!activo;
    pintarManual(activo ? perfil.rol : 'publico', { nombre: perfil?.nombre || user.email });
});

$('form-login').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const btn = $('btn-entrar');
    btn.disabled = true;
    btn.textContent = 'Entrando…';
    mensaje('');
    try {
        await signInWithEmailAndPassword(auth, $('login-email').value.trim(), $('login-password').value);
        $('login-password').value = '';
    } catch (e) {
        mensaje(textoError(e));
    } finally {
        btn.disabled = false;
        btn.textContent = 'Entrar';
    }
});

$('btn-olvide').addEventListener('click', async () => {
    const email = $('login-email').value.trim();
    if (!email) return mensaje('Escribe tu correo arriba y vuelve a tocar «Olvidé mi contraseña».');
    try {
        await sendPasswordResetEmail(auth, email);
        mensaje('Te enviamos un correo para cambiar tu contraseña.', 'ok');
    } catch (e) {
        mensaje(e?.code === 'auth/invalid-email' ? 'Ese correo no es válido.' : 'No se pudo enviar el correo. Revisa el correo e inténtalo de nuevo.');
    }
});

$('btn-publico').addEventListener('click', () => {
    modoPublico = true;
    pintarManual('publico', null);
});

$('btn-ir-login').addEventListener('click', () => {
    modoPublico = false;
    history.replaceState(null, '', location.pathname + location.search);
    mostrarVista('vista-login');
    $('barra-publico').hidden = true;
});

$('btn-salir').addEventListener('click', () => {
    modoPublico = false;
    signOut(auth);
});

$('btn-imprimir').addEventListener('click', () => window.print());

// /manual?publico abre directo la guía pública (para enlazarla desde la web).
if (new URLSearchParams(location.search).has('publico')) modoPublico = true;
