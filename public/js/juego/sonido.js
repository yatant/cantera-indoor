// Copa Cantera: efectos de sonido, ruido del público y música de los menús, todo sintetizado con
// Web Audio (sin archivos que descargar). El navegador solo deja sonar después de un toque:
// `activar()` se llama con el primer toque.

let ctx = null;
let silencio = (() => { try { return localStorage.getItem('copaCanteraSilencio') === '1'; } catch { return false; } })();

export const estaSilenciado = () => silencio;

export function alternarSilencio() {
    silencio = !silencio;
    try { localStorage.setItem('copaCanteraSilencio', silencio ? '1' : '0'); } catch { /* sin almacenamiento */ }
    if (silencio) { detenerMusica(); detenerPublico(); }
    return silencio;
}

// Música y público (se apagan juntos con su propio botón)
let musicaOn = (() => { try { return localStorage.getItem('copaCanteraMusica') !== '0'; } catch { return true; } })();
export const musicaActiva = () => musicaOn;
export function alternarMusica() {
    musicaOn = !musicaOn;
    try { localStorage.setItem('copaCanteraMusica', musicaOn ? '1' : '0'); } catch { /* sin almacenamiento */ }
    if (!musicaOn) { detenerMusica(); detenerPublico(); }
    return musicaOn;
}
const puedeAmbiente = () => ctx && !silencio && musicaOn;

export function activar() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
}

function tono(frec, dur, { tipo = 'sine', vol = 0.2, hasta = null, retraso = 0 } = {}) {
    const t = ctx.currentTime + retraso;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = tipo;
    o.frequency.setValueAtTime(frec, t);
    if (hasta) o.frequency.exponentialRampToValueAtTime(hasta, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
}

function ruido(dur, { vol = 0.25, frec = 1200, retraso = 0 } = {}) {
    const t = ctx.currentTime + retraso;
    const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = ctx.createBufferSource();
    const filtro = ctx.createBiquadFilter();
    filtro.type = 'bandpass'; filtro.frequency.value = frec;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.buffer = buf;
    src.connect(filtro).connect(g).connect(ctx.destination);
    src.start(t);
}

const SONIDOS = {
    pase: () => { ruido(0.06, { vol: 0.25, frec: 900 }); tono(180, 0.06, { vol: 0.12 }); },
    tiro: () => { ruido(0.1, { vol: 0.4, frec: 600 }); tono(140, 0.1, { vol: 0.2, hasta: 60 }); },
    tiroFuego: () => { ruido(0.35, { vol: 0.45, frec: 400 }); tono(220, 0.35, { tipo: 'sawtooth', vol: 0.12, hasta: 70 }); },
    robo: () => ruido(0.08, { vol: 0.3, frec: 500 }),
    rayo: () => { ruido(0.4, { vol: 0.35, frec: 2500 }); tono(90, 0.4, { tipo: 'sawtooth', vol: 0.12, hasta: 40 }); tono(1800, 0.15, { tipo: 'square', vol: 0.04, retraso: 0.05 }); },
    hielo: () => { [2093, 2637, 3136].forEach((f, i) => tono(f, 0.25, { tipo: 'sine', vol: 0.06, retraso: i * 0.05 })); ruido(0.3, { vol: 0.15, frec: 4000 }); },
    gigante: () => { tono(70, 0.6, { tipo: 'sine', vol: 0.3, hasta: 35 }); ruido(0.5, { vol: 0.3, frec: 150 }); },
    poderDef: () => { [392, 523, 659].forEach((f, i) => tono(f, 0.18, { tipo: 'triangle', vol: 0.1, retraso: i * 0.06 })); ruido(0.3, { vol: 0.15, frec: 1200 }); },
    super: () => { tono(110, 0.5, { tipo: 'sawtooth', vol: 0.14, hasta: 880 }); [659, 880, 1175].forEach((f, i) => tono(f, 0.22, { tipo: 'triangle', vol: 0.1, retraso: 0.25 + i * 0.07 })); ruido(0.5, { vol: 0.2, frec: 900 }); },
    superListo: () => [784, 1047].forEach((f, i) => tono(f, 0.12, { tipo: 'triangle', vol: 0.08, retraso: i * 0.08 })),
    poste: () => { tono(880, 0.25, { tipo: 'triangle', vol: 0.18 }); tono(1320, 0.18, { tipo: 'triangle', vol: 0.08 }); },
    atajada: () => { ruido(0.12, { vol: 0.35, frec: 300 }); },
    silbato: () => { tono(2600, 0.22, { tipo: 'square', vol: 0.05 }); tono(2750, 0.22, { tipo: 'square', vol: 0.04 }); },
    final: () => { [0, 0.3, 0.6].forEach(r => tono(2600, r === 0.6 ? 0.6 : 0.22, { tipo: 'square', vol: 0.05, retraso: r })); },
    gol: () => {
        ruido(1.6, { vol: 0.22, frec: 800 });
        [523, 659, 784, 1047].forEach((f, i) => tono(f, 0.25, { tipo: 'triangle', vol: 0.12, retraso: i * 0.1 }));
    },
    golContra: () => { tono(330, 0.3, { tipo: 'triangle', vol: 0.12, hasta: 220 }); ruido(0.8, { vol: 0.08, frec: 500 }); },
    boton: () => tono(660, 0.05, { tipo: 'triangle', vol: 0.08 }),
    victoria: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tono(f, 0.3, { tipo: 'triangle', vol: 0.12, retraso: i * 0.12 })),
    derrota: () => [392, 330, 262].forEach((f, i) => tono(f, 0.35, { tipo: 'triangle', vol: 0.1, retraso: i * 0.18 })),
};

export function sonar(nombre) {
    if (silencio || !ctx || !SONIDOS[nombre]) return;
    try { SONIDOS[nombre](); } catch { /* audio no disponible */ }
}

export function vibrar(ms) {
    if (silencio) return;
    try { navigator.vibrate?.(ms); } catch { /* sin vibración */ }
}

// ---------------------------------------------------------------- Público del estadio

let publico = null;

/** Ruido de fondo del público (ruido filtrado en bucle). */
export function iniciarPublico() {
    if (!puedeAmbiente() || publico) return;
    try {
        const dur = 3;
        const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
        const d = buf.getChannelData(0);
        let ultimo = 0;
        for (let i = 0; i < d.length; i++) { ultimo = (ultimo + (Math.random() * 2 - 1) * 0.12) * 0.985; d[i] = ultimo * 3; }
        const src = ctx.createBufferSource();
        src.buffer = buf; src.loop = true;
        const filtro = ctx.createBiquadFilter();
        filtro.type = 'bandpass'; filtro.frequency.value = 650; filtro.Q.value = 0.5;
        const g = ctx.createGain();
        g.gain.value = 0.0001;
        g.gain.setTargetAtTime(0.06, ctx.currentTime, 0.8);
        src.connect(filtro).connect(g).connect(ctx.destination);
        src.start();
        publico = { src, g };
    } catch { publico = null; }
}

/** Qué tan emocionado está el público (0 tranquilo … 1 jugada de peligro). */
export function intensidadPublico(x) {
    if (!publico) return;
    publico.g.gain.setTargetAtTime(0.05 + 0.13 * Math.max(0, Math.min(1, x)), ctx.currentTime, 0.4);
}

/** Grito y aplausos del público en un gol. */
export function festejoPublico(fuerte = true) {
    if (!publico) return;
    const t = ctx.currentTime;
    publico.g.gain.cancelScheduledValues(t);
    publico.g.gain.setTargetAtTime(fuerte ? 0.4 : 0.15, t, 0.08);
    publico.g.gain.setTargetAtTime(0.07, t + 2.2, 0.8);
    if (fuerte) for (let i = 0; i < 8; i++) ruido(0.06, { vol: 0.12, frec: 1800, retraso: 0.4 + i * 0.28 });
}

export function detenerPublico() {
    if (!publico) return;
    try { publico.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.2); publico.src.stop(ctx.currentTime + 0.8); } catch { /* ya paró */ }
    publico = null;
}

// ---------------------------------------------------------------- Música de los menús

let musica = null;
const ACORDES = [[220, 261.6, 329.6], [174.6, 220, 261.6], [261.6, 329.6, 392], [196, 246.9, 293.7]]; // Am F C G

/** Ritmo sencillo y alegre (bajo, acordes cortos y platillo) mientras se está en los menús. */
export function iniciarMusica() {
    if (!puedeAmbiente() || musica) return;
    const tempo = 112, negra = 60 / tempo;
    let siguiente = ctx.currentTime + 0.1, paso = 0;
    const maestro = ctx.createGain();
    maestro.gain.value = 0.0001;
    maestro.gain.setTargetAtTime(0.5, ctx.currentTime, 0.5);
    maestro.connect(ctx.destination);
    const nota = (frec, inicio, dur, tipo, vol) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = tipo; o.frequency.value = frec;
        g.gain.setValueAtTime(vol, inicio); g.gain.exponentialRampToValueAtTime(0.001, inicio + dur);
        o.connect(g).connect(maestro); o.start(inicio); o.stop(inicio + dur + 0.02);
    };
    const platillo = (inicio, vol) => {
        const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.05), ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
        const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        f.type = 'highpass'; f.frequency.value = 6000; g.gain.value = vol;
        src.buffer = buf; src.connect(f).connect(g).connect(maestro); src.start(inicio);
    };
    const programar = () => {
        while (siguiente < ctx.currentTime + 0.4) {
            const acorde = ACORDES[Math.floor(paso / 8) % ACORDES.length];
            const enCompas = paso % 8;
            if (enCompas % 4 === 0) nota(acorde[0] / 2, siguiente, negra * 0.9, 'triangle', 0.16);
            if (enCompas === 2 || enCompas === 6) acorde.forEach(f => nota(f, siguiente, negra * 0.35, 'square', 0.018));
            if (enCompas === 3 || enCompas === 7) nota(acorde[(paso >> 3) % 3] * 2, siguiente, negra * 0.3, 'triangle', 0.04);
            platillo(siguiente, enCompas % 2 ? 0.05 : 0.025);
            siguiente += negra / 2;
            paso++;
        }
    };
    programar();
    musica = { id: setInterval(programar, 150), maestro };
}

export function detenerMusica() {
    if (!musica) return;
    clearInterval(musica.id);
    try { musica.maestro.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.15); } catch { /* sin audio */ }
    const m = musica;
    setTimeout(() => { try { m.maestro.disconnect(); } catch { /* ya */ } }, 800);
    musica = null;
}
