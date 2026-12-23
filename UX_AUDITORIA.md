# Auditoría de UX/UI · diciembre 2026

> **Orden de trabajo (actualizado):** 1) web pública, 2) panel web, 3) app Android, 4) consistencia y pruebas. La sección 0 es la web pública; las secciones 1–3 (panel y app) ya están implementadas en esta rama.

## 0. Web pública (prioridad máxima)

Medido con `?medir` en la portada: **11 lecturas por carga** (jornada 1, torneos 9, jugadores 1). Ningún cambio de abajo agrega lecturas: todo sale de `state.jornada`, `state.torneos`, `resumen/salon` e `historial_jugadores` que ya se escuchan con `public-index/escuchas.js`.

### Diagnóstico visual
La identidad ya es fuerte: hero oscuro con líneas de cancha, Saira condensada en itálica, escudos de color por nombre, colores por torneo, cuenta regresiva, banner en vivo con «¡GOL!», Mi equipo, podio de goleadores, salón de la fama, imágenes para compartir. No hace falta reemplazarla: hace falta **ordenar lo importante y compactar** para teléfono.

| Área | Problema | Prioridad |
|---|---|---|
| Portada | El hero ocupa toda la primera pantalla del teléfono (≈ 800 px con tres botones grandes); los **partidos de hoy** y los **resultados recientes** empiezan hasta el segundo o tercer desplazamiento. | **Alta** |
| Portada | No hay un resumen de «hoy»: para ver qué se juega o cómo quedó hay que bajar a la lista de la semana y elegir el día. | **Alta** |
| Tarjetas de partido | Cada tarjeta mide ≈ 270 px (hora arriba, dos filas de equipo y una tercera fila solo para el estado): en un día de 6 partidos son 4–5 pantallas. | **Alta** |
| Tarjetas de partido | «Programado», «En vivo» y «Final» se distinguen sobre todo por el color de la pastilla al pie; en la lista no hay agrupación por estado. | **Alta** |
| Tabla de posiciones | En 375 px la tabla con racha se sale del ancho (desplazamiento horizontal). La zona de liguilla se marca bien, pero la fase regular y la liguilla no tienen rótulo propio. | Media |
| Jugadores / partido | Compartir usa el menú del sistema (bien en Android) pero en escritorio solo copia el enlace y no hay un **WhatsApp** directo con el texto del resultado o del jugador. | Media |
| SEO | Títulos y Open Graph dinámicos ya existen (`seo.js`); los rastreadores de WhatsApp no ejecutan JS, así que la vista previa de un enlace profundo es la general. Mejorarla requeriría servidor (fuera de alcance: más costo). | Baja |
| Estados | Carga (esqueletos), sin conexión y «actualizado hace…» ya existen y son claros. | — |

### Propuesta (implementada en esta rama)
1. **Portada «Hoy en La Cantera»** (alta): franja justo bajo el hero con los partidos de hoy de la cancha elegida (en vivo primero, luego por hora, luego finalizados) y, si hoy ya no hay o no hay partidos, los **resultados recientes** de la semana. Hero más compacto en teléfono (título y botones más chicos) para que la franja se vea sin desplazarse.
2. **Tarjetas de partido** (alta): estado en la fila de arriba con icono **y** texto (reloj · Por jugar, punto pulsante · En vivo, bandera · Final), sin la tercera fila; marcador grande; lista del día **agrupada por estado** con encabezado y conteo.
3. **Tablas** (media): rótulos «Fase regular» y «Liguilla»; en teléfono la racha se reduce a los últimos 3 para que la tabla quepa sin desplazamiento horizontal; puestos de clasificación con número en pastilla.
4. **Compartir por WhatsApp** (media): botón directo en partido, jugador y equipo con un texto armado («TIGRES 3–2 LOBOS · Liga X») y el enlace; sin datos nuevos.
5. **Móvil** (media): barra inferior con la sección elegida más clara y áreas táctiles de 48 px.

Revisión del panel web (`public/admin/`), la app Android (`admin/ui/`) y la web pública, después de las tandas de «100 mejoras visuales». El sistema visual ya es sólido y está espejado: tokens en `cantera.css`/`admin.css` ↔ `ui/theme/`, controles en `Diseno.kt` ↔ `.seg`, `.chips`, `.pestanas`, identidad, acento por sección, esqueletos, `EmptyState`, `confirmar()` ↔ `ConfirmDialog`, deshacer, atajos. Por eso esta auditoría **no rehace nada**: busca lo que falta para el uso real (con una mano, con prisa, con lector de pantalla o con teclado) y lo agrega al sistema existente.

## 1. Diagnóstico visual

| Área | Cómo está | Problema |
|---|---|---|
| Estilo general | Oscuro con Saira, acento por sección, rojo de marca solo para acciones. Coherente en web y app. | Ninguno de fondo. Se conserva. |
| Tamaños táctiles (app) | Botones grandes de 56 dp en pies y caja. | `ControlSegmentado` mide 40 dp (bajo los 48 dp recomendados); el selector de asistencia del marcador está encogido a 46×28; los − / + del ticket miden 36 dp. |
| Tamaños táctiles (web en teléfono) | `.btn.sm` 32 px, chips de ~30 px, contadores de gol 58×52. | En pantalla táctil quedan chicos para el pulgar. |
| Contraste | Oscuro: bien (texto 3 ≈ 5.6:1). | Claro: verde `--win` #059669 (3.8:1) y ámbar `--gold` #d97706 (3.2:1) se usan como **texto** («cuadra», «sobra», «up») y no llegan a 4.5:1. |
| Acciones críticas | `ConfirmDialog` y `confirmar()` con rojo sólido y foco en «Cancelar». | Fuera del diálogo, los «Quitar»/«Eliminar» se ven como cualquier botón (Patrocinadores, PIN de cortesía, plantilla, editor de torneo): no hay un botón de peligro común. |

## 2. Problemas de UX encontrados

### Generales (todas las pantallas)
1. **Diálogos del panel sin semántica ni teclado** (59 formularios en `.modal-bg`): no son `role="dialog"`, Esc no los cierra (aunque la ayuda de atajos dice que sí), Tab se escapa al fondo y al cerrar el foco se pierde. **Alta.**
2. **Errores de formulario lejos del campo y sin anunciarse**: el `.error` va al pie del diálogo y los lectores de pantalla no lo leen. **Alta.**
3. **Chips y segmentos del panel sin estado para lectores**: el elegido solo se distingue por color y palomita visual; no tienen `aria-pressed`. **Media.**
4. **Sin enlace «Saltar al contenido»**: con teclado hay que cruzar toda la barra de secciones en cada página. **Media.**
5. **Estado de error sin componente común en la app**: cada pantalla arma su «No se pudo…» con «Reintentar» a mano (Ocupación, pedido sugerido, corte). **Media.**

### Por pantalla

| Módulo | Problema | Prioridad |
|---|---|---|
| **Tablero** | Al actualizar, los datos se ponen al 50 % sin decir que se está actualizando (ni a la vista ni al lector). Las barras «este mes / mes anterior» solo se distinguen por color. | Media |
| **Jornada y Partidos (marcador)** | Botones de gol y falta sin nombre accesible («3 GOL»); tarjetas amarillas y rojas solo de color; el marcador grande no se anuncia al cambiar; asistencia pequeña en la app y en la web sin estado. | Alta |
| **Torneos y liguillas** | Eliminar torneo y quitar jugador de la plantilla con el mismo aspecto que acciones normales. | Media |
| **Jugadores** | En el panel, «Escribe el nombre» y «año entre…» salen al pie; en la app el año ya sale junto al campo. | Media |
| **Tienda / Caja (POS)** | El total solo está en el título del cobro; «Pagó con» no dice por qué está mal; el botón dice «Confirmar» (app) y «Cobrar» (web) sin el importe; la barra del ticket en la app tiene un «COBRAR» pequeño; − / + de 36 dp. | **Alta** |
| **Cobros (rentas, pádel, ocupación)** | Ocupación arma su error a mano; en la app «Quitar» (PIN, patrocinadores) sin color de peligro. | Media |

## 3. Mejoras propuestas por pantalla (y prioridad)

### Sistema de diseño compartido (base, alta)
- **Web · `comun/accesibilidad.js`** (nuevo, lo instala `marco.js` en todas las páginas): diálogos `.modal-bg` con `role="dialog"`, `aria-modal`, `aria-labelledby` (su `<h3>`), Esc cierra, Tab queda dentro y el foco regresa al botón que lo abrió; `.error` se anuncia (`role="alert"`); chips y segmentos con `aria-pressed`; botones de solo icono con `aria-label` a partir de su `title`. La regla pura del ciclo de foco va en `interaccion.js` con prueba.
- **Web · CSS**: enlace «Saltar al contenido»; error junto a su campo (`.error-campo` + `aria-invalid`, hecho en todos los formularios de Tienda con `<error-campo>` ↔ `ErrorCampo`); formularios con tarjeta de vista previa (`<form-vista>` ↔ `FormularioVista`); en pantallas táctiles (`pointer: coarse`) botones chicos de 40 px, chips de 40 px e iconos de 44 px; contraste AA de verde y ámbar en el tema claro.
- **App · `Diseno.kt`**: `ControlSegmentado` a 48 dp; `BotonPeligro` (rojo de error, con icono) para toda acción que quita o borra fuera de un `ConfirmDialog`.
- **App · `Common.kt`**: `EstadoError(titulo, mensaje, onReintentar)` ↔ web `.empty.estado-error`.

### Por módulo
1. **Tablero** (media): «Actualizando…» visible y `aria-busy`; las barras del mes anterior con rayas además del color; etiquetas accesibles.
2. **Partidos / marcador** (alta): contadores de gol y falta más grandes en teléfono, con nombre accesible («Sumar gol a JUAN. Lleva 2»); tarjetas con texto para lector; marcador con `aria-live`; asistencia con estado (`aria-pressed`) y, en la app, a tamaño completo con su etiqueta.
3. **Torneos** (media): eliminar torneo y quitar jugador en color de peligro.
4. **Jugadores** (media): errores de nombre y año junto a su campo en el panel, igual que la app.
5. **Caja (POS)** (alta): bloque grande **Total · Recibido · Cambio/Falta** en web y app; error de «Pagó con» bajo el campo; atajo «Exacto»; botón a todo lo ancho «Cobrar $X»; barra del ticket de la app con «Cobrar $X» de 56 dp; − / + de 48 dp.
6. **Cobros** (media): Ocupación usa `EstadoError`; en Cuenta, «Quitar» del PIN y de patrocinadores con `BotonPeligro`.

Fuera de alcance (pendientes): auditoría con TalkBack en dispositivo real. La medición automática de contraste ya corre en CI (ver tercera ronda).

## Avance · segunda ronda (diciembre 2026)

| Plataforma | Hecho | Pendiente |
|---|---|---|
| Web pública | «Hoy en La Cantera»; tarjetas compactas por estado; tabla sin desplazamiento en 375 px con racha en letra; WhatsApp en partido y jugador; fases del torneo (Fase regular → Liguilla → Campeón); liguilla «Eliminatorias» enmarcada; temporadas en el salón. 11 lecturas por carga antes y después. | Vista previa específica en WhatsApp de un partido o jugador (necesita servidor). |
| Panel | Errores junto al campo en Escuela (alumno, pago, cuota), Pádel (apartar) y Gastos (monto, descripción, RFC, folio); «Limpiar tablero» en rojo; pestañas sin recortes en teléfono; «Este mes» de Escuela ya no se aplasta; error de carga visible en Escuela. | Errores junto al campo en Compras, Inventario, Catálogo, Puntos, Usuarios, Cortesía y Cuenta (hoy al pie, debajo de formularios cortos). |
| Android | Mismo error-junto-al-campo (Operacion.campo) en Escuela, Pádel y Gastos; validación de Escuela en espejo con pruebas; «Limpiar tablero» en rojo; avisos de choque a 48 dp; Escuela con EstadoError y «Reintentar». | Los mismos formularios pendientes del panel. |

## Avance · tercera ronda (diciembre 2026)

- **Errores junto al campo** (panel y app, reglas en `comun/campos.js` ↔ `CamposError.kt` con los mismos casos): WhatsApp del negocio (teléfono), Patrocinadores (nombre, logo y enlace), Rentas (a nombre de, hora, duración, precio y fecha), Precio por hora de rentas (bajo la cancha cuyo precio está mal) y Horario y precio de pádel (precio y horario). Al pie solo quedan errores del servidor, choques de horario y reglas de lista. Lo demás de la segunda ronda (Compras, Inventario, Catálogo, Puntos, Usuarios, Cortesía y Cuenta) ya estaba hecho.
- **Contraste AA en CI** (`scripts/contraste.test.mjs`): texto sobre fondo en los temas claro y oscuro de la web (`cantera.css` y el color de cada cancha en `index.css`) y de la app (`Color.kt` + `Theme.kt`). Ajustes para pasar: `--live` claro `#e5172f` → `#cf1229` (el error al pie de los diálogos, rojo sobre rojo suave, daba 3.9:1), `--primary-soft` un poco más claro (claro) y más oscuro (oscuro), el verde suave de Fútbol rápido y el azul suave oscuro de 7vs7, y en la app `onSurfaceVariant` claro = `Neutral600` (el `--text-3` de la web).
- **Botones en tema oscuro:** el texto blanco sobre los botones rojos daba 3.7:1 (y 2.3:1 y 3.7:1 con el verde y el azul de cancha). Se separó el relleno del color de texto: `--primary-fill` en la web (`#d22a2d`, y `#15803d` / `#2563eb` por cancha) y `RellenoPrimario` en la app (el `Button` de `components/Boton.kt`). El `--primary` claro del tema oscuro se queda para texto e íconos rojos. La prueba vigila que ningún relleno con texto blanco vuelva a usar `--primary` y que la app no importe el `Button` de Material.
- **Píldora de la sección elegida** (barra de arriba y barra de abajo de la web pública): antes era un degradado `--acento` → `--acento-2` (verde a lima, rojo a naranja, azul a cian) con texto blanco, de 2.0 a 2.8:1 en el extremo claro. Ahora va en el relleno de la cancha (`--primary-fill`), oscureciendo un poco hacia la esquina; en Jugadores, morado `#6d28d9`.
- Marcador accesible (nombres de botones, `aria-live`, tarjetas con texto) y Caja con Total · Recibido · Cambio, «Exacto» y «Cobrar $X» ya estaban hechos.
