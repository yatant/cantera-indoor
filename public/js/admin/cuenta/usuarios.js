// Cuenta · Usuarios (admin/cuenta/usuarios): alta de cuentas, roles y desactivar. Solo admin.
import { crearPagina } from '../comun/marco.js';
import { fijarError } from '../comun/campos.js';
import {
    ROLES, PASSWORD_MINIMO, correoValido, nombreVisible, escucharUsuarios, crearUsuario, actualizarUsuario, enviarRestablecer,
} from './datos.js';

const { reactive } = Vue;
/** Campos del alta que pueden llevar su error debajo (comun/campos.js). */
const CAMPOS_NUEVO = ['nombre', 'email', 'password'];

crearPagina({
    seccion: 'cuenta', sub: 'usuarios',
    setup({ msj, avisar, alEntrar, usuario }) {
        const s = reactive({ lista: [], cargando: true, nuevo: null, editando: null });

        alEntrar(() => escucharUsuarios((l) => { s.lista = l; s.cargando = false; },
            (e) => { s.cargando = false; avisar('No se pudieron cargar los usuarios: ' + msj(e), true); }));

        const abrirNuevo = () => (s.nuevo = { nombre: '', email: '', password: '', rol: 'arbitro', error: '', enviando: false });
        async function guardarNuevo() {
            const d = s.nuevo, email = d.email.trim().toLowerCase();
            fijarError(d, !d.nombre.trim() ? 'Escribe el nombre.'
                : !correoValido(email) ? 'Escribe un correo válido.'
                : s.lista.some(u => u.email === email) ? 'Ya hay un usuario con ese correo.'
                : d.password.length < PASSWORD_MINIMO ? `La contraseña debe tener al menos ${PASSWORD_MINIMO} caracteres.` : '', CAMPOS_NUEVO);
            if (d.error) return;
            d.enviando = true;
            try {
                await crearUsuario({ email, password: d.password, nombre: d.nombre, rol: d.rol }, usuario().uid);
                avisar(`Usuario ${d.nombre.trim()} creado como ${ROLES[d.rol].label.toLowerCase()}`);
                s.nuevo = null;
            } catch (e) {
                fijarError(d, e.code === 'auth/email-already-in-use' ? 'Ese correo ya tiene una cuenta.' : e.code === 'auth/weak-password' ? 'La contraseña es muy débil.' : msj(e), CAMPOS_NUEVO);
                d.enviando = false;
            }
        }

        const editar = (u) => (s.editando = { u, nombre: u.nombre || '', rol: u.rol, activo: u.activo !== false, esYo: u.id === usuario().uid, error: '', enviando: false });
        async function guardarEdicion() {
            const d = s.editando;
            if (!d.nombre.trim()) { fijarError(d, 'Escribe el nombre.', ['nombre']); return; }
            d.enviando = true;
            try {
                const antes = { ...d.u, activo: d.u.activo !== false };
                await actualizarUsuario({ uid: d.u.id, email: d.u.email, nombre: d.nombre, rol: d.rol, activo: d.activo }, antes, usuario());
                avisar('Cambios guardados'); s.editando = null;
            } catch (e) { fijarError(d, msj(e), []); d.enviando = false; }
        }
        async function restablecer(u) {
            try { await enviarRestablecer(u.email); avisar(`Se envió a ${u.email} un correo para elegir contraseña nueva`); }
            catch (e) { avisar(msj(e), true); }
        }

        return { s, ROLES, nombreVisible, abrirNuevo, guardarNuevo, editar, guardarEdicion, restablecer, yo: () => usuario().uid };
    },
});
