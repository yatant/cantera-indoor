// Servidor local del juego gacha para probar sin Cloudflare: las mismas rutas del Worker (manejador.js)
// con los datos en memoria (se borran al cerrarlo). Uso:
//   node gacha-worker/servidor-local.mjs            → http://localhost:8787
//   y abre http://localhost:5080/juego.html?gacha=http://localhost:8787
// Opcional: ADELANTO_HORAS=3 adelanta el reloj del servidor para probar la espera de 2 h entre subidas.
// Administrador local: http://localhost:5080/juego/admin/?gacha=http://localhost:8787 con usuario «yatant»
// y la contraseña de prueba ADMIN_CLAVE_LOCAL (por defecto «admin-local»; nunca la real).
// Atajos solo locales: /_adelantar?horas=3, /_resumen (como el Cron), /_nivel?nivel=32 y /_guerra (clubes rivales
// de ejemplo en el mapa de la guerra de recursos).
import { createServer } from 'node:http';
import { crearManejador, armarResumen } from './src/manejador.js';
import { repoMemoria } from './src/repoMemoria.js';
import { huellaClave } from './src/clave.js';

const PUERTO = Number(process.env.PUERTO) || 8787;
let adelanto = Number(process.env.ADELANTO_HORAS || 0) * 3600e3;
const repo = repoMemoria();
const manejar = crearManejador({
    repo,
    secreto: 'secreto-solo-local',
    origenes: ['http://localhost:5080', 'http://localhost:5081', 'http://127.0.0.1:5080'],
    ahora: () => Date.now() + adelanto,
    adminUsuario: 'yatant',
    adminHash: await huellaClave(process.env.ADMIN_CLAVE_LOCAL || 'admin-local', 1000),
});

createServer(async (req, res) => {
    // /_adelantar?horas=3 mueve el reloj (solo aquí, para probar)
    if (req.url.startsWith('/_adelantar')) {
        adelanto += Number(new URL(req.url, 'http://x').searchParams.get('horas') || 0) * 3600e3;
        res.end(`adelanto: ${adelanto / 3600e3} h`);
        return;
    }
    // /_nivel?nivel=32 sube de nivel todas las cuentas en el servidor (solo aquí, para probar clubes)
    if (req.url.startsWith('/_nivel')) {
        const { XP_CUENTA } = await import('../public/js/juego/gacha/reglas.js');
        const nivel = Number(new URL(req.url, 'http://x').searchParams.get('nivel') || 20);
        for (const u of repo.usuarios.values()) u.datos = { ...u.datos, nivelCuenta: nivel, xpCuenta: XP_CUENTA[nivel] };
        res.end(`nivel ${nivel} en ${repo.usuarios.size} cuentas`);
        return;
    }
    // /_guerra pone 3 clubes rivales de ejemplo en el mapa de la guerra de recursos (solo aquí, para probar)
    if (req.url.startsWith('/_guerra')) {
        const { guerraVigente, atacar } = await import('../public/js/juego/gacha/guerraRecursos.js');
        const ahora = Date.now() + adelanto;
        let { estado } = guerraVigente(await repo.leerMeta('guerraRecursos'), ahora);
        const clubes = [['DEMO01', 'Los Halcones'], ['DEMO02', 'Real Trueno'], ['DEMO03', 'Unión Volcán']];
        let n = 0;
        for (let k = 1; k <= 100; k++) {
            if (estado.posiciones[k - 1] || (k * 7) % 3 === 0) continue;
            const [club, nombreClub] = clubes[k % 3];
            const r = atacar(estado, { uid: `demo-${k}`, nombre: `Gamer ${k}`, club, nombreClub, cual: 'A', poder: 40000 + (100 - k) * 3000, posicion: k, ahora: ahora - 3 * 3600e3 });
            if (r.ok && r.gano) { estado = r.estado; n++; }
        }
        await repo.guardarMeta('guerraRecursos', { ...estado, version: (estado.version || 0) + 1 });
        res.end(`${n} posiciones de ejemplo`);
        return;
    }
    // /_resumen arma el resumen diario como lo haría el Cron Trigger
    if (req.url.startsWith('/_resumen')) {
        res.end(JSON.stringify(await armarResumen(repo, Date.now() + adelanto)));
        return;
    }
    const cuerpo = await new Promise((resolver) => { let d = ''; req.on('data', c => { d += c; }); req.on('end', () => resolver(d)); });
    const respuesta = await manejar(new Request(`http://localhost:${PUERTO}${req.url}`, {
        method: req.method, headers: req.headers, body: ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? undefined : cuerpo,
    }));
    res.writeHead(respuesta.status, Object.fromEntries(respuesta.headers));
    res.end(Buffer.from(await respuesta.arrayBuffer()));
}).listen(PUERTO, () => console.log(`Gacha local en http://localhost:${PUERTO}`));
