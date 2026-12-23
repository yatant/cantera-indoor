package com.blacklabs.cantera.admin.data

import java.time.LocalDate
import java.time.YearMonth

// Escuelita de fútbol: alumnos y pagos de la inscripción mensual. Ver ESCUELA.md en la raíz del repo.
// Importes en centavos, como en el punto de venta.

/** Alumno (`escuela_alumnos/{id}`). [mesAlta] ("2026-09") es desde cuándo se le cobra. */
data class Alumno(
    val id: String,
    val nombre: String,
    val anioNacimiento: Int,
    val mesAlta: String,
    val tutor: String = "",
    val telefono: String = "",
    val activo: Boolean = true,
) {
    fun edadEn(anio: Int) = anio - anioNacimiento
}

fun alumnoFrom(id: String, d: Map<String, Any?>) = Alumno(
    id = id,
    nombre = d["nombre"] as? String ?: "",
    anioNacimiento = (d["anioNacimiento"] as? Number)?.toInt() ?: 0,
    mesAlta = d["mesAlta"] as? String ?: "",
    tutor = d["tutor"] as? String ?: "",
    telefono = d["telefono"] as? String ?: "",
    activo = d["activo"] as? Boolean ?: true,
)

/** Pago de un mes (dentro de `escuela_pagos/{mes}`, en `pagos.{alumnoId}`). [fecha] = "2026-11-03". */
data class PagoMes(
    val montoCent: Long,
    val metodo: String,
    val fecha: String,
    val nota: String = "",
    val registradoPor: String = "",
) {
    fun toMap() = mapOf(
        "montoCent" to montoCent, "metodo" to metodo, "fecha" to fecha, "nota" to nota, "registradoPor" to registradoPor,
    )
}

/** Pagos del documento `escuela_pagos/{mes}`: alumnoId → pago. */
fun pagosFrom(d: Map<String, Any?>?): Map<String, PagoMes> =
    (d?.get("pagos") as? Map<*, *>).orEmpty().mapNotNull { (k, v) ->
        val id = k as? String ?: return@mapNotNull null
        val m = v as? Map<*, *> ?: return@mapNotNull null
        id to PagoMes(
            montoCent = (m["montoCent"] as? Number)?.toLong() ?: 0,
            metodo = m["metodo"] as? String ?: "",
            fecha = m["fecha"] as? String ?: "",
            nota = m["nota"] as? String ?: "",
            registradoPor = m["registradoPor"] as? String ?: "",
        )
    }.toMap()

/** Cuota mensual y día del mes hasta el que se puede pagar sin quedar vencido (`escuela_config/general`). */
data class ConfigEscuela(val cuotaCent: Long = 0, val diaLimite: Int = 10)

fun configEscuelaFrom(d: Map<String, Any?>?) = ConfigEscuela(
    cuotaCent = (d?.get("cuotaCent") as? Number)?.toLong() ?: 0,
    diaLimite = ((d?.get("diaLimite") as? Number)?.toInt() ?: 10).coerceIn(1, 28),
)

enum class EstadoPago { Pagado, Pendiente, Vencido, NoAplica }

/** Cómo va un alumno en un mes, y cuántos meses debe en total (hasta hoy). */
data class SituacionAlumno(
    val alumno: Alumno,
    val estado: EstadoPago,
    val pago: PagoMes?,
    /** Meses vencidos sin pagar (de los cargados), del más viejo al más nuevo. */
    val mesesQueDebe: List<String>,
)

/** Alumnos de un año de nacimiento inscritos en el mes y cuántos faltan de pagar. */
data class CategoriaEscuela(val anio: Int, val inscritos: Int, val faltan: Int)

object Cobranza {

    /**
     * Inscritos del mes por categoría (año de nacimiento), de la más grande (año menor) a la más chica.
     * Sin lecturas: usa las situaciones ya calculadas. Igual que categoriasEscuela del panel.
     */
    fun categorias(situaciones: List<SituacionAlumno>): List<CategoriaEscuela> =
        situaciones.filter { it.estado != EstadoPago.NoAplica }
            .groupBy { it.alumno.anioNacimiento }
            .map { (anio, l) -> CategoriaEscuela(anio, l.size, l.count { it.estado != EstadoPago.Pagado }) }
            .sortedBy { it.anio }

    /** Si un mes ya venció hoy: meses pasados siempre; el mes actual, después del día límite. */
    fun vencido(mes: YearMonth, hoy: LocalDate, diaLimite: Int): Boolean {
        val actual = YearMonth.from(hoy)
        return mes < actual || (mes == actual && hoy.dayOfMonth > diaLimite)
    }

    fun estado(a: Alumno, mes: YearMonth, pagos: Map<String, PagoMes>, hoy: LocalDate, diaLimite: Int): EstadoPago = when {
        !a.activo -> EstadoPago.NoAplica
        a.mesAlta.isNotEmpty() && mes.toString() < a.mesAlta -> EstadoPago.NoAplica
        pagos.containsKey(a.id) -> EstadoPago.Pagado
        vencido(mes, hoy, diaLimite) -> EstadoPago.Vencido
        else -> EstadoPago.Pendiente
    }

    /**
     * Meses vencidos sin pagar de [a] entre los cargados en [pagosPorMes] (mes "2026-11" → pagos).
     * Solo cuenta desde su mes de alta y los meses que ya vencieron hoy.
     */
    fun mesesQueDebe(a: Alumno, pagosPorMes: Map<String, Map<String, PagoMes>>, meses: List<YearMonth>, hoy: LocalDate, diaLimite: Int): List<String> {
        if (!a.activo) return emptyList()
        return meses.sorted()
            .filter { m -> (a.mesAlta.isEmpty() || m.toString() >= a.mesAlta) && vencido(m, hoy, diaLimite) }
            .filter { m -> pagosPorMes[m.toString()]?.containsKey(a.id) != true }
            .map { it.toString() }
    }

    /** Los [n] meses que terminan en el mes de [hoy] (para calcular adeudos). */
    fun ventana(hoy: LocalDate, n: Int = 12): List<YearMonth> {
        val actual = YearMonth.from(hoy)
        return (n - 1 downTo 0).map { actual.minusMonths(it.toLong()) }
    }

    fun situaciones(
        alumnos: List<Alumno>,
        mes: YearMonth,
        pagosMes: Map<String, PagoMes>,
        pagosPorMes: Map<String, Map<String, PagoMes>>,
        hoy: LocalDate,
        diaLimite: Int,
    ): List<SituacionAlumno> {
        val meses = ventana(hoy)
        return alumnos.map { a ->
            SituacionAlumno(a, estado(a, mes, pagosMes, hoy, diaLimite), pagosMes[a.id], mesesQueDebe(a, pagosPorMes, meses, hoy, diaLimite))
        }
    }
}

// ---------- Validación de los formularios (espejo de public/js/admin/escuela/validar.js) ----------

/** Error de un formulario con el campo al que va, para pintarlo junto a él. */
data class ErrorCampo(val campo: String, val error: String)

/** [nombre] y [anio] (año de nacimiento) contra [anioActual]: hasta 25 años de edad. null si está bien. */
fun validarAlumno(nombre: String, anio: Int?, anioActual: Int): ErrorCampo? = when {
    nombre.isBlank() -> ErrorCampo("nombre", "Escribe el nombre.")
    anio == null || anio !in (anioActual - 25)..anioActual -> ErrorCampo("anio", "Escribe un año de nacimiento válido (por ejemplo 2016).")
    else -> null
}

/** Monto del pago de un mes en centavos (null si no se pudo leer). */
fun validarPago(montoCent: Long?): ErrorCampo? =
    if (montoCent == null || montoCent <= 0) ErrorCampo("monto", "Escribe el monto pagado.") else null

/** Cuota mensual en centavos (null si no se pudo leer) y día límite de pago (1 a 28). */
fun validarCuota(cuotaCent: Long?, dia: Int?): ErrorCampo? = when {
    cuotaCent == null || cuotaCent < 0 -> ErrorCampo("monto", "Escribe la cuota mensual.")
    dia == null || dia !in 1..28 -> ErrorCampo("dia", "El día límite debe ser del 1 al 28.")
    else -> null
}
