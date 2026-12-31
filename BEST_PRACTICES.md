# Buenas prácticas · La Cantera Indoor

Convenciones del proyecto y reglas para no romper datos, permisos ni costos. Si algo aquí ya no es cierto, actualízalo junto con el cambio.

---

## 1. Principios

1. **Los datos reales son sagrados.** Ventas, pagos y estadísticas de jugadores no se reconstruyen fácil. Prueba contra emuladores, nunca "a ver qué pasa" en producción.
2. **Las reglas son la seguridad, no la app.** Cualquiera puede llamar a Firestore con la configuración pública. Todo lo que no deba pasar tiene que estar prohibido en `firestore.rules`.
3. **Pocas lecturas por pantalla.** Firestore cobra por documento leído. Diseña pensando en cuántas lecturas cuesta abrir cada vista.
4. **Español en todo lo visible y en el dominio.** Nombres de clases, funciones, colecciones y textos en español (`Liguilla`, `jornadas_semanales`, `cobrar`). Términos técnicos de la plataforma (`ViewModel`, `Screen`, `Repository`) se quedan en inglés.
5. **Documenta mientras cambias.** Si tocas colecciones, roles o flujos, actualiza el `.md` correspondiente en el mismo commit.

---

## 2. Firestore: modelo de datos

### Diseño
- **Agrega cuando se lee junto.** Un torneo guarda sus partidos; `resumen/jugadores_0..3` junta a todos los jugadores (en 4 partes, porque un documento solo admite 1 MiB); los pagos de la escuelita van en un documento por mes. Antes de crear una colección nueva, pregúntate cuántas lecturas cuesta la pantalla que la usa.
- **Vigila el límite de 1 MiB por documento.** Para documentos que crecen (torneos, resúmenes) ten un aviso o una forma de partirlos (`domain/TamanoTorneo.kt`). No repitas en un documento lo que ya está en él: los partidos de un torneo guardan solo el `jugadorId` de quien está en la plantilla y el nombre sale de ella (`partidos-compactos.js` ↔ `PartidosCompactos.kt`). Lee siempre con `expandirTorneo` / `torneoFrom` y escribe con `compactar…`; si cambias plantillas, reescribe los partidos con `recompactar`.
- **Dinero siempre en centavos enteros** (`precioCent`, `totalCent`). Nunca `Double` ni `float` para importes. Formatea solo al mostrar.
- **Fechas:** usa `request.time` / `FieldValue.serverTimestamp()` para cuándo pasó algo. Guarda además claves de texto ordenables (`dia: "2026-11-06"`, `mes: "2026-11"`, `2026-W45`) para agrupar y como id de documento.
- **No borres, desactiva.** Productos, alumnos y usuarios llevan `activo`. Las ventas se cancelan, no se borran. Así el historial sigue cuadrando.
- **Ids estables.** Fútbol rápido conserva rutas sin sufijo para no migrar. Si cambias un id o una ruta, planea la migración de lo existente.

### Escrituras
- Lo que debe pasar junto va en **un batch o transacción** (venta + resúmenes + stock).
- Usa `FieldValue.increment` para contadores; no leas-sumas-escribes.
- Si existen resúmenes precalculados, la **fuente de verdad** son los documentos sueltos (las ventas). Debe poder recalcularse el resumen a partir de ellos.
- Excluye de índices los mapas grandes que nunca se consultan (`firestore.indexes.json → fieldOverrides`).

### Lecturas
- Prefiere `get()` a listeners en tiempo real salvo donde se necesita en vivo (marcador, TV, caja).
- Limita consultas por fecha o estado (`where` + `limit`), nunca leas una colección completa que crece sin control (p. ej. `pos_ventas`).
- La caché offline está activa en web y Android: úsala, no la desactives.
- En la web pública abre las escuchas con `escuchas.escuchar(clave, () => onSnapshot(…))` (`public-index/escuchas.js`), no con `onSnapshot` suelto: evita duplicadas, se pausan con la pestaña oculta y cuentan lecturas (envuelve la respuesta con `contando('seccion', …)`). Mide con `?medir` antes y después de un cambio.
- Un campo nuevo que sea mapa o lista grande y no se consulte va a `fieldOverrides` sin índices.
- En el panel, importa `onSnapshot`, `getDoc` y `getDocs` de `admin/comun/lecturas.js` (no del CDN de Firebase) para que cuenten por módulo; en la app, toda escucha nueva llama primero a `MedidorLecturas.contar("<módulo>", snap)`. Mide (`?medir` / `adb logcat -s Lecturas`) antes y después de optimizar.
- **Buscadores: nunca una consulta por letra.** El panel y la app filtran en memoria lo que ya descargaron (`resumen/jugadores_0..3`, `resumen/salon`): 0 lecturas al escribir. La web pública no descarga la lista de jugadores: busca **solo al dar Enter** con una consulta de máximo 5 (`prefijos` array-contains + `goles` desc; `public-index/jugadores-web.js`), y equipos y torneos se filtran en memoria al escribir. Lo que se abre desde un resultado (ficha, comparar, equipo, página de un torneo) cuesta a lo más 1 lectura por elemento (`historial_jugadores/{id}` o ese torneo suelto); nunca descarga torneos archivados en bloque.
- **No pagues dos veces lo mismo.** La web pública y la TV leen torneos y jornada de la copia local mientras `versiones/{clave}` de Realtime Database no cambie (`public-index/versiones.js`). Si agregas un guardado de torneos o jornadas, llama después `avisarCambio(VERSION_TORNEOS | VERSION_JORNADAS)` en el panel y `Versiones.subir(...)` en la app; si no, la web tarda hasta 24 h en verlo.
- **Torneos archivados solo como resumen.** La web pública no lee torneos con `status == 'inactivo'`: usa `resumen/salon` (una entrada por torneo cerrado, ~0.65 KB; caben ~1,400 antes del aviso de 900 KB) e `historial_jugadores/{id}`. Los escriben el panel y la app al cerrar la final (`resumenes-torneo.js` ↔ `ResumenesTorneo.kt`), y «Recalcular resúmenes» los rehace desde los torneos.
- Un historial que crece (bitácora, movimientos) se pagina con cursor (`startAfter`), nunca subiendo el `limit` de una escucha: eso vuelve a leer todo. Usa `paginas.js` ↔ `Paginas.kt`.
- Una escucha que usan varias pantallas de la app se comparte en el repositorio con `shareIn(…, WhileSubscribed(5_000))`, no se abre una por ViewModel.

---

## 3. Reglas de seguridad

- **Cerrado por defecto.** Toda colección nueva necesita su `match` explícito; lo que no está listado queda prohibido.
- Usa las funciones existentes: `esAdmin()`, `puedeArbitrar()`, `puedeVender()`, `soloCambia([...])`.
- Valida **forma y tipos** en `create`/`update` (`keys().hasAll`, `is int`, `matches`, rangos), no solo el rol.
- Para usuarios con permisos parciales (árbitro, cajero), restringe con `soloCambia` qué campos pueden tocar.
- **Datos personales y de menores** (año de nacimiento, teléfonos de tutores, alumnos): solo los roles que los necesitan. La web pública lee versiones resumidas.
- **Cada cambio en reglas lleva su prueba** en `pruebas-reglas/reglas.test.mjs`: al menos un caso que pasa y uno que falla por rol afectado.
- Antes de publicar:

  ```bash
  cd pruebas-reglas && npm test
  cd .. && firebase deploy --only firestore:rules
  ```

---

## 4. App Android (Kotlin + Compose)

### Arquitectura
```
ui/<seccion>/   Screen (solo UI) + ViewModel (estado y acciones)
data/           Modelos, conversión desde/hacia Firestore, repositorios
domain/         Lógica pura sin Firebase ni Android → fácil de probar
```

- **La lógica de negocio va en `domain/` o en funciones puras de `data/`**, no en el ViewModel ni en el composable. Si se puede probar sin emulador, debe estar ahí.
- Los ViewModels exponen estado inmutable (`StateFlow`) y funciones de acción; los composables no llaman a Firestore.
- Un repositorio por área (`CanteraRepository` para torneos, jugadores y jornada; `CuentasRepository` para sesión y usuarios; `EnVivoRepository` para el marcador de la TV; `PosRepository`, `CobrosRepository`, `EscuelaRepository`).
- Los errores se traducen a mensajes en español para el usuario (`data/Errores.kt`); no muestres excepciones crudas.

### Compose
- Composables **sin estado** cuando se pueda: reciben datos y lambdas.
- **Archivos de menos de ~500 líneas.** Si una pantalla crece, pártela en sub-composables por sección en archivos aparte (hoy `TorneoEditor.kt`, `JornadaScreen.kt` y `MatchScreen.kt` son candidatos).
- Soporta teléfono y tablet (Material 3 Adaptive): prueba ambos tamaños al cambiar una pantalla.
- Reutiliza `ui/components/Common.kt` y el tema (`ui/theme/`); no pongas colores en duro.
- Tipografía: **Saira** (variable, `res/font/`), igual que la web. Usa `MaterialTheme.typography`; para títulos y nombres de equipo, `TeamNameStyle` o `SairaCondensada` (`ui/theme/Type.kt`). No pongas otra `FontFamily`.
- Controles comunes en `ui/components/Diseno.kt`: `BarraSuperior`, `PestanasPildora`, `ControlSegmentado` (1 de 2–4 opciones), `ChipFiltro`, `ChipAccion`, `NavegadorPeriodo`, `BotonFlotante` y `AltoBotonGrande`. No uses `TopAppBar`, `FilterChip`, `SegmentedButton` ni `ExtendedFloatingActionButton` directamente. Lo elegido va en `inverseSurface`; el rojo de marca es solo para acciones.
- **Identidad** (`ui/components/Identidad.kt` ↔ `admin/comun/visual.js`): un equipo se muestra con `Escudo(nombre)` / `<escudo-equipo :nombre>`, una persona con `Avatar(nombre)` / `<avatar-ini :nombre>` y un rol con `ChipRol(rol)` / `<chip-rol :rol>`. El color sale del nombre con la misma función en los dos lados (`Visual.colorEquipo` ↔ `colorEquipo`, igual que la web pública) y se prueba en `VisualTest.kt` y `scripts/visual.test.mjs`. El tema (automático → oscuro → claro) se cambia con el botón a la vista `BotonTema` ↔ `.boton-tema` (barra superior junto al avatar, «Iniciar sesión» y «Sin acceso») y también en el menú de cuenta: `PreferenciaTema` en la app, localStorage `tema` en la web.
- **Acento e ilustraciones** (`ui/components/Movimiento.kt` y `Ilustraciones.kt` ↔ `admin/comun/visual.js · colorSeccion` y `admin/comun/ilustraciones.js`): cada sección tiene su color de acento (`LocalAcento` / `--acento`), que pinta la sección elegida, la barrita del título, gráficas y estados vacíos; el rojo de marca sigue solo para acciones. Para un estado vacío usa `EmptyState` (sale ilustrado solo) y, si hay dibujo, `ilustracion = Dibujo.X` / `<ilustracion nombre="x">`; un dibujo nuevo se agrega en los dos archivos con las mismas coordenadas. Botón principal a todo lo ancho: `BotonPrincipal`; al presionar algo propio usa `Modifier.rebote(interaccion)`.
- **Estilos por pantalla del panel** (`css/admin-pantallas.css`, se carga después de `admin.css` en todas las páginas de `/admin`): lo propio de cada pantalla (Jornada, marcador, Caja, Tienda, Cobros, Escuela, Cuenta e impresión), numerado del 1 al 100. Lo general (color, botones, pestañas, tarjetas) sigue en `admin.css`. Una página nueva del panel enlaza las dos hojas. Los colores con significado salen de funciones espejo con pruebas: `tonoPorcentaje`/`colorTono` (barras de ocupación y avance: ámbar, azul, verde) y `tonoAccion`/`colorAccion` (tipo de entrada de la bitácora) en `comun/visual.js` ↔ `Visual`; en las plantillas se usan directo (`tonoPorcentaje(pct)`, registradas por `registrarVisuales`).
- **Interacción** (`ui/components/Gestos.kt` + `domain/Interaccion.kt` ↔ `admin/comun/gestos.js` + `admin/comun/interaccion.js`): al quitar algo, avisa con deshacer (`snackbar.avisarConDeshacer(texto) { … }` ↔ `avisar(texto, { deshacer })`, que también sirve para otra acción con `accion: 'Imprimir'`); vibración con `rememberVibrar()(Vibracion.OK)` ↔ `vibrar('ok')`; pantalla encendida con `MantenerPantallaEncendida()` ↔ `mantenerPantalla()`; búsqueda resaltada con `TextoResaltado(texto, busqueda)` ↔ `<resaltado :texto :busqueda>`; última forma de pago con `ultimoMetodo`/`guardarMetodo`. La lógica pura (resaltar sin acentos, «Hoy/Ayer», «en 20 min», nombres repetidos, listas pegadas, atajos de fecha `enRango`) va en `Interaccion` / `interaccion.js` con pruebas en `InteraccionTest.kt` y `scripts/interaccion.test.mjs`. En el panel, `gestos.js` instala solo los atajos (`/`, `N` sobre `[data-atajo="n"]`, `?`, Enter para pasar de campo) y recuerda el scroll al volver; marca el botón principal de una página nueva con `data-atajo="n"` y los de guardar con `:aria-busy`.
- Avisa antes de salir con cambios sin guardar en editores.
- **Formularios con vista previa** (`ui/components/FormularioVista.kt` ↔ `admin/comun/formulario.js`): todo formulario nuevo usa `FormularioVista` ↔ `<form-vista>` con una `TarjetaPrevia` ↔ `<tarjeta-previa>` arriba que muestra cómo queda lo que se guarda (nombre, monto grande a la derecha, chips con lo demás vía `ChipsPrevia` ↔ `.chip-cat`). Con **más de 5 campos** va por pasos (`pasos` + `PasosFormulario.siguiente` ↔ `avanzarPaso`/`siguientePaso`) y con alto fijo; cada validación espejo (`errorGasto`, `errorCompra`…) dice qué campo falló y `pasoDeCampo…` lleva a su paso. Lo que no se deshace (cancelar venta, compra, gasto) usa `peligro` (botón y tarjeta en rojo) y «Volver». El error de un campo va con `rememberErrorCampo` ↔ `<error-campo :f campo>` + `limpiarCampo`; la regla mensaje → campo vive en `CamposError.kt` ↔ `comun/campos.js` (con prueba en los dos lados).
- **Accesibilidad y uso con una mano** (ver `UX_AUDITORIA.md`): nada que se toque mide menos de 48 dp (`ControlSegmentado` ya mide 48; `BotonSumar` del marcador 76×72; − / + del ticket 48). Lo que quita o borra fuera de un `ConfirmDialog` va con `BotonPeligro` ↔ `.btn.peligro-suave` (o icono con `tint = error` ↔ `.icon-btn.peligro-icono`). Un error de carga usa `EstadoError(titulo, mensaje, onReintentar)` ↔ `.card.empty.estado-error`. El error de un campo va en su `supportingText` con `isError` ↔ `<span class="error-campo">` + `:aria-invalid` (no al pie del diálogo). Lo que se dice con color también se dice en palabras para TalkBack (`Interaccion.textoTarjetas`, `etiquetaSumar` ↔ `interaccion.js`). En el panel, `comun/accesibilidad.js` (lo instala `marco.js`) da a los diálogos `.modal-bg` rol, Esc, foco atrapado y de regreso, y `aria-pressed` a chips y segmentos: un diálogo nuevo solo necesita su `<h3>` y `@click.self` para cerrar.
- **Fluidez:** `items(...)` siempre con `key`; si la lista cambia en pantalla, envuelve el elemento con `Modifier.animateItem()`. Para cargar usa `LoadingBox` (esqueleto) y en pantallas que leen una sola vez, `RefrescarAlDeslizar` con su espejo «Actualizar» en la web.

### Roles en la UI
- Ocultar una sección **no** es seguridad, es comodidad. Toda restricción debe existir también en las reglas.
- Al agregar una sección, define sus roles en `enum Seccion` (`AdminApp.kt`) y si depende de la cancha (`conCancha`).

### Versiones y firma
- Sube `versionCode` en cada APK/AAB que se distribuya.
- **El keystore de firma nunca va al repo.** Respáldalo (archivo + contraseñas) en un gestor de contraseñas. Si se pierde, no se pueden publicar actualizaciones con la misma firma.

---

## 5. Web (`public/`)

- Vue 3 por CDN, sin build: **fija versiones exactas** de las librerías (`vue@3.5.44`, Font Awesome `6.5.1`, Firebase `12.19.0`). Actualízalas a propósito, no por accidente, y elige versiones con al menos dos semanas publicadas.
- Las etiquetas `<script>` y `<link>` de CDN llevan **`integrity` (SRI) y `crossorigin="anonymous"`**: si el archivo del CDN cambia, el navegador no lo ejecuta. Al cambiar de versión, recalcula el hash: `curl -s URL | openssl dgst -sha384 -binary | openssl base64 -A`. Los módulos de Firebase (`import … from "https://www.gstatic.com/…"`) no admiten `integrity`; vienen de Google.
- Al cambiar una librería, sube `VERSION` en `public/sw.js` para que el service worker borre las copias viejas.
- Módulos ES compartidos en `public/js/public-index/` y `public/js/admin/`. Evita duplicar entre páginas dentro de la web.
- En el panel, **no uses `confirm()` ni `alert()`**: usa `confirmar(texto, { titulo, boton, peligro })` de `admin/comun/dialogo.js` (espejo de `ConfirmDialog` de la app, con los mismos títulos y botones). Para cargar usa `<div class="esqueleto" role="status" aria-label="Cargando…">`, no la ruedita.
- **Lógica espejo con Android** (`canchas.js` ↔ `Canchas.kt`, `admin/tienda/resumen.js` ↔ `Pos.kt`, `admin/torneos/dominio.js` ↔ `domain/*.kt`, `admin/jornada/generador.js` ↔ `JornadaGenerator.kt`, `public-index/torneo-corto.js` ↔ `TorneoCorto.kt`, `stats-engine.js` ↔ `TablaPosiciones.kt` y estadísticas): cambia ambos lados en el mismo commit y deja un comentario que apunte al otro archivo.
- **Lógica espejo con Android** también en `admin/tienda/compras-calc.js` ↔ `data/Compras.kt`, `admin/tienda/resultados-calc.js` ↔ `domain/EstadoResultados.kt` y `admin/tienda/puntos-calc.js` ↔ `data/Puntos.kt` (puntos de venta, existencias y categorías) `admin/tienda/ticket-calc.js` ↔ `data/Ticket.kt` (ticket impreso), `admin/tienda/tablero-calc.js` ↔ `domain/Tablero.kt` (tablero del dueño), `admin/cobros/padel-calc.js` ↔ `domain/Padel.kt` (pádel y sus cobros) y `admin/comun/conexion.js` ↔ `data/Conexion.kt` (sin conexión), con los mismos casos de prueba en `scripts/*.test.mjs`.
- Tipografía: **Saira**, alojada en `public/fonts/` y declarada en `css/fuentes.css` (sin Google Fonts). Texto: `var(--font)` (`'Saira'`); títulos, marcadores y equipos: `var(--display)` (`'Saira Condensed'`, la misma fuente al 75 % de ancho, que también sirve en `<canvas>`). Cada página nueva enlaza `fuentes.css` y precarga los dos `.woff2`.
- **Sistema de diseño de la web pública** (portada, privacidad, 404, TV y manual): un solo juego de tokens en `css/cantera.css` (colores; radios `--radius-xs` 10, `--radius-sm` 14, `--radius` 20, `--radius-lg` 24 y `--pill`; sombras `--shadow` y `--shadow-lg`; `--final` y `--piso-*`). No definas otros radios ni sombras en las hojas de página. El marco común (barra superior, marca, título de página, títulos de sección `h2.sec`/`.sec-titulo`, `.boton`, `.enlace` y pie `.footer`/`.pie-*`) está en `css/sitio.css`, que cargan `index.html`, `privacidad.html` y `404.html` después de `cantera.css`. Lo propio de la portada va en `index.css` y `rediseno.css` (en vivo `.hero-vivo`/`.live-banner` con un solo estilo, hojas que siguen el color de la cancha con `.sheet { --tc: var(--primary) }`, utilidades `fs-*`, `fw-*`, `mt-*`…). En el HTML no van `style="…"` fijos (solo `:style` de Vue con valores calculados): usa una clase. La TV usa los mismos tokens y su cancha con `.cancha-<id>`. El panel fija sus medidas en `admin.css`. Lo revisa `scripts/diseno-web.test.mjs`.
- Service worker: si cambias archivos esenciales, sube `VERSION` en `sw.js` para invalidar la caché.
- La web pública es de **solo lectura**; cualquier escritura nueva desde la web debe pasar por roles y reglas. Única excepción: el juego Copa Cantera (`/juego`) escribe sin sesión en `juego/elecciones` (solo +1 a jugadores existentes) y crea puntuaciones en `juego_puntuaciones` (forma y topes fijos; no se cambian ni se borran salvo el admin). El juego no tiene espejo en la app: es para el público.
- Prueba en teléfono: la mayoría del público entra desde el celular.
- **Pantallas del juego sin parpadeos** (`js/juego/reactivo.js`): el juego no usa Vue. Para repintar algo que ya está en pantalla usa `morfar(el, html)` (cambia solo lo distinto) en vez de `innerHTML`, y para pantallas con estado `crearReactivo` (`estado`, `vista`, `efecto`; asigna listas nuevas, no las mutes). Las secciones del gacha ya lo hacen en `pintar()`; usa `data-clave` para que algo cambie entero y guarda el estado de la interfaz en variables, no en el DOM. Guía completa para agentes: `.claude/skills/pantallas-reactivas/SKILL.md`; pruebas en `scripts/reactivo.test.mjs`.
- **Sistema de diseño del juego** (`css/juego-sistema.css`, se carga antes de `juego.css`): tokens `--cc-*` (fondos azul marino, superficies, identidad: rojo/naranja para competir, morado para modos especiales, oro para premios, verde para lo bueno, gris azulado para lo bloqueado), una sola tabla de rarezas `--rar-*` (`.cat-X` y `.rareza-X` ponen `--c`), radios `--r-*`, sombras `--sombra-*`, tipografía `--t-titulo`/`--t-cuerpo` y movimiento `--dur-*`/`--curva*`, más los componentes compartidos (`.btn` y sus variantes, `.cc-panel`, `.cc-tarjeta`, `.cc-progreso`/`.gacha-barra`, `.cc-etiqueta`, `.cc-candado`, `.chip`/`.cc-pestana`, `.cc-fila`, `.ccg-pildora`, la barra superior `.cc-barra`, `.modal`, `.toast` y las animaciones `cc-*`). En `juego.css` no escribas colores sueltos ni vuelvas a definir un componente: usa los tokens y, si falta algo, agrégalo al sistema. La barra superior del gacha sale de `gacha/barra.js` (chip de cuenta y píldora de energía) en el home y en las secciones. Iconos de interfaz: Font Awesome Solid; arte (recursos) en SVG de `gacha/visual.js`; sin emojis. Los efectos (sobres, cofre, VS, partículas, holográfico, carga) salen de `gacha/visual.js` y sus reglas puras de `gacha/efectos.js` (con pruebas): reúsalos en vez de animar a mano, y todo efecto nuevo se apaga con «reducir movimiento». Los tokens de marcos (`--marco-*`), partículas (`--part-*`) y posiciones (`--pos-*`) están en el sistema. Una sección nueva abre con `hero({ icono, titulo, sub, tono, dato, chips })` y sus filas de jugadores con `filaJugador()`; no inventes otra cabecera. Un ajuste nuevo va en el menú de pausa y en Perfil y ajustes a la vez (`AJUSTES` en `juego.js`).

---

## 5.1 Paridad app ↔ panel web

La app Android y el panel web `/admin` hacen **lo mismo**: cualquier usuario debe poder trabajar desde uno u otro sin que le falte nada.

- **Toda función nueva, pantalla, pestaña, botón o arreglo de comportamiento se hace en los dos lados, en el mismo PR.** Si de verdad no tiene sentido en uno (por ejemplo, el escáner de cámara o compartir con el menú de Android), dilo en la descripción del PR y deja la alternativa equivalente (descargar, imprimir, copiar).
- Las secciones van en el mismo orden y con los mismos roles: `AdminApp.kt · Seccion` ↔ `marco.js · SECCIONES`. Las pestañas de Tienda y Cobros, igual: `PestanaTienda` / `PestanaCobros` ↔ `subs` de esa sección.
- Los cálculos van en funciones puras espejo (ver arriba) con los mismos casos de prueba en Kotlin y en JS.
- Mismos textos visibles donde se pueda (títulos, botones, avisos de error), para que el manual sirva para ambos.
- **Excepciones registradas (solo en un lado):**
  - **Transmisión en vivo a redes** (`ui/transmision/` + `domain/Transmision.kt`, botón de cámara en Partidos): solo Android. El navegador no puede enviar video por RTMP a Facebook o YouTube sin un servidor intermedio de paga. No agrega sección ni pestaña, así que `paridad.test.mjs` no cambia; sus pruebas están solo en Kotlin (`TransmisionTest.kt`). Si algún día el panel necesita algo, lo natural es mostrar el enlace del partido en vivo, no transmitir.
  - **Entrar con huella** (`data/AccesoHuella.kt`, `ui/login/`, interruptor en Cuenta → Seguridad): solo Android 10 o más, por decisión del dueño. Guarda en el teléfono la contraseña de una cuenta, cifrada con una llave del Keystore que exige la huella en cada uso; nunca la guardes en claro ni la mandes a Firestore. Si cambias cómo se cambia la contraseña, llama a `AccesoHuella.actualizar`. En el panel, la alternativa es el gestor de contraseñas del navegador.
  - **Pantalla de TV** (`/tv`): solo web.
- `scripts/paridad.test.mjs` revisa en CI que secciones, roles y pestañas coincidan y que cada página web exista. No revisa lo de dentro de cada pantalla: eso es responsabilidad del PR.
- Al revisar un PR, pregunta: «¿esto ya está en el otro lado?».

---

## 6. Pruebas

| Qué | Dónde | Cuándo |
|---|---|---|
| Reglas | `pruebas-reglas/` (`npm test`) | Todo cambio en `firestore.rules` |
| Lógica de dominio | `CanteraAndroid/app/src/test/` (`./gradlew :app:testDebugUnitTest`) | Todo cambio en `domain/` o cálculos de `data/` |
| UI de caja y corte | `CanteraAndroid/app/src/test/.../ui/caja/CajaUiTest.kt` (Compose + Robolectric, mismo comando, sin emulador) | Todo cambio en cobrar, corte o salidas de efectivo |
| Recalculo de resúmenes del POS | `scripts/` (`npm test`) | Todo cambio en `deltasVenta` o en el formato de los resúmenes |
| Cálculos espejo de la web y paridad app ↔ web | `scripts/` (`npm test`: `compras`, `resultados`, `paridad`…) | Todo cambio en un cálculo espejo, o al agregar o quitar una sección o pestaña |
| Contraste AA de los temas (web y app) | `scripts/contraste.test.mjs` (`npm test`) | Todo cambio de color en `cantera.css`, `index.css` (color por cancha), `Color.kt` o `Theme.kt`. Fondos con texto blanco: `--primary-fill` / `RellenoPrimario`, nunca `--primary` |
| Manual en emuladores | `firebase emulators:start` + app / `/admin/?emulador` | Flujos nuevos de escritura |

- Todo lo que toca **dinero** (POS, cobranza) o **estadísticas acumuladas** necesita prueba unitaria, incluidos casos borde (cancelaciones, meses sin pago, empates, refuerzos).
- **CI:** `.github/workflows/pruebas.yml` corre todo lo anterior (menos lo manual) en cada PR y en cada push a `main`. No fusiones un PR con la CI en rojo.
- `npm test` de `scripts/` corre **todo** `scripts/*.test.mjs` (menos `*.emulador.test.mjs`, que va aparte con el emulador): una prueba nueva entra a la CI sola, sin agregarla a ninguna lista.
- Para probar un composable con Robolectric, hazlo `internal` y pruébalo sin ViewModel (recibe estado y lambdas). La clase de prueba usa `@Config(application = Application::class)` para no arrancar Firebase.
- Una prueba que falla no se comenta ni se borra: se arregla el código o se corrige la prueba con un motivo claro.

---

## 7. Git y GitHub

- **`main` siempre desplegable.** Trabaja en ramas con nombres descriptivos (`escuela-recibos`, `pos-corte-de-caja`) y entra a `main` con Pull Request.
- Commits pequeños y con mensaje en español que diga **qué cambia y por qué**:

  ```
  Jornada: nunca más de 2 partidos por equipo al autogenerar
  ```

- Agrega archivos por nombre (`git add archivo`), no `git add .` a ciegas: revisa `git status` antes.
- **Nunca subas secretos:** `google-services.json`, `*.jks`, `*.keystore`, `.env`, cuentas de servicio, logs. Ya están en `.gitignore`; si algo se coló, quítalo del historial y rota la credencial.
- La configuración web de Firebase (`apiKey`, etc.) **no es secreta**; la protección son las reglas (App Check está apagado; ver «App Check» en la sección 9).

---

## 8. Despliegue

Checklist antes de `firebase deploy`:

- [ ] Pruebas de reglas en verde (`npm test`).
- [ ] Pruebas unitarias en verde si cambió lógica compartida.
- [ ] Si cambió un cálculo espejo, web y app actualizados juntos.
- [ ] Si cambió el modelo de datos: compatibilidad con documentos existentes o migración lista.
- [ ] Documentación (`README.md`, `POS.md`, `ESCUELA.md`, `CanteraAndroid/README.md`) al día.
- [ ] La web se publica con `npm run desplegar:web` (construye `dist/` y hace `--only hosting`); lo demás, solo lo que cambió: `--only firestore:rules`, `--only firestore:indexes`, `--only database` (reglas del marcador en vivo).

Después de desplegar, abre la web, la TV y la app y verifica el flujo tocado.

---

## 9. Operación, respaldos y costos

- **Respaldos de Firestore:** activa copias programadas diarias (o PITR) en Google Cloud. Ventas y pagos no se pueden rehacer.
- **Resúmenes del POS:** cada mes (o si una estadística se ve rara), corre `cd scripts && npm run recalcular -- --mes 2026-11`. Solo avisa; con `--corregir` reescribe los que no cuadren con las ventas y lo anota en la bitácora. Ver [POS.md](POS.md#recalcular-resúmenes).
- **Código:** todo cambio termina en GitHub (`git push`), no solo en la computadora.
- **Alerta de presupuesto** en Google Cloud Billing para enterarte de cualquier pico.
- **Monitoreo de uso:** Firebase Console → Firestore → Uso; Google Cloud → Monitoring para detalle por operación.
- **Errores de la web:** `public/js/errores-web.js` va como primer script en la web, la TV y todas las páginas del panel (`scripts/errores-web.test.mjs` lo revisa). Al primer error descarga `errores-web-enviar.js` y suma 1 en `errores_web/{día_huella}`. Sin errores no cuesta nada; con errores, máximo 5 escrituras por navegador al día. No guarda correos, teléfonos ni parámetros de la dirección. El admin los ve y borra en Cuenta → Errores de la web. Con `createApp`, conecta `app.config.errorHandler` a `window.reportarError`.
- **App Check: apagado** en la web, el panel y la app. La protección son las reglas (`firestore.rules`, `database.rules.json`).
  - Se quitó de la web pública (diciembre 2026) porque Firestore esperaba el pase de reCAPTCHA antes de pedir datos: en la primera visita (o tras más de una hora) los partidos tardaban ~5 s en verse; sin él, menos de 1 s. Además descargaba ~360 KB y, en modo de monitoreo, no bloqueaba nada.
  - El panel web (`/admin/`) y la app Android ya no lo usaban: todo ahí exige sesión. Se quitó por los tokens de depuración por teléfono y la huella de Play Integrity.
  - **Nunca actives el modo obligatorio («Aplicar»)** en Firebase Console → App Check: nadie manda pase, así que la web, el panel y la app se quedarían sin datos.
  - Para volver a ponerlo en la web: `initializeAppCheck` con `ReCaptchaEnterpriseProvider` en `public/js/firebase-config.js` (excepto en `/admin/` y con emuladores). La clave de sitio sigue en Google Cloud → Seguridad → reCAPTCHA («Cantera web», dominios `cantera-indoor.web.app`, `cantera-indoor.firebaseapp.com` y `localhost`). Pruébalo antes en localhost y mide cuánto retrasa la carga.
- Revisa periódicamente quién tiene cuenta activa en **Cuenta → Usuarios** y desactiva a quien ya no trabaja ahí.

---

## 10. Privacidad

- La escuelita guarda datos de **menores**: pide solo lo necesario (tutor y teléfono son opcionales) y mantén el acceso solo para admin.
- De jugadores y alumnos solo se guarda el año de nacimiento, nunca la fecha completa.
- Ten un aviso de privacidad sencillo para padres y jugadores sobre qué se guarda y para qué.
- Al dar de baja a alguien, desactívalo; si piden borrar sus datos, hazlo a mano revisando que no rompa estadísticas (o anonimiza el nombre).
