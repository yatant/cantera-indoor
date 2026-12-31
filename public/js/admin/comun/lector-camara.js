// Lector de códigos de barras con la cámara del teléfono, tableta o computadora. En la app lo hace el lector de
// Google (ui/components/LectorCamara.kt). Usa BarcodeDetector si el navegador lo trae (Chrome en Android y Mac);
// si no (Safari, Firefox), descarga ZXing la primera vez que se toca el botón.
import { codigoLeido } from '../tienda/codigos-calc.js';
import { vibrar } from './gestos.js';

const FORMATOS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf'];
const ZXING = {
    src: 'https://unpkg.com/@zxing/library@0.21.3/umd/index.min.js',
    integrity: 'sha384-BzBxP10ZE72aitqj5UMmUsbKFliP/DZqA8Wq+BNNhlIJDGoEd1tpkMYXOg9+n6sB',
};
const ESPERA_MS = 150;

/** El navegador deja usar la cámara (hace falta https). El botón no sale si no se puede. */
export const hayCamara = !!navigator.mediaDevices?.getUserMedia;

let cargaZxing = null;
function cargarZxing() {
    return cargaZxing ??= new Promise((ok, mal) => {
        const s = document.createElement('script');
        Object.assign(s, { src: ZXING.src, integrity: ZXING.integrity, crossOrigin: 'anonymous' });
        s.onload = () => ok(window.ZXing);
        s.onerror = () => { cargaZxing = null; s.remove(); mal(new Error('No se pudo descargar el lector. Revisa la conexión.')); };
        document.head.append(s);
    });
}

/** Función que busca un código en el video: regresa el texto o null. */
async function crearDetector() {
    if ('BarcodeDetector' in window) {
        const soporta = await window.BarcodeDetector.getSupportedFormats().catch(() => []);
        const formats = FORMATOS.filter(f => soporta.includes(f));
        if (formats.includes('ean_13')) {
            const d = new window.BarcodeDetector({ formats });
            return async (video) => (await d.detect(video))[0]?.rawValue || null;
        }
    }
    const Z = await cargarZxing();
    const F = Z.BarcodeFormat;
    const lector = new Z.MultiFormatReader();
    lector.setHints(new Map([
        [Z.DecodeHintType.POSSIBLE_FORMATS, [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.CODE_128, F.CODE_39, F.ITF]],
        [Z.DecodeHintType.TRY_HARDER, true],
    ]));
    const lienzo = document.createElement('canvas');
    return async (video) => {
        lienzo.width = video.videoWidth; lienzo.height = video.videoHeight;
        lienzo.getContext('2d', { willReadFrequently: true }).drawImage(video, 0, 0);
        try {
            return lector.decodeWithState(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(lienzo)))).getText();
        } catch { return null; } // sin código en este cuadro
    };
}

const errorCamara = (e) => new Error(
    e?.name === 'NotAllowedError' ? 'El navegador no tiene permiso para usar la cámara. Actívalo en el candado de la dirección.'
        : e?.name === 'NotFoundError' || e?.name === 'OverconstrainedError' ? 'No se encontró ninguna cámara.'
            : e?.name === 'NotReadableError' ? 'Otra aplicación está usando la cámara.' : e?.message || 'No se pudo abrir la cámara.');

/** Abre la cámara y espera un código. Regresa el código, o null si se cierra. Lanza un Error con el mensaje para el usuario. */
export async function escanearCodigo() {
    const d = document.createElement('dialog');
    d.className = 'card modal dialogo lector';
    d.setAttribute('aria-labelledby', 'lector-titulo');
    d.innerHTML = `<h3 id="lector-titulo">Leer código</h3><div class="lector-vista"><video playsinline muted></video></div>
        <p class="dialogo-texto" role="status">Abriendo la cámara…</p><div class="acciones"><button type="button" class="btn">Cancelar</button></div>`;
    const video = d.querySelector('video'), texto = d.querySelector('p');
    let abierto = true, camara = null;
    const cerrar = () => { abierto = false; };
    d.addEventListener('close', cerrar);
    d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('button')) d.close(); });
    // El Enter o Escape del diálogo no debe llegar a los atajos de la página
    d.addEventListener('keydown', (e) => e.stopPropagation());
    document.body.append(d);
    d.showModal();
    try {
        camara = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
        if (!abierto) return null;
        video.srcObject = camara;
        const [detectar] = await Promise.all([crearDetector(), video.play()]);
        texto.textContent = 'Pon el código de barras dentro del recuadro.';
        while (abierto) {
            const codigo = video.videoWidth ? codigoLeido(await detectar(video)) : '';
            if (codigo && abierto) { vibrar('ok'); return codigo; }
            await new Promise(r => setTimeout(r, ESPERA_MS));
        }
        return null;
    } catch (e) {
        if (!abierto) return null;
        throw errorCamara(e);
    } finally {
        camara?.getTracks().forEach(t => t.stop());
        if (d.open) d.close();
        d.remove();
    }
}
