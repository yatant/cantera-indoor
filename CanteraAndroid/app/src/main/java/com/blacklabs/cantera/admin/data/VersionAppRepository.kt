package com.blacklabs.cantera.admin.data

import android.content.Context
import androidx.core.content.pm.PackageInfoCompat
import com.blacklabs.cantera.admin.domain.VersionApp
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.MetadataChanges
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await

/** Lectura y escritura de `sistema/app`: la leen los usuarios activos y solo el admin la cambia. */
class VersionAppRepository(private val db: FirebaseFirestore = FirebaseFirestore.getInstance()) {
    private val ref get() = db.collection("sistema").document("app")

    /** Lo publicado y si ya lo confirmó el servidor (false = copia del teléfono, sirve sin internet). */
    data class Publicada(val version: VersionApp, val delServidor: Boolean)

    fun publicada(): Flow<Publicada> = callbackFlow {
        // Con metadatos: así se sabe cuándo contestó el servidor aunque diga lo mismo que la copia
        val r = ref.addSnapshotListener(MetadataChanges.INCLUDE) { s, e ->
            MedidorLecturas.contar("cuenta", s)
            if (e != null) { close(e); return@addSnapshotListener }
            trySend(Publicada(VersionApp.de(s?.data), s?.metadata?.isFromCache == false))
        }
        awaitClose { r.remove() }
    }

    suspend fun guardar(v: VersionApp, usuario: Usuario) {
        ref.set(
            mapOf(
                "ultima" to v.ultima, "minima" to v.minima, "nombre" to v.nombre, "enlace" to v.enlace,
                "actualizado" to FieldValue.serverTimestamp(), "actualizadoPor" to usuario.uid,
            ),
        ).await()
    }

    companion object {
        val instance: VersionAppRepository by lazy { VersionAppRepository() }

        /** versionCode y nombre de la app instalada en este teléfono. */
        fun instalada(context: Context): Pair<Int, String> {
            val info = context.packageManager.getPackageInfo(context.packageName, 0)
            return PackageInfoCompat.getLongVersionCode(info).toInt() to info.versionName.orEmpty()
        }
    }
}
