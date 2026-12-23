package com.blacklabs.cantera.admin.ui.transmision

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import com.blacklabs.cantera.admin.MainActivity
import com.blacklabs.cantera.admin.domain.Transmision
import com.blacklabs.cantera.admin.domain.Transmision.Estado

/** Notificación fija del [TransmisionService] (la pide Android a todo servicio en primer plano), con «Finalizar». */
internal object NotificacionTransmision {
    private const val CANAL = "transmision"
    const val ID = 7301
    const val ACCION_FINALIZAR = "com.blacklabs.cantera.admin.transmision.FINALIZAR"

    fun crearCanal(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val canal = NotificationChannel(CANAL, "Transmisión en vivo", NotificationManager.IMPORTANCE_LOW)
            canal.description = "Aviso mientras la app usa la cámara para transmitir"
            context.getSystemService(NotificationManager::class.java).createNotificationChannel(canal)
        }
    }

    fun construir(context: Context, info: InfoTransmision): Notification {
        val abrir = PendingIntent.getActivity(
            context, 0, Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE,
        )
        val parar = PendingIntent.getService(
            context, 1, Intent(context, TransmisionService::class.java).setAction(ACCION_FINALIZAR),
            PendingIntent.FLAG_IMMUTABLE,
        )
        return NotificationCompat.Builder(context, CANAL)
            .setSmallIcon(android.R.drawable.presence_video_online)
            .setContentTitle(if (info.estado == Estado.Lista) "Cámara lista" else "Transmisión en vivo")
            .setContentText(Transmision.textoEstado(info.estado, info.segundos))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(abrir)
            .addAction(0, "Finalizar", parar)
            .build()
    }

    fun actualizar(context: Context, info: InfoTransmision) {
        context.getSystemService(NotificationManager::class.java).notify(ID, construir(context, info))
    }
}
