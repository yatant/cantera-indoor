# Punto de venta (POS)

| Parte | Dónde | Quién la usa |
|---|---|---|
| **Caja** (cobrar) | App Android, sección **Tienda → Caja** (`CanteraAndroid/…/ui/caja/`) | Cajero y admin |
| **Estadísticas, ventas, catálogo, inventario** | App Android, sección **Tienda** (`…/ui/tienda/`), y web `/pos` (`public/pos/`, `public/js/pos/`) | Solo admin |

**Rol nuevo: `cajero`.** Se da de alta desde la app: Cuenta → Usuarios → Nuevo → Cajero. En la app solo ve Caja (sin las demás pestañas de la Tienda) y Cuenta, y no descarga torneos, jornada ni jugadores. En la web `/pos` no entra: esa página es solo para administradores.

## Colecciones de Firestore

Todos los importes van en **centavos** (enteros): $25.50 se guarda como `2550`. Así las sumas no acumulan errores de decimales.

| Colección | Un documento por | Contenido |
|---|---|---|
| `pos_productos/{id}` | producto | `nombre`, `codigo` (barras), `categoria`, `precioCent`, `costoCent`, `stock`, `stockMinimo`, `activo` |
| `pos_ventas/{id}` | venta (ticket) | `fecha` (servidor), `fechaLocal`, `dia`, `mes`, `hora`, `diaSemana`, `items[]`, `totalCent`, `costoCent`, `unidades`, `metodo`, `cajeroId`, `cajeroNombre`, `estado` (`ok`/`cancelada`), `pagoConCent`, `cambioCent` |
| `pos_resumen_diario/{2026-11-06}` | día | totales del día (ver abajo) |
| `pos_resumen_mensual/{2026-11}` | mes | totales del mes, más `dias`, `diasSemana` y `diaHora` |
| `pos_movimientos/{id}` | entrada, merma o ajuste | `productoId`, `tipo`, `cantidad` (+/−), `stockAntes`, `stockDespues`, `nota`, usuario y fecha |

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
| `cancelaciones` | tickets y dinero cancelados |
| solo mensual: `dias.{01-31}`, `diasSemana.{0-6}`, `diaHora.{dow_h}` | gráfica del mes, mapa de calor día × hora |

Sumar 30 contadores en el mismo documento cuesta **1 escritura**. Cada venta cuesta 3 escrituras más 1 por producto distinto del ticket.

**Lecturas de las estadísticas:** día = 1 resumen (+1 para comparar), semana = 7 (+7), mes = 1 (+1), año = 12 (+12). Nunca se leen ventas sueltas para las estadísticas.

`firestore.indexes.json` excluye de los índices los mapas de contadores y los `items` de cada venta: nunca se buscan por ahí, y así ocupan menos espacio.

**Cancelar** (web → Ventas, solo admin): en una transacción marca el ticket como `cancelada`, resta del resumen de su día y su mes exactamente lo que sumó, cuenta la cancelación y regresa el stock. El cálculo de lo que suma una venta está duplicado en `data/Pos.kt` (`ResumenPos`, y las estadísticas en `domain/EstadisticasPos.kt`) y `public/js/pos/pos-resumen.js` (`deltasVenta`): si cambias uno, cambia el otro.

Si un resumen se desajusta, las ventas de ese día son la fuente de verdad y se puede recalcular a partir de ellas.

## Reglas (`firestore.rules`)

- El catálogo lo leen admin y cajero; solo el admin lo edita. La caja solo puede **bajar** el stock.
- La caja solo crea ventas a su nombre, con `fecha` del servidor y `estado: ok`. Además, cada venta tiene que ir con sus dos resúmenes en el mismo batch (`ultimaVenta` apunta a ella), y cada resumen solo puede sumar exactamente 1 ticket de una venta que exista.
- Ventas y resúmenes los lee solo el admin. Nadie borra ventas; el admin solo las cancela.
- Pruebas: `cd pruebas-reglas && npm test`.

## Sin conexión

La caja guarda la venta en el dispositivo aunque no haya internet y la sube sola al volver la conexión ("guardada sin conexión; se subirá sola"). El catálogo también se sirve de la copia local.

## Pendiente

- **Lector de código de barras:** el buscador de la caja ya acepta cualquier lector USB o Bluetooth que funcione como teclado (escribe el código y manda Enter). Falta, si se quiere, leer con la cámara.
- **Impresión de ticket:** falta elegir la impresora. En el código está marcado con `TODO(ticket)` en `CajaViewModel.kt`.
- Corte de caja por turno.

## Desarrollo local

```bash
firebase emulators:start --only auth,firestore,hosting --project cantera-indoor
```

Abre `http://localhost:5050/pos/?emulador`: con `?emulador` la página usa los emuladores locales y no toca la base real.
