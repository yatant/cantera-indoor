# Cantera Admin · Android

App nativa del panel de administración de Cantera Indoor. Usa los mismos datos de Firebase que la web pública (`public/`). La administración se hace solo desde esta app.

**Stack:** Kotlin 2.4 · Jetpack Compose (BOM 2026.09) · Material 3 + Material 3 Adaptive · Firebase (Auth, Firestore) · AGP 9.4 · minSdk 26, compileSdk 37.

## Abrir y ejecutar

1. Abre la carpeta `CanteraAndroid` en Android Studio.
2. Ejecuta la configuración `app` en un teléfono, tablet o emulador.
3. Entra con tu cuenta de administrador de Firebase.

Desde la terminal:

```bash
./gradlew :app:assembleDebug   # APK en app/build/outputs/apk/debug/
./gradlew :app:installDebug    # instala en el dispositivo conectado
./gradlew :app:testDebugUnitTest   # pruebas: id de semana, liguilla y estadísticas al cerrar
```

## Teléfono y tablet

| Pantalla | Teléfono | Tablet / plegable |
|---|---|---|
| Navegación | Barra inferior (4 secciones + "Más" con el resto) | Riel lateral con todas |
| Inicio | Indicadores de 2 en 2 y todo en una columna | Indicadores en una fila; partidos a la izquierda, pendientes y accesos a la derecha |
| Torneos | Lista → editor | Lista y editor lado a lado; editor en 2 columnas |
| Jornada | Pestañas por día | Tablero con todos los días + panel de equipos |
| Marcador | Pestañas Local / Visitante | Ambos equipos lado a lado |

## Dónde editar cada cosa

```
app/src/main/java/com/blacklabs/cantera/admin/
├── data/
│   ├── FirebaseConfig.kt      ← claves de Firebase
│   ├── Horarios.kt            ← días, horarios de la cancha, id de semana
│   ├── Models.kt              ← modelos y lectura/escritura del formato de Firestore
│   ├── CanteraRepository.kt   ← lecturas/escrituras de Firebase de la liga
│   ├── Pos.kt                 ← productos, ventas y lo que suma cada venta a los resúmenes
│   └── PosRepository.kt       ← catálogo y registro de ventas del punto de venta
├── domain/
│   ├── Liguilla.kt            ← iniciar liguilla / avanzar ronda
│   ├── TablaPosiciones.kt     ← tabla (espejo de stats-engine.js), siembra de la liguilla
│   ├── EstadisticasTorneo.kt  ← torneos, campeonatos y campeón goleador al cerrar la final
│   └── JornadaGenerator.kt    ← autogenerador de la jornada
└── ui/
    ├── theme/                 ← colores (Color.kt), tipografía y formas
    ├── components/Common.kt   ← piezas reutilizables (chips, diálogos, pestañas…)
    ├── AdminApp.kt            ← secciones del menú (enum Seccion)
    ├── login/                 ← inicio de sesión (con contraseña o huella: data/AccesoHuella.kt)
    ├── inicio/                ← Inicio: resumen del día según el rol (cálculos en domain/Inicio.kt)
    ├── torneos/               ← lista y editor de torneos, plantillas, liguilla
    ├── jornada/               ← programación semanal
    ├── partidos/              ← partidos del día y marcador en vivo (TV)
    ├── caja/                  ← caja del punto de venta (cobrar); ver POS.md en la raíz
    ├── tienda/                ← sección Tienda: caja, estadísticas, ventas, catálogo, inventario por punto y puntos de venta
    ├── escuela/               ← escuelita: alumnos y pagos mensuales (ver ESCUELA.md en la raíz)
    ├── cobros/                ← cuotas de equipos, rentas e historial de cobros (ver COBROS.md en la raíz)
    └── jugadores/             ← colección de jugadores, buscador y alta con año de nacimiento
```

Cada pantalla tiene su `ViewModel` (estado + acciones) y su `Screen` (solo UI). Los textos están directamente en los composables para encontrarlos fácil.

## Fluidez

- **Perfil de arranque** (`app/src/main/baseline-prof.txt` + `androidx.profileinstaller`): Android compila por adelantado el código de la app al instalarla, aunque el APK no venga de Play. Las reglas usan comodines por paquete. Para un perfil medido en un teléfono real habría que agregar un módulo `:baselineprofile` con Macrobenchmark y correrlo en un dispositivo; por ahora no hace falta.
- **Listas:** todo `items(...)` lleva `key` y, si los elementos cambian (carrito, catálogo, cobros…), `Modifier.animateItem()` para que entren y salgan con animación.
- **Cargas:** `LoadingBox` muestra un esqueleto (tarjetas que laten) en vez de la ruedita; `esqueleto = false` para cargas que no son una lista (la sesión).
- **Deslizar para refrescar:** `RefrescarAlDeslizar` (`ui/components/Refrescar.kt`) solo en pantallas que leen una vez (Estadísticas, Ventas, Resultados, Ocupación). Las que escuchan Firestore en vivo no lo necesitan. En la web es el botón «Actualizar» de esas páginas.

## Firebase

El marcador en vivo se publica en Firestore `en_vivo/partido` (lo leen `public/tv.html` y el banner "En vivo" de la web). Antes usaba Realtime Database (`live_match`), que llegó a quedar desactivada por Firebase y dejaba la TV sin señal.

La app está registrada en Firebase como app Android (**Cantera Admin**, `1:671705256156:android:3d5bb68409cd7f64c8e419`). Sin `google-services.json`, usa `FirebaseConfig.kt`: mismo proyecto y clave que la web, pero con el id de la app Android. Si descargas `google-services.json` y lo pones en `app/`, se detecta automáticamente.

### App Check

La app no usa App Check: todo lo que hace exige sesión y lo protegen las reglas (`firestore.rules`). La web tampoco lo usa (ver `BEST_PRACTICES.md` → App Check), así que en la consola App Check nunca debe pasar a «Aplicar».

### Crashlytics

Si la app se cierra sola, el reporte llega a **Firebase Console → Crashlytics** con la pantalla, el modelo de teléfono, la versión y el `uid` de la cuenta (no se manda correo ni nombre). Los reportes se suben la siguiente vez que se abre la app con internet. Los fallos de la web y del panel se ven en Cuenta → **Errores de la web** (`ui/cuenta/ErroresWebDialog.kt`).

**Permisos (`firestore.rules`):** cualquiera puede leer torneos, jornadas, marcador en vivo y `resumen/jugadores`. Las fichas de `jugadores` solo las leen administradores y árbitros. Escriben solo las cuentas con perfil activo en `usuarios/{uid}` (`rol`: `admin`, `arbitro` o `cajero`); el primer usuario que entra se vuelve administrador y da de alta a los demás desde la pestaña Cuenta. Las reglas se publican con `firebase deploy --only firestore:rules` desde la raíz del proyecto (pruebas: `cd pruebas-reglas && npm test`).

**Lecturas:** la web solo descarga los torneos activos y en liguilla, y lee todos los jugadores de un solo documento, `resumen/jugadores` (nombre, año de nacimiento y estadísticas). La app lo actualiza junto con cada jugador nuevo y cada suma de estadísticas, y al abrirse lo compara con la colección y lo reescribe si se desfasó.

**Tamaño de los torneos:** cada torneo guarda todos sus partidos en un documento (1 lectura), y Firestore limita un documento a 1 MiB (unos 700 partidos). Desde ~700 KB la app avisa al guardar un resultado o el torneo, y en el editor (`domain/TamanoTorneo.kt`).

## Punto de venta

La sección **Tienda** tiene la caja para cobrar y, para administradores, estadísticas, ventas, catálogo (con catálogo de categorías), inventario por punto de venta con traspasos y la pestaña **Puntos** (lo mismo que la web `/admin/tienda`). Puntos, existencias y categorías: `data/Puntos.kt` (espejo de `public/js/admin/tienda/puntos-calc.js`, pruebas `PuntosTest`); pantallas `ui/tienda/InventarioScreen.kt` y `PuntosScreen.kt`. La caja imprime el ticket en una impresora térmica ESC/POS por Bluetooth (Caja → Impresora): `data/Ticket.kt` (espejo de `ticket-calc.js`, pruebas `TicketTest`), `data/ImpresoraBluetooth.kt` y `ui/caja/ImpresoraTicket.kt`; ver [`POS.md`](../POS.md#ticket-impreso). El rol `cajero` solo ve la caja y Cuenta. Detalles, colecciones y resúmenes en [`POS.md`](../POS.md).

## Cobros, rentas y bitácora

Sección **Cobros** (admin y cajero): estado de cuenta de cada equipo, rentas de cancha e historial. **Tienda → Resultados** (admin) muestra el estado de resultados del mes y **Cuenta → Bitácora** (admin) las acciones sensibles. Lógica en `domain/CobranzaEquipos.kt`, `AgendaRentas.kt`, `Elegibilidad.kt` y `EstadoResultados.kt`; datos en `data/Cobros.kt`, `Rentas.kt`, `Bitacora.kt` y `CobrosRepository.kt`. Recibos: `ui/components/Recibo.kt` (imagen compartida con FileProvider). Detalles en [`COBROS.md`](../COBROS.md).

## Jugadores

Colección `jugadores` en Firestore: `nombre`, `anioNacimiento` y estadísticas acumuladas. Por privacidad solo se guarda el año. Los jugadores del formato anterior (`fechaNacimiento` yyyy-MM-dd) se leen tomando el año, y la app les borra la fecha completa la primera vez que carga la lista desde el servidor (`quitarFechasCompletas`).

| Estadística | Cuándo se suma |
|---|---|
| `partidos`, `goles`, `faltas` | Al finalizar cada partido, a los jugadores marcados como presentes |
| `torneos` | Al cerrar la final: todos los jugadores de las plantillas |
| `campeonatos` | Al cerrar la final: jugadores del equipo campeón |
| `campeonGoleador` | Al cerrar la final: máximo(s) goleador(es) del torneo |

Las plantillas guardan `{ nombre, jugadorId }`. Las plantillas viejas (solo nombre) siguen funcionando, pero no acumulan estadísticas hasta vincularlas desde la plantilla del equipo ("Sin vincular · toca para buscarlo o crearlo").
La búsqueda tipo `LIKE '%texto%'` se hace en el dispositivo sobre la colección completa (Firestore no soporta "contiene"), ignorando mayúsculas y acentos.

## Diferencias con la web

- La jornada se asigna tocando un horario (en vez de arrastrar), lo cual funciona mejor en pantallas táctiles.
- Se pueden ver/editar torneos inactivos (filtro "Mostrar inactivos").
- Se pueden reordenar equipos; la siembra de la liguilla sale de la tabla de posiciones (`domain/TablaPosiciones.kt`, mismas reglas que la web), no del orden de la lista.
- Renombrar un equipo cambia también su nombre en los partidos jugados, la liguilla y la jornada de esta semana (`domain/RenombrarEquipos.kt`), así no pierde su historial ni su lugar en la tabla. Los torneos de otras temporadas conservan el nombre anterior.
- Avisos antes de salir con cambios sin guardar; la jornada no se sobrescribe con datos remotos mientras la editas.
- Un partido se puede finalizar sin haberlo transmitido en la TV.
