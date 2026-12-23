// Cuenta · Mi cuenta (admin/cuenta): nombre, contraseña y cerrar sesión. La ven todos los roles.
// Los admins además crean su PIN de cortesías (igual que CuentaScreen/PinCortesiaDialog en la app)
// y escriben el WhatsApp del negocio que sale en la web pública (igual que ContactoSeccion.kt).
import { fijarError } from '../comun/campos.js';
import { saludo as saludoDe } from '../comun/visual.js';
import { confirmar } from '../comun/dialogo.js';
import { crearPagina } from '../comun/marco.js';
import { salir } from '../comun/firebase.js';
import { ROLES, PASSWORD_MINIMO, cambiarMiNombre, cambiarPassword, enviarRestablecer } from './datos.js';
import { escucharPines, guardarPin, quitarPin } from '../tienda/datos.js';
import { datosPin, errorPinNuevo } from '../tienda/cortesias-calc.js';
import { db } from '../comun/firebase.js';
import { doc, setDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js';
// Lecturas medidas por módulo (?medir → lecturasPanel() en la consola)
import { onSnapshot } from '../comun/lecturas.js';
import { RUTA_CONTACTO, contactoDe, errorTelefono, limpiarTelefono, telefonoBonito } from '../../public-index/contacto.js';
import { RUTA_VERSION_APP, versionDe, esObligatoria, errorVersion, numeroVersion, minimaAlGuardar } from './version-app.js';

/** Campos de cambiar contraseña que llevan su error debajo (comun/campos.js); «password» es la nueva. */
const CAMPOS_PASSWORD = ['actual', 'password', 'confirmacion'];
const { reactive, computed } = Vue;

crearPagina({
    seccion: 'cuenta', sub: 'index',
    setup({ ses, msj, avisar, usuario, alEntrar }) {
        const s = reactive({ nombre: null, password: null, pines: [], pin: null, contacto: { cargando: true, whatsapp: '', texto: '', error: '', campo: '', enviando: false },
            app: { cargando: true, publicada: versionDe(null), version: '', nombre: '', enlace: '', obligatoria: false, error: '', campo: '', enviando: false } });
        const esAdmin = computed(() => usuario()?.rol === 'admin');
        alEntrar((u) => (u.rol === 'admin' ? escucharPines((l) => (s.pines = l)) : null));

        // ---------- WhatsApp del negocio (publico/contacto) ----------
        const refContacto = doc(db, ...RUTA_CONTACTO);
        alEntrar((u) => (u.rol === 'admin' ? onSnapshot(refContacto, (snap) => {
            const c = s.contacto, primera = c.cargando;
            c.whatsapp = contactoDe(snap.data()).whatsapp;
            if (primera) c.texto = telefonoBonito(c.whatsapp);
            c.cargando = false;
        }, (e) => { s.contacto.cargando = false; avisar(msj(e), true); }) : null));
        async function guardarContacto() {
            const c = s.contacto;
            fijarError(c, errorTelefono(c.texto), ['telefono']);
            if (c.error) return;
            c.enviando = true;
            try {
                const whatsapp = limpiarTelefono(c.texto);
                await setDoc(refContacto, { whatsapp, actualizado: serverTimestamp(), actualizadoPor: usuario().uid });
                avisar(whatsapp ? 'WhatsApp guardado' : 'Se quitó el WhatsApp de la web');
            } catch (e) { fijarError(c, msj(e), []); }
            c.enviando = false;
        }

        // ---------- Versión de la app Android (sistema/app, igual que VersionAppSeccion.kt) ----------
        const refVersion = doc(db, ...RUTA_VERSION_APP);
        alEntrar((u) => (u.rol === 'admin' ? onSnapshot(refVersion, (snap) => {
            const a = s.app, primera = a.cargando, v = versionDe(snap.data());
            a.publicada = v;
            if (primera && v.ultima) Object.assign(a, { version: String(v.ultima), nombre: v.nombre, enlace: v.enlace, obligatoria: esObligatoria(v) });
            a.cargando = false;
        }, (e) => { s.app.cargando = false; avisar(msj(e), true); }) : null));
        async function guardarVersion() {
            const a = s.app;
            fijarError(a, errorVersion(a.version, a.nombre, a.enlace), ['version', 'nombre', 'enlace']);
            if (a.error || a.enviando) return;
            const ultima = numeroVersion(a.version), nombre = a.nombre.trim(), obligatoria = a.obligatoria;
            if (obligatoria && !await confirmar(`Los teléfonos con una versión menor al número ${ultima} no podrán usar la app hasta instalar la ${nombre}. Revisa que ese archivo ya esté listo para descargar.`,
                { titulo: '¿Obligar a actualizar?', boton: 'Obligar', peligro: true })) return;
            a.enviando = true;
            try {
                await setDoc(refVersion, {
                    ultima, minima: minimaAlGuardar(a.publicada.minima, ultima, obligatoria), nombre, enlace: a.enlace.trim(),
                    actualizado: serverTimestamp(), actualizadoPor: usuario().uid,
                });
                avisar(obligatoria ? 'Actualización obligatoria publicada' : 'Aviso de versión publicado');
            } catch (e) { fijarError(a, msj(e), []); }
            a.enviando = false;
        }
        const miPin = computed(() => s.pines.find(p => p.id === usuario()?.uid) || null);
        const otrosPines = computed(() => s.pines.filter(p => p.id !== usuario()?.uid).sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es')));

        const abrirPin = () => (s.pin = { pin: '', confirmacion: '', error: '', enviando: false });
        async function guardarMiPin() {
            const d = s.pin;
            fijarError(d, errorPinNuevo(d.pin, d.confirmacion), ['pin', 'confirmacion']);
            if (d.error) return;
            d.enviando = true;
            try {
                const nuevo = !miPin.value;
                await guardarPin(usuario(), await datosPin(d.pin, usuario().nombre), nuevo);
                s.pin = null; avisar(nuevo ? 'PIN de cortesías creado' : 'PIN de cortesías cambiado');
            } catch (e) { fijarError(d, msj(e), []); d.enviando = false; }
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
            if (!d.valor.trim()) { fijarError(d, 'Escribe tu nombre.', ['nombre']); return; }
            d.enviando = true;
            try { await cambiarMiNombre(usuario().uid, d.valor); s.nombre = null; avisar('Nombre actualizado'); }
            catch (e) { fijarError(d, msj(e), []); d.enviando = false; }
        }

        const abrirPassword = () => (s.password = { actual: '', nueva: '', confirmacion: '', error: '', enviando: false });
        async function guardarPassword() {
            const d = s.password;
            fijarError(d, !d.actual ? 'Escribe tu contraseña actual.'
                : d.nueva.length < PASSWORD_MINIMO ? `La contraseña debe tener al menos ${PASSWORD_MINIMO} caracteres.`
                : d.nueva !== d.confirmacion ? 'Las contraseñas no coinciden.' : '', CAMPOS_PASSWORD);
            if (d.error) return;
            d.enviando = true;
            try { await cambiarPassword(d.actual, d.nueva); s.password = null; avisar('Contraseña actualizada'); }
            catch (e) {
                fijarError(d, ['auth/invalid-credential', 'auth/wrong-password'].includes(e.code) ? 'La contraseña actual no es correcta.' : msj(e), CAMPOS_PASSWORD);
                d.enviando = false;
            }
        }
        async function restablecerme() {
            try { await enviarRestablecer(usuario().email); avisar(`Te enviamos un correo a ${usuario().email} para elegir una contraseña nueva`); }
            catch (e) { avisar(msj(e), true); }
        }

        // Saludo según la hora (comun/visual.js; en la app, Visual.saludo)
        const saludo = saludoDe(new Date().getHours());
        return {
            s, ses, ROLES, editarNombre, guardarNombre, abrirPassword, guardarPassword, restablecerme, salir, saludo,
            esAdmin, miPin, otrosPines, abrirPin, guardarMiPin, quitar, guardarContacto, telefonoBonito, guardarVersion, esObligatoria,
        };
    },
});
