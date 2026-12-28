package com.blacklabs.cantera.admin.domain

/**
 * Error junto a su campo: a partir del mensaje de error de un formulario, dice bajo qué campo se pinta
 * (supportingText con isError). Espejo: public/js/admin/comun/campos.js (campoDeError).
 * Pruebas: CamposErrorTest.kt ↔ scripts/campos.test.mjs (mismos casos).
 *
 * Cada formulario pasa los campos que tiene; si el mensaje no es de ninguno (errores del servidor, chips,
 * renglones), regresa null y el error se queda al pie del diálogo.
 */
object CamposError {
    /** (patrón del mensaje, campo). El orden importa: gana el primero que coincide. */
    private val REGLAS: List<Pair<Regex, String>> = listOf(
        // Nombres (producto, proveedor, punto de venta, categoría, usuario, el tuyo)
        Regex("^Escribe (el|tu) nombre") to "nombre",
        Regex("^El nombre es muy largo") to "nombre",
        Regex("^Ya hay un punto de venta con ese nombre") to "nombre",
        Regex("^Esa categoría ya está en el catálogo") to "nombre",
        // Usuarios y contraseñas
        Regex("^(Escribe un correo válido|Ya hay un usuario con ese correo|Ese correo ya tiene una cuenta)") to "email",
        Regex("^(Escribe tu contraseña actual|La contraseña actual no es correcta)") to "actual",
        Regex("^(La contraseña debe tener al menos|La contraseña es muy débil)") to "password",
        Regex("^(Las contraseñas no coinciden|Los PIN no coinciden)") to "confirmacion",
        // PIN de cortesías (crear el tuyo o autorizar en la caja)
        Regex("^(El PIN debe tener|Elige un PIN menos obvio|Escribe el PIN|PIN incorrecto)") to "pin",
        // Catálogo
        Regex("^Escribe un precio válido") to "precio",
        Regex("^El costo no es válido") to "costo",
        Regex("^El stock inicial") to "stock",
        Regex("^El stock mínimo") to "stockMinimo",
        Regex("^Ya hay otro producto con ese código de barras") to "codigo",
        Regex("^La foto debe ser un enlace") to "imagenUrl",
        // Promociones (Catálogo) y descuento con PIN (Caja)
        Regex("^El porcentaje va de") to "porcentaje",
        Regex("^Las piezas que lleva") to "lleva",
        Regex("^Las piezas que paga") to "paga",
        Regex("^(El descuento (va de|es muy chico|debe ser menor)|Escribe de cuánto es el descuento)") to "valor",
        // Inventario (movimiento y traspaso)
        Regex("^(Escribe una cantidad entera|Escribe cuántas piezas pasan)") to "cantidad",
        Regex("^En .+ solo hay \\d+ piezas?\\.$") to "cantidad",
        // Compras, abonos y proveedores
        Regex("^Elige el proveedor") to "proveedor",
        Regex("^Elige una fecha que no sea futura") to "dia",
        Regex("^La fecha de pago no puede ser antes de la compra") to "vence",
        Regex("^(Escribe el monto|El abono es mayor que lo que se debe)") to "monto",
        Regex("^El RFC no tiene el formato correcto") to "rfc",
        Regex("^Los días de crédito") to "diasCredito",
        Regex("^El sueldo no es válido") to "sueldo",
        Regex("^Escribe en qué se gastó") to "descripcion",
        // Renglones de una compra (la lista de productos cuenta como un campo)
        Regex("^(Agrega al menos un producto|Cada producto necesita|Revisa el costo de cada producto|Hay un producto repetido|La compra no puede ser de \\$0)") to "productos",
        Regex("^Elige de qué caja") to "turno",
        Regex("^Elige cómo se pagó") to "pago",
        // WhatsApp del negocio y patrocinadores (Cuenta)
        Regex("^Escribe el número a 10 dígitos") to "telefono",
        Regex("^Pega la dirección del logo") to "imagenUrl",
        Regex("^El enlace debe empezar con https://") to "enlace",
        Regex("^La descripción es muy larga") to "descripcion",
        // Versión de la app (Cuenta)
        Regex("^Escribe el número de versión") to "version",
        Regex("^Escribe la versión como") to "nombre",
        // Rentas y pádel (Cobros)
        Regex("^Escribe a nombre de quién es la renta") to "cliente",
        Regex("^Escribe la hora como") to "inicio",
        Regex("^La renta debe durar entre") to "minutos",
        Regex("^La fecha ya pasó") to "fecha",
        Regex("^El precio no es válido") to "precio",
        Regex("^El precio de .+ no es válido") to "precios",
        Regex("^[^:]+: (escribe las horas como|cierra al menos 1 hora)") to "horario",
    )

    /** Campo de [campos] al que va [error], o null si va al pie. */
    fun campo(error: String?, campos: Collection<String>): String? {
        if (error.isNullOrEmpty()) return null
        val c = REGLAS.firstOrNull { (p, _) -> p.containsMatchIn(error) }?.second ?: return null
        return c.takeIf { it in campos }
    }
}
