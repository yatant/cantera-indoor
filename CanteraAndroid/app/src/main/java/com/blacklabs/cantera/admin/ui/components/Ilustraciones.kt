package com.blacklabs.cantera.admin.ui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.semantics.clearAndSetSemantics
import com.blacklabs.cantera.admin.ui.theme.Amber500
import com.blacklabs.cantera.admin.ui.theme.Emerald500
import kotlin.math.sin

/*
 * Ilustraciones en lugar de iconos sólidos (inicio de sesión, «Sin acceso», Torneos vacío).
 * Espejo del panel web: public/js/admin/comun/ilustraciones.js. Mismas figuras, mismas coordenadas
 * (viewBox de la web) y los mismos trazos SVG, leídos con PathParser.
 */

/** Dibujos disponibles (mismos nombres que en la web: cancha, candado, trofeo). */
enum class Dibujo(val ancho: Float, val alto: Float) { Cancha(320f, 190f), Candado(200f, 190f), Trofeo(200f, 190f) }

private val Local = Color(0xFF0EA5E9)
private val Visitante = Color(0xFFD946EF)
private val Vivo = Color(0xFFE5172F)

private fun trazo(d: String): Path = PathParser().parsePathString(d).toPath()

/** Pieza de confeti: x, y, círculo o cuadro, color, tamaño y giro (como `confeti()` en la web). */
private class Pieza(val x: Float, val y: Float, val circulo: Boolean, val color: Color, val t: Float, val giro: Float = 0f)

private fun DrawScope.confeti(piezas: List<Pieza>, fase: Float) {
    piezas.forEachIndexed { i, p ->
        // Cada pieza flota a su ritmo (.ilu-flota en la web)
        val dy = -5f * ((sin(fase + i * 1.7f) + 1f) / 2f)
        if (p.circulo) {
            drawCircle(p.color, p.t, Offset(p.x, p.y + dy))
        } else {
            rotate(p.giro + dy * -4f, Offset(p.x, p.y + dy)) {
                drawRoundRect(p.color, Offset(p.x - p.t / 2, p.y + dy - p.t / 2), Size(p.t, p.t), CornerRadius(1.5f))
            }
        }
    }
}

/** Dibuja la ilustración [dibujo] a todo lo ancho, con la proporción de su viewBox. Decorativa: sin texto para lectores. */
@Composable
fun Ilustracion(dibujo: Dibujo, modifier: Modifier = Modifier) {
    val colores = MaterialTheme.colorScheme
    val acento = LocalAcento.current
    val primario = colores.primary
    val t = rememberInfiniteTransition(label = "ilustracion")
    val fase by t.animateFloat(0f, (2 * Math.PI).toFloat(), infiniteRepeatable(tween(4000, easing = LinearEasing)), label = "fase")
    val giro by t.animateFloat(0f, 360f, infiniteRepeatable(tween(30000, easing = LinearEasing)), label = "giro")
    val balon by t.animateFloat(0f, -8f, infiniteRepeatable(tween(1600), RepeatMode.Reverse), label = "balon")
    val trazos = remember(dibujo) { trazosDe(dibujo) }
    Canvas(modifier.aspectRatio(dibujo.ancho / dibujo.alto).clearAndSetSemantics { }) {
        val k = size.width / dibujo.ancho
        scale(k, k, pivot = Offset.Zero) {
            when (dibujo) {
                Dibujo.Cancha -> cancha(primario, fase, balon, trazos)
                Dibujo.Candado -> candado(primario, fase, trazos)
                Dibujo.Trofeo -> trofeo(primario, if (acento == Color(0xFF737373)) Amber500 else acento, fase, giro, trazos)
            }
        }
    }
}

private fun trazosDe(d: Dibujo): List<Path> = when (d) {
    Dibujo.Cancha -> listOf(trazo("M205 76 l5.7 4.1 -2.2 6.7 h-7 l-2.2 -6.7 z"))
    Dibujo.Candado -> listOf(
        trazo("M100 22 L156 40 V92 C156 130 130 156 100 168 C70 156 44 130 44 92 V40 Z"),
        trazo("M100 34 L146 49 V92 C146 124 125 146 100 156 C75 146 54 124 54 92 V49 Z"),
        trazo("M84 92 V80 C84 70 91 63 100 63 C109 63 116 70 116 80 V92"),
    )
    Dibujo.Trofeo -> listOf(
        trazo("M60 52 C36 52 36 90 66 94 M140 52 C164 52 164 90 134 94"),
        trazo("M58 40 H142 V70 C142 100 124 122 100 122 C76 122 58 100 58 70 Z"),
        trazo("M72 50 V70 C72 86 79 98 87 104"),
        trazo("M100 64 l4.1 8.4 9.2 1.3 -6.7 6.5 1.6 9.2 -8.2 -4.3 -8.2 4.3 1.6 -9.2 -6.7 -6.5 9.2 -1.3 z"),
    )
}

private fun DrawScope.sombraPiso(cx: Float, cy: Float, rx: Float, ry: Float) =
    drawOval(Color.Black.copy(alpha = 0.14f), Offset(cx - rx, cy - ry), Size(rx * 2, ry * 2))

private fun DrawScope.cancha(primario: Color, fase: Float, balon: Float, p: List<Path>) {
    sombraPiso(160f, 178f, 130f, 9f)
    drawRoundRect(
        Brush.verticalGradient(listOf(Color(0xFF22C55E), Color(0xFF15803D)), startY = 30f, endY = 170f),
        Offset(30f, 30f), Size(260f, 140f), CornerRadius(18f),
    )
    for (i in listOf(0, 2, 4, 6, 8)) drawRect(Color.White.copy(alpha = 0.06f), Offset(30f + i * 26f, 30f), Size(26f, 140f))
    val linea = Color.White.copy(alpha = 0.85f)
    val s = Stroke(2.5f)
    drawRoundRect(linea, Offset(44f, 44f), Size(232f, 112f), CornerRadius(6f), style = s)
    drawLine(linea, Offset(160f, 44f), Offset(160f, 156f), 2.5f)
    drawCircle(linea, 20f, Offset(160f, 100f), style = s)
    drawRect(linea, Offset(44f, 76f), Size(22f, 48f), style = s)
    drawRect(linea, Offset(254f, 76f), Size(22f, 48f), style = s)
    translate(left = balon) {
        val estela = Color.White.copy(alpha = 0.7f)
        drawLine(estela, Offset(160f, 78f), Offset(182f, 78f), 3f, StrokeCap.Round)
        drawLine(estela, Offset(166f, 88f), Offset(184f, 88f), 3f, StrokeCap.Round)
        drawCircle(Color.White, 13f, Offset(205f, 82f))
        drawPath(p[0], Color(0xFF171717))
        drawCircle(Color(0xFF171717).copy(alpha = 0.25f), 13f, Offset(205f, 82f), style = Stroke(1.5f))
    }
    confeti(
        listOf(
            Pieza(22f, 26f, true, primario, 5f), Pieza(298f, 22f, false, Amber500, 9f, 20f), Pieza(306f, 150f, true, Local, 4f),
            Pieza(14f, 140f, false, Visitante, 8f, -15f), Pieza(250f, 14f, true, Emerald500, 3f),
        ),
        fase,
    )
}

private fun DrawScope.candado(primario: Color, fase: Float, p: List<Path>) {
    drawCircle(Vivo.copy(alpha = 0.12f), 70f, Offset(100f, 92f))
    sombraPiso(100f, 178f, 46f, 7f)
    drawPath(p[0], Brush.verticalGradient(listOf(Color(0xFF52525B), Color(0xFF18181B)), startY = 22f, endY = 168f))
    drawPath(p[1], Color.White.copy(alpha = 0.14f), style = Stroke(2f))
    drawPath(p[2], Color(0xFFE5E7EB), style = Stroke(7f, cap = StrokeCap.Round))
    drawRoundRect(primario, Offset(76f, 90f), Size(48f, 38f), CornerRadius(8f))
    drawCircle(Color.White, 5f, Offset(100f, 105f))
    drawRoundRect(Color.White, Offset(98f, 107f), Size(4f, 12f), CornerRadius(2f))
    confeti(
        listOf(
            Pieza(34f, 40f, true, Amber500, 4f), Pieza(168f, 36f, false, primario, 8f, 25f),
            Pieza(170f, 140f, true, Local, 4f), Pieza(28f, 128f, false, Visitante, 7f, -20f),
        ),
        fase,
    )
}

private fun DrawScope.trofeo(primario: Color, acento: Color, fase: Float, giro: Float, p: List<Path>) {
    drawCircle(acento.copy(alpha = 0.14f), 70f, Offset(100f, 88f))
    rotate(giro, Offset(100f, 88f)) {
        drawCircle(acento.copy(alpha = 0.35f), 82f, Offset(100f, 88f), style = Stroke(2f, pathEffect = PathEffect.dashPathEffect(floatArrayOf(4f, 8f))))
    }
    sombraPiso(100f, 176f, 50f, 7f)
    drawPath(p[0], Color(0xFFF59E0B), style = Stroke(9f, cap = StrokeCap.Round))
    drawRect(Color(0xFFD97706), Offset(92f, 120f), Size(16f, 32f))
    drawRoundRect(Color(0xFF78350F), Offset(64f, 150f), Size(72f, 18f), CornerRadius(4f))
    drawRoundRect(Color(0xFFFBBF24), Offset(80f, 155f), Size(40f, 8f), CornerRadius(2f))
    drawPath(
        p[1],
        Brush.linearGradient(listOf(Color(0xFFFDE68A), Color(0xFFF59E0B), Color(0xFFB45309)), start = Offset(58f, 40f), end = Offset(142f, 122f)),
    )
    drawPath(p[2], Color.White.copy(alpha = 0.55f), style = Stroke(6f, cap = StrokeCap.Round))
    drawPath(p[3], Color.White.copy(alpha = 0.92f))
    confeti(
        listOf(
            Pieza(30f, 40f, true, primario, 5f), Pieza(164f, 30f, false, Local, 8f, 20f), Pieza(172f, 112f, true, Emerald500, 4f),
            Pieza(24f, 122f, false, Visitante, 7f, -15f), Pieza(152f, 162f, true, Amber500, 3f),
        ),
        fase,
    )
}
