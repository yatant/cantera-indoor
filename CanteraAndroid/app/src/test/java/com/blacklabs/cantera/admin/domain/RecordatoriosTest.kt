package com.blacklabs.cantera.admin.domain

import org.junit.Assert.assertEquals
import org.junit.Test

/** Mismos casos que scripts/recordatorios.test.mjs del panel. */
class RecordatoriosTest {

    @Test
    fun `fecha larga y meses en espanol sin depender del idioma`() {
        assertEquals("lunes 21 de diciembre", Recordatorios.fechaLarga("2026-12-21"))
        assertEquals("domingo 1 de noviembre", Recordatorios.fechaLarga("2026-11-01"))
        assertEquals("octubre", Recordatorios.nombreMesCorto("2026-10", 2026))
        assertEquals("diciembre 2025", Recordatorios.nombreMesCorto("2025-12", 2026))
    }

    @Test
    fun `pesos con comas y centavos solo si hay`() {
        assertEquals("$1,250", Recordatorios.pesos(125000))
        assertEquals("$1,250.50", Recordatorios.pesos(125050))
        assertEquals("$0", Recordatorios.pesos(0))
        assertEquals("$1,000,000", Recordatorios.pesos(100000000))
    }

    @Test
    fun `recordatorio de renta - saldo, anticipo y pagada`() {
        fun m(cliente: String = "Juan Pérez", precio: Long = 80000, pagado: Long) =
            Recordatorios.mensajeRenta(cliente, "Fútbol 7 vs 7", "2026-12-21", "18:00", "19:00", precio, pagado)
        assertEquals("Hola Juan, te recordamos tu renta en La Cantera Indoor: Fútbol 7 vs 7, lunes 21 de diciembre de 18:00 a 19:00. El total es $800. ¡Te esperamos!", m(pagado = 0))
        assertEquals("Hola Juan, te recordamos tu renta en La Cantera Indoor: Fútbol 7 vs 7, lunes 21 de diciembre de 18:00 a 19:00. Llevas $300 pagados; quedan $500. ¡Te esperamos!", m(pagado = 30000))
        assertEquals("Hola Juan, te recordamos tu renta en La Cantera Indoor: Fútbol 7 vs 7, lunes 21 de diciembre de 18:00 a 19:00. Ya está pagada. ¡Te esperamos!", m(pagado = 90000))
        assertEquals("Hola, te recordamos tu renta en La Cantera Indoor: Fútbol 7 vs 7, lunes 21 de diciembre de 18:00 a 19:00. ¡Te esperamos!", m(cliente = "  ", precio = 0, pagado = 0))
    }

    @Test
    fun `recordatorio de la escuelita - meses que debe y total`() {
        assertEquals("Hola Ana, le escribimos de la escuelita de La Cantera sobre Leo.",
            Recordatorios.mensajeEscuela("Leo", "Ana López", emptyList(), 50000, 2026))
        assertEquals("Hola Ana, le escribimos de la escuelita de La Cantera sobre Leo: tiene pendiente el mes de noviembre ($500 en total). Si ya pagó, por favor ignore este mensaje. ¡Gracias!",
            Recordatorios.mensajeEscuela("Leo", "Ana López", listOf("2026-11"), 50000, 2026))
        assertEquals("Hola, le escribimos de la escuelita de La Cantera sobre Leo: tiene pendiente 3 meses: diciembre 2025, octubre y noviembre. Si ya pagó, por favor ignore este mensaje. ¡Gracias!",
            Recordatorios.mensajeEscuela("Leo", "", listOf("2026-11", "2025-12", "2026-10"), 0, 2026))
    }
}
