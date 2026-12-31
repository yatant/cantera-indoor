# Punto de venta (POS)

| Parte | Dónde | Quién la usa |
|---|---|---|
| **Caja** (cobrar) | App Android, sección **Tienda → Caja** (`CanteraAndroid/…/ui/caja/`), y web `/admin/tienda/caja` | Cajero y admin |
| **Estadísticas, ventas, cortes, gastos, catálogo, inventario** | App Android, sección **Tienda** (`…/ui/tienda/`), y web `/admin/tienda/*` (`public/admin/tienda/`, `public/js/admin/tienda/`) | Solo admin |

**Rol nuevo: `cajero`.** Se da de alta desde la app: Cuenta → Usuarios → Nuevo → Cajero. En la app solo ve Caja (sin las demás pestañas de la Tienda) y Cuenta, y no descarga torneos, jornada ni jugadores. En el panel web `/admin` ve lo mismo que en la app: Caja, Cobros y Cuenta.

## Colecciones de Firestore

Todos los importes van en **centavos** (enteros): $25.50 se guarda como `2550`. Así las sumas no acumulan errores de decimales.

| Colección | Un documento por | Contenido |
|---|---|---|
| `pos_productos/{id}` | producto | `nombre`, `codigo` (barras), `categoria`, `precioCent`, `costoCent`, `existencias` (piezas por punto de venta: `{ principal: 20, cancha: 8 }`), `stockMinimo` (por punto), `activo`, `vendidos` (piezas vendidas en la caja, para ordenar los más vendidos), `puntoUltimaVenta` (punto de la última venta, para las reglas), `imagenUrl` (foto; vacía si no tiene). Los productos de antes de los puntos solo tienen `stock` (es del principal) |
| `pos_puntos/{id}` | punto de venta | `nombre`, `activo`. El `principal` existe aunque no tenga documento |
| `pos_config/categorias` | catálogo de categorías | `lista` (textos). Si no existe se usan las base: Bebidas, Botanas, Dulces, Comida, Artículos deportivos |
| `pos_config/promociones` | promociones de la caja | `lista` (máximo 50): `id`, `nombre`, `tipo` (`nxm`/`porcentaje`), `lleva`, `paga`, `porcentaje`, `aplica` (`todo`/`categoria`/`producto`), `valor`, `dias` (0 = domingo; vacío = todos), `activo`. Ver [Promociones y descuentos](#promociones-y-descuentos) |
| `pos_ventas/{id}` | venta (ticket) | `fecha` (servidor), `fechaLocal`, `dia`, `mes`, `hora`, `diaSemana`, `items[]`, `totalCent`, `costoCent`, `unidades`, `metodo` (`efectivo`/`tarjeta`/`transferencia`, o `cortesia`), `cajeroId`, `cajeroNombre`, `estado` (`ok`/`cancelada`), `pagoConCent`, `cambioCent`, `turnoId`, `puntoId`, `puntoNombre`; las cortesías llevan `totalCent: 0`, `autorizoId`, `autorizoNombre` y `motivo`. Con descuento, el renglón lleva `descuentoCent` (todo lo que se le quitó), `promoCent` y `promo` (nombre de la promoción), y la venta con descuento manual lleva `descuentoManualCent`, `autorizoId`, `autorizoNombre` y `motivo` |
| `pos_pines/{uid}` | admin con PIN de cortesías | `nombre`, `sal` (16 bytes en hex), `hash` (PBKDF2-SHA256 en hex), `iteraciones`, `actualizado`. Nunca el PIN |
| `pos_resumen_diario/{2026-11-06}` | día | totales del día (ver abajo) |
| `pos_resumen_mensual/{2026-11}` | mes | totales del mes, más `dias`, `diasSemana` y `diaHora` |
| `pos_turnos/{id}` | turno de un cajero | `puntoId`, `puntoNombre` (punto de venta donde vende), `cajeroId`, `cajeroNombre`, `fondoCent`, `estado` (`abierto`/`cerrado`), `apertura` (servidor), `aperturaLocal`; al cerrar: `cierre`, `cierreLocal`, `cerradoPor`, `contadoCent`, `esperadoEfectivoCent`, `diferenciaCent`, `ventas` (resumen por método), `conteo` (piezas por denominación), `nota` |
| `pos_gastos/{id}` | gasto o sueldo | `fecha` (servidor), `fechaLocal`, `dia`, `mes`, `montoCent`, `categoria`, `descripcion`, `pago` (`caja`/`efectivo`/`transferencia`/`tarjeta`), `registradoPor`, `registradoNombre`, `estado` (`ok`/`cancelado`); si `pago` es `caja`: `turnoId` y `cajeroId` (el dueño del turno); sueldos: `personalId`, `personalNombre`, `periodo`; si hay factura (opcional): `rfc`, `folioFiscal` (UUID del CFDI, mayúsculas) |
| `pos_personal/{id}` | persona con sueldo | `nombre`, `puesto`, `sueldoCent` (referencia), `periodicidad`, `activo` |
| `pos_movimientos/{id}` | entrada, merma, ajuste o traspaso | `productoId`, `puntoId`, `puntoNombre`, `tipo` (`entrada`, `merma`, `ajuste`, `inicial`, `compra_cancelada`, `traspaso_salida`, `traspaso_entrada`), `cantidad` (+/−), `stockAntes`, `stockDespues` (del punto), `nota`, usuario y fecha; las de una compra llevan `compraId` |
| `pos_proveedores/{id}` | proveedor | `nombre`, `rfc`, `contacto`, `telefono`, `diasCredito` (0 = contado), `nota`, `activo` |
| `pos_compras/{id}` | compra a un proveedor | `puntoId`, `puntoNombre` (punto al que entró la mercancía), `proveedorId`, `proveedorNombre`, `proveedorRfc`, `folio` (nota o folio fiscal), `nota`, `items[]` (`productoId`, `nombre`, `cantidad`, `costoCent` por pieza), `totalCent`, `fecha` (servidor), `fechaLocal`, `dia`, `mes`, `credito`, `vence` (día límite de pago), `pagadoCent`, `estado` (`pendiente`/`pagada`/`cancelada`), `registradoPor`, `registradoNombre` |
| `pos_pagos_proveedor/{id}` | pago a un proveedor (contado o abono) | `compraId`, `proveedorId`, `proveedorNombre`, `folio`, `montoCent`, `pago` (`caja`/`efectivo`/`transferencia`/`tarjeta`), `fecha`, `fechaLocal`, `dia`, `mes`, `registradoPor`, `registradoNombre`, `estado` (`ok`/`cancelado`); si `pago` es `caja`: `turnoId` y `cajeroId` |

Los productos no se borran: se desactivan, para que las ventas viejas sigan apuntando a ellos.

## Resúmenes

Cada venta se guarda en **un solo batch** (todo o nada) con:

1. el ticket en `pos_ventas`,
2. lo que suma al resumen del día y al del mes (`FieldValue.increment`),
3. el descuento de stock de cada producto.

Contadores de cada resumen (todos con `cent` y `tickets`, o `unidades` y `cent`):

| Campo | Para |
|---|---|
| `numTickets`, `ventasCent`, `costoCent`, `unidades` | totales, ticket promedio, ganancia bruta y margen |
| `metodos.{efectivo\|tarjeta\|transferencia}` | formas de pago |
| `horas.{0-23}` | ventas por hora |
| `productos.{id}` | `nombre`, `categoria`, `unidades`, `cent`, `costoCent`: más vendidos por piezas, dinero y ganancia |
| `categorias.{nombre}` | reparto por categoría |
| `cajeros.{uid}` | ventas por cajero |
| `puntos.{puntoId}` | ventas por punto de venta (`nombre`, `cent`, `tickets`; las ventas de antes de los puntos no lo llevan) |
| `cancelaciones` | tickets y dinero cancelados (las cortesías no cuentan aquí) |
| `descuentos` | `tickets` y `cent` que se descontaron (promociones y descuento con PIN). Los demás contadores ya van con lo cobrado, sin el descuento |
| `cortesias` | `tickets`, `unidades`, `costoCent`, `valorCent` (a precio de lista) de lo que salió sin cobrar |
| `cortesiasPor.{uid}` | por admin que autorizó: `nombre`, `tickets`, `unidades`, `cent` (costo) |
| solo mensual: `dias.{01-31}`, `diasSemana.{0-6}`, `diaHora.{dow_h}` | gráfica del mes, mapa de calor día × hora |

Sumar 30 contadores en el mismo documento cuesta **1 escritura**. Cada venta cuesta 3 escrituras más 1 por producto distinto del ticket.

**Lecturas de las estadísticas:** día = 1 resumen (+1 para comparar), semana = 7 (+7), mes = 1 (+1), año = 12 (+12). Nunca se leen ventas sueltas para las estadísticas.

`firestore.indexes.json` excluye de los índices los mapas de contadores y los `items` de cada venta: nunca se buscan por ahí, y así ocupan menos espacio.

**Cancelar** (app o web → Ventas, solo admin; queda en la [bitácora](COBROS.md#bitácora-bitacoraid)): en una transacción marca el ticket como `cancelada`, resta del resumen de su día y su mes exactamente lo que sumó, cuenta la cancelación y regresa el stock. El cálculo de lo que suma una venta está duplicado en `data/Pos.kt` (`ResumenPos`, y las estadísticas en `domain/EstadisticasPos.kt`) y `public/js/pos/pos-resumen.js` (`deltasVenta`): si cambias uno, cambia el otro.

Si un resumen se desajusta, las ventas de ese día son la fuente de verdad y se puede recalcular a partir de ellas.

### Recalcular resúmenes

`scripts/recalcular-resumenes.mjs` lee las ventas de meses completos, calcula lo que deberían tener los resúmenes diarios y mensuales (con el mismo `deltasVenta` de la web) y avisa qué contadores no cuadran.

```bash
cd scripts
npm install                                  # solo la primera vez
gcloud auth application-default login        # credenciales de admin del proyecto (solo la primera vez)
npm run recalcular -- --mes 2026-11          # solo revisa; no escribe nada
npm run recalcular -- --mes 2026-11 --corregir
```

- Sin `--corregir` no escribe. Sale con código 1 si algo no cuadra (sirve para un aviso automático).
- Con `--corregir` reescribe cada resumen descuadrado en una transacción, conserva `ultimaVenta` (para que la caja siga sumando) y deja una entrada `resumen_recalculado` en la bitácora. Si entra una venta mientras corre, ese resumen se salta: córrelo con la caja cerrada o vuelve a correrlo.
- Costo: 1 lectura por venta del periodo + 1 por resumen.
- Pruebas: `cd scripts && npm test` (funciones puras y una prueba completa contra el emulador).

## Puntos de venta

App: **Tienda → Puntos** (`ui/tienda/PuntosScreen.kt`) y **Tienda → Inventario** (`InventarioScreen.kt`). Web: `/admin/tienda/puntos` e `/admin/tienda/inventario`. Solo admin (el cajero solo elige el punto al abrir su turno).

- **Dinámicos:** el admin da de alta los que quiera (`pos_puntos`), los renombra o los desactiva. No se borran. Siempre queda al menos uno activo. El **Principal** existe aunque no tenga documento.
- **Mismo catálogo, distinto stock:** los productos, precios y costos se comparten; cada producto guarda sus piezas por punto en `existencias.{puntoId}`. El stock mínimo aplica en cada punto. El catálogo muestra el total.
- **Caja por punto:** al abrir el turno el cajero elige el punto (si hay uno solo, no pregunta). Las ventas del turno guardan `puntoId` y bajan `existencias.{punto}` con `increment` (también sin conexión). El corte es del turno, así que cada caja cuadra por separado.
- **Compras:** cada compra elige a qué punto entra; cancelarla resta de ese punto.
- **Traspasos (Inventario):** sale de un punto y entra a otro en una transacción, con dos movimientos (`traspaso_salida` y `traspaso_entrada`). No deja pasar más de lo que hay en el origen.
- **Estadísticas:** cada venta suma también a `puntos.{puntoId}` de su resumen (sin escrituras extra); Estadísticas muestra **Por punto de venta** si hay más de uno.
- **Migración:** los productos de antes solo tienen `stock`, que cuenta como del principal. La primera vez que un admin abre Catálogo o Inventario (app o web), se copian a `existencias.principal` en transacciones. Si un cajero vende un producto de antes, la caja escribe valores fijos (el principal con lo que tenía) para que nazca el mapa.
- **Versiones viejas de la app:** siguen pudiendo bajar `stock`, pero eso ya no cuenta. **Actualiza la app en todos los teléfonos** antes de usar varios puntos.
- Cálculos puros espejo: `data/Puntos.kt` (`PuntosVenta`, `Existencias`, `Categorias`; pruebas `PuntosTest`) y `public/js/admin/tienda/puntos-calc.js` (pruebas `scripts/puntos.test.mjs`, mismos casos). **Si cambias uno, cambia el otro.**

## Catálogo de categorías

- Al dar de alta o editar un producto, la categoría se elige de la lista: las de `pos_config/categorias` (o las base si aún no existe) más las que ya usan los productos.
- Si se escribe una que no está, se guarda como categoría disponible en el mismo batch que el producto. Si ya existe una igual sin importar acentos ni mayúsculas («bebidas» → «Bebidas»), se usa esa.
- **Catálogo → Categorías** lista las categorías con cuántos productos tiene cada una; ahí se agregan y se quitan las que ningún producto usa.

## Turnos y corte de caja

1. **Abrir turno:** sin turno abierto la caja no cobra. El cajero escribe el fondo inicial (efectivo para dar cambio). El turno se busca por cajero, así que sirve en cualquier dispositivo.
2. **Cobrar:** cada venta guarda `turnoId`.
3. **Corte:** el cajero cuenta el efectivo (por denominación o el total) **sin ver lo esperado**. Después la app lee las ventas del turno (`turnoId` + `cajeroId`, también las que siguen sin subirse) y muestra:
   - debe haber = fondo + ventas en efectivo (sin canceladas),
   - diferencia = contado − debe haber (positiva sobra, negativa falta),
   - ventas con tarjeta y transferencia, y canceladas aparte.
4. **Cerrar turno:** guarda el corte en el turno y ya no se puede modificar. El admin lo ve en **Tienda → Cortes**, con el total de faltantes y sobrantes y la tabla **Por cajero** (cortes, cuántos cuadraron, faltó, sobró y neto; `tienda/cortes-calc.js` ↔ `domain/CortesCajeros.kt`, sin lecturas extra).

Las **salidas de efectivo** (gastos pagados con el dinero de la caja) se restan y las **cuotas de equipos y rentas** cobradas en efectivo durante el turno se suman: *debe haber = fondo + ventas en efectivo + cuotas/rentas en efectivo − salidas − pagos a proveedores del cajón*. Por eso lo esperado puede quedar por debajo del fondo. Los cobros se guardan en `cobros` ([COBROS.md](COBROS.md)) y el corte guarda `cobros`, `cobrosCent` y `cobrosEfectivoCent` dentro de `ventas`.

Los pagos a proveedores del cajón (`pos_pagos_proveedor` con `pago: caja`) se guardan en el corte como `pagosProveedor` y `pagosProveedorCent`. El cajero cuenta con botones **+** y **−** por billete y moneda (o escribe el total).

El cálculo está en `data/Pos.kt` (`CorteCaja`) con pruebas en `CorteCajaTest.kt`. Leer las ventas del turno cuesta 1 lectura por ticket, solo al hacer el corte.

Si una venta del turno se cancela **después** del corte, el corte guardado no cambia (refleja lo que había en ese momento).

## Promociones y descuentos

- **Promociones** (Catálogo → **Promociones**, solo admin): «lleva N, paga M» o porcentaje, para toda la tienda, una categoría o un producto, todos los días o solo algunos. La caja las aplica sola. No se suman: a cada producto le toca la que más descuenta. «Lleva N, paga M» cuenta piezas del mismo producto.
- **Descuento al ticket** (Caja → **Descuento**): porcentaje (1 a 99) o pesos, con el **PIN de un admin** (el mismo de las cortesías, con el mismo bloqueo tras 5 fallos). Va sobre lo que queda después de las promociones. Si el ticket cambia, se quita y hay que autorizarlo otra vez. Para no cobrar nada está la cortesía.
- El porcentaje se redondea a 50 centavos. El descuento manual se reparte entre los renglones según su importe, para que productos, categorías y ganancia cuadren con lo cobrado.
- El ticket muestra la promoción bajo su producto y, con descuento, «Subtotal» y «Descuento» antes del total. Ventas muestra lo mismo y quién autorizó. Estadísticas tiene el KPI **Descuentos**.
- Bitácora: `descuento` (en el mismo batch que la venta) y `promocion` (crear, cambiar o quitar).
- Sin costo extra por venta: las promociones son un solo documento que la caja escucha.
- Las reglas revisan que un descuento manual lleve un admin activo con PIN; el PIN y el importe los calcula la caja (igual que en las cortesías).
- Lógica espejo: `data/Promociones.kt` (`PromocionesTest`) ↔ `public/js/admin/tienda/promociones-calc.js` (`scripts/promociones.test.mjs`). Pantallas: `ui/caja/DescuentoDialog.kt` y `ui/tienda/PromocionesDialog.kt` ↔ `caja.html` y `catalogo.html`.

## Leer códigos con la cámara

Botón de cámara en el buscador de la caja y en el campo de código del producto.

- **App:** lector de Google Play Services (`ui/components/LectorCamara.kt`), sin permiso de cámara. La primera vez puede tardar en descargarse.
- **Web:** `public/js/admin/comun/lector-camara.js` usa `BarcodeDetector` del navegador; donde no existe (Safari, Firefox) descarga ZXing al tocar el botón. Pide permiso de cámara y necesita https.
- Un UPC de 12 dígitos leído como EAN de 13 pierde el 0 inicial, y la búsqueda acepta el código con o sin ese 0: `data/Codigos.kt` (`CodigosTest`) ↔ `codigos-calc.js` (`scripts/codigos.test.mjs`).

## Cortesías

Lo que sale de la tienda **sin cobrarse** (por ejemplo, el refresco que toma el jefe) con el **PIN de un admin**. Así baja del inventario sin descuadrarle el corte al cajero. App: botón **Cortesía** del ticket (`ui/caja/CortesiaDialog.kt`) y Cuenta → **PIN de cortesías** (`ui/cuenta/PinCortesiaSeccion.kt`). Web: los mismos en `/admin/tienda/caja` y `/admin/cuenta`.

- **PIN:** cada admin crea el suyo (4 a 6 números, no obvios) en Cuenta. Se guarda en `pos_pines/{uid}` solo como hash **PBKDF2-HMAC-SHA256** (100,000 iteraciones, sal propia). Cualquier admin puede quitar el PIN de otro que lo olvidó. Crear, cambiar o quitar queda en la bitácora (`pin_cortesia`).
- **En la caja:** el cajero arma el ticket, toca **Cortesía**, elige quién autoriza y el admin escribe su PIN (y un motivo opcional). La caja revisa el PIN contra el hash (funciona sin conexión). Tras 5 fallos seguidos se bloquea 1 minuto en ese dispositivo.
- **Se guarda como una venta** con `metodo: cortesia`, `totalCent: 0`, `autorizoId`, `autorizoNombre` y `motivo`, en el mismo batch que baja el stock del punto (y sube `vendidos`), los resúmenes y la entrada `cortesia` de la bitácora.
- **Resúmenes:** una cortesía **no** suma tickets, ventas, piezas vendidas ni métodos; solo `cortesias` y `cortesiasPor.{uid}`. Cancelarla resta eso y regresa el stock, sin contar en `cancelaciones`.
- **Corte:** no toca el efectivo esperado; el turno guarda `cortesias`, `cortesiasUnidades` y `cortesiasCostoCent` en `ventas`, y Cortes lo muestra.
- **Estadísticas:** KPI **Cortesías** (costo y valor) y **Cortesías por quién autorizó**; la **ganancia real** resta su costo. *Resultados* y el *Tablero* también restan su costo (renglón «Cortesías (a costo)», de `pos_resumen_mensual.cortesias.costoCent`) y el libro CSV trae una fila «Cortesías» de tipo Costo.
- **Seguridad:** las reglas exigen total $0, sin pago, y que `autorizoId` sea un admin activo con PIN guardado. Las reglas no pueden calcular PBKDF2, así que el PIN se revisa en la caja: alguien que manipule la app podría saltárselo, pero la cortesía quedaría a nombre de un admin en la bitácora y en Estadísticas.
- Cálculos espejo: `data/Cortesias.kt` y `ResumenPos`/`CorteCaja` (`Pos.kt`), pruebas `CortesiasTest`; web `public/js/admin/tienda/cortesias-calc.js` y `deltasVenta` (`resumen.js`), pruebas `scripts/cortesias.test.mjs`. Mismo vector de prueba del hash en los dos lados.

## Gastos y sueldos

- **Categorías:** insumos, arbitraje, limpieza, mantenimiento, servicios (luz, agua, internet), sueldos, renta y otros.
- **Salida de efectivo (Caja → Salida):** el cajero registra lo que paga con el dinero de la caja durante su turno. Queda con `pago: caja` y el turno, y se resta en su corte. El cajero **no** puede registrar sueldos ni renta.
- **Tienda → Gastos (admin):** gastos del mes con totales por categoría y sueldos por persona. Se registran con fecha (hoy, ayer u otra), categoría, monto y forma de pago. Si el pago salió de la caja, se elige el turno abierto de un cajero y se resta en el corte de ese turno.
- **Sueldos:** se elige a la persona de `pos_personal` (botón **Personal**) y el monto se llena con su sueldo de referencia. Se anota el periodo que cubre.
- **Factura (opcional):** RFC de quien factura y folio fiscal (UUID de 36 caracteres). Se validan igual en la app, la web y las reglas (`ComprasCalc.rfcValido`/`folioFiscalValido` y `compras-calc.js`). Salen en el libro del contador (Resultados).
- **Cancelar:** los gastos no se borran. El admin los cancela y dejan de contar. Si era una salida de un turno ya cortado, ese corte no cambia.
- **Estadísticas:** muestran **Gastos**, **Ganancia real** (ventas − costo de lo vendido − gastos) y **Gastos por categoría**. Los gastos del periodo se leen sueltos (son pocos al mes).

Cálculos en `data/Gastos.kt` (`ResumenGastos`), con pruebas en `GastosTest.kt`. La web `/admin/tienda` tiene las mismas pestañas **Cortes** y **Gastos** (con Personal) y los mismos números en Estadísticas: `resumenGastos` en `public/js/pos/pos-resumen.js` repite el cálculo, así que si cambias uno cambia el otro. Los turnos se abren y se cierran en la Caja (app o web `/admin/tienda/caja`).

## Compras y proveedores

App: **Tienda → Compras** y **Tienda → Proveedores** (`ui/tienda/ComprasScreen.kt`, `NuevaCompraDialog.kt`, `ProveedoresScreen.kt`, `data/ComprasRepository.kt`). Web: `/admin/tienda/compras` y `/admin/tienda/proveedores`. Solo admin.

- **Registrar compra** (una transacción): la compra, la entrada de cada producto (sube `stock`, el `costoCent` del producto pasa a ser el de la compra y queda un movimiento `entrada` con `compraId`) y, si es de contado, su pago completo.
- **A crédito:** nace `pendiente` con `pagadoCent: 0` y `vence` = fecha + días de crédito del proveedor (7 si no tiene). Cada **abono** crea un pago y suma a `pagadoCent` en la misma transacción; al completar el total queda `pagada`.
- **Cuentas por pagar:** se calculan de las compras `pendiente` (pocas). No hay saldo guardado en el proveedor, así no se desajusta.
- **Cancelar compra:** queda `cancelada`, resta el stock que entró (movimiento `compra_cancelada`), cancela sus pagos y va a la bitácora. El costo del producto no se regresa. Un corte ya cerrado no cambia.
- **Cancelar un abono:** el pago queda `cancelado` y la compra vuelve a deber ese monto (bitácora).
- **Gastos:** la mercancía para vender va en Compras, no en Gastos (la ganancia ya resta el costo de lo vendido). Gastos → Insumos lo avisa.
- Cálculos puros duplicados: `data/Compras.kt` (`ComprasCalc`, pruebas `ComprasCalcTest`) y `public/js/admin/tienda/compras-calc.js` (pruebas `scripts/compras.test.mjs`, mismos casos). **Si cambias uno, cambia el otro.**
- Costo: abrir Compras = compras del mes + compras pendientes + proveedores. Registrar una compra = 1 lectura y 2 escrituras por producto, más 1 o 2.

### Pedido sugerido

Botón **Pedido sugerido** en Compras (app: `ui/tienda/PedidoSugeridoDialog.kt`; web: el mismo modal en `/admin/tienda/compras`). Solo admin.

- **Cálculo** (por producto activo): *objetivo* = piezas que se venden en los días que pide el admin (14 por omisión, de 1 a 90; redondeado hacia arriba) + `stockMinimo` × puntos de venta activos; *sugerido* = objetivo − existencias de todos los puntos. Solo salen los que dan más de 0.
- **Ventas:** `productos.{id}.unidades` de los resúmenes mensuales del mes pasado y del actual; el mes actual cuenta hasta hoy y un mes sin resumen no cuenta días. Las cortesías no cuentan (no suman `unidades`).
- **Proveedor:** el de la compra más reciente de cada producto, con las compras que la pantalla ya tiene (mes y pendientes). Los del proveedor elegido van primero; después los que se acaban antes.
- **Crear compra con esto** abre la nueva compra con el proveedor y los renglones (piezas y último costo) ya puestos; ahí se revisa y se registra igual que siempre.
- **Costo:** 2 lecturas (los dos resúmenes mensuales), solo la primera vez que se abre en la pantalla.
- **Urgentes:** los renglones que no llegan a `DIAS_URGENTE` (7) días con lo que hay salen en rojo y arriba se cuentan (`esUrgente`/`cuantosUrgentes` ↔ `PedidoSugerido.urgente`/`cuantosUrgentes`).
- Cálculo espejo: `data/PedidoSugerido.kt` (pruebas `PedidoSugeridoTest`) y `public/js/admin/tienda/pedido-calc.js` (pruebas `scripts/pedido.test.mjs`, mismos casos). **Si cambias uno, cambia el otro.**

## Reglas (`firestore.rules`)

- El catálogo lo leen admin y cajero; solo el admin lo edita. La caja solo puede **bajar** el stock de **un** punto por venta (`existencias.{puntoUltimaVenta}`) y `vendidos` debe subir exactamente lo mismo.
- Puntos de venta: los lee admin y cajero, los escribe el admin (`nombre` de 1 a 40 letras y `activo`); nadie los borra. Un turno solo se abre en un punto activo (o en el principal sin documento).
- `pos_config/categorias` y `pos_config/promociones`: los escribe solo el admin, con un solo campo `lista` (hasta 300 y 50). El cajero lee las promociones.
- Una venta con descuento manual debe llevar `autorizoId` de un admin activo con `pos_pines/{uid}`.
- La caja solo crea ventas a su nombre, con `fecha` del servidor y `estado: ok`. Una cortesía (`metodo: cortesia`) va con total 0, sin pago y autorizada por un admin activo con `pos_pines/{uid}`; su resumen suma 1 a `cortesias.tickets` en vez de `numTickets`.
- `pos_pines`: lo leen admin y cajero; cada admin escribe solo el suyo (`nombre`, `sal` y `hash` en hex, `iteraciones`, `actualizado` del servidor); cualquier admin lo borra. Además, cada venta tiene que ir con sus dos resúmenes en el mismo batch (`ultimaVenta` apunta a ella), y cada resumen solo puede sumar exactamente 1 ticket de una venta que exista.
- Los resúmenes los lee solo el admin. Las ventas las lee el admin, y cada cajero solo las suyas (para su corte). Nadie borra ventas; el admin solo las cancela.
- Gastos: el admin registra cualquiera. El cajero solo salidas del cajón de **su** turno abierto, nunca sueldos ni renta. Un gasto del cajón debe apuntar a un turno abierto y a su cajero. Solo el admin cancela y nadie borra. `pos_personal` es solo del admin.
- Turnos: cada cajero abre y cierra solo los suyos, con `apertura`/`cierre` del servidor y `diferenciaCent` igual a contado − esperado. Un turno cerrado no cambia y nadie los borra.
- Compras y proveedores: solo el admin. Una compra a crédito nace `pendiente` sin pagos y una de contado `pagada` completa; `vence` no puede ser antes de la compra; el proveedor debe existir. Al abonar, `pagadoCent` no pasa del total y el estado tiene que corresponder. Una compra cancelada ya no cambia. Un pago debe ser del mismo proveedor que su compra (que no esté cancelada) y, si es del cajón, de un turno abierto y su cajero, que puede leerlo para su corte. Nada se borra.
- Pruebas: `cd pruebas-reglas && npm test`. La UI de cobrar y del corte tiene pruebas en `CajaUiTest.kt`.

## Sin conexión

La caja (app y panel web) guarda la venta en el dispositivo aunque no haya internet y la sube sola al volver la conexión ("guardada sin conexión; se subirá sola"): se espera al servidor 4 s y, si no responde, sigue. Igual las cortesías, las salidas de efectivo y la apertura del turno. Si al subirse el servidor la rechaza, sale un aviso en rojo. El catálogo también se sirve de la copia local. Mientras no hay red se ve la franja «Sin conexión» en toda la app y el panel. Ver README → «Sin conexión».

## Alta con código de barras (Open Food Facts)

Al dar de alta un producto, el código de barras se busca en [Open Food Facts](https://world.openfoodfacts.org) (base abierta y gratuita, sin clave ni costo). Al escanearlo o terminar de escribirlo (8, 12, 13 o 14 dígitos) se consulta solo; también hay un botón de lupa junto al campo.

- **Solo llena lo que sigue vacío**: nombre (marca + nombre + contenido, por ejemplo "Bimbo Pan blanco 620g"), foto y categoría (Bebidas, Botanas o Dulces cuando la reconoce). El precio, el costo y el stock siempre los pone el admin: Open Food Facts no tiene precios.
- Si el código no está (pasa con productos locales), se avisa y se llena a mano. Sin internet, se avisa y el alta sigue igual.
- La foto se guarda como enlace en `imagenUrl` (no se sube a Firebase). El admin puede pegar otro enlace `https://` o quitarla. Se muestra en el catálogo, el formulario y la caja; la app la guarda en caché (Coil) para verla sin conexión.
- Código: app `data/OpenFoodFacts.kt` (pruebas `OpenFoodFactsTest`), web `public/js/admin/tienda/openfoodfacts.js` (pruebas `scripts/openfoodfacts.test.mjs`, mismos casos). **Si cambias las reglas de una, cambia la otra.**

## Más vendidos en la caja

Con más de 20 productos activos, la caja abre en **Más vendidos**: los 20 con más piezas vendidas (`MasVendidos` en `data/Pos.kt`, pruebas en `MasVendidosTest`). El chip **Todos** muestra el catálogo completo y cada categoría tiene el suyo. Escribir o escanear busca siempre en todo el catálogo (o en la categoría elegida).

- Cada venta suma a `vendidos` en la misma escritura que baja el stock (sin costo extra); cancelar una venta lo resta (app y web). Las reglas solo dejan a la caja subir `vendidos` exactamente lo que bajó el stock.
- La primera vez que un **admin** abre la caja y ningún producto tiene `vendidos`, se llena con las piezas de los resúmenes de los últimos 3 meses (3 lecturas + 1 escritura por producto). El cajero no puede hacerlo porque no lee los resúmenes.

## Pendiente

- **Impresión de ticket:** falta probarla con la impresora real (acentos con la página 850, ancho y corte). Ver [Ticket impreso](#ticket-impreso).

## Ticket impreso

Caja → **Impresora** (app y web): elegir papel (80 o 58 mm), **Imprimir al cobrar**, **Imprimir prueba** y **Reimprimir último ticket**. Los ajustes son de cada dispositivo (app: `SharedPreferences` `impresora_ticket`; web: `localStorage` `impresoraTicket`); no se guardan en Firestore ni cuestan lecturas.

- **Renglones del ticket** (lógica espejo, mismos casos de prueba): `data/Ticket.kt` (`Ticket.lineas`, `TicketTest.kt`) ↔ `public/js/admin/tienda/ticket-calc.js` (`lineasTicket`, `scripts/ticket.test.mjs`). Negocio, punto (si hay varios), folio (últimos 6 caracteres del id de la venta), fecha, cajero, productos, total, piezas y forma de pago, pagó con y cambio. 48 columnas en 80 mm y 32 en 58 mm.
- **App:** impresora térmica **ESC/POS por Bluetooth** (perfil SPP, sin SDK del fabricante), ya vinculada en los ajustes de Android. `EscPos.ticket` arma los bytes (acentos en la página de códigos 850; opción **Sin acentos** si la impresora no la trae) y `data/ImpresoraBluetooth.kt` los manda. Pide el permiso «Dispositivos cercanos» (`BLUETOOTH_CONNECT`, Android 12+). Pantalla: `ui/caja/ImpresoraTicket.kt`.
- **Web:** imprime los mismos renglones como HTML del ancho del papel con la impresora del sistema (USB con su driver), desde un iframe oculto (`ticket-imprimir.js`). El navegador muestra el cuadro de impresión; en Chrome con `--kiosk-printing` sale directo.
- Las cortesías no imprimen ticket.

## Panel web (`/admin`)

Una carpeta por sección y una página por subsección, cada una con su JS:

- Páginas: `public/admin/<sección>/<subsección>.html` (p. ej. `tienda/caja.html`, `cobros/rentas.html`, `partidos/marcador.html`); `index.html` de cada carpeta es la página principal o lleva a la primera subsección.
- JS: `public/js/admin/<sección>/<subsección>.js`, más `datos.js` (Firebase de esa sección). Lo común está en `public/js/admin/comun/`: `marco.js` (sesión, navegación por rol, avisos, tema; la lista de secciones está en `SECCIONES`), `firebase.js`, `liga.js` (torneos, jugadores y jornada), `horarios.js`, `nombres.js`, `formato.js`. Estilos en `public/css/admin.css`.
- Roles: igual que la app. Admin ve todo; árbitro, Partidos y Cuenta; cajero, Caja, Cobros y Cuenta. Una subsección sin `roles` en `SECCIONES` es solo del admin.
- `/pos` redirige a `/admin` (firebase.json).
- Datos de prueba para los emuladores: `node scripts/sembrar-emulador.mjs` (cuentas admin, cajero y árbitro con contraseña `prueba123`, productos y un torneo).

## Desarrollo local

```bash
firebase emulators:start --only auth,firestore,hosting --project cantera-indoor
```

Abre `http://localhost:5050/admin/?emulador`: con `?emulador` la página usa los emuladores locales y no toca la base real.
