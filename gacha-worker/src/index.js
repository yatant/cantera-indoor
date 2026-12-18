// Worker de Cloudflare del juego gacha de la Copa Cantera. Guarda las cuentas (llave de acceso) y el
// progreso en D1 (plan gratis). El torneo actual, el ranking y todo lo demás siguen en Firebase.
// Variables: DB (D1), ORIGENES (dominios permitidos, separados por coma) los secretos SECRETO_TOKEN y ADMIN_HASH (huella
// de la contraseña del administrador, ver huella-admin.mjs) y ADMIN_USUARIO.
import { crearManejador, armarResumen, repartirSubastas } from './manejador.js';
import { repoD1 } from './repoD1.js';

export default {
    async fetch(request, env) {
        const manejar = crearManejador({
            repo: repoD1(env.DB),
            secreto: env.SECRETO_TOKEN,
            origenes: String(env.ORIGENES || '').split(',').map(s => s.trim()).filter(Boolean),
            cache: typeof caches !== 'undefined' ? caches.default : null,
            adminUsuario: env.ADMIN_USUARIO,
            adminHash: env.ADMIN_HASH,
        });
        return manejar(request);
    },
    /** Cron Trigger (wrangler.toml): el resumen diario de perfiles públicos (fase 5, regla 18) y los premios de las subastas MVP. */
    async scheduled(evento, env, ctx) {
        const repo = repoD1(env.DB), ahora = evento.scheduledTime || Date.now();
        ctx.waitUntil(armarResumen(repo, ahora).then(r => console.log('resumen', JSON.stringify(r))));
        // Premios de las subastas de los eventos MVP que ya terminaron (al buzón)
        ctx.waitUntil(repartirSubastas(repo, ahora).then(r => console.log('subastas', JSON.stringify(r))));
    },
};
