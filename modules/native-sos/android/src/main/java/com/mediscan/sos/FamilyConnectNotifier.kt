package com.mediscan.sos

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat

object FamilyConnectNotifier {
  private const val CHANNEL_NORMAL = "mamori_family_connect_normal"
  private const val CHANNEL_EMERGENCY = "mamori_family_connect_emergency"

  fun ensureChannels(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return

    val normal = NotificationChannel(
      CHANNEL_NORMAL,
      "Mamori Family Connect",
      NotificationManager.IMPORTANCE_HIGH
    ).apply {
      description = "Voice and text messages from linked family accounts"
      lockscreenVisibility = Notification.VISIBILITY_PRIVATE
    }

    val emergency = NotificationChannel(
      CHANNEL_EMERGENCY,
      "Mamori Family Emergency Alerts",
      NotificationManager.IMPORTANCE_HIGH
    ).apply {
      description = "Urgent emergency voice alerts from linked family accounts"
      enableVibration(true)
      vibrationPattern = longArrayOf(0, 450, 200, 450, 200, 600)
      lockscreenVisibility = Notification.VISIBILITY_PRIVATE
    }

    manager.createNotificationChannel(normal)
    manager.createNotificationChannel(emergency)
  }

  fun showMessageNotification(
    context: Context,
    messageId: String,
    senderName: String,
    messageType: String,
    isEmergency: Boolean,
    timestampIso: String,
    previewText: String,
    showLockScreenPreview: Boolean
  ) {
    ensureChannels(context)
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return

    val deepLink = Uri.parse("mediscan-ai://family-connect/message/$messageId")
    val openIntent = Intent(Intent.ACTION_VIEW, deepLink).apply {
      setPackage(context.packageName)
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }
    val pendingIntent = PendingIntent.getActivity(
      context,
      messageId.hashCode(),
      openIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val typeLabel = when (messageType) {
      "emergency_sos" -> "Emergency SOS"
      "emergency_voice" -> "Emergency Voice"
      "voice" -> "Voice Message"
      else -> "Message"
    }

    val title = if (isEmergency) {
      "EMERGENCY: $senderName"
    } else {
      "$senderName • $typeLabel"
    }

    val cleanTime = timestampIso.replace("T", " ").take(16)
    val fullBody = if (previewText.isNotBlank()) {
      "$previewText ($cleanTime)"
    } else {
      "$typeLabel • $cleanTime"
    }

    val publicText = if (isEmergency) {
      "Emergency alert from $senderName. Open MamoriRx AI."
    } else {
      "New Family Connect $typeLabel. Open MamoriRx AI."
    }

    val channelId = if (isEmergency) CHANNEL_EMERGENCY else CHANNEL_NORMAL

    val publicNotification = NotificationCompat.Builder(context, channelId)
      .setSmallIcon(android.R.drawable.ic_dialog_info)
      .setContentTitle(if (isEmergency) "MamoriRx Emergency Alert" else "MamoriRx Family Connect")
      .setContentText(publicText)
      .setPriority(if (isEmergency) NotificationCompat.PRIORITY_MAX else NotificationCompat.PRIORITY_HIGH)
      .build()

    val builder = NotificationCompat.Builder(context, channelId)
      .setSmallIcon(
        if (isEmergency) android.R.drawable.ic_dialog_alert else android.R.drawable.ic_dialog_info
      )
      .setContentTitle(title)
      .setContentText(if (showLockScreenPreview) fullBody else publicText)
      .setStyle(
        NotificationCompat.BigTextStyle().bigText(if (showLockScreenPreview) fullBody else publicText)
      )
      .setPriority(if (isEmergency) NotificationCompat.PRIORITY_MAX else NotificationCompat.PRIORITY_HIGH)
      .setCategory(if (isEmergency) NotificationCompat.CATEGORY_ALARM else NotificationCompat.CATEGORY_MESSAGE)
      .setVisibility(
        if (showLockScreenPreview) NotificationCompat.VISIBILITY_PUBLIC else NotificationCompat.VISIBILITY_PRIVATE
      )
      .setPublicVersion(publicNotification)
      .setAutoCancel(true)
      .setContentIntent(pendingIntent)

    if (isEmergency) {
      builder.setVibrate(longArrayOf(0, 450, 200, 450, 200, 600))
    }

    manager.notify(messageId.hashCode(), builder.build())
  }

  fun showLinkRequestNotification(
    context: Context,
    linkId: String,
    senderName: String,
    showLockScreenPreview: Boolean
  ) {
    ensureChannels(context)
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return

    val deepLink = Uri.parse("mediscan-ai://family-connect")
    val openIntent = Intent(Intent.ACTION_VIEW, deepLink).apply {
      setPackage(context.packageName)
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }
    val pendingIntent = PendingIntent.getActivity(
      context,
      linkId.hashCode(),
      openIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val builder = NotificationCompat.Builder(context, CHANNEL_NORMAL)
      .setSmallIcon(android.R.drawable.ic_dialog_info)
      .setContentTitle("Family Connect Request")
      .setContentText(
        if (showLockScreenPreview) {
          "$senderName wants to link with your MamoriRx AI account."
        } else {
          "New Family Connect request. Open MamoriRx AI to review."
        }
      )
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setVisibility(
        if (showLockScreenPreview) NotificationCompat.VISIBILITY_PUBLIC else NotificationCompat.VISIBILITY_PRIVATE
      )
      .setAutoCancel(true)
      .setContentIntent(pendingIntent)

    manager.notify(linkId.hashCode(), builder.build())
  }
}
