package com.blacklabs.cantera.admin.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.GenericShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.blacklabs.cantera.admin.ui.theme.TeamNameStyle

/*
 * Identidad visual: escudo de color por equipo, avatar con iniciales y chip de rol.
 * Espejo del panel web: .escudo, .avatar y .chip-rol en public/css/admin.css (lógica en Visual.kt ↔ comun/visual.js).
 */

/** Color de un equipo como Color de Compose. */
fun colorDeEquipo(nombre: String?): Color = Color(0xFF000000 or Visual.colorEquipo(nombre))

/** Mismo contorno que la web: polygon(50% 0, 100% 12%, 100% 58%, 50% 100%, 0 58%, 0 12%). */
val FormaEscudo = GenericShape { s, _ ->
    moveTo(s.width * 0.5f, 0f)
    lineTo(s.width, s.height * 0.12f)
    lineTo(s.width, s.height * 0.58f)
    lineTo(s.width * 0.5f, s.height)
    lineTo(0f, s.height * 0.58f)
    lineTo(0f, s.height * 0.12f)
    close()
}

/** Escudo con las iniciales del equipo en su color. [ancho] 22 (chico), 34 (normal) o 46 (grande). */
@Composable
fun Escudo(nombre: String?, modifier: Modifier = Modifier, ancho: Dp = 30.dp) {
    val c = colorDeEquipo(nombre)
    val degradado = Brush.linearGradient(listOf(lerp(c, Color.White, 0.18f), c, lerp(c, Color.Black, 0.3f)))
    Box(
        modifier.size(ancho, ancho * 1.12f).clip(FormaEscudo).background(degradado)
            // Reflejo de esmalte arriba a la izquierda (.escudo::after en la web)
            .drawWithContent {
                drawContent()
                drawRect(Brush.linearGradient(listOf(Color.White.copy(alpha = 0.45f), Color.Transparent), start = Offset.Zero, end = Offset(size.width * 0.6f, size.height * 0.5f)))
            }
            .clearAndSetSemantics { },
        contentAlignment = Alignment.Center,
    ) {
        Text(
            if (nombre.isNullOrBlank()) "?" else Visual.iniciales(nombre),
            color = Color.White,
            style = TeamNameStyle.merge(TextStyle(fontSize = (ancho.value * 0.4f).sp, fontWeight = FontWeight.Black, fontStyle = FontStyle.Italic)),
            modifier = Modifier.padding(bottom = ancho * 0.08f),
        )
    }
}

/** Avatar redondo con iniciales sobre un tono suave del color que sale del nombre (igual que la web). */
@Composable
fun Avatar(nombre: String?, modifier: Modifier = Modifier, tamano: Dp = 40.dp) {
    val c = colorDeEquipo(nombre)
    Box(
        modifier.size(tamano).clip(CircleShape).background(c.copy(alpha = 0.16f))
            .border(1.5.dp, c.copy(alpha = 0.4f), CircleShape) // aro de su color (.avatar-ini en la web)
            .clearAndSetSemantics { },
        contentAlignment = Alignment.Center,
    ) {
        Text(
            Visual.iniciales(nombre),
            color = c,
            style = MaterialTheme.typography.labelLarge.copy(fontSize = (tamano.value * 0.38f).sp, fontWeight = FontWeight.ExtraBold),
        )
    }
}

/** Chip con el rol (Administrador rojo, Árbitro ámbar, Cajero verde), como .chip-rol en la web. */
@Composable
fun ChipRol(rol: String?, modifier: Modifier = Modifier) {
    val r = Visual.rolDe(rol)
    val c = Color(0xFF000000 or r.color)
    Surface(color = c.copy(alpha = 0.14f), contentColor = c, shape = CircleShape, modifier = modifier) {
        Row(Modifier.padding(horizontal = 10.dp, vertical = 3.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(6.dp).clip(CircleShape).background(c))
            Text(r.nombre.uppercase(), style = MaterialTheme.typography.labelSmall, modifier = Modifier.padding(start = 6.dp))
        }
    }
}
