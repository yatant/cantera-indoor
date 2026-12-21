# Escuelita de fútbol

Sección **Escuela** de la app Android (solo administradores; en teléfonos está en **Más**). Código en `CanteraAndroid/…/ui/escuela/`, `data/Escuela.kt` y `data/EscuelaRepository.kt`.

## Colecciones de Firestore (solo las lee y escribe el admin: son datos de menores)

| Colección | Un documento por | Contenido |
|---|---|---|
| `escuela_alumnos/{id}` | niño o niña | `nombre`, `anioNacimiento`, `mesAlta` ("2026-09", desde cuándo se le cobra), `tutor` y `telefono` (opcionales), `activo` |
| `escuela_pagos/{2026-11}` | mes | `pagos.{alumnoId}`: `montoCent`, `metodo`, `fecha`, `nota`, `registradoPor` |
| `escuela_config/general` | — | `cuotaCent` (cuota mensual) y `diaLimite` (1–28) |

Los importes van en centavos. Como los pagos de un mes están en un solo documento, saber quién pagó un mes cuesta **1 lectura**; la app lee los últimos 12 meses (12 lecturas) para calcular cuántos meses debe cada quien.

## Quién falta de pagar

Para el mes elegido, cada alumno activo e inscrito queda como:

- **Pagado**: tiene pago registrado ese mes.
- **Pendiente**: no ha pagado, pero aún no pasa el día límite.
- **Vencido**: no pagó y el mes ya pasó, o ya pasó el día límite del mes actual.

Además, cada alumno muestra los otros meses vencidos que debe (desde su mes de alta, de los últimos 12). El filtro **Faltan** ordena primero a quien más meses debe. El botón de compartir manda la lista de pendientes por WhatsApp u otra app. El WhatsApp al tutor, si el alumno debe meses, dice cuáles y el total con la cuota actual («Recordar pago»; `mensajeEscuela` ↔ `Recordatorios.mensajeEscuela`). Con alumnos de varios años sale un filtro por **categoría** (año de nacimiento) con inscritos y cuántos faltan (`escuela/categorias.js` ↔ `Cobranza.categorias`). Dar de baja a un alumno (desmarcar "Inscrito") hace que ya no se le cobre.

En el detalle de un alumno que ya pagó, **Enviar recibo** comparte una imagen del recibo (folio `E{mes}-{alumno}`). **Quitar pago** queda en la bitácora con el monto ([COBROS.md](COBROS.md)). Los pagos del mes cuentan en el estado de resultados (Tienda → Resultados).

El cálculo está en `Cobranza` (`data/Escuela.kt`), con pruebas en `CobranzaTest`.
