package com.mediscan.sos

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat

/**
 * Restores SOSShakeService after device reboot ONLY when the user explicitly
 * enabled both shake monitoring and start-after-reboot, and Android permits
 * starting the foreground service.
 */
class SOSBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    val intentAction = intent?.action ?: return
    val isBoot = intentAction == Intent.ACTION_BOOT_COMPLETED
    val isTimeChange =
      intentAction == Intent.ACTION_TIMEZONE_CHANGED || intentAction == Intent.ACTION_TIME_CHANGED
    if (!isBoot && !isTimeChange) return

    // Always reschedule active patient medicine reminders on boot or timezone/time changes
    MedicineReminderScheduler.rescheduleAll(context)

    if (!isBoot) return

    val prefs = context.getSharedPreferences(
      SOSShakeService.PREFS_NAME,
      Context.MODE_PRIVATE
    )
    val monitoringEnabled = prefs.getBoolean(SOSShakeService.KEY_MONITORING_ENABLED, false)
    val startAfterReboot = prefs.getBoolean(SOSShakeService.KEY_START_AFTER_BOOT, false)
    if (!monitoringEnabled || !startAfterReboot) {
      return
    }

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      val hasNotifyPerm = ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.POST_NOTIFICATIONS
      ) == PackageManager.PERMISSION_GRANTED
      if (!hasNotifyPerm) {
        return
      }
    }

    val sensitivity = prefs.getString(SOSShakeService.KEY_SENSITIVITY, "medium") ?: "medium"
    val shakeEnabled = prefs.getBoolean(SOSShakeService.KEY_SHAKE_ENABLED, false)
    val fallEnabled = prefs.getBoolean(SOSShakeService.KEY_FALL_ENABLED, false)
    val countdownSeconds = prefs.getInt(SOSShakeService.KEY_COUNTDOWN_SECONDS, 10)
    if (!shakeEnabled && !fallEnabled) {
      return
    }
    val serviceIntent = Intent(context, SOSShakeService::class.java).apply {
      action = SOSShakeService.ACTION_START
      putExtra(SOSShakeService.EXTRA_SENSITIVITY, sensitivity)
      putExtra(SOSShakeService.EXTRA_SHAKE_ENABLED, shakeEnabled)
      putExtra(SOSShakeService.EXTRA_FALL_ENABLED, fallEnabled)
      putExtra(SOSShakeService.EXTRA_COUNTDOWN_SECONDS, countdownSeconds)
    }

    try {
      ContextCompat.startForegroundService(context, serviceIntent)
    } catch (_: Exception) {
      // Android 12+ may restrict foreground service starts from certain background states;
      // fail safely without crashing or bypassing OS restrictions.
    }
  }
}
