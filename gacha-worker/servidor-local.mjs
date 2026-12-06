// Servidor local del juego gacha para probar sin Cloudflare: las mismas rutas del Worker (manejador.js)
// con los datos en memoria (se borran al cerrarlo). Uso:
//   node gacha-worker/servidor-local.mjs            → http://localhost:8787
//   y abre http://localhost:5080/juego.html?gacha=http://localhost:8787
// Opcional: ADELANTO_HORAS=3 adelanta el reloj del servidor para probar la espera de 2 h entre subidas.
import { createServer } from 'node:http';
import { crearManejador } from './src/manejador.js';
import { repoMemoria } from './src/repoMemoria.js';

const PUERTO = Number(process.env.PUERTO) || 8787;
let adelanto = Number(process.env.ADELANTO_HORAS || 0) * 3600e3;
const manejar = crearManejador({
    repo: repoMemoria(),
    secreto: 'secreto-solo-local',
    origenes: ['http://localhost:5080', 'http://localhost:5081', 'http://127.0.0.1:5080'],
    ahora: () => Date.now() + adelanto,
});

createServer(async (req, res) => {
    // /_adelantar?horas=3 mueve el reloj (solo aquí, para probar)
    if (req.url.startsWith('/_adelantar')) {
        adelanto += Number(new URL(req.url, 'http://x').searchParams.get('horas') || 0) * 3600e3;
        res.end(`adelanto: ${adelanto / 3600e3} h`);
        return;
    }
    const cuerpo = await new Promise((resolver) => { let d = ''; req.on('data', c => { d += c; }); req.on('end', () => resolver(d)); });
    const respuesta = await manejar(new Request(`http://localhost:${PUERTO}${req.url}`, {
        method: req.method, headers: req.headers, body: ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? undefined : cuerpo,
    }));
    res.writeHead(respuesta.status, Object.fromEntries(respuesta.headers));
    res.end(Buffer.from(await respuesta.arrayBuffer()));
}).listen(PUERTO, () => console.log(`Gacha local en http://localhost:${PUERTO}`));
