// Copa Cantera: conexión directa entre dos teléfonos (WebRTC) para jugar contra un amigo, sin pasar
// por Firestore ni por un servidor nuestro. Los teléfonos se "presentan" intercambiando un código:
// el anfitrión crea uno, el amigo lo pega y le regresa otro; después todo viaja directo entre los dos.
// Solo hay un servidor STUN público para que cada teléfono sepa su dirección; no ve el partido.

const CONFIG = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }] };
const PREFIJO = 'CC1.';        // código largo: el SDP completo comprimido (respaldo)
const PREFIJO_CORTO = 'CC2.';  // código corto: solo lo que cambia entre conexiones

// ---- Códigos: la descripción de la conexión en base64 (para copiar y pegar)

const aBase64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deBase64 = (txt) => Uint8Array.from(atob(txt.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

async function transformar(bytes, Stream) {
    const s = new Blob([bytes]).stream().pipeThrough(new Stream('deflate-raw'));
    return new Uint8Array(await new Response(s).arrayBuffer());
}

// ---- Código corto. Un canal de datos WebRTC siempre lleva el mismo SDP salvo: usuario y contraseña
// ICE, la huella del certificado, el papel DTLS (setup) y las direcciones (candidatos). Solo eso se
// manda, en binario, y el otro teléfono vuelve a armar el SDP. Si algo no cabe en este formato
// (otra huella, otra cosa que no sea un canal de datos…) se usa el código largo.

const ICE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'; // letras válidas en ICE
const TIPOS = ['host', 'srflx', 'prflx', 'relay'];
const PREFERENCIA = { host: 126, srflx: 100, prflx: 110, relay: 0 };
const SETUP = ['actpass', 'active', 'passive'];
const MDNS = /^([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})\.local$/i;
const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const hex = (bytes) => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
const deHex = (txt) => txt.match(/../g).map(h => parseInt(h, 16));

/** Texto ICE (6 bits por letra) → bytes, con su largo al frente. null si trae letras raras. */
function empacarIce(txt) {
    if (!txt || txt.length > 255 || [...txt].some(c => !ICE.includes(c))) return null;
    const bits = [...txt].map(c => ICE.indexOf(c).toString(2).padStart(6, '0')).join('');
    const bytes = [txt.length];
    for (let i = 0; i < bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8).padEnd(8, '0'), 2));
    return bytes;
}

/** IPv6 en texto → 16 bytes (null si no se entiende). */
function ipv6ABytes(ip) {
    if (!/^[0-9a-f:.]+$/i.test(ip) || ip.includes('.')) return null;
    const [izq, der, ...resto] = ip.split('::');
    if (resto.length) return null;
    const a = izq ? izq.split(':') : [], b = der !== undefined ? (der ? der.split(':') : []) : null;
    const grupos = b ? [...a, ...Array(8 - a.length - b.length).fill('0'), ...b] : a;
    if (grupos.length !== 8 || grupos.some(g => !/^[0-9a-f]{1,4}$/i.test(g))) return null;
    return grupos.flatMap(g => { const n = parseInt(g, 16); return [n >> 8, n & 255]; });
}

function ipv6DeBytes(b) {
    const grupos = [];
    for (let i = 0; i < 16; i += 2) grupos.push(((b[i] << 8) | b[i + 1]).toString(16));
    return grupos.join(':');
}

/** Dirección de un candidato → { tipo (0 IPv4, 1 IPv6, 2 nombre .local), bytes } o null. */
function direccionABytes(dir) {
    const v4 = dir.match(IPV4);
    if (v4) { const b = v4.slice(1).map(Number); return b.every(n => n < 256) ? { tipo: 0, bytes: b } : null; }
    const m = dir.match(MDNS);
    if (m) return { tipo: 2, bytes: deHex(m.slice(1).join('')) };
    const v6 = ipv6ABytes(dir);
    return v6 ? { tipo: 1, bytes: v6 } : null;
}

/** SDP de un canal de datos → bytes del código corto, o null si no cabe en el formato. */
export function sdpACorto(desc) {
    if (!['offer', 'answer'].includes(desc?.type) || typeof desc.sdp !== 'string') return null;
    const lineas = desc.sdp.split(/\r?\n/);
    const valor = (nombre) => { const l = lineas.find(x => x.startsWith(`a=${nombre}:`)); return l ? l.slice(nombre.length + 3).trim() : null; };
    const medios = lineas.filter(l => l.startsWith('m='));
    if (medios.length !== 1 || !/^m=application \d+ UDP\/DTLS\/SCTP webrtc-datachannel$/.test(medios[0].trim())) return null;
    if (valor('mid') !== '0' || valor('sctp-port') !== '5000') return null;
    const setup = SETUP.indexOf(valor('setup'));
    const huella = (valor('fingerprint') || '').match(/^sha-256 ((?:[0-9A-F]{2}:){31}[0-9A-F]{2})$/i);
    const usuario = empacarIce(valor('ice-ufrag')), clave = empacarIce(valor('ice-pwd'));
    if (setup < 0 || !huella || !usuario || !clave) return null;

    const candidatos = [], vistos = new Set();
    for (const l of lineas.filter(x => x.startsWith('a=candidate:'))) {
        const [, comp, proto, , dir, puerto, typ, tipo] = l.slice(12).trim().split(/\s+/);
        if (proto?.toLowerCase() !== 'udp') continue;          // los TCP casi nunca hacen falta
        if (comp !== '1' || typ !== 'typ' || !TIPOS.includes(tipo)) return null;
        const d = direccionABytes(dir), p = Number(puerto);
        if (!d || !Number.isInteger(p) || p < 1 || p > 65535) return null;
        if (vistos.has(`${dir} ${p}`)) continue;
        vistos.add(`${dir} ${p}`);
        candidatos.push([TIPOS.indexOf(tipo) | (d.tipo << 2), ...d.bytes, p >> 8, p & 255]);
    }
    if (!candidatos.length || candidatos.length > 255) return null;
    return Uint8Array.from([
        (desc.type === 'answer' ? 1 : 0) | (setup << 1),
        ...usuario, ...clave, ...deHex(huella[1].replace(/:/g, '')),
        candidatos.length, ...candidatos.flat(),
    ]);
}

/** Bytes del código corto → { type, sdp } armado de nuevo. Falla si el código está incompleto. */
export function cortoASdp(bytes) {
    let i = 0;
    const leer = (n) => {
        if (i + n > bytes.length) throw new Error('Código incompleto');
        const r = Array.from(bytes.slice(i, i + n)); i += n; return r;
    };
    const leerIce = () => {
        const [largo] = leer(1);
        const bits = leer(Math.ceil(largo * 6 / 8)).map(b => b.toString(2).padStart(8, '0')).join('');
        let txt = '';
        for (let k = 0; k < largo; k++) txt += ICE[parseInt(bits.slice(k * 6, k * 6 + 6), 2)];
        return txt;
    };
    const [cabecera] = leer(1);
    const setup = SETUP[(cabecera >> 1) & 3];
    if (!setup) throw new Error('Código incompleto');
    const usuario = leerIce(), clave = leerIce();
    const huella = leer(32).map(b => b.toString(16).padStart(2, '0').toUpperCase()).join(':');
    const [cuantos] = leer(1);
    const candidatos = [];
    for (let k = 0; k < cuantos; k++) {
        const [marca] = leer(1);
        const tipo = TIPOS[marca & 3], forma = marca >> 2;
        let dir;
        if (forma === 0) dir = leer(4).join('.');
        else if (forma === 1) dir = ipv6DeBytes(leer(16));
        else if (forma === 2) { const h = hex(leer(16)); dir = `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}.local`; }
        else throw new Error('Código incompleto');
        const [alto, bajo] = leer(2);
        const prioridad = PREFERENCIA[tipo] * 2 ** 24 + (65535 - k) * 256 + 255;
        const extra = tipo === 'host' ? '' : ` raddr ${forma === 1 ? '::' : '0.0.0.0'} rport 0`;
        candidatos.push(`a=candidate:${k + 1} 1 udp ${prioridad} ${dir} ${(alto << 8) | bajo} typ ${tipo}${extra}`);
    }
    if (i !== bytes.length) throw new Error('Código incompleto');
    const sdp = [
        'v=0', 'o=- 1 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0', 'a=msid-semantic: WMS',
        'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0',
        ...candidatos, 'a=end-of-candidates',
        `a=ice-ufrag:${usuario}`, `a=ice-pwd:${clave}`, `a=fingerprint:sha-256 ${huella}`,
        `a=setup:${setup}`, 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144', '',
    ].join('\r\n');
    return { type: cabecera & 1 ? 'answer' : 'offer', sdp };
}

/** Convierte { tipo, sdp } en un código de texto: el corto si se puede, si no el largo comprimido. */
export async function aCodigo(desc) {
    const corto = sdpACorto(desc);
    if (corto) return `${PREFIJO_CORTO}${aBase64(corto)}`;
    const texto = new TextEncoder().encode(JSON.stringify({ t: desc.type, s: desc.sdp }));
    if (typeof CompressionStream !== 'undefined') return `${PREFIJO}z${aBase64(await transformar(texto, CompressionStream))}`;
    return `${PREFIJO}p${aBase64(texto)}`;
}

/** Lee un código corto o largo (acepta espacios o saltos de línea que meta WhatsApp). Falla si no es válido. */
export async function deCodigo(codigo) {
    const limpio = String(codigo || '').replace(/\s+/g, '');
    const j = limpio.indexOf(PREFIJO_CORTO);
    if (j >= 0) {
        let bytes;
        try { bytes = deBase64(limpio.slice(j + PREFIJO_CORTO.length)); } catch { throw new Error('Código incompleto'); }
        return cortoASdp(bytes);
    }
    const i = limpio.indexOf(PREFIJO);
    if (i < 0) throw new Error('Ese no es un código de Copa Cantera');
    const cuerpo = limpio.slice(i + PREFIJO.length);
    const bytes = deBase64(cuerpo.slice(1));
    const texto = cuerpo[0] === 'z' ? await transformar(bytes, DecompressionStream) : bytes;
    const o = JSON.parse(new TextDecoder().decode(texto));
    if (!['offer', 'answer'].includes(o.t) || typeof o.s !== 'string') throw new Error('Código incompleto');
    return { type: o.t, sdp: o.s };
}

/** Espera a que el teléfono junte sus direcciones (o hasta `ms`), para meterlas todas en el código. */
function esperarCandidatos(pc, ms = 5000) {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise(listo => {
        const t = setTimeout(listo, ms);
        pc.addEventListener('icegatheringstatechange', () => {
            if (pc.iceGatheringState === 'complete') { clearTimeout(t); listo(); }
        });
    });
}

/**
 * Conexión con el otro teléfono. `alMensaje(m)` recibe cada mensaje (objetos JSON); `alEstado(e)`
 * avisa 'conectado' o 'desconectado'. Canales: 'datos' (en orden, seguro) y 'fotos' (rápido, se
 * pueden perder: solo fotos del partido).
 */
function crearConexion({ alMensaje, alEstado }) {
    if (typeof RTCPeerConnection === 'undefined') throw new Error('Este navegador no puede conectar dos teléfonos');
    const pc = new RTCPeerConnection(CONFIG);
    const canales = {};
    let abiertos = 0, cerrado = false;
    const preparar = (canal) => {
        canales[canal.label] = canal;
        canal.onopen = () => { abiertos++; if (abiertos === 2) alEstado('conectado'); };
        canal.onclose = () => { if (!cerrado) { cerrado = true; alEstado('desconectado'); } };
        canal.onmessage = (ev) => {
            if (typeof ev.data !== 'string' || ev.data.length > 200000) return;
            try { alMensaje(JSON.parse(ev.data)); } catch { /* mensaje roto: se ignora */ }
        };
    };
    pc.ondatachannel = (ev) => preparar(ev.channel);
    pc.onconnectionstatechange = () => {
        if (['failed', 'closed', 'disconnected'].includes(pc.connectionState) && !cerrado && abiertos) {
            cerrado = true; alEstado('desconectado');
        }
    };
    return {
        pc, preparar,
        /** Manda por el canal seguro (`rapido` = por el de fotos). */
        enviar(m, rapido = false) {
            const c = canales[rapido ? 'fotos' : 'datos'];
            if (c && c.readyState === 'open') {
                // Si el canal rápido se atora (red lenta), mejor saltarse fotos que acumularlas
                if (rapido && c.bufferedAmount > 64000) return;
                c.send(JSON.stringify(m));
            }
        },
        cerrar() { cerrado = true; try { Object.values(canales).forEach(c => c.close()); pc.close(); } catch { /* nada */ } },
    };
}

/** Anfitrión: crea la partida y regresa { codigo, aceptar(respuesta), enviar, cerrar }. */
export async function crearAnfitrion(opciones) {
    const con = crearConexion(opciones);
    con.preparar(con.pc.createDataChannel('datos', { ordered: true }));
    con.preparar(con.pc.createDataChannel('fotos', { ordered: false, maxRetransmits: 0 }));
    await con.pc.setLocalDescription(await con.pc.createOffer());
    await esperarCandidatos(con.pc);
    return {
        codigo: await aCodigo(con.pc.localDescription),
        async aceptar(respuesta) {
            const desc = await deCodigo(respuesta);
            if (desc.type !== 'answer') throw new Error('Pega el código de respuesta de tu amigo');
            await con.pc.setRemoteDescription(desc);
        },
        enviar: con.enviar, cerrar: con.cerrar,
    };
}

/** Invitado: con el código del anfitrión regresa { codigo (la respuesta), enviar, cerrar }. */
export async function unirse(codigoAnfitrion, opciones) {
    const desc = await deCodigo(codigoAnfitrion);
    if (desc.type !== 'offer') throw new Error('Pega el código que creó tu amigo');
    const con = crearConexion(opciones);
    await con.pc.setRemoteDescription(desc);
    await con.pc.setLocalDescription(await con.pc.createAnswer());
    await esperarCandidatos(con.pc);
    return { codigo: await aCodigo(con.pc.localDescription), enviar: con.enviar, cerrar: con.cerrar };
}
