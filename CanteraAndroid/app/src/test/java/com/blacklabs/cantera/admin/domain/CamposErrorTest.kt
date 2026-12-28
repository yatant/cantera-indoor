package com.blacklabs.cantera.admin.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Mismos casos que scripts/campos.test.mjs. */
class CamposErrorTest {
    private val todos = listOf(
        "nombre", "email", "actual", "password", "confirmacion", "pin", "precio", "costo", "stock", "stockMinimo",
        "codigo", "imagenUrl", "cantidad", "proveedor", "dia", "vence", "monto", "rfc", "diasCredito", "sueldo", "descripcion",
    )

    private val casos = listOf(
        "Escribe el nombre." to "nombre",
        "Escribe tu nombre." to "nombre",
        "Escribe el nombre del producto." to "nombre",
        "Escribe el nombre del proveedor." to "nombre",
        "Escribe el nombre del punto de venta." to "nombre",
        "Escribe el nombre de la categoría." to "nombre",
        "El nombre es muy largo (máximo 40 letras)." to "nombre",
        "Ya hay un punto de venta con ese nombre." to "nombre",
        "Esa categoría ya está en el catálogo." to "nombre",
        "Escribe un correo válido." to "email",
        "Ya hay un usuario con ese correo." to "email",
        "Ese correo ya tiene una cuenta." to "email",
        "Escribe tu contraseña actual." to "actual",
        "La contraseña actual no es correcta." to "actual",
        "La contraseña debe tener al menos 6 caracteres." to "password",
        "La contraseña es muy débil." to "password",
        "Las contraseñas no coinciden." to "confirmacion",
        "Los PIN no coinciden." to "confirmacion",
        "El PIN debe tener de 4 a 6 números." to "pin",
        "Elige un PIN menos obvio (no 1234 ni 0000)." to "pin",
        "Escribe el PIN." to "pin",
        "PIN incorrecto. Te quedan 2 intentos." to "pin",
        "Escribe un precio válido (por ejemplo 25 o 25.50)." to "precio",
        "El costo no es válido." to "costo",
        "El stock inicial debe ser un número entero." to "stock",
        "El stock mínimo debe ser un número entero." to "stockMinimo",
        "Ya hay otro producto con ese código de barras." to "codigo",
        "La foto debe ser un enlace que empiece con https://" to "imagenUrl",
        "Escribe una cantidad entera." to "cantidad",
        "Escribe cuántas piezas pasan (un número entero)." to "cantidad",
        "En Barra cancha solo hay 3 piezas." to "cantidad",
        "En el origen solo hay 1 pieza." to "cantidad",
        "Elige el proveedor." to "proveedor",
        "Elige una fecha que no sea futura." to "dia",
        "La fecha de pago no puede ser antes de la compra." to "vence",
        "Escribe el monto." to "monto",
        "El abono es mayor que lo que se debe." to "monto",
        "El RFC no tiene el formato correcto (12 o 13 caracteres)." to "rfc",
        "Los días de crédito deben ser un número entero entre 0 y 365." to "diasCredito",
        "El sueldo no es válido." to "sueldo",
        "Escribe en qué se gastó." to "descripcion",
        "Elige quién autoriza." to null,
        "Demasiados intentos. Espera 30 s." to null,
        "Agrega al menos un producto." to null,
        "Revisa el costo de cada producto." to null,
        "Elige de qué caja (turno abierto) salió el dinero." to null,
        "Debe quedar al menos un punto de venta activo." to null,
        "No se puede quitar: hay productos con esa categoría." to null,
        "Elige de qué punto sale y a cuál entra." to null,
        "Sin conexión. Intenta de nuevo." to null,
        "" to null,
    )

    @Test fun `cada mensaje va a su campo o al pie`() {
        casos.forEach { (msg, campo) -> assertEquals(msg, campo, CamposError.campo(msg, todos)) }
    }

    @Test fun `si el formulario no tiene ese campo el error se queda al pie`() {
        assertNull(CamposError.campo("Escribe el monto.", listOf("nombre")))
        assertEquals("nombre", CamposError.campo("Escribe el nombre.", listOf("nombre")))
        assertNull(CamposError.campo(null, todos))
    }

    @Test fun `errores de la compra van a su campo (mismos casos en campos test mjs)`() {
        val c = listOf("proveedor", "dia", "productos", "vence", "turno", "pago")
        listOf(
            "Agrega al menos un producto." to "productos",
            "Cada producto necesita una cantidad entera mayor que cero." to "productos",
            "Revisa el costo de cada producto." to "productos",
            "Hay un producto repetido; junta las piezas en un solo renglón." to "productos",
            "La compra no puede ser de \$0." to "productos",
            "Elige de qué caja (turno abierto) salió el dinero." to "turno",
            "Elige cómo se pagó." to "pago",
            "Elige el proveedor." to "proveedor",
            "La fecha de pago no puede ser antes de la compra." to "vence",
            "Sin conexión. Intenta de nuevo." to null,
        ).forEach { (m, campo) -> assertEquals(m, campo, CamposError.campo(m, c)) }
    }

    @Test
    fun `Cuenta, rentas y pádel`() {
        val c = listOf("telefono", "nombre", "imagenUrl", "enlace", "descripcion", "cliente", "inicio", "minutos", "fecha", "precio", "precios", "horario")
        listOf(
            "Escribe el número a 10 dígitos, por ejemplo 627 123 4567." to "telefono",
            "Escribe el nombre del patrocinador." to "nombre",
            "El nombre es muy largo (máximo 40 letras)." to "nombre",
            "Pega la dirección del logo; debe empezar con https://" to "imagenUrl",
            "El enlace debe empezar con https:// (o déjalo vacío)." to "enlace",
            "La descripción es muy larga (máximo 90 letras)." to "descripcion",
            "Caben hasta 12 patrocinadores." to null,
            "Escribe a nombre de quién es la renta." to "cliente",
            "Escribe la hora como 18:00." to "inicio",
            "La renta debe durar entre 30 minutos y 6 horas." to "minutos",
            "El precio no es válido." to "precio",
            "Choca con Liga 19:00–20:00." to null,
            "La fecha ya pasó." to "fecha",
            "El precio de Fútbol rápido no es válido." to "precios",
            "Lunes: escribe las horas como 08:00." to "horario",
            "Sábado: cierra al menos 1 hora después de abrir." to "horario",
            "Sin conexión. Intenta de nuevo." to null,
        ).forEach { (m, esperado) -> assertEquals(m, esperado, CamposError.campo(m, c)) }
    }

    @Test
    fun `promociones y descuento de la caja`() {
        val c = listOf("nombre", "lleva", "paga", "porcentaje", "valor", "pin")
        listOf(
            "El porcentaje va de 1 a 100." to "porcentaje",
            "Las piezas que lleva van de 2 a 20." to "lleva",
            "Las piezas que paga deben ser menos que las que lleva." to "paga",
            "El descuento va de 1 a 99 %." to "valor",
            "Escribe de cuánto es el descuento." to "valor",
            "El descuento es muy chico para este ticket." to "valor",
            "El descuento debe ser menor que el total. Para no cobrar nada usa Cortesía." to "valor",
            "Elige la categoría." to null,
        ).forEach { (m, esperado) -> assertEquals(m, esperado, CamposError.campo(m, c)) }
    }
}
