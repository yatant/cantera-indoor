// Cuenta · Errores de la web (admin/cuenta/errores): fallos de JavaScript de la web, la TV y el panel. Solo admin.
// Los escribe public/js/errores-web-enviar.js. Igual que ErroresWebDialog.kt de la app.
import { crearPagina } from '../comun/marco.js';
import { confirmar } from '../comun/dialogo.js';
import { agruparErrores } from '../../errores-web-calc.js';
import { leerErroresWeb, quitarErroresWeb } from './datos.js';

const { reactive, computed } = Vue;

crearPagina({
    seccion: 'cuenta', sub: 'errores',
    setup({ msj, avisar, alEntrar }) {
        const s = reactive({ docs: [], cargando: true, quitando: false, error: '' });
        const errores = computed(() => agruparErrores(s.docs));
        async function cargar() {
            s.cargando = true; s.error = '';
            try { s.docs = await leerErroresWeb(); } catch (e) { s.error = msj(e); } finally { s.cargando = false; }
        }
        alEntrar(() => { cargar(); });
        async function quitar(e) {
            if (!await confirmar('Se borra de la lista. Si vuelve a fallar, aparecerá otra vez.', { titulo: '¿Ya se arregló este error?', boton: 'Borrar de la lista' })) return;
            s.quitando = true;
            try { await quitarErroresWeb(e.ids); s.docs = s.docs.filter(d => !e.ids.includes(d.id)); }
            catch (x) { avisar(msj(x), true); } finally { s.quitando = false; }
        }
        return { s, errores, cargar, quitar };
    },
});
