package com.mediscan.sos

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar

object MedicineReminderScheduler {
  const val PREFS_NAME = "mediscan_medicine_reminders_prefs"
  private const val KEY_REMINDERS_MAP = "reminders_map_json"
  private const val KEY_PENDING_ACTIONS = "pending_actions_json"
  private const val KEY_CHANNEL_PREFIX = "channel_for_"

  private var previewPlayer: MediaPlayer? = null

  fun canScheduleExactAlarms(context: Context): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true
    val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return false
    return am.canScheduleExactAlarms()
  }

  fun resolvePlayableUri(context: Context, uriString: String?): Pair<Uri, Boolean> {
    val defaultUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
      ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
      ?: android.provider.Settings.System.DEFAULT_NOTIFICATION_URI

    if (uriString.isNullOrBlank()) {
      return Pair(defaultUri, false)
    }

    return try {
      val parsed = Uri.parse(uriString)
      // Verify accessibility for content/file URIs
      if (parsed.scheme == "content" || parsed.scheme == "file") {
        context.contentResolver.openAssetFileDescriptor(parsed, "r")?.use {
          // Readable
        }
      }
      Pair(parsed, false)
    } catch (_: Exception) {
      Pair(defaultUri, true)
    }
  }

  fun ensureReminderChannel(
    context: Context,
    reminderId: String,
    channelId: String,
    medicineName: String,
    soundUriString: String?
  ): Pair<String, Boolean> {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
      return Pair(channelId, false)
    }

    val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
      ?: return Pair(channelId, false)

    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val prevChannelId = prefs.getString(KEY_CHANNEL_PREFIX + reminderId, null)
    if (prevChannelId != null && prevChannelId != channelId) {
      try {
        nm.deleteNotificationChannel(prevChannelId)
      } catch (_: Exception) {}
    }

    val (resolvedUri, usedFallback) = resolvePlayableUri(context, soundUriString)

    if (nm.getNotificationChannel(channelId) == null) {
      val audioAttrs = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ALARM)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build()

      val channel = NotificationChannel(
        channelId,
        "Medicine: $medicineName",
        NotificationManager.IMPORTANCE_HIGH
      ).apply {
        description = "Dedicated reminder channel for $medicineName"
        enableVibration(true)
        setSound(resolvedUri, audioAttrs)
      }
      nm.createNotificationChannel(channel)
    }

    prefs.edit().putString(KEY_CHANNEL_PREFIX + reminderId, channelId).apply()
    return Pair(channelId, usedFallback)
  }

  fun upsertAndScheduleReminder(context: Context, reminderJson: JSONObject): Map<String, Any> {
    val id = reminderJson.optString("id")
    if (id.isBlank()) {
      return mapOf("scheduled" to false, "error" to "Missing reminder id")
    }

    val map = readRemindersMap(context)
    map.put(id, reminderJson)
    writeRemindersMap(context, map)

    val status = reminderJson.optString("status", "active")
    if (status != "active") {
      cancelAlarmOnly(context, id)
      return mapOf("scheduled" to false, "pausedOrCompleted" to true)
    }

    val channelId = reminderJson.optString("channelId", "med_rem_$id")
    val medName = reminderJson.optString("medicineName", "Medicine")
    val soundUri = reminderJson.optString("soundUri", "")
    val (_, usedFallback) = ensureReminderChannel(context, id, channelId, medName, soundUri)

    val nextTriggerMs = computeNextTriggerMillis(reminderJson, System.currentTimeMillis())
    if (nextTriggerMs == null) {
      cancelAlarmOnly(context, id)
      return mapOf(
        "scheduled" to false,
        "soundFallback" to usedFallback,
        "reason" to "No upcoming occurrence within start/end dates"
      )
    }

    scheduleExactOrInexact(context, id, nextTriggerMs, isSnooze = false)
    return mapOf(
      "scheduled" to true,
      "nextTriggerMs" to nextTriggerMs,
      "exactAlarmGranted" to canScheduleExactAlarms(context),
      "soundFallback" to usedFallback
    )
  }

  fun cancelReminder(context: Context, reminderId: String) {
    val map = readRemindersMap(context)
    map.remove(reminderId)
    writeRemindersMap(context, map)
    cancelAlarmOnly(context, reminderId)

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      val channelId = prefs.getString(KEY_CHANNEL_PREFIX + reminderId, null)
      if (channelId != null) {
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        try {
          nm?.deleteNotificationChannel(channelId)
        } catch (_: Exception) {}
        prefs.edit().remove(KEY_CHANNEL_PREFIX + reminderId).apply()
      }
    }
  }

  fun scheduleSnooze(context: Context, reminderId: String, minutes: Int = 10) {
    val triggerAt = System.currentTimeMillis() + minutes * 60_000L
    scheduleExactOrInexact(context, reminderId, triggerAt, isSnooze = true)
  }

  fun rescheduleAll(context: Context) {
    val map = readRemindersMap(context)
    val keys = map.keys()
    val now = System.currentTimeMillis()
    while (keys.hasNext()) {
      val id = keys.next()
      val obj = map.optJSONObject(id) ?: continue
      if (obj.optString("status", "active") != "active") continue
      val channelId = obj.optString("channelId", "med_rem_$id")
      val medName = obj.optString("medicineName", "Medicine")
      val soundUri = obj.optString("soundUri", "")
      ensureReminderChannel(context, id, channelId, medName, soundUri)

      val nextMs = computeNextTriggerMillis(obj, now)
      if (nextMs != null) {
        scheduleExactOrInexact(context, id, nextMs, isSnooze = false)
      }
    }
  }

  fun getStoredReminder(context: Context, reminderId: String): JSONObject? {
    return readRemindersMap(context).optJSONObject(reminderId)
  }

  fun appendPendingAction(
    context: Context,
    reminderId: String,
    patientId: String,
    medicineName: String,
    action: String,
    actionTimeIso: String
  ) {
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val raw = prefs.getString(KEY_PENDING_ACTIONS, "[]") ?: "[]"
    val arr = try {
      JSONArray(raw)
    } catch (_: Exception) {
      JSONArray()
    }
    arr.put(
      JSONObject().apply {
        put("reminderId", reminderId)
        put("patientId", patientId)
        put("medicineName", medicineName)
        put("action", action)
        put("actionTime", actionTimeIso)
      }
    )
    prefs.edit().putString(KEY_PENDING_ACTIONS, arr.toString()).apply()
  }

  fun consumePendingActions(context: Context): List<Map<String, Any>> {
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val raw = prefs.getString(KEY_PENDING_ACTIONS, "[]") ?: "[]"
    prefs.edit().remove(KEY_PENDING_ACTIONS).apply()

    val arr = try {
      JSONArray(raw)
    } catch (_: Exception) {
      return emptyList()
    }

    val out = mutableListOf<Map<String, Any>>()
    for (i in 0 until arr.length()) {
      val obj = arr.optJSONObject(i) ?: continue
      out.add(
        mapOf(
          "reminderId" to obj.optString("reminderId"),
          "patientId" to obj.optString("patientId"),
          "medicineName" to obj.optString("medicineName"),
          "action" to obj.optString("action"),
          "actionTime" to obj.optString("actionTime")
        )
      )
    }
    return out
  }

  fun getSystemRingtones(context: Context): List<Map<String, String>> {
    val results = mutableListOf<Map<String, String>>()
    val seenUris = mutableSetOf<String>()

    val types = listOf(
      Pair(RingtoneManager.TYPE_ALARM, "alarm"),
      Pair(RingtoneManager.TYPE_NOTIFICATION, "notification")
    )

    for ((type, label) in types) {
      try {
        val manager = RingtoneManager(context)
        manager.setType(type)
        val cursor = manager.cursor
        while (cursor.moveToNext() && results.size < 35) {
          val title = cursor.getString(RingtoneManager.TITLE_COLUMN_INDEX) ?: "System Sound"
          val uri = manager.getRingtoneUri(cursor.position)?.toString() ?: continue
          if (seenUris.add(uri)) {
            results.add(
              mapOf(
                "title" to title,
                "uri" to uri,
                "type" to label
              )
            )
          }
        }
      } catch (_: Exception) {
        // Ignore cursor issues on OEM devices
      }
    }
    return results
  }

  fun previewRingtone(context: Context, uriString: String?): Map<String, Any> {
    stopRingtonePreview()
    val (uri, usedFallback) = resolvePlayableUri(context, uriString)
    return try {
      val player = MediaPlayer().apply {
        setAudioAttributes(
          AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()
        )
        setDataSource(context, uri)
        isLooping = false
        prepare()
        start()
        setOnCompletionListener { mp ->
          try {
            mp.release()
          } catch (_: Exception) {}
          if (previewPlayer === mp) {
            previewPlayer = null
          }
        }
      }
      previewPlayer = player
      mapOf("ok" to true, "fallbackUsed" to usedFallback)
    } catch (e: Exception) {
      mapOf(
        "ok" to false,
        "fallbackUsed" to usedFallback,
        "error" to (e.message ?: "Unable to play ringtone")
      )
    }
  }

  fun stopRingtonePreview() {
    try {
      previewPlayer?.stop()
    } catch (_: Exception) {}
    try {
      previewPlayer?.release()
    } catch (_: Exception) {}
    previewPlayer = null
  }

  private fun scheduleExactOrInexact(
    context: Context,
    reminderId: String,
    triggerAtMillis: Long,
    isSnooze: Boolean
  ) {
    val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
    val intent = Intent(context, MedicineReminderReceiver::class.java).apply {
      action = MedicineReminderReceiver.ACTION_FIRE_REMINDER
      putExtra(MedicineReminderReceiver.EXTRA_REMINDER_ID, reminderId)
      putExtra(MedicineReminderReceiver.EXTRA_IS_SNOOZE, isSnooze)
    }
    val reqCode = reminderId.hashCode()
    val pi = PendingIntent.getBroadcast(
      context,
      reqCode,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      if (canScheduleExactAlarms(context)) {
        am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi)
      } else {
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi)
      }
    } else {
      am.setExact(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi)
    }
  }

  private fun cancelAlarmOnly(context: Context, reminderId: String) {
    val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
    val intent = Intent(context, MedicineReminderReceiver::class.java).apply {
      action = MedicineReminderReceiver.ACTION_FIRE_REMINDER
    }
    val pi = PendingIntent.getBroadcast(
      context,
      reminderId.hashCode(),
      intent,
      PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
    )
    if (pi != null) {
      am.cancel(pi)
      pi.cancel()
    }
  }

  /**
   * Computes the next local-timezone occurrence in milliseconds, handling DST
   * transitions cleanly via java.util.Calendar in the device's current TimeZone.
   */
  private fun computeNextTriggerMillis(obj: JSONObject, nowMillis: Long): Long? {
    val timeParts = obj.optString("timeHHmm", "08:00").split(":")
    val hour = timeParts.getOrNull(0)?.toIntOrNull()?.coerceIn(0, 23) ?: 8
    val minute = timeParts.getOrNull(1)?.toIntOrNull()?.coerceIn(0, 59) ?: 0

    val startDateStr = obj.optString("startDate", "")
    val endDateStr = obj.optString("endDate", "")
    val repeatType = obj.optString("repeatType", "daily")
    val daysArr = obj.optJSONArray("daysOfWeek")
    val allowedDays = mutableSetOf<Int>()
    if (daysArr != null) {
      for (i in 0 until daysArr.length()) {
        allowedDays.add(daysArr.optInt(i))
      }
    }

    val startCal = parseLocalDate(startDateStr)
    val endCal = parseLocalDate(endDateStr)?.apply {
      set(Calendar.HOUR_OF_DAY, 23)
      set(Calendar.MINUTE, 59)
      set(Calendar.SECOND, 59)
    }

    val candidate = Calendar.getInstance().apply {
      timeInMillis = nowMillis
      set(Calendar.HOUR_OF_DAY, hour)
      set(Calendar.MINUTE, minute)
      set(Calendar.SECOND, 0)
      set(Calendar.MILLISECOND, 0)
    }

    if (startCal != null) {
      val startDay = Calendar.getInstance().apply {
        timeInMillis = startCal.timeInMillis
        set(Calendar.HOUR_OF_DAY, hour)
        set(Calendar.MINUTE, minute)
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
      }
      if (candidate.before(startDay)) {
        candidate.timeInMillis = startDay.timeInMillis
      }
    }

    if (candidate.timeInMillis <= nowMillis + 1000L) {
      if (repeatType == "once") {
        // One-time reminder in the past
        return null
      }
      candidate.add(Calendar.DAY_OF_YEAR, 1)
    }

    // Search up to 366 days ahead for a matching day
    for (i in 0 until 366) {
      if (endCal != null && candidate.after(endCal)) {
        return null
      }
      val dow = candidate.get(Calendar.DAY_OF_WEEK) // 1=Sun .. 7=Sat
      val matches = when (repeatType) {
        "weekdays" -> dow in Calendar.MONDAY..Calendar.FRIDAY
        "custom_days" -> allowedDays.isEmpty() || allowedDays.contains(dow)
        else -> true
      }
      if (matches) {
        return candidate.timeInMillis
      }
      candidate.add(Calendar.DAY_OF_YEAR, 1)
    }
    return null
  }

  private fun parseLocalDate(dateStr: String): Calendar? {
    if (dateStr.isBlank()) return null
    val parts = dateStr.trim().split("-")
    if (parts.size != 3) return null
    val y = parts[0].toIntOrNull() ?: return null
    val m = parts[1].toIntOrNull() ?: return null
    val d = parts[2].toIntOrNull() ?: return null
    return Calendar.getInstance().apply {
      set(Calendar.YEAR, y)
      set(Calendar.MONTH, (m - 1).coerceIn(0, 11))
      set(Calendar.DAY_OF_MONTH, d.coerceIn(1, 31))
      set(Calendar.HOUR_OF_DAY, 0)
      set(Calendar.MINUTE, 0)
      set(Calendar.SECOND, 0)
      set(Calendar.MILLISECOND, 0)
    }
  }

  private fun readRemindersMap(context: Context): JSONObject {
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val raw = prefs.getString(KEY_REMINDERS_MAP, "{}") ?: "{}"
    return try {
      JSONObject(raw)
    } catch (_: Exception) {
      JSONObject()
    }
  }

  private fun writeRemindersMap(context: Context, map: JSONObject) {
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .edit()
      .putString(KEY_REMINDERS_MAP, map.toString())
      .apply()
  }
}
