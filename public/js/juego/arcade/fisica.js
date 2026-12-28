// Copa Cantera · Arcade: la física y las cuentas de los minijuegos, sin dibujo (pruebas en scripts/arcade.test.mjs).

export const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
/** Multiplicador por racha: ×1 al principio y sube uno cada `cada` aciertos, hasta `tope`. */
export const multiplo = (racha, cada = 4, tope = 5) => Math.min(tope, 1 + Math.floor(racha / cada));

// ---------------------------------------------------------------- Tiro maestro
/**
 * Lee el trazo del dedo ([{ x, y, t }] en pixeles). Regresa null si fue un toque; si no, { efecto, tiempo }:
 * `efecto` (-1 a 1) es qué tan curvo fue y hacia qué lado, y `tiempo` lo que tarda el balón en llegar.
 */
export function leerTrazo(p) {
    if (!p || p.length < 2) return null;
    const a = p[0], b = p[p.length - 1], dx = b.x - a.x, dy = b.y - a.y, largo = Math.hypot(dx, dy);
    if (largo < 34) return null;
    let panza = 0;
    for (const q of p) { const d = ((q.x - a.x) * dy - (q.y - a.y) * dx) / largo; if (Math.abs(d) > Math.abs(panza)) panza = d; }
    const efecto = Math.abs(panza) / largo < 0.05 ? 0 : limitar(-panza / largo * 3.4, -1, 1);
    const rapidez = largo / Math.max(16, b.t - a.t);            // pixeles por milisegundo
    return { efecto, tiempo: limitar(0.95 - rapidez * 0.16, 0.5, 0.92) };
}
/** Posición del balón en `u` (0 a 1) del vuelo de `de` a `a` ({x,y,z}); el efecto lo abre hacia un lado y regresa. */
export function vuelo(de, a, u, efecto = 0, alto = 0.6) {
    const arco = 4 * u * (1 - u);
    return { x: de.x + (a.x - de.x) * u + efecto * arco * 2.6, y: Math.max(0.2, de.y + (a.y - de.y) * u + arco * alto), z: de.z + (a.z - de.z) * u };
}

// ---------------------------------------------------------------- Corcholatas (discos en una mesa)
/** Medidas de la mesa en metros del juego: la Cancha Azul de fútbol 7, a lo largo de Z. */
export const MESA = Object.freeze({ x: 14.1, z: 24.6, gol: 3.8, roce: 9.5, rebote: 0.72 });
/** Tiro con resortera: el dedo jala (dx, dz) metros y la corcholata sale al revés. */
export function resortera(dx, dz, tope = 9) {
    const l = Math.hypot(dx, dz), f = Math.min(1, l / tope);
    if (f < 0.08) return null;
    return { vx: -dx / l * f * 38, vz: -dz / l * f * 38, fuerza: f };
}
/**
 * Avanza `dt` segundos los discos [{ x, z, vx, vz, r, m, balon }]. Regresa { gol, choques: [[i, j, fuerza]], quietos }.
 * `gol` es -1 si el balón entró en la portería de z negativa, 1 en la otra y 0 si no entró.
 */
export function pasoDiscos(discos, dt) {
    const pasos = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / pasos, choques = [];
    let gol = 0, quietos = true;
    for (let k = 0; k < pasos && !gol; k++) {
        for (const d of discos) {
            const v = Math.hypot(d.vx, d.vz);
            if (v > 0) { const n = Math.max(0, v - MESA.roce * (d.balon ? 0.7 : 1) * h - v * 0.5 * h) / v; d.vx *= n; d.vz *= n; }
            d.x += d.vx * h; d.z += d.vz * h;
            if (Math.abs(d.x) > MESA.x - d.r) { d.x = Math.sign(d.x) * (MESA.x - d.r); d.vx *= -MESA.rebote; }
            if (Math.abs(d.z) > MESA.z - d.r) {
                if (d.balon && Math.abs(d.x) < MESA.gol - d.r * 0.6) { if (Math.abs(d.z) > MESA.z + d.r * 0.4) { gol = Math.sign(d.z); break; } } else { d.z = Math.sign(d.z) * (MESA.z - d.r); d.vz *= -MESA.rebote; }
            }
        }
        for (let i = 0; i < discos.length; i++) for (let j = i + 1; j < discos.length; j++) {
            const a = discos[i], b = discos[j], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 0.001, junto = a.r + b.r;
            if (l >= junto) continue;
            const nx = dx / l, nz = dz / l, total = a.m + b.m, encima = junto - l;
            a.x -= nx * encima * b.m / total; a.z -= nz * encima * b.m / total; b.x += nx * encima * a.m / total; b.z += nz * encima * a.m / total;
            const vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
            if (vn >= 0) continue;
            const imp = -(1.9) * vn / (1 / a.m + 1 / b.m);
            a.vx -= imp / a.m * nx; a.vz -= imp / a.m * nz; b.vx += imp / b.m * nx; b.vz += imp / b.m * nz;
            choques.push([i, j, -vn]);
        }
    }
    for (const d of discos) if (Math.hypot(d.vx, d.vz) > 0.05) quietos = false; else d.vx = d.vz = 0;
    return { gol, choques, quietos };
}
/** Tira en seco: copia los discos, los deja rodar y regresa { gol, discos }. */
export function simularTiro(discos, i, tiro, segundos = 4) {
    const c = discos.map(d => ({ ...d }));
    c[i].vx = tiro.vx; c[i].vz = tiro.vz;
    for (let t = 0; t < segundos; t += 1 / 40) { const r = pasoDiscos(c, 1 / 40); if (r.gol) return { gol: r.gol, discos: c }; if (r.quietos) break; }
    return { gol: 0, discos: c };
}
/**
 * El tiro del rival (equipo 1, que ataca hacia z positiva): prueba `intentos` tiros y se queda con el mejor.
 * `error` (radianes) le quita puntería para que se le pueda ganar.
 */
export function tiroRival(discos, { intentos = 36, error = 0.06, rnd = Math.random } = {}) {
    const balon = discos.find(d => d.balon), suyos = discos.map((d, i) => [d, i]).filter(([d]) => d.eq === 1);
    let mejor = null;
    for (let k = 0; k < intentos; k++) {
        const [d, i] = suyos[k % suyos.length];
        // Apunta a pegarle al balón de modo que salga hacia la portería (con algo de azar)
        const gx = (rnd() - 0.5) * MESA.gol * 1.4, ax = gx - balon.x, az = MESA.z - balon.z, l = Math.hypot(ax, az) || 1;
        const px = balon.x - ax / l * (balon.r + d.r) * 0.95 - d.x, pz = balon.z - az / l * (balon.r + d.r) * 0.95 - d.z;
        const a = Math.atan2(pz, px) + (rnd() - 0.5) * 0.12, v = 16 + rnd() * 22, tiro = { vx: Math.cos(a) * v, vz: Math.sin(a) * v };
        const r = simularTiro(discos, i, tiro, 3), b = r.discos.find(x => x.balon);
        const vale = r.gol === 1 ? 1000 : r.gol === -1 ? -1000 : b.z - Math.abs(b.x) * 0.4;
        if (!mejor || vale > mejor.vale) mejor = { i, vale, a, v };
    }
    const a = mejor.a + (rnd() - 0.5) * 2 * error;
    return { i: mejor.i, vx: Math.cos(a) * mejor.v, vz: Math.sin(a) * mejor.v };
}

// ---------------------------------------------------------------- Pádel
export const PADEL = Object.freeze({ x: 5, z: 10, red: 0.95, g: 9.8, r: 0.13, pared: 3.1 });
/** Velocidad para que la bola vaya de `de` y pique en (x, z) en `t` segundos. */
export const golpePadel = (de, x, z, t) => ({ vx: (x - de.x) / t, vz: (z - de.z) / t, vy: (PADEL.r - de.y) / t + PADEL.g * t / 2 });
/** El tiempo de vuelo pedido, o el necesario para librar la red con holgura. */
export function tiempoSobreRed(de, x, z, t) {
    for (let k = 0; k < 14; k++) {
        const u = -de.z / (z - de.z), v = golpePadel(de, x, z, t), s = u * t, y = de.y + v.vy * s - PADEL.g * s * s / 2;
        if (u <= 0 || u >= 1 || y > PADEL.red + 0.3) return t;
        t += 0.06;
    }
    return t;
}
/** Avanza la bola { x, y, z, vx, vy, vz }. Regresa lo que tocó: '' | 'piso' | 'pared' | 'red'. */
export function pasoPadel(b, dt) {
    const antes = b.z;
    b.vy -= PADEL.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    if (antes * b.z < 0 && b.y < PADEL.red) { b.z = Math.sign(antes) * 0.15; b.vz *= -0.15; b.vx *= 0.3; return 'red'; }
    if (b.y < PADEL.r) { b.y = PADEL.r; b.vy = Math.abs(b.vy) * 0.74; b.vx *= 0.86; b.vz *= 0.86; return 'piso'; }
    if (Math.abs(b.z) > PADEL.z - PADEL.r && b.vz * b.z > 0) { b.z = Math.sign(b.z) * (PADEL.z - PADEL.r); b.vz *= -0.66; return 'pared'; }
    if (Math.abs(b.x) > PADEL.x - PADEL.r && b.vx * b.x > 0) { b.x = Math.sign(b.x) * (PADEL.x - PADEL.r); b.vx *= -0.7; return 'pared'; }
    return '';
}
/** Dónde y cuándo conviene pegarle: ya picó una vez del `lado` (1 cerca, -1 lejos) y va bajando a buena altura. */
export function dondePegar(bola, lado) {
    const b = { ...bola };
    let piques = bola.piques || 0, pique = null;
    for (let t = 0; t < 4; t += 1 / 60) {
        if (pasoPadel(b, 1 / 60) === 'piso') { piques++; if (!pique) pique = { x: b.x, z: b.z }; if (piques > 1) return { x: b.x, z: b.z, t, pique }; }
        if (piques === 1 && b.z * lado > 0 && b.vy < 0 && b.y < 1.15) return { x: b.x, z: b.z, t, pique: pique || { x: b.x, z: b.z } };
    }
    return { x: b.x, z: b.z, t: 4, pique: pique || { x: b.x, z: b.z } };
}

// ---------------------------------------------------------------- Muro de cristal
/** Rebote de la bola en la raqueta según dónde pegó (-1 a 1); la rapidez se conserva. */
export function reboteRaqueta(donde, rapidez) { const a = limitar(donde, -1, 1) * 1.02; return { vx: Math.sin(a) * rapidez, vz: -Math.cos(a) * rapidez }; }
/** ¿La bola (radio r) toca el bloque { x, z, w, d }? Regresa el eje del rebote ('x' o 'z') o ''. */
export function tocaBloque(b, q, r) {
    const dx = b.x - q.x, dz = b.z - q.z, px = q.w / 2 + r - Math.abs(dx), pz = q.d / 2 + r - Math.abs(dz);
    if (px <= 0 || pz <= 0) return '';
    return px < pz ? 'x' : 'z';
}
/** Bloques de un nivel: [{ c, f, golpes, tipo }]. Los dibujos se repiten cada 5 niveles y cada vuelta aguantan más. */
export function nivelMuro(n, columnas = 8) {
    const filas = Math.min(7, 4 + Math.floor((n - 1) / 2)), figura = (n - 1) % 5, vuelta = Math.floor((n - 1) / 5), salen = [], m = (columnas - 1) / 2;
    for (let f = 0; f < filas; f++) for (let c = 0; c < columnas; c++) {
        const d = Math.abs(c - m);
        const va = [true, (c + f) % 2 === 0 || f === 0, d <= f + 0.5, c % 3 !== 2 || f === 0, d + Math.abs(f - (filas - 1) / 2) > 1.6][figura];
        if (!va) continue;
        const duro = f === 0 && n > 1 ? 2 : 1;
        salen.push({ c, f, golpes: duro + vuelta, tipo: (c * 7 + f * 3 + n) % 11 === 0 ? 'sorpresa' : duro > 1 ? 'duro' : 'normal' });
    }
    return salen;
}

// ---------------------------------------------------------------- Jonrón
/**
 * Batazo según el `desfase` en segundos (negativo = temprano). Regresa { tipo: 'strike' | 'foul' | 'hit' | 'jonron',
 * angulo (radianes, negativo = izquierda), distancia en metros }.
 */
export function batazo(desfase, rnd = Math.random) {
    const e = Math.abs(desfase);
    if (e > 0.17) return { tipo: 'strike', angulo: 0, distancia: 0 };
    const angulo = desfase * 6.4;
    if (e > 0.125) return { tipo: 'foul', angulo: angulo * 1.25, distancia: 18 + rnd() * 14 };
    const distancia = Math.round(148 - e * 780 - rnd() * 9);
    return { tipo: distancia >= 95 ? 'jonron' : 'hit', angulo, distancia };
}

// ---------------------------------------------------------------- Tochito
/** Rapidez de la carrera (m/s) según las yardas recorridas. */
export const rapidezTochito = (yardas) => Math.min(24, 10.5 + yardas / 65);
/**
 * Una fila de obstáculos en 3 carriles: siempre queda por dónde pasar. Regresa ['', 'rival', 'costal' (saltar),
 * 'barra' (barrerse)] por carril.
 */
export function filaTochito(yardas, rnd = Math.random) {
    const libre = Math.floor(rnd() * 3), dificil = Math.min(1, yardas / 700);
    return [0, 1, 2].map(c => {
        const x = rnd();
        if (c === libre) return x < 0.25 * dificil ? 'costal' : x < 0.45 * dificil ? 'barra' : '';
        return x < 0.3 - dificil * 0.2 ? '' : x < 0.62 ? 'rival' : x < 0.82 ? 'costal' : 'barra';
    });
}
