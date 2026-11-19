package com.blacklabs.cantera.admin.ui.tienda

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Pestañas agrupadas de Tienda. Mismos casos que scripts/grupos.test.mjs (agrupar() de la web). */
class PestanasTiendaTest {
    private val todas = PestanaTienda.entries

    @Test
    fun marcaElGrupoDeLaPestanaAbiertaYMuestraSoloSusPestanas() {
        val (grupos, pestanas) = agruparTienda(todas, PestanaTienda.Inventario)
        assertEquals(GrupoTienda.entries, grupos)
        assertEquals(PestanaTienda.Inventario.grupo, GrupoTienda.Productos)
        assertEquals(
            listOf(PestanaTienda.Catalogo, PestanaTienda.Inventario, PestanaTienda.Compras, PestanaTienda.Proveedores),
            pestanas,
        )
    }

    @Test
    fun cadaGrupoLlevaASuPrimeraPestanaOALaUltimaQueAbriste() {
        val recordadas = mapOf(GrupoTienda.Dinero to PestanaTienda.Gastos, GrupoTienda.Productos to PestanaTienda.Caja)
        assertEquals(PestanaTienda.Caja, pestanaDeGrupo(GrupoTienda.Vender, todas, recordadas))
        assertEquals(PestanaTienda.Gastos, pestanaDeGrupo(GrupoTienda.Dinero, todas, recordadas))
        // Una recordada que no es de ese grupo no cuenta
        assertEquals(PestanaTienda.Catalogo, pestanaDeGrupo(GrupoTienda.Productos, todas, recordadas))
    }

    @Test
    fun unGrupoConUnaSolaPestanaNoMuestraLaSegundaFila() {
        val (_, pestanas) = agruparTienda(todas, PestanaTienda.Puntos)
        assertTrue(pestanas.isEmpty())
    }

    @Test
    fun quitaLosGruposSinPestanasPermitidas() {
        val (grupos, pestanas) = agruparTienda(listOf(PestanaTienda.Caja), PestanaTienda.Caja)
        assertEquals(listOf(GrupoTienda.Vender), grupos)
        assertTrue(pestanas.isEmpty())
    }

    @Test
    fun lasPestanasVanEnElOrdenDeSusGrupos() {
        assertEquals(todas.sortedBy { it.grupo.ordinal }, todas)
    }
}
