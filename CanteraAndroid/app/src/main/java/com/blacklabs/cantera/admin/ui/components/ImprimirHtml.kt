package com.blacklabs.cantera.admin.ui.components

import android.content.Context
import android.print.PrintAttributes
import android.print.PrintManager
import android.webkit.WebView
import android.webkit.WebViewClient

/**
 * Imprime un documento HTML con el servicio de impresión de Android (impresora de la red, Wi-Fi Direct o
 * «Guardar como PDF»). Lo usa la cédula arbitral del marcador; en el panel web es comun/imprimir.js.
 * El WebView se queda vivo mientras el trabajo de impresión lo necesita (lo sostiene el adaptador).
 */
fun imprimirHtml(context: Context, html: String, nombreTrabajo: String) {
    val web = WebView(context)
    web.webViewClient = object : WebViewClient() {
        override fun onPageFinished(view: WebView, url: String?) {
            val pm = context.getSystemService(Context.PRINT_SERVICE) as? PrintManager ?: return
            pm.print(
                nombreTrabajo,
                view.createPrintDocumentAdapter(nombreTrabajo),
                PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.NA_LETTER).build(),
            )
        }
    }
    web.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null)
}
