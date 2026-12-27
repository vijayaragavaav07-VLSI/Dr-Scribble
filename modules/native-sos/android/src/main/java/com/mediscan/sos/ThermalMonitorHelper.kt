package com.mediscan.sos

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat

object ThermalMonitorHelper {
  private const val PREFS_NAME = "mediscan_thermal_prefs"
  private const val KEY_ALERTS_ENABLED = "thermal_alerts_enabled"
  private const val KEY_ALERT_THRESHOLD = "thermal_alert_threshold"
  private const val KEY_LAST_ALERT_TS = "thermal_last_alert_ts"

  private const val THERMAL_CHANNEL_ID = "careshield_thermal_alerts"
  private const val THERMAL_NOTIFICATION_ID = 4301
  private const val ALERT_COOLDOWN_MS = 10 * 60 * 1000L

  private var thermalListener: Any? = null
  var onThermalChangedCallback: ((Map<String, Any?>) -> Unit)? = null

  fun getSnapshot(context: Context): Map<String, Any?> {
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val alertsEnabled = prefs.getBoolean(KEY_ALERTS_ENABLED, false)
    val threshold = prefs.getString(KEY_ALERT_THRESHOLD, "severe") ?: "severe"

    val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
    val thermalSupported = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && pm != null
    val statusCode = if (thermalSupported && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      try {
        pm!!.currentThermalStatus
      } catch (_: Exception) {
        -1
      }
    } else {
      -1
    }

    val statusKey = mapThermalCodeToKey(statusCode)
    val statusLabel = mapThermalCodeToLabel(statusCode)

    // Read internal battery temperature sensor if exposed by Android (tenths of a degree C)
    var tempCelsius: Double? = null
    try {
      val batteryIntent = context.registerReceiver(
        null,
        IntentFilter(Intent.ACTION_BATTERY_CHANGED)
      )
      val rawTenths = batteryIntent?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, -1) ?: -1
      if (rawTenths > 0) {
        tempCelsius = rawTenths / 10.0
      }
    } catch (_: Exception) {
      tempCelsius = null
    }

    return mapOf(
      "thermalApiSupported" to (thermalSupported && statusCode >= 0),
      "statusCode" to statusCode,
      "statusKey" to statusKey,
      "statusLabel" to statusLabel,
      "temperatureCelsius" to tempCelsius,
      "sensorAvailable" to (tempCelsius != null),
      "sensorSource" to if (tempCelsius != null) "battery_sensor" else "unavailable",
      "alertsEnabled" to alertsEnabled,
      "alertThreshold" to threshold,
      "updatedAt" to System.currentTimeMillis(),
      "androidApiLevel" to Build.VERSION.SDK_INT
    )
  }

  fun configureAlerts(
    context: Context,
    enabled: Boolean,
    threshold: String
  ): Map<String, Any?> {
    val normalizedThreshold = when (threshold.lowercase()) {
      "moderate", "severe", "critical" -> threshold.lowercase()
      else -> "severe"
    }

    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .edit()
      .putBoolean(KEY_ALERTS_ENABLED, enabled)
      .putString(KEY_ALERT_THRESHOLD, normalizedThreshold)
      .apply()

    if (enabled) {
      startListenerIfSupported(context)
    } else {
      stopListenerIfSupported(context)
    }

    return getSnapshot(context)
  }

  fun startListenerIfSupported(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return
    val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return
    if (thermalListener != null) return

    val appCtx = context.applicationContext
    val listener = PowerManager.OnThermalStatusChangedListener { status ->
      val snapshot = getSnapshot(appCtx)
      onThermalChangedCallback?.invoke(snapshot)
      maybeNotifyThermalWarning(appCtx, status)
    }

    try {
      pm.addThermalStatusListener(listener)
      thermalListener = listener
    } catch (_: Exception) {
      thermalListener = null
    }
  }

  fun stopListenerIfSupported(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return
    val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return
    val existing = thermalListener as? PowerManager.OnThermalStatusChangedListener ?: return
    try {
      pm.removeThermalStatusListener(existing)
    } catch (_: Exception) {
    } finally {
      thermalListener = null
    }
  }

  private fun maybeNotifyThermalWarning(context: Context, statusCode: Int) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    if (!prefs.getBoolean(KEY_ALERTS_ENABLED, false)) return

    val thresholdKey = prefs.getString(KEY_ALERT_THRESHOLD, "severe") ?: "severe"
    val minCode = when (thresholdKey) {
      "moderate" -> PowerManager.THERMAL_STATUS_MODERATE
      "critical" -> PowerManager.THERMAL_STATUS_CRITICAL
      else -> PowerManager.THERMAL_STATUS_SEVERE
    }

    if (statusCode < minCode) return

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      val granted = ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.POST_NOTIFICATIONS
      ) == PackageManager.PERMISSION_GRANTED
      if (!granted) return
    }

    val now = System.currentTimeMillis()
    val lastAlert = prefs.getLong(KEY_LAST_ALERT_TS, 0L)
    if (now - lastAlert < ALERT_COOLDOWN_MS) return

    prefs.edit().putLong(KEY_LAST_ALERT_TS, now).apply()

    val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val channel = NotificationChannel(
        THERMAL_CHANNEL_ID,
        "Device Thermal Warnings",
        NotificationManager.IMPORTANCE_HIGH
      ).apply {
        description = "Warns when the Android device reports elevated thermal status"
      }
      nm.createNotificationChannel(channel)
    }

    val openIntent = Intent(
      Intent.ACTION_VIEW,
      Uri.parse("mediscan-ai://temperature")
    ).apply {
      setPackage(context.packageName)
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
    }
    val openPending = PendingIntent.getActivity(
      context,
      THERMAL_NOTIFICATION_ID,
      openIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val label = mapThermalCodeToLabel(statusCode)
    val notification = NotificationCompat.Builder(context, THERMAL_CHANNEL_ID)
      .setSmallIcon(android.R.drawable.ic_dialog_alert)
      .setContentTitle("CareShield AI — Device Temperature Alert")
      .setContentText("Device thermal status is $label. Consider letting your phone cool down.")
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setAutoCancel(true)
      .setContentIntent(openPending)
      .build()

    nm.notify(THERMAL_NOTIFICATION_ID, notification)
  }

  private fun mapThermalCodeToKey(code: Int): String {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return "unsupported"
    return when (code) {
      PowerManager.THERMAL_STATUS_NONE -> "none"
      PowerManager.THERMAL_STATUS_LIGHT -> "light"
      PowerManager.THERMAL_STATUS_MODERATE -> "moderate"
      PowerManager.THERMAL_STATUS_SEVERE -> "severe"
      PowerManager.THERMAL_STATUS_CRITICAL -> "critical"
      PowerManager.THERMAL_STATUS_EMERGENCY -> "emergency"
      PowerManager.THERMAL_STATUS_SHUTDOWN -> "shutdown"
      else -> "unsupported"
    }
  }

  private fun mapThermalCodeToLabel(code: Int): String {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return "Unsupported (Android < 10)"
    return when (code) {
      PowerManager.THERMAL_STATUS_NONE -> "None"
      PowerManager.THERMAL_STATUS_LIGHT -> "Light"
      PowerManager.THERMAL_STATUS_MODERATE -> "Moderate"
      PowerManager.THERMAL_STATUS_SEVERE -> "Severe"
      PowerManager.THERMAL_STATUS_CRITICAL -> "Critical"
      PowerManager.THERMAL_STATUS_EMERGENCY -> "Emergency"
      PowerManager.THERMAL_STATUS_SHUTDOWN -> "Shutdown"
      else -> "Unavailable"
    }
  }
}
