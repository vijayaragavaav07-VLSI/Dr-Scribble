package com.mediscan.sos

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.health.connect.HealthConnectManager
import android.health.connect.ReadRecordsRequestUsingFilters
import android.health.connect.TimeInstantRangeFilter
import android.health.connect.datatypes.ActiveCaloriesBurnedRecord
import android.health.connect.datatypes.DistanceRecord
import android.health.connect.datatypes.HeartRateRecord
import android.health.connect.datatypes.OxygenSaturationRecord
import android.health.connect.datatypes.SleepSessionRecord
import android.health.connect.datatypes.StepsRecord
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import androidx.annotation.RequiresApi
import androidx.core.content.ContextCompat
import java.text.SimpleDateFormat
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executor
import java.util.concurrent.TimeUnit

object HealthFitnessHelper {
  private const val TAG = "MamoriRxHealth"
  private const val HEALTH_CONNECT_PKG = "com.google.android.apps.healthdata"
  private const val PREFS_NAME = "mediscan_health_sensor_cache"
  private const val KEY_LAST_RAW_STEPS = "last_raw_steps"
  private const val KEY_LAST_EVENT_MS = "last_event_ms"

  @Volatile
  private var activeListener: SensorEventListener? = null

  @Volatile
  private var activeSensorManager: SensorManager? = null

  private val HEALTH_PERMISSIONS = arrayOf(
    "android.permission.health.READ_STEPS",
    "android.permission.health.READ_HEART_RATE",
    "android.permission.health.READ_DISTANCE",
    "android.permission.health.READ_ACTIVE_CALORIES_BURNED",
    "android.permission.health.READ_OXYGEN_SATURATION",
    "android.permission.health.READ_SLEEP"
  )

  fun getCapabilities(context: Context): Map<String, Any?> {
    val sm = context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
    val hasStepCounter = sm?.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) != null
    val hasHeartRateSensor = sm?.getDefaultSensor(Sensor.TYPE_HEART_RATE) != null

    val activityRecognitionGranted =
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        ContextCompat.checkSelfPermission(
          context,
          Manifest.permission.ACTIVITY_RECOGNITION
        ) == PackageManager.PERMISSION_GRANTED
      } else {
        true
      }

    val hcSupported = Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE
    val hcInstalled = if (hcSupported) {
      context.getSystemService(Context.HEALTHCONNECT_SERVICE) != null
    } else {
      isPackageInstalled(context, HEALTH_CONNECT_PKG)
    }

    val hcPermissionsGranted = if (hcSupported) {
      HEALTH_PERMISSIONS.any { perm ->
        ContextCompat.checkSelfPermission(context, perm) == PackageManager.PERMISSION_GRANTED
      }
    } else {
      false
    }

    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val lastRaw = if (prefs.contains(KEY_LAST_RAW_STEPS)) {
      prefs.getLong(KEY_LAST_RAW_STEPS, -1L).takeIf { it >= 0L }
    } else {
      null
    }
    val lastEventMs = prefs.getLong(KEY_LAST_EVENT_MS, 0L)

    return mapOf(
      "androidApiLevel" to Build.VERSION.SDK_INT,
      "hasStepCounterSensor" to hasStepCounter,
      "hasHeartRateSensor" to hasHeartRateSensor,
      "activityRecognitionGranted" to activityRecognitionGranted,
      "healthConnectSupported" to hcSupported,
      "healthConnectAvailable" to hcInstalled,
      "healthConnectAuthorized" to hcPermissionsGranted,
      "lastRawStepSample" to lastRaw,
      "lastSensorEventTimestamp" to (if (lastEventMs > 0L) formatIso(lastEventMs) else null)
    )
  }

  private fun isPackageInstalled(context: Context, pkg: String): Boolean {
    return try {
      context.packageManager.getPackageInfo(pkg, 0)
      true
    } catch (_: Exception) {
      false
    }
  }

  fun openHealthConnectPermissions(context: Context): Boolean {
    return try {
      val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        Intent(HealthConnectManager.ACTION_MANAGE_HEALTH_PERMISSIONS).apply {
          putExtra(Intent.EXTRA_PACKAGE_NAME, context.packageName)
        }
      } else {
        Intent("android.health.connect.action.HEALTH_HOME_SETTINGS")
      }
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
      true
    } catch (_: Exception) {
      false
    }
  }

  /**
   * Reads a single cumulative hardware step-counter sample (since last reboot).
   * Returns null if sensor is unavailable, permission is missing, or timed out.
   */
  fun readHardwareStepCounterSample(context: Context): Long? {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      val granted = ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.ACTIVITY_RECOGNITION
      ) == PackageManager.PERMISSION_GRANTED
      if (!granted) return null
    }

    val sm = context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
      ?: return null
    val sensor = sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) ?: return null

    val latch = CountDownLatch(1)
    var sampleValue: Long? = null
    val mainHandler = Handler(Looper.getMainLooper())

    val listener = object : SensorEventListener {
      override fun onSensorChanged(event: SensorEvent?) {
        val v = event?.values?.firstOrNull()
        if (v != null && v >= 0f) {
          sampleValue = v.toLong()
          latch.countDown()
        }
      }

      override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}
    }

    val registered = sm.registerListener(
      listener,
      sensor,
      SensorManager.SENSOR_DELAY_UI,
      0,
      mainHandler
    )
    if (!registered) return null

    try {
      latch.await(1500, TimeUnit.MILLISECONDS)
    } catch (_: InterruptedException) {
    } finally {
      sm.unregisterListener(listener)
    }

    val result = sampleValue
    if (result != null) {
      saveLastRawSample(context, result, System.currentTimeMillis())
      Log.d(TAG, "One-shot TYPE_STEP_COUNTER raw sample=$result")
      return result
    }

    // Fallback to last cached raw sample if user is standing still during the 1.5s window
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    return if (prefs.contains(KEY_LAST_RAW_STEPS)) {
      prefs.getLong(KEY_LAST_RAW_STEPS, -1L).takeIf { it >= 0L }
    } else {
      null
    }
  }

  fun startStepCounterUpdates(
    context: Context,
    onStepSample: (Long, String) -> Unit
  ): Boolean {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      val granted = ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.ACTIVITY_RECOGNITION
      ) == PackageManager.PERMISSION_GRANTED
      if (!granted) {
        Log.w(TAG, "ACTIVITY_RECOGNITION denied; cannot start step counter listener")
        return false
      }
    }

    stopStepCounterUpdates(context)

    val sm = context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
      ?: return false
    val sensor = sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) ?: return false
    val appCtx = context.applicationContext
    val mainHandler = Handler(Looper.getMainLooper())

    val listener = object : SensorEventListener {
      override fun onSensorChanged(event: SensorEvent?) {
        val raw = event?.values?.firstOrNull() ?: return
        if (raw < 0f) return
        val stepsLong = raw.toLong()
        val nowMs = System.currentTimeMillis()
        saveLastRawSample(appCtx, stepsLong, nowMs)
        Log.d(TAG, "Live TYPE_STEP_COUNTER onSensorChanged raw=$stepsLong")
        onStepSample(stepsLong, formatIso(nowMs))
      }

      override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}
    }

    val ok = sm.registerListener(
      listener,
      sensor,
      SensorManager.SENSOR_DELAY_UI,
      0,
      mainHandler
    )
    if (ok) {
      activeSensorManager = sm
      activeListener = listener
      Log.d(TAG, "Continuous TYPE_STEP_COUNTER listener registered")
    } else {
      Log.w(TAG, "Failed to register TYPE_STEP_COUNTER listener")
    }
    return ok
  }

  fun stopStepCounterUpdates(context: Context) {
    val listener = activeListener ?: return
    val sm = activeSensorManager
      ?: (context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager)
    try {
      sm?.unregisterListener(listener)
    } catch (_: Exception) {
    }
    activeListener = null
    activeSensorManager = null
  }

  private fun saveLastRawSample(context: Context, rawSteps: Long, timeMs: Long) {
    try {
      context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        .edit()
        .putLong(KEY_LAST_RAW_STEPS, rawSteps)
        .putLong(KEY_LAST_EVENT_MS, timeMs)
        .apply()
    } catch (_: Exception) {
    }
  }

  fun readHealthConnectSummary(context: Context): Map<String, Any?> {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      return mapOf("available" to false, "reason" to "Requires Android 14+ Health Connect")
    }
    return readHealthConnectApi34(context)
  }

  @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
  private fun readHealthConnectApi34(context: Context): Map<String, Any?> {
    val manager = context.getSystemService(HealthConnectManager::class.java)
      ?: return mapOf("available" to false, "reason" to "Health Connect service unavailable")

    val zone = ZoneId.systemDefault()
    val today = LocalDate.now(zone)
    val startOfToday = today.atStartOfDay(zone).toInstant()
    val startOfWeek = today.minusDays(6).atStartOfDay(zone).toInstant()
    val now = Instant.now()

    val directExecutor = Executor { runnable -> runnable.run() }

    val weeklySteps = linkedMapOf<String, Long>()
    for (i in 6 downTo 0) {
      weeklySteps[today.minusDays(i.toLong()).toString()] = 0L
    }

    var todaySteps = 0L
    var stepsPermGranted = false
    var stepsRecordCount = 0
    if (hasPerm(context, "android.permission.health.READ_STEPS")) {
      stepsPermGranted = true
      val records = readRecordsSync(
        manager,
        StepsRecord::class.java,
        startOfWeek,
        now,
        directExecutor
      )
      stepsRecordCount = records.size
      for (r in records) {
        val dayKey = r.startTime.atZone(zone).toLocalDate().toString()
        val prev = weeklySteps[dayKey] ?: 0L
        weeklySteps[dayKey] = prev + r.count
      }
      todaySteps = weeklySteps[today.toString()] ?: 0L
    }

    var todayDistanceMeters = 0.0
    if (hasPerm(context, "android.permission.health.READ_DISTANCE")) {
      val records = readRecordsSync(
        manager,
        DistanceRecord::class.java,
        startOfToday,
        now,
        directExecutor
      )
      for (r in records) {
        todayDistanceMeters += r.distance.inMeters
      }
    }

    var todayCaloriesKcal = 0.0
    if (hasPerm(context, "android.permission.health.READ_ACTIVE_CALORIES_BURNED")) {
      val records = readRecordsSync(
        manager,
        ActiveCaloriesBurnedRecord::class.java,
        startOfToday,
        now,
        directExecutor
      )
      for (r in records) {
        todayCaloriesKcal += (r.energy.inCalories / 1000.0)
      }
    }

    var latestBpm: Double? = null
    var latestBpmTime: String? = null
    var latestBpmSource: String? = null
    val heartRatePermGranted = hasPerm(context, "android.permission.health.READ_HEART_RATE")
    if (heartRatePermGranted) {
      val records = readRecordsSync(
        manager,
        HeartRateRecord::class.java,
        startOfWeek,
        now,
        directExecutor
      )
      var latestSampleTime: Instant? = null
      for (r in records) {
        val originPkg = r.metadata.dataOrigin.packageName
        for (sample in r.samples) {
          if (latestSampleTime == null || sample.time.isAfter(latestSampleTime)) {
            latestSampleTime = sample.time
            latestBpm = sample.beatsPerMinute.toDouble()
            latestBpmTime = formatIso(sample.time.toEpochMilli())
            latestBpmSource = formatOriginLabel(context, originPkg)
          }
        }
      }
    }

    var latestSpo2: Double? = null
    var latestSpo2Time: String? = null
    var latestSpo2Source: String? = null
    val spo2PermGranted = hasPerm(context, "android.permission.health.READ_OXYGEN_SATURATION")
    if (spo2PermGranted) {
      val records = readRecordsSync(
        manager,
        OxygenSaturationRecord::class.java,
        startOfWeek,
        now,
        directExecutor
      )
      var latestTime: Instant? = null
      for (r in records) {
        if (latestTime == null || r.time.isAfter(latestTime)) {
          latestTime = r.time
          latestSpo2 = r.percentage.value
          latestSpo2Time = formatIso(r.time.toEpochMilli())
          latestSpo2Source = formatOriginLabel(context, r.metadata.dataOrigin.packageName)
        }
      }
    }

    var sleepMinutes = 0L
    var sleepDate: String? = null
    var sleepSource: String? = null
    val sleepPermGranted = hasPerm(context, "android.permission.health.READ_SLEEP")
    if (sleepPermGranted) {
      val yesterdayEvening = today.minusDays(1).atTime(18, 0).atZone(zone).toInstant()
      val records = readRecordsSync(
        manager,
        SleepSessionRecord::class.java,
        yesterdayEvening,
        now,
        directExecutor
      )
      for (r in records) {
        val mins = Duration.between(r.startTime, r.endTime).toMinutes()
        if (mins > 0) {
          sleepMinutes += mins
          sleepDate = r.endTime.atZone(zone).toLocalDate().toString()
          sleepSource = formatOriginLabel(context, r.metadata.dataOrigin.packageName)
        }
      }
    }

    val weeklyList = weeklySteps.entries.map { (date, steps) ->
      mapOf("date" to date, "steps" to steps)
    }

    return mapOf(
      "available" to true,
      "authorized" to stepsPermGranted,
      "heartRateAuthorized" to heartRatePermGranted,
      "spo2Authorized" to spo2PermGranted,
      "sleepAuthorized" to sleepPermGranted,
      "stepsRecordCount" to stepsRecordCount,
      "todaySteps" to todaySteps,
      "todayDistanceMeters" to todayDistanceMeters,
      "todayCaloriesKcal" to todayCaloriesKcal,
      "latestHeartRateBpm" to latestBpm,
      "latestHeartRateTime" to latestBpmTime,
      "latestHeartRateSource" to latestBpmSource,
      "latestSpo2Percent" to latestSpo2,
      "latestSpo2Time" to latestSpo2Time,
      "latestSpo2Source" to latestSpo2Source,
      "sleepMinutes" to (if (sleepMinutes > 0) sleepMinutes else null),
      "sleepDate" to sleepDate,
      "sleepSource" to sleepSource,
      "weeklySteps" to weeklyList
    )
  }

  private fun formatOriginLabel(context: Context, packageName: String?): String? {
    val pkg = packageName?.trim()?.takeIf { it.isNotEmpty() } ?: return null
    return try {
      val pm = context.packageManager
      val appInfo = pm.getApplicationInfo(pkg, 0)
      pm.getApplicationLabel(appInfo).toString()
    } catch (_: Exception) {
      pkg
    }
  }

  @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
  private fun <T : android.health.connect.datatypes.Record> readRecordsSync(
    manager: HealthConnectManager,
    recordClass: Class<T>,
    start: Instant,
    end: Instant,
    executor: Executor
  ): List<T> {
    val latch = CountDownLatch(1)
    var out: List<T> = emptyList()
    try {
      val request = ReadRecordsRequestUsingFilters.Builder(recordClass)
        .setTimeRangeFilter(TimeInstantRangeFilter.Builder().setStartTime(start).setEndTime(end).build())
        .build()
      manager.readRecords(
        request,
        executor,
        object : android.os.OutcomeReceiver<android.health.connect.ReadRecordsResponse<T>, android.health.connect.HealthConnectException> {
          override fun onResult(result: android.health.connect.ReadRecordsResponse<T>) {
            out = result.records
            latch.countDown()
          }

          override fun onError(error: android.health.connect.HealthConnectException) {
            latch.countDown()
          }
        }
      )
      latch.await(2500, TimeUnit.MILLISECONDS)
    } catch (_: Exception) {
    }
    return out
  }

  private fun hasPerm(context: Context, perm: String): Boolean {
    return ContextCompat.checkSelfPermission(context, perm) == PackageManager.PERMISSION_GRANTED
  }

  private fun formatIso(epochMs: Long): String {
    val sdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US)
    sdf.timeZone = TimeZone.getTimeZone("UTC")
    return sdf.format(Date(epochMs))
  }
}
