package com.mediscan.sos

import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.app.NotificationCompat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

class MedicineReminderReceiver : BroadcastReceiver() {

  companion object {
    const val ACTION_FIRE_REMINDER = "com.mediscan.sos.ACTION_FIRE_REMINDER"
    const val ACTION_REMINDER_TAKEN = "com.mediscan.sos.ACTION_REMINDER_TAKEN"
    const val ACTION_REMINDER_SKIP = "com.mediscan.sos.ACTION_REMINDER_SKIP"
    const val ACTION_REMINDER_SNOOZE = "com.mediscan.sos.ACTION_REMINDER_SNOOZE"

    const val EXTRA_REMINDER_ID = "reminder_id"
    const val EXTRA_IS_SNOOZE = "is_snooze"

    var onReminderActionCallback: ((String, String, String, String, String) -> Unit)? = null
  }

  override fun onReceive(context: Context, intent: Intent) {
    val reminderId = intent.getStringExtra(EXTRA_REMINDER_ID) ?: return
    val reminder = MedicineReminderScheduler.getStoredReminder(context, reminderId)

    when (intent.action) {
      ACTION_FIRE_REMINDER -> {
        if (reminder == null) return
        val status = reminder.optString("status", "active")
        if (status != "active") return

        val patientId = reminder.optString("patientId", "")
        val patientName = reminder.optString("patientName", "Patient")
        val medName = reminder.optString("medicineName", "Medicine")
        val dosage = reminder.optString("dosage", "")
        val instructions = reminder.optString("instructions", "")
        val channelId = reminder.optString("channelId", "med_rem_$reminderId")
        val soundUri = reminder.optString("soundUri", "")

        val (finalChannelId, _) = MedicineReminderScheduler.ensureReminderChannel(
          context,
          reminderId,
          channelId,
          medName,
          soundUri
        )

        val (resolvedUri, _) = MedicineReminderScheduler.resolvePlayableUri(context, soundUri)

        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
          ?: return

        val notifId = 5000 + (reminderId.hashCode() and 0x0FFF)

        val openIntent = Intent(
          Intent.ACTION_VIEW,
          Uri.parse("mediscan-ai://family/$patientId")
        ).apply {
          setPackage(context.packageName)
          flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        val openPending = PendingIntent.getActivity(
          context,
          notifId,
          openIntent,
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val takenPending = buildActionPendingIntent(
          context,
          ACTION_REMINDER_TAKEN,
          reminderId,
          notifId + 1
        )
        val skipPending = buildActionPendingIntent(
          context,
          ACTION_REMINDER_SKIP,
          reminderId,
          notifId + 2
        )
        val snoozePending = buildActionPendingIntent(
          context,
          ACTION_REMINDER_SNOOZE,
          reminderId,
          notifId + 3
        )

        val detailParts = listOfNotNull(
          dosage.takeIf { it.isNotBlank() },
          instructions.takeIf { it.isNotBlank() }
        ).joinToString(" • ")

        val contentText = if (detailParts.isNotBlank()) {
          "$patientName: $medName ($detailParts)"
        } else {
          "$patientName: Time to take $medName"
        }

        val notification = NotificationCompat.Builder(context, finalChannelId)
          .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
          .setContentTitle("Medicine Reminder — $medName")
          .setContentText(contentText)
          .setStyle(NotificationCompat.BigTextStyle().bigText(contentText))
          .setPriority(NotificationCompat.PRIORITY_HIGH)
          .setCategory(NotificationCompat.CATEGORY_ALARM)
          .setSound(resolvedUri)
          .setAutoCancel(true)
          .setContentIntent(openPending)
          .addAction(0, "Taken", takenPending)
          .addAction(0, "Skip", skipPending)
          .addAction(0, "Snooze 10m", snoozePending)
          .build()

        nm.notify(notifId, notification)

        // Schedule next repeating occurrence if applicable
        if (reminder.optString("repeatType", "daily") != "once") {
          MedicineReminderScheduler.upsertAndScheduleReminder(context, reminder)
        }
      }

      ACTION_REMINDER_TAKEN,
      ACTION_REMINDER_SKIP,
      ACTION_REMINDER_SNOOZE -> {
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        val notifId = 5000 + (reminderId.hashCode() and 0x0FFF)
        nm?.cancel(notifId)

        val actionLabel = when (intent.action) {
          ACTION_REMINDER_TAKEN -> "taken"
          ACTION_REMINDER_SKIP -> "skipped"
          else -> "snoozed"
        }

        if (intent.action == ACTION_REMINDER_SNOOZE) {
          MedicineReminderScheduler.scheduleSnooze(context, reminderId, 10)
        }

        val patientId = reminder?.optString("patientId", "") ?: ""
        val medName = reminder?.optString("medicineName", "Medicine") ?: "Medicine"
        val isoNow = isoNowUtc()

        MedicineReminderScheduler.appendPendingAction(
          context = context,
          reminderId = reminderId,
          patientId = patientId,
          medicineName = medName,
          action = actionLabel,
          actionTimeIso = isoNow
        )

        onReminderActionCallback?.invoke(
          reminderId,
          patientId,
          medName,
          actionLabel,
          isoNow
        )
      }
    }
  }

  private fun buildActionPendingIntent(
    context: Context,
    action: String,
    reminderId: String,
    requestCode: Int
  ): PendingIntent {
    val intent = Intent(context, MedicineReminderReceiver::class.java).apply {
      this.action = action
      putExtra(EXTRA_REMINDER_ID, reminderId)
    }
    return PendingIntent.getBroadcast(
      context,
      requestCode,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }

  private fun isoNowUtc(): String {
    val sdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
    sdf.timeZone = TimeZone.getTimeZone("UTC")
    return sdf.format(Date())
  }
}
