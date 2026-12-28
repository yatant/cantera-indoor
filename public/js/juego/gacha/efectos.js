// Juego gacha: reglas puras de lo visual (sin DOM), para que se puedan probar en scripts/gacha-visual.test.mjs.
// visual.js las usa para la apertura de sobres, marcos, partículas, tiendas, home y resultados.

// ------------------------------------------------------------------ Rarezas de las cartas de sobre

/** De menos a más rara. «mvp» es la carta dorada del evento MVP (subasta). */
export const ORDEN_RAREZA = ['normal', 'epico', 'leyenda', 'mvp'];
export const NOMBRE_RAREZA = { normal: 'Normal', epico: 'Épico', leyenda: 'Leyenda', mvp: 'MVP' };
export const rangoRareza = (r) => Math.max(0, ORDEN_RAREZA.indexOf(r));

/** La rareza más alta de las cartas (la del brillo del sobre antes de abrirse). */
export function mejorRareza(cartas = []) {
    return cartas.reduce((m, c) => (rangoRareza(c.rareza) > rangoRareza(m) ? c.rareza : m), 'normal');
}

/** Las que merecen revelación a pantalla completa (y en las que «Saltar» se detiene). */
export const esEspecial = (r) => rangoRareza(r) >= 2;

/** Fuerza del temblor y del destello al voltear: 0 nada, 1 épico, 2 leyenda, 3 MVP. */
export const temblorDe = (r) => rangoRareza(r);

/** Índices de las cartas en las que «Saltar» se detiene (leyenda y MVP), en orden. */
export const pararEn = (cartas = []) => cartas.map((c, i) => (esEspecial(c.rareza) ? i : -1)).filter(i => i >= 0);

/** Resumen del ×10 y ×100: de más rara a menos, y con la misma rareza, más fragmentos primero. */
export function ordenarResumen(cartas = []) {
    return cartas.map((c, i) => ({ ...c, i }))
        .sort((a, b) => rangoRareza(b.rareza) - rangoRareza(a.rareza) || (b.cantidad || 0) - (a.cantidad || 0) || a.i - b.i);
}

/** Cuántas cartas salieron de cada rareza (el ×100 junta repetidas en `veces`). */
export function conteoRarezas(cartas = []) {
    const n = Object.fromEntries(ORDEN_RAREZA.map(r => [r, 0]));
    for (const c of cartas) n[ORDEN_RAREZA.includes(c.rareza) ? c.rareza : 'normal'] += c.veces || 1;
    return n;
}

/** Fragmentos que dio el sobre en total. */
export const totalFragmentos = (cartas = []) => cartas.reduce((s, c) => s + (Number(c.cantidad) || 0), 0);

// ------------------------------------------------------------------ Categorías de los jugadores

export const ORDEN_CATEGORIA = ['C', 'B', 'A', 'S', 'SR', 'SSR', 'UR', 'SP', 'SS', 'SSS'];
export const rangoCategoria = (c) => Math.max(0, ORDEN_CATEGORIA.indexOf(c));

/** Marco de la carta por categoría: bronce, plata, oro, rubí y prisma. */
const MARCOS = { C: 'bronce', B: 'bronce', A: 'plata', S: 'plata', SR: 'oro', SSR: 'oro', UR: 'rubi', SP: 'rubi', SS: 'prisma', SSS: 'prisma' };
export const marcoDe = (cat) => MARCOS[cat] || 'bronce';

/** Partículas que suelta el jugador: chispas doradas (SR, SSR), pétalos (UR, SP), llamas (SS) y estrellas (SSS). */
const PARTICULAS = { SR: 'chispas', SSR: 'chispas', UR: 'petalos', SP: 'petalos', SS: 'llamas', SSS: 'estrellas' };
export const particulasDe = (cat) => PARTICULAS[cat] || null;

/** Brillo holográfico desde SSR. */
export const tieneHolo = (cat) => rangoCategoria(cat) >= rangoCategoria('SSR');

/** Posición en la cancha según su estilo (el fondo de su carta). El portero siempre es portero. */
const POSICION_ESTILO = {
    porteria: 'portero', muralla: 'defensa', presion: 'defensa',
    posesion: 'medio', tecnico: 'medio',
    goleador: 'delantero', contragolpe: 'delantero', aereo: 'delantero',
};
export const NOMBRE_POSICION = { portero: 'Portero', defensa: 'Defensa', medio: 'Medio', delantero: 'Delantero' };
export function posicionDe(estilo, portero = false) {
    return portero ? 'portero' : POSICION_ESTILO[estilo] || 'medio';
}

/** El mejor de una lista por poder (el que sale en grande en el home); null si no hay. */
export function mejorPorPoder(lista = []) {
    let mejor = null;
    for (const x of lista) if (!mejor || x.poder > mejor.poder) mejor = x;
    return mejor;
}

// ------------------------------------------------------------------ Navegación

/** Orden de las secciones (el del dock primero) para saber hacia qué lado desliza la transición. */
export const ORDEN_SECCIONES = ['equipo', 'formacion', 'almas', 'sobres', 'tiendas', 'misiones', 'taller', 'gira', 'historia', 'torre', 'arena', 'liga', 'copaGamers', 'rey', 'duelo', 'doble', 'reto', 'evento', 'ranking', 'amigos', 'club', 'guerraRecursos', 'subasta'];
const PROFUNDIDAD = { inicio: 1, 'gacha-perfil': 2, 'gacha-seccion': 2, 'gacha-fin': 2 };

/** Entre el complejo (inicio) y las pantallas de tu cuenta: 'adelante' (entras), 'atras' (regresas) o null (sin transición). */
export function direccionPantalla(de, a) {
    const mia = (p) => p === 'inicio' || String(p).startsWith('gacha');
    if (!de || !a || de === a || !mia(de) || !mia(a)) return null;
    const pd = PROFUNDIDAD[de] ?? 2, pa = PROFUNDIDAD[a] ?? 2;
    return pa >= pd ? 'adelante' : 'atras';
}

/** Entre secciones (misma pantalla): según su orden; la ficha de un jugador va «adelante» de todo. */
export function direccionSeccion(de, a) {
    if (!de || !a || de === a) return null;
    const i = ORDEN_SECCIONES.indexOf(de), k = ORDEN_SECCIONES.indexOf(a);
    if (i < 0 && k < 0) return 'adelante';
    if (k < 0) return 'adelante';
    if (i < 0) return 'atras';
    return k > i ? 'adelante' : 'atras';
}

// ------------------------------------------------------------------ Relojes, barras y tiendas

/** Anillo de la cuenta regresiva: lo que queda (1 → 0), urgente en la última hora. */
export function cuentaAtras(inicio, fin, ahora) {
    const total = Math.max(1, (fin || 0) - (inicio || 0));
    const queda = Math.max(0, (fin || 0) - ahora);
    return { queda: Math.min(1, queda / total), urgente: queda > 0 && queda <= 3600000, terminado: queda <= 0 };
}

/**
 * Etiquetas de la tienda: «mejor» (más cantidad por precio entre los que dan lo mismo) y «favorito»
 * (el que más compraste en el periodo, si no es ya el mejor). Regresa { [id]: 'mejor' | 'favorito' }.
 */
export function etiquetasTienda(articulos = [], compras = {}) {
    const marca = {};
    const porTipo = new Map();
    for (const a of articulos) {
        const k = Object.keys(a.da || {}).find(x => x !== 'de' && x !== 'escalaMvp');
        const n = Number(a.da?.[k]);
        if (!k || !(n > 0) || !(a.precio > 0)) continue;
        if (!porTipo.has(k)) porTipo.set(k, []);
        porTipo.get(k).push({ id: a.id, valor: n / a.precio });
    }
    for (const lista of porTipo.values()) {
        if (lista.length < 2) continue;
        lista.sort((x, y) => y.valor - x.valor);
        if (lista[0].valor > lista[1].valor) marca[lista[0].id] = 'mejor';
    }
    let fav = null;
    for (const a of articulos) {
        const n = compras[a.id] || 0;
        if (n > 0 && !marca[a.id] && (!fav || n > fav.n)) fav = { id: a.id, n };
    }
    if (fav) marca[fav.id] = 'favorito';
    return marca;
}

/** Barra de probabilidades: cada rareza con su % y un ancho mínimo para que se vea la más rara. */
export function segmentosProbabilidad(p = {}, minimo = 6) {
    const lista = ['normal', 'epico', 'leyenda'].filter(r => p[r] > 0).map(r => ({ rareza: r, pct: Number(p[r]) }));
    const chicos = lista.filter(s => s.pct < minimo);
    const resto = 100 - chicos.length * minimo;
    const sumaGrandes = lista.filter(s => s.pct >= minimo).reduce((t, s) => t + s.pct, 0) || 1;
    return lista.map(s => ({ ...s, ancho: s.pct < minimo ? minimo : Math.round(s.pct / sumaGrandes * resto * 10) / 10 }));
}

/** Medidor de la garantía en 10 casillas; «cerca» cuando faltan 10 cartas o menos. */
export function medidorGarantia(llevas, total) {
    const t = Math.max(1, total || 1), l = Math.max(0, Math.min(t, llevas || 0));
    const falta = t - l;
    return { falta, pct: Math.round(l / t * 100), llenas: Math.floor(l / t * 10), cerca: falta <= 10 };
}

// ------------------------------------------------------------------ Partido

/** Color del número flotante del tiro según su potencia (los críticos y súper siempre dorados). */
export function tonoPotencia(potencia, { critico = false, superTiro = false } = {}) {
    if (critico || superTiro || potencia >= 110) return 'oro';
    if (potencia >= 80) return 'rojo';
    if (potencia >= 55) return 'blanco';
    return 'gris';
}

/** Colores del confeti: los del uniforme (camisa, franja, número) más el oro de los premios. */
export function coloresConfeti(uniforme) {
    const u = uniforme || {};
    const lista = [u.camisa, u.franja, u.numero, u.medias, '#facc15', '#ffffff'].filter(c => /^#[0-9a-f]{3,8}$/i.test(c || ''));
    return [...new Set(lista.map(c => c.toLowerCase()))];
}

// ------------------------------------------------------------------ Carga

export const TIPS = [
    'Con 10 fragmentos de un jugador que no tienes, lo reclutas.',
    'Cada 60 cartas de sobre te toca una Leyenda segura.',
    'El sobre gratis se renueva cada día: no lo dejes pasar.',
    'Tres jugadores del mismo estilo activan un bono de química.',
    'La jugada de 3 de energía no se puede bloquear.',
    'Sube estrellas para pasar del nivel máximo de tu jugador.',
    'Las misiones del día dan diamantes para abrir sobres.',
    'En la Copa ganas el triple de premios.',
    'Un jugador lesionado juega con la mitad de aguante: cúralo en su ficha.',
    'En la Gira de leyendas junta 3 cartas de la misma familia para activar su bono.',
    'Tu tiro sale perfecto si tocas la esquina cuando la bolita pasa por lo verde.',
    'Quiere tocar: presión. Busca el tiro: bloque. Prepara jugada: portero.',
    'Elige tu fichaje soñado en Sobres: te toca en la mitad de tus leyendas.',
    'La torre da medallas para su tienda: sube hasta 10 pisos al día.',
];
/** Tip para la pantalla de carga (n puede ser cualquier entero: se da la vuelta). */
export const tipDe = (n) => TIPS[((Math.floor(n) % TIPS.length) + TIPS.length) % TIPS.length];
