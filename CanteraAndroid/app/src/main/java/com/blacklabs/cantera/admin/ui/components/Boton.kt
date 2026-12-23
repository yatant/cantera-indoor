package com.blacklabs.cantera.admin.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.RowScope
import androidx.compose.material3.ButtonColors
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ButtonElevation
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Shape
import com.blacklabs.cantera.admin.ui.theme.RellenoPrimario

/** Colores del botón sólido: [RellenoPrimario] con texto `onPrimary` (como `--primary-fill` en la web). */
@Composable
fun botonRelleno(): ButtonColors =
    ButtonDefaults.buttonColors(containerColor = RellenoPrimario, contentColor = MaterialTheme.colorScheme.onPrimary)

/**
 * El `Button` de Material con el relleno de [botonRelleno] por omisión, para que el texto blanco pase AA también en el
 * tema oscuro. Las pantallas lo importan en lugar de `androidx.compose.material3.Button`; mismos parámetros.
 */
@Composable
fun Button(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    shape: Shape = ButtonDefaults.shape,
    colors: ButtonColors = botonRelleno(),
    elevation: ButtonElevation? = ButtonDefaults.buttonElevation(),
    border: BorderStroke? = null,
    contentPadding: PaddingValues = ButtonDefaults.ContentPadding,
    interactionSource: MutableInteractionSource? = null,
    content: @Composable RowScope.() -> Unit,
) = androidx.compose.material3.Button(
    onClick = onClick,
    modifier = modifier,
    enabled = enabled,
    shape = shape,
    colors = colors,
    elevation = elevation,
    border = border,
    contentPadding = contentPadding,
    interactionSource = interactionSource,
    content = content,
)
