// Juego gacha, fase 4: economía (pestañas Tiendas, Mecanicas → Recursos, Arma, Artefacto, Equipo y Modos,
// y Guardado y sync → regla 13 del Excel).
// - Tiendas con sus límites y reinicios (diario, semanal, cada 8 h o por evento).
// - Sobres con garantía: los abre el Worker (POST /sobre/abrir, anti-trampas fuerte); aquí está el sorteo
//   (lo usa el Worker) y cómo se convierte cada carta en fragmentos de un jugador del catálogo.
// - Arma exclusiva, artefactos, equipo y almas (lo que suman al partido).
// - Torre, misiones diarias y eventos por tiempo.
// Lógica pura, compartida con el Worker. Pruebas en scripts/gacha.test.mjs.
import { agregarAlma, bonosAlmas, almaAlAzar as almaLeyendaAlAzar } from './almas.js';
import { desbloqueado, textoCandado, ORDEN_CATEGORIAS, esenciaPiso, repartibles } from './progreso.js';
import { LESION } from './combate.js';
import { MVP, mvpActivo } from './mvp.js';

const H = 60 * 60 * 1000;
const D = 24 * H;

// ---------------------------------------------------------------- Reinicios

/** Cuándo se reinicia la tienda después de `ahora` (hora local del teléfono). */
export function proximoReinicio(tipo, ahora, inicioEvento = null) {
    const d = new Date(ahora);
    if (tipo === 'diario') return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
    if (tipo === 'semanal') {
        const faltan = ((8 - d.getDay()) % 7) || 7;   // el próximo lunes
        return new Date(d.getFullYear(), d.getMonth(), d.getDate() + faltan).getTime();
    }
    if (tipo === '8h') return (Math.floor(ahora / (8 * H)) + 1) * 8 * H;
    if (tipo === 'evento') return eventoDe(ahora).fin;
    return null;
}

/** Compras vigentes de una tienda (si ya pasó su reinicio, empiezan en cero). */
export function comprasVigentes(estadoTienda, tipo, ahora) {
    if (!estadoTienda || (estadoTienda.reinicio && ahora >= estadoTienda.reinicio)) {
        return { compras: {}, reinicio: proximoReinicio(tipo, ahora) };
    }
    return { compras: { ...(estadoTienda.compras || {}) }, reinicio: estadoTienda.reinicio ?? proximoReinicio(tipo, ahora) };
}

// ---------------------------------------------------------------- Tiendas (pestaña Tiendas)

/**
 * Artículo: { id, nombre, precio, moneda (recurso), limite, da: { recurso: n } | { fragmentos: n, de: 'equipo'|'catalogo'|'top'|'evento' } | { alma: 1 } }.
 * Las de diamantes (sobres) las procesa el Worker. Arena, club y guerra llegan en la fase 5.
 */
export const TIENDAS = {
    guardarropa: { nombre: 'Guardarropa', icono: 'fa-shirt', desbloqueo: null, nota: 'Uniformes y balones del torneo (se compran con puntos en Vestidor).' },
    sobreGratis: { nombre: 'Sobre gratis del día', icono: 'fa-gift', desbloqueo: 'sobres', reinicio: 'diario', sobres: true },
    cartas: { nombre: 'Tienda de cartas', icono: 'fa-layer-group', desbloqueo: 'sobres', sobres: true },
    general: {
        nombre: 'Tienda general', icono: 'fa-store', desbloqueo: 'tiendaGeneral', reinicio: 'diario', moneda: 'monedas',
        articulos: [
            { id: 'frag_equipo', nombre: '5 fragmentos de un jugador de tu equipo', precio: 800, limite: 5, da: { fragmentos: 5, de: 'equipo' } },
            { id: 'frag_catalogo', nombre: '5 fragmentos de un jugador al azar', precio: 1200, limite: 5, da: { fragmentos: 5, de: 'catalogo' } },
            { id: 'libro', nombre: 'Libro de habilidad', precio: 1000, limite: 5, da: { libroHabilidad: 1 } },
            { id: 'ascenso', nombre: 'Material de ascenso', precio: 3000, limite: 5, da: { materialAscenso: 1 } },
            { id: 'globales', nombre: '3 fragmentos globales', precio: 4000, limite: 3, da: { fragmentosGlobales: 3 } },
        ],
    },
    diamantes: { nombre: 'Tienda de diamantes', icono: 'fa-gem', desbloqueo: 'tiendaGeneral', nota: 'Paquetes con dinero real: todavía no está disponible.' },
    torre: {
        nombre: 'Tienda de la torre', icono: 'fa-chess-rook', desbloqueo: 'torre', reinicio: 'semanal', moneda: 'medallasTorre',
        articulos: [
            { id: 'esencia', nombre: '30 esencias de potencial', precio: 400, limite: 3, da: { materialPotencial: 30 } },
            { id: 'frag_top', nombre: '10 fragmentos de un jugador estrella', precio: 150, limite: 3, da: { fragmentos: 10, de: 'top' } },
            { id: 'alma', nombre: 'Alma al azar', precio: 200, limite: 3, da: { alma: 1 } },
            { id: 'libro', nombre: '3 libros de habilidad', precio: 50, limite: 3, da: { libroHabilidad: 3 } },
            { id: 'ascenso', nombre: '3 materiales de ascenso', precio: 300, limite: 3, da: { materialAscenso: 3 } },
            { id: 'globales', nombre: '10 fragmentos globales', precio: 250, limite: 2, da: { fragmentosGlobales: 10 } },
            { id: 'dart', nombre: '30 diamantes de artefacto', precio: 200, limite: 3, da: { diamantesArtefacto: 30 } },
        ],
    },
    eventos: {
        nombre: 'Tienda de eventos', icono: 'fa-calendar-days', desbloqueo: 'eventos', reinicio: 'evento', moneda: 'fichasEvento',
        articulos: [
            // escalaMvp: el precio y los fragmentos dependen de la categoría del MVP y el precio sube con cada compra (mvp.js)
            { id: 'frag_evento', nombre: 'Fragmentos del jugador del evento', precio: 100, limite: 5, escalaMvp: true, da: { fragmentos: 10, de: 'evento' } },
            { id: 'dart', nombre: '20 diamantes de artefacto', precio: 50, limite: 5, da: { diamantesArtefacto: 20 } },
            { id: 'libro', nombre: '2 libros de habilidad', precio: 40, limite: 5, da: { libroHabilidad: 2 } },
        ],
    },
    arena: {
        nombre: 'Tienda de arena', icono: 'fa-ranking-star', desbloqueo: 'arena', reinicio: 'semanal', moneda: 'puntosArena',
        articulos: [
            { id: 'frag_top', nombre: '10 fragmentos de un jugador estrella (SR o SSR)', precio: 400, limite: 2, da: { fragmentos: 10, de: 'top' } },
            { id: 'alma', nombre: 'Alma al azar', precio: 800, limite: 2, da: { alma: 1 } },
            { id: 'globales', nombre: '10 fragmentos globales', precio: 300, limite: 2, da: { fragmentosGlobales: 10 } },
        ],
    },
    mercado: { nombre: 'Mercado misterioso', icono: 'fa-hat-wizard', desbloqueo: 'almas', reinicio: '8h', moneda: 'monedas', misterioso: true },
    club: {
        nombre: 'Tienda de club', icono: 'fa-people-group', desbloqueo: 'club', reinicio: 'semanal', moneda: 'monedasClub',
        articulos: [
            { id: 'ascenso', nombre: '3 materiales de ascenso', precio: 200, limite: 3, da: { materialAscenso: 3 } },
            { id: 'libro', nombre: '3 libros de habilidad', precio: 300, limite: 3, da: { libroHabilidad: 3 } },
            { id: 'frag_equipo', nombre: '10 fragmentos de un jugador de tu equipo', precio: 1000, limite: 3, da: { fragmentos: 10, de: 'equipo' } },
        ],
    },
    artefactos: { nombre: 'Tienda de artefactos', icono: 'fa-trophy', desbloqueo: 'artefactos', artefactos: true },
    guerra: {
        nombre: 'Tienda de guerra', icono: 'fa-flag', desbloqueo: 'guerra', reinicio: 'semanal', moneda: 'tokensGuerra',
        articulos: [
            { id: 'frag_top', nombre: '20 fragmentos de un jugador estrella (UR)', precio: 2000, limite: 1, da: { fragmentos: 20, de: 'top' } },
            { id: 'ascenso', nombre: '10 materiales de ascenso', precio: 600, limite: 1, da: { materialAscenso: 10 } },
            { id: 'dart', nombre: '200 diamantes de artefacto', precio: 800, limite: 1, da: { diamantesArtefacto: 200 } },
        ],
    },
};
/** Niveles de las tiendas que no están en DESBLOQUEOS de progreso.js. */
export const NIVEL_TIENDA = { tiendaGeneral: 5, arena: 15, club: 20, guerra: 32 };
export const nivelTienda = (t) => (t.desbloqueo ? (NIVEL_TIENDA[t.desbloqueo] || null) : 1);
export function tiendaAbierta(nivelCuenta, idTienda) {
    const t = TIENDAS[idTienda];
    if (!t?.desbloqueo) return true;
    if (NIVEL_TIENDA[t.desbloqueo]) return (nivelCuenta || 1) >= NIVEL_TIENDA[t.desbloqueo];
    return desbloqueado(nivelCuenta, t.desbloqueo);
}
export const candadoTienda = (idTienda) => {
    const t = TIENDAS[idTienda];
    return NIVEL_TIENDA[t.desbloqueo] ? `Se desbloquea en nivel ${NIVEL_TIENDA[t.desbloqueo]}` : textoCandado(t.desbloqueo);
};

// ---------------------------------------------------------------- Mercado misterioso (cada 8 h)

const POOL_MERCADO = [
    { id: 'libro', nombre: '2 libros de habilidad', precio: 2000, da: { libroHabilidad: 2 } },
    { id: 'ascenso', nombre: '2 materiales de ascenso', precio: 6000, da: { materialAscenso: 2 } },
    { id: 'alma', nombre: 'Alma al azar', precio: 8000, da: { alma: 1 } },
    { id: 'frag_top', nombre: '10 fragmentos de un jugador estrella', precio: 9000, da: { fragmentos: 10, de: 'top' } },
    { id: 'frag_equipo', nombre: '10 fragmentos de un jugador de tu equipo', precio: 3000, da: { fragmentos: 10, de: 'equipo' } },
    { id: 'medallas', nombre: '60 medallas de torre', precio: 4000, da: { medallasTorre: 60 } },
    { id: 'fichas', nombre: '40 fichas de evento', precio: 4000, da: { fichasEvento: 40 } },
    { id: 'globales', nombre: '5 fragmentos globales', precio: 6000, da: { fragmentosGlobales: 5 } },
    { id: 'dart', nombre: '40 diamantes de artefacto', precio: 7000, da: { diamantesArtefacto: 40 } },
];

/** Los 6 artículos del mercado en esta ventana de 8 h (con 20 a 50 % de descuento), iguales para la misma cuenta. */
export function articulosMercado(uid, ahora) {
    const ventana = Math.floor(ahora / (8 * H));
    const rnd = azarDe(`${uid}|${ventana}`);
    const pool = POOL_MERCADO.slice();
    const lista = [];
    while (lista.length < 6 && pool.length) {
        const a = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
        const descuento = [20, 30, 40, 50][Math.floor(rnd() * 4)];
        lista.push({ ...a, id: `${a.id}_${ventana}`, precio: Math.round(a.precio * (100 - descuento) / 100 / 10) * 10, descuento, limite: 1 });
    }
    return lista;
}

/** Artículos que se ven en la tienda ahora. */
export function articulosDe(idTienda, uid, ahora) {
    const t = TIENDAS[idTienda];
    if (t.misterioso) return articulosMercado(uid, ahora);
    return t.articulos || [];
}

/**
 * El artículo como se vende ahora: los fragmentos del MVP del evento (escalaMvp) cuestan más y dan menos
 * según su categoría (SP, SS, SSS) y cada compra sube el precio 50 %. `mvpCategoria`: la del MVP activo.
 */
export function articuloVigente(u, idTienda, articulo, ahora, mvpCategoria = null) {
    const m = articulo.escalaMvp && MVP[mvpCategoria];
    if (!m) return articulo;
    const t = TIENDAS[idTienda];
    const n = comprasVigentes(u.tiendas?.[idTienda], t.reinicio, ahora).compras[articulo.id] || 0;
    const fragmentos = m.fragTienda;
    return {
        ...articulo,
        nombre: `${fragmentos} fragmentos del MVP ${mvpCategoria} del evento`,
        precio: Math.round(articulo.precio * m.precioFrag * (1 + 0.5 * n)),
        da: { ...articulo.da, fragmentos },
    };
}

/** ¿Se puede comprar? Regresa '' o el motivo. */
export function motivoCompra(u, idTienda, articulo, ahora, mvpCategoria = null) {
    if (!tiendaAbierta(u.nivelCuenta, idTienda)) return candadoTienda(idTienda);
    const t = TIENDAS[idTienda];
    articulo = articuloVigente(u, idTienda, articulo, ahora, mvpCategoria);
    const { compras } = comprasVigentes(u.tiendas?.[idTienda], t.reinicio, ahora);
    if ((compras[articulo.id] || 0) >= articulo.limite) return 'Ya no hay más hasta el reinicio';
    if ((u.recursos[t.moneda] || 0) < articulo.precio) return 'No te alcanza';
    return '';
}

/**
 * Compra: cobra, suma la compra y da lo del artículo. `elegir(de)` regresa el id del jugador para los
 * fragmentos (la pantalla lo sortea del equipo, del catálogo, de los mejores o el del evento) y
 * `almaAlAzar()` el id del alma. Regresa { usuario, recibio: [texto] }.
 */
export function comprar(u, idTienda, articulo, ahora, { elegir, almaAlAzar, mvpCategoria = null }) {
    const t = TIENDAS[idTienda];
    articulo = articuloVigente(u, idTienda, articulo, ahora, mvpCategoria);
    const est = comprasVigentes(u.tiendas?.[idTienda], t.reinicio, ahora);
    est.compras[articulo.id] = (est.compras[articulo.id] || 0) + 1;
    let n = { ...u, recursos: { ...u.recursos, [t.moneda]: u.recursos[t.moneda] - articulo.precio }, tiendas: { ...u.tiendas, [idTienda]: est } };
    const r = dar(n, articulo.da, { elegir, almaAlAzar });
    return r;
}

/** Da recursos, fragmentos o almas. Regresa { usuario, recibio }. */
export function dar(u, da, { elegir, almaAlAzar } = {}) {
    let n = { ...u, recursos: { ...u.recursos } };
    const recibio = [];
    for (const [k, v] of Object.entries(da)) {
        if (k === 'fragmentos' || k === 'de') continue;
        if (k === 'alma') {
            for (let i = 0; i < v; i++) {
                const alma = (almaAlAzar || almaLeyendaAlAzar)();
                n = agregarAlma(n, alma, 1, 1);
                recibio.push({ tipo: 'alma', alma });
            }
            continue;
        }
        n.recursos[k] = (n.recursos[k] || 0) + v;
        recibio.push({ tipo: 'recurso', recurso: k, cantidad: v });
    }
    if (da.fragmentos) {
        const id = elegir(da.de);
        n = darFragmentos(n, id, da.fragmentos);
        recibio.push({ tipo: 'fragmentos', id, cantidad: da.fragmentos });
    }
    return { usuario: n, recibio };
}

/** Suma fragmentos a un jugador: si ya es tuyo, a él; si no, a los sueltos (con 10 se recluta). */
export function darFragmentos(u, id, cantidad) {
    if (u.jugadores[id]) {
        return { ...u, jugadores: { ...u.jugadores, [id]: { ...u.jugadores[id], fragmentos: (u.jugadores[id].fragmentos || 0) + cantidad } } };
    }
    const sueltos = { ...(u.inventario?.fragmentos || {}) };
    sueltos[id] = (sueltos[id] || 0) + cantidad;
    return { ...u, inventario: { ...u.inventario, fragmentos: sueltos } };
}

// ---------------------------------------------------------------- Sobres (los abre el Worker)

/**
 * Precio y garantía (pestaña Tiendas): 30 diamantes uno; 280 el de 10 con 1 épico seguro; el de 100 al mismo
 * precio por carta que el de 10 (2,800) con 1 épico seguro en cada 10 cartas; leyenda cada 60.
 */
export const SOBRES = {
    gratis: { cartas: 1, diamantes: 0 },
    uno: { cartas: 1, diamantes: 30 },
    diez: { cartas: 10, diamantes: 280 },
    cien: { cartas: 100, diamantes: 2800 },
};
export const GARANTIA_LEYENDA = 60;
export const PROB = { leyenda: 0.015, epico: 0.12 };
/** Fragmentos que da cada carta según su rareza. */
export const FRAGMENTOS_CARTA = { normal: 5, epico: 10, leyenda: 20 };
/** Probabilidad de cada rareza por carta, en % con un decimal (para mostrarla en la pantalla de sobres). */
export function probabilidadesSobre() {
    const r = (x) => Math.round(x * 1000) / 10;
    return { normal: r(1 - PROB.leyenda - PROB.epico), epico: r(PROB.epico), leyenda: r(PROB.leyenda) };
}

/**
 * Sorteo de un sobre (lo corre el Worker con su azar). `contador` = sobres desde la última leyenda.
 * Regresa { cartas: [{ rareza, r }], contador } (r = 0..1 para elegir al jugador dentro de su rareza).
 */
export function sortearSobre(tipo, contador, aleatorio01) {
    const s = SOBRES[tipo];
    const cartas = [];
    let c = contador;
    for (let i = 0; i < s.cartas; i++) {
        c++;
        let rareza;
        const x = aleatorio01();
        if (c >= GARANTIA_LEYENDA || x < PROB.leyenda) rareza = 'leyenda';
        else if (x < PROB.leyenda + PROB.epico) rareza = 'epico';
        else rareza = 'normal';
        if (rareza === 'leyenda') c = 0;
        cartas.push({ rareza, r: aleatorio01() });
    }
    // Sobres de 10 y de 100: al menos 1 épico en cada 10 cartas (la última de esas 10 sube si no salió ninguno)
    if (s.cartas >= 10) {
        for (let i = 0; i + 10 <= cartas.length; i += 10) {
            if (!cartas.slice(i, i + 10).some(k => k.rareza !== 'normal')) cartas[i + 9].rareza = 'epico';
        }
    }
    return { cartas, contador: c };
}

/**
 * Junta las cartas recibidas por jugador (para el sobre de 100): suma fragmentos y cuenta cuántas salieron.
 * Regresa [{ id, rareza (la mejor), cantidad, veces }] de la mejor rareza a la peor y de más a menos fragmentos.
 */
export function agruparCartas(recibio) {
    const orden = ['normal', 'epico', 'leyenda'];
    const por = new Map();
    for (const c of recibio) {
        const g = por.get(c.id);
        if (!g) por.set(c.id, { id: c.id, rareza: c.rareza, cantidad: c.cantidad, veces: 1 });
        else {
            g.cantidad += c.cantidad;
            g.veces++;
            if (orden.indexOf(c.rareza) > orden.indexOf(g.rareza)) g.rareza = c.rareza;
        }
    }
    return [...por.values()].sort((a, b) => orden.indexOf(b.rareza) - orden.indexOf(a.rareza) || b.cantidad - a.cantidad || String(a.id).localeCompare(String(b.id)));
}

/** Fichaje soñado: qué parte de tus leyendas es del jugador que elegiste (`u.gacha.deseado`). */
export const FICHAJE_SONADO = 0.5;
/** Los que pueden salir en una carta de leyenda: el 10 % mejor del catálogo, del mejor al peor. */
export function leyendasDe(catalogo) {
    const orden = [...catalogo].sort((a, b) => b.media - a.media || String(a.id).localeCompare(String(b.id)));
    return orden.slice(0, Math.max(1, Math.round(orden.length * 0.1)));
}

/**
 * Jugador que toca para una carta: el catálogo ordenado por media se parte en 3 (leyenda = el 10 % mejor,
 * épico = el siguiente 30 %, normal = el resto) y `r` elige dentro. `deseado`: el fichaje soñado de la cuenta.
 */
export function jugadorDeCarta(catalogo, carta, deseado = null) {
    const orden = [...catalogo].sort((a, b) => b.media - a.media || String(a.id).localeCompare(String(b.id)));
    // Fichaje soñado: la mitad de tus leyendas son de quien elegiste; la otra mitad se reparte entre las demás
    if (carta.rareza === 'leyenda' && deseado) {
        const leyendas = leyendasDe(orden).map(j => j.id);
        if (leyendas.includes(deseado)) {
            const otras = leyendas.filter(id => id !== deseado);
            if (carta.r < FICHAJE_SONADO || !otras.length) return deseado;
            return otras[Math.min(otras.length - 1, Math.floor((carta.r - FICHAJE_SONADO) / (1 - FICHAJE_SONADO) * otras.length))];
        }
    }
    const n = orden.length;
    if (!n) return null;
    const corte1 = Math.max(1, Math.round(n * 0.1)), corte2 = Math.max(corte1 + 1, Math.round(n * 0.4));
    const franja = carta.rareza === 'leyenda' ? orden.slice(0, corte1) : carta.rareza === 'epico' ? orden.slice(corte1, corte2) : orden.slice(corte2);
    const lista = franja.length ? franja : orden;
    return lista[Math.min(lista.length - 1, Math.floor(carta.r * lista.length))].id;
}

/** Aplica las cartas que regresó el Worker: fragmentos, contador de garantía y lo gastado. */
export function aplicarSobre(u, catalogo, respuesta) {
    let n = { ...u, gacha: { ...u.gacha, contadorGarantia: respuesta.contador, gastado: respuesta.gastado, gratisDia: respuesta.gratisDia ?? u.gacha?.gratisDia ?? null } };
    n.recursos = { ...n.recursos, diamantes: Math.max(0, (n.recursos.diamantes || 0) - (respuesta.costo || 0)) };
    const recibio = [], lista = repartibles(u, catalogo);   // con 30 jugadores, solo de los que ya tienes
    for (const carta of respuesta.cartas) {
        // Carta del MVP del evento (la marca el Worker) o un jugador del catálogo según su rareza
        const id = carta.mvp || jugadorDeCarta(lista, carta, u.gacha?.deseado);
        if (!id) continue;
        const cantidad = FRAGMENTOS_CARTA[carta.rareza];
        n = darFragmentos(n, id, cantidad);
        recibio.push({ id, rareza: carta.rareza, cantidad });
    }
    return { usuario: n, recibio };
}

// ---------------------------------------------------------------- Arma exclusiva (nivel 20, desde SR)

export const costoArma = (n) => ({ monedas: 3000 * (n + 1), fragmentos: 5 * (n + 1) });
/** Despertar d (1..3): pide arma nivel 5/8/10, material de ascenso 10·d y 20,000·d monedas; desde SSR. */
export const REQ_DESPERTAR = [null, 5, 8, 10];
export const costoDespertar = (d) => ({ material: 10 * d, monedas: 20000 * d });
const desde = (cat, minima) => ORDEN_CATEGORIAS.indexOf(cat) >= ORDEN_CATEGORIAS.indexOf(minima);

export function motivoArma(u, id) {
    const j = u.jugadores[id], n = j.arma?.nivel || 0;
    if (!desbloqueado(u.nivelCuenta, 'arma')) return textoCandado('arma');
    if (!desde(j.categoria, 'SR')) return 'El botín exclusivo se abre en SR';
    if (n >= 10) return 'Nivel máximo';
    const c = costoArma(n);
    if ((u.recursos.monedas || 0) < c.monedas) return 'Faltan monedas';
    if ((j.fragmentos || 0) < c.fragmentos) return `Faltan ${c.fragmentos - (j.fragmentos || 0)} fragmentos`;
    return '';
}
export function mejorarArma(u, id) {
    const j = u.jugadores[id], n = j.arma?.nivel || 0, c = costoArma(n);
    return {
        ...u, recursos: { ...u.recursos, monedas: u.recursos.monedas - c.monedas },
        jugadores: { ...u.jugadores, [id]: { ...j, fragmentos: j.fragmentos - c.fragmentos, arma: { ...j.arma, nivel: n + 1 } } },
    };
}
export function motivoDespertar(u, id) {
    const j = u.jugadores[id], d = (j.arma?.despertar || 0) + 1;
    if (!desbloqueado(u.nivelCuenta, 'despertarArma')) return textoCandado('despertarArma');
    if (!desde(j.categoria, 'SSR')) return 'El despertar se abre en SSR';
    if (d > 3) return 'Despertar máximo';
    if ((j.arma?.nivel || 0) < REQ_DESPERTAR[d]) return `El botín necesita nivel ${REQ_DESPERTAR[d]}`;
    const c = costoDespertar(d);
    if ((u.recursos.materialAscenso || 0) < c.material) return 'Falta material de ascenso';
    if ((u.recursos.monedas || 0) < c.monedas) return 'Faltan monedas';
    return '';
}
export function despertarArma(u, id) {
    const j = u.jugadores[id], d = (j.arma?.despertar || 0) + 1, c = costoDespertar(d);
    return {
        ...u, recursos: { ...u.recursos, monedas: u.recursos.monedas - c.monedas, materialAscenso: u.recursos.materialAscenso - c.material },
        jugadores: { ...u.jugadores, [id]: { ...j, arma: { ...j.arma, despertar: d } } },
    };
}

// ---------------------------------------------------------------- Artefactos (nivel 25): cada jugador los suyos, hasta 100

export const ARTEFACTOS = {
    copa: { nombre: 'Copa', icono: 'fa-trophy', bono: { tiro: 0.002, control: 0.002 } },
    silbato: { nombre: 'Silbato', icono: 'fa-bullhorn', bono: { pase: 0.002, velocidad: 0.002 } },
    guante: { nombre: 'Guante de Oro', icono: 'fa-mitten', bono: { porteria: 0.002, defensa: 0.002 } },
};
/** Nivel máximo de un artefacto (los ascensos SSR, UR, SP, SS y SSS piden 5, 25, 50, 75 y 100). */
export const NIVEL_MAX_ARTEFACTO = 100;
/** Subir del nivel n a n+1: monedas y diamantes de artefacto, cada vez más. */
export const costoArtefacto = (n) => ({ monedas: 50 * (n + 1), diamantes: Math.max(1, Math.round(0.8 * 1.045 ** n)) });
export const nivelArtefacto = (j, id) => j?.artefactos?.[id] || 0;
export function motivoArtefacto(u, jid, id) {
    const j = u.jugadores?.[jid];
    if (!j || !ARTEFACTOS[id]) return 'Elige un jugador';
    if (!tiendaAbierta(u.nivelCuenta, 'artefactos')) return candadoTienda('artefactos');
    const n = nivelArtefacto(j, id);
    if (n >= NIVEL_MAX_ARTEFACTO) return 'Nivel máximo';
    const c = costoArtefacto(n);
    if ((u.recursos.monedas || 0) < c.monedas) return 'Faltan monedas';
    if ((u.recursos.diamantesArtefacto || 0) < c.diamantes) return 'Faltan diamantes de artefacto';
    return '';
}
export function mejorarArtefacto(u, jid, id) {
    const j = u.jugadores[jid], n = nivelArtefacto(j, id), c = costoArtefacto(n);
    return {
        ...u, recursos: { ...u.recursos, monedas: u.recursos.monedas - c.monedas, diamantesArtefacto: u.recursos.diamantesArtefacto - c.diamantes },
        jugadores: { ...u.jugadores, [jid]: { ...j, artefactos: { ...(j.artefactos || {}), [id]: n + 1 } } },
    };
}

// ---------------------------------------------------------------- Equipamiento (nivel 8): cada jugador el suyo, hasta 100

export const EQUIPO = {
    uniforme: { nombre: 'Uniforme', icono: 'fa-shirt', bono: { velocidad: 0.001 }, estamina: 0.2 },
    espinilleras: { nombre: 'Espinilleras', icono: 'fa-shield-halved', bono: { defensa: 0.001, porteria: 0.001 } },
    tacos: { nombre: 'Tacos', icono: 'fa-shoe-prints', bono: { tiro: 0.001, control: 0.0005 } },
};
export const NIVEL_MAX_EQUIPO = 100;
export const costoEquipo = (n) => Math.round((100 + 15 * n) / 10) * 10;
export const nivelEquipo = (j, id) => j?.equipamiento?.[id] || 0;
export function motivoEquipo(u, jid, id) {
    const j = u.jugadores?.[jid];
    if (!j || !EQUIPO[id]) return 'Elige un jugador';
    if (!desbloqueado(u.nivelCuenta, 'equipo')) return textoCandado('equipo');
    const n = nivelEquipo(j, id);
    if (n >= NIVEL_MAX_EQUIPO) return 'Nivel máximo';
    if ((u.recursos.monedas || 0) < costoEquipo(n)) return 'Faltan monedas';
    return '';
}
export function mejorarEquipo(u, jid, id) {
    const j = u.jugadores[jid], n = nivelEquipo(j, id);
    return {
        ...u, recursos: { ...u.recursos, monedas: u.recursos.monedas - costoEquipo(n) },
        jugadores: { ...u.jugadores, [jid]: { ...j, equipamiento: { ...(j.equipamiento || {}), [id]: n + 1 } } },
    };
}
/** Sube hasta `veces` niveles seguidos mientras alcance (botón «+10»). Regresa { u, subidos }. */
export function mejorarVarias(u, motivo, mejorar, veces) {
    let subidos = 0;
    while (subidos < veces && !motivo(u)) { u = mejorar(u); subidos++; }
    return { u, subidos };
}

// ---------------------------------------------------------------- Almas: ver almas.js (leyendas, 4 espacios por jugador)

// ---------------------------------------------------------------- Bonos al partido (fases 3 y 4)

/**
 * Lo que arma, artefactos, equipamiento y almas (todo de ese jugador) le suman: { mult: { stat: suma }, combate: { … }, estamina }.
 */
export function bonosEquipamiento(u, id) {
    const j = u.jugadores[id] || {};
    const mult = {}, combate = {};
    const sumar = (bono, f = 1) => { for (const [s, v] of Object.entries(bono || {})) mult[s] = (mult[s] || 0) + v * f; };
    if (desbloqueado(u.nivelCuenta, 'arma') && j.arma?.nivel) for (const s of ['tiro', 'velocidad', 'pase', 'defensa', 'control', 'porteria']) mult[s] = (mult[s] || 0) + 0.02 * j.arma.nivel;
    // Artefactos y equipamiento son de cada jugador: solo le suman a él
    if (tiendaAbierta(u.nivelCuenta, 'artefactos')) for (const [a, n] of Object.entries(j.artefactos || {})) sumar(ARTEFACTOS[a]?.bono, n || 0);
    let estamina = 0;
    if (desbloqueado(u.nivelCuenta, 'equipo')) {
        for (const [e, n] of Object.entries(j.equipamiento || {})) {
            sumar(EQUIPO[e]?.bono, n || 0);
            estamina += (EQUIPO[e]?.estamina || 0) * (n || 0);
        }
    }
    if (desbloqueado(u.nivelCuenta, 'almas')) {
        const a = bonosAlmas(u, id);
        sumar(a.mult);
        for (const [k, v] of Object.entries(a.combate)) combate[k] = (combate[k] || 0) + v;
        estamina += a.estamina;
    }
    return { mult, combate, estamina };
}

// ---------------------------------------------------------------- Torre (nivel 12)

/** Rival del piso: categoría y nivel de sus jugadores, inteligencia (1..5) y premios. */
export function pisoTorre(piso) {
    const cat = ORDEN_CATEGORIAS[Math.min(7, Math.floor((piso - 1) / 5))];
    const nivel = Math.min([20, 30, 40, 50, 60, 70, 80, 90][ORDEN_CATEGORIAS.indexOf(cat)], 1 + ((piso - 1) % 5) * 5);
    return {
        piso, categoria: cat, nivel, inteligencia: Math.min(5, 1 + Math.floor((piso - 1) / 4)),
        premio: { medallasTorre: 20 + 5 * piso, monedas: 200 + 50 * piso, materialPotencial: esenciaPiso(piso), ...(piso % 5 === 0 ? { materialAscenso: 2, alma: 1 } : {}) },
    };
}
export const PISOS_POR_DIA = 10;

// ---------------------------------------------------------------- Misiones diarias (nivel 2)

export const MISIONES = [
    { id: 'jugar3', nombre: 'Juega 3 partidos', meta: 3, premio: { monedas: 500, diamantes: 20 } },
    { id: 'ganar2', nombre: 'Gana 2 partidos', meta: 2, premio: { monedas: 800, diamantes: 20 } },
    { id: 'goles5', nombre: 'Mete 5 goles', meta: 5, premio: { monedas: 600, diamantes: 20 } },
    { id: 'jugadas10', nombre: 'Usa 10 jugadas', meta: 10, premio: { monedas: 500, diamantes: 20 } },
    { id: 'mejora1', nombre: 'Mejora a un jugador', meta: 1, premio: { monedas: 300, diamantes: 20 } },
    { id: 'sobre1', nombre: 'Abre un sobre', meta: 1, premio: { monedas: 300, diamantes: 20 } },
];
export const PREMIO_TODAS = { diamantes: 50 };

/** Suma avance a misiones del día (`avance` = { idMision: n }). No suma si la cuenta no tiene misiones. */
export function avanzarMisiones(u, avance) {
    if (!desbloqueado(u.nivelCuenta, 'misiones')) return u;
    const m = { ...(u.diario?.misiones || {}) };
    for (const [k, v] of Object.entries(avance)) if (v) m[k] = (m[k] || 0) + v;
    return { ...u, diario: { ...u.diario, misiones: m } };
}
export const misionCumplida = (u, mision) => (u.diario?.misiones?.[mision.id] || 0) >= mision.meta;
export const misionCobrada = (u, id) => !!u.diario?.cobradas?.[id];

/** Estado de una misión para la pantalla: avance (topado a la meta), meta, % y 'cobrada' | 'lista' | 'pendiente'.
 *  `m` puede ser 'todas' (el bono por completarlas: avance = misiones cumplidas). */
export function estadoMision(u, m) {
    const todas = m === 'todas';
    const meta = todas ? MISIONES.length : m.meta;
    const valor = Math.min(meta, todas ? MISIONES.filter(x => misionCumplida(u, x)).length : (u.diario?.misiones?.[m.id] || 0));
    const estado = misionCobrada(u, todas ? 'todas' : m.id) ? 'cobrada' : valor >= meta ? 'lista' : 'pendiente';
    return { valor, meta, pct: Math.round(valor / meta * 100), estado };
}

/** Cobra una misión (o 'todas' = el bono por completarlas). Regresa el usuario o null si no se puede. */
export function cobrarMision(u, id) {
    const cobradas = { ...(u.diario?.cobradas || {}) };
    if (cobradas[id]) return null;
    let premio;
    if (id === 'todas') {
        if (!MISIONES.every(m => misionCumplida(u, m))) return null;
        premio = PREMIO_TODAS;
    } else {
        const m = MISIONES.find(x => x.id === id);
        if (!m || !misionCumplida(u, m)) return null;
        premio = m.premio;
    }
    cobradas[id] = true;
    const g = ganar(u, premio);
    return { ...g.usuario, diario: { ...g.usuario.diario, cobradas, diamantes: (u.diario?.diamantes || 0) + (premio.diamantes || 0) } };
}

/** Tope de monedas ganadas por día (igual a LIMITES_DIA.monedas de reglas.js, que revisa el Worker). */
export const TOPE_MONEDAS_DIA = 150000;

/**
 * Suma premios (recursos y 'alma') a la cuenta. Las monedas cuentan para el tope del día (diario.monedas)
 * y no lo pasan. Regresa { usuario, dado: { recurso: n } }.
 */
export function ganar(u, premio, { almaAlAzar = () => almaLeyendaAlAzar() } = {}) {
    const recursos = { ...u.recursos }, diario = { ...u.diario }, dado = {};
    let conAlmas = u;
    for (const [k, v] of Object.entries(premio)) {
        if (k === 'alma') {
            // Almas de leyenda 1★ al azar (almas.js)
            for (let i = 0; i < v; i++) { const a = almaAlAzar(); conAlmas = agregarAlma(conAlmas, a, 1, 1); dado.alma = [...(dado.alma || []), a]; }
            continue;
        }
        let n = v;
        if (k === 'monedas') {
            n = Math.max(0, Math.min(v, TOPE_MONEDAS_DIA - (diario.monedas || 0)));
            diario.monedas = (diario.monedas || 0) + n;
        }
        recursos[k] = (recursos[k] || 0) + n;
        dado[k] = n;
    }
    return { usuario: { ...u, recursos, diario, almas: conAlmas.almas }, dado };
}

// ---------------------------------------------------------------- Eventos por tiempo (nivel 14)

export const EVENTOS = [
    { id: 'goleador', nombre: 'Semana del gol', icono: 'fa-futbol', detalle: '20 fichas por gol, 30 por victoria' },
    { id: 'muralla', nombre: 'Semana del cerrojo', icono: 'fa-shield-halved', detalle: '40 fichas por partido sin goles en contra, 30 por victoria' },
    { id: 'jugadas', nombre: 'Semana de las jugadas', icono: 'fa-bolt', detalle: '4 fichas por jugada usada, 30 por victoria' },
];
const LUNES_BASE = Date.UTC(2026, 0, 5);   // un lunes

/** Evento de esta semana (cambia cada lunes): { id, nombre, inicio, fin, semana }. */
export function eventoDe(ahora) {
    const semana = Math.floor((ahora - LUNES_BASE) / (7 * D));
    const e = EVENTOS[((semana % EVENTOS.length) + EVENTOS.length) % EVENTOS.length];
    return { ...e, semana, inicio: LUNES_BASE + semana * 7 * D, fin: LUNES_BASE + (semana + 1) * 7 * D, clave: `${e.id}-${semana}` };
}
/**
 * Jugador del evento: si el administrador puso un evento MVP que está corriendo, su MVP (`mvps`, del
 * catálogo de Cloudflare); si no, uno de los mejores del catálogo, distinto cada semana.
 */
export function jugadorDelEvento(catalogo, ahora, mvps = []) {
    const mvp = mvpActivo(mvps, ahora);
    if (mvp) return mvp.id;
    const orden = [...catalogo].sort((a, b) => b.media - a.media || String(a.id).localeCompare(String(b.id)));
    const top = orden.slice(0, Math.max(1, Math.round(orden.length * 0.25)));
    return top.length ? top[((eventoDe(ahora).semana % top.length) + top.length) % top.length].id : null;
}
/** Fichas del evento por un partido. */
export function fichasPartido(evento, { gano, golesFavor, golesContra, jugadas }) {
    const victoria = gano ? 30 : 0;
    if (evento.id === 'goleador') return victoria + 20 * (golesFavor || 0);
    if (evento.id === 'muralla') return victoria + ((golesContra || 0) === 0 ? 40 : 0);
    return victoria + 4 * (jugadas || 0);
}

// ---------------------------------------------------------------- Azar con semilla (para el mercado)

export function azarDe(texto) {
    let h = 2166136261;
    for (const c of String(texto)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    let s = h || 1;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// ---------------------------------------------------------------- Lesiones (balonazos)

/** ¿Sigue lesionado? `j` = progreso del jugador; la lesión dura LESION.horas desde el partido. */
export const lesionActiva = (j, ahora) => !!j && Number(j.lesion) > ahora;

/** Minutos que le faltan para sanar (0 si está sano). */
export const minutosLesion = (j, ahora) => (lesionActiva(j, ahora) ? Math.ceil((j.lesion - ahora) / 60000) : 0);

/** Marca como lesionados a los `ids` que salieron del partido por balonazos. */
export function lesionar(u, ids, ahora) {
    const jugadores = { ...u.jugadores };
    for (const id of ids) if (jugadores[id]) jugadores[id] = { ...jugadores[id], lesion: ahora + LESION.horas * 3600000 };
    return { ...u, jugadores };
}

/** '' si se puede curar ya con monedas, o el motivo. */
export function motivoCurar(u, id, ahora) {
    if (!lesionActiva(u.jugadores?.[id], ahora)) return 'No está lesionado';
    if ((u.recursos?.monedas || 0) < LESION.costoCurar) return 'Faltan monedas';
    return '';
}

/** Cura al instante pagando monedas. */
export function curarLesion(u, id, ahora) {
    if (motivoCurar(u, id, ahora)) return u;
    const { lesion, ...sano } = u.jugadores[id];
    return { ...u, recursos: { ...u.recursos, monedas: u.recursos.monedas - LESION.costoCurar }, jugadores: { ...u.jugadores, [id]: sano } };
}
