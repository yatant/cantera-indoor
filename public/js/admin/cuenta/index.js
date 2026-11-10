// Cuenta · Mi cuenta (admin/cuenta): nombre, contraseña y cerrar sesión. La ven todos los roles.
import { crearPagina } from '../comun/marco.js';
import { salir } from '../comun/firebase.js';
import { ROLES, PASSWORD_MINIMO, cambiarMiNombre, cambiarPassword, enviarRestablecer } from './datos.js';

const { reactive } = Vue;

crearPagina({
    seccion: 'cuenta', sub: 'index',
    setup({ ses, msj, avisar, usuario }) {
        const s = reactive({ nombre: null, password: null });

        const editarNombre = () => (s.nombre = { valor: usuario().nombre, error: '', enviando: false });
        async function guardarNombre() {
            const d = s.nombre;
            if (!d.valor.trim()) { d.error = 'Escribe tu nombre.'; return; }
            d.enviando = true;
            try { await cambiarMiNombre(usuario().uid, d.valor); s.nombre = null; avisar('Nombre actualizado'); }
            catch (e) { d.error = msj(e); d.enviando = false; }
        }

        const abrirPassword = () => (s.password = { actual: '', nueva: '', confirmacion: '', error: '', enviando: false });
        async function guardarPassword() {
            const d = s.password;
            d.error = !d.actual ? 'Escribe tu contraseña actual.'
                : d.nueva.length < PASSWORD_MINIMO ? `La contraseña debe tener al menos ${PASSWORD_MINIMO} caracteres.`
                : d.nueva !== d.confirmacion ? 'Las contraseñas no coinciden.' : '';
            if (d.error) return;
            d.enviando = true;
            try { await cambiarPassword(d.actual, d.nueva); s.password = null; avisar('Contraseña actualizada'); }
            catch (e) {
                d.error = ['auth/invalid-credential', 'auth/wrong-password'].includes(e.code) ? 'La contraseña actual no es correcta.' : msj(e);
                d.enviando = false;
            }
        }
        async function restablecerme() {
            try { await enviarRestablecer(usuario().email); avisar(`Te enviamos un correo a ${usuario().email} para elegir una contraseña nueva`); }
            catch (e) { avisar(msj(e), true); }
        }

        const inicial = (n) => (n || '?').trim().charAt(0).toUpperCase();
        return { s, ses, ROLES, editarNombre, guardarNombre, abrirPassword, guardarPassword, restablecerme, salir, inicial };
    },
});
