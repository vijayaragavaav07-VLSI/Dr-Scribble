package com.mediscan.sos

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import androidx.core.app.NotificationCompat

class SOSShakeService : Service(), SensorEventListener {

  companion object {
    const val PREFS_NAME = "mediscan_native_sos_prefs"
    const val KEY_MONITORING_ENABLED = "monitoring_enabled"
    const val KEY_START_AFTER_BOOT = "start_after_boot"
    const val KEY_SENSITIVITY = "sensitivity"
    const val KEY_SHAKE_ENABLED = "shake_enabled"
    const val KEY_FALL_ENABLED = "fall_enabled"
    const val KEY_COUNTDOWN_SECONDS = "countdown_seconds"
    const val KEY_PENDING_SHAKE_TS = "pending_shake_ts"
    const val KEY_PENDING_SHAKE_SENSITIVITY = "pending_shake_sensitivity"
    const val KEY_PENDING_TRIGGER_SOURCE = "pending_trigger_source"
    const val KEY_PENDING_AUTO_EXPIRED = "pending_auto_expired"

    const val ACTION_START = "com.mediscan.sos.ACTION_START"
    const val ACTION_STOP = "com.mediscan.sos.ACTION_STOP"
    const val ACTION_UPDATE_SENSITIVITY = "com.mediscan.sos.ACTION_UPDATE_SENSITIVITY"
    const val ACTION_UPDATE_CONFIG = "com.mediscan.sos.ACTION_UPDATE_CONFIG"
    const val ACTION_CANCEL_TRIGGER = "com.mediscan.sos.ACTION_CANCEL_TRIGGER"
    const val ACTION_SEND_NOW = "com.mediscan.sos.ACTION_SEND_NOW"
    const val ACTION_SET_CONFIGURING = "com.mediscan.sos.ACTION_SET_CONFIGURING"

    const val EXTRA_SENSITIVITY = "sensitivity"
    const val EXTRA_SHAKE_ENABLED = "shake_enabled"
    const val EXTRA_FALL_ENABLED = "fall_enabled"
    const val EXTRA_COUNTDOWN_SECONDS = "countdown_seconds"
    const val EXTRA_CONFIGURING = "configuring"

    private const val MONITORING_CHANNEL_ID = "mediscan_sos_monitoring"
    private const val ALERT_CHANNEL_ID = "mediscan_sos_alert"
    private const val MONITORING_NOTIFICATION_ID = 4101
    private const val TRIGGER_NOTIFICATION_ID = 4102

    @Volatile
    var isRunning: Boolean = false
      private set

    @Volatile
    var isShakeEnabled: Boolean = false
      private set

    @Volatile
    var isFallEnabled: Boolean = false
      private set

    @Volatile
    var countdownSeconds: Int = 10
      private set

    @Volatile
    var isConfiguringSettings: Boolean = false
      private set

    @Volatile
    var activeCountdownSource: String? = null
      private set

    @Volatile
    var activeCountdownRemaining: Int = 0
      private set

    var onShakeCallback: ((Long, String) -> Unit)? = null
    var onStateChangedCallback: ((Boolean) -> Unit)? = null
    var onCountdownStartedCallback: ((String, Long, Int, String) -> Unit)? = null
    var onCountdownTickCallback: ((String, Int) -> Unit)? = null
    var onCountdownCancelledCallback: ((String, String) -> Unit)? = null
    var onCountdownExpiredCallback: ((String, Long, String) -> Unit)? = null
  }

  private var sensorManager: SensorManager? = null
  private var accelerometer: Sensor? = null
  private var wakeLock: PowerManager.WakeLock? = null
  private val shakeDetector: SOSShakeDetector = SOSShakeDetector("medium")
  private val fallDetector: SOSFallDetector = SOSFallDetector("medium")
  private var currentSensitivity: String = "medium"

  private val mainHandler = Handler(Looper.getMainLooper())
  private var countdownStartedAtMs: Long = 0L
  private var countdownTriggerTimestampMs: Long = 0L

  private val countdownTickRunnable = object : Runnable {
    override fun run() {
      val source = activeCountdownSource ?: return
      val nextRemaining = activeCountdownRemaining - 1
      if (nextRemaining > 0) {
        activeCountdownRemaining = nextRemaining
        showCountdownNotification(source, nextRemaining)
        onCountdownTickCallback?.invoke(source, nextRemaining)
        mainHandler.postDelayed(this, 1000L)
      } else {
        completeCountdownAndTrigger(source)
      }
    }
  }

  override fun onCreate() {
    super.onCreate()
    createNotificationChannels()
    sensorManager = getSystemService(Context.SENSOR_SERVICE) as? SensorManager
    accelerometer = sensorManager?.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_STOP -> {
        cancelActiveCountdownInternal("user", notifyJs = false)
        setMonitoringEnabledPref(false)
        stopForegroundServiceSafely()
        return START_NOT_STICKY
      }

      ACTION_CANCEL_TRIGGER -> {
        cancelActiveCountdownInternal("user", notifyJs = true)
        return if (isRunning) START_STICKY else START_NOT_STICKY
      }

      ACTION_SEND_NOW -> {
        val source = activeCountdownSource
        if (source != null) {
          mainHandler.removeCallbacks(countdownTickRunnable)
          completeCountdownAndTrigger(source)
        }
        return if (isRunning) START_STICKY else START_NOT_STICKY
      }

      ACTION_SET_CONFIGURING -> {
        val configuring = intent.getBooleanExtra(EXTRA_CONFIGURING, false)
        isConfiguringSettings = configuring
        if (configuring) {
          shakeDetector.updateSensitivity(currentSensitivity)
          fallDetector.reset()
        }
        return if (isRunning) START_STICKY else START_NOT_STICKY
      }

      ACTION_UPDATE_SENSITIVITY -> {
        val nextSens = intent.getStringExtra(EXTRA_SENSITIVITY) ?: "medium"
        currentSensitivity = nextSens
        shakeDetector.updateSensitivity(nextSens)
        fallDetector.setSensitivity(nextSens)
        setSensitivityPref(nextSens)
        return START_STICKY
      }

      ACTION_UPDATE_CONFIG -> {
        applyConfigFromIntentOrPrefs(intent)
        if (!isShakeEnabled && !isFallEnabled) {
          cancelActiveCountdownInternal("user", notifyJs = false)
          setMonitoringEnabledPref(false)
          stopForegroundServiceSafely()
          return START_NOT_STICKY
        }
        updateMonitoringNotification()
        return START_STICKY
      }

      else -> {
        applyConfigFromIntentOrPrefs(intent)

        if (!isShakeEnabled && !isFallEnabled) {
          setMonitoringEnabledPref(false)
          stopSelf()
          return START_NOT_STICKY
        }

        if (accelerometer == null) {
          // Graceful stop if device has no accelerometer; avoid restart loop
          setMonitoringEnabledPref(false)
          stopSelf()
          return START_NOT_STICKY
        }

        val notification = buildMonitoringNotification()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
          startForeground(
            MONITORING_NOTIFICATION_ID,
            notification,
            ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
          )
        } else {
          startForeground(MONITORING_NOTIFICATION_ID, notification)
        }

        if (!isRunning) {
          isRunning = true
          acquireWakeLockSafely()
          sensorManager?.registerListener(
            this,
            accelerometer,
            SensorManager.SENSOR_DELAY_GAME
          )
          onStateChangedCallback?.invoke(true)
        }
        setMonitoringEnabledPref(true)
        return START_STICKY
      }
    }
  }

  override fun onDestroy() {
    super.onDestroy()
    mainHandler.removeCallbacks(countdownTickRunnable)
    sensorManager?.unregisterListener(this)
    releaseWakeLockSafely()
    activeCountdownSource = null
    activeCountdownRemaining = 0
    if (isRunning) {
      isRunning = false
      onStateChangedCallback?.invoke(false)
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onSensorChanged(event: SensorEvent?) {
    if (event == null || event.sensor.type != Sensor.TYPE_ACCELEROMETER) return
    if (isConfiguringSettings) return

    val x = event.values[0]
    val y = event.values[1]
    val z = event.values[2]
    val nowMs = System.currentTimeMillis()

    // While a countdown is already active, ignore new triggers; for fall countdowns
    // check optional pickup-movement cancellation.
    val currentCountdown = activeCountdownSource
    if (currentCountdown != null) {
      if (currentCountdown == "fall" &&
        fallDetector.detectPickupMovement(x, y, z, nowMs, countdownStartedAtMs)
      ) {
        cancelActiveCountdownInternal("pickup", notifyJs = true)
      }
      return
    }

    if (isShakeEnabled) {
      val shakeTriggered = shakeDetector.onAccelerometerSample(x, y, z, nowMs)
      if (shakeTriggered) {
        startCountdown("shake", nowMs)
        return
      }
    }

    if (isFallEnabled) {
      val fallTriggered = fallDetector.onSensorSample(x, y, z, nowMs)
      if (fallTriggered) {
        startCountdown("fall", nowMs)
      }
    }
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {
    // No-op
  }

  private fun applyConfigFromIntentOrPrefs(intent: Intent?) {
    val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    val sens = intent?.getStringExtra(EXTRA_SENSITIVITY)
      ?: prefs.getString(KEY_SENSITIVITY, "medium")
      ?: "medium"

    val hasShakeExtra = intent?.hasExtra(EXTRA_SHAKE_ENABLED) == true
    val hasFallExtra = intent?.hasExtra(EXTRA_FALL_ENABLED) == true

    val shakeEnabled = if (hasShakeExtra) {
      intent!!.getBooleanExtra(EXTRA_SHAKE_ENABLED, true)
    } else if (prefs.contains(KEY_SHAKE_ENABLED)) {
      prefs.getBoolean(KEY_SHAKE_ENABLED, false)
    } else {
      // Backward compatibility if started with legacy ACTION_START without extras
      true
    }

    val fallEnabled = if (hasFallExtra) {
      intent!!.getBooleanExtra(EXTRA_FALL_ENABLED, false)
    } else {
      prefs.getBoolean(KEY_FALL_ENABLED, false)
    }

    val rawCountdown = if (intent?.hasExtra(EXTRA_COUNTDOWN_SECONDS) == true) {
      intent.getIntExtra(EXTRA_COUNTDOWN_SECONDS, 10)
    } else {
      prefs.getInt(KEY_COUNTDOWN_SECONDS, 10)
    }
    val clampedCountdown = rawCountdown.coerceIn(3, 30)

    currentSensitivity = sens
    isShakeEnabled = shakeEnabled
    isFallEnabled = fallEnabled
    countdownSeconds = clampedCountdown

    shakeDetector.updateSensitivity(sens)
    fallDetector.setSensitivity(sens)

    prefs.edit()
      .putString(KEY_SENSITIVITY, sens)
      .putBoolean(KEY_SHAKE_ENABLED, shakeEnabled)
      .putBoolean(KEY_FALL_ENABLED, fallEnabled)
      .putInt(KEY_COUNTDOWN_SECONDS, clampedCountdown)
      .apply()
  }

  private fun startCountdown(source: String, timestampMs: Long) {
    val initialSeconds = countdownSeconds.coerceIn(3, 30)
    activeCountdownSource = source
    activeCountdownRemaining = initialSeconds
    countdownStartedAtMs = timestampMs
    countdownTriggerTimestampMs = timestampMs
    fallDetector.resetPickupTracking()

    getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .edit()
      .putLong(KEY_PENDING_SHAKE_TS, timestampMs)
      .putString(KEY_PENDING_SHAKE_SENSITIVITY, currentSensitivity)
      .putString(KEY_PENDING_TRIGGER_SOURCE, source)
      .putBoolean(KEY_PENDING_AUTO_EXPIRED, false)
      .apply()

    showCountdownNotification(source, initialSeconds)
    onCountdownStartedCallback?.invoke(source, timestampMs, initialSeconds, currentSensitivity)

    mainHandler.removeCallbacks(countdownTickRunnable)
    mainHandler.postDelayed(countdownTickRunnable, 1000L)
  }

  private fun completeCountdownAndTrigger(source: String) {
    mainHandler.removeCallbacks(countdownTickRunnable)
    val triggerTs = if (countdownTriggerTimestampMs > 0L) countdownTriggerTimestampMs else System.currentTimeMillis()
    activeCountdownSource = null
    activeCountdownRemaining = 0

    getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .edit()
      .putLong(KEY_PENDING_SHAKE_TS, triggerTs)
      .putString(KEY_PENDING_SHAKE_SENSITIVITY, currentSensitivity)
      .putString(KEY_PENDING_TRIGGER_SOURCE, source)
      .putBoolean(KEY_PENDING_AUTO_EXPIRED, true)
      .apply()

    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
    nm?.cancel(TRIGGER_NOTIFICATION_ID)

    onCountdownExpiredCallback?.invoke(source, triggerTs, currentSensitivity)
    if (source == "shake") {
      onShakeCallback?.invoke(triggerTs, currentSensitivity)
    }

    // Bring Hidden SOS screen forward if allowed by Android OS, otherwise notification/background
    try {
      val openIntent = Intent(
        Intent.ACTION_VIEW,
        Uri.parse("mediscan-ai://hidden-sos?autoTrigger=$source")
      ).apply {
        setPackage(packageName)
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
      }
      startActivity(openIntent)
    } catch (_: Exception) {
      // Android background activity start restrictions may block this when locked;
      // the event remains persisted in prefs for immediate consumption when opened.
    }
  }

  private fun cancelActiveCountdownInternal(reason: String, notifyJs: Boolean) {
    mainHandler.removeCallbacks(countdownTickRunnable)
    val previousSource = activeCountdownSource
    activeCountdownSource = null
    activeCountdownRemaining = 0
    fallDetector.resetPickupTracking()
    clearPendingTriggerPrefs()

    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
    nm?.cancel(TRIGGER_NOTIFICATION_ID)

    if (notifyJs && previousSource != null) {
      onCountdownCancelledCallback?.invoke(previousSource, reason)
    }
  }

  private fun showCountdownNotification(source: String, remainingSeconds: Int) {
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return

    val openIntent = Intent(
      Intent.ACTION_VIEW,
      Uri.parse("mediscan-ai://hidden-sos?autoTrigger=$source")
    ).apply {
      setPackage(packageName)
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
    }
    val openPending = PendingIntent.getActivity(
      this,
      101,
      openIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val cancelIntent = Intent(this, SOSShakeService::class.java).apply {
      action = ACTION_CANCEL_TRIGGER
    }
    val cancelPending = PendingIntent.getService(
      this,
      102,
      cancelIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val sendNowIntent = Intent(this, SOSShakeService::class.java).apply {
      action = ACTION_SEND_NOW
    }
    val sendNowPending = PendingIntent.getService(
      this,
      104,
      sendNowIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val triggerLabel = if (source == "fall") "Possible fall detected" else "Shake gesture detected"
    val bodyText = "Possible emergency detected ($triggerLabel). SOS will be sent in ${remainingSeconds}s."

    // Do NOT expose emergency profile data or personal info on public lock-screen notifications
    val notification = NotificationCompat.Builder(this, ALERT_CHANNEL_ID)
      .setSmallIcon(android.R.drawable.ic_dialog_alert)
      .setContentTitle("CareShield AI Safety Countdown")
      .setContentText(bodyText)
      .setStyle(NotificationCompat.BigTextStyle().bigText(bodyText))
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setCategory(NotificationCompat.CATEGORY_ALARM)
      .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setContentIntent(openPending)
      .addAction(0, "Cancel SOS", cancelPending)
      .addAction(0, "Send SOS Now", sendNowPending)
      .build()

    nm.notify(TRIGGER_NOTIFICATION_ID, notification)
  }

  private fun updateMonitoringNotification() {
    if (!isRunning) return
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    nm.notify(MONITORING_NOTIFICATION_ID, buildMonitoringNotification())
  }

  private fun buildMonitoringNotification(): Notification {
    val stopIntent = Intent(this, SOSShakeService::class.java).apply {
      action = ACTION_STOP
    }
    val stopPending = PendingIntent.getService(
      this,
      103,
      stopIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val activeDescription = when {
      isShakeEnabled && isFallEnabled -> "SOS shake & fall monitoring is active"
      isFallEnabled -> "SOS fall monitoring is active"
      else -> "SOS shake monitoring is active"
    }

    return NotificationCompat.Builder(this, MONITORING_CHANNEL_ID)
      .setSmallIcon(android.R.drawable.ic_lock_idle_lock)
      .setContentTitle("CareShield AI")
      .setContentText(activeDescription)
      .setOngoing(true)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setVisibility(NotificationCompat.VISIBILITY_SECRET)
      .addAction(0, "Stop", stopPending)
      .build()
  }

  private fun createNotificationChannels() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return

      val monitoringChannel = NotificationChannel(
        MONITORING_CHANNEL_ID,
        "Safety Detection Monitoring",
        NotificationManager.IMPORTANCE_LOW
      ).apply {
        description = "Indicates when automatic SOS shake or fall monitoring is active"
        setShowBadge(false)
      }

      val alertChannel = NotificationChannel(
        ALERT_CHANNEL_ID,
        "Safety Countdown Alerts",
        NotificationManager.IMPORTANCE_HIGH
      ).apply {
        description = "Notifies when an automatic SOS countdown is active"
      }

      nm.createNotificationChannel(monitoringChannel)
      nm.createNotificationChannel(alertChannel)
    }
  }

  private fun acquireWakeLockSafely() {
    try {
      val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return
      wakeLock = pm.newWakeLock(
        PowerManager.PARTIAL_WAKE_LOCK,
        "MediScanAI::SOSShakeWakeLock"
      ).apply {
        setReferenceCounted(false)
        acquire()
      }
    } catch (_: Exception) {
      // Ignore if wake lock fails
    }
  }

  private fun releaseWakeLockSafely() {
    try {
      if (wakeLock?.isHeld == true) {
        wakeLock?.release()
      }
    } catch (_: Exception) {
      // Ignore
    } finally {
      wakeLock = null
    }
  }

  private fun stopForegroundServiceSafely() {
    mainHandler.removeCallbacks(countdownTickRunnable)
    sensorManager?.unregisterListener(this)
    releaseWakeLockSafely()
    activeCountdownSource = null
    activeCountdownRemaining = 0
    if (isRunning) {
      isRunning = false
      onStateChangedCallback?.invoke(false)
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
      stopForeground(STOP_FOREGROUND_REMOVE)
    } else {
      @Suppress("DEPRECATION")
      stopForeground(true)
    }
    stopSelf()
  }

  private fun setMonitoringEnabledPref(enabled: Boolean) {
    getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .edit()
      .putBoolean(KEY_MONITORING_ENABLED, enabled)
      .apply()
  }

  private fun setSensitivityPref(sensitivity: String) {
    getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .edit()
      .putString(KEY_SENSITIVITY, sensitivity)
      .apply()
  }

  private fun clearPendingTriggerPrefs() {
    getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .edit()
      .remove(KEY_PENDING_SHAKE_TS)
      .remove(KEY_PENDING_SHAKE_SENSITIVITY)
      .remove(KEY_PENDING_TRIGGER_SOURCE)
      .remove(KEY_PENDING_AUTO_EXPIRED)
      .apply()
  }
}
