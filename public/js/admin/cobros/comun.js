// Cobros: lo que comparten Equipos, Rentas, Pádel e Historial: cobrar, recibo y cancelar un cobro.
import { CONCEPTOS, METODOS_PAGO, folio, deQuien, registrarCobro, cancelarCobro, escucharTurnoAbierto } from './datos.js';
import { ultimoMetodo, guardarMetodo, vibrar } from '../comun/gestos.js';
import { horaYCanchaPadel } from './padel-calc.js';
import { dinero, parseCentavos, centavosATexto } from '../tienda/resumen.js';

const { reactive } = Vue;

const fechaRecibo = (dia) => (dia ? new Date(dia + 'T12:00').toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' }) : '');

/** Datos del recibo de un cobro. [saldoCent]: lo que queda debiendo (solo equipos). */
export const reciboDe = (c, saldoCent = null) => ({
    folio: folio(c), dia: fechaRecibo(c.dia), hora: (c.fechaLocal || '').slice(11, 16), deQuien: deQuien(c),
    concepto: CONCEPTOS[c.concepto] || c.concepto,
    detalle: c.tipo === 'renta' ? `Renta del ${fechaRecibo(c.rentaFecha)}`
        : c.tipo === 'padel' ? `Pádel del ${fechaRecibo(c.rentaFecha)}` + (horaYCanchaPadel(c.padelId) ? ` · ${horaYCanchaPadel(c.padelId)}` : '')
        : c.torneoNombre,
    monto: dinero(c.montoCent), metodo: METODOS_PAGO[c.metodo] || c.metodo, recibio: c.registradoNombre,
    saldo: saldoCent == null ? null : saldoCent > 0 ? `Saldo pendiente: ${dinero(saldoCent)}` : 'Cuenta al corriente',
});

/**
 * Estado y acciones de los diálogos de cobro. Lo usan las tres páginas de Cobros.
 * El cajero solo cobra con su turno de caja abierto (el efectivo entra a su corte).
 */
export function usarCobros({ msj, avisar, alEntrar, usuario }) {
    const c = reactive({ turno: null, cobrar: null, recibo: null, cancelar: null });
    alEntrar((u) => escucharTurnoAbierto(u.uid, (t) => (c.turno = t), () => {}));

    const puedeCobrar = () => usuario()?.rol === 'admin' || !!c.turno;

    /** Abre el diálogo. [conceptos]: ids permitidos; [sugeridoCent]: lo que debe; [saldoTras](monto) para el recibo. */
    function abrirCobro({ titulo, pagador, conceptos, sugeridoCent = 0, saldoTras = null }) {
        c.cobrar = {
            titulo, pagador, conceptos, concepto: conceptos[0], monto: sugeridoCent > 0 ? centavosATexto(sugeridoCent) : '',
            sugeridoCent, saldoTras, metodo: ultimoMetodo(), nota: '', error: '', campoMonto: false, enviando: false,
        };
    }
    async function guardarCobro() {
        const d = c.cobrar, montoCent = parseCentavos(d.monto);
        // «Escribe el monto» va junto al campo; lo demás (turno, red) al pie del diálogo
        d.campoMonto = !montoCent;
        d.error = !montoCent ? 'Escribe el monto.' : !puedeCobrar() ? 'Abre tu turno en Caja para poder cobrar.' : '';
        if (d.error) return;
        d.enviando = true;
        try {
            const g = await registrarCobro({ pagador: d.pagador, concepto: d.concepto, montoCent, metodo: d.metodo, nota: d.nota, turnoId: c.turno?.id }, usuario(),
                (e) => avisar('Un cobro guardado sin conexión fue rechazado: ' + msj(e), true));
            avisar(`Cobro de ${dinero(montoCent)} ${g.confirmada ? 'registrado' : 'guardado sin conexión; se subirá solo'}` + (c.turno && d.metodo === 'efectivo' ? '; se suma a tu corte de caja' : ''));
            guardarMetodo(d.metodo);
            vibrar('ok');
            c.cobrar = null;
            c.recibo = reciboDe(g, d.saldoTras ? d.saldoTras(montoCent) : null);
        } catch (e) { d.error = msj(e); d.enviando = false; }
    }

    const abrirCancelar = (cobro) => (c.cancelar = { cobro, motivo: '', error: '', enviando: false });
    async function confirmarCancelar() {
        const d = c.cancelar;
        d.enviando = true;
        try { await cancelarCobro(d.cobro, d.motivo, usuario()); avisar('Cobro cancelado'); c.cancelar = null; }
        catch (e) { d.error = msj(e); d.enviando = false; }
    }

    const verRecibo = (cobro, saldo = null) => (c.recibo = reciboDe(cobro, saldo));
    const textoRecibo = (r) => `Recibo ${r.folio} · ${r.concepto} · ${r.monto} · ${r.deQuien} · La Cantera Indoor`;
    async function compartirRecibo() {
        const t = textoRecibo(c.recibo);
        try {
            if (navigator.share) await navigator.share({ title: 'Recibo ' + c.recibo.folio, text: t });
            else { await navigator.clipboard.writeText(t); avisar('Recibo copiado; pégalo en WhatsApp o correo'); }
        } catch { /* cancelado */ }
    }
    const imprimirRecibo = () => window.print();

    return {
        c, puedeCobrar, abrirCobro, guardarCobro, abrirCancelar, confirmarCancelar, verRecibo, compartirRecibo, imprimirRecibo,
        CONCEPTOS, METODOS_PAGO, folio, deQuien, esAdmin: () => usuario()?.rol === 'admin',
    };
}
