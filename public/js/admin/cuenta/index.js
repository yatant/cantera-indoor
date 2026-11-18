// Cuenta · Mi cuenta (admin/cuenta): nombre, contraseña y cerrar sesión. La ven todos los roles.
// Los admins además crean su PIN de cortesías (igual que CuentaScreen/PinCortesiaDialog en la app).
import { confirmar } from '../comun/dialogo.js';
import { crearPagina } from '../comun/marco.js';
import { salir } from '../comun/firebase.js';
import { ROLES, PASSWORD_MINIMO, cambiarMiNombre, cambiarPassword, enviarRestablecer } from './datos.js';
import { escucharPines, guardarPin, quitarPin } from '../tienda/datos.js';
import { datosPin, errorPinNuevo } from '../tienda/cortesias-calc.js';

const { reactive, computed } = Vue;

crearPagina({
    seccion: 'cuenta', sub: 'index',
    setup({ ses, msj, avisar, usuario, alEntrar }) {
        const s = reactive({ nombre: null, password: null, pines: [], pin: null });
        const esAdmin = computed(() => usuario()?.rol === 'admin');
        alEntrar((u) => (u.rol === 'admin' ? escucharPines((l) => (s.pines = l)) : null));
        const miPin = computed(() => s.pines.find(p => p.id === usuario()?.uid) || null);
        const otrosPines = computed(() => s.pines.filter(p => p.id !== usuario()?.uid).sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es')));

        const abrirPin = () => (s.pin = { pin: '', confirmacion: '', error: '', enviando: false });
        async function guardarMiPin() {
            const d = s.pin;
            d.error = errorPinNuevo(d.pin, d.confirmacion);
            if (d.error) return;
            d.enviando = true;
            try {
                const nuevo = !miPin.value;
                await guardarPin(usuario(), await datosPin(d.pin, usuario().nombre), nuevo);
                s.pin = null; avisar(nuevo ? 'PIN de cortesías creado' : 'PIN de cortesías cambiado');
            } catch (e) { d.error = msj(e); d.enviando = false; }
        }
        async function quitar(p) {
            const mio = p.id === usuario().uid;
            if (!await confirmar(mio ? 'Ya no podrás autorizar cortesías hasta crear otro.' : 'Tendrá que crear uno nuevo.',
                { titulo: mio ? '¿Quitar tu PIN?' : `¿Quitar el PIN de ${p.nombre}?`, boton: 'Quitar', peligro: true })) return;
            try { await quitarPin(p.id, p.nombre, usuario()); avisar(mio ? 'Quitaste tu PIN de cortesías' : `Se quitó el PIN de ${p.nombre}`); }
            catch (e) { avisar(msj(e), true); }
        }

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
        return {
            s, ses, ROLES, editarNombre, guardarNombre, abrirPassword, guardarPassword, restablecerme, salir, inicial,
            esAdmin, miPin, otrosPines, abrirPin, guardarMiPin, quitar,
        };
    },
});
