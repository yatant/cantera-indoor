package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.PartidoSemana
import com.blacklabs.cantera.admin.data.Renta
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.LocalDate
import java.time.YearMonth

/** Mismos casos que scripts/ocupacion.test.mjs (public/js/admin/cobros/ocupacion-calc.js). Si cambias uno, cambia el otro. */
class OcupacionCanchasTest {

    private val esquema = mapOf("Lunes" to listOf("18:00", "19:00"), "Martes" to listOf("20:00"))
    private val hoy = LocalDate.parse("2026-11-03")

    private fun partido(key: String, local: String, visitor: String?) = PartidoSemana(key, local, visitor, "t1", "Liga")
    private fun renta(cancha: String, fecha: String, inicio: String, minutos: Int, precio: Long, estado: String = "apartada") =
        Renta(id = "$cancha$fecha$inicio", canchaId = cancha, fecha = fecha, inicio = inicio, minutos = minutos, cliente = "X", precioCent = precio, estado = estado)
    private fun apartado(cancha: String, fecha: String, inicio: String) =
        ApartadoPadel(id = "$fecha$inicio$cancha", cancha = cancha, fecha = fecha, inicio = inicio, minutos = 60, nombre = "X", telefono = "1", precioCent = 30000)

    @Test
    fun `dias del periodo, el mes en curso hasta hoy, los demas completos`() {
        assertEquals(listOf("2026-11-01", "2026-11-02", "2026-11-03"), OcupacionCanchas.diasDelPeriodo(YearMonth.parse("2026-11"), hoy))
        assertEquals(31, OcupacionCanchas.diasDelPeriodo(YearMonth.parse("2026-10"), hoy).size)
        assertEquals(29, OcupacionCanchas.diasDelPeriodo(YearMonth.parse("2028-02"), hoy).size)
    }

    @Test
    fun `semanas que tocan los dias, tambien la que empieza el mes anterior`() {
        assertEquals(listOf("2026-11-01", "2026-11-08"), OcupacionCanchas.domingosDe(listOf("2026-11-01", "2026-11-02", "2026-11-08")))
        assertEquals(listOf("2026-10-25"), OcupacionCanchas.domingosDe(listOf("2026-10-31")))
        assertEquals(0, OcupacionCanchas.indiceDia("2026-11-02"))
        assertEquals(6, OcupacionCanchas.indiceDia("2026-11-01"))
    }

    @Test
    fun `horarios, ventana del dia, duracion de un partido y union de intervalos`() {
        assertEquals(1080 to 1190, OcupacionCanchas.ventanaFutbol("Lunes", esquema))
        assertNull(OcupacionCanchas.ventanaFutbol("Jueves", esquema))
        assertEquals(1080 to 1140, OcupacionCanchas.intervaloSlot("Lunes", "18:00", esquema))
        assertEquals(1140 to 1190, OcupacionCanchas.intervaloSlot("Lunes", "19:00", esquema))
        assertEquals(35 to 5, OcupacionCanchas.unionMinutos(listOf(10 to 30, 20 to 40, 50 to 60), 0 to 55))
        assertEquals(0 to 20, OcupacionCanchas.unionMinutos(listOf(10 to 30), null))
        assertEquals(480 to 600, OcupacionCanchas.ventanaPadel(HorarioDiaPadel(true, "08:00", "10:30")))
        assertEquals(1320 to 1440, OcupacionCanchas.ventanaPadel(HorarioDiaPadel(true, "22:00", "24:00")))
        assertNull(OcupacionCanchas.ventanaPadel(HorarioDiaPadel(false, "08:00", "22:00")))
        assertNull(OcupacionCanchas.ventanaPadel(HorarioDiaPadel(true, "08:00", "08:30")))
    }

    @Test
    fun `ocupacion por cancha, liga, rentas, fuera de horario, padel y total`() {
        val r = OcupacionCanchas.calcular(
            dias = OcupacionCanchas.diasDelPeriodo(YearMonth.parse("2026-11"), hoy), // domingo 1, lunes 2 y martes 3
            esquema = esquema,
            canchas = listOf(OcupacionCanchas.Cancha("rapido", "Rápido"), OcupacionCanchas.Cancha("f7", "F7")),
            jornadas = listOf(
                OcupacionCanchas.Jornada(
                    "rapido", "2026-11-01",
                    mapOf(
                        "Lunes-18:00" to partido("Lunes-18:00", "A", "B"),
                        "Lunes-19:00" to partido("Lunes-19:00", "C", null),
                        "Martes-20:00" to partido("Martes-20:00", "D", "E"),
                    ),
                ),
            ),
            rentas = listOf(
                renta("rapido", "2026-11-02", "19:00", 60, 50000),
                renta("rapido", "2026-11-01", "10:00", 120, 80000),
                renta("rapido", "2026-11-03", "20:00", 60, 99999, "cancelada"),
                renta("f7", "2026-11-03", "20:30", 30, 20000),
                renta("f7", "2026-11-10", "20:00", 60, 99999),
            ),
            padel = OcupacionCanchas.Padel(
                canchas = listOf(OcupacionCanchas.Cancha("negra", "Negra"), OcupacionCanchas.Cancha("azul", "Azul")),
                horario = mapOf(
                    DiaPadel.Lunes to HorarioDiaPadel(true, "08:00", "10:30"),
                    DiaPadel.Martes to HorarioDiaPadel(false, "08:00", "22:00"),
                    DiaPadel.Domingo to HorarioDiaPadel(true, "22:00", "24:00"),
                ),
                apartados = listOf(apartado("negra", "2026-11-02", "08:00"), apartado("negra", "2026-11-01", "22:00"), apartado("azul", "2026-11-03", "09:00")),
            ),
        )
        val (rapido, f7, negra, azul) = r.canchas
        assertEquals(listOf("rapido" to "futbol", "f7" to "futbol", "negra" to "padel", "azul" to "padel"), r.canchas.map { it.id to it.tipo })

        // Rápido: lunes 110 min de horario, ocupado todo (partido 18:00 + renta 19:00, que se pasa 10 min);
        // martes 50 de 50; el domingo no hay horario y la renta cuenta como fuera de horario
        assertEquals(160, rapido.horarioMin)
        assertEquals(110, rapido.ligaMin)
        assertEquals(180, rapido.rentaMin)
        assertEquals(160, rapido.ocupadoMin)
        assertEquals(130, rapido.fueraMin)
        assertEquals(100, rapido.pct)
        assertEquals(130000L, rapido.ingresosCent)
        assertEquals(43333L, rapido.rentaHoraCent)
        assertEquals(OcupacionCanchas.Dia(110, 110), rapido.dias[0])
        assertEquals(100, rapido.dias[0].pct)
        assertEquals(OcupacionCanchas.Dia(50, 50), rapido.dias[1])
        assertEquals(OcupacionCanchas.Dia(0, 0), rapido.dias[6])
        assertNull(rapido.dias[6].pct)

        // F7: sin jornada; la renta del martes entra 20 min en el horario
        assertEquals(160, f7.horarioMin)
        assertEquals(0, f7.ligaMin)
        assertEquals(20, f7.ocupadoMin)
        assertEquals(10, f7.fueraMin)
        assertEquals(13, f7.pct)
        assertEquals(20000L, f7.ingresosCent)
        assertEquals(40000L, f7.rentaHoraCent)

        // Pádel: lunes 2 horas (10:30 se redondea a 10:00), martes cerrado, domingo 22–24
        assertEquals(240, negra.horarioMin)
        assertEquals(120, negra.ocupadoMin)
        assertEquals(50, negra.pct)
        assertEquals(60000L, negra.ingresosCent)
        assertEquals(30000L, negra.rentaHoraCent)
        assertEquals(240, azul.horarioMin)
        assertEquals(0, azul.ocupadoMin)
        assertEquals(60, azul.fueraMin)
        assertEquals(0, azul.pct)
        assertEquals(30000L, azul.ingresosCent)

        assertEquals(OcupacionCanchas.Total(800, 300, 240000), r.total)
        assertEquals(38, r.total.pct)
    }

    @Test
    fun `sin datos, horario completo y nada ocupado`() {
        val r = OcupacionCanchas.calcular(listOf("2026-11-02"), esquema, listOf(OcupacionCanchas.Cancha("rapido", "Rápido")))
        assertEquals(0, r.canchas[0].pct)
        assertNull(r.canchas[0].rentaHoraCent)
        assertEquals(OcupacionCanchas.Total(110, 0, 0), r.total)
        assertEquals(0, r.total.pct)
        assertNull(OcupacionCanchas.calcular(emptyList(), esquema).total.pct)
    }
}
