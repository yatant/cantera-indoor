// Panel web: piezas visuales con lógica (escudos, avatares, saludo, rol y tema).
// Espejo de la app: object Visual en ui/components/Visual.kt (mismos casos en VisualTest.kt y scripts/visual.test.mjs).
import { colorEquipo } from '../../public-index/portada.js';
import { tramosCoincidencia } from './interaccion.js';
import { limpiarCampo } from './campos.js';

export { colorEquipo };

/** Hasta 2 letras para un escudo o avatar: la primera de las 2 primeras palabras, o las 2 primeras de una sola. */
export function iniciales(nombre) {
    const palabras = String(nombre || '').trim().split(/\s+/).filter(Boolean);
    if (!palabras.length) return '?';
    const letras = palabras.length > 1 ? palabras[0][0] + palabras[1][0] : palabras[0].slice(0, 2);
    return letras.toUpperCase();
}

/** Saludo según la hora del día (0–23): mañana de 5 a 11, tarde de 12 a 18 y noche el resto. */
export function saludo(hora) {
    if (hora >= 5 && hora < 12) return 'Buenos días';
    if (hora >= 12 && hora < 19) return 'Buenas tardes';
    return 'Buenas noches';
}

/** Nombre y color de cada rol (mismos colores en la app). */
export const ROLES = {
    admin: { nombre: 'Administrador', color: '#dc2626', icono: 'fa-user-shield' },
    arbitro: { nombre: 'Árbitro', color: '#d97706', icono: 'fa-flag' },
    cajero: { nombre: 'Cajero', color: '#16a34a', icono: 'fa-cash-register' },
};
export const rolDe = (rol) => ROLES[rol] || { nombre: 'Sin rol', color: '#737373', icono: 'fa-user' };

/**
 * Color de acento de cada sección del panel (mismos en la app: Visual.colorSeccion). Pinta la pestaña elegida,
 * el subrayado del título, las barras de las gráficas y los estados vacíos de esa sección.
 * El rojo de marca sigue siendo solo para acciones.
 */
export const ACENTOS = {
    inicio: '#d22a2d',    // rojo de marca: el inicio es la portada del panel
    torneos: '#d97706',   // oro: trofeos
    jornada: '#4f46e5',   // índigo: calendario
    partidos: '#16a34a',  // verde: la cancha
    tienda: '#ea580c',    // naranja: la caja
    cobros: '#0d9488',    // verde azulado: dinero
    escuela: '#7c3aed',   // violeta: los niños
    jugadores: '#0284c7', // azul
    cuenta: '#db2777',    // rosa
};
export const colorSeccion = (id) => ACENTOS[id] || '#737373';

/** Tema en 3 pasos: automático (el del dispositivo, null) → oscuro → claro → automático. */
export function siguienteTema(tema) {
    if (tema === 'dark') return 'light';
    if (tema === 'light') return null;
    return 'dark';
}
export const nombreTema = (tema) => tema === 'dark' ? 'Tema oscuro' : tema === 'light' ? 'Tema claro' : 'Tema automático';
export const iconoTema = (tema) => tema === 'dark' ? 'fa-moon' : tema === 'light' ? 'fa-sun' : 'fa-circle-half-stroke';

/**
 * Componentes de todas las páginas del panel (los registra el marco):
 *  <escudo-equipo nombre="Tigres" tam="chico|grande"></escudo-equipo>  → Escudo() en Identidad.kt
 *  <avatar-ini nombre="Juan Pérez" tam="chico|grande"></avatar-ini>     → Avatar()
 *  <chip-rol rol="admin"></chip-rol>                                    → ChipRol()
 *  <resaltado :texto="nombre" :busqueda="q"></resaltado>                 → TextoResaltado() en Gestos.kt
 *  <error-campo :f="d" campo="nombre"></error-campo>                    → supportingText con isError (comun/campos.js)
 */
export function registrarVisuales(app) {
    // Tonos para las plantillas (barras de porcentaje y bitácora), sin importarlos en cada página
    app.config.globalProperties.tonoPorcentaje = tonoPorcentaje;
    app.config.globalProperties.tonoAccion = tonoAccion;
    // Error junto a su campo (comun/campos.js): @input="limpiarCampo(d, 'nombre')" en el campo
    app.config.globalProperties.limpiarCampo = limpiarCampo;
    app.component('escudo-equipo', {
        props: { nombre: String, tam: String },
        template: `<span class="escudo" :class="tam" :style="{ '--eq': colorEquipo(nombre) }" aria-hidden="true">{{ nombre ? iniciales(nombre) : '?' }}</span>`,
        methods: { colorEquipo, iniciales },
    });
    app.component('avatar-ini', {
        props: { nombre: String, tam: String },
        template: `<span class="avatar-ini" :class="tam" :style="{ '--c': colorEquipo(nombre) }" aria-hidden="true">{{ iniciales(nombre) }}</span>`,
        methods: { colorEquipo, iniciales },
    });
    app.component('chip-rol', {
        props: { rol: String },
        template: `<span class="chip-rol" :style="{ '--c': rolDe(rol).color }">{{ rolDe(rol).nombre }}</span>`,
        methods: { rolDe },
    });
    // Texto con lo que coincide con la búsqueda resaltado (sin importar acentos): comun/interaccion.js
    app.component('resaltado', {
        props: { texto: [String, Number], busqueda: String },
        template: `<span><template v-for="(x, i) in tramos" :key="i"><mark v-if="x.si" class="coincide">{{ x.t }}</mark><template v-else>{{ x.t }}</template></template></span>`,
        computed: { tramos() { return tramosCoincidencia(this.texto, this.busqueda); } },
    });
    // Error de un campo bajo el campo; el campo lleva :aria-invalid="d.campo === 'x'" y aria-describedby="error-x"
    app.component('error-campo', {
        props: { f: Object, campo: String },
        template: `<span v-if="f && f.error && f.campo === campo" :id="'error-' + campo" class="error-campo" role="alert">{{ f.error }}</span>`,
    });
}

/**
 * Tono de una barra de porcentaje (ocupación, avance de la jornada): 'bajo' (<40), 'medio' (<75) o 'alto'.
 * Espejo de Visual.tonoPorcentaje en la app; el color sale de colorTono (ámbar, azul, verde).
 */
export const tonoPorcentaje = (pct) => { const p = Number(pct) || 0; return p < 40 ? 'bajo' : p < 75 ? 'medio' : 'alto'; };
export const colorTono = (tono) => ({ bajo: '#d97706', medio: '#0284c7', alto: '#16a34a' })[tono] || '#737373';

/**
 * Tipo de entrada de la bitácora, para su color e icono: 'quita' (cancelar, quitar, eliminar), 'autoriza'
 * (fuera de regla, cortesías, descuentos), 'ajusta' (inventario, recálculos, archivar) o 'cambia'. Espejo de Visual.tonoAccion.
 */
export function tonoAccion(accion) {
    const a = String(accion || '');
    if (/cancel|quitado|eliminado/.test(a)) return 'quita';
    if (['elegibilidad_forzada', 'cortesia', 'pin_cortesia', 'descuento'].includes(a)) return 'autoriza';
    if (['inventario', 'resumen_recalculado', 'torneo_archivado'].includes(a)) return 'ajusta';
    return 'cambia';
}
export const colorAccion = (tono) => ({ quita: '#dc2626', autoriza: '#7c3aed', ajusta: '#d97706', cambia: '#0284c7' })[tono] || '#737373';
