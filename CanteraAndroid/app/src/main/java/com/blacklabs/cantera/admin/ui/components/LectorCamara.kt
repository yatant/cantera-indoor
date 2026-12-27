package com.blacklabs.cantera.admin.ui.components

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.PhotoCamera
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.LocalContext
import com.blacklabs.cantera.admin.data.Codigos
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning

/**
 * Botón de cámara que lee un código de barras con el lector de Google Play Services (no pide permiso de cámara).
 * En el panel web: public/js/admin/comun/lector-camara.js. Al cerrar sin leer no se llama a nadie.
 */
@Composable
fun BotonCamara(onCodigo: (String) -> Unit, onError: (String) -> Unit) {
    val context = LocalContext.current
    IconButton(onClick = {
        val opciones = GmsBarcodeScannerOptions.Builder()
            .setBarcodeFormats(
                Barcode.FORMAT_EAN_13, Barcode.FORMAT_EAN_8, Barcode.FORMAT_UPC_A, Barcode.FORMAT_UPC_E,
                Barcode.FORMAT_CODE_128, Barcode.FORMAT_CODE_39, Barcode.FORMAT_ITF,
            )
            .enableAutoZoom()
            .build()
        GmsBarcodeScanning.getClient(context, opciones).startScan()
            .addOnSuccessListener { b -> Codigos.leido(b.rawValue).takeIf { it.isNotEmpty() }?.let(onCodigo) }
            .addOnFailureListener { onError("No se pudo abrir el lector. Revisa la conexión e inténtalo de nuevo: la primera vez se descarga.") }
    }) { Icon(Icons.Default.PhotoCamera, "Leer el código con la cámara") }
}
