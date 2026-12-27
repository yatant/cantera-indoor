package com.blacklabs.cantera.admin.domain

/** Un error de la web en un día (`errores_web/{día_huella}`). Los escribe public/js/errores-web-enviar.js. */
data class ErrorWebDia(
    val id: String, val dia: String, val mensaje: String, val origen: String, val pagina: String, val navegador: String, val veces: Long,
) {
    companion object {
        fun de(id: String, d: Map<String, Any?>) = ErrorWebDia(
            id = id, dia = d["dia"] as? String ?: "", mensaje = d["mensaje"] as? String ?: "", origen = d["origen"] as? String ?: "",
            pagina = d["pagina"] as? String ?: "", navegador = d["navegador"] as? String ?: "", veces = (d["veces"] as? Number)?.toLong() ?: 0,
        )
    }
}

/** El mismo error en todos sus días. */
data class ErrorWeb(
    val ids: List<String>, val mensaje: String, val origen: String, val pagina: String, val navegador: String,
    val veces: Long, val dias: Int, val ultimoDia: String,
)

object ErroresWeb {
    /** Une los del mismo error, el más reciente primero. Espejo de agruparErrores (public/js/errores-web-calc.js). */
    fun agrupar(docs: List<ErrorWebDia>): List<ErrorWeb> = docs.sortedByDescending { it.dia }
        .groupBy { Triple(it.mensaje, it.origen, it.pagina) }.values
        .map { g ->
            val u = g.first()
            ErrorWeb(g.map { it.id }, u.mensaje, u.origen, u.pagina, u.navegador, g.sumOf { it.veces }, g.size, u.dia)
        }
        .sortedWith(compareByDescending<ErrorWeb> { it.ultimoDia }.thenByDescending { it.veces })
}
