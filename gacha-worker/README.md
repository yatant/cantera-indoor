# Worker del juego gacha (Copa Cantera)

Servidor del **juego gacha** de `/juego`: cuentas con llave de acceso y guardado del progreso. Corre en **Cloudflare Workers + D1** con el plan gratis. El torneo actual, el ranking, el catálogo de jugadores y el hosting siguen en Firebase sin cambios.

- Publicado en: `https://copa-gacha.copa-gacha-worker.workers.dev` (Worker `copa-gacha`, base D1 `copa-gacha`).
- El juego lo usa por `API_GACHA` en `public/js/juego/gacha/config.js`. Vacío = el juego se ve como antes.
- Rutas y respuestas: comentario al inicio de `src/manejador.js`. Reglas compartidas con el juego: `public/js/juego/gacha/reglas.js`.
- Pruebas: `scripts/gacha.test.mjs` (con `src/repoMemoria.js`, sin Cloudflare).

## Archivos

| Archivo | Qué hace |
|---|---|
| `src/index.js` | Entrada del Worker: arma el manejador con D1, `ORIGENES` y el secreto |
| `src/manejador.js` | Rutas: crear cuenta, entrar, cambiar llave, bajar y subir (`/sync`) con los topes e intentos |
| `src/token.js` | Token de sesión firmado con HMAC-SHA256 (90 días) |
| `src/repoD1.js` | SQL de D1 |
| `src/repoMemoria.js` | Lo mismo en memoria (pruebas y servidor local) |
| `migrations/0001_inicial.sql` | Tablas `usuarios`, `claves`, `perfiles_publicos`, `resumenes`, `intentos` |
| `servidor-local.mjs` | Las mismas rutas en `http://localhost:8787` con datos en memoria |

## Comandos (desde esta carpeta)

```bash
npm install                      # instala wrangler (solo la primera vez)
npx wrangler login               # abre Cloudflare en el navegador para dar permiso
npx wrangler deploy              # publica el Worker
npx wrangler d1 migrations apply copa-gacha --remote   # aplica migraciones nuevas
npx wrangler tail                # ver los registros en vivo
```

- El secreto `SECRETO_TOKEN` ya está puesto en Cloudflare y no vive en ningún archivo. Si se cambia (`npx wrangler secret put SECRETO_TOKEN`), todas las sesiones se cierran y el juego vuelve a entrar solo con la llave guardada en cada teléfono.
- `ORIGENES` (en `wrangler.toml`): dominios que pueden llamar al Worker. Si el juego se sirve desde otro dominio, agrégalo aquí y vuelve a publicar.

## Límites del plan gratis

100,000 peticiones al día y 10 ms de CPU por petición. En D1: 5 millones de filas leídas y 100,000 escritas al día, y 5 GB por cuenta. Se reinician a medianoche UTC. Si se pasa, ese día deja de responder pero no cobra: el juego sigue funcionando en el teléfono y sube después.
