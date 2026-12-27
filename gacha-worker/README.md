# Worker del juego gacha (Copa Cantera)

Servidor del **juego gacha** de `/juego`: cuentas con llave de acceso, guardado del progreso, **sobres** (fase 4: el sorteo, la garantía y los diamantes gastados se deciden aquí, no en el teléfono) y, en la fase 5, **resumen diario** de perfiles públicos (Cron Trigger) y **clubes** con jefe y guerra. Corre en **Cloudflare Workers + D1** con el plan gratis. El torneo actual, el ranking, el catálogo de jugadores y el hosting siguen en Firebase sin cambios.

- Publicado en: `https://copa-gacha.copa-gacha-worker.workers.dev` (Worker `copa-gacha`, base D1 `copa-gacha`).
- El juego lo usa por `API_GACHA` en `public/js/juego/gacha/config.js`. Vacío = el juego se ve como antes.
- Rutas y respuestas: comentario al inicio de `src/manejador.js`. Reglas compartidas con el juego: `public/js/juego/gacha/reglas.js`.
- Pruebas: `scripts/gacha.test.mjs` (con `src/repoMemoria.js`, sin Cloudflare).

## Archivos

| Archivo | Qué hace |
|---|---|
| `src/index.js` | Entrada del Worker: arma el manejador con D1, `ORIGENES`, el secreto y la caché; `scheduled` corre el resumen diario (`crons` en `wrangler.toml`, 06:15 UTC) |
| `src/manejador.js` | Rutas: crear cuenta, entrar, cambiar llave, bajar y subir (`/sync`) con los topes e intentos; `GET /sobre/estado` y `POST /sobre/abrir` (1 gratis por día UTC, 30 diamantes uno, 280 el de 10 y 2,800 el de 100, máx. 60 por hora). `/sync` rechaza si los diamantes gastados o la garantía del teléfono no cuadran con la tabla `sobres`, y revisa candados por nivel, límites de tiendas y de la torre (`validarSync` de `reglas.js`) |
| `src/token.js` | Token de sesión firmado con HMAC-SHA256 (90 días; el del administrador, `admin:<usuario>`, 12 h) |
| `src/admin.js` | Rutas `/admin/*` del administrador del juego (panel en `/juego/admin/`): entrar, estado, buscar y ver cuentas, bloquear, borrar cuentas y clubes, armar el resumen a mano y el registro de lo que hizo |
| `src/clave.js` | Huella PBKDF2-SHA256 con sal de la contraseña del administrador y su comparación en tiempo constante |
| `huella-admin.mjs` | Pide la contraseña sin mostrarla e imprime la huella para el secreto `ADMIN_HASH` |
| `src/repoD1.js` | SQL de D1 |
| `src/repoMemoria.js` | Lo mismo en memoria (pruebas y servidor local) |
| `migrations/0001_inicial.sql` | Tablas `usuarios`, `claves`, `perfiles_publicos`, `resumenes`, `intentos` |
| `migrations/0003_clubes.sql` | Tablas `clubes` (jefe y guerra en su JSON), `club_miembros` y `meta` (hasta dónde llegó el resumen) |
| `migrations/0002_sobres.sql` | Tabla `sobres` (contador de garantía, diamantes gastados, sobre gratis del día y abiertos por cuenta) |
| `migrations/0004_admin.sql` | Columna `bloqueado` en `usuarios` y tabla `admin_registro` (lo que hace el administrador) |
| `migrations/0005_catalogo.sql` | Tablas `catalogo` (jugadores del gacha que sube el administrador) y `eventos_mvp` |
| `migrations/0006_regalos.sql` | Tabla `regalos` (buzón: lo que regala el administrador, cuándo se cobró y si ya entró en un `/sync`) |
| `migrations/0007_subasta.sql` | Tabla `subasta` (por evento MVP y cuenta: cartas del evento, objetivo de 150 a 180, fragmentos del MVP dados y cuándo se mandó el premio) |
| `servidor-local.mjs` | Las mismas rutas en `http://localhost:8787` con datos en memoria; `/_resumen` arma el resumen diario como el Cron |

## Comandos (desde esta carpeta)

```bash
npm install                      # instala wrangler (solo la primera vez)
npx wrangler login               # abre Cloudflare en el navegador para dar permiso
npx wrangler deploy              # publica el Worker
npx wrangler d1 migrations apply copa-gacha --remote   # aplica migraciones nuevas (antes de wrangler deploy)
npx wrangler tail                # ver los registros en vivo
```

- El secreto `SECRETO_TOKEN` ya está puesto en Cloudflare y no vive en ningún archivo. Si se cambia (`npx wrangler secret put SECRETO_TOKEN`), todas las sesiones se cierran y el juego vuelve a entrar solo con la llave guardada en cada teléfono.
- `ORIGENES` (en `wrangler.toml`): dominios que pueden llamar al Worker. Si el juego se sirve desde otro dominio, agrégalo aquí y vuelve a publicar.

## Administrador del juego (`/juego/admin/`)

Panel web en `https://cantera-indoor.web.app/juego/admin/` (sin índice en buscadores; `public/juego/admin/index.html`, `public/js/juego/admin/admin.js`, `public/css/juego-admin.css`). Muestra cuentas, activas hoy y en 7 días, nuevas, clubes, sobres y bloqueadas; busca jugadores por nombre, uid o llave; ve el detalle (la llave oculta hasta tocar «Mostrar» y el JSON completo); **bloquea** (la cuenta no puede entrar, bajar ni subir; responde 403) o **borra** una cuenta (pide escribir su uid; si era líder de club pasa el liderazgo, y el club se borra si queda vacío); borra clubes (pide su código); arma el resumen diario a mano, y guarda en `admin_registro` cada entrada y cada cambio.

- Usuario: `ADMIN_USUARIO` en `wrangler.toml` (`yatant`). La contraseña **no vive en ningún archivo**: en Cloudflare solo está su huella PBKDF2 (secreto `ADMIN_HASH`). Para ponerla o cambiarla (desde esta carpeta; pide la contraseña sin mostrarla):

  ```bash
  node huella-admin.mjs | npx wrangler secret put ADMIN_HASH
  ```

- Sin `ADMIN_HASH` las rutas `/admin/*` responden 503 y el juego sigue igual.
- Entrar: máx. 5 intentos fallidos por hora por IP y 30 en total; la sesión dura 12 h y se guarda solo en esa pestaña. El token del administrador no sirve en las rutas del juego ni el de un jugador en las del administrador.
- **Catálogo** (pestaña del panel): la página lee `resumen/jugadores` de Firebase, calcula el catálogo igual que el juego (`calcularEstadisticas` + `armarCatalogo`) y lo sube en lotes de 60 a `POST /admin/catalogo`: **Guardar nuevos** solo agrega los que no están; **Guardar todos** también actualiza estadísticas. El juego baja `GET /catalogo/version` (1 min de caché) y, si cambió, `GET /catalogo?v=<versión>` (24 h de caché en Cloudflare); ya no lee jugadores de Firebase para el gacha. Mientras la versión sea 0 (nada subido) sigue usando lo que el juego ya leyó de Firebase.
- **Eventos MVP** (pestaña del panel; reglas en `public/js/juego/gacha/mvp.js`): se elige un jugador del catálogo, la categoría (SP, SS o SSS), hasta 1/2/3 poderes MVP según la categoría y las fechas. El catálogo público trae al MVP como jugador `mvp-<código>`. Mientras corre, el jugador del evento es el MVP (fragmentos en la tienda del evento) y el 40 % de las cartas leyenda de los sobres son suyas (`carta.mvp`, lo decide el Worker). `/sync` solo acepta un MVP nuevo si el Worker conoce su evento, en su categoría; quien ya lo tiene lo conserva. Un evento que ya empezó no cambia de jugador ni categoría y no se borra: se termina.
- **Base de cada jugador** (columna Base del catálogo, `POST /admin/catalogo/base { id, base }`): C, B, A, S, SR, SSR o UR. Se guarda aparte en `meta` (`bases`), así que «Guardar todos» no la borra, y sube la versión del catálogo. El catálogo público trae `base` en cada jugador y `/sync` rechaza una categoría arriba de lo que permite (base C a SSR hasta UR, UR hasta SSS); el que ya estaba arriba lo conserva.
- Los fragmentos del MVP son más difíciles según su categoría: el Worker marca como suyas el 40 % (SP), 25 % (SS) o 12 % (SSS) de las cartas leyenda (`probMvpLeyenda`).
- **Regalos** (pestaña Jugadores → detalle de la cuenta; reglas en `public/js/juego/gacha/regalos.js`): `POST /admin/usuario/:uid/regalo { recursos, mensaje }` deja el regalo en el buzón (tope por recurso, mensaje de 140). El juego llama `GET /buzon` al abrir el gacha y `POST /buzon/cobrar { id }` (una sola vez; 404 si ya se cobró o es de otro). En el siguiente `/sync` el Worker deja pasar exactamente lo cobrado sin contarlo en los topes por día y lo marca como sincronizado. El detalle de la cuenta muestra los últimos 30 regalos (cobrado o en su buzón).
- **Regalo del día** (sin ruta): el teléfono suma 10,000 monedas y 3,000 diamantes el primer ingreso del día y sube `progreso.regalosDiarios` en 1; `/sync` lo deja pasar sin topes, máximo uno por día transcurrido.
- **Subasta del evento MVP** (reglas en `public/js/juego/gacha/subasta.js`): mientras corre un evento MVP, `POST /sobre/evento { tipo: 'uno' | 'diez', diamantes }` abre un sobre del evento (100 o 1,000 diamantes): mismas cartas que el sobre normal (comparte garantía, diamantes gastados y el tope de 60 por hora, y sus leyendas no se vuelven el MVP) más `mvp: { id, fragmentos }`, los fragmentos del MVP que tocan con `fragmentosMvpPorCartas` (al llegar al objetivo de la cuenta, de 150 a 180 cartas sorteado al abrir el primero, suman los que pide para reclutarlo). `GET /subasta` da el evento que corre (o el último que terminó hace menos de 7 días), tu lugar, tus cartas y tu objetivo, el top 50 y la tabla de premios. Al terminar, `repartirSubastas` (el Cron diario y también `/subasta` al ver un evento terminado) manda a cada cuenta su premio al buzón una sola vez (`marcarPremiado`; `meta.subastas` guarda los eventos ya repartidos): 1.º el MVP completo + 5,000 diamantes (mínimo 180 cartas), 2.º–3.º 75 % (150), 4.º–10.º 50 % (100), 11.º–50.º 25 % (50) y el resto 10 % (10); quien no llega al mínimo de su lugar recibe el del mejor lugar cuyo mínimo cumple. Los fragmentos van en el regalo como `fragmentosJugador: { 'mvp-<evento>': n }` (`sumarRegalos` los ignora y `aplicarRegalo` los suma con `darFragmentos`). Hay que aplicar la migración 0007 antes de `wrangler deploy`.
- Recursos nuevos con tope por día en `/sync`: `fragmentosGlobales` (60) y `diamantesArtefacto` (400), sin contar regalos del administrador. Los artefactos llegan a nivel 20.
- En local: `servidor-local.mjs` usa el usuario `yatant` con la contraseña de prueba `ADMIN_CLAVE_LOCAL` (por defecto `admin-local`), y el panel se abre en `http://localhost:5080/juego/admin/index.html?gacha=http://localhost:8787`.

## Límites del plan gratis

100,000 peticiones al día y 10 ms de CPU por petición. En D1: 5 millones de filas leídas y 100,000 escritas al día, y 5 GB por cuenta. Se reinician a medianoche UTC. Si se pasa, ese día deja de responder pero no cobra: el juego sigue funcionando en el teléfono y sube después.
- **Gira, pase de temporada y logros** (sin rutas ni migración; reglas en `gira.js` y `temporada.js` de `public/js/juego/gacha/`): viajan en `progreso.{gira, pase, semanal, logros, contadores}` del `/sync`. `validarSync` comprueba que los puntos, cofres, logros y contadores no crezcan más de lo posible en los días transcurridos y que nada baje, y descuenta sus premios de los topes de diamantes y recursos. **Publica el Worker antes que el hosting**: el Worker anterior rechazaría la sincronización de quien cobre estos premios.
- **Plantilla de 30 jugadores** (sin rutas ni migración; reglas en `public/js/juego/gacha/plantilla.js`): `/sync` rechaza jugadores nuevos si pasan de 30 (quien ya tenía más los conserva), acepta el 90 % de lo invertido en los despedidos sin contarlo en los topes por día y revisa que `jugadores[id].invertido` sea posible. **Publica el Worker antes que el hosting**: el anterior rechazaría las devoluciones grandes.
- **Guerra de recursos** (reglas en `public/js/juego/gacha/guerraRecursos.js`): todos los clubes contra todos en un mapa de 100 posiciones. `GET /guerra-recursos` da el mapa, tu club, tus estadísticas de guerra, lo que tienes sin cobrar y el ranking; `POST /guerra-recursos/atacar { posicion, cual: 'A' | 'B' }` (gana el más fuerte; el poder de tus equipos lo calcula el Worker con tu perfil público y el catálogo), `POST /guerra-recursos/cobrar` (deja la producción de tu club en el buzón y el teléfono la cobra con `/buzon/cobrar`, así el `/sync` la deja pasar; `TOPE_COBRO_DIA` por miembro) y `POST /guerra-recursos/mejorar { stat }` (insignias → asalto, muralla, botín, logística o fortaleza, que solo cuentan aquí). El mapa vive en `meta` con la clave `guerraRecursos` y un campo `version`: `operarGuerra` lo escribe con `guardarMetaSi` (solo si nadie lo cambió) y reintenta, para que dos ataques a la vez no se pisen. Cada lunes empieza una temporada nueva y `premiarTemporada` manda el premio a cada miembro de los 3 mejores clubes una sola vez (`meta.guerraRecursosCierres`). Salir del club quita sus equipos del mapa. También `POST /guerra-recursos/reforzar { posicion, cual }` (tu equipo entra a una posición de tu club si es más fuerte que el que la defiende; no gasta ataques) y `POST /guerra-recursos/comprar { articulo: 'ataque' | 'escudo', posicion? }` (tienda de insignias, con límite por día). La vista trae `yo.quitadas` (posiciones que te quitaron en 24 h), `yo.zonas` y `yo.tienda`. No necesita migración (usa la tabla `meta`), pero cambia `validarSync` (tope de puntos de arena de las competencias, con los puntos dobles del rival de la semana, y la racha de ingreso: `progreso.rachasIngreso` deja pasar su premio y nunca puede haber más rachas que `regalosDiarios ÷ 7`): publica el Worker antes que el hosting.
