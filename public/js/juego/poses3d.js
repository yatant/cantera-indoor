// Copa Cantera: bailes y poses de los futbolistas 3D cuando no están jugando (el complejo, los minijuegos y la portería
// de las secciones). `poseBaile` es pura; `ponerPose` la aplica a las articulaciones de personaje3d.js.
const ONDA = Math.PI * 2;
export const COLOR_CAT = { C: '#a9b7d0', B: '#3ddc62', A: '#3fa9ff', S: '#3468ff', SR: '#ffbf1f', SSR: '#ffbf1f', UR: '#ff6b6b', SP: '#2ee6c0', SS: '#ff4b55', SSS: '#38d6ff' };
export const BAILES = Object.freeze(['ola', 'saludo', 'brincos', 'pasos', 'molino', 'porra']);

/**
 * Pose de un baile en el segundo `t` (puro, sin 3D): alturas en metros, giros en radianes.
 * `I`/`D` = lado izquierdo y derecho; `hombro` positivo sube el brazo por el frente, `abre` lo abre de lado.
 */
export function poseBaile(baile, t) {
    const p = { x: 0, y: 0, aplasta: 1, giro: 0, ladeo: 0, inclina: 0, cabeza: 0, hombroI: 0, hombroD: 0, abreI: 0.15, abreD: 0.15, codoI: 0.3, codoD: 0.3, musloI: 0, musloD: 0, rodillaI: 0, rodillaD: 0 };
    const s = Math.sin(t * ONDA), c = Math.cos(t * ONDA), medio = Math.abs(Math.sin(t * Math.PI));
    if (baile === 'ola') Object.assign(p, { y: medio * 0.07, ladeo: s * 0.12, cabeza: -s * 0.16, abreI: 1.7 + s * 0.6, abreD: 1.7 - s * 0.6, codoI: 0.5 + s * 0.4, codoD: 0.5 - s * 0.4 });
    else if (baile === 'saludo') Object.assign(p, { y: medio * 0.03, cabeza: s * 0.1, ladeo: s * 0.04, abreD: 2.5 + Math.sin(t * ONDA * 2) * 0.32, codoD: 0.25, giro: s * 0.1 });
    else if (baile === 'brincos') {
        const k = Math.max(0, s);
        Object.assign(p, { y: k * 0.5, aplasta: k > 0 ? 1 + k * 0.08 : 1 + s * 0.13, abreI: 0.4 + k * 2.3, abreD: 0.4 + k * 2.3, musloI: k * 0.9, musloD: k * 0.35, rodillaI: -k * 1.5, rodillaD: -k * 1 });
    } else if (baile === 'pasos') Object.assign(p, { y: Math.abs(s) * 0.08, giro: c * 0.25, musloI: Math.max(0, s) * 0.95, rodillaI: -Math.max(0, s) * 1.25, musloD: Math.max(0, -s) * 0.95, rodillaD: -Math.max(0, -s) * 1.25, hombroI: -s * 0.9, hombroD: s * 0.9, codoI: 1.4, codoD: 1.4 });
    else if (baile === 'molino') Object.assign(p, { y: medio * 0.06, giro: t * ONDA / 2, abreI: 1.5, abreD: 1.5, codoI: 0, codoD: 0, cabeza: 0.12 });
    else if (baile === 'guardia') Object.assign(p, { x: Math.sin(t * ONDA * 0.35) * 1.1, y: -0.12 + medio * 0.05, inclina: 0.12, abreI: 1.25 + s * 0.12, abreD: 1.25 - s * 0.12, codoI: 0.5, codoD: 0.5, musloI: 0.42, musloD: 0.42, rodillaI: -0.8, rodillaD: -0.8 });
    else if (baile === 'porra') Object.assign(p, { y: Math.abs(s) * 0.12, ladeo: s * 0.07, hombroI: 2.5 + s * 0.45, hombroD: 2.5 - s * 0.45, codoI: 0.4, codoD: 0.4, cabeza: s * 0.12 });
    return p;
}

/** Aplica una pose a las articulaciones de personaje3d.js. */
export function ponerPose(partes, raiz, p, { yBase = 0, escala = 1, yaw = 0 } = {}) {
    raiz.position.set(p.x * escala, yBase + p.y * escala, 0);
    raiz.scale.set(escala * (2 - p.aplasta), escala * p.aplasta, escala * (2 - p.aplasta));
    raiz.rotation.y = yaw + p.giro;
    partes.cuerpo.rotation.set(p.inclina, 0, p.ladeo);
    partes.cabeza.rotation.set(0, 0, p.cabeza);
    partes.brazoI.hombro.rotation.set(-p.hombroI, 0, p.abreI); partes.brazoD.hombro.rotation.set(-p.hombroD, 0, -p.abreD);
    partes.brazoI.codo.rotation.x = -p.codoI; partes.brazoD.codo.rotation.x = -p.codoD;
    partes.piernaI.cadera.rotation.x = -p.musloI; partes.piernaD.cadera.rotation.x = -p.musloD;
    partes.piernaI.rodilla.rotation.x = -p.rodillaI; partes.piernaD.rodilla.rotation.x = -p.rodillaD;
}
