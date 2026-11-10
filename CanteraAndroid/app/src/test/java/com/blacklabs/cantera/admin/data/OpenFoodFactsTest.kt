package com.blacklabs.cantera.admin.data

import android.app.Application
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/** Respuestas reales de Open Food Facts (recortadas) → lo que se llena en el catálogo. Robolectric por org.json. */
@RunWith(AndroidJUnit4::class)
@Config(application = Application::class, sdk = [35])
class OpenFoodFactsTest {

    @Test fun refrescoEncontrado() {
        val p = OpenFoodFacts.parsear(
            """{"code":"75007614","product":{"brands":"Coca-Cola","categories_tags":["en:beverages","en:sodas"],
            "image_front_url":"https://images.openfoodfacts.org/images/products/750/076/14/front_es.4.400.jpg",
            "product_name":"Coca cola","product_name_es":"Coca cola","quantity":"600ml"},"status":1}""",
        )!!
        assertEquals("Coca cola 600ml", p.nombre)
        assertEquals("Bebidas", p.categoria)
        assertEquals("https://images.openfoodfacts.org/images/products/750/076/14/front_es.4.400.jpg", p.imagenUrl)
    }

    @Test fun marcaAlInicioSiElNombreNoLaTrae() {
        val p = OpenFoodFacts.parsear(
            """{"product":{"brands":"Bimbo","categories_tags":["en:breads"],"image_url":"https://img/x.jpg",
            "product_name":"Pan blanco","quantity":"620g"},"status":1}""",
        )!!
        assertEquals("Bimbo Pan blanco 620g", p.nombre)
        assertNull(p.categoria)
        assertEquals("https://img/x.jpg", p.imagenUrl)
    }

    @Test fun variasMarcasUsaLaPrimera() {
        assertEquals(
            "Botana Sabritas Cheetos Xtra 240 g",
            OpenFoodFacts.sugerirNombre("Botana Sabritas Cheetos Xtra", "Cheetos,Sabritas", "240 g"),
        )
    }

    @Test fun noEncontradoOSinNombre() {
        assertNull(OpenFoodFacts.parsear("""{"code":"7500478014286","status":0,"status_verbose":"product not found"}"""))
        assertNull(OpenFoodFacts.parsear("""{"product":{"brands":"Coca-Cola","quantity":"600ml"},"status":1}"""))
    }

    @Test fun imagenSoloHttps() {
        val p = OpenFoodFacts.parsear("""{"product":{"product_name":"Agua","image_url":"http://img/x.jpg"},"status":1}""")!!
        assertEquals("", p.imagenUrl)
    }

    @Test fun marcaYContenidoSinImportarEspaciosNiGuiones() {
        assertEquals("Coca cola 600ml", OpenFoodFacts.sugerirNombre("Coca cola", "Coca-Cola", "600ml"))
        assertEquals("Ciel Agua 600 ml", OpenFoodFacts.sugerirNombre("Agua 600 ml", "Ciel", "600ml"))
    }

    @Test fun nombreRecortadoAlMaximo() {
        val largo = "x".repeat(120)
        assertEquals(OpenFoodFacts.MAX_NOMBRE, OpenFoodFacts.sugerirNombre(largo, "", "").length)
    }

    @Test fun categorias() {
        assertEquals("Botanas", OpenFoodFacts.categoriaDe(listOf("en:snacks", "en:salty-snacks")))
        assertEquals("Dulces", OpenFoodFacts.categoriaDe(listOf("en:sweet-snacks", "en:candies")))
        assertNull(OpenFoodFacts.categoriaDe(listOf("en:plant-based-foods-and-beverages")))
    }

    @Test fun codigos() {
        assertTrue(OpenFoodFacts.codigoValido("75007614"))
        assertTrue(OpenFoodFacts.codigoValido("7501055300075"))
        assertFalse(OpenFoodFacts.codigoValido("12345"))
        assertFalse(OpenFoodFacts.codigoValido("75010553000AB"))
    }
}
