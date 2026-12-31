# Cobros, rentas, resultados y bitácora

| Parte | Dónde | Quién la usa |
|---|---|---|
| **Cobros → Equipos**: estado de cuenta y cobro de inscripción/arbitraje | App, sección **Cobros** (`ui/cobros/EquiposCobros.kt`) | Cajero y admin |
| **Cobros → Rentas**: apartar, cambiar, cancelar y cobrar rentas de cancha | App, **Cobros → Rentas** (`ui/cobros/RentasCobros.kt`) | Cajero y admin |
| **Cobros → Pádel**: apartar, cobrar (anticipo y resto, con recibo) y liberar horas de las canchas de pádel Negra y Azul; horario y precio | App, **Cobros → Pádel** (`ui/cobros/PadelCobros.kt`) y web `/admin/cobros/padel` | Solo admin |
| **Cobros → Ocupación**: horas usadas de cada cancha contra su horario, por día de la semana, e ingresos de rentas y pádel | App, **Cobros → Ocupación** (`ui/cobros/OcupacionCobros.kt`) y web `/admin/cobros/ocupacion` | Solo admin |
| **Cobros → Historial**: cobros del mes, recibos y cancelación | App, **Cobros → Historial** | Cajero (solo ve) y admin (cancela) |
| **Cuotas y fecha límite de refuerzos** de cada torneo | App, **Torneos → editar → Cobranza y refuerzos** (`ui/torneos/TorneoCobranza.kt`) | Admin |
| **Tablero** del dueño: el mes de un vistazo | App y web, **Tienda → Tablero** (`ui/tienda/TableroScreen.kt`, `/admin/tienda/tablero`) | Admin |
| **Estado de resultados** del mes | App y web, **Tienda → Resultados** (`ui/tienda/ResultadosScreen.kt`, `/admin/tienda/resultados`) | Admin |
| **Bitácora** | App, **Cuenta → Bitácora** (`ui/cuenta/BitacoraScreen.kt`) | Admin |
| **Recibos** (imagen para WhatsApp) | Al cobrar, en cada cobro y en la escuelita (`ui/components/Recibo.kt`) | Cajero y admin |

## Cuotas de los equipos

Cada torneo guarda `cuotas: { inscripcionCent, arbitrajeCent }`. **Los cargos no se guardan**, se calculan (`domain/CobranzaEquipos.kt`):

- cargos = inscripción + arbitraje × partidos jugados (los `games` del torneo donde aparece el equipo, sin importar mayúsculas ni espacios);
- pagado = suma de sus `cobros` no cancelados;
- saldo = cargos − pagado (negativo = saldo a favor).

Así el estado de cuenta siempre cuadra con los partidos reales. Si un equipo no se presentó y no se le debe cobrar el arbitraje, se registra un **abono** o se ajusta la cuota. Cambiar las cuotas recalcula a todos los equipos y queda en la bitácora.

Al **renombrar** un equipo, la app actualiza también el nombre en sus cobros (`CanteraRepository.renombrarEnCobros`).

El botón compartir de **Por cobrar** manda por WhatsApp la lista de equipos que deben.

## Rentas de cancha

`rentas/{id}`: `canchaId`, `fecha` ("2026-11-14"), `inicio` ("18:00"), `minutos` (30–360), `cliente`, `telefono`, `precioCent`, `nota`, `estado` (`apartada`/`cancelada`), `creadoPor`, `creadoNombre`, `creado`.

- Al apartar, la app lee la jornada de esa semana y cancha y las demás rentas del día (`domain/AgendaRentas.kt`). **No deja guardar si choca.** Un partido de liga dura hasta el siguiente horario del esquema de la cancha (el último del día, 50 minutos).
- El precio se sugiere con `rentas_config/general.precioHoraCent.{cancha}` (botón de etiqueta en Rentas, solo admin) y se puede cambiar.
- Se cobra con uno o varios cobros (anticipo y resto). Lo pagado se busca por `rentaFecha`, así una renta pagada días antes aparece en su semana.
- Cancelar o cambiar una renta queda en la bitácora. Si ya había pagado y se le regresa el dinero, el admin cancela ese cobro en Historial.
- **Recordar** (si hay teléfono): abre WhatsApp con cancha, día, horario y saldo (`mensajeRenta` en `admin/comun/recordatorios.js` ↔ `domain/Recordatorios.kt`; pruebas `scripts/recordatorios.test.mjs` ↔ `RecordatoriosTest`). Usa los cobros que la pantalla ya escucha: 0 lecturas.
- **En la Jornada** (solo el admin, que es quien puede leer las rentas): los horarios con renta apartada aparecen como **Rentada** con el cliente y la hora; un partido puesto encima de una renta se marca en rojo, el resumen de la semana cuenta los choques, el editor del horario avisa y al publicar se pide confirmar ("Publicar de todos modos") con la lista. El autogenerador no usa horarios rentados. Cálculo en `AgendaRentas.rentasPorSlot`; el árbitro no ve estos avisos.

## Rentas de pádel (solo admin)

Dos canchas de pádel, **Negra** (`negra`) y **Azul** (`azul`), con rentas de **1 hora**. Lógica pura espejo: `domain/Padel.kt` ↔ `public/js/admin/cobros/padel-calc.js` (pruebas `PadelTest.kt` ↔ `scripts/padel.test.mjs`); lecturas y escrituras en `data/PadelRepository.kt` ↔ `cobros/padel-datos.js`.

- `padel_config/general`: `precioHoraCent` (entero ≥ 0) y `horario` con `lunes`…`domingo`, cada uno `{ abierto, abre: "08:00", cierra: "22:00" }` (`cierra` puede ser `"24:00"`). Sin documento se usa 08:00–22:00 todos los días y precio 0. Las horas de renta van de `abre` en pasos de 1 hora mientras la renta termine antes o justo a la hora de cierre.
- `padel_apartados/{AAAA-MM}`: **un documento por mes** con `mes` y el mapa `apartados`. Cada entrada se llama `<fecha>_<HHMM>_<cancha>` (p. ej. `2026-11-14_1800_negra`) y guarda `cancha`, `fecha`, `inicio`, `minutos` (60), `nombre`, `telefono` (solo dígitos), `precioCent`, `creadoPor`, `creadoNombre`, `creado`. Como el id es la cancha y la hora, no puede haber dos apartados en el mismo hueco; apartar va en **transacción** y avisa si alguien la tomó antes. Un mes lleno (2 canchas × ~16 horas × 31 días) pesa unos 250 KB, lejos del límite de 1 MiB.
- Pantalla: 2 lecturas (configuración + documento del mes del día elegido), en vivo.
- **Cancelar** quita la entrada del mapa (la hora queda libre) y deja `padel_cancelado` en la bitácora con nombre, teléfono, cancha y hora.
- **Cobrar:** en el apartado, **Cobrar** abre el mismo diálogo que las rentas (anticipo y resto, forma de pago, nota y recibo). Va a `cobros` con `tipo`/`concepto` `padel`, `padelId` (el id del apartado), `rentaFecha` (fecha del apartado, para leer los cobros del mes con la misma consulta que las rentas), `cliente` y `padelClave`. Si quien cobra tiene turno abierto, el efectivo entra a su corte; cuenta en Historial, en Resultados («Rentas de pádel») y en el Tablero.
- **Clave del apartado:** al apartar se guarda `clave` (8 caracteres al azar) y el cobro la copia en `padelClave`. Un cobro es de un apartado si tiene su mismo id y, si el apartado tiene clave, la misma clave (`Padel.esCobroDe` ↔ `esCobroDePadel`). Así, si se libera una hora ya pagada y otra persona la aparta, el apartado nuevo no hereda el pago del anterior. Los apartados de antes no tienen clave y toman cualquier cobro con su id.
- Liberar una hora **no cancela** sus cobros: si se le regresa el dinero, el admin cancela el cobro en Historial (el diálogo lo avisa si ya había pagado).
- La pantalla suma 1 consulta en vivo: los cobros con `rentaFecha` del mes (los filtra a `tipo == padel`).
- Reglas: solo el admin lee y escribe; el id del documento debe ser un mes válido igual al campo `mes`, y nadie borra el documento del mes. Un cobro de pádel solo lo crea el admin, con `padelId` válido (`AAAA-MM-DD_HHMM_negra|azul`), `rentaFecha` igual a la fecha del id y el apartado presente en `padel_apartados/{mes}`.

## Ocupación de canchas (solo admin)

Cuántas horas se usó cada cancha en un mes contra las de su horario. Lógica pura espejo: `domain/OcupacionCanchas.kt` ↔ `public/js/admin/cobros/ocupacion-calc.js` (pruebas `OcupacionCanchasTest.kt` ↔ `scripts/ocupacion.test.mjs`).

- **Horario de fútbol** (lunes a sábado): del primer horario de juego del día al último + 50 min (`Horarios.esquema`). El domingo no hay horario.
- **Horario de pádel:** el de `padel_config/general`, en horas completas (de 08:00 a 22:30 cuenta hasta las 22:00).
- **Ocupado:** la unión de los partidos de la jornada publicada que tienen rival (cada uno hasta el siguiente horario, igual que `AgendaRentas`), las rentas apartadas y los apartados de pádel. Lo que cae fuera del horario (rentas tempranas o en domingo) se muestra aparte como **fuera de horario** y no sube el porcentaje.
- **Periodo:** el mes completo, o hasta hoy si es el mes en curso. Hay tabla por día de la semana (lunes a domingo).
- **Ingresos:** el `precioCent` de cada renta y apartado de pádel, y lo que dejó cada hora rentada. La liga **no** se convierte a dinero aquí (se cobra por equipo): para eso está Resultados.
- **Costo por mes consultado:** 1 lectura por semana y cancha de fútbol (~5 × 3), la consulta de rentas del mes y 2 del pádel. Se lee una vez al abrir o cambiar de mes; no se queda escuchando. No lee cobros ni torneos.
- Las jornadas de hace más de 8 semanas se borran al archivar torneos (`limpiarJornadasViejas`), así que en meses viejos la liga puede salir en cero.

## Cobros (`cobros/{id}`)

| Campo | Contenido |
|---|---|
| `tipo` | `equipo`, `renta` o `padel` |
| `concepto` | `inscripcion`, `arbitraje`, `abono` (equipos), `renta` o `padel` |
| `montoCent`, `metodo` | importe en centavos; `efectivo`, `tarjeta` o `transferencia` |
| `fecha` (servidor), `fechaLocal`, `dia`, `mes` | cuándo se cobró |
| `registradoPor`, `registradoNombre` | quién cobró |
| `turnoId`, `cajeroId` | si quien cobró tenía turno de caja abierto (es suyo) |
| equipos: `torneoId`, `torneoNombre`, `equipo` | a quién se le abona |
| rentas: `rentaId`, `rentaFecha`, `cliente` | qué renta se paga |
| pádel: `padelId`, `padelClave`, `rentaFecha`, `cliente` | qué apartado de pádel se paga (ver «Rentas de pádel») |
| `estado`, `nota`, `motivoCancelacion` | `ok`/`cancelado` |

**Dinero y corte de caja:** si quien cobra tiene un turno abierto, el cobro va a ese turno. En el corte, *debe haber = fondo + ventas en efectivo + cuotas/rentas en efectivo − salidas* (`CorteCaja` en `data/Pos.kt`). El **cajero solo puede cobrar con su turno abierto**; el admin sin turno cobra "fuera de caja" (p. ej. transferencias).

Folio del recibo: los primeros 8 caracteres del id del cobro.

## Estado de resultados

`domain/EstadoResultados.kt` en la app y `public/js/admin/tienda/resultados-calc.js` en la web (mismos cálculos y mismos casos de prueba: `EstadoResultadosTest` y `scripts/resultados.test.mjs`). Para el mes elegido:

| Ingreso | De dónde sale |
|---|---|
| Tienda | `pos_resumen_mensual/{mes}.ventasCent` (ya sin canceladas) |
| Inscripciones / Arbitrajes y abonos / Rentas de cancha / Rentas de pádel | `cobros` con `mes` = ese mes, no cancelados |
| Escuelita | `escuela_pagos/{mes}` (las cuotas **de ese mes**, aunque se hayan pagado en otro) |

Menos el **costo de lo vendido** (`pos_resumen_mensual.costoCent`), el costo de las **cortesías** (`pos_resumen_mensual.cortesias.costoCent`, lo regalado con PIN de admin) y los **gastos** del mes (`pos_gastos`, sin cancelados). Cuesta 1 + cobros del mes + gastos del mes + 1 lecturas. Por ahora solo está en la app; la web `/pos` sigue mostrando la ganancia de la tienda.

También muestra **por forma de pago** lo que entró (tienda por `pos_resumen_mensual.metodos`, cobros y escuelita) y lo que salió en gastos, y **exporta el libro del mes en CSV** (`EstadoResultados.libroCsv` y `libroCsv` en `resultados-calc.js`). Columnas: Fecha, Tipo, Concepto, Detalle, Forma de pago, Ingreso, Egreso, Folio, RFC, Folio fiscal.

| Filas | De dónde |
|---|---|
| Tienda, **una por día y forma de pago** (con tickets), para la factura global | `pos_resumen_diario` del mes (`ventasPorDia`); si no hay, una por forma de pago del mes |
| Costo de lo vendido | `pos_resumen_mensual.costoCent` |
| Cortesías (tipo Costo, solo si hubo) | `pos_resumen_mensual.cortesias.costoCent` |
| Cobros, escuelita y gastos (gastos con su RFC y folio fiscal si los tienen) | Lo ya leído para la pantalla |
| **Compras a proveedor** (Tipo «Compra»): proveedor, piezas, si se pagó o cuánto debe, RFC y folio del proveedor | `pos_compras` con `mes` (sin canceladas) |

Las compras son mercancía: su costo entra en «Costo de lo vendido» cuando se vende, así que el contador no debe sumarlas a los egresos.

La pantalla no cambia de costo. **Solo al exportar** se leen los resúmenes diarios del mes (1 consulta, hasta 31 lecturas), las compras del mes (1 consulta) y los alumnos de la escuelita (para poner sus nombres).

## Tablero del dueño

**Tienda → Tablero** (solo admin, app y web). Lógica pura espejo: `domain/Tablero.kt` ↔ `public/js/admin/tienda/tablero-calc.js` (pruebas `TableroTest.kt` ↔ `scripts/tablero.test.mjs`). Reusa el estado de resultados, así que las fuentes dicen lo mismo que Resultados.

- **Ingresos del mes** contra el **mes anterior al mismo día** (si hoy es 19, compara del 1 al 19 de cada mes; si el anterior es más corto, hasta su último día). La tienda cuenta por día con `pos_resumen_mensual.dias`, los cobros por su `dia` y la escuelita por la fecha del pago (una cuota pagada antes del mes cuenta desde el día 1).
- **Utilidad y margen** del mes (ingresos − costo de lo vendido − gastos), igual que Resultados.
- **Proyección al cierre** (solo el mes en curso): lo que va del mes ÷ días transcurridos × días del mes. En un mes pasado se muestra el promedio por día.
- **Hoy:** lo que entró hoy por fuente.
- **De dónde entra el dinero:** una barra por fuente, este mes contra el anterior al mismo día.
- **Productos que más ganancia dejan:** los 5 con más venta − costo del mes (`pos_resumen_mensual.productos`), con su margen.
- **Costo:** lo mismo que Resultados (resumen mensual + cobros + gastos + escuelita del mes) más, del mes anterior, su resumen mensual, sus cobros y su documento de la escuelita. Se lee una vez; deslizar (app) o Actualizar (web) vuelve a leer.

## Elegibilidad de jugadores

`domain/Elegibilidad.kt`. Un jugador no entra a la plantilla de un equipo si:

1. ya está en **otro equipo del mismo torneo** (por `jugadorId`, o por nombre en plantillas viejas), o
2. ya pasó la **fecha límite de refuerzos** del torneo (`limiteRefuerzos`, inclusiva; no aplica al crear el torneo ni al vincular un jugador viejo).

Aplica en el editor de plantillas y en los refuerzos del marcador. El **árbitro** no puede saltarse la regla; el **admin** puede autorizarlo y queda en la bitácora (`elegibilidad_forzada`).

> Las reglas de Firestore no validan la elegibilidad (las plantillas son listas dentro del torneo): es control de la app + registro en bitácora.

### Suspensión por tarjeta roja

`domain/Suspensiones.kt` / `public/js/admin/partidos/suspensiones.js` (pruebas en `SuspensionesTest` y `scripts/suspensiones.test.mjs`). El expulsado **no puede jugar el siguiente partido de su equipo en el torneo**:

- Al finalizar, el marcador guarda `rojas: 1` en el jugador del partido (`games[].local/visitor.jugadores[]`).
- Al abrir un partido se mira el **último partido del equipo** en el torneo: quien tenga roja ahí llega *suspendido*. En cuanto el equipo juega otro partido, ya cumplió.
- Partidos guardados antes del campo `rojas`: cuenta como roja llegar a 6 faltas (la regla automática).
- Solo rojas (las amarillas no se acumulan) y no pasan de un torneo a otro.
- El marcador no deja marcarlo presente (ni sumarle gol o falta). El **admin** puede autorizarlo y queda en la bitácora (`elegibilidad_forzada`, "jugó suspendido").
- **Inicio** avisa al admin y al árbitro de cada suspendido que juega hoy (`suspendidosHoy` en `inicio-calc.js` ↔ `Inicio.suspendidosHoy`), con los torneos activos que ya escucha.
- La **cédula arbitral** que se imprime desde el marcador marca a los suspendidos (`partidos/cedula.js` ↔ `domain/Cedula.kt`; la misma huella del HTML en `scripts/cedula.test.mjs` y `CedulaTest`).

## Bitácora (`bitacora/{id}`)

Campos exactos: `fecha` (servidor), `uid`, `nombre`, `accion`, `detalle`, `ref`. Cualquier usuario activo escribe a su nombre; **solo el admin la lee; nadie la edita ni la borra.** Se escribe en el mismo batch o transacción que la acción cuando se puede.

| `accion` | Cuándo |
|---|---|
| `venta_cancelada` | Cancelar una venta (app y web `/admin`) |
| `gasto_cancelado` | Cancelar un gasto (app y web) |
| `cobro_cancelado` | Cancelar un cobro |
| `renta_cancelada`, `renta_modificada` | Cancelar o cambiar una renta |
| `inventario` | Merma o ajuste de inventario (app y web) |
| `pago_escuela_quitado` | Quitar un pago de la escuelita |
| `usuario_modificado` | Cambiar rol o activar/desactivar un usuario |
| `cuotas_cambiadas` | Cambiar inscripción o arbitraje de un torneo |
| `elegibilidad_forzada` | El admin autoriza a un jugador fuera de regla |
| `torneo_eliminado` | Eliminar un torneo |
| `cortesia` | Un producto sale sin cobrarse con el PIN de un admin (caja, app y web): piezas, costo, quién autorizó y motivo |
| `descuento` | Descuento a un ticket con el PIN de un admin (caja, app y web): cuánto, quién autorizó y motivo |
| `promocion` | Crear, cambiar o quitar una promoción del catálogo |
| `pin_cortesia` | Un admin crea, cambia o quita su PIN de cortesías, o quita el de otro |

Los textos están en `AccionBitacora` (`data/Bitacora.kt`) y en `bitacora()` de `public/js/admin/comun/firebase.js` (y `ACCIONES` en `public/js/admin/cuenta/datos.js`): si agregas una acción, agrégala en los dos lados.

## Reglas y pruebas

Reglas en `firestore.rules` (secciones *Cobros*, *rentas*, *rentas_config* y *Bitácora*); pruebas en `pruebas-reglas/reglas.test.mjs`. Lógica pura con pruebas en `CobranzaEquiposTest`, `AgendaRentasTest`, `ElegibilidadTest`, `EstadoResultadosTest` y `CobrosTest`; en la web, `scripts/resultados.test.mjs`.
