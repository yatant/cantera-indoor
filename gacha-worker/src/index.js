// Worker de Cloudflare del juego gacha de la Copa Cantera. Guarda las cuentas (llave de acceso) y el
// progreso en D1 (plan gratis). El torneo actual, el ranking y todo lo demás siguen en Firebase.
// Variables: DB (D1), ORIGENES (dominios permitidos, separados por coma) y el secreto SECRETO_TOKEN.
import { crearManejador } from './manejador.js';
import { repoD1 } from './repoD1.js';

export default {
    async fetch(request, env) {
        const manejar = crearManejador({
            repo: repoD1(env.DB),
            secreto: env.SECRETO_TOKEN,
            origenes: String(env.ORIGENES || '').split(',').map(s => s.trim()).filter(Boolean),
        });
        return manejar(request);
    },
};
