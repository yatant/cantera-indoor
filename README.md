# La Cantera Indoor

Sistema de la cancha **La Cantera Indoor**: torneos, jornada semanal, marcador en vivo, punto de venta y escuelita de fútbol. Todo usa un solo proyecto de **Firebase** (`cantera-indoor`).

| Parte | Para quién | Dónde | Tecnología |
|---|---|---|---|
| **Web pública** | Jugadores y público | `public/index.html` → `/` | Vue 3 (CDN) + Firestore |
| **TV** | Pantalla de la cancha | `public/tv.html` → `/tv` | Vue 3 + Firestore |
| **Copa Cantera** | Público (juego de fútbol para celular) | `public/juego.html` → `/juego` | Canvas + JS + Three.js (vista 3D, desde CDN) + Firestore |
| **Panel web** | Admin, árbitro y cajero: lo mismo que la app (torneos, jornada, partidos, tienda y caja, cobros, escuela, jugadores, cuenta) | `public/admin/` → `/admin` (antes `/pos`, redirige) | Vue 3 + Firebase Auth + Firestore + Realtime Database |
| **Manual de usuario** | Todos (según su rol) | `public/manual.html` → `/manual` | HTML + Firebase Auth |
| **Aviso de privacidad** | Público, padres y tutores | `public/privacidad.html` → `/privacidad` | HTML (incluye hoja de inscripción para imprimir) |
| **App admin** | Admin, árbitro, cajero | `CanteraAndroid/` | Kotlin + Jetpack Compose + Firebase |
| **Reglas** | — | `firestore.rules` | Firestore Security Rules |

La administración se hace desde la app Android o desde el panel web `/admin`, que tienen **las mismas funciones** (ver [Paridad app ↔ panel web](BEST_PRACTICES.md#51-paridad-app--panel-web)); la web pública es de solo lectura (salvo el juego Copa Cantera, que guarda el top 10, cuántas veces se elige a cada jugador y sus goles en la Copa, con reglas estrictas).

---

## Índice

1. [Funcionalidades](#funcionalidades)
2. [Estructura del repositorio](#estructura-del-repositorio)
3. [Roles y permisos](#roles-y-permisos)
4. [Modelo de datos (Firestore)](#modelo-de-datos-firestore)
5. [Requisitos](#requisitos)
6. [Puesta en marcha local](#puesta-en-marcha-local)
7. [Pruebas](#pruebas)
8. [Despliegue](#despliegue)
9. [Flujo de trabajo con Git](#flujo-de-trabajo-con-git)
10. [Costos de Firestore](#costos-de-firestore)
11. [Documentación relacionada](#documentación-relacionada)

---

## Funcionalidades

### Inicio (app y panel)

Lo primero que ve cada usuario al entrar (`/admin/` en la web; primera sección de la app). Muestra lo del día según el rol, solo con datos que ya existen: marcador en vivo de las canchas, partidos de hoy y siguiente partido, avance de la semana por torneo (admin y árbitro); ventas de hoy y del mes, compras por pagar y turnos abiertos (admin); su turno (cajero); pendientes con enlace (incluye a los suspendidos por roja que juegan hoy) y accesos directos a lo que su rol puede abrir. Cálculos en `admin/inicio-calc.js` (pruebas en `scripts/inicio.test.mjs`). Costo: admin ≈ 6 lecturas + 1 por torneo activo; árbitro 1 + 1 por torneo activo; cajero 1. El marcador en vivo sale de Realtime Database y se cierra con la pestaña oculta.

### Canchas
Cada cancha tiene sus propios torneos, jornada y marcador en vivo:

| Id | Nombre | Desempate |
|---|---|---|
| `rapido` | Fútbol rápido | shootouts |
| `mini6` | Minifútbol 6 vs 6 | penales |
| `f7` | Fútbol 7 vs 7 | penales |

Definidas en `public/js/public-index/canchas.js` y `CanteraAndroid/…/data/Canchas.kt`. **Deben coincidir.** Fútbol rápido conserva las rutas históricas (sin sufijo) para no migrar datos.

### Torneos (app)
- Equipos, plantillas vinculadas a la colección de jugadores, calendario de partidos.
- Tabla de posiciones, goleadores y liguilla (`domain/Liguilla.kt`): iniciar y avanzar rondas. Los clasificados salen de la tabla (`domain/TablaPosiciones.kt`, mismas reglas que la web).
- Al cerrar la final se suman torneos, campeonatos y campeón goleador a cada jugador (`domain/EstadisticasTorneo.kt`).
- Al finalizar un partido el árbitro elige al **jugador del partido (MVP)** (opcional, `ui/partidos/MatchMvp.kt`): se guarda en el partido (`games[].mvp`), suma 1 a `mvp` del jugador y aparece en la TV, la web y la imagen del resultado.
- Renombrar un equipo actualiza partidos, liguilla y jornada (`domain/RenombrarEquipos.kt`).
- Aviso de tamaño cerca del límite de 1 MiB por documento (`domain/TamanoTorneo.kt`).
- **Juego limpio** en el editor (app y panel): faltas, amarillas, rojas y puntos por partido de cada equipo, y los 5 jugadores más castigados (`domain/JuegoLimpio.kt` ↔ `admin/torneos/juego-limpio.js`). 0 lecturas.
- **Cédula arbitral** para imprimir desde el marcador: plantillas con suspendidos marcados, casillas, refuerzos, marcador, MVP y firmas (`domain/Cedula.kt` ↔ `admin/partidos/cedula.js`; la app imprime con el servicio de impresión de Android).

### Jornada semanal (app)
- Un documento por semana y cancha (`2026-W45`, `2026-W45_f7`).
- Autogenerador (`domain/JornadaGenerator.kt`): arma un calendario "todos contra todos" (con 12 equipos, 11 jornadas sin repetir rival), nunca más de 2 partidos por equipo y sin dejar equipos sin jugar.
- Los partidos a mano también respetan los horarios permitidos del torneo (`JornadaGenerator.horarioPermitido`); uno viejo fuera de horario puede quedarse donde está, pero no moverse a otro no permitido.
- **Jugadores en dos canchas a la misma hora** (`domain/Empalmes.kt` / `jornada/empalmes.js`): la Jornada revisa las plantillas de los torneos activos; un equipo que comparte jugadores (por ficha o por nombre) con otro que ya juega a esa hora en lo publicado de otra cancha no puede jugar ahí. El autogenerador lo evita; a mano, la Jornada avisa con los nombres en el horario, al guardar, al autogenerar y al publicar. (Antes se ligaban equipos a mano en `equipos_ligados`; se quitó.)

### Marcador en vivo (app → TV y web)
- El árbitro lleva goles, faltas y asistencia desde la sección **Partidos**.
- Se publica en **Realtime Database** `en_vivo/{partido|mini6|f7}` (no en Firestore: no cobra por lectura); la TV (`/tv`) y el banner "En vivo" de la web lo leen en tiempo real. Reglas en [`database.rules.json`](database.rules.json): lectura pública, escribe cualquier usuario con sesión de la app.

### Transmisión en vivo a redes (solo app)
- En **Partidos**, el icono de cámara abre una consola a pantalla completa que manda la cámara y el micrófono del teléfono a **Facebook, YouTube u otro servidor RTMP**, con el marcador de la cancha encima del video (goles y faltas por equipo, leídos de `en_vivo/{cancha}` con `EnVivoRepository.transmision`; no escribe nada).
- Flujo: primero se elige el partido (`ElegirPartido.kt`, reusa el `PartidosViewModel` de la semana: sin lecturas extra); si falta la clave se abre el tutorial (`TutorialClave.kt`); la configuración es una pantalla completa en dos columnas (`ConfigTransmisionDialog.kt`).
- Consola: arriba estado, foco de la señal (`Transmision.senal`: verde, amarillo o rojo según lo enviado contra lo que pide la calidad; «Volvió la señal» al reconectar) y configuración; a la derecha «Controles» (abre `PanelControles.kt`, ancho y en pestañas `PestanaControles`: En juego —reloj, repetición y partido—, Pantallas —de espera, del partido y presentación—, Textos —cinta, mensaje y narrador— y Audio y cámara; cada pestaña en columnas) e Iniciar/Finalizar; abajo a la derecha los botones rápidos (`BotonesControles.kt`: reloj, repetir y tiempo fuera).
- Repetición (`Repeticion.kt`, `FiltroRepeticion.kt`, lógica y pruebas en `domain/MemoriaRepeticion.kt`): un `RecordController` propio (`GrabadorRepeticion`, envuelve al de la librería para no perder la copia) guarda en memoria los últimos 25 s ya comprimidos (~14 MB), siempre desde un cuadro clave. Al repetir 10, 15 o 20 s (normal o a media velocidad), un `MediaCodec` los decodifica hacia la textura de `FiltroRepeticion`, la primera capa del video, que los pone a pantalla completa con la cámara en vivo en una pantallita abajo a la derecha; el letrero «REPETICIÓN» / «EN VIVO» es otra capa. Solo hay video guardado al aire (antes el codificador no trabaja).
- Pantallas del partido (`domain/PantallasVideo.kt`, dibujos en `DibujosPantallas.kt`): alineaciones (plantillas del torneo), resumen (goles y tarjetas de `en_vivo`) tabla del torneo (`TablaPosiciones`, con los dos equipos del partido siempre a la vista) y goleadores (suma los goles de los partidos jugados por jugador). Los torneos salen de la escucha que comparte la app (`CanteraRepository.torneos()`): sin lecturas extra.
- Equipo (`domain/EquipoTransmision.kt`, con pruebas): zoom con dos dedos y tocar para enfocar (`GestosCamara.kt`, `ControlCamara.kt`); elegir micrófono del teléfono, cable, USB o Bluetooth (`MicrofonosTransmision.kt`, Bluetooth por SCO); avisos de batería y calor (`CuidadoTelefono.kt`, del aviso de batería que Android manda solo) y bajar el brillo de la ventana tras 20 s sin tocar.
- Segundo destino (opcional): `MultiStream` de RootEncoder codifica una vez y manda a dos servidores RTMP; el segundo (`EnvioSegundo.kt`) tiene sus propios reintentos y si se cae el primero sigue. Al prenderlo sale un aviso importante del gasto (doble de internet y más batería, `EquipoTransmision.avisoDosDestinos`).
- Copia del video (`CopiaVideo.kt`, opcional en la configuración): graba lo que sale al aire en la carpeta de la app y al finalizar lo pasa a la galería (Movies › La Cantera, MediaStore). Pide 1 GB libre para empezar.
- Reloj del partido (`domain/RelojPartido.kt`, con el tiempo en que van: 1T a 4T): lo lleva quien transmite (el árbitro no publica el tiempo); sale en la franja de faltas del marcador y se pausa solo al poner una pantalla de espera, salvo en el tiempo fuera (`Espera.pausaReloj`).
- Capas del video (`CapasVideo.kt`, de abajo hacia arriba): pantalla de espera (Empieza en breve, Medio tiempo, Tiempo fuera, Volvemos enseguida), marcador arriba a la izquierda (`MarcadorVideo.kt`), logo de La Cantera arriba a la derecha, anuncios de patrocinadores abajo a la derecha cada 3, 5 o 10 min (`Transmision.anuncioEnTurno`; logos bajados con Coil), avisos de gol, tarjeta y jugador del partido abajo a la izquierda, el resultado final y el «¡GOL!» grande al centro, y la presentación o despedida a todo el video (`DibujosAvisos.kt`, `DibujosPresentacion.kt`).
- Animaciones (`domain/AnimacionVideo.kt`, con pruebas): las capas entran deslizándose, creciendo con rebote o acercándose; solo cambian lugar, tamaño y transparencia ~30 veces por segundo (no se vuelve a dibujar la imagen). Presentación «La Cantera presenta» al conectar y despedida «Gracias por ver» al finalizar, que corta 10 s después (`PresentacionVideo.kt`; se apaga en la configuración). Los patrocinadores salen con su descripción.
- Tiras (`domain/TirasVideo.kt`, con pruebas; `TirasEnPantalla.kt`, `DibujosTiras.kt`, `TirasControles.kt`): mensaje libre y nombre del narrador abajo a la izquierda (se hacen a un lado mientras sale un aviso del partido; el narrador se guarda en `PreferenciasTransmision` y sale solo al empezar) y cinta de resultados de hoy de todos los torneos, que corre en dos copias seguidas (se vuelve a dibujar solo si cambian los resultados). Sin lecturas extra.
- Los avisos salen de comparar dos lecturas seguidas de `en_vivo/{cancha}` (`EnVivoRepository.estadoVivo`, misma conexión; lógica y pruebas en `domain/AvisosVideo.kt`). El final ya no trae la clave del partido: se reconoce por los nombres de los equipos.
- Librería [RootEncoder](https://github.com/pedroSG94/RootEncoder) (JitPack, solo el grupo `com.github.pedroSG94`). La transmisión vive en un servicio en primer plano (`ui/transmision/TransmisionService.kt`) para seguir con la pantalla apagada; reintenta sola si se corta la señal y ajusta el bitrate a la subida.
- La configuración (clave escrita a mano, clave elegida y narrador) se guarda en el teléfono, un archivo por usuario (`data/PreferenciasTransmision.kt`; fuera del respaldo en la nube). Claves guardadas por el admin (`data/ClavesTransmision.kt` ↔ `public/js/admin/comun/claves-transmision.js`, con pruebas): un documento `transmision/claves` que leen admin y árbitros y solo el admin cambia (Cuenta → Claves de transmisión en la app y en `/admin/cuenta/claves`); al transmitir se eligen en `ElegirClave.kt` y la elegida se pone al día sola (`ClavesTransmision.aplicar`).
- Lógica pura y pruebas: `domain/Transmision.kt` / `TransmisionTest.kt`. Sin espejo en el panel web: excepción registrada en `BEST_PRACTICES.md` → «5.1 Paridad app ↔ panel web».

### Pantalla de TV (`/tv`)
- Lógica pura en `public-index/tv-pantalla.js` (pruebas en `scripts/tv-pantalla.test.mjs`); la TV solo existe en la web, sin espejo en la app.
- **En vivo:** marcador, línea del partido (goles, tarjetas y 6.ª falta, sin minuto; se guarda en `localStorage` para no perder el orden al recargar; si la TV se abre a medio partido se arma con lo que ya trae el marcador) y plantillas.
- **Final:** ganador con confeti, anotadores de cada equipo y MVP. Al volver a la espera, el carrusel abre con la tabla del torneo de ese partido.
- **Espera:** carrusel de láminas (próximos con cuenta regresiva, tabla con movimientos del último partido de hoy, figuras —goleadores y MVP—, últimos resultados, patrocinador y promo). Las promos son fijas (`PROMOS` en `tv-pantalla.js`).
- **Marquesina** inferior: otras canchas en vivo (escucha `en_vivo` de las tres canchas), siguiente partido, resultados y patrocinadores. No suma lecturas de Firestore: usa los torneos, la jornada y los patrocinadores que la TV ya escuchaba.
- Fondo con movimiento lento y anti-quemado (el contenido se mueve unos píxeles cada 2 min).
- **Previa** (`previaDePartido`): lámina que sale primero `PREVIA_MIN` (45) minutos antes del siguiente partido de la jornada.
- **Rachas y récords** (`recordsDeTorneos`) en la marquesina: victorias seguidas (3+), sin perder (4+), líder de goleo, más goleador, mayor goleada y hat-tricks de la última semana.
- **Modo nocturno** (`esHorarioNocturno`): sin partido y fuera del horario del día (`ESQUEMA` de `admin/comun/horarios.js` más la jornada; 1 h antes del primero a 2 h después del último; domingo sin horarios) solo reloj, logo y siguiente apertura, moviéndose cada minuto. `?nocturno=no` lo desactiva.
- **Actualización automática**: cada 5 min firma los archivos de la TV (`ARCHIVOS_VERSION` en `tv.js`); si cambian o cambia el día, recarga en cuanto el estado es de espera.

### Aspecto común de la app y el panel

La app y el panel comparten las mismas piezas visuales (y la misma navegación adaptable: barra inferior en teléfono, riel o menú lateral en tablet y en pantallas de 1280 px o más): escudo de color por equipo (Partidos, Jornada, Cobros y Torneos), avatar con iniciales (Usuarios, Jugadores y la barra), chip de rol con su color, botón de tema a la vista (automático, oscuro o claro: en la barra junto al avatar, en «Iniciar sesión» y en «Sin acceso»; también en el menú de cuenta), estados vacíos con el icono en un círculo, esqueletos con brillo que barre, diálogos con icono (rojo sólido si borran algo), selección en color sólido inverso y la misma tarjeta de partido (bloque de hora, escudos, acción y el siguiente destacado). Detalles en `BEST_PRACTICES.md` → Identidad.

Encima de eso, «Cien mejoras visuales» (bloque numerado al final de `public/css/admin.css`): un color de acento por sección (`colorSeccion` ↔ `Visual.colorSeccion`, con pruebas espejo), ilustraciones dibujadas en lugar de iconos (`admin/comun/ilustraciones.js` ↔ `ui/components/Ilustraciones.kt`: cancha, candado y trofeo), estados vacíos ilustrados, botón principal con degradado, pestañas y chips con rebote, barra con la sección en su color, avisos con icono y cuenta atrás, marcador con líneas de cancha y entradas suaves entre pantallas. En la app viven en `Movimiento.kt` (`LocalAcento`, `Modifier.rebote`), `Diseno.kt`, `Common.kt` e `Identidad.kt`.

Otras cien, pantalla por pantalla, en `public/css/admin-pantallas.css` (Jornada, marcador, Torneos, Caja, Tienda, Cobros, Escuela, Cuenta e impresión: ticket con borde dentado, billetes de su color, recibo como talón, bitácora en línea de tiempo, barras de ocupación con tono). Los tonos con significado salen de `tonoPorcentaje` y `tonoAccion` (`comun/visual.js` ↔ `Visual`, con pruebas espejo).

### Web pública
- Torneos activos: tabla, resultados, goleadores, plantillas, liguilla e historial.
- Jornada de la semana y semanas anteriores; líderes de jugadores.
- Enlaces para compartir e imagen del resultado (`imagen-resultado.js`).
- Ficha de cada jugador con enlace propio `/jugador/{id}` (el hosting reescribe solo `/jugador/**` a `index.html`; cualquier otra dirección que no existe da `404.html`): estadísticas, torneos con títulos y MVP, y todos sus partidos (`historialJugador` en `stats-engine.js`). Los enlaces viejos `?s=jugadores&j={id}` siguen sirviendo.
- **Mi equipo**: cada visitante elige un equipo (se guarda en `localStorage`, sin cuenta) y la portada muestra primero su próximo partido, su lugar en la tabla y su último resultado.
- **Calendario de Mi equipo** (`public-index/calendario.js`): descarga un `.ics` con sus partidos pendientes de esta semana y la siguiente (aviso 1 hora antes, UID fijo por semana y horario). Usa la jornada que ya está cargada; solo lee la que falte (0 a 2 lecturas, al tocar el botón).
- **Patrocinadores** (`public-index/patrocinadores.js`): logos al pie de la web y en la TV (en la marquesina; en el carrusel de espera sale uno grande por vuelta con su nombre). Un solo documento, `publico/patrocinadores`; la web lo guarda en el navegador y lo pide de nuevo cada 6 horas, la TV lo escucha. El admin los da de alta en Cuenta → Patrocinadores (app y web).
  En la web van en un carrusel continuo (con 4 o más) en gris que toma color al pasar el dedo o el ratón; con «reducir movimiento» se quedan quietos.
- **Portada** (`public-index/portada.js`): bloque con la cancha dibujada, el siguiente partido de la semana con cuenta regresiva (componente `cuenta-regresiva`, con su propio reloj de 1 s) y botones «Ver jornada» y «Renta tu cancha».
- **Escudos de color**: no hay escudos guardados; cada equipo toma un color fijo de su nombre (`colorEquipo`) y sale como escudo con sus iniciales en tarjetas, tabla, liguilla, resultados y la hoja del partido. **Mi equipo** pinta la portada con ese color (`--mi` en `<html>`).
- **Banner en vivo**: brillo que late, escudos y «¡GOL!» cuando sube el marcador del mismo partido.
- **Torneos**: pestañas fijas (Liguilla, Tabla, Goleadores, Resultados) que siguen lo que se ve; la tabla marca la zona de liguilla (los clasificados o 4), las flechas de lugares que subió o bajó cada equipo con la última fecha (`movimientoTabla`) y la racha (puntos en el teléfono); la liguilla va en llaves con líneas y el campeón al final; los 3 primeros goleadores en podio; confeti al ver al campeón.
- **Ficha del jugador**: carta del estilo de Copa Cantera con su media, los 6 atributos y una gráfica de radar. Usa las mismas cuentas del juego (`js/juego/estadisticas.js`), que se descargan solo al abrir la primera ficha (sin lecturas nuevas).
- **Renta tu cancha** (`?s=renta`, `public-index/renta.js`): horarios de esta semana de la cancha elegida (`ESQUEMA` de `admin/comun/horarios.js`) con los que ya tienen partido publicado tachados y los que ya pasaron en gris. Las rentas apartadas son privadas (solo admin), así que las horas sin partido dicen «pregunta» y abren WhatsApp con el mensaje ya escrito. Sin lecturas nuevas: usa la jornada que ya está cargada.
- **WhatsApp del negocio** (`public-index/contacto.js`): botón verde flotante, pie y Renta. El admin escribe el número en Cuenta → WhatsApp del negocio (app y panel); vive en `publico/contacto` y la web lo guarda en el navegador y lo pide de nuevo cada 6 horas (a lo más 1 lectura). Sin número, no sale nada de WhatsApp.
- **Página de equipo** (`/equipo/{torneoId}/{nombre}`, `public-index/equipo.js`; el hosting reescribe `/equipo/**` a `index.html`): lugar, puntos, racha, plantilla con goles, goleadores, MVP, mayor victoria, partidos de esta semana y todos sus resultados; botón para seguirlo como Mi equipo. Se abre desde la tabla, la hoja del partido, Mi equipo, el buscador y el salón. 0 lecturas (torneos de temporadas pasadas: los mismos que ya se guardan 3 días en el navegador).
- **Comparar jugadores** (`/jugador/{a}/vs/{b}`, `public-index/comparar.js`): desde la ficha, «Comparar con otro jugador»; radar de Copa Cantera de los dos, renglones con barras (gana el mayor; en faltas por partido, el menor) y sus partidos frente a frente. 0 lecturas.
- **Buscador** (lupa de la barra o tecla `/`, `public-index/buscador.js`): jugadores, equipos y torneos con lo que ya está cargado. 0 lecturas.
- **Quiniela** (botón en la portada, `?quiniela`, `public-index/quiniela.js`): L/E/V de los partidos de esta semana de la cancha que se ve, hasta que empiezan; aciertos al terminar y texto para compartir. **Se guarda solo en el navegador** (`localStorage`, 8 semanas): sin cuenta, sin tabla general, 0 lecturas y 0 escrituras.
- **MVP de la afición** (`public-index/votos-mvp.js`): durante 2 horas después de guardar el resultado, el público vota en la hoja del partido (y la portada lo invita). Votos en **Realtime Database** `votos_mvp/{torneoId}/{clave del partido}/{votante}` = `{ j, t }` (no cobra por lectura); el votante es un id al azar del navegador, las reglas no dejan cambiar un voto y exigen `t = now`, y solo cuentan votos a jugadores de ese partido y dentro del tiempo. Sin cuenta, así que no es a prueba de trampas: es para divertirse. Solo se escuchan los votos del partido abierto.
- **Salón de la fama** (`?s=salon`, pestaña «Salón», `public-index/salon.js`): campeones de cada torneo (con subcampeón y campeón goleador), equipos con más títulos y récords (mayor goleada, partido con más goles, más goles de un jugador en un partido, hat-tricks). Usa los torneos inactivos con la misma caché de 3 días que la ficha.
- Pruebas de las seis: `scripts/web-publica.test.mjs`.
- **Historia, actividad y afición** (`public-index/historia-web.js`, tarjetas en `public-index/imagen-tarjeta.js`, pruebas en `scripts/historia-web.test.mjs`). Todo sale de lo que la web ya tiene, sin lecturas nuevas:
  - **Temporadas en el Salón**: al elegir «Temporada 2025», los campeones, récords, hat-tricks y equipos con títulos son solo de ese año, y arriba sale cuántos torneos hubo (`salonDeTemporada`).
  - **Récords**: de jugadores de todos los tiempos, el primero de cada lista de `resumen/lideres` (máximo goleador, más partidos, más campeonatos, más títulos de goleo y más veces MVP). De equipos: más finales jugadas y la mayor racha de victorias. La racha sale solo de los torneos activos, porque los resúmenes no guardan el orden de los partidos.
  - **Página de un torneo** (`/torneo/{id}`, el hosting la reescribe a `index.html`): tabla final, goleadores, campeón y cifras. Se abre desde cada campeón del Salón y desde Actividad. Un torneo activo cuesta 0 lecturas; uno archivado, 1 (la misma lectura suelta de la página de equipo, guardada 24 h).
  - **Actividad** (`/actividad`, pestaña «Actividad»): novedades (campeón nuevo, liguilla en juego, nuevo líder y la racha más larga de cada torneo, 5 a lo más), partidos destacados de los últimos 14 días (goleada, más goles y empate con más goles), hat-tricks recientes y los últimos resultados de todas las canchas.
  - **Tarjetas para compartir** (1080 × 1350): campeón, tabla, goleadores, «Lo mejor de la semana» y Mi quiniela. Se dibujan en un canvas.
  - **Quiniela**: aciertos por temporada e insignias (primera quiniela, semana perfecta, en racha, constante y ojo de halcón), con lo guardado en el navegador.
  - **Comparar equipos**: pestaña «Comparar» en la página de un equipo, contra otro del mismo torneo (lugar, puntos, goles y frente a frente).
  - Solo web pública: no tienen espejo en la app ni en el panel (son para el público).
- **Datos sin lecturas nuevas** (`public-index/cifras-web.js`, pruebas en `scripts/cifras-web.test.mjs`): directorio completo de **Jugadores** de 12 en 12 con orden (goles, partidos, goles por partido con mínimo de 5 partidos, MVP o nombre) y filtro por categoría (año de nacimiento), y líderes de goles por partido; pestaña **Cifras** del torneo (promedio de goles, mejor ataque y defensa por partido, líderes de MVP y disciplina por jugador con faltas, amarillas y rojas); **Previa** de un partido sin jugar (lugar, puntos, racha, goles y frente a frente); **Esta semana** en la portada (goleador de la semana y partido con más goles); récord **contra cada rival** en la página de equipo; equipos del Salón que abren su página, y la hoja **En vivo** con escudos y botón de compartir. Solo web pública: no tienen espejo en la app ni en el panel (son para el público).
- **Pie de página**: dirección, horario de cada día (sale de `ESQUEMA`; marca el de hoy), contacto, mapa (OpenStreetMap, carga solo al llegar al pie) y enlaces.
- **Tema** automático (el del teléfono), oscuro o claro: el botón de la barra los recorre y `js/tema.js` lo aplica antes de pintar.
- **Movimiento**: esqueletos de carga en lugar de la ruedita, transiciones entre secciones, cancha, día y torneo con la View Transitions API (donde existe), números que suben (`v-contar`), botones de compartir que rebotan (`v-rebote`) y entrada escalonada de tarjetas. Todo se apaga con «reducir movimiento».
- PWA con service worker (`public/sw.js`) y caché offline de Firestore.
- **SEO** (`public-index/seo.js`, solo web): título, descripción, canónica y Open Graph cambian con la sección, el torneo, el partido o la ficha abierta. `index.html`, `juego.html` y `privacidad.html` traen canónica, Open Graph/Twitter (imagen `icons/compartir.jpg`, 1200 × 630) y datos estructurados JSON-LD (`SportsActivityLocation` con dirección y `WebSite`; `VideoGame` en el juego). `robots.txt` bloquea `/admin`; `/tv`, `/manual`, `/presentacion` y `404.html` llevan `noindex`. `sitemap.xml` lista las páginas públicas: si agregas una, súmala ahí. Los HTML no llevan `<style>` ni `<script>` en línea (salvo el JSON-LD); cada página tiene su CSS en `public/css/` y el tema guardado se aplica con `js/tema.js`. Lo revisa `scripts/seo.test.mjs`. Verificación de Search Console: `google0699edb109ee356f.html`.

### Copa Cantera (`/juego`, solo web pública)
Juego de fútbol arcade para celular (en horizontal) con los jugadores reales de `resumen/jugadores_0..3`. Sin espejo en la app Android: es para el público, no para administrar. Código en `public/js/juego/`, pruebas en `scripts/juego.test.mjs`.
- **Estadísticas** (`estadisticas.js`): tiro, velocidad, pase, defensa, control y portería (1–99) salen de los registros de cada jugador comparados contra todos (percentiles): goles por partido, partidos y torneos, faltas por partido, MVP, campeonatos, títulos de goleador y edad. Los promedios se suavizan para que 1 partido con 1 gol no supere a un goleador constante.
- **Torneo**: el participante elige 6 (1 portero) y juega 5 partidos de 2 min contra rivales armados con jugadores reales, cada vez de mejor media y con más inteligencia (`DIFICULTAD`: reacción, velocidad, precisión, presión, entradas, reflejos del portero y lectura del juego). El 5.º es contra las **Leyendas**: los 6 de mejor media que no eligió. Empate: gol de oro (45 s) y penales (`penales.js`). Si pierde, termina.
- **Motor** (`motor.js`, `ia.js`, `cancha.js`): cancha indoor de 30 × 48 m con paredes (el balón rebota) y travesaño a 2.1 m, física arcade, pases (el que recibe se queda quieto hasta tener el balón), **pase al hueco** (mantener Pase: el balón va adelante y el compañero corre), **centros** desde la banda que se rematan de **cabeza**, tiros cargados, **vaselina** (joystick hacia atrás al tirar: globo por encima del portero adelantado), entradas y barridas (también de la máquina) con un árbitro que marca fácil, y porteros que se lanzan a los tiros (estirada). **Correr** con energía por jugador (se gasta al correr y se recupera sola; cansado corre menos; la máquina también se cansa).
- **Faltas**: cerca del área rival (< 20 m) son **tiro libre** con barrera de 2 a 4 m que tapa el palo cercano; todos quietos hasta que el que cobra tira o pasa (el participante con los botones; se cobra solo a los 8 s). Dentro del área se cobra en la orilla. **Tarjetas** según la falta (por detrás y barrida es lo más grave); la segunda amarilla es roja: 30 s en la banca (`EXPULSION`) y juegan con uno menos.
- **Dificultad dinámica** (`endurecer` en `estadisticas.js`): si el participante gana por 3 o más, cada gol que mete pone al rival más rápido, preciso y agresivo (con topes). Sale un ícono de fuego junto al nombre del rival.
- **Pantalla** (`dibujo.js`, `partida.js`): vista lateral con perspectiva, jugadores estilo 16 bits gorditos (`sprite.js`: cada cuadro se arma en una cuadrícula de 28 × 32 con contorno automático, se suaviza con Scale2x dos veces y se pinta con suavizado; cabezota de 10 × 9, 8 cuadros de carrera, poses, caras y 5 peinados; de frente y de espaldas en los penales), tribuna con público que brinca en los goles y flashes de cámaras, luces con conos sobre la cancha, publicidad en la pared, pasto con textura y corte a cuadros, postes con volumen y sombra, zoom suave cerca de las áreas, desenfoque del balón rápido, red que se infla, confeti, pedacitos de pasto en barridas y tiros fuertes, balón que gira, tarjetas sobre el jugador, expulsados en la banca, flecha del pase (amarilla al pie, azul al hueco), flecha en la orilla cuando tu jugador sale de la pantalla, barrita de energía y radar. **Repetición** de cada gol en cámara lenta (`repeticion.js`; se salta tocando). **Narrador** (`narrador.js`): frases con los nombres reales como subtítulo y, si se activa en la pausa, en voz (`speechSynthesis`). Joystick y tres botones: pase, tiro y correr (`controles.js`); sonidos sintetizados (`sonido.js`).
- **Más jugadas**: **pared** (1-2: volver a tocar Pase mientras va tu pase y te la regresan de primera al hueco) y **formación** elegible antes de cada partido (2-1-2, 3-1-1, 1-3-1 o 1-2-2; `FORMACIONES` en `cancha.js`; cada rival tiene la suya según su nivel).
- **Penales jugables** (`penalesVista.js`, lógica en `penales.js` → `tirarPenalApuntado`): de frente a la portería en canvas; se apunta a cualquier punto, la potencia sube y baja mientras se mantiene (más potencia, más error) y para atajar se toca hacia dónde se lanza el portero.
- **2 jugadores** (solo en computadora, mismo teclado): el motor acepta dos equipos humanos (`dosJugadores`, `controlado2`…). Jugador 1: WASD + J K L; Jugador 2: flechas + 1 2 3 (o , . -). Equipos parejos con los 12 mejores, 3 minutos, sin puntos.
- **Gráficos automáticos** (`partida.js` → `vaLento`): si el teléfono no da 45 cuadros por segundo se quitan público, textura, luces, viñeta y desenfoque y hay menos partículas. En la pausa: automáticos, altos o ligeros.
- **Música y público** (`sonido.js`): música sintetizada en los menús y ruido del público en el partido que sube cerca de las porterías y grita en los goles. Botón en el inicio y en la pausa.
- **Logros** (`logros.js`) y **vestidor** (`vestidor.js`): 16 medallas y uniformes/balones que se desbloquean con los puntos juntados; todo en el teléfono (localStorage), sin Firestore.
- **Reto del día** (`reto.js`): el mismo partido para todos cada día (los dos equipos salen de la fecha como semilla), con tabla de los 10 mejores del día en `juego_reto`.
- **Práctica** (`practica.js`): la primera vez que alguien toca Jugar se ofrece (opcional) un partido de práctica contra un rival fácil con pasos (moverse, correr, pase, pase al hueco, tiro, vaselina y entrada). Solo se ofrece una vez (`copaCanteraPractica` en el teléfono); no cuenta para nada.
- **Torneo a medias** (`guardado.js`): se guarda en el teléfono al empezar, al ganar cada partido y cada 2 s durante el partido; al abrir el juego se ofrece continuarlo. Si se cerró en el primer minuto del partido, se vuelve a jugar; si fue después (`LIMITE_ABANDONO`), cuenta como derrota con el marcador que llevaba. Vence a los 7 días o si cambió algún jugador del equipo.
- **Compartir** (`compartir.js`): al terminar, imagen 1080 × 1350 con el resultado, los partidos y el equipo, más un texto con el enlace; usa el menú de compartir del teléfono o, si no hay, descarga la imagen y copia el texto.
- **Poderes** (`poderes.js`): cada jugador tiene uno fijo (sale de su id): fuego, chanfle (dobla), rayo (zigzag; electrocuta de 1 a 5 s, al azar, a quien toca, incluido el portero que lo pare, y sigue aunque haya saque), fantasma (casi invisible), cañonazo (tumba al portero), congelador (congela rivales en la línea del tiro y deja congelado de 1 a 5 s, al azar, a quien lo tapa) y balón gigante (el balón se ve 3 veces más grande, tumba a los que toca y es más difícil de parar). Se activa al cargar el tiro al máximo; la máquina también los usa, más en niveles altos. **Poderes defensivos** (`PODERES_DEFENSA`, `poderDefensaDe`; `activarDefensa` y `tickDefensa` en `motor.js`): cada jugador tiene uno fijo (otro hash de su id): guante gigante (portero ×1.5, +0.35 de atajada y más alcance, 6 s), imán (jala el balón suelto o se lo arranca al rival a menos de 7.5 m, 2.5 s), ventarrón (tumba 1.1 s a los rivales a menos de 5.5 m y suelta el balón), lodazal (charco de 3.2 m que frena al 45 %, 6 s) y cámara lenta (rivales al 50 %, 3.5 s; frena el tiro rival en camino). Sin el balón se mantiene Entrada 0.9 s y se suelta; 15 s de espera por equipo. La máquina lo usa cuando el rival trae el balón a menos de 15 m de su portería. Se apagan con el gol. En pantalla: destello y aura del color del poder, estela de partículas, rayo que cae del cielo, onda expansiva, escarcha en las orillas, bloque de hielo y chispas con cuenta regresiva sobre el jugador.
- **Súper poderes** (`superpoderes.js`; `activarSuper` y `tickSuper` en `motor.js`): 10 más, uno fijo por jugador (otro hash de su id): barrida gigante, turbo, tornado, teletransporte, muralla, terremoto, meteoro, bomba de humo, escudo y coloso. Cada equipo tiene una barra 0–100 que se llena sola (~70 s) y más rápido con pases, robos, intercepciones, tiros, atajadas, postes y goles en contra (`CARGA_SUPER`). Llena, el botón **Súper** (estrella; teclas I/V, y en 2 jugadores I y 4/M) activa el del jugador controlado. La máquina los usa cuando le conviene (`convieneSuper`: ataque con su delantero, defensa cerca de su portería). Barras de los dos equipos junto al marcador; aura, burbuja, remolino, copias de velocidad, muro de ladrillos, nube de humo, grietas y meteoro en pantalla.
- **IA y portero** (`ia.js`): el portero se para en la bisectriz del ángulo a los postes, sale a achicar en el mano a mano (y se tira a los pies), corta centros y pases al hueco hacia su área, saca largo al delantero libre, no se tira a tiros que van afuera y regresa a su línea con los globos. La máquina calcula si un rival alcanza a cortar el pase (`margenPase`), no tira con un defensor en la línea, conduce eligiendo entre 9 direcciones (`regate`, con quiebres), se desmarca buscando espacio con línea de pase y posición de tiro (`buscarEspacio`) y los que marcan se meten en la línea del pase.
- **Gráficos**: balón con 12 gajos en 3D que gira de verdad (`PENTAGONOS`, `girarOrientacion` en `dibujo.js`) con brillo y sombra, estela blanca en tiros y pases fuertes, sombras de los reflectores, polvito al correr y la cámara sigue y acerca al que anotó en el festejo.
- **Clima** (`clima.js`): cada partido tiene uno según su semilla (`climaDe`; el mismo en el reto del día y para los dos teléfonos en línea): noche despejada (50 %), lluvia (20 %: el balón rueda más y bota menos, `rodar` 0.75), nieve (15 %: se frena, `rodar` 1.35, y jugadores al 95 %) o atardecer (15 %). Sale en la previa. En pantalla (`PALETAS` en `dibujo.js`): cielo, pasto y tinte de cada clima, gotas con salpicaduras, charcos con reflejo y reflejos de jugadores y balón en el pasto mojado, copos y capa de nieve con manchas, sol y sombras largas en el atardecer.
- **Más del partido**: **mira del tiro** (`metaTiro` en `motor.js`; mientras se carga, `partido.mira` marca el punto de la portería o el globo de la vaselina); **racha de pases** (`RACHA_PASES` = 5 seguidos sin que la toque el rival: +150 `rachaPases`, súper `racha` y narrador; `×N pases` en el marcador desde 3); **últimos 15 s** (`AVISO_FINAL` en `partida.js`: reloj rojo que late, aviso, narrador y público más fuerte); **cámara lenta dramática** (`factorCamaraLenta`: tiro a portería a menos de 9 m en los últimos `FINAL_DRAMATICO` = 10 s o en el gol de oro, el juego va al 35 % con barras de cine); **árbitro** (`arbitro.js`, solo de pantalla: sigue la jugada de lejos y levanta la tarjeta); **festejos** (`festejos.js`: avión, de rodillas, voltereta o bailecito, fijo por jugador); **cámara** elegible en la pausa (normal, cerca o lejos; `copaCanteraCamara`).
- **Resumen del partido** (`resumenPartido.js`): al terminar (torneo, reto, 2 jugadores y el anfitrión en línea) sale el **jugador del partido** (`jugadorDelPartido` con `VALOR_MVP` sobre `partido.registro`, de los dos equipos), las estadísticas de los dos equipos (`estadisticasPartido`: posesión, tiros, a puerta, pases completos, faltas y tarjetas) y el **mapa de tus tiros** (`partido.mapaTiros`: dónde se tiró y si fue gol, atajado, poste, bloqueado o afuera).
- **Gráficos (más)**: techo del estadio con vigas y columnas, reflectores colgados con destello en cruz, estrellas, franjas del pasto con luz de frente, líneas de cal con brillo, sombras suaves (degradado), raspones de las barridas en el pasto, red más fina con techo y laterales, postes redondos y balón con punto de luz.
- **Vista 3D** (por defecto): `dibujo3d.js` tiene la misma interfaz que `crearDibujo` (`partida.js` elige con `nuevoDibujo`). El mundo va en un canvas WebGL debajo con Three.js 0.187 (`tres.js` lo carga de jsDelivr al abrir el juego; `cdn.jsdelivr.net` está en `EXTERNOS` del service worker para jugar sin conexión): cancha con textura dibujada por clima, paredes con publicidad, tribunas con público en instancias que brinca en los goles, techo con reflectores, porterías con red que se infla, muralla del súper, lluvia y nieve en la escena, sombras de verdad con gráficos altos y redondas con ligeros (`estadio3d.js`); jugadores y árbitro articulados hechos con figuras (cabeza grande, los 5 peinados de los sprites, uniforme y guantes), balón con sus 12 gajos que rueda (`modelos3d.js`). Encima, el canvas de siempre en **modo capa** (`crearDibujo(canvas, capa)`) pinta solo efectos y avisos proyectados con la cámara 3D (mira, flecha de pase, nombres, barras, poderes, partículas, radar). Poses, coordenadas y cámara son lógica pura en `vista3d.js` (pruebas en `juego.test.mjs`). En la pausa, **Vista: 3D / clásica (2D)** (`copaCanteraVista`; cambia en vivo). Si no hay WebGL o la librería no carga en 12 s, se juega en la clásica. La **tanda de penales** también va en 3D (`penales3d.js`, mismo estadio con la cámara detrás del tirador; `penalesVista.js` sigue llevando turnos, controles, mira y letreros, y con `tres` le pide el mundo; tocar la pantalla apunta con un rayo de la cámara a la línea de gol). Lanzamiento del portero, vuelo del balón y portería ↔ mundo están en `vista3d.js`. Las imágenes para compartir siguen en 2D. En localhost, `window.copa3d` (partido) y `window.copaPenales3d` (penales) dan la escena, la cámara y el renderizador.
- **Nivel de los jugadores** (`progreso.js`): mientras más veces eligen a un jugador (`juego/elecciones`, que ya se lee al abrir) sube de nivel (1 a 10, `UMBRALES`) y gana +1 por nivel en todas sus estadísticas (tope 99). Sale en su carta con su barra al siguiente nivel.
- **Estadísticas** (pantalla; `historial.js`): de la Copa (goleadores y más elegidos, con lo ya leído) y de tus partidos, guardadas en el teléfono (`copaCanteraHistorial` en localStorage): goleadores, asistencias, faltistas (falta 1, amarilla 1, roja 3), atajadas, robos, súper usados y tus más elegidos, más tu récord. El motor junta todo en `partido.registro` por jugador real. Sin lecturas ni escrituras nuevas en Firestore.
- **Contra un amigo** (`red.js`, `enLinea.js`): cada quien en su teléfono, conexión directa WebRTC (Wi-Fi, hotspot o datos; STUN público de Google, sin servidor propio ni Firestore). El anfitrión crea un código, el amigo lo pega y regresa el suyo. El código corto (`CC2.`, unos 130–170 caracteres) lleva solo usuario y contraseña ICE, huella sha-256, `setup` y candidatos UDP en binario, y el otro lado vuelve a armar el SDP (`sdpACorto`/`cortoASdp`); si el SDP no cabe en ese formato se manda el largo (`CC1.`, SDP comprimido), que también se sigue leyendo. El anfitrión corre el motor (el amigo es el jugador 2) y manda 30 fotos por segundo (`fotoRed`) y los eventos; el invitado ve la cancha girada (`aplicarFoto`, `eventoParaInvitado`, con textos limpios), suaviza entre fotos y manda sus controles. Pausa compartida, revancha y aviso si se corta.
- **Animaciones**: antes de cada partido, las llaves de eliminación directa (Ronda 1, Octavos, Cuartos, Semifinal y Final); antes de la final, «La gran final» con las Leyendas; si la gana, «¡Ganaste la final!» con confeti. El juego entra a pantalla completa con el primer toque (el navegador no deja hacerlo sin un toque; en iPhone Safari no existe: conviene agregarlo a la pantalla de inicio).
- **Puntos** (`puntos.js`): gol 1000, asistencia 400, atajada 200, tiro a puerta 150 (+ extras por potencia y distancia), intercepción 120, robo 100, pases 25 a 125 (adelante, largo, filtrado), y restan falta, pase cortado y gol recibido. Al final del partido: victoria, diferencia de goles, portería en cero, juego limpio y sin perder el balón; todo lo positivo se multiplica por el nivel (×1 a ×2). Campeón: +5000.
- **Datos**: al empezar un torneo suma 1 a `juego/elecciones` por cada jugador elegido (la selección muestra «Elegido N veces» y permite ordenar por más elegidos). Los goles de cada jugador real se juntan en el teléfono y se suman a `juego/goleadores` al terminar el torneo o el reto (una escritura por cada 6 jugadores, hasta 60 goles cada uno; si falla se manda al abrir otra vez; la selección muestra «N en la Copa», se puede ordenar por eso y Mejores 10 tiene la pestaña **Goleadores de la Copa**). Al terminar, si la puntuación entra en las 10 mejores, pide un nombre y la guarda en `juego_puntuaciones` con los marcadores de cada partido y los goles; las reglas revisan que cuadren y que los puntos no pasen de 5,000 por gol + 15,000 por partido (`puntosMaximos`). 3 lecturas al abrir (jugadores, elecciones y goleadores); el top 10 y la tabla del reto solo al verlos, guardados 2 minutos en la pestaña.
- **TV del local**: lámina «Copa Cantera» en el carrusel de espera con el top 5 y los 5 goleadores del juego (se pide cada 2 horas: 5 a 7 lecturas; `copaParaTV` en `tv-pantalla.js`).
- **Juego gacha** (fases 1 a 5; `js/juego/gacha/`, servidor en `gacha-worker/`, pruebas en `scripts/gacha.test.mjs`; diseño en el Excel «SNK All-Star a futbol de 6 - mecanicas»): con el Worker conectado (`API_GACHA` en `gacha/config.js`) el juego abre en una pantalla de entrada con **Torneo actual** (igual que siempre) y **Juego gacha**. Con `API_GACHA` vacío el juego se ve exactamente como antes. Cuenta con **llave de acceso** de 5 letras (sin I ni O) + 5 números, sin correo: crearla, teclearla en otro teléfono (máx. 5 intentos fallidos por hora), copiarla, mostrarla, cambiarla y salir en el teléfono (avisa si hay progreso sin subir). Al crearla se eligen **6 jugadores iniciales** (1 portero) del catálogo (`gacha/catalogo.js`: sale de las estadísticas que el juego ya calcula, sin el bonus de «más elegidos», más ataque, defensa, estamina, estilo, vínculo por generación, kit y talento; se copia en IndexedDB y el gacha no vuelve a leer Firebase). Todos empiezan en categoría C, nivel 1 y 1★. La **Copa del gacha** usa el mismo flujo y motor del torneo (`torneo.gacha` en `juego.js`) con las estadísticas de tu equipo ×categoría y +1 % por nivel (para el motor pasan por una curva que se aplana hacia 99, `curvaMotor`; lo que pasa de 99 se usa en las stats de combate), y al terminar cada partido da XP de cuenta (80 victoria / 40 derrota / +200 campeón), monedas (300 / 100, +50 por gol, ×ronda, +1000 campeón) y XP a cada jugador (60 / 30, +20 por gol), con topes por día (50,000 monedas y 5 niveles de cuenta). **No escribe nada en Firestore** (ni elecciones, ni goles, ni top 10, ni historial) y no toca el torneo guardado. Las reglas puras (categorías, curva de XP de la pestaña Desbloqueos, premios, decidir y validar la sincronización) están en `gacha/reglas.js`, que usan el juego y el Worker. **Guardado** (`gacha/sesion.js`, `gacha/almacen.js`): todo en IndexedDB; a la nube se sube el documento completo una vez al día, al ganar la Copa y con «Guardar en la nube», nunca más de 1 vez cada 2 h; conflicto entre teléfonos por `version` (pregunta con cuál quedarse). Las pantallas del gacha (`gacha/pantallas.js` y lo que arrastra, ~530 KB de 1.35 MB del juego) se descargan aparte: al tocar «Juego gacha», al volver a él tras recargar o en un rato libre después de arrancar (`cargarGacha` en `juego.js`), así el torneo normal arranca sin esperarlas. Para probar en localhost sin Cloudflare: `node gacha-worker/servidor-local.mjs` (o `gacha-local` en `.claude/launch.json`) y abrir `/juego.html?gacha=http://localhost:8787` (`?gacha=no` lo apaga y `?gacha=nube` vuelve al Worker publicado).
  - **Fase 2, combate** (`gacha/combate.js`, reglas puras; el motor lo aplica en la sección «Juego gacha» de `motor.js` solo si el partido se crea con `gacha`, que pasa `jugarPartido` cuando `torneo.gacha`; sin eso el partido es idéntico al de siempre, hay prueba de eso). **Energía** del equipo: empieza en 3 (`energiaInicial` de la cuenta), +1 cada 4 s, tope 10; se ve junto al marcador (la del rival chiquita). **3 botones de jugada** arriba de los de siempre (o teclas 1, 2, 3) con costo 1, 2 y 3: cada jugador trae las 3 de su estilo y las que no sirven en ese momento (con o sin balón) se cambian por las de siempre (con balón: Pase seguro, Arranque, Tiro potente; sin balón: Presión, Barrida limpia, Robo seguro); los botones cambian solos y se apagan sin energía, silenciado o lejos del balón. Las jugadas reusan pases, tiros, barridas y robos del motor (pases sin error, tiros más fuertes, barrida limpia sin falta). **Furia** de cada jugador (reemplaza la barra de súper del equipo): +1.6 por segundo y +9 por punto de jugada; llena, el botón Súper usa el súper de ese jugador. **Estados** (duraciones del Excel): aturdido 1.5 s, congelado 2 s, mareo 2 s (se le va chueco), parálisis 2 s, lentitud −30 % 3 s, silencio 3 s (sin jugadas ni súper), escudo (aguanta 1 entrada o efecto), inmunidad 3 s, invencible 2 s, más acelerado y atento (portero); entran por precisión contra resistencia. **Stats de combate** (`statsCombate`): ataque, defensa, estamina (gasta menos al correr), crítico (5 % base: tiro más fuerte y efectos ×1.5), precisión y resistencia. La máquina tiene su propia energía y usa sus jugadas cuando le convienen. Desde la fase 3 los estados, el crítico, la precisión de efectos, la jugada 3 y la energía por acción se abren por nivel de cuenta (un estado cerrado se vuelve «Derribo»).
  - **Fase 3, progreso** (`gacha/progreso.js`): candados por nivel de cuenta (`DESBLOQUEOS`; el menú y cada sección muestran candado y «Se desbloquea en nivel X»). **Fragmentos** (nivel 2) al ganar en la Copa, en el reto diario, sobres y tiendas; con 10 de uno que no tienes lo reclutas. **Estrellas** (nivel 3; 10/20/40/80/120/160 fragmentos) suben el nivel máximo (20 a 100, el menor entre estrellas y categoría). **Entrenar** (100 + 40·nivel monedas por nivel). **Ascenso** C→SSS (nivel 4; tabla `ASCENSOS`, 1 por día). La **categoría base** de cada jugador la pone el administrador (C, B, A, S, SR, SSR o UR; sin base = C): base C a SSR llega hasta UR con artefacto y solo base UR llega a SP, SS y SSS (artefacto nivel 10, 15 y 20; `topeDeBase`, el Worker lo revisa con las bases del catálogo). **Fragmentos globales** (`fragmentosGlobales`): se pasan a cualquier jugador de base C a SSR (no UR ni MVP); salen de las tiendas general, torre, arena y mercado. **Habilidades** 1–10 (nivel 5; libros y monedas). **Potencial** de 7 puertas (nivel 15; ver abajo). **Química** del equipo: bono de formación (4), 3+ del mismo estilo (6) y vínculo por generación (7). **Reto diario** (nivel 8): un partido al día contra el equipo de un jugador estrella; 10 fragmentos de él si ganas, 3 si pierdes.
  - **Fase 4, economía** (`gacha/economia.js`, pantallas en `gacha/secciones.js`): monedas y diamantes (las misiones diarias dan diamantes; solo se gastan en sobres). **Sobres** abiertos en el Worker (normal / épico 12 % / leyenda 1.5 %, leyenda segura cada 60 cartas, el de 10 trae 1 épico; cada carta da 5/10/20 fragmentos de un jugador según la media del catálogo). **Tiendas** con límites y reinicios (general diaria, torre semanal, evento por evento, mercado misterioso cada 8 h); arena, club y guerra quedan para la fase 5 y la de diamantes con dinero real no está disponible. **Taller**: equipo (nivel 8) y artefactos (nivel 25; hasta nivel 20, cada nivel pide monedas y cada vez más **diamantes de artefacto**, `costoArtefacto`; salen de las tiendas de torre, eventos, guerra y mercado). **Botín exclusivo** (nivel 20, desde SR) y su despertar (nivel 30, desde SSR). **Almas** (nivel 18): ver «Almas de leyenda» abajo. **Torre** (nivel 12; piso a piso, 10 por día, premios de medallas, monedas, material y almas). **Misiones diarias** (nivel 2) y **eventos** semanales con fichas (nivel 14). Todo pasa al partido en `equipoPartido` (química + equipamiento) y lo vuelve a revisar el Worker al subir.
  - **Fase 5, con otros usuarios** (`gacha/social.js` reglas puras, `gacha/socialPantallas.js` pantallas): **perfiles públicos** (cada `/sync` guarda nombre, nivel, alineaciones A y B, formación, poder, puesto de arena de la semana y club; sin llave ni recursos) y **resumen diario** con un Cron Trigger del Worker (06:15 UTC) en páginas de 600; el teléfono baja los que falten (máx. 3 días, reintenta cada 2 h) y los guarda en IndexedDB. **Ranking** del gacha (nivel 5) por poder o puesto de arena. **Arena** (15): escalera semanal de **100 puestos** (usuarios por poder y rivales de práctica; empiezas en el 101 y se reinicia cada lunes), retas hasta 10 lugares arriba, partido de **4 contra 4 simulado solo**, si ganas cambias de puesto con el rival; 5 al día y puntos de arena. **Ayuda de amigos** (9): un jugador prestado al día entra por tu jugador de campo más débil. **Clubes** (20) en el Worker (código de 6 letras para unirse, hasta 20), **jefe de club** (24; vida semanal, 1 golpe al día, bono al derrotarlo) y **guerra de clubes** (32; emparejados por semana, 3 combates al día en partido doble, tokens de guerra). **Partido doble de 12** (28): equipo A contra A y B contra B. **Duelo 1 vs 1** (3): tanda de penales mano a mano, 3 al día. **Competencias simuladas entre gamers** (`gacha/competencias.js` reglas puras, `gacha/competenciasPantallas.js`, pruebas en `scripts/gacha-competencias.test.mjs`): **Liga de gamers** (16; liga semanal de 8 con poder parecido, todos contra todos con `calendarioLiga`, una jornada por día con `jornadasAbiertas`, tu partido con `simularTurnos` y los de los demás con `partidoRapido` por poder; tabla con `tablaLiga`, monedas al final por lugar), **Copa de gamers** (17; eliminatoria diaria de 16 con llave, penales si empatan, `jugarRondaCopa` simula el resto si quedas fuera) y **Rey de la cancha** (19; racha contra rivales cada vez más fuertes, `REY.fuerza(n)`, 3 intentos al día). Se guardan en `progreso.liga`, `progreso.copaGamers` y `progreso.rey`; dan puntos de arena (su tope se suma a `TOPES_SOCIALES.puntosArena` con `TOPE_PUNTOS_COMPETENCIAS`) y monedas. **Guerra de recursos** (21, con club; `gacha/guerraRecursos.js` reglas puras, `gacha/guerraRecursosPantallas.js`, rutas `/guerra-recursos*` del Worker, pruebas en `scripts/gacha-guerra.test.mjs`): todos los clubes contra todos en un mapa de 100 posiciones por zonas (`ZONAS`); cada hora (`liquidar`) cada posición suma su producción a `clubes[id].acum` para todos los miembros y cada uno cobra lo suyo (`cobrar`, con `TOPE_COBRO_DIA` y botín); lo cobrado se manda como regalo del buzón (así el `/sync` lo deja pasar). Cada usuario manda su alineación A y B; el poder lo calcula el Worker con su perfil público y el catálogo (`poderEquipo`) y en un ataque gana el más fuerte (`atacar`; empate: el que defiende; libres con guarnición `poderGuarnicion`), 6 ataques al día y escudo de 20 min. **Estadísticas de guerra** (`STATS_GUERRA`: asalto, muralla, botín, logística y fortaleza, con insignias) que solo cuentan en esta guerra. Temporada semanal (`guerraVigente`): el mapa se vacía y `premiarTemporada` manda `PREMIO_TEMPORADA` a cada miembro de los 3 mejores clubes. El mapa vive en `meta('guerraRecursos')` con `version` y se escribe con `guardarMetaSi` (`operarGuerra` reintenta si otro ataque lo cambió). En local, `/_guerra` del servidor local pone clubes de ejemplo. Mejoras de la tanda 1: en la guerra, tienda de insignias (`TIENDA_GUERRA`, `comprarGuerra`), `reforzar` (tu equipo entra a una posición de tu club sin gastar ataques), aviso de posiciones perdidas (`quitadasRecientes`) e insignias por la primera conquista de cada zona; en competencias, `pronostico`, rival de la semana de la liga (`rivalSemanaLiga`, `premioJornadaLiga`, puntos dobles incluidos en `TOPE_PUNTOS_COMPETENCIAS`), comodín del rey y equipo A/B en la copa; resumen de goles con minuto (`goleadores` de `turnos.js`). Ayudas puras en `gacha/ayudas.js` (pruebas en `scripts/gacha-ayudas.test.mjs`): historial de sobres y favoritos (solo en `localStorage` del teléfono), filtros de Equipo, `subirAlMaximo`, `vistaPoder`, comparar, `recomendarFormacion`, `autoAcomodar`, `sugerenciasQuimica`, `fusionarTodas`, `equiparMejores`, `comprarLoQueAlcanza` y récords (`progreso.records`). Racha de ingreso (`RACHA_INGRESO` en `reglas.js`, `rachaIngreso` en `regalos.js`): el 7.º regalo diario seguido da un premio y `validarSync` lo deja pasar con `progreso.rachasIngreso` (nunca más rachas que regalos diarios ÷ 7). La Copa del gacha se guarda en `localStorage` después de cada partido para reanudarla (`alAvance`/`reanudar` de `empezarCopaGacha`). Tiendas de arena, club y guerra semanales. El Worker revisa topes por día de puntos de arena, monedas de club, tokens y el puesto de arena (escalera válida y sin subir más de 10 por combate), y pone el club desde su tabla.
  - **Juego por turnos y modo historia**: **regalo de inicio** de 10,000 diamantes y 100,000 monedas, una sola vez (`REGALO_INICIO` en `reglas.js`, el Worker lo deja pasar una vez). **Partido por turnos en la cancha completa** (`gacha/turnos.js` reglas puras, `gacha/vistaTurnos.js` lo dibuja en `#p-partido` con el mismo `nuevoDibujo` de `partida.js` (3D o clásica), el mismo HUD y los mismos botones, y la cámara fija de cancha completa `dibujo.completa(true)` (`camaraCompleta` en `vista3d.js`); un partido del motor solo para dibujar recibe las posiciones de turnos.js; `jugarPartido` lo usa solo en los partidos únicos del gacha (historia, torre y reto: `torneo.gacha.unico`); la **Copa del gacha** se juega igual que el torneo, con `motor.js` y sin las reglas gacha del motor (`gacha: null`)): toda la cancha en una pantalla, tu equipo en tu mitad y el rival en la suya. El que tiene el balón elige pase (tocando a un compañero; hasta 3 por posesión, cada uno +8 % al tiro y el pase largo se puede cortar), tiro, jugada de 1/2/3 (energía) o súper (furia llena; el poder MVP si es MVP); el que defiende elige **presión** (más pases cortados), **bloque** (más balonazos) o **portero** (ataja más). 7 posesiones por equipo; si empatan, prórroga por rondas. **AUTO** y velocidad x1 a x10. (El balón por turnos del motor, `TURNOS` y `tickTurnos`, queda en el código pero el gacha ya no lo usa; la vista sí usa las medidas de `CANCHA_MITAD`.) **Nivel de cuenta 1–150** (`XP_CUENTA` y `CURVA_CUENTA` en `reglas.js`): del 1 al 40 la tabla de desbloqueos de siempre; del 41 cada paso es ×1.3 hasta 49,500 y luego +660 por nivel (con ~10,800 XP al día: nivel 110 en ~365 días y 150 en ~730); tope de 50 niveles de cuenta por día (`LIMITES_DIA.nivelesCuenta`, lo revisa también el Worker). **Portero gigante** de los jefes de la historia: `s.tamano = 2` en el portero (`PORTERO_GIGANTE` en `turnos.js`: +10 % de atajar, tope 93 %; `dibujo.js` y `vista3d.js` lo dibujan al doble). **Simular ×3 / ×15** en niveles ganados (`simularVarias` en `historiaPantallas.js`, `simulados(fn)` en `pantallas.js`): `simularTurnos` por partido, 1 de energía cada uno y los premios de `alPartido` más el premio repetido. **Energía de juego** (`gacha/energia.js`, se guarda en `progreso.energiaJuego = { valor, t, compradas, dia, hoy }`): 30 máximo, 1 cada 20 min; historia gasta 1 y la Copa 3 al empezar (la Copa da ×3 de premios: `premiosPartido({ multiplicador })`, por eso `LIMITES_DIA.monedas` y `TOPE_MONEDAS_DIA` son 150,000). Se compra +10 por 100 diamantes hasta 99, máximo 50 por día (`COMPRAS_DIA`); `validarSync` llama a `motivoEnergiaSync` (no más que lo recuperado + lo comprado, compras ≤ 5 por día del periodo, reloj sin ir atrás) y cuenta los diamantes de las compras. **Canchas** (`CANCHAS` en `cancha.js`): azul (7 vs 7 en `CANCHA_NORMAL`, pasto azul, formación `FORMACIONES_7['2-2-2']`; el séptimo es el mejor de la banca, `septimoJugador` en `pantallas.js`, o un refuerzo; el rival suma un refuerzo), verde (la de siempre) y roja (`CANCHA_MITAD`, pasto rojo). Se elige en la previa (`pintarCanchas`/`equiposCancha` en `juego.js`, guardada en `copaGachaCancha`) y pasa a `iniciarPartida`, `iniciarPartidoTurnos` y la simulación (`cancha`, `pasto`); `dibujo.pasto(colores)` cambia el pasto en 2D y 3D. **Simular resultado** (`simulacion.js`, botón `#btn-simular-partido` en la previa, solo gacha): juega el partido entero sin dibujarlo (`simularTiempoReal` con `motor.js` en autopiloto para la Copa, `simularPenales` si empatan; `simularTurnos` para historia, torre y reto) y a 1 s llama a `cerrarPartido`. **Estrellas de color** (`progreso.js`: `ESTRELLAS_MAX` 28, `COSTO_ESTRELLA`, `bonoEstrellas`, `estrellasHtml`): después de las 7 normales, 7 amarillas (+1 % c/u), 7 rojas (+2 %) y 7 doradas (+3 %) a las estadísticas en `jugadorParaPartido`; se guardan en el mismo `estrellas` (1–28) y `validarSync` acepta hasta 28. **Poder**: `poderJugador` es (media × factor × estrellas)², así un equipo nuevo ronda 25,000 y uno al tope millones (el perfil público lo acota a 1e9). **Poder de la historia**: `poderHistoria(n)` de 20,000 a 10 millones (nivel 100) y `ventajaPoder(tuyo, rival)` multiplica la potencia de los tiros en `turnos.js` (`ventaja`): con la mitad de poder casi no se gana. **Balonazos**: un tiro rápido quita aguante según la resistencia (`danoBalonazo`); en 0, lesionado el resto del partido, y en la cuenta 2 h con la mitad de aguante (`lesionar`, `curarLesion` en `economia.js`). **Modo historia** (`gacha/historia.js` reglas, `gacha/historiaPantallas.js` pantalla): 100 niveles en 10 capítulos, jefe cada 10, estrellas y 15 niveles nuevos al día (el Worker lo revisa). **Lo visual** (`gacha/visual.js`, arte propio): iconos SVG de diamante, moneda y energía, píldoras de recursos, números que suben, monedas que vuelan al contador y apertura de sobres con cartas que se voltean. **Sistema de diseño** (`css/juego-sistema.css`: tokens `--cc-*`, rarezas `--rar-*` y componentes compartidos de todo `/juego`, el torneo de siempre incluido; ver BEST_PRACTICES §5). **Barra superior global** (`gacha/barra.js`): el home y cada sección muestran el mismo chip de cuenta (avatar, nivel y XP) y las mismas píldoras de energía, monedas y diamantes; tocar la energía en cualquier sección ofrece comprar. **Cabeceras de sección** (`hero()` y `filaJugador()` en `secciones.js`, estilos `.cc-hero`/`.cc-modo-info`/`.cc-fila`): Torre, Reto, Evento, Historia, Arena, Duelo, Doble, Amigos y Club abren con la misma tarjeta de color (tono por modo) y sus listas usan las mismas filas con busto. **Perfil y ajustes** (`#p-gacha-perfil`): los ajustes del menú de pausa (sonido, voz, música, gráficos, cámara y vista) también fuera del partido; `textosAjustes()` y `AJUSTES` en `juego.js` atienden los dos juegos de botones (`btn-*` y `btn-ajuste-*`). **Sobre ×100** (`SOBRES.cien` en `economia.js`: 100 cartas por 2,800 diamantes, el precio por carta del de 10; `sortearSobre` asegura 1 épico en cada 10 cartas y `agruparCartas` junta las cartas por jugador para la apertura): el Worker lo acepta con el mismo `POST /sobre/abrir`, pero hay que publicarlo con `wrangler deploy` antes que el hosting. **Subasta del evento MVP** (`gacha/subasta.js` reglas puras, `gacha/subastaPantallas.js` pantalla; Worker `POST /sobre/evento`, `GET /subasta` y `repartirSubastas`, migración 0007): mientras corre un evento MVP, el home muestra un recuadro del evento encima de «Jugar la Copa» (busto del MVP, cuenta regresiva y tu lugar) que abre la sección `subasta`: sobres MVP de 1 carta (100 diamantes) y de 10 (1,000) que dan cartas normales más fragmentos del MVP (se junta en 150 a 180 cartas; el objetivo exacto lo sortea el Worker por cuenta), la barra de fragmentos, el premio que te tocaría ahora, lo que falta para el mínimo de tu lugar, la tabla de premios por lugar y el top 50 de quien abre más. Al terminar, cada lugar recibe su premio en el buzón (1.º el MVP completo + 5,000 diamantes con mínimo 180 cartas; 2.º–3.º 75 % con 150; 4.º–10.º 50 % con 100; 11.º–50.º 25 % con 50; el resto 10 % con 10); sin el mínimo de su lugar, el del mejor lugar cuyo mínimo cumple. Sobres y Evento tienen un acceso a la subasta mientras corre. **Ranking de jugadores más poderosos** (`rankingJugadores` en `social.js`, pestaña en `pintarRanking` de `socialPantallas.js`): cada titular (alineación A y B) de cada perfil público cuenta aparte con `poderJugador` y la media del catálogo, así el mismo jugador sale una vez por usuario; no cambia el Worker ni el perfil público. **Recargar la página** (`js/juego/recargar.js`): `ir()` guarda la pantalla en `sessionStorage` (`copaPantalla`: pantalla, si era del gacha y la sección abierta) y al arrancar `destinoAlRecargar` decide a dónde volver; un partido a medias vuelve al menú de su modo y los menús del torneo que necesitan los jugadores esperan a `cargar()`. Los diamantes de la barra salen con `verDiamantes` (`barra.js`): desbloqueados o con saldo. **Avatares por defecto** a 120×200 con proporciones de cuerpo completo, 6 peinados, 3 poses y botas blancas o negras (todo sacado del id). En localhost, `window.copaGacha` deja a mano `sesion`, `secciones` y `social` para revisar pantallas desde la consola (no existe en producción). **Home tipo juego** (`#p-gacha-menu` en `juego.html`, estilos `.gh-*`): barra con avatar, nivel y recursos, columna de accesos redondos, escenario con los 6 titulares sobre plataformas del color de su categoría, tarjetas grandes a la derecha y dock abajo; en vertical se apila. **Avatares** (`gacha/avatar.js` y `gacha/avatar3d.js`): sin arte propio, cada avatar es una imagen del mismo modelo 3D del partido (`modelos3d.js`), sacada con un dibujador WebGL fuera de pantalla y guardada en memoria; piel, pelo y peinado salen del id (`rasgos3d`), igual que en la cancha 3D (`coloresJugador`). Mientras carga Three.js, o sin WebGL, se usa el muñequito SVG por defecto (piel, peinado y pelo sacados del id; el portero con otro uniforme). Para poner el arte de un jugador, agrega `id: '/img/jugadores/<id>.webp'` en `AVATARES` (PNG o WebP transparente, cuerpo completo, vertical 3:5).
  - **Equipo y Formación** (`pintarEquipo` y `pintarFormacion` en `secciones.js`, reglas puras en `gacha/formacion.js` con pruebas en `scripts/gacha-formacion.test.mjs`): **Equipo** en 4 columnas (20 / 25 / 25 / 30 %): tus jugadores con avatar del más poderoso al más débil (`ordenarPorPoder`), la ficha del elegido, el menú de mejoras (`MENU_MEJORAS`: nivel, estrellas, categoría, habilidades, potencial, botín y almas, con punto rojo si ya se puede) y los botones de la mejora elegida; la antigua sección `jugador` ahora abre Equipo con ese jugador. **Formación** (en el dock): la cancha con los 6 titulares según la formación (`lugaresFormacion`, `papelesFormacion`), los chips de formación (`LISTA_FORMACIONES`, guarda `formacion`) y la banca por poder; arrastrar (pointer events con un fantasma del avatar) o tocar dos jugadores llama a `cambiarJugadores`, que mete al de la banca en el lugar del titular, cambia de lugar a dos titulares y cuida que nadie quede también en la segunda alineación. Al entrar a Equipo se elige el más poderoso y la mejora «Nivel»; `pintar()` guarda y devuelve el `scrollTop` de cada `[data-scroll]` cuando no cambia la sección, así elegir otra mejora no regresa arriba. **Repintar sin parpadeos** (`js/juego/reactivo.js`, pruebas en `scripts/reactivo.test.mjs`, guía en `.claude/skills/pantallas-reactivas/`): al repintar la misma sección, `pintar()` usa `morfar` en vez de `innerHTML` y solo cambia textos, atributos y nodos distintos, así no se reinician las animaciones; un elemento con `data-clave` distinta (la ficha por jugador, los botones por jugador y mejora) se cambia entero para que sí se vea su entrada. `crearReactivo` (estado que repinta solo en el siguiente cuadro con `vista`/`efecto`) lo usa la pantalla de elegir el equipo inicial (`pintarElegir`), y `morfar` también el dock y las tarjetas del home, el recuadro de la subasta y las listas y chips del torneo de siempre (elegidos, canchas, formaciones). En Formación los titulares se acomodan por filas (`lugaresFormacion`: cada fila a su altura, repartida a lo ancho) y el fantasma del arrastre tiene su propio tamaño.
  - **Almas de leyenda** (`gacha/almas.js` reglas puras, pruebas en `scripts/gacha-almas.test.mjs`; pantallas `pintarAlmas`, `dialogoAlma` y el bloque `almas` de `mejorasDe` en `secciones.js`): 50 almas con nombre de leyendas del fútbol (`LISTA`, solo el nombre en texto, sin fotos ni marcas), cada una con sus efectos (stats, crítico, combate, aguante). Se guardan en `u.almas = { [id]: { [estrellas]: { mejora, copias } } }`: una por id y estrellas, las copias sirven para **fusionar** (2 iguales → una de +1★, de 1★ a 7★; `FACTOR_ESTRELLAS`) o **convertir** en fragmentos (`FRAGMENTOS_CONVERTIR`). **Mejora** 1–100 con fragmentos de alma y monedas (`costoMejoraAlma`; al 100 los efectos se duplican). **4 espacios por jugador** (`ESPACIOS_ALMA`; `j.almas` guarda claves `id:estrellas`; un alma en un solo jugador y sin repetir leyenda en el mismo, `motivoEquipar`): en Equipo se ven como medallones redondos (nivel, estrellas y nombre; «+» con punto rojo si hay una libre) y al tocar uno sale un cuadro con Subir, Fusionar, Quitar y la lista para cambiarla. **Tienda** con diamantes (`PRECIOS_ALMA`: al azar ★1 1,500, elegida ★1 2,500, fragmentos) y **evento de almas** semanal (`eventoAlmas`, desde el lunes 5 de enero de 2026; 2 leyendas destacadas: ★5 por 10,000, máximo 4, y ★1 por 1,000, máximo 30; un 7★ sale en unos 100,000 diamantes). `migrarAlmasViejas` (en `normalizarUsuario`) cambia cada alma vieja por 100 fragmentos; `motivoAlmasSync` lo revisa en `validarSync` (forma, estrellas, mejora, copias, espacios y límites del evento).
  - **Avatares 3D de caricatura** (`js/juego/personaje3d.js`, dibujo en `gacha/avatar3d.js`): un solo modelo base low-poly `public/modelos/futbolista.glb` (~310 KB, generado con Blender por `herramientas/modelos/futbolista.py`; el hosting lo manda con brotli en ~28 KB. No lo comprimas con meshopt: con brotli pesaría más, ~36 KB, y además hay que decodificarlo) con esqueleto, morphs de cara (mandíbula, mentón, mejillas, nariz, orejas, ojos) y cuerpo (delgado, robusto, hombros) y variantes de peinado, cejas y accesorios. `crearFutbolista(base, config)` clona con `SkeletonUtils` (comparte geometría), prende el peinado/cejas, aplica morphs, comparte materiales por color (caché) y pone número y escudo como calcomanía; `configDesdeId(id)` da a cada jugador siempre la misma cara. En los partidos del gacha (`partido.gacha`: Copa, historia, torre, reto, evento, arena, duelo y sus penales) juegan estos mismos futbolistas: `crearModelosFutbolista` tiene la interfaz de `modelos3d.crearModelos` (`jugador`, `posar`, `vestir`) y pasa cada articulación del muñeco anterior al hueso equivalente (pose de referencia: la relajada); `dibujo3d.js` y `penales3d.js` lo usan si la base ya cargó (`baseLista()`), si no, el muñeco de siempre. Cada jugador comparte un solo esqueleto entre sus mallas (13 futbolistas ≈ 2.5 ms por cuadro). Las imágenes (figura y busto) se dibujan una vez y se guardan en caché por jugador, uniforme, dorsal y apariencia. **Avatar de la cuenta** (`gacha/apariencia.js`, sin Three.js): en Perfil y ajustes → Avatar el usuario elige piel, pelo, peinado, cejas, ojos, nariz, cuerpo, estatura, botas y accesorios; se guarda en `usuario.apariencia` (solo lo elegido; lo demás sale de `configDesdeId(uid)`), `validarSync` la limpia con `limpiarApariencia` y `perfilPublico` la publica, así `bustoCuenta(uid, apariencia)` la dibuja en la barra, rankings, arena y club. `scripts/apariencia.test.mjs` revisa que las opciones coincidan con las del modelo. Perfil y ajustes usa la misma pantalla dividida que las secciones (`.cc-dividido`) con pestañas Avatar, Récords, Cuenta y Ajustes.
  - **Equipamiento y artefactos por jugador** (`economia.js`): `jugadores[id].equipamiento` (uniforme, espinilleras, tacos) y `jugadores[id].artefactos`, de 0 a 100, solo suben las stats de ese jugador (`bonosEquipamiento`); se mejoran desde el menú del Equipo (`MENU_MEJORAS`: `equipamiento`, `artefactos`). Los ascensos piden artefacto del mismo jugador (5/25/50/75/100). `migrarEquipoPorJugador` (en `normalizarUsuario` y en `validarSync` del Worker) copia a cada jugador lo que la cuenta tenía antes (equipo ×10, artefacto ×5) y el Worker rechaza subir los campos viejos de cuenta.
  - **Teléfono acostado chico** (`@media (orientation: landscape) and (max-height: 500px)` en `css/juego.css`): home con los 6 en dos filas de 3, «Hoy te falta» en una campana flotante abajo a la derecha, fin de partido en dos columnas con botones fijos y guerra de recursos con el mapa fijo en la mitad izquierda y pestañas de ícono a la derecha (Posición, Producción y cobro, Estadísticas, Clubes, Registro).
  - **Nivel 100 a 200 con diamantes** (`progreso.js`: `nivelTopeTotal`, `costoNivelDiamante` = 500 × 1.035^(n−100), `bonoNivelAlto` que crece cada nivel y entra en `factorStats`; `motivoNivelDiamante`/`subirNivelDiamante`): solo con el nivel normal al tope de 100.
  - **Potencial de 7 puertas** (`progreso.js`: `puntosPuerta(n, cat)` = `BASE_PUERTA` (980) × 1.2^(n−1) × `FACTOR_RANGO` de la categoría, de 1 en C a 7.75 en SSS; `usarPotencial`, `bonoPuntosPotencial` hasta +20 % más lo de cada puerta): se llena con **esencias de potencial** (`materialPotencial`) de la torre (`esenciaPiso`) y su tienda, ya no con monedas; las puertas 6 y 7 piden nivel de cuenta 40; tope de 420 esencias por día en `TOPES_RECURSOS_DIA` (lo que da la torre al máximo). Mínimo un mes por jugador: un C pide unas 12,700 esencias para las 7 (30 días con el tope, ~38 jugando la torre) y un SSS unas 98,000 (~8 a 10 meses); la prueba en `gacha.test.mjs` lo revisa. Los jugadores de mayor categoría también pagan más por entrenar y habilidades (`costoEntrenar`, `costoHabilidad` con `factorRango`). Estos cambios tocan `validarSync`: publica el Worker antes que el hosting.
  - **Lo visual del gacha** (`gacha/visual.js` en pantalla, reglas puras en `gacha/efectos.js` con pruebas en `scripts/gacha-visual.test.mjs`): apertura de sobres que se **rasga deslizando** (o tocando), con el sobre de su tipo brillando del color de la mejor carta (`mejorRareza`), cartas con el busto del jugador, temblor y destello según la rareza (`temblorDe`), **revelación a pantalla completa** de leyendas y MVP (silueta y luego el jugador), **Saltar** que se detiene en ellas (`esEspecial`), **resumen** del ×10 y ×100 ordenado por rareza (`ordenarResumen`, `conteoRarezas`) y fragmentos que vuelan al contador. **Marcos** por categoría (`marcoDe`: bronce, plata, oro, rubí, prisma), **partículas** desde SR (`particulasDe`), **holográfico** desde SSR (`tieneHolo`; se mueve con el puntero o la inclinación, `activarMovimiento` pone `--px`/`--py`), fondo por **posición** según el estilo (`posicionDe`), carta de la ficha que **se voltea** (atrás poder y estadísticas), estrellas que se llenan y explosión de luz al mejorar (`estallido`). Home con estadio de noche (público, reflectores, paralaje), el jugador de más poder con aura y corona (`mejorPorPoder`), brillo en la barra de nivel y explosión al subir, anillo de la cuenta regresiva del evento MVP (`cuentaAtras`) y punto rojo que late. **Transiciones** entre pantallas (`direccionPantalla` en `ir` de `juego.js`) y entre secciones (`direccionSeccion`). Tiendas con cintas «Mejor valor» y «Tu favorito» (`etiquetasTienda`), barra de probabilidades (`segmentosProbabilidad`), medidor de la garantía en 10 casillas (`medidorGarantia`) y **cofre** donde caen los premios al comprar o cobrar misiones (`cofre`). Partidos: pantalla **VS** antes de los partidos sueltos (`introVs`), potencia flotante en los tiros por turnos (`tonoPotencia`), estrellas que caen al ganar un partido suelto (`estrellasDe` de `historia.js`), titulares festejando con **confeti del uniforme** (`coloresConfeti`). Pantalla de carga con tips al abrir el gacha (`pantallaCarga`, `TIPS`), filas esqueleto mientras cargan listas (`esqueletoFilas`) y vibración ligera al tocar en teléfonos (`activarToques`, usa `vibrar` de `sonido.js`, que no vibra con el sonido apagado). Todo respeta «reducir movimiento».
  - **Administrador del juego** (`/juego/admin/`, rutas `/admin/*` en `gacha-worker/src/admin.js`): usuario `yatant` y contraseña guardada solo como huella PBKDF2 en el secreto `ADMIN_HASH` de Cloudflare. Estado general, buscar y ver cuentas, bloquear o borrar cuentas, borrar clubes, armar el resumen diario y registro de lo que se hizo. **Catálogo en Cloudflare**: el administrador sube los jugadores (todos o solo los nuevos) y el gacha los baja del Worker, ya no de Firebase. **Eventos MVP** (`gacha/mvp.js`): un jugador existente en versión SP, SS o SSS (nivel máximo 90/100/110, +2/3/4 % de estadísticas por nivel, entrenar ×3/5/8, 40/80/150 fragmentos para reclutarlo, furia más rápida) con 1 a 3 de los **30 poderes MVP** (10 por categoría, de menos a más rotos: de Chispa y Sprint MVP a Infinito y Dios del fútbol; cada poder son bloques de efectos que `poderMvp` en `motor.js` interpreta). Sus fragmentos son cada vez más difíciles y caros: en los sobres SP 40 %, SS 25 % y SSS 12 % de las leyendas; en la tienda del evento cuestan ×1/×2/×4, dan 10/8/5 y cada compra sube el precio 50 %. **Regalos** (`gacha/regalos.js`): en Jugadores el administrador manda recursos con un mensaje al buzón; el teléfono lo ve al abrir el gacha, lo cobra una vez y el Worker deja pasar exactamente eso en el `/sync` (tabla `regalos`, migración 0006). **Regalo del día**: el primer ingreso después de las 12:00 a. m. da 10,000 monedas y 3,000 diamantes (`REGALO_DIARIO`; el Worker lo cuenta con `progreso.regalosDiarios`). Detalles en `gacha-worker/README.md`.
- En localhost, `/juego.html?duracion=15` acorta los partidos para probar el flujo completo y `window.copaDepuracion` da el estado del juego en la consola (p. ej. para llenar la barra del súper).

### Punto de venta (POS)
- **Puntos de venta dinámicos** (Tienda → Puntos, admin): cada punto tiene su **propio stock** y su **caja**; los productos y precios se comparten. El cajero elige el punto al abrir su turno, las compras eligen a qué punto entran y en Inventario hay **traspasos** entre puntos. El stock de antes quedó en el punto **Principal**.
- **Pedido sugerido** (Tienda → Compras, app y web): cuánto comprar de cada producto para cubrir N días según lo vendido el mes pasado y este, más el stock mínimo; crea la compra ya llena. 2 lecturas. Ver [POS.md](POS.md#pedido-sugerido).
- **Catálogo de categorías**: al dar de alta un producto se elige la categoría de una lista; si no existe se escribe y queda guardada como disponible.
- **Caja** en la app y en el panel web (cajero y admin), también **sin conexión** (ver «Sin conexión» abajo). Se cobra dentro de un **turno** y al cerrarlo se hace el **corte de caja**: el cajero cuenta el efectivo y la app le dice si cuadra con el fondo + ventas en efectivo. El admin ve los cortes en Tienda → Cortes, con faltantes y sobrantes en total y **por cajero** (`domain/CortesCajeros.kt` ↔ `tienda/cortes-calc.js`).
- **Ticket impreso** (Caja → Impresora, app y web): impresora térmica ESC/POS de 80 o 58 mm; la app imprime por Bluetooth y la web con la impresora del sistema (USB). Imprimir al cobrar, prueba y reimprimir el último. Ver [`POS.md`](POS.md#ticket-impreso).
- **Cortesías** (Caja → Cortesía): lo que sale sin cobrarse (p. ej. lo que toma el jefe) con el **PIN de un admin**. Baja del inventario, no descuadra el corte, va a la bitácora y Estadísticas muestra su costo y quién autorizó. Cada admin crea su PIN en Cuenta. Ver [`POS.md`](POS.md#cortesías).
- **Gastos y sueldos** (Tienda → Gastos, admin): renta, servicios, compras, sueldos por persona; las salidas de efectivo de la caja se restan en el corte. Estadísticas muestra la ganancia real (ventas − costo − gastos).
- **Tienda** (admin): estadísticas, ventas, catálogo e inventario en la app y en `/admin/tienda`.
- Importes en centavos, resúmenes diarios y mensuales precalculados. Detalles en [`POS.md`](POS.md).

### Cobros, rentas y resultados (app)
- **Cuotas de equipos** (cajero y admin): cada torneo tiene inscripción y arbitraje por partido; la app calcula lo que debe cada equipo a partir de los partidos jugados y permite cobrar, mandar adeudos por WhatsApp y enviar el recibo.
- **Rentas de cancha** por hora con fecha exacta: avisa y no deja apartar si choca con un partido de liga u otra renta; anticipo y resto como cobros. La Jornada también avisa si un partido cae encima de una renta, y el autogenerador se salta esos horarios.
- **Ocupación** (Cobros → Ocupación, solo admin, app y web): horas usadas de cada cancha (liga, rentas y pádel) contra las de su horario, por día de la semana, e ingresos de rentas y pádel por hora rentada. Ver [COBROS.md](COBROS.md#ocupación-de-canchas-solo-admin).
- **Pádel** (Cobros → Pádel, solo admin, app y web): rentas de 1 hora en las canchas Negra y Azul con nombre y teléfono; horario de lunes a domingo y precio en `padel_config/general`, apartados en un documento por mes (`padel_apartados/2026-11`). Se **cobran** como las rentas (anticipo y resto, recibo, corte de caja y Resultados). Ver [COBROS.md](COBROS.md#rentas-de-pádel-solo-admin).
- Lo cobrado en efectivo con turno abierto **entra al corte de caja**.
- **Tablero** (Tienda → Tablero, admin, app y web): el mes de un vistazo: ingresos y utilidad, contra el mes anterior al mismo día, proyección al cierre, lo de hoy, ingresos por fuente y productos que más ganancia dejan. Ver [COBROS.md](COBROS.md#tablero-del-dueño).
- **Estado de resultados** (Tienda → Resultados, admin, app y web): tienda + cuotas + rentas + pádel + escuelita − costo − gastos.
- **Elegibilidad**: un jugador no puede estar en dos equipos del torneo ni entrar después de la fecha límite de refuerzos, salvo que el admin lo autorice.
- **Suspensión por roja** (`domain/Suspensiones.kt` / `partidos/suspensiones.js`): el expulsado no puede jugar el siguiente partido de su equipo en el torneo; el marcador no deja marcarlo presente salvo que el admin lo autorice. Ver [COBROS.md](COBROS.md#suspensión-por-tarjeta-roja).
- **Bitácora** (Cuenta → Bitácora, admin): cancelaciones, mermas y ajustes, cortesías, cambios de usuarios y cuotas, autorizaciones. Detalles en [`COBROS.md`](COBROS.md).

### Sin conexión (app y panel web)
- Firestore guarda las escrituras en el dispositivo (caché persistente en web y Android) y las sube solas al volver internet.
- **Caja y cobros** no se quedan esperando al servidor: si no confirma en 4 s, la venta, cortesía, salida, cobro o apertura de turno queda «guardada sin conexión; se subirá sola». Si al subirse la rechaza (p. ej. por reglas), sale un aviso en rojo. App: `withTimeoutOrNull` en `PosRepository`/`CobrosRepository`; web: `conConfirmacion` en `admin/comun/conexion.js`.
- **Aviso fijo** «Sin conexión…» mientras no hay red: en la app abajo de cada sección (`AvisoSinConexion` con `data/Conexion.kt`, que escucha `ConnectivityManager`), en el panel arriba (`.sin-conexion`, eventos `online`/`offline` del navegador).
- **Marcador:** guardar el resultado es una transacción y necesita internet. Sin conexión el resultado se queda en el marcador («Esperando conexión…») y se guarda solo en cuanto regresa la red (`MatchViewModel.dejarPendiente` ↔ `dejarPendiente` en `partidos/marcador.js`). No hay que cerrar el marcador mientras tanto.
- Pruebas: `scripts/conexion.test.mjs` ↔ `ConexionTest.kt`.

### Escuelita (app, solo admin)
- Alumnos, cuota mensual, día límite y estado de pago (pagado / pendiente / vencido).
- Compartir lista de pendientes por WhatsApp y enviar el recibo de cada pago. Detalles en [`ESCUELA.md`](ESCUELA.md).

### Usuarios
- El primer usuario que entra se vuelve administrador; luego el admin da de alta a los demás en **Cuenta → Usuarios**.

### Manual de usuario (`/manual`)
- El usuario entra con su cuenta de la app y ve el manual de su rol (administrador, árbitro o cajero), que cubre la app Android y la web. Sin cuenta, o con `/manual?publico`, se ve la guía para jugadores y público.
- Cada bloque de `public/manual.html` lleva `data-roles="admin arbitro cajero publico"`; `public/js/manual.js` muestra solo los del rol y arma el índice. Se puede imprimir o guardar en PDF.
- Cada sección trae una **pantalla simulada** en HTML dentro de un marco de teléfono (`css/manual-pantallas.css`, `js/manual-pantallas.js`). La barra inferior cambia según el rol, y el marcador y la caja se pueden probar. Son ilustraciones: no leen ni escriben en Firebase.
- Ocultar secciones no es seguridad: el manual no contiene datos privados.
- **Si cambias una pantalla de la app, actualiza su sección del manual.**

---

## Estructura del repositorio

```
cantera/
├── README.md                 ← este archivo
├── BEST_PRACTICES.md         ← convenciones y buenas prácticas
├── POS.md                    ← punto de venta: colecciones, resúmenes, reglas
├── ESCUELA.md                ← escuelita: colecciones y cobranza
├── COBROS.md                 ← cuotas de equipos, rentas, resultados, elegibilidad y bitácora
├── firebase.json             ← hosting, reglas, índices y emuladores
├── .firebaserc               ← proyecto por defecto: cantera-indoor
├── firestore.rules           ← permisos por rol
├── firestore.indexes.json    ← índices y exclusiones de índices
├── .github/workflows/        ← CI: pruebas en cada PR (pruebas.yml)
├── pruebas-reglas/           ← pruebas de las reglas contra el emulador
│   ├── package.json
│   └── reglas.test.mjs
├── scripts/                  ← mantenimiento: recalcular resúmenes del POS desde las ventas
├── gacha-worker/             ← Worker de Cloudflare + D1 del juego gacha de la Copa Cantera (ver su README)
├── public/                   ← sitio de Firebase Hosting
│   ├── index.html            ← web pública
│   ├── tv.html               ← pantalla de TV
│   ├── juego.html            ← Copa Cantera, juego de fútbol (js/juego/, css/juego.css)
│   ├── pos/index.html        ← POS web (admin)
│   ├── manual.html           ← manual de usuario por rol (js/manual.js)
│   ├── sw.js                 ← service worker (PWA)
│   ├── manifest.webmanifest
│   ├── css/cantera.css
│   ├── icons/
│   └── js/
│       ├── firebase-config.js   ← configuración web de Firebase
│       ├── public-app.js        ← app Vue de la web pública
│       ├── tv.js                ← app Vue de la TV
│       ├── public-index/        ← canchas, estadísticas, utilidades, imagen de resultado, lógica de la TV
│       ├── juego/               ← Copa Cantera: estadísticas, puntos, motor, IA, dibujo y pantallas
│       └── pos/                 ← app, datos y resúmenes del POS
└── CanteraAndroid/           ← app admin (ver su README)
    └── app/src/
        ├── main/java/com/blacklabs/cantera/admin/
        │   ├── data/         ← modelos y repositorios de Firestore
        │   ├── domain/       ← lógica pura (liguilla, jornada, estadísticas…)
        │   └── ui/           ← pantallas Compose + ViewModels por sección
        └── test/             ← pruebas unitarias de dominio y datos
```

---

## Roles y permisos

Los roles viven en `usuarios/{uid}` (`rol` y `activo`). Las reglas están en [`firestore.rules`](firestore.rules).

| Acción | Público | Árbitro | Cajero | Admin |
|---|:-:|:-:|:-:|:-:|
| Ver torneos, jornadas, marcador, `resumen/jugadores_0..3` | ✅ | ✅ | ✅ | ✅ |
| Ver fichas de `jugadores` | — | ✅ | — | ✅ |
| Llevar el marcador y finalizar partidos | — | ✅ | — | ✅ |
| Crear/editar torneos y jornada | — | — | — | ✅ |
| Cobrar en caja | — | — | ✅ | ✅ |
| Estadísticas, catálogo, inventario, cancelar ventas | — | — | — | ✅ |
| Escuelita | — | — | — | ✅ |
| Cobrar cuotas y rentas, apartar rentas | — | — | ✅ (con turno abierto) | ✅ |
| Cancelar cobros, cuotas del torneo, estado de resultados | — | — | — | ✅ |
| Rentas de pádel (horario, precio, apartar y liberar) | — | — | — | ✅ |
| Puntos de venta, traspasos y catálogo de categorías (el cajero solo elige su punto al abrir turno) | — | — | — | ✅ |
| Leer la bitácora (todos escriben a su nombre) | — | — | — | ✅ |
| Dar de alta usuarios | — | — | — | ✅ |

Detalles importantes:
- El admin no puede quitarse su propio rol ni desactivarse (siempre queda al menos uno).
- Nadie borra ventas; solo se cancelan.
- La caja solo puede **bajar** stock, y cada venta debe ir en el mismo batch que sus dos resúmenes.
- Cualquier colección no listada está cerrada.

---

## Modelo de datos (Firestore)

| Colección / documento | Contenido | Lectura |
|---|---|---|
| `torneos/{id}` | Equipos, plantillas, partidos (`games`, cada uno con `mvp` opcional: `nombre`, `equipo`, `jugadorId`) y liguilla en un documento. Los partidos van **compactos** (`public-index/partidos-compactos.js` ↔ `domain/PartidosCompactos.kt`): quien está en la plantilla con el mismo nombre va en `j` de su lado como `"jugadorId:goles:faltas:rojas"` (sin los ceros del final) y el MVP como su `jugadorId`; el nombre sale de la plantilla del mismo documento (0 lecturas más). Los demás siguen completos en `jugadores`. Se lee con `expandir…` y se guarda con `compactar…`; al cambiar plantillas se usa `recompactar`. Un partido típico pesa ~0.45 KB (antes ~1.1 KB): caben ~2,000 | Pública |
| `jornadas_semanales/{semana[_cancha]}` | Partidos programados de la semana | Pública |
| `en_vivo/{partido\|mini6\|f7}` (**Realtime Database**) | Marcador en vivo | Pública |
| `versiones/{torneos\|jornadas}` (**Realtime Database**) | Hora del servidor del último guardado de torneos o jornadas. La suben el panel (`avisarCambio` en `liga.js`) y la app (`Versiones.kt`) después de cada guardado; la web pública y la TV la escuchan y, si no cambió desde su última descarga, usan la copia local de Firestore (`public-index/versiones.js`) | Pública (escribe el personal con sesión) |
| `jugadores/{id}` | Nombre, año de nacimiento, estadísticas acumuladas (incluye `mvp`) y `prefijos` de búsqueda (el nombre sin acentos desde el inicio de cada palabra, de 3 a 30 letras) | Pública por ficha (`get`); consultas de máximo 5 sin sesión; la lista completa, admin y árbitro |
| `resumen/lideres` | Top 10 de cada categoría (`listas`), el resumen de esos jugadores (`jugadores`) y la referencia de la carta de Copa (`copa`, ≤101 valores por métrica). Se actualiza al cerrar partidos o liguillas y al editar o unificar; el panel lo rehace al abrir Jugadores y la app en su revisión semanal (`jugadores-web.js` ↔ `JugadoresWeb.kt`) | Pública |
| `resumen/jugadores_0..3` | Todos los jugadores repartidos en 4 documentos por la primera letra del id (`public-index/partes-jugadores.js` ↔ `PartesJugadores.kt`; las reglas calculan la misma parte). Caben ~18,000; el contador de Jugadores avisa al 80 % | Pública |
| `juego/elecciones` | Copa Cantera: veces que se eligió a cada jugador (`veces.{jugadorId}`) y el último equipo (`ultimos`); solo se suma 1 a jugadores que existen | Pública (cualquiera suma 1, sin sesión) |
| `juego/goleadores` | Copa Cantera: goles en el juego de cada jugador real (`goles.{jugadorId}`) y los que anotaron en la última escritura (`ultimos`); de 1 a 60 por jugador y escritura, solo a jugadores que existen | Pública (cualquiera suma, sin sesión) |
| `juego_reto/{id}` | Copa Cantera: reto del día (`nombre`, `puntos`, `goles`, `marcador`, `dia` AAAAMMDD en UTC, `fecha`); solo se crean, del día de hoy y con tope de puntos | Pública (se crean sin sesión; borra el admin) |
| `juego_puntuaciones/{id}` | Copa Cantera: top 10 (`nombre`, `puntos`, `ganados`, `campeon`, `equipo`, `marcadores`, `goles`, `fecha`); solo se crean, con topes por goles y partidos | Pública (se crean sin sesión; borra el admin) |
| `usuarios/{uid}` | `email`, `nombre`, `rol`, `activo` | El propio usuario, admin |
| `sistema/config` | Marca de que ya existe el primer admin | Pública |
| `sistema/app` | Versión publicada de la app Android: `ultima` y `minima` (versionCode), `nombre`, `enlace` https o vacío, `actualizado`, `actualizadoPor` | Usuarios activos (escribe el admin) |
| `publico/patrocinadores` | Patrocinadores de la TV y la web: `lista` (`id`, `nombre`, `imagenUrl` https, `enlace`, `descripcion` hasta 90 letras para la transmisión, `activo`), máximo 20 | Pública (escribe el admin) |
| `publico/contacto` | WhatsApp del negocio para la web: `whatsapp` (10 dígitos o vacío), `actualizado`, `actualizadoPor` | Pública (escribe el admin) |
| `pos_productos`, `pos_ventas`, `pos_resumen_diario`, `pos_resumen_mensual`, `pos_movimientos`, `pos_turnos`, `pos_gastos`, `pos_personal` | Punto de venta ([POS.md](POS.md)); cada producto lleva su stock por punto en `existencias.{puntoId}` | Admin (el cajero lee el catálogo, sus ventas y sus turnos) |
| `pos_puntos/{id}`, `pos_config/categorias` | Puntos de venta (`nombre`, `activo`) y catálogo de categorías (`lista`) ([POS.md](POS.md#puntos-de-venta)) | Puntos: admin y cajero (escribe el admin). Categorías: admin |
| `escuela_alumnos`, `escuela_pagos`, `escuela_config` | Escuelita ([ESCUELA.md](ESCUELA.md)) | Admin |
| `cobros`, `rentas`, `rentas_config` | Cuotas de equipos y rentas ([COBROS.md](COBROS.md)) | Admin y cajero |
| `padel_config/general`, `padel_apartados/{AAAA-MM}` | Pádel: horario y precio; apartados del mes en un documento ([COBROS.md](COBROS.md#rentas-de-pádel-solo-admin)) | Admin |
| `bitacora` | Acciones sensibles: quién, qué y cuándo ([COBROS.md](COBROS.md)) | Admin |

Decisiones de diseño:
- **Documentos agregados** (torneo completo, `resumen/jugadores_0..3`, pagos por mes, resúmenes POS) para que cada pantalla cueste pocas lecturas.
- **Dinero en centavos** (enteros).
- **Lógica duplicada a propósito** entre Kotlin y JS donde web y app calculan lo mismo (canchas, resúmenes POS, estadísticas). Si cambias una, cambia la otra.

---

## Requisitos

| Herramienta | Versión | Para |
|---|---|---|
| [Firebase CLI](https://firebase.google.com/docs/cli) | reciente | emuladores y despliegue |
| Node.js | 18+ | Firebase CLI y pruebas de reglas |
| Java (JDK) | 21+ | emulador de Firestore |
| Android Studio | reciente (AGP 9.4, Kotlin 2.4) | app Android, minSdk 26 |

```bash
npm install -g firebase-tools
firebase login
```

---

## Puesta en marcha local

### Web (con emuladores, sin tocar la base real)

```bash
firebase emulators:start --only auth,firestore,hosting --project cantera-indoor
```

| Servicio | Puerto |
|---|---|
| Hosting | http://localhost:5050 |
| Firestore | 8080 |
| Auth | 9099 |
| Realtime Database | 9000 |

En el panel, agrega `?emulador` a la URL (`http://localhost:5050/admin/?emulador`, o `?emulador=8180` si el Firestore del emulador usa otro puerto) para que use los emuladores. La web pública y la TV siempre leen la base real (solo lectura).

Con `?emulador` Firestore guarda su copia solo en memoria, para no mezclarla con la de la base real (en localhost comparten el mismo caché del navegador). Si en localhost ves «Sin acceso» con una cuenta que en producción sí entra, es un caché viejo de antes de ese cambio: DevTools → Application → Storage → *Clear site data* y vuelve a entrar.

### App Android

1. Abre `CanteraAndroid/` en Android Studio.
2. Ejecuta la configuración `app` en un teléfono, tablet o emulador.
3. Entra con una cuenta de administrador.

Sin `google-services.json`, la app usa la configuración de `data/FirebaseConfig.kt`. Más en [`CanteraAndroid/README.md`](CanteraAndroid/README.md).

```bash
cd CanteraAndroid
./gradlew :app:assembleDebug     # APK de depuración
./gradlew :app:installDebug      # instalar en el dispositivo conectado
```

---

## Pruebas

### Reglas de Firestore

```bash
cd pruebas-reglas
npm install      # solo la primera vez
npm test         # levanta el emulador y corre reglas.test.mjs
```

Cubre los roles admin, árbitro y cajero, el POS y la escuelita (`reglas.test.mjs`) y el marcador en vivo de Realtime Database (`realtime.test.mjs`). **Córrelas antes de cada `firebase deploy --only firestore:rules` o `--only database`.**

### Unitarias (Android)

```bash
cd CanteraAndroid
./gradlew :app:testDebugUnitTest
```

Incluye liguilla, generador de jornada, estadísticas de torneo y del POS, resúmenes, cobranza de la escuelita, canchas, horarios, tamaño de torneo y renombrado de equipos. También las **pruebas de UI** de cobrar y del corte de caja (`ui/caja/CajaUiTest.kt`), que corren con Robolectric sin emulador.

### Recalculo de resúmenes del POS

```bash
cd scripts
npm install
npm test
```

### CI

`.github/workflows/pruebas.yml` corre las pruebas de reglas, del recalculo y de Android en cada Pull Request y en cada push a `main`.

---

## Despliegue

```bash
# Solo la web: arma dist/ (minificado y versionado) y lo publica
npm install            # la primera vez (esbuild)
npm run desplegar:web

# Solo reglas (después de npm test en pruebas-reglas)
firebase deploy --only firestore:rules

# Reglas de Realtime Database (marcador en vivo)
firebase deploy --only database

# Índices
firebase deploy --only firestore:indexes

# Todo
firebase deploy
```

Sitio por defecto: `https://cantera-indoor.web.app`.

**Construcción y caché** (`herramientas/construir-web.mjs`, pruebas en `scripts/construir-web.test.mjs`): `npm run desplegar:web` copia `public/` a `dist/`, minifica JS y CSS con esbuild (−40 % sin comprimir, −29 % con brotli) y pone `js/`, `css/` y `fonts/` también en `/v/<hash>/` (el hash sale de su contenido). Los HTML y el service worker apuntan ahí, y `/v/**` se sirve con caché de un año (`immutable`): el navegador ya no vuelve a preguntar por cada archivo en cada visita, y al publicar algo nuevo descarga todo una sola vez. HTML, manifest, `sw.js` y las rutas de siempre (`/js/…`, `/css/…`, que se quedan para pestañas abiertas) siguen con `no-cache`; `/modelos/**` lleva 30 días (sube el `?v=` de `URL_MODELO` si cambias el modelo). En local nada cambia: se sirve `public/` tal cual. Para revisar lo construido: `npm run construir` y `web-construida` en `.claude/launch.json` (puerto 5082). `firebase deploy --only hosting` sin construir sigue funcionando, pero sin minificar ni caché larga. El panel, al cambiar de página, recarga completo si se publicó otra versión mientras estaba abierto (`carpetaVersion` en `admin/comun/marco.js`). Si cambias la lista de archivos esenciales del service worker, sube `VERSION` en `public/sw.js`.

**App Android:** sube `versionCode`/`versionName` en `CanteraAndroid/app/build.gradle.kts` y genera el APK/AAB firmado desde Android Studio (*Build → Generate Signed Bundle / APK*). El keystore **no** va en el repo: respáldalo aparte.

**Aviso y actualización obligatoria** (`domain/VersionApp.kt` ↔ `admin/cuenta/version-app.js`): cuando el APK nuevo ya se pueda descargar, el admin lo publica en Cuenta → Versión de la app (app o panel). Los teléfonos con un `versionCode` menor ven un aviso o, si se marca **Obligatoria**, una pantalla que no deja seguir (`ui/Actualizacion.kt`). La obligatoria tapa la app al abrirla o al volver a ella, nunca a media captura, y espera a que se cierre el marcador o la transmisión. Sin internet vale la última que leyó el teléfono. Solo funciona desde la 1.2.0 (`versionCode` 3): las anteriores no revisan nada y hay que actualizarlas a mano. Publica antes las reglas (`firebase deploy --only firestore:rules`).

---

## Flujo de trabajo con Git

Repositorio privado: https://github.com/yatant/cantera-indoor

```bash
git checkout main && git pull
git checkout -b nombre-del-cambio
# ... cambios + pruebas ...
git add <archivos>
git commit -m "Qué cambia y por qué"
git push -u origin nombre-del-cambio
```

Luego abre un Pull Request hacia `main`. Convenciones en [`BEST_PRACTICES.md`](BEST_PRACTICES.md).

**Nunca subas:** `google-services.json`, keystores (`*.jks`, `*.keystore`), `.env`, logs de emuladores. Ya están en `.gitignore`.

---

## Costos de Firestore

- Consulta lecturas, escrituras y almacenamiento en **Firebase Console → Firestore → Uso**, o con más detalle en **Google Cloud → Monitoring → Metrics Explorer**.
- Configura una **alerta de presupuesto** en Google Cloud Billing.
- La app ya está pensada para gastar poco: web con 1 lectura para todos los jugadores, estadísticas POS desde resúmenes (1 lectura por día/mes), pagos de la escuelita en 1 documento por mes.
- La app y la web solo escuchan torneos **activos y en liguilla**; los inactivos los pide solo el panel o la app con "Mostrar inactivos". **La web pública nunca descarga torneos archivados**: usa resúmenes que se guardan al cerrar la final (`public-index/resumenes-torneo.js` ↔ `domain/ResumenesTorneo.kt`):
  - `resumen/salon`: una entrada por torneo con campeón (campeón, subcampeón, goleadores, equipos, récords y hat-tricks, ~0.65 KB). Salón de la fama y buscador = **1 lectura**, haya 10 o 1,000 torneos. Caben ~1,400 torneos antes del aviso (900 KB) y se dejan de agregar al llegar a 1,000 KB; «Recalcular resúmenes» deja los más recientes.
  - `historial_jugadores/{id}`: por torneo cerrado, el equipo, si fue campeón o goleador y cada partido. Ficha = 1 lectura; comparar = 1 por jugador.
  - La página de un equipo o un resultado de un torneo archivado lee solo ese torneo (1 lectura).
  - Los resúmenes se reutilizan 1 día desde la copia del navegador (0 lecturas). **Torneos → Recalcular resúmenes** (panel y app, admin) los rehace desde los torneos: hazlo una vez tras actualizar y si algo quedó mal (1 lectura por torneo).
- **«Mostrar inactivos»** descarga solo los torneos inactivos de la cancha elegida (`status == inactivo` y `cancha == id`). Los de fútbol rápido más viejos no traían `cancha`: la primera vez que un teléfono o navegador pide los de fútbol rápido lee todos los inactivos y les pone `cancha: "rapido"` (una vez por torneo, sin cambiar nada más); guardar o archivar un torneo también la escribe.
- La app y el panel leen la lista de jugadores de `resumen/jugadores_0..3` (1 lectura por parte) y sus buscadores filtran en memoria. La web pública ya no la descarga: Jugadores lee solo `resumen/lideres` (1 lectura, se guarda 5 min), una ficha lee `jugadores/{id}` (1 lectura) y buscar un jugador (con Enter) cuesta como máximo 5 lecturas; la TV lee solo las fichas de sus goleadores. El documento único de antes (`resumen/jugadores`) ya no se escribe: el panel lo reparte en las partes la primera vez que las encuentra vacías y la revisión semanal de la app las rehace desde la colección; la colección completa solo se lee para revisar el resumen una vez por semana (marca `actualizado`, compartida entre teléfonos). Antes de leerla, una transacción «toma» la revisión: si dos teléfonos abren Jugadores a la vez, solo uno descarga la colección.
- Renombrar o unificar jugadores y archivar un torneo eligen los torneos activos de la escucha ya abierta (si el servidor la confirmó), sin volver a consultarlos; las transacciones releen solo los que cambian.
- **Recargar no vuelve a cobrar.** La web pública y la TV no abren la escucha de torneos y jornada si `versiones/{clave}` (Realtime Database) es la misma que cuando descargaron por última vez: muestran la copia local de Firestore (0 lecturas), recarguen 1 o 100 veces y aunque pasen días. Si cambió, abren la escucha (si cambia con ella abierta, la reabren) y guardan la versión con el primer dato del servidor. Por si un guardado no subió la versión (p. ej. una app vieja), la copia se refresca a las 24 h (`MAX_COPIA_MS`); si la versión no contesta en 3 s o falla, se escucha Firestore como antes. Todo guardado nuevo de torneos o jornadas debe llamar `avisarCambio` / `Versiones.subir`.
- El marcador en vivo está en **Realtime Database**: no cobra por lectura sino por datos descargados (10 GB/mes gratis; un cambio pesa unos KB). Su límite gratuito son **100 conexiones simultáneas**; la web cierra la suya cuando la pestaña queda oculta. La app además junta los cambios seguidos en una sola escritura.
- Las reglas de Realtime Database van en `database.rules.json` y se despliegan con `firebase deploy --only database`. **No uses el "modo de prueba" de la consola**: sus reglas vencen a los 30 días y la base queda bloqueada.
- **Archivar torneo** (con campeón) lo pasa a inactivo, le quita campos que ya no sirven y borra jornadas de hace más de 8 semanas sin partidos de torneos activos. Para eso solo consulta las jornadas publicadas por última vez hace más de 8 semanas (`ultimaActualizacion`), no toda la colección.
- El límite gratuito es de 50,000 lecturas al día: revisa **Firestore → Uso** después de un día con partidos.
- **Escuchas de la web pública** (`public-index/escuchas.js`): una sola por conjunto de datos (torneos, jornada, jugadores); con la pestaña oculta más de 2 min se cierran y al volver se reabren (si vuelve antes de 30 min, Firestore solo cobra lo que cambió). Las semanas pasadas se leen una vez, sin escucha, y si el navegador ya la descargó después de que terminó sale de su copia local (0 lecturas).
- **Medir lecturas del panel y la app por módulo:** abre el panel con `?medir` y escribe `lecturasPanel()` en la consola (cuenta por sección: tienda, cobros, jornada…; `admin/comun/lecturas.js` envuelve `onSnapshot`, `getDoc` y `getDocs`, así que los `datos.js` los importan de ahí). En la app, `adb logcat -s Lecturas` muestra cada respuesta y el acumulado por repositorio (`data/MedidorLecturas.kt`; cada escucha llama a `MedidorLecturas.contar`). Misma regla de conteo en los dos lados (`lecturas-calc.js` ↔ `domain/Lecturas.kt`); es una cota superior: si una escucha se reabre antes de 30 min, Firestore solo cobra lo que cambió.
- **Historiales por páginas con cursor** (`admin/comun/paginas.js` ↔ `domain/Paginas.kt`): la bitácora escucha en vivo solo las 100 más recientes y «Cargar más» pide las 100 anteriores una vez con `startAfter` (antes el panel volvía a escuchar 200, 300… y leía todo otra vez).
- La app comparte **una sola escucha de torneos activos** entre la barra, Torneos, Jornada, Cobros y Partidos (`CanteraRepository.torneos()` con `shareIn`), igual que el catálogo de la tienda.
- **Medir lecturas por visita:** abre la web con `?medir` y escribe `lecturasCantera()` en la consola: cuenta los documentos que llegan del servidor por sección (aprox.). Hoy una visita nueva cuesta ~6 (uno por torneo activo + jornada + jugadores).
- Los mapas grandes que nunca se consultan (`torneos.games/equipos/configLiguilla/…`, `jornadas_semanales.partidos`, `resumen.jugadores`) están fuera de los índices (`firestore.indexes.json → fieldOverrides`): las escrituras son más baratas y rápidas. Despliega con `firebase deploy --only firestore:indexes`.

---

## Documentación relacionada

- [`CanteraAndroid/README.md`](CanteraAndroid/README.md): app Android, pantallas, dónde editar cada cosa.
- [`POS.md`](POS.md): punto de venta.
- [`ESCUELA.md`](ESCUELA.md): escuelita.
- [`COBROS.md`](COBROS.md): cuotas de equipos, rentas, estado de resultados, elegibilidad y bitácora.
- [`BEST_PRACTICES.md`](BEST_PRACTICES.md): convenciones de código, datos, seguridad y despliegue.
