# Auditoría de UX/UI · diciembre 2026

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
- **Web · CSS**: enlace «Saltar al contenido»; error junto a su campo (`.error-campo` + `aria-invalid`); en pantallas táctiles (`pointer: coarse`) botones chicos de 40 px, chips de 40 px e iconos de 44 px; contraste AA de verde y ámbar en el tema claro.
- **App · `Diseno.kt`**: `ControlSegmentado` a 48 dp; `BotonPeligro` (rojo de error, con icono) para toda acción que quita o borra fuera de un `ConfirmDialog`.
- **App · `Common.kt`**: `EstadoError(titulo, mensaje, onReintentar)` ↔ web `.empty.estado-error`.

### Por módulo
1. **Tablero** (media): «Actualizando…» visible y `aria-busy`; las barras del mes anterior con rayas además del color; etiquetas accesibles.
2. **Partidos / marcador** (alta): contadores de gol y falta más grandes en teléfono, con nombre accesible («Sumar gol a JUAN. Lleva 2»); tarjetas con texto para lector; marcador con `aria-live`; asistencia con estado (`aria-pressed`) y, en la app, a tamaño completo con su etiqueta.
3. **Torneos** (media): eliminar torneo y quitar jugador en color de peligro.
4. **Jugadores** (media): errores de nombre y año junto a su campo en el panel, igual que la app.
5. **Caja (POS)** (alta): bloque grande **Total · Recibido · Cambio/Falta** en web y app; error de «Pagó con» bajo el campo; atajo «Exacto»; botón a todo lo ancho «Cobrar $X»; barra del ticket de la app con «Cobrar $X» de 56 dp; − / + de 48 dp.
6. **Cobros** (media): Ocupación usa `EstadoError`; en Cuenta, «Quitar» del PIN y de patrocinadores con `BotonPeligro`.

Fuera de alcance (pendientes): revisar una por una las 59 validaciones para pasar todas al campo, auditoría con TalkBack en dispositivo real y medición automática de contraste en CI.
