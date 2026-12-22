package com.blacklabs.cantera.admin.ui.transmision

import android.content.Context
import android.graphics.Bitmap
import coil3.SingletonImageLoader
import coil3.request.ImageRequest
import coil3.request.SuccessResult
import coil3.toBitmap
import com.blacklabs.cantera.admin.data.Patrocinadores
import com.blacklabs.cantera.admin.data.PatrocinadoresRepository
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.launch

/**
 * Anuncios de patrocinadores para el video: baja los activos (1 lectura) y arma la tarjeta de cada uno con su logo
 * (Coil, con caché), en el orden de Cuenta → Patrocinadores. [alCargar] recibe cuántos quedaron listos.
 */
internal class AnunciosTransmision(private val context: Context) {
    /** Nombre del patrocinador y su tarjeta. */
    var lista: List<Pair<String, Bitmap>> = emptyList()
        private set

    fun cargar(scope: CoroutineScope, alCargar: (Int) -> Unit) {
        scope.launch {
            PatrocinadoresRepository.instance.lista()
                .catch { emit(emptyList()) }
                .collect { todos ->
                    lista = Patrocinadores.activos(todos).map { p -> p.nombre to MarcadorVideo.anuncio(context, p.nombre, bajarImagen(p.imagenUrl)) }
                    alCargar(lista.size)
                }
        }
    }

    private suspend fun bajarImagen(url: String): Bitmap? = runCatching {
        val pedido = ImageRequest.Builder(context).data(url).size(800).build()
        val r = SingletonImageLoader.get(context).execute(pedido)
        (r as? SuccessResult)?.image?.toBitmap()
            // Copia por software: la GPU del video no puede leer un bitmap de hardware
            ?.let { if (it.config == Bitmap.Config.HARDWARE) it.copy(Bitmap.Config.ARGB_8888, false) else it }
    }.getOrNull()
}
