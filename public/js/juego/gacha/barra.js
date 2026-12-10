// Juego gacha: barra superior global (sistema de diseño, css/juego-sistema.css → «Barra superior global»).
// El home (#p-gacha-menu) usa la versión completa; cada sección (#p-gacha-seccion) la compacta con el mismo
// chip de cuenta (avatar + nivel + XP) y las mismas píldoras de energía, monedas y diamantes.
import { avanceCuenta } from './reglas.js';
import { ENERGIA_JUEGO, energiaJuego, textoSiguiente } from './energia.js';
import { bustoPorDefecto } from './avatar.js';
import { ICONOS } from './visual.js';
import { desbloqueado } from './progreso.js';

/** Datos de la píldora de energía: texto «valor/máximo», reloj del siguiente punto y si alcanza para la Copa. */
export function datosEnergia(usuario, ahora) {
    const e = energiaJuego(usuario, ahora);
    return { texto: `${e.valor}/${ENERGIA_JUEGO.maxima}`, reloj: e.siguiente ? textoSiguiente(e.siguiente) : '', poca: e.valor < ENERGIA_JUEGO.costo.copa };
}

/** Píldora de energía de juego (botón: tocarla ofrece comprar). */
export function pildoraEnergia(id, titulo = 'Energía de juego: historia 1, Copa 3. Toca para comprar con diamantes') {
    return `<button class="ccg-pildora cc-energia" id="${id}" title="${titulo}">${ICONOS.rayo}<b></b><small></small><span class="cc-mas" aria-hidden="true"><i class="fa-solid fa-plus"></i></span></button>`;
}

/** Actualiza una píldora de energía ya pintada (la del home o la de una sección). */
export function pintarEnergiaEn(caja, usuario, ahora = Date.now()) {
    if (!caja || !usuario) return;
    const d = datosEnergia(usuario, ahora);
    caja.querySelector('b').textContent = d.texto;
    caja.querySelector('small').textContent = d.reloj;
    caja.classList.toggle('poca', d.poca);
}

/** Chip compacto de la cuenta: avatar, nivel y barra de XP (lleva al perfil). */
export function chipCuenta(usuario, esc) {
    const a = avanceCuenta(usuario.xpCuenta);
    return `<button class="cc-cuenta" data-ir="gacha-perfil" aria-label="Perfil de ${esc(usuario.nombre || 'Sin nombre')}, nivel ${a.nivel}">
      <span class="cc-cuenta-avatar">${bustoPorDefecto(usuario.uid || 'yo', { apariencia: usuario.apariencia })}</span>
      <span class="cc-cuenta-datos"><span class="cc-nivel">Nv. ${a.nivel}</span><i class="gacha-barra" style="--v:${Math.round(a.avance * 100)}%"></i></span>
    </button>`;
}

/** Los diamantes salen en la barra desde que se desbloquean o desde que tienes alguno (p. ej. el regalo de inicio en el nivel 1). */
export const verDiamantes = (usuario) => desbloqueado(usuario.nivelCuenta, 'diamantes') || (usuario.recursos?.diamantes || 0) > 0;
