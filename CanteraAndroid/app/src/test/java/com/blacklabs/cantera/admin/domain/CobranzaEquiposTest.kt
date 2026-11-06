package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Cobro
import com.blacklabs.cantera.admin.data.ConceptoCobro
import com.blacklabs.cantera.admin.data.CuotasTorneo
import com.blacklabs.cantera.admin.data.Equipo
import com.blacklabs.cantera.admin.data.Game
import com.blacklabs.cantera.admin.data.GameTeam
import com.blacklabs.cantera.admin.data.TipoCobro
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class CobranzaEquiposTest {

    private fun game(a: String, b: String) = Game(GameTeam(a, emptyList()), GameTeam(b, emptyList()))

    private val torneo = Torneo(
        id = "t1", nombre = "Liga Otoño", status = TorneoStatus.Activo,
        equipos = listOf(Equipo("Tigres"), Equipo("Leones"), Equipo("Pumas")),
        horariosPermitidos = emptyList(),
        games = listOf(game("Tigres", "Leones"), game("Leones", "Pumas"), game("tigres ", "Pumas")),
        configLiguilla = null,
        cuotas = CuotasTorneo(inscripcionCent = 150_000, arbitrajeCent = 30_000),
    )

    private fun cobro(equipo: String, monto: Long, estado: String = "ok", torneoId: String = "t1", concepto: ConceptoCobro = ConceptoCobro.Abono) = Cobro(
        id = "c$equipo$monto$estado$torneoId", tipo = TipoCobro.Equipo, concepto = concepto, montoCent = monto, metodo = "efectivo",
        dia = "2026-11-06", fechaLocal = "2026-11-06T20:00:00", registradoNombre = "Caja", estado = estado,
        torneoId = torneoId, equipo = equipo,
    )

    @Test
    fun `cargos son inscripcion mas arbitraje por partido jugado, sin importar mayusculas o espacios`() {
        val e = CobranzaEquipos.estados(torneo, emptyList()).associateBy { it.equipo }
        assertEquals(2, e.getValue("Tigres").partidosJugados)
        assertEquals(150_000 + 2 * 30_000L, e.getValue("Tigres").cargosCent)
        assertEquals(2, e.getValue("Leones").partidosJugados)
        assertEquals(2, e.getValue("Pumas").partidosJugados)
    }

    @Test
    fun `los pagos restan y los cancelados u otros torneos no cuentan`() {
        val cobros = listOf(
            cobro("Tigres", 150_000, concepto = ConceptoCobro.Inscripcion),
            cobro("TIGRES", 30_000),
            cobro("Tigres", 99_999, estado = "cancelado"),
            cobro("Tigres", 50_000, torneoId = "otro"),
        )
        val tigres = CobranzaEquipos.estados(torneo, cobros).first { it.equipo == "Tigres" }
        assertEquals(180_000, tigres.pagadoCent)
        assertEquals(30_000, tigres.saldoCent)
        assertEquals(2, tigres.pagos.size)
    }

    @Test
    fun `primero los que mas deben y el saldo a favor no resta del total por cobrar`() {
        val cobros = listOf(cobro("Leones", 300_000), cobro("Pumas", 100_000))
        val estados = CobranzaEquipos.estados(torneo, cobros)
        assertEquals(listOf("Tigres", "Pumas", "Leones"), estados.map { it.equipo })
        val leones = estados.first { it.equipo == "Leones" }
        assertEquals(-90_000, leones.saldoCent)
        assertEquals(210_000 + 110_000L, CobranzaEquipos.porCobrar(estados))
    }

    @Test
    fun `torneo sin cuotas no genera deuda`() {
        val estados = CobranzaEquipos.estados(torneo.copy(cuotas = CuotasTorneo()), emptyList())
        assertTrue(estados.none { it.debe })
    }

    @Test
    fun `el mensaje de adeudos lista solo a los que deben`() {
        val estados = CobranzaEquipos.estados(torneo, listOf(cobro("Leones", 210_000)))
        val texto = CobranzaEquipos.mensajeAdeudos(torneo, estados) { "$${it / 100}" }
        assertTrue("Tigres" in texto && "Pumas" in texto)
        assertTrue("Leones" !in texto)
    }
}
