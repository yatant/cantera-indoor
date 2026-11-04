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
| Navegación | Barra inferior | Riel lateral |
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
│   └── CanteraRepository.kt   ← todas las lecturas/escrituras de Firebase
├── domain/
│   ├── Liguilla.kt            ← iniciar liguilla / avanzar ronda
│   ├── EstadisticasTorneo.kt  ← torneos, campeonatos y campeón goleador al cerrar la final
│   └── JornadaGenerator.kt    ← autogenerador de la jornada
└── ui/
    ├── theme/                 ← colores (Color.kt), tipografía y formas
    ├── components/Common.kt   ← piezas reutilizables (chips, diálogos, pestañas…)
    ├── AdminApp.kt            ← secciones del menú (enum Seccion)
    ├── login/                 ← inicio de sesión
    ├── torneos/               ← lista y editor de torneos, plantillas, liguilla
    ├── jornada/               ← programación semanal
    ├── partidos/              ← partidos del día y marcador en vivo (TV)
    └── jugadores/             ← colección de jugadores, buscador y alta con fecha de nacimiento
```

Cada pantalla tiene su `ViewModel` (estado + acciones) y su `Screen` (solo UI). Los textos están directamente en los composables para encontrarlos fácil.

## Firebase

El marcador en vivo se publica en Firestore `en_vivo/partido` (lo leen `public/tv.html` y el banner "En vivo" de la web). Antes usaba Realtime Database (`live_match`), que llegó a quedar desactivada por Firebase y dejaba la TV sin señal.

Sin `google-services.json`, la app usa la misma configuración web de `FirebaseConfig.kt`. Para usar una app Android registrada en Firebase, descarga `google-services.json` y colócalo en `app/`; se detecta automáticamente.

**Permisos (`firestore.rules`):** cualquiera puede leer; solo escriben las cuentas cuyo UID tenga un documento en la colección `admins` (`admins/{UID}`, creado a mano en la consola de Firebase). Si la app muestra "permission denied" al guardar, falta ese documento para tu cuenta. Las reglas se publican con `firebase deploy --only firestore:rules` desde la raíz del proyecto.

## Jugadores

Colección `jugadores` en Firestore: `nombre`, `fechaNacimiento` (yyyy-MM-dd) y estadísticas acumuladas.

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
- Se pueden reordenar equipos (el orden define la siembra de la liguilla).
- Renombrar un equipo cambia también su nombre en los partidos jugados, la liguilla y la jornada de esta semana (`domain/RenombrarEquipos.kt`), así no pierde su historial ni su lugar en la tabla. Los torneos de otras temporadas conservan el nombre anterior.
- Avisos antes de salir con cambios sin guardar; la jornada no se sobrescribe con datos remotos mientras la editas.
- Un partido se puede finalizar sin haberlo transmitido en la TV.
