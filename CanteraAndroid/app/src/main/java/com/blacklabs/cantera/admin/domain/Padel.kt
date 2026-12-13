package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Cobro
import com.blacklabs.cantera.admin.data.TipoCobro
import java.time.LocalDate

// Rentas de pádel: lógica pura (sin Firebase). Espejo de public/js/admin/cobros/padel-calc.js en el panel web;
// mismos casos de prueba en PadelTest.kt y scripts/padel.test.mjs. Ver COBROS.md → «Rentas de pádel».
//
// `padel_config/general`: { precioHoraCent, horario: { lunes: { abierto, abre: "08:00", cierra: "22:00" }, … } }
// `padel_apartados/{AAAA-MM}`: { mes, apartados: { "<fecha>_<HHMM>_<cancha>": { cancha, fecha, inicio, minutos, nombre, telefono, precioCent, … } } }

/** Las dos canchas de pádel. */
enum class CanchaPadel(val id: String, val nombre: String) {
    Negra("negra", "Negra"),
    Azul("azul", "Azul"),
    ;

    companion object {
        fun de(id: String?) = entries.firstOrNull { it.id == id }
    }
}

/** Días de la semana, de lunes a domingo (claves de `horario`). */
enum class DiaPadel(val id: String, val nombre: String) {
    Lunes("lunes", "Lunes"), Martes("martes", "Martes"), Miercoles("miercoles", "Miércoles"),
    Jueves("jueves", "Jueves"), Viernes("viernes", "Viernes"), Sabado("sabado", "Sábado"),
    Domingo("domingo", "Domingo"),
}

data class HorarioDiaPadel(val abierto: Boolean = true, val abre: String = "08:00", val cierra: String = "22:00") {
    fun toMap(): Map<String, Any> = mapOf("abierto" to abierto, "abre" to abre, "cierra" to cierra)
}

data class ConfigPadel(
    val precioHoraCent: Long = 0,
    val horario: Map<DiaPadel, HorarioDiaPadel> = Padel.horarioPorDefecto(),
    /** false si todavía no existe `padel_config/general` (se usan los valores por defecto). */
    val configurado: Boolean = false,
) {
    fun toMap(): Map<String, Any> = mapOf(
        "precioHoraCent" to precioHoraCent,
        "horario" to DiaPadel.entries.associate { it.id to (horario[it] ?: HorarioDiaPadel()).toMap() },
    )
}

data class ApartadoPadel(
    val id: String,
    val cancha: String,
    /** "2026-11-14". */
    val fecha: String,
    /** "18:00". */
    val inicio: String,
    val minutos: Int = Padel.DURACION_MIN,
    val nombre: String,
    val telefono: String,
    val precioCent: Long = 0,
    val creadoNombre: String = "",
    /**
     * Clave al azar que se pone al apartar: liga los cobros a este apartado y no a otro que antes ocupó
     * la misma hora y se liberó. Vacía en apartados de antes de cobrar el pádel.
     */
    val clave: String = "",
) {
    val nombreCancha get() = CanchaPadel.de(cancha)?.nombre ?: cancha
    val fin: String get() = Padel.textoHora((Padel.minutos(inicio) ?: 0) + minutos)
}

data class CeldaPadel(val cancha: CanchaPadel, val apartado: ApartadoPadel?)
data class RenglonPadel(val hora: String, val fuera: Boolean, val celdas: List<CeldaPadel>)

object Padel {
    /** Por ahora todas las rentas son de 1 hora. */
    const val DURACION_MIN = 60

    private val RE_ABRE = Regex("^([01][0-9]|2[0-3]):[0-5][0-9]$")
    private val RE_CIERRA = Regex("^(([01][0-9]|2[0-3]):[0-5][0-9]|24:00)$")

    fun horarioPorDefecto(): Map<DiaPadel, HorarioDiaPadel> = DiaPadel.entries.associateWith { HorarioDiaPadel() }

    /** "18:30" → 1110; "24:00" → 1440; inválido → null. */
    fun minutos(hora: String?): Int? {
        if (hora == null || !RE_CIERRA.matches(hora)) return null
        val (h, m) = hora.split(":").map { it.toInt() }
        return h * 60 + m
    }

    fun textoHora(min: Int) = "%02d:%02d".format(min / 60, min % 60)

    /** Configuración leída de Firestore con valores por defecto donde falte o no sea válida. */
    fun config(raw: Map<String, Any?>?): ConfigPadel {
        val precio = (raw?.get("precioHoraCent") as? Number)?.toLong()?.takeIf { it >= 0 } ?: 0L
        val horarioRaw = raw?.get("horario") as? Map<*, *>
        val horario = DiaPadel.entries.associateWith { d ->
            val h = horarioRaw?.get(d.id) as? Map<*, *>
            val abre = h?.get("abre") as? String
            val cierra = h?.get("cierra") as? String
            if (h != null && abre != null && cierra != null && RE_ABRE.matches(abre) && RE_CIERRA.matches(cierra)) {
                HorarioDiaPadel(abierto = h["abierto"] != false, abre = abre, cierra = cierra)
            } else HorarioDiaPadel()
        }
        return ConfigPadel(precio, horario, configurado = raw != null)
    }

    /** Error del horario (para no guardarlo) o null. */
    fun errorHorario(horario: Map<DiaPadel, HorarioDiaPadel>): String? {
        for (d in DiaPadel.entries) {
            val h = horario[d] ?: continue
            if (!h.abierto) continue
            if (!RE_ABRE.matches(h.abre) || !RE_CIERRA.matches(h.cierra)) return "${d.nombre}: escribe las horas como 08:00."
            if (minutos(h.cierra)!! - minutos(h.abre)!! < DURACION_MIN) return "${d.nombre}: cierra al menos 1 hora después de abrir."
        }
        return null
    }

    /** "2026-11-16" → Lunes. */
    fun diaDe(fecha: String): DiaPadel = DiaPadel.entries[LocalDate.parse(fecha).dayOfWeek.value - 1]

    /** Horas de inicio de las rentas de ese día según el horario: ["08:00", "09:00", …]. */
    fun horasDelDia(config: ConfigPadel, fecha: String): List<String> {
        val h = config.horario[diaDe(fecha)] ?: return emptyList()
        if (!h.abierto) return emptyList()
        val fin = minutos(h.cierra) ?: return emptyList()
        var t = minutos(h.abre) ?: return emptyList()
        return buildList {
            while (t + DURACION_MIN <= fin) { add(textoHora(t)); t += DURACION_MIN }
        }
    }

    /** Documento del mes donde va una fecha: "2026-11-16" → "2026-11". */
    fun mesDe(fecha: String) = fecha.take(7)

    /** Id del apartado dentro del documento del mes. Uno por cancha y hora: así no se aparta dos veces. */
    fun idApartado(fecha: String, inicio: String, cancha: String) = "${fecha}_${inicio.replace(":", "")}_$cancha"

    /** Solo los dígitos del teléfono. */
    fun limpiarTelefono(t: String) = t.filter { it.isDigit() }

    /** Error de los datos de quien aparta, o null. */
    fun errorApartado(nombre: String, telefono: String): String? {
        if (nombre.isBlank()) return "Escribe el nombre de quien aparta."
        if (limpiarTelefono(telefono).length !in 10..13) return "Escribe un teléfono de 10 dígitos."
        return null
    }

    /** Campo al que va el error de [errorApartado]: "nombre", "telefono" o null. Espejo: campoApartadoPadel. */
    fun campoApartado(nombre: String, telefono: String): String? = when {
        nombre.isBlank() -> "nombre"
        limpiarTelefono(telefono).length !in 10..13 -> "telefono"
        else -> null
    }

    /** Apartados del documento del mes, ordenados por fecha, hora y cancha. */
    fun apartados(datos: Map<String, Any?>?): List<ApartadoPadel> =
        (datos?.get("apartados") as? Map<*, *>).orEmpty().mapNotNull { (k, v) ->
            val id = k as? String ?: return@mapNotNull null
            val a = v as? Map<*, *> ?: return@mapNotNull null
            ApartadoPadel(
                id = id,
                cancha = a["cancha"] as? String ?: "",
                fecha = a["fecha"] as? String ?: "",
                inicio = a["inicio"] as? String ?: "00:00",
                minutos = (a["minutos"] as? Number)?.toInt() ?: DURACION_MIN,
                nombre = a["nombre"] as? String ?: "",
                telefono = a["telefono"] as? String ?: "",
                precioCent = (a["precioCent"] as? Number)?.toLong() ?: 0,
                creadoNombre = a["creadoNombre"] as? String ?: "",
                clave = a["clave"] as? String ?: "",
            )
        }.sortedWith(
            compareBy<ApartadoPadel>({ it.fecha }, { it.inicio })
                .thenBy { a -> CanchaPadel.entries.indexOfFirst { it.id == a.cancha } },
        )

    /** "2026-11-14_1800_negra" → "18:00 cancha Negra" (para recibos y el libro del mes); "" si no se entiende. */
    fun horaYCancha(padelId: String?): String {
        val partes = padelId?.split("_") ?: return ""
        if (partes.size != 3 || partes[1].length != 4) return ""
        val cancha = CanchaPadel.de(partes[2])?.nombre ?: partes[2]
        return "${partes[1].take(2)}:${partes[1].drop(2)} cancha $cancha"
    }

    /**
     * ¿El cobro es de este apartado? Mismo id (fecha, hora y cancha) y, si el apartado tiene clave, la misma
     * clave: así un apartado nuevo en una hora ya liberada no hereda los pagos del anterior.
     */
    fun esCobroDe(a: ApartadoPadel, padelId: String?, padelClave: String): Boolean =
        padelId == a.id && (a.clave.isEmpty() || padelClave == a.clave)

    /** Pagado de cada apartado (id → centavos), con los cobros de pádel no cancelados. */
    fun pagadoPorApartado(apartados: List<ApartadoPadel>, cobros: List<Cobro>): Map<String, Long> {
        val ok = cobros.filter { it.tipo == TipoCobro.Padel && !it.cancelado }
        return apartados.associate { a -> a.id to ok.filter { esCobroDe(a, it.padelId, it.padelClave) }.sumOf { it.montoCent } }
            .filterValues { it > 0 }
    }

    /** Lo que falta por pagar de un apartado (0 si ya pagó o no tiene precio). */
    fun falta(a: ApartadoPadel, pagadoCent: Long) = (a.precioCent - pagadoCent).coerceAtLeast(0)

    /** Clave nueva para un apartado: 8 letras y números al azar. */
    fun nuevaClave(): String = java.util.UUID.randomUUID().toString().replace("-", "").take(8)

    /**
     * Tabla del día: un renglón por hora con una celda por cancha (el apartado o null).
     * Incluye horas fuera del horario si ahí hay un apartado (p. ej. si después se cambió el horario).
     */
    fun tablaDelDia(config: ConfigPadel, apartados: List<ApartadoPadel>, fecha: String): List<RenglonPadel> {
        val delDia = apartados.filter { it.fecha == fecha }
        val delHorario = horasDelDia(config, fecha)
        val horas = (delHorario + delDia.map { it.inicio }).distinct().sorted()
        return horas.map { hora ->
            RenglonPadel(
                hora = hora,
                fuera = hora !in delHorario,
                celdas = CanchaPadel.entries.map { c -> CeldaPadel(c, delDia.firstOrNull { it.inicio == hora && it.cancha == c.id }) },
            )
        }
    }
}
