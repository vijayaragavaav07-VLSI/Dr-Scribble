package com.mediscan.sos

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

class StepCounterService : Service(), SensorEventListener {

  companion object {
    private const val TAG = "MamoriRxHealth"
    const val ACTION_START = "com.mediscan.health.STEP_ACTION_START"
    const val ACTION_STOP = "com.mediscan.health.STEP_ACTION_STOP"

    private const val CHANNEL_ID = "mediscan_health_step_tracking_silent"
    private const val NOTIFICATION_ID = 4201

    private const val PREFS_NAME = "mediscan_health_sensor_cache"
    private const val KEY_DATE = "native_step_date"
    private const val KEY_BASELINE = "native_step_baseline"
    private const val KEY_LAST_RAW = "last_raw_steps"
    private const val KEY_OFFSET = "native_step_offset"
    private const val KEY_DAILY = "native_daily_steps"
    private const val KEY_LAST_EVENT_MS = "last_event_ms"

    @Volatile
    var isRunning: Boolean = false
      private set

    var onStepSampleCallback: ((Long, String) -> Unit)? = null

    fun getPersistedDailySteps(context: Context): Long? {
      val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      val today = todayDateKey()
      if (prefs.getString(KEY_DATE, null) != today) return null
      return if (prefs.contains(KEY_DAILY)) prefs.getLong(KEY_DAILY, 0L) else null
    }

    private fun todayDateKey(): String {
      return SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
    }
  }

  private var sensorManager: SensorManager? = null
  private var stepSensor: Sensor? = null
  private val mainHandler = Handler(Looper.getMainLooper())
  private var lastNotifiedSteps: Long = -1L
  private var lastNotifiedMs: Long = 0L

  override fun onCreate() {
    super.onCreate()
    sensorManager = getSystemService(Context.SENSOR_SERVICE) as? SensorManager
    stepSensor = sensorManager?.getDefaultSensor(Sensor.TYPE_STEP_COUNTER)
    createNotificationChannel()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_STOP -> {
        stopTracking()
        return START_NOT_STICKY
      }
      ACTION_START, null -> {
        if (!hasActivityPermission() || stepSensor == null) {
          Log.w(TAG, "Cannot start StepCounterService: missing permission or sensor")
          stopSelf()
          return START_NOT_STICKY
        }
        startTracking()
        return START_STICKY
      }
      else -> return START_NOT_STICKY
    }
  }

  private fun hasActivityPermission(): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return true
    return ContextCompat.checkSelfPermission(
      this,
      Manifest.permission.ACTIVITY_RECOGNITION
    ) == PackageManager.PERMISSION_GRANTED
  }

  private fun startTracking() {
    val notification = buildNotification(StepCounterService.getPersistedDailySteps(this) ?: 0L)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      startForeground(
        NOTIFICATION_ID,
        notification,
        ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH
      )
    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      startForeground(
        NOTIFICATION_ID,
        notification,
        ServiceInfo.FOREGROUND_SERVICE_TYPE_NONE
      )
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }

    if (!isRunning) {
      val sensor = stepSensor
      val sm = sensorManager
      if (sensor != null && sm != null) {
        val ok = sm.registerListener(
          this,
          sensor,
          SensorManager.SENSOR_DELAY_NORMAL,
          0,
          mainHandler
        )
        isRunning = ok
        Log.d(TAG, "StepCounterService started registered=$ok")
      }
    }
  }

  private fun stopTracking() {
    isRunning = false
    try {
      sensorManager?.unregisterListener(this)
    } catch (_: Exception) {
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
      stopForeground(STOP_FOREGROUND_REMOVE)
    } else {
      @Suppress("DEPRECATION")
      stopForeground(true)
    }
    stopSelf()
    Log.d(TAG, "StepCounterService stopped")
  }

  override fun onSensorChanged(event: SensorEvent?) {
    if (event?.sensor?.type != Sensor.TYPE_STEP_COUNTER) return
    val raw = event.values.firstOrNull() ?: return
    if (raw < 0f) return
    val sample = raw.toLong()
    val nowMs = System.currentTimeMillis()

    val dailySteps = updatePersistedDailySteps(sample, nowMs)
    if (
      lastNotifiedSteps < 0L ||
      kotlin.math.abs(dailySteps - lastNotifiedSteps) >= 50L ||
      (nowMs - lastNotifiedMs) >= 60_000L
    ) {
      lastNotifiedSteps = dailySteps
      lastNotifiedMs = nowMs
      updateNotification(dailySteps)
    }
    onStepSampleCallback?.invoke(sample, formatIso(nowMs))
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}

  private fun updatePersistedDailySteps(sample: Long, nowMs: Long): Long {
    val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val today = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(nowMs))
    val savedDate = prefs.getString(KEY_DATE, null)

    val nextDaily: Long
    val nextBaseline: Long
    val nextOffset: Long

    if (savedDate != today) {
      nextBaseline = sample
      nextOffset = 0L
      nextDaily = 0L
    } else {
      val prevLast = prefs.getLong(KEY_LAST_RAW, sample)
      val prevBaseline = prefs.getLong(KEY_BASELINE, sample)
      val prevOffset = prefs.getLong(KEY_OFFSET, 0L)
      val prevDaily = prefs.getLong(KEY_DAILY, 0L)

      if (sample < prevLast) {
        // Device rebooted: preserve accumulated daily steps
        nextOffset = prevDaily
        nextBaseline = 0L
        nextDaily = nextOffset + sample
      } else {
        nextOffset = prevOffset
        nextBaseline = prevBaseline
        nextDaily = nextOffset + maxOf(0L, sample - nextBaseline)
      }
    }

    prefs.edit()
      .putString(KEY_DATE, today)
      .putLong(KEY_BASELINE, nextBaseline)
      .putLong(KEY_LAST_RAW, sample)
      .putLong(KEY_OFFSET, nextOffset)
      .putLong(KEY_DAILY, nextDaily)
      .putLong(KEY_LAST_EVENT_MS, nowMs)
      .apply()

    return nextDaily
  }

  private fun createNotificationChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val manager = getSystemService(NotificationManager::class.java) ?: return
      val channel = NotificationChannel(
        CHANNEL_ID,
        "Step Tracking (Silent)",
        NotificationManager.IMPORTANCE_MIN
      ).apply {
        description = "Silent minimal notification while daily step tracking is active."
        setSound(null, null)
        enableVibration(false)
        setShowBadge(false)
      }
      manager.createNotificationChannel(channel)
    }
  }

  private fun buildNotification(dailySteps: Long): Notification {
    val openIntent = packageManager.getLaunchIntentForPackage(packageName)?.apply {
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
    }
    val openPendingIntent = PendingIntent.getActivity(
      this,
      4201,
      openIntent ?: Intent(),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val stopIntent = Intent(this, StepCounterService::class.java).apply {
      action = ACTION_STOP
    }
    val stopPendingIntent = PendingIntent.getService(
      this,
      4202,
      stopIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(android.R.drawable.ic_menu_compass)
      .setContentTitle("Step tracking active")
      .setContentText("$dailySteps steps today")
      .setSilent(true)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setShowWhen(false)
      .setVisibility(NotificationCompat.VISIBILITY_SECRET)
      .setContentIntent(openPendingIntent)
      .addAction(
        android.R.drawable.ic_menu_close_clear_cancel,
        "Stop",
        stopPendingIntent
      )
      .setPriority(NotificationCompat.PRIORITY_MIN)
      .build()
  }

  private fun updateNotification(dailySteps: Long) {
    if (!isRunning) return
    val manager = getSystemService(NotificationManager::class.java) ?: return
    manager.notify(NOTIFICATION_ID, buildNotification(dailySteps))
  }

  private fun formatIso(epochMs: Long): String {
    val sdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US)
    sdf.timeZone = TimeZone.getTimeZone("UTC")
    return sdf.format(Date(epochMs))
  }

  override fun onDestroy() {
    isRunning = false
    try {
      sensorManager?.unregisterListener(this)
    } catch (_: Exception) {
    }
    super.onDestroy()
  }

  override fun onBind(intent: Intent?): IBinder? = null
}
