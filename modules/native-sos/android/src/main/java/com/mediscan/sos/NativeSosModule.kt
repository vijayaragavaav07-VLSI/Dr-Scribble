package com.mediscan.sos

import android.Manifest
import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.provider.OpenableColumns
import android.provider.Settings
import android.telephony.SmsManager
import android.telephony.SubscriptionManager
import android.telephony.TelephonyManager
import androidx.core.content.ContextCompat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject
import java.util.concurrent.atomic.AtomicBoolean
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

class NativeSosModule : Module() {

  private var pendingAudioPromise: Promise? = null
  private val pickAudioRequestCode = 4205

  private fun getContext(): Context {
    return appContext.reactContext ?: throw IllegalStateException("React context unavailable")
  }

  private fun buildStatusMap(context: Context): Map<String, Any> {
    val prefs = context.getSharedPreferences(
      SOSShakeService.PREFS_NAME,
      Context.MODE_PRIVATE
    )
    val sensorManager = context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
    val sensorAvailable = sensorManager?.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) != null

    val notificationGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.POST_NOTIFICATIONS
      ) == PackageManager.PERMISSION_GRANTED
    } else {
      true
    }

    val smsPermissionGranted = ContextCompat.checkSelfPermission(
      context,
      Manifest.permission.SEND_SMS
    ) == PackageManager.PERMISSION_GRANTED

    val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
    val ignoringBattery = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && pm != null) {
      pm.isIgnoringBatteryOptimizations(context.packageName)
    } else {
      true
    }

    val countdownSecs = prefs.getInt(SOSShakeService.KEY_COUNTDOWN_SECONDS, 10)
    val activeSource = SOSShakeService.activeCountdownSource ?: ""
    val activeRem = SOSShakeService.activeCountdownRemaining

    return mapOf(
      "supported" to true,
      "running" to SOSShakeService.isRunning,
      "sensorAvailable" to sensorAvailable,
      "sensitivity" to (prefs.getString(SOSShakeService.KEY_SENSITIVITY, "medium") ?: "medium"),
      "shakeEnabled" to prefs.getBoolean(SOSShakeService.KEY_SHAKE_ENABLED, false),
      "fallEnabled" to prefs.getBoolean(SOSShakeService.KEY_FALL_ENABLED, false),
      "countdownSeconds" to countdownSecs,
      "activeCountdownSource" to activeSource,
      "activeCountdownRemaining" to activeRem,
      "startAfterReboot" to prefs.getBoolean(SOSShakeService.KEY_START_AFTER_BOOT, false),
      "notificationPermissionGranted" to notificationGranted,
      "smsPermissionGranted" to smsPermissionGranted,
      "ignoringBatteryOptimizations" to ignoringBattery,
      "canScheduleExactAlarms" to MedicineReminderScheduler.canScheduleExactAlarms(context),
      "androidApiLevel" to Build.VERSION.SDK_INT
    )
  }

  private fun checkSimReady(context: Context): String? {
    val tm = context.getSystemService(Context.TELEPHONY_SERVICE) as? TelephonyManager
      ?: return null
    return when (tm.simState) {
      TelephonyManager.SIM_STATE_ABSENT -> "No SIM card detected in phone"
      TelephonyManager.SIM_STATE_PIN_REQUIRED,
      TelephonyManager.SIM_STATE_PUK_REQUIRED,
      TelephonyManager.SIM_STATE_NETWORK_LOCKED -> "SIM card is locked"
      else -> null
    }
  }

  private fun getSmsManager(context: Context): SmsManager {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      val defaultSubId = SubscriptionManager.getDefaultSmsSubscriptionId()
      if (defaultSubId != SubscriptionManager.INVALID_SUBSCRIPTION_ID) {
        val subMgr = context.getSystemService(SmsManager::class.java)
          ?.createForSubscriptionId(defaultSubId)
        if (subMgr != null) return subMgr
      }
      return context.getSystemService(SmsManager::class.java)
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

  private fun sendSingleRecipientSms(
    context: Context,
    smsManager: SmsManager,
    phoneNumber: String,
    message: String,
    requestBaseId: Int,
    onDone: (Map<String, Any>) -> Unit
  ) {
    val parts = smsManager.divideMessage(message)
    if (parts.isNullOrEmpty()) {
      onDone(
        mapOf(
          "phoneNumber" to phoneNumber,
          "status" to "failed",
          "detail" to "Empty SMS message"
        )
      )
      return
    }

    val totalParts = parts.size
    val sentAction = "com.mediscan.sos.SMS_SENT_$requestBaseId"
    val deliveredAction = "com.mediscan.sos.SMS_DELIVERED_$requestBaseId"

    var sentAckCount = 0
    var sentSuccessCount = 0
    var deliveredAckCount = 0
    var deliveredSuccessCount = 0
    var failedError: String? = null
    val finished = AtomicBoolean(false)
    val mainHandler = Handler(Looper.getMainLooper())

    var sentReceiver: BroadcastReceiver? = null
    var deliveredReceiver: BroadcastReceiver? = null

    fun complete(status: String, detail: String?) {
      if (!finished.compareAndSet(false, true)) return
      try {
        sentReceiver?.let { context.unregisterReceiver(it) }
      } catch (_: Exception) {}
      try {
        deliveredReceiver?.let { context.unregisterReceiver(it) }
      } catch (_: Exception) {}

      val map = mutableMapOf<String, Any>(
        "phoneNumber" to phoneNumber,
        "status" to status
      )
      if (detail != null) {
        map["detail"] = detail
      }
      onDone(map)
    }

    sentReceiver = object : BroadcastReceiver() {
      override fun onReceive(ctx: Context?, intent: Intent?) {
        sentAckCount += 1
        if (resultCode == Activity.RESULT_OK) {
          sentSuccessCount += 1
        } else {
          failedError = when (resultCode) {
            SmsManager.RESULT_ERROR_GENERIC_FAILURE -> "Generic SMS failure (check SIM/network)"
            SmsManager.RESULT_ERROR_NO_SERVICE -> "No cellular service"
            SmsManager.RESULT_ERROR_NULL_PDU -> "Null PDU"
            SmsManager.RESULT_ERROR_RADIO_OFF -> "Cellular radio is off"
            else -> "SMS send failed (code $resultCode)"
          }
        }

        if (sentAckCount >= totalParts) {
          if (failedError != null || sentSuccessCount < totalParts) {
            complete("failed", failedError ?: "Partial SMS send failure")
          } else {
            // SMS_SENT succeeded; wait briefly for SMS_DELIVERED if carrier supports it,
            // otherwise report "sent" (never falsely report "delivered").
            mainHandler.postDelayed({
              if (!finished.get()) {
                complete("sent", "Accepted by carrier; delivery confirmation pending/unsupported")
              }
            }, 3000L)
          }
        }
      }
    }

    deliveredReceiver = object : BroadcastReceiver() {
      override fun onReceive(ctx: Context?, intent: Intent?) {
        deliveredAckCount += 1
        if (resultCode == Activity.RESULT_OK) {
          deliveredSuccessCount += 1
        }
        if (deliveredAckCount >= totalParts && sentSuccessCount >= totalParts) {
          if (deliveredSuccessCount >= totalParts) {
            complete("delivered", "Confirmed delivered to recipient")
          } else {
            complete("sent", "Sent to carrier; delivery report returned code $resultCode")
          }
        }
      }
    }

    val receiverFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      Context.RECEIVER_NOT_EXPORTED
    } else {
      0
    }

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      context.registerReceiver(sentReceiver, IntentFilter(sentAction), receiverFlags)
      context.registerReceiver(deliveredReceiver, IntentFilter(deliveredAction), receiverFlags)
    } else {
      @Suppress("UnspecifiedRegisterReceiverFlag")
      context.registerReceiver(sentReceiver, IntentFilter(sentAction))
      @Suppress("UnspecifiedRegisterReceiverFlag")
      context.registerReceiver(deliveredReceiver, IntentFilter(deliveredAction))
    }

    val sentIntents = ArrayList<PendingIntent>(totalParts)
    val deliveredIntents = ArrayList<PendingIntent>(totalParts)
    val piFlags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE

    for (i in 0 until totalParts) {
      sentIntents.add(
        PendingIntent.getBroadcast(
          context,
          requestBaseId * 100 + i,
          Intent(sentAction).setPackage(context.packageName),
          piFlags
        )
      )
      deliveredIntents.add(
        PendingIntent.getBroadcast(
          context,
          requestBaseId * 100 + 50 + i,
          Intent(deliveredAction).setPackage(context.packageName),
          piFlags
        )
      )
    }

    // Overall safety timeout if carrier never fires SMS_SENT
    mainHandler.postDelayed({
      if (!finished.get()) {
        if (sentSuccessCount >= totalParts) {
          complete("sent", "Sent; delivery report not received")
        } else {
          complete("delivery_unknown", "Timed out waiting for SMS carrier confirmation")
        }
      }
    }, 9000L)

    try {
      smsManager.sendMultipartTextMessage(
        phoneNumber,
        null,
        parts,
        sentIntents,
        deliveredIntents
      )
    } catch (e: Exception) {
      complete("failed", e.message ?: "Failed to invoke SmsManager")
    }
  }

  override fun definition() = ModuleDefinition {
    Name("NativeSos")

    Events(
      "onShakeDetected",
      "onServiceStateChanged",
      "onSosCountdownStarted",
      "onSosCountdownTick",
      "onSosCountdownCancelled",
      "onSosCountdownExpired",
      "onReminderAction",
      "onThermalStatusChanged"
    )

    OnCreate {
      SOSShakeService.onShakeCallback = { timestamp, sensitivity ->
        sendEvent(
          "onShakeDetected",
          mapOf(
            "timestamp" to timestamp,
            "sensitivity" to sensitivity
          )
        )
      }
      SOSShakeService.onStateChangedCallback = { running ->
        sendEvent("onServiceStateChanged", mapOf("running" to running))
      }
      SOSShakeService.onCountdownStartedCallback = { source, timestamp, remaining, sensitivity ->
        sendEvent(
          "onSosCountdownStarted",
          mapOf(
            "source" to source,
            "timestamp" to timestamp,
            "remainingSeconds" to remaining,
            "sensitivity" to sensitivity
          )
        )
      }
      SOSShakeService.onCountdownTickCallback = { source, remaining ->
        sendEvent(
          "onSosCountdownTick",
          mapOf(
            "source" to source,
            "remainingSeconds" to remaining
          )
        )
      }
      SOSShakeService.onCountdownCancelledCallback = { source, reason ->
        sendEvent(
          "onSosCountdownCancelled",
          mapOf(
            "source" to source,
            "reason" to reason
          )
        )
      }
      SOSShakeService.onCountdownExpiredCallback = { source, timestamp, sensitivity ->
        sendEvent(
          "onSosCountdownExpired",
          mapOf(
            "source" to source,
            "timestamp" to timestamp,
            "sensitivity" to sensitivity
          )
        )
      }
      MedicineReminderReceiver.onReminderActionCallback = {
          reminderId,
          patientId,
          medicineName,
          action,
          actionTime ->
        sendEvent(
          "onReminderAction",
          mapOf(
            "reminderId" to reminderId,
            "patientId" to patientId,
            "medicineName" to medicineName,
            "action" to action,
            "actionTime" to actionTime
          )
        )
      }
      ThermalMonitorHelper.onThermalChangedCallback = { snapshot ->
        sendEvent("onThermalStatusChanged", snapshot)
      }
      appContext.reactContext?.let { ctx ->
        ThermalMonitorHelper.startListenerIfSupported(ctx)
      }
    }

    OnDestroy {
      SOSShakeService.onShakeCallback = null
      SOSShakeService.onStateChangedCallback = null
      SOSShakeService.onCountdownStartedCallback = null
      SOSShakeService.onCountdownTickCallback = null
      SOSShakeService.onCountdownCancelledCallback = null
      SOSShakeService.onCountdownExpiredCallback = null
      MedicineReminderReceiver.onReminderActionCallback = null
      ThermalMonitorHelper.onThermalChangedCallback = null
      appContext.reactContext?.let { ctx ->
        ThermalMonitorHelper.stopListenerIfSupported(ctx)
      }
      MedicineReminderScheduler.stopRingtonePreview()
    }

    OnActivityResult { _, payload ->
      if (payload.requestCode != pickAudioRequestCode) return@OnActivityResult
      val promise = pendingAudioPromise ?: return@OnActivityResult
      pendingAudioPromise = null

      if (payload.resultCode != Activity.RESULT_OK) {
        promise.resolve(null)
        return@OnActivityResult
      }

      val uri = payload.data?.data
      if (uri == null) {
        promise.resolve(null)
        return@OnActivityResult
      }

      val context = appContext.reactContext
      if (context != null) {
        try {
          context.contentResolver.takePersistableUriPermission(
            uri,
            Intent.FLAG_GRANT_READ_URI_PERMISSION
          )
        } catch (_: Exception) {
          // Some providers don't support persistable grants; resolvePlayableUri handles fallback
        }
      }

      var title = "Custom Audio"
      if (context != null) {
        try {
          context.contentResolver.query(uri, null, null, null, null)?.use { cursor ->
            val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
            if (idx >= 0 && cursor.moveToFirst()) {
              title = cursor.getString(idx) ?: title
            }
          }
        } catch (_: Exception) {}
      }

      promise.resolve(
        mapOf(
          "uri" to uri.toString(),
          "title" to title
        )
      )
    }

    AsyncFunction("scheduleMedicineReminder") { reminderJsonString: String ->
      val context = getContext()
      val obj = JSONObject(reminderJsonString)
      MedicineReminderScheduler.upsertAndScheduleReminder(context, obj)
    }

    AsyncFunction("cancelMedicineReminder") { reminderId: String ->
      val context = getContext()
      MedicineReminderScheduler.cancelReminder(context, reminderId)
      true
    }

    AsyncFunction("consumePendingReminderActions") {
      val context = getContext()
      MedicineReminderScheduler.consumePendingActions(context)
    }

    AsyncFunction("getSystemRingtones") {
      val context = getContext()
      MedicineReminderScheduler.getSystemRingtones(context)
    }

    AsyncFunction("previewRingtone") { uri: String? ->
      val context = getContext()
      MedicineReminderScheduler.previewRingtone(context, uri)
    }

    AsyncFunction("stopRingtonePreview") {
      MedicineReminderScheduler.stopRingtonePreview()
      true
    }

    AsyncFunction("openExactAlarmSettings") {
      val context = getContext()
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val intent = Intent(
          Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
          Uri.parse("package:${context.packageName}")
        ).apply {
          flags = Intent.FLAG_ACTIVITY_NEW_TASK
        }
        context.startActivity(intent)
        true
      } else {
        false
      }
    }

    AsyncFunction("pickCustomAudio") { promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.resolve(null)
        return@AsyncFunction
      }
      pendingAudioPromise?.resolve(null)
      pendingAudioPromise = promise
      val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
        addCategory(Intent.CATEGORY_OPENABLE)
        type = "audio/*"
        addFlags(
          Intent.FLAG_GRANT_READ_URI_PERMISSION or
            Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
        )
      }
      activity.startActivityForResult(intent, pickAudioRequestCode)
    }

    AsyncFunction("getThermalSnapshot") {
      val context = getContext()
      ThermalMonitorHelper.getSnapshot(context)
    }

    AsyncFunction("configureThermalAlerts") { enabled: Boolean, threshold: String ->
      val context = getContext()
      ThermalMonitorHelper.configureAlerts(context, enabled, threshold)
    }

    AsyncFunction("startMonitoring") { sensitivity: String ->
      val context = getContext()
      val intent = Intent(context, SOSShakeService::class.java).apply {
        action = SOSShakeService.ACTION_START
        putExtra(SOSShakeService.EXTRA_SENSITIVITY, sensitivity)
      }
      ContextCompat.startForegroundService(context, intent)
      buildStatusMap(context)
    }

    AsyncFunction("startMonitoringConfig") {
        shakeEnabled: Boolean,
        fallEnabled: Boolean,
        sensitivity: String,
        countdownSeconds: Int ->
      val context = getContext()
      val prefs = context.getSharedPreferences(SOSShakeService.PREFS_NAME, Context.MODE_PRIVATE)
      prefs.edit()
        .putBoolean(SOSShakeService.KEY_SHAKE_ENABLED, shakeEnabled)
        .putBoolean(SOSShakeService.KEY_FALL_ENABLED, fallEnabled)
        .putString(SOSShakeService.KEY_SENSITIVITY, sensitivity)
        .putInt(SOSShakeService.KEY_COUNTDOWN_SECONDS, countdownSeconds.coerceIn(3, 30))
        .apply()

      if (shakeEnabled || fallEnabled) {
        val intent = Intent(context, SOSShakeService::class.java).apply {
          action = SOSShakeService.ACTION_START
          putExtra(SOSShakeService.EXTRA_SHAKE_ENABLED, shakeEnabled)
          putExtra(SOSShakeService.EXTRA_FALL_ENABLED, fallEnabled)
          putExtra(SOSShakeService.EXTRA_SENSITIVITY, sensitivity)
          putExtra(SOSShakeService.EXTRA_COUNTDOWN_SECONDS, countdownSeconds.coerceIn(3, 30))
        }
        ContextCompat.startForegroundService(context, intent)
      } else if (SOSShakeService.isRunning) {
        val intent = Intent(context, SOSShakeService::class.java).apply {
          action = SOSShakeService.ACTION_STOP
        }
        context.startService(intent)
      }
      buildStatusMap(context)
    }

    AsyncFunction("updateMonitoringConfig") {
        shakeEnabled: Boolean,
        fallEnabled: Boolean,
        sensitivity: String,
        countdownSeconds: Int ->
      val context = getContext()
      val prefs = context.getSharedPreferences(SOSShakeService.PREFS_NAME, Context.MODE_PRIVATE)
      prefs.edit()
        .putBoolean(SOSShakeService.KEY_SHAKE_ENABLED, shakeEnabled)
        .putBoolean(SOSShakeService.KEY_FALL_ENABLED, fallEnabled)
        .putString(SOSShakeService.KEY_SENSITIVITY, sensitivity)
        .putInt(SOSShakeService.KEY_COUNTDOWN_SECONDS, countdownSeconds.coerceIn(3, 30))
        .apply()

      if (SOSShakeService.isRunning) {
        val intent = Intent(context, SOSShakeService::class.java).apply {
          action = SOSShakeService.ACTION_UPDATE_CONFIG
          putExtra(SOSShakeService.EXTRA_SHAKE_ENABLED, shakeEnabled)
          putExtra(SOSShakeService.EXTRA_FALL_ENABLED, fallEnabled)
          putExtra(SOSShakeService.EXTRA_SENSITIVITY, sensitivity)
          putExtra(SOSShakeService.EXTRA_COUNTDOWN_SECONDS, countdownSeconds.coerceIn(3, 30))
        }
        context.startService(intent)
      }
      buildStatusMap(context)
    }

    AsyncFunction("setConfiguringSettings") { configuring: Boolean ->
      val context = getContext()
      if (SOSShakeService.isRunning) {
        val intent = Intent(context, SOSShakeService::class.java).apply {
          action = SOSShakeService.ACTION_SET_CONFIGURING
          putExtra(SOSShakeService.EXTRA_CONFIGURING, configuring)
        }
        context.startService(intent)
      }
      configuring
    }

    AsyncFunction("cancelActiveCountdown") {
      val context = getContext()
      if (SOSShakeService.isRunning || SOSShakeService.activeCountdownSource != null) {
        val intent = Intent(context, SOSShakeService::class.java).apply {
          action = SOSShakeService.ACTION_CANCEL_TRIGGER
        }
        context.startService(intent)
      }
      true
    }

    AsyncFunction("sendSosNow") {
      val context = getContext()
      if (SOSShakeService.activeCountdownSource != null) {
        val intent = Intent(context, SOSShakeService::class.java).apply {
          action = SOSShakeService.ACTION_SEND_NOW
        }
        context.startService(intent)
      }
      true
    }

    AsyncFunction("consumePendingAutoTrigger") {
      val context = getContext()
      val prefs = context.getSharedPreferences(SOSShakeService.PREFS_NAME, Context.MODE_PRIVATE)
      val ts = prefs.getLong(SOSShakeService.KEY_PENDING_SHAKE_TS, 0L)
      if (ts <= 0L) {
        null
      } else {
        val sens = prefs.getString(SOSShakeService.KEY_PENDING_SHAKE_SENSITIVITY, "medium") ?: "medium"
        val source = prefs.getString(SOSShakeService.KEY_PENDING_TRIGGER_SOURCE, "shake") ?: "shake"
        val expired = prefs.getBoolean(SOSShakeService.KEY_PENDING_AUTO_EXPIRED, false)
        if (expired) {
          prefs.edit()
            .remove(SOSShakeService.KEY_PENDING_SHAKE_TS)
            .remove(SOSShakeService.KEY_PENDING_SHAKE_SENSITIVITY)
            .remove(SOSShakeService.KEY_PENDING_TRIGGER_SOURCE)
            .remove(SOSShakeService.KEY_PENDING_AUTO_EXPIRED)
            .apply()
        }
        mapOf(
          "source" to source,
          "timestamp" to ts,
          "sensitivity" to sens,
          "expired" to expired
        )
      }
    }

    AsyncFunction("stopMonitoring") {
      val context = getContext()
      val intent = Intent(context, SOSShakeService::class.java).apply {
        action = SOSShakeService.ACTION_STOP
      }
      context.startService(intent)
      buildStatusMap(context)
    }

    AsyncFunction("updateSensitivity") { sensitivity: String ->
      val context = getContext()
      val prefs = context.getSharedPreferences(SOSShakeService.PREFS_NAME, Context.MODE_PRIVATE)
      prefs.edit().putString(SOSShakeService.KEY_SENSITIVITY, sensitivity).apply()

      if (SOSShakeService.isRunning) {
        val intent = Intent(context, SOSShakeService::class.java).apply {
          action = SOSShakeService.ACTION_UPDATE_SENSITIVITY
          putExtra(SOSShakeService.EXTRA_SENSITIVITY, sensitivity)
        }
        context.startService(intent)
      }
      buildStatusMap(context)
    }

    AsyncFunction("setStartAfterReboot") { enabled: Boolean ->
      val context = getContext()
      context.getSharedPreferences(SOSShakeService.PREFS_NAME, Context.MODE_PRIVATE)
        .edit()
        .putBoolean(SOSShakeService.KEY_START_AFTER_BOOT, enabled)
        .apply()
      enabled
    }

    AsyncFunction("getStatus") {
      val context = getContext()
      buildStatusMap(context)
    }

    AsyncFunction("derivePbkdf2Sha256") { password: String, saltHex: String, iterations: Int ->
      val cleanHex = saltHex.trim()
      val saltBytes = ByteArray(cleanHex.length / 2) { i ->
        cleanHex.substring(i * 2, i * 2 + 2).toInt(16).toByte()
      }
      val spec = PBEKeySpec(password.toCharArray(), saltBytes, iterations, 256)
      val factory = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
      val derived = factory.generateSecret(spec).encoded
      derived.joinToString("") { "%02x".format(it) }
    }

    AsyncFunction("consumePendingShakeEvent") {
      val context = getContext()
      val prefs = context.getSharedPreferences(SOSShakeService.PREFS_NAME, Context.MODE_PRIVATE)
      val ts = prefs.getLong(SOSShakeService.KEY_PENDING_SHAKE_TS, 0L)
      if (ts <= 0L) {
        null
      } else {
        val sens = prefs.getString(SOSShakeService.KEY_PENDING_SHAKE_SENSITIVITY, "medium") ?: "medium"
        prefs.edit()
          .remove(SOSShakeService.KEY_PENDING_SHAKE_TS)
          .remove(SOSShakeService.KEY_PENDING_SHAKE_SENSITIVITY)
          .apply()
        mapOf(
          "timestamp" to ts,
          "sensitivity" to sens
        )
      }
    }

    AsyncFunction("openBatteryOptimizationSettings") {
      val context = getContext()
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        val intent = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).apply {
          flags = Intent.FLAG_ACTIVITY_NEW_TASK
        }
        context.startActivity(intent)
        true
      } else {
        false
      }
    }

    AsyncFunction("sendSosSms") { phoneNumbers: List<String>, message: String, promise: Promise ->
      val context = getContext()
      val targets = phoneNumbers.map { it.trim() }.filter { it.isNotEmpty() }.take(4)

      if (targets.isEmpty()) {
        promise.resolve(emptyList<Map<String, Any>>())
        return@AsyncFunction
      }

      val hasPerm = ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.SEND_SMS
      ) == PackageManager.PERMISSION_GRANTED

      if (!hasPerm) {
        promise.resolve(
          targets.map { num ->
            mapOf(
              "phoneNumber" to num,
              "status" to "failed",
              "detail" to "SEND_SMS permission not granted"
            )
          }
        )
        return@AsyncFunction
      }

      val simError = checkSimReady(context)
      if (simError != null) {
        promise.resolve(
          targets.map { num ->
            mapOf(
              "phoneNumber" to num,
              "status" to "failed",
              "detail" to simError
            )
          }
        )
        return@AsyncFunction
      }

      val smsManager: SmsManager = try {
        getSmsManager(context)
      } catch (e: Exception) {
        promise.resolve(
          targets.map { num ->
            mapOf(
              "phoneNumber" to num,
              "status" to "failed",
              "detail" to (e.message ?: "SmsManager unavailable")
            )
          }
        )
        return@AsyncFunction
      }

      val results = MutableList<Map<String, Any>?>(targets.size) { null }
      var completed = 0
      val lock = Any()
      val baseSeed = (System.currentTimeMillis() % 100000).toInt()

      targets.forEachIndexed { index, phone ->
        sendSingleRecipientSms(
          context = context,
          smsManager = smsManager,
          phoneNumber = phone,
          message = message,
          requestBaseId = baseSeed + index
        ) { result ->
          var allDone = false
          synchronized(lock) {
            results[index] = result
            completed += 1
            if (completed >= targets.size) {
              allDone = true
            }
          }
          if (allDone) {
            promise.resolve(results.filterNotNull())
          }
        }
      }
    }
  }
}
