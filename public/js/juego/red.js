// Copa Cantera: conexión directa entre dos teléfonos (WebRTC) para jugar contra un amigo, sin pasar
// por Firestore ni por un servidor nuestro. Los teléfonos se "presentan" intercambiando un código:
// el anfitrión crea uno, el amigo lo pega y le regresa otro; después todo viaja directo entre los dos.
// (Bluetooth no se puede usar desde el navegador para conectar dos teléfonos.)
// Solo hay un servidor STUN público para que cada teléfono sepa su dirección; no ve el partido.

const CONFIG = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }] };
const PREFIJO = 'CC1.';

// ---- Códigos: la descripción de la conexión, comprimida y en base64 (para copiar y pegar)

const aBase64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deBase64 = (txt) => Uint8Array.from(atob(txt.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

async function transformar(bytes, Stream) {
    const s = new Blob([bytes]).stream().pipeThrough(new Stream('deflate-raw'));
    return new Uint8Array(await new Response(s).arrayBuffer());
}

/** Convierte { tipo, sdp } en un código de texto (comprimido si el navegador puede). */
export async function aCodigo(desc) {
    const texto = new TextEncoder().encode(JSON.stringify({ t: desc.type, s: desc.sdp }));
    if (typeof CompressionStream !== 'undefined') return `${PREFIJO}z${aBase64(await transformar(texto, CompressionStream))}`;
    return `${PREFIJO}p${aBase64(texto)}`;
}

/** Lee un código (acepta espacios o saltos de línea que meta WhatsApp). Falla si no es válido. */
export async function deCodigo(codigo) {
    const limpio = String(codigo || '').replace(/\s+/g, '');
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
