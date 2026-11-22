// Copa Cantera: efectos de sonido sintetizados con Web Audio (sin archivos que descargar).
// El navegador solo deja sonar después de un toque: `activar()` se llama al presionar "Jugar".

let ctx = null;
let silencio = (() => { try { return localStorage.getItem('copaCanteraSilencio') === '1'; } catch { return false; } })();

export const estaSilenciado = () => silencio;

export function alternarSilencio() {
    silencio = !silencio;
    try { localStorage.setItem('copaCanteraSilencio', silencio ? '1' : '0'); } catch { /* sin almacenamiento */ }
    return silencio;
}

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
