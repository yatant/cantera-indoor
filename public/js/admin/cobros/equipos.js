// Cobros · Equipos (admin/cobros/equipos): estado de cuenta de cada equipo (inscripción + arbitraje
// por partido jugado − pagos) y cobrar. Igual que EquiposCobros.kt. Ver COBROS.md.
import { crearPagina, guardado, guardar } from '../comun/marco.js';
import { escucharTorneosActivos } from '../comun/liga.js';
import { escucharCobrosDelTorneo, estadosDeCuenta, porCobrar, mensajeAdeudos } from './datos.js';
import { usarCobros } from './comun.js';
import { dinero } from '../tienda/resumen.js';
import { canchaDe } from '../../public-index/canchas.js';

const { reactive, computed, watch } = Vue;
const cobra = (t) => (t.cuotas?.inscripcionCent || 0) > 0 || (t.cuotas?.arbitrajeCent || 0) > 0;

crearPagina({
    seccion: 'cobros', sub: 'equipos',
    setup(ctx) {
        const { msj, avisar, alEntrar } = ctx;
        const cob = usarCobros(ctx);
        const s = reactive({ torneos: null, torneoId: guardado('cobros-torneo', null), cobros: null, abierto: null });
        let quitarCobros = null, escuchando;

        // Escucha los cobros del torneo elegido. Se llama al llegar los torneos (el torneo guardado puede no
        // cambiar, así que un watch solo no basta) y al elegir otro torneo.
        function escucharCobros(id) {
            if (id === escuchando) return;
            quitarCobros?.(); quitarCobros = null; escuchando = id; s.cobros = null;
            if (!id) return;
            guardar('cobros-torneo', id);
            quitarCobros = escucharCobrosDelTorneo(id, (l) => (s.cobros = l), (e) => { s.cobros = []; avisar(msj(e), true); });
        }
        alEntrar(() => [
            escucharTorneosActivos((l) => {
                s.torneos = l.sort((a, b) => (cobra(b) - cobra(a)) || a.nombre.toLowerCase().localeCompare(b.nombre.toLowerCase(), 'es'));
                if (!s.torneos.some(t => t.id === s.torneoId)) s.torneoId = s.torneos[0]?.id || null;
                escucharCobros(s.torneoId);
            }, (e) => { s.torneos = []; avisar('No se pudieron cargar los torneos: ' + msj(e), true); }),
            () => { quitarCobros?.(); quitarCobros = null; escuchando = undefined; s.torneos = null; },
        ]);
        watch(() => s.torneoId, (id) => s.torneos && escucharCobros(id));

        const torneo = computed(() => s.torneos?.find(t => t.id === s.torneoId) || null);
        const estados = computed(() => (torneo.value && s.cobros ? estadosDeCuenta(torneo.value, s.cobros) : null));

        function cobrarA(e) {
            const t = torneo.value;
            cob.abrirCobro({
                titulo: `Cobrar a ${e.equipo}`,
                pagador: { torneoId: t.id, torneoNombre: t.nombre, equipo: e.equipo },
                conceptos: !e.pagos.some(p => p.concepto === 'inscripcion') && t.cuotas.inscripcionCent > 0 ? ['inscripcion', 'arbitraje', 'abono'] : ['arbitraje', 'abono'],
                sugeridoCent: Math.max(0, e.saldoCent),
                saldoTras: (monto) => e.saldoCent - monto,
            });
        }
        async function compartirAdeudos() {
            const t = mensajeAdeudos(torneo.value, estados.value);
            try {
                if (navigator.share) await navigator.share({ text: t });
                else { await navigator.clipboard.writeText(t); avisar('Adeudos copiados; pégalos en WhatsApp'); }
            } catch { /* cancelado */ }
        }

        return { ...cob, s, torneo, estados, porCobrar, cobrarA, compartirAdeudos, dinero, canchaDe, cobra };
    },
});
