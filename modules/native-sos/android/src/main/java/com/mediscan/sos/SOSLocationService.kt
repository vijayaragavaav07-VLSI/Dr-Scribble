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
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.telephony.SmsManager
import android.telephony.SubscriptionManager
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

class SOSLocationService : Service() {

  companion object {
    const val ACTION_START = "com.mediscan.sos.LOCATION_ACTION_START"
    const val ACTION_STOP = "com.mediscan.sos.LOCATION_ACTION_STOP"

    const val EXTRA_EVENT_ID = "event_id"
    const val EXTRA_INTERVAL_SECONDS = "interval_seconds"
    const val EXTRA_TEST_MODE = "test_mode"
    const val EXTRA_AUTO_SMS = "auto_sms"
    const val EXTRA_SENDER_NAME = "sender_name"
    const val EXTRA_PHONE_NUMBERS = "phone_numbers"
    const val EXTRA_INITIAL_LAT = "initial_lat"
    const val EXTRA_INITIAL_LON = "initial_lon"

    private const val CHANNEL_ID = "mediscan_sos_live_location"
    private const val NOTIFICATION_ID = 4105

    @Volatile
    var isRunning: Boolean = false
      private set

    @Volatile
    var activeEventId: String? = null
      private set

    @Volatile
    var lastLatitude: Double? = null
      private set

    @Volatile
    var lastLongitude: Double? = null
      private set

    @Volatile
    var updatesSent: Int = 0
      private set

    @Volatile
    var intervalSeconds: Int = 120
      private set

    @Volatile
    var statusText: String = "Inactive"
      private set

    @Volatile
    var lastUpdatedIso: String? = null
      private set

    var onStateChangedCallback: (() -> Unit)? = null

    fun buildStatusMap(): Map<String, Any?> {
      return mapOf(
        "running" to isRunning,
        "eventId" to activeEventId,
        "latitude" to lastLatitude,
        "longitude" to lastLongitude,
        "updatesSent" to updatesSent,
        "intervalSeconds" to intervalSeconds,
        "statusText" to statusText,
        "lastUpdatedAt" to lastUpdatedIso
      )
    }
  }

  private var locationManager: LocationManager? = null
  private var wakeLock: PowerManager.WakeLock? = null
  private val mainHandler = Handler(Looper.getMainLooper())

  private var testModeEnabled: Boolean = true
  private var autoSmsEnabled: Boolean = false
  private var senderName: String = ""
  private var phoneNumbers: ArrayList<String> = arrayListOf()
  private var lastSmsSentAtMs: Long = 0L

  private val locationListener = object : LocationListener {
    override fun onLocationChanged(location: Location) {
      handleLocationUpdate(location.latitude, location.longitude)
    }

    @Deprecated("Deprecated in Java")
    override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}

    override fun onProviderEnabled(provider: String) {}

    override fun onProviderDisabled(provider: String) {
      if (!isRunning) return
      val lm = locationManager
      val anyEnabled = try {
        lm != null && (
          lm.isProviderEnabled(LocationManager.GPS_PROVIDER) ||
            lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)
          )
      } catch (_: Exception) {
        false
      }
      if (!anyEnabled) {
        statusText = "GPS disabled — waiting for location"
        updateNotification()
        notifyStateChanged()
      }
    }
  }

  private val periodicCheckRunnable = object : Runnable {
    override fun run() {
      if (!isRunning) return
      val lat = lastLatitude
      val lon = lastLongitude
      if (lat != null && lon != null) {
        maybeDispatchPeriodicSms(lat, lon)
      } else {
        tryLastKnownLocation()
      }
      mainHandler.postDelayed(this, 30_000L)
    }
  }

  override fun onCreate() {
    super.onCreate()
    locationManager = getSystemService(Context.LOCATION_SERVICE) as? LocationManager
    createNotificationChannel()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_STOP -> {
        stopTrackingInternal("Live location tracking stopped")
        return START_NOT_STICKY
      }
      ACTION_START -> {
        val eventId = intent.getStringExtra(EXTRA_EVENT_ID)?.takeIf { it.isNotBlank() }
          ?: "SOS-${System.currentTimeMillis()}"
        val interval = intent.getIntExtra(EXTRA_INTERVAL_SECONDS, 120).coerceIn(60, 600)
        val isTest = intent.getBooleanExtra(EXTRA_TEST_MODE, true)
        val autoSms = intent.getBooleanExtra(EXTRA_AUTO_SMS, false)
        val sender = intent.getStringExtra(EXTRA_SENDER_NAME) ?: ""
        val phones = intent.getStringArrayListExtra(EXTRA_PHONE_NUMBERS) ?: arrayListOf()

        val hasInitLat = intent.hasExtra(EXTRA_INITIAL_LAT)
        val hasInitLon = intent.hasExtra(EXTRA_INITIAL_LON)
        val initLat = if (hasInitLat) intent.getDoubleExtra(EXTRA_INITIAL_LAT, 0.0) else null
        val initLon = if (hasInitLon) intent.getDoubleExtra(EXTRA_INITIAL_LON, 0.0) else null

        startTrackingInternal(
          eventId = eventId,
          intervalSec = interval,
          isTest = isTest,
          autoSms = autoSms,
          sender = sender,
          phones = phones,
          initLat = initLat,
          initLon = initLon
        )
        return START_STICKY
      }
      else -> {
        if (!isRunning) {
          stopSelf()
        }
        return START_NOT_STICKY
      }
    }
  }

  private fun startTrackingInternal(
    eventId: String,
    intervalSec: Int,
    isTest: Boolean,
    autoSms: Boolean,
    sender: String,
    phones: ArrayList<String>,
    initLat: Double?,
    initLon: Double?
  ) {
    // Avoid duplicate listeners if already running
    unregisterLocationUpdates()
    mainHandler.removeCallbacks(periodicCheckRunnable)

    val isSameEvent = isRunning && activeEventId == eventId
    activeEventId = eventId
    intervalSeconds = intervalSec
    testModeEnabled = isTest
    autoSmsEnabled = autoSms
    senderName = sender
    phoneNumbers = phones

    if (!isSameEvent) {
      updatesSent = 0
      lastSmsSentAtMs = System.currentTimeMillis()
      lastLatitude = initLat
      lastLongitude = initLon
    } else if (initLat != null && initLon != null) {
      lastLatitude = initLat
      lastLongitude = initLon
    }

    lastUpdatedIso = nowIsoString()
    statusText = when {
      !hasLocationPermission() -> "Location permission denied"
      testModeEnabled -> "Safe Test Mode: live GPS tracked locally"
      else -> "Live GPS tracking active"
    }
    isRunning = true

    val notification = buildNotification()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      startForeground(
        NOTIFICATION_ID,
        notification,
        ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
      )
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }

    acquireWakeLock()
    registerLocationUpdates()
    mainHandler.postDelayed(periodicCheckRunnable, 30_000L)
    notifyStateChanged()
  }

  private fun stopTrackingInternal(reason: String) {
    isRunning = false
    mainHandler.removeCallbacks(periodicCheckRunnable)
    unregisterLocationUpdates()
    releaseWakeLock()
    activeEventId = null
    statusText = reason
    notifyStateChanged()

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
      stopForeground(STOP_FOREGROUND_REMOVE)
    } else {
      @Suppress("DEPRECATION")
      stopForeground(true)
    }
    stopSelf()
  }

  private fun hasLocationPermission(): Boolean {
    val fine = ContextCompat.checkSelfPermission(
      this,
      Manifest.permission.ACCESS_FINE_LOCATION
    ) == PackageManager.PERMISSION_GRANTED
    val coarse = ContextCompat.checkSelfPermission(
      this,
      Manifest.permission.ACCESS_COARSE_LOCATION
    ) == PackageManager.PERMISSION_GRANTED
    return fine || coarse
  }

  private fun registerLocationUpdates() {
    if (!hasLocationPermission()) {
      statusText = "Location permission denied"
      updateNotification()
      notifyStateChanged()
      return
    }
    val lm = locationManager ?: return
    val minTimeMs = minOf(30_000L, intervalSeconds * 1000L)
    var registeredAny = false

    try {
      if (lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
        lm.requestLocationUpdates(
          LocationManager.GPS_PROVIDER,
          minTimeMs,
          15f,
          locationListener,
          Looper.getMainLooper()
        )
        registeredAny = true
      }
    } catch (_: SecurityException) {
    } catch (_: Exception) {
    }

    try {
      if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
        lm.requestLocationUpdates(
          LocationManager.NETWORK_PROVIDER,
          minTimeMs,
          25f,
          locationListener,
          Looper.getMainLooper()
        )
        registeredAny = true
      }
    } catch (_: SecurityException) {
    } catch (_: Exception) {
    }

    if (!registeredAny) {
      statusText = "GPS services disabled — unable to update location"
      updateNotification()
      notifyStateChanged()
    } else {
      tryLastKnownLocation()
    }
  }

  private fun tryLastKnownLocation() {
    if (!hasLocationPermission()) return
    val lm = locationManager ?: return
    try {
      val gps = lm.getLastKnownLocation(LocationManager.GPS_PROVIDER)
      val net = lm.getLastKnownLocation(LocationManager.NETWORK_PROVIDER)
      val best = when {
        gps != null && net != null -> if (gps.time >= net.time) gps else net
        gps != null -> gps
        else -> net
      }
      if (best != null && lastLatitude == null) {
        handleLocationUpdate(best.latitude, best.longitude)
      }
    } catch (_: SecurityException) {
    } catch (_: Exception) {
    }
  }

  private fun unregisterLocationUpdates() {
    try {
      locationManager?.removeUpdates(locationListener)
    } catch (_: Exception) {
    }
  }

  private fun handleLocationUpdate(lat: Double, lon: Double) {
    if (!isRunning) return
    lastLatitude = lat
    lastLongitude = lon
    lastUpdatedIso = nowIsoString()
    maybeDispatchPeriodicSms(lat, lon)
    updateNotification()
    notifyStateChanged()
  }

  private fun maybeDispatchPeriodicSms(lat: Double, lon: Double) {
    val nowMs = System.currentTimeMillis()
    val intervalMs = maxOf(60, intervalSeconds) * 1000L
    if (nowMs - lastSmsSentAtMs < intervalMs) {
      return
    }
    lastSmsSentAtMs = nowMs
    val nextCount = updatesSent + 1

    if (testModeEnabled) {
      updatesSent = nextCount
      statusText = "Safe Test Mode: simulated update #$nextCount"
      return
    }

    if (!autoSmsEnabled || phoneNumbers.isEmpty()) {
      updatesSent = nextCount
      statusText = "Live GPS updated locally (Auto SMS off or no contacts)"
      return
    }

    val hasSmsPerm = ContextCompat.checkSelfPermission(
      this,
      Manifest.permission.SEND_SMS
    ) == PackageManager.PERMISSION_GRANTED
    if (!hasSmsPerm) {
      statusText = "Location updated locally (SEND_SMS permission denied)"
      return
    }

    val eventId = activeEventId ?: "SOS"
    val timestamp = nowIsoString()
    val senderLine = if (senderName.isNotBlank()) "From: $senderName\n" else ""
    val mapsUrl = "https://www.google.com/maps?q=$lat,$lon"
    val message =
      "LIVE SOS LOCATION UPDATE #$nextCount\n\n" +
        "${senderLine}Event ID: $eventId\n" +
        "Time: $timestamp\n" +
        "Updated Location: $mapsUrl"

    try {
      val smsManager = getSmsManager()
      var sentCount = 0
      for (phone in phoneNumbers.distinct()) {
        val cleaned = phone.trim()
        if (cleaned.isEmpty()) continue
        val parts = smsManager.divideMessage(message)
        if (parts.size > 1) {
          smsManager.sendMultipartTextMessage(cleaned, null, parts, null, null)
        } else {
          smsManager.sendTextMessage(cleaned, null, message, null, null)
        }
        sentCount++
      }
      updatesSent = nextCount
      statusText = "Location SMS #$nextCount sent to $sentCount contact(s)"
    } catch (e: Exception) {
      statusText = "Location updated locally (SMS failed: ${e.message ?: "error"})"
    }
  }

  private fun getSmsManager(): SmsManager {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      val defaultSubId = SubscriptionManager.getDefaultSmsSubscriptionId()
      if (defaultSubId != SubscriptionManager.INVALID_SUBSCRIPTION_ID) {
        val subMgr = getSystemService(SmsManager::class.java)
          ?.createForSubscriptionId(defaultSubId)
        if (subMgr != null) return subMgr
      }
      return getSystemService(SmsManager::class.java)
        ?: throw IllegalStateException("SmsManager unavailable")
    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP_MR1) {
      val defaultSubId = SubscriptionManager.getDefaultSmsSubscriptionId()
      if (defaultSubId != SubscriptionManager.INVALID_SUBSCRIPTION_ID) {
        @Suppress("DEPRECATION")
        return SmsManager.getSmsManagerForSubscriptionId(defaultSubId)
      }
      @Suppress("DEPRECATION")
      return SmsManager.getDefault()
    } else {
      @Suppress("DEPRECATION")
      return SmsManager.getDefault()
    }
  }

  private fun createNotificationChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val manager = getSystemService(NotificationManager::class.java) ?: return
      val channel = NotificationChannel(
        CHANNEL_ID,
        "SOS Live Location Tracking",
        NotificationManager.IMPORTANCE_LOW
      ).apply {
        description = "Persistent notification while SOS live location sharing is active."
      }
      manager.createNotificationChannel(channel)
    }
  }

  private fun buildNotification(): Notification {
    val openIntent = packageManager.getLaunchIntentForPackage(packageName)?.apply {
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
    }
    val openPendingIntent = PendingIntent.getActivity(
      this,
      4105,
      openIntent ?: Intent(),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val stopIntent = Intent(this, SOSLocationService::class.java).apply {
      action = ACTION_STOP
    }
    val stopPendingIntent = PendingIntent.getService(
      this,
      4106,
      stopIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val lat = lastLatitude
    val lon = lastLongitude
    val coordsText = if (lat != null && lon != null) {
      String.format(Locale.US, "%.4f, %.4f", lat, lon)
    } else {
      "Acquiring GPS..."
    }
    val intervalMin = maxOf(1, intervalSeconds / 60)
    val content = "$coordsText • Updates: $updatesSent • Every ${intervalMin}m"

    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(android.R.drawable.ic_menu_mylocation)
      .setContentTitle("MamoriRx AI — Live SOS Location Active")
      .setContentText(content)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setContentIntent(openPendingIntent)
      .addAction(
        android.R.drawable.ic_menu_close_clear_cancel,
        "Resolve / Stop SOS",
        stopPendingIntent
      )
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .build()
  }

  private fun updateNotification() {
    if (!isRunning) return
    val manager = getSystemService(NotificationManager::class.java) ?: return
    manager.notify(NOTIFICATION_ID, buildNotification())
  }

  private fun notifyStateChanged() {
    onStateChangedCallback?.invoke()
  }

  private fun nowIsoString(): String {
    val sdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US)
    sdf.timeZone = TimeZone.getTimeZone("UTC")
    return sdf.format(Date())
  }

  private fun acquireWakeLock() {
    if (wakeLock?.isHeld == true) return
    val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return
    wakeLock = pm.newWakeLock(
      PowerManager.PARTIAL_WAKE_LOCK,
      "MamoriRxAI:SOSLiveLocationWakeLock"
    ).apply {
      acquire(2 * 60 * 60 * 1000L) // max 2 hours safety cap
    }
  }

  private fun releaseWakeLock() {
    try {
      if (wakeLock?.isHeld == true) {
        wakeLock?.release()
      }
    } catch (_: Exception) {
    }
    wakeLock = null
  }

  override fun onDestroy() {
    isRunning = false
    mainHandler.removeCallbacks(periodicCheckRunnable)
    unregisterLocationUpdates()
    releaseWakeLock()
    super.onDestroy()
  }

  override fun onBind(intent: Intent?): IBinder? = null
}
