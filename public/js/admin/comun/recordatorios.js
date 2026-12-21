// Mensajes de recordatorio para WhatsApp (rentas de cancha y escuelita). Funciones puras, sin lecturas: usan
// lo que la pantalla ya tiene (la renta y sus cobros; los meses que debe un alumno). Igual que
// domain/Recordatorios.kt de la app (mismos casos en scripts/recordatorios.test.mjs y RecordatoriosTest.kt).

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** "2026-12-21" → "lunes 21 de diciembre" (sin depender del idioma del navegador). */
export function fechaLarga(iso) {
    const [a, m, d] = String(iso).split('-').map(Number);
    if (!a || !m || !d) return String(iso || '');
    const dia = new Date(Date.UTC(a, m - 1, d)).getUTCDay();
    return `${DIAS[dia]} ${d} de ${MESES[m - 1]}`;
}

/** "2026-10" → "octubre"; si es de otro año que [anioRef], "octubre 2025". */
export function nombreMesCorto(mes, anioRef) {
    const [a, m] = String(mes).split('-').map(Number);
    if (!a || !m) return String(mes || '');
    return a === anioRef ? MESES[m - 1] : `${MESES[m - 1]} ${a}`;
}

/** 125000 → "$1,250"; 125050 → "$1,250.50". */
export function pesos(cent) {
    const c = Math.round(Math.abs(cent || 0));
    const entero = String(Math.floor(c / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const dec = c % 100;
    return `${cent < 0 ? '-' : ''}$${entero}${dec ? '.' + String(dec).padStart(2, '0') : ''}`;
}

/** "a, b y c". */
function lista(xs) {
    return xs.length <= 1 ? (xs[0] || '') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`;
}

const primerNombre = (t) => String(t || '').trim().split(/\s+/)[0] || '';

/**
 * Recordatorio de una renta de cancha. [canchaNombre]: «Fútbol rápido». [fin]: "19:00".
 * Si queda saldo lo dice; si ya está pagada, también.
 */
export function mensajeRenta({ cliente, canchaNombre, fecha, inicio, fin, precioCent = 0, pagadoCent = 0 }) {
    const nombre = primerNombre(cliente);
    const falta = Math.max(0, (precioCent || 0) - (pagadoCent || 0));
    const pago = !precioCent ? '' : falta > 0
        ? (pagadoCent > 0 ? ` Llevas ${pesos(pagadoCent)} pagados; quedan ${pesos(falta)}.` : ` El total es ${pesos(falta)}.`)
        : ' Ya está pagada.';
    return `Hola${nombre ? ' ' + nombre : ''}, te recordamos tu renta en La Cantera Indoor: ${canchaNombre}, ${fechaLarga(fecha)} de ${inicio} a ${fin}.${pago} ¡Te esperamos!`;
}

/**
 * Recordatorio de pago de la escuelita al tutor. [debe]: meses vencidos ("2026-10", …) como los da
 * mesesQueDebe. [cuotaCent]: la cuota mensual (0 = no se dice el total). [anio]: el año actual (los meses
 * de otro año llevan el año). Sin meses vencidos queda el saludo de siempre.
 */
export function mensajeEscuela({ alumno, tutor, debe = [], cuotaCent = 0, anio }) {
    const nombre = primerNombre(tutor);
    const saludo = `Hola${nombre ? ' ' + nombre : ''}, le escribimos de la escuelita de La Cantera sobre ${alumno}`;
    if (!debe.length) return `${saludo}.`;
    const meses = [...debe].sort().map(m => nombreMesCorto(m, anio));
    const n = debe.length;
    const total = cuotaCent > 0 ? ` (${pesos(cuotaCent * n)} en total)` : '';
    return `${saludo}: tiene pendiente${n === 1 ? ' el mes de' : ` ${n} meses:`} ${lista(meses)}${total}. Si ya pagó, por favor ignore este mensaje. ¡Gracias!`;
}
