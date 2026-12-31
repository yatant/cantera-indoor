// Punto de venta: funciones puras (sin Firebase) para fechas, importes y resúmenes.
// Lo que una venta suma a los resúmenes es lo mismo que calcula la app Android
// (CanteraAndroid · data/Pos.kt · ResumenPos); si cambias uno, cambia el otro.

export const DIAS_SEMANA = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
export const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
export const METODOS = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia' };
/** Producto que sale sin cobrarse con la autorización (PIN) de un admin. No es forma de pago: no va en METODOS. */
export const METODO_CORTESIA = 'cortesia';
export const esCortesia = (v) => v?.metodo === METODO_CORTESIA;
/** "efectivo" → "Efectivo", "cortesia" → "Cortesía". */
export const etiquetaMetodo = (m) => METODOS[m] || (m === METODO_CORTESIA ? 'Cortesía' : m);
export const SIN_CATEGORIA = 'Sin categoría';

// ---------- Importes (centavos) ----------

const fmt = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
const fmtCorto = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 });

/** 2550 → "$25.50". */
export const dinero = (cent) => fmt.format((cent || 0) / 100);
/** 255000 → "$2,550" (para ejes y tarjetas). */
export const dineroCorto = (cent) => fmtCorto.format(Math.round((cent || 0) / 100));

/** "25.5", "$1,200" → centavos; null si no es un importe válido. */
export function parseCentavos(texto) {
    const limpio = String(texto ?? '').trim().replace(/^\$/, '').replace(/,/g, '').trim();
    if (!/^\d+(\.\d{1,2})?$/.test(limpio)) return null;
    const [ent, dec = ''] = limpio.split('.');
    return Number(ent) * 100 + Number((dec + '00').slice(0, 2));
}

/**
 * Lo que muestra el cobro en efectivo mientras se escribe «Pagó con» (espejo de estadoCobro en data/Pos.kt):
 * vacío = pago exacto; si no es un importe, el error va junto al campo; si no alcanza, cuánto falta.
 * Regresa { recibidoCent, cambioCent, faltaCent, error } (null donde no aplica).
 */
export function estadoCobro(totalCent, texto) {
    const t = String(texto ?? '').trim();
    if (!t) return { recibidoCent: totalCent, cambioCent: 0, faltaCent: 0, error: null };
    const p = parseCentavos(t);
    if (p == null) return { recibidoCent: null, cambioCent: null, faltaCent: 0, error: 'Escribe un monto válido, por ejemplo 200 o 150.50.' };
    if (p < totalCent) return { recibidoCent: p, cambioCent: null, faltaCent: totalCent - p, error: `Faltan ${dinero(totalCent - p)}.` };
    return { recibidoCent: p, cambioCent: p - totalCent, faltaCent: 0, error: null };
}

/** Centavos → texto para un campo de captura ("25.5" → "25.50"). */
export const centavosATexto = (cent) => (cent == null ? '' : (cent / 100).toFixed(2));

// ---------- Fechas (hora local del navegador) ----------

const dos = (n) => String(n).padStart(2, '0');
export const isoDia = (d) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
export const isoMes = (d) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}`;
/** "2026-11-06" → Date a mediodía (evita saltos por horario de verano). */
export const deIso = (s) => new Date(`${s.length === 7 ? s + '-01' : s}T12:00:00`);
export const sumarDias = (d, n) => { const r = new Date(d); r.setDate(r.getDate() + n); return r; };
export const sumarMeses = (d, n) => new Date(d.getFullYear(), d.getMonth() + n, 1, 12);

/** Lunes de la semana de [d]. */
export const inicioSemana = (d) => sumarDias(d, -((d.getDay() + 6) % 7));

/**
 * Qué documentos de resumen hay que leer para un periodo y con qué periodo se compara.
 * - día: 1 resumen diario (comparado con el mismo día de la semana pasada)
 * - semana: 7 diarios (contra la semana anterior)
 * - mes: 1 mensual (contra el mes anterior)
 * - año: 12 mensuales (contra el año anterior)
 */
export function periodo(tipo, fecha) {
    const d = deIso(fecha);
    switch (tipo) {
        case 'dia': {
            const ant = sumarDias(d, -7);
            return {
                coleccion: 'diario', desde: isoDia(d), hasta: isoDia(d),
                antDesde: isoDia(ant), antHasta: isoDia(ant),
                titulo: d.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
                vsTexto: `vs. ${DIAS_SEMANA[ant.getDay()].toLowerCase()} ${ant.getDate()} ${MESES[ant.getMonth()].toLowerCase()}`,
            };
        }
        case 'semana': {
            const ini = inicioSemana(d), fin = sumarDias(ini, 6);
            return {
                coleccion: 'diario', desde: isoDia(ini), hasta: isoDia(fin),
                antDesde: isoDia(sumarDias(ini, -7)), antHasta: isoDia(sumarDias(ini, -1)),
                titulo: `${ini.getDate()} ${MESES[ini.getMonth()]} – ${fin.getDate()} ${MESES[fin.getMonth()]} ${fin.getFullYear()}`,
                vsTexto: 'vs. semana anterior',
            };
        }
        case 'mes': {
            const ant = sumarMeses(d, -1);
            return {
                coleccion: 'mensual', desde: isoMes(d), hasta: isoMes(d), antDesde: isoMes(ant), antHasta: isoMes(ant),
                titulo: d.toLocaleDateString('es-MX', { month: 'long', year: 'numeric' }),
                vsTexto: `vs. ${ant.toLocaleDateString('es-MX', { month: 'long', year: 'numeric' })}`,
            };
        }
        default: { // año
            const y = d.getFullYear();
            return {
                coleccion: 'mensual', desde: `${y}-01`, hasta: `${y}-12`, antDesde: `${y - 1}-01`, antHasta: `${y - 1}-12`,
                titulo: String(y), vsTexto: `vs. ${y - 1}`,
            };
        }
    }
}

/** Mueve la fecha de referencia un periodo hacia atrás (-1) o adelante (+1). */
export function moverPeriodo(tipo, fecha, paso) {
    const d = deIso(fecha);
    if (tipo === 'dia') return isoDia(sumarDias(d, paso));
    if (tipo === 'semana') return isoDia(sumarDias(d, 7 * paso));
    if (tipo === 'mes') return isoDia(sumarMeses(d, paso));
    return isoDia(new Date(d.getFullYear() + paso, d.getMonth(), 1, 12));
}

// ---------- Resúmenes ----------

/** Suma varios resúmenes (números se suman, textos se quedan con el último). */
export function sumarResumenes(lista) {
    const total = {};
    const mezclar = (dst, src) => {
        for (const [k, v] of Object.entries(src || {})) {
            if (typeof v === 'number') dst[k] = (dst[k] || 0) + v;
            else if (v && typeof v === 'object' && !Array.isArray(v) && !(typeof v.toDate === 'function')) {
                if (typeof dst[k] !== 'object' || dst[k] === null) dst[k] = {};
                mezclar(dst[k], v);
            } else if (typeof v === 'string') dst[k] = v;
        }
    };
    lista.forEach(r => mezclar(total, r));
    return total;
}

/** Importe cobrado de un renglón: precio de lista por cantidad menos su descuento (promoción y descuento manual). */
export const importeItem = (i) => i.cantidad * i.precioCent - (i.descuentoCent || 0);

/**
 * Lo que una venta suma (signo 1) o resta (signo -1) a su resumen diario o mensual.
 * Mismo formato que ResumenPos.diario / ResumenPos.mensual de la app.
 */
export function deltasVenta(v, signo, mensual) {
    const s = signo;
    // Una cortesía no es venta: no suma tickets, ventas ni piezas vendidas. Solo cuenta aparte lo regalado
    // (a costo y a precio de lista) y quién lo autorizó. Igual que ResumenPos.cortesia en la app.
    if (esCortesia(v)) {
        const valor = (v.items || []).reduce((t, i) => t + i.cantidad * i.precioCent, 0);
        return {
            cortesias: { tickets: s, unidades: s * v.unidades, costoCent: s * (v.costoCent || 0), valorCent: s * valor },
            cortesiasPor: { [v.autorizoId]: { nombre: v.autorizoNombre, tickets: s, unidades: s * v.unidades, cent: s * (v.costoCent || 0) } },
        };
    }
    const par = () => ({ cent: s * v.totalCent, tickets: s });
    const productos = {}, categorias = {};
    for (const it of v.items || []) {
        const cat = it.categoria || SIN_CATEGORIA;
        const p = productos[it.productoId] ??= { nombre: it.nombre, categoria: cat, unidades: 0, cent: 0, costoCent: 0 };
        p.unidades += s * it.cantidad;
        p.cent += s * importeItem(it);
        p.costoCent += s * it.cantidad * (it.costoCent || 0);
        const c = categorias[cat] ??= { unidades: 0, cent: 0 };
        c.unidades += s * it.cantidad;
        c.cent += s * importeItem(it);
    }
    const r = {
        numTickets: s,
        ventasCent: s * v.totalCent,
        costoCent: s * (v.costoCent || 0),
        unidades: s * v.unidades,
        metodos: { [v.metodo]: par() },
        horas: { [String(v.hora)]: par() },
        productos,
        categorias,
        cajeros: { [v.cajeroId]: { nombre: v.cajeroNombre, ...par() } },
    };
    // Promociones y descuentos: cuántos tickets los llevaron y cuánto se dejó de cobrar
    const descuento = (v.items || []).reduce((t, i) => t + (i.descuentoCent || 0), 0);
    if (descuento > 0) r.descuentos = { tickets: s, cent: s * descuento };
    // Desglose por punto de venta (las ventas de antes de los puntos no lo llevan)
    if (v.puntoId) r.puntos = { [v.puntoId]: { nombre: v.puntoNombre || v.puntoId, ...par() } };
    if (mensual) {
        r.dias = { [v.dia.slice(8, 10)]: par() };
        r.diasSemana = { [String(v.diaSemana)]: par() };
        r.diaHora = { [`${v.diaSemana}_${v.hora}`]: par() };
    }
    return r;
}

/** Lo que suma cancelar una venta además de restar lo suyo: cuenta en `cancelaciones` (las cortesías no). */
export const deltasCancelacion = (v) => (esCortesia(v) ? {} : { cancelaciones: { tickets: 1, cent: v.totalCent } });

/** Variación porcentual; null si no hay contra qué comparar. */
export const variacion = (actual, anterior) => (anterior ? (actual - anterior) / Math.abs(anterior) : null);

/** Lista ordenada [{ id, nombre, ...valores }] de un mapa del resumen. */
export const aLista = (mapa, orden) =>
    Object.entries(mapa || {}).map(([id, v]) => ({ id, ...v })).filter(x => (x.tickets ?? x.unidades ?? 1) > 0)
        .sort((a, b) => (b[orden] || 0) - (a[orden] || 0));

// ---------- Gastos (mismas categorías que data/Gastos.kt en la app) ----------

export const CATEGORIAS_GASTO = {
    insumos: 'Insumos', arbitraje: 'Arbitraje', limpieza: 'Limpieza', mantenimiento: 'Mantenimiento',
    servicios: 'Luz, agua e internet', sueldos: 'Sueldos', renta: 'Renta', otros: 'Otros',
};
export const PAGOS_GASTO = { transferencia: 'Transferencia', efectivo: 'Efectivo aparte', tarjeta: 'Tarjeta', caja: 'Del cajón' };
export const PERIODICIDADES = { semanal: 'Semanal', quincenal: 'Quincenal', mensual: 'Mensual', jornada: 'Por jornada' };

/** Totales de una lista de gastos, sin los cancelados (igual que ResumenGastos en la app). */
export function resumenGastos(gastos) {
    const ok = (gastos || []).filter(g => g.estado === 'ok');
    const porCat = {}, porPersona = {};
    let delCajon = 0;
    for (const g of ok) {
        porCat[g.categoria] = (porCat[g.categoria] || 0) + g.montoCent;
        if (g.pago === 'caja') delCajon += g.montoCent;
        if (g.categoria === 'sueldos') {
            const k = g.personalId || 'n:' + (g.personalNombre || '');
            porPersona[k] ??= { nombre: g.personalNombre || 'Sin nombre', cent: 0, pagos: 0 };
            porPersona[k].cent += g.montoCent; porPersona[k].pagos++;
        }
    }
    const total = ok.reduce((t, g) => t + g.montoCent, 0);
    return {
        totalCent: total,
        delCajonCent: delCajon,
        porCategoria: Object.entries(porCat).map(([id, cent]) => ({ id, etiqueta: CATEGORIAS_GASTO[id] || id, cent, pct: total ? cent / total : 0 }))
            .sort((a, b) => b.cent - a.cent),
        porPersona: Object.values(porPersona).sort((a, b) => b.cent - a.cent),
    };
}
