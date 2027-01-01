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
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import java.util.Locale

class SOSVoiceService : Service() {

  companion object {
    private const val TAG = "MamoriRxVoiceSOS"
    const val PREFS_NAME = "mediscan_native_voice_sos_prefs"
    const val KEY_VOICE_ENABLED = "voice_sos_enabled"
    const val KEY_VOICE_PHRASE = "voice_sos_phrase"
    const val KEY_VOICE_LANGUAGE = "voice_sos_language"
    const val KEY_PENDING_VOICE_TS = "pending_voice_ts"
    const val KEY_PENDING_VOICE_PHRASE = "pending_voice_phrase"
    const val KEY_PENDING_VOICE_TRANSCRIPT = "pending_voice_transcript"

    const val ACTION_START = "com.mediscan.sos.VOICE_ACTION_START"
    const val ACTION_STOP = "com.mediscan.sos.VOICE_ACTION_STOP"
    const val ACTION_UPDATE_CONFIG = "com.mediscan.sos.VOICE_ACTION_UPDATE_CONFIG"
    const val ACTION_PAUSE = "com.mediscan.sos.VOICE_ACTION_PAUSE"
    const val ACTION_RESUME = "com.mediscan.sos.VOICE_ACTION_RESUME"

    const val EXTRA_PHRASE = "phrase"
    const val EXTRA_LANGUAGE = "language"

    private const val VOICE_CHANNEL_ID = "careshield_voice_sos_channel"
    private const val VOICE_ALERT_CHANNEL_ID = "careshield_voice_sos_alert_channel"
    private const val VOICE_NOTIFICATION_ID = 4105
    private const val VOICE_TRIGGER_NOTIFICATION_ID = 4106
    private const val DETECTION_COOLDOWN_MS = 8_000L

    @Volatile
    var isRunning: Boolean = false
      private set

    @Volatile
    var isListening: Boolean = false
      private set

    @Volatile
    var isPaused: Boolean = false
      private set

    @Volatile
    var usingOnDeviceRecognizer: Boolean = false
      private set

    @Volatile
    var currentStatus: String = "disabled" // disabled | permission_required | active | listening | language_unavailable | error | unavailable
      private set

    @Volatile
    var lastErrorCode: Int = 0
      private set

    var onVoiceDetectedCallback: ((String, String, Long) -> Unit)? = null
    var onVoiceStateChangedCallback: ((String, Boolean, Boolean, Int) -> Unit)? = null

    fun isSpeechRecognitionSupported(context: Context): Boolean {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        if (SpeechRecognizer.isOnDeviceRecognitionAvailable(context)) {
          return true
        }
      }
      return SpeechRecognizer.isRecognitionAvailable(context)
    }

    fun normalizeSpeechText(input: String): String {
      return input
        .lowercase(Locale.ROOT)
        .replace(Regex("[^\\p{L}\\p{N}\\s]"), " ")
        .replace(Regex("\\s+"), " ")
        .trim()
    }

    /**
     * Matches configured emergency phrase while avoiding false positives in long
     * unrelated conversations or partial-word substring matches.
     */
    fun matchesEmergencyPhrase(transcript: String, configuredPhrase: String): Boolean {
      val spoken = normalizeSpeechText(transcript)
      val target = normalizeSpeechText(configuredPhrase)
      if (spoken.isEmpty() || target.isEmpty()) return false

      val candidates = mutableListOf(target)
      if (target == "mamorirx sos") {
        candidates.add("mamori rx sos")
        candidates.add("mamorirx s o s")
        candidates.add("mamori sos")
      }
      // Mamori Voice hands-free help phrases (English, Tamil, Telugu)
      candidates.addAll(
        listOf(
          "i am not feeling well",
          "i need help",
          "please come quickly",
          "i fell down",
          "send my location",
          "mamori send a message to my family",
          "உதவி தேவை",
          "நலமாக இல்லை",
          "சீக்கிரம் வாருங்கள்",
          "நான் விழுந்துவிட்டேன்",
          "సహాయం కావాలి",
          "నాకు బాగోలేదు",
          "త్వరగా రండి",
          "నేను పడిపోయాను"
        )
      )

      val spokenWords = spoken.split(" ").filter { it.isNotEmpty() }
      if (spokenWords.isEmpty()) return false

      for (candidate in candidates) {
        val targetWords = candidate.split(" ").filter { it.isNotEmpty() }
        if (targetWords.isEmpty()) continue

        if (targetWords.size == 1) {
          // Single-word phrase (e.g. "emergency"): require short, direct utterance
          if (spokenWords.size <= 3 && spokenWords.contains(targetWords[0])) {
            return true
          }
        } else {
          // Multi-word phrase: require exact word-boundary sequence in a concise utterance
          if (spokenWords.size <= 8) {
            val paddedSpoken = " $spoken "
            val paddedTarget = " $candidate "
            if (paddedSpoken.contains(paddedTarget)) {
              return true
            }
          }
        }
      }
      return false
    }
  }

  private val mainHandler = Handler(Looper.getMainLooper())
  private var speechRecognizer: SpeechRecognizer? = null
  private var configuredPhrase: String = "MamoriRx SOS"
  private var configuredLanguage: String = "en-US"
  private var lastDetectionAtMs: Long = 0L
  private var stopping = false

  private val restartRunnable = Runnable {
    if (!stopping && isRunning && !isPaused) {
      startListeningSession()
    }
  }

  override fun onCreate() {
    super.onCreate()
    createNotificationChannel()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_STOP -> {
        Log.d(TAG, "SOSVoiceService ACTION_STOP received")
        setVoiceEnabledPref(false)
        stopVoiceServiceSafely()
        return START_NOT_STICKY
      }

      ACTION_PAUSE -> {
        Log.d(TAG, "SOSVoiceService ACTION_PAUSE received")
        isPaused = true
        mainHandler.removeCallbacks(restartRunnable)
        cancelRecognizerOnly()
        updateState("active", running = isRunning, listening = false)
        return if (isRunning) START_STICKY else START_NOT_STICKY
      }

      ACTION_RESUME -> {
        Log.d(TAG, "SOSVoiceService ACTION_RESUME received (isRunning=$isRunning)")
        isPaused = false
        if (isRunning) {
          scheduleRestart(300L)
        }
        return if (isRunning) START_STICKY else START_NOT_STICKY
      }

      ACTION_UPDATE_CONFIG -> {
        val phrase = intent.getStringExtra(EXTRA_PHRASE)
        val lang = intent.getStringExtra(EXTRA_LANGUAGE)
        if (!phrase.isNullOrBlank()) configuredPhrase = phrase.trim()
        if (!lang.isNullOrBlank()) configuredLanguage = lang.trim()
        saveConfigPrefs(configuredPhrase, configuredLanguage)
        if (isRunning && !isPaused) {
          mainHandler.removeCallbacks(restartRunnable)
          cancelRecognizerOnly()
          scheduleRestart(350L)
        }
        return if (isRunning) START_STICKY else START_NOT_STICKY
      }

      else -> {
        val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val phrase = intent?.getStringExtra(EXTRA_PHRASE)
          ?: prefs.getString(KEY_VOICE_PHRASE, "MamoriRx SOS")
          ?: "MamoriRx SOS"
        val lang = intent?.getStringExtra(EXTRA_LANGUAGE)
          ?: prefs.getString(KEY_VOICE_LANGUAGE, "en-US")
          ?: "en-US"

        configuredPhrase = phrase.trim().ifEmpty { "MamoriRx SOS" }.let {
          if (it.equals("CareShield SOS", ignoreCase = true)) "MamoriRx SOS" else it
        }
        configuredLanguage = lang.trim().ifEmpty { "en-US" }
        saveConfigPrefs(configuredPhrase, configuredLanguage)

        val hasAudioPerm = ContextCompat.checkSelfPermission(
          this,
          Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
        Log.d(TAG, "SOSVoiceService starting: lang=$configuredLanguage phrase='$configuredPhrase' micPerm=$hasAudioPerm")

        if (!hasAudioPerm) {
          Log.w(TAG, "SOSVoiceService stopped: RECORD_AUDIO permission missing")
          setVoiceEnabledPref(false)
          updateState("permission_required", running = false, listening = false)
          stopSelf()
          return START_NOT_STICKY
        }

        if (!isSpeechRecognitionSupported(this)) {
          Log.w(TAG, "SOSVoiceService stopped: SpeechRecognizer not available on device")
          setVoiceEnabledPref(false)
          updateState("unavailable", running = false, listening = false)
          stopSelf()
          return START_NOT_STICKY
        }

        stopping = false
        isPaused = false
        setVoiceEnabledPref(true)

        val notification = buildMonitoringNotification()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
          startForeground(
            VOICE_NOTIFICATION_ID,
            notification,
            ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
          )
        } else {
          startForeground(VOICE_NOTIFICATION_ID, notification)
        }

        if (!isRunning) {
          isRunning = true
          updateState("active", running = true, listening = false)
          scheduleRestart(200L)
        } else {
          updateState("active", running = true, listening = isListening)
        }
        return START_STICKY
      }
    }
  }

  override fun onDestroy() {
    stopping = true
    mainHandler.removeCallbacks(restartRunnable)
    destroyRecognizer()
    isRunning = false
    isListening = false
    isPaused = false
    updateState("disabled", running = false, listening = false)
    super.onDestroy()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  private fun createSpeechRecognizerInstance(): SpeechRecognizer? {
    return try {
      val sysAvail = SpeechRecognizer.isRecognitionAvailable(this)
      val onDeviceAvail = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        SpeechRecognizer.isOnDeviceRecognitionAvailable(this)
      } else {
        false
      }
      Log.d(TAG, "createSpeechRecognizerInstance: sysAvail=$sysAvail onDeviceAvail=$onDeviceAvail")
      if (sysAvail) {
        usingOnDeviceRecognizer = false
        SpeechRecognizer.createSpeechRecognizer(this)
      } else if (onDeviceAvail && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        usingOnDeviceRecognizer = true
        SpeechRecognizer.createOnDeviceSpeechRecognizer(this)
      } else {
        usingOnDeviceRecognizer = false
        null
      }
    } catch (e: Exception) {
      Log.e(TAG, "Failed to create SpeechRecognizer: ${e.message}")
      usingOnDeviceRecognizer = false
      null
    }
  }

  private fun startListeningSession() {
    if (stopping || !isRunning || isPaused) return

    val hasAudioPerm = ContextCompat.checkSelfPermission(
      this,
      Manifest.permission.RECORD_AUDIO
    ) == PackageManager.PERMISSION_GRANTED
    if (!hasAudioPerm) {
      setVoiceEnabledPref(false)
      updateState("permission_required", running = false, listening = false)
      stopVoiceServiceSafely()
      return
    }

    mainHandler.post {
      if (stopping || !isRunning || isPaused) return@post
      try {
        if (speechRecognizer == null) {
          speechRecognizer = createSpeechRecognizerInstance()
          if (speechRecognizer == null) {
            setVoiceEnabledPref(false)
            updateState("unavailable", running = false, listening = false)
            stopVoiceServiceSafely()
            return@post
          }
          speechRecognizer?.setRecognitionListener(recognitionListener)
        }

        val recognizerIntent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
          putExtra(
            RecognizerIntent.EXTRA_LANGUAGE_MODEL,
            RecognizerIntent.LANGUAGE_MODEL_FREE_FORM
          )
          putExtra(RecognizerIntent.EXTRA_LANGUAGE, configuredLanguage)
          putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, configuredLanguage)
          putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
          putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3)
        }

        speechRecognizer?.startListening(recognizerIntent)
        Log.d(TAG, "Background recognition session started (lang=$configuredLanguage)")
        updateState("listening", running = true, listening = true, errorCode = 0)
      } catch (e: Exception) {
        Log.e(TAG, "startListening failed: ${e.message}")
        destroyRecognizer()
        updateState("error", running = true, listening = false, errorCode = -1)
        scheduleRestart(2000L)
      }
    }
  }

  private val recognitionListener = object : RecognitionListener {
    override fun onReadyForSpeech(params: Bundle?) {
      Log.d(TAG, "Service onReadyForSpeech")
      if (!stopping && isRunning && !isPaused) {
        updateState("listening", running = true, listening = true)
      }
    }

    override fun onBeginningOfSpeech() {
      Log.d(TAG, "Service onBeginningOfSpeech (speech received)")
    }
    override fun onRmsChanged(rmsdB: Float) {}
    override fun onBufferReceived(buffer: ByteArray?) {}

    override fun onEndOfSpeech() {
      Log.d(TAG, "Service onEndOfSpeech")
      if (!stopping && isRunning) {
        updateState("active", running = true, listening = false)
      }
    }

    override fun onError(error: Int) {
      isListening = false
      Log.w(TAG, "Service onError code=$error")
      if (stopping || !isRunning || isPaused) return

      when (error) {
        SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> {
          setVoiceEnabledPref(false)
          updateState("permission_required", running = false, listening = false, errorCode = error)
          stopVoiceServiceSafely()
        }
        12, // ERROR_LANGUAGE_NOT_SUPPORTED
        13 -> { // ERROR_LANGUAGE_UNAVAILABLE
          setVoiceEnabledPref(false)
          updateState("language_unavailable", running = false, listening = false, errorCode = error)
          stopVoiceServiceSafely()
        }
        SpeechRecognizer.ERROR_NO_MATCH,
        SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> {
          updateState("active", running = true, listening = false, errorCode = 0)
          scheduleRestart(400L)
        }
        SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> {
          cancelRecognizerOnly()
          updateState("active", running = true, listening = false, errorCode = 0)
          scheduleRestart(1200L)
        }
        else -> {
          destroyRecognizer()
          updateState("error", running = true, listening = false, errorCode = error)
          scheduleRestart(2000L)
        }
      }
    }

    override fun onResults(results: Bundle?) {
      isListening = false
      val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
      if (!handleCandidateMatches(matches) && !stopping && isRunning && !isPaused) {
        updateState("active", running = true, listening = false)
        scheduleRestart(350L)
      }
    }

    override fun onPartialResults(partialResults: Bundle?) {
      val matches = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
      handleCandidateMatches(matches)
    }

    override fun onEvent(eventType: Int, params: Bundle?) {}
  }

  private fun handleCandidateMatches(matches: ArrayList<String>?): Boolean {
    if (matches.isNullOrEmpty() || stopping || !isRunning || isPaused) return false
    val now = System.currentTimeMillis()
    if (now - lastDetectionAtMs < DETECTION_COOLDOWN_MS) return false

    // Do not trigger if an SOS countdown is already active
    if (SOSShakeService.activeCountdownSource != null) return false

    for (candidate in matches) {
      val matched = matchesEmergencyPhrase(candidate, configuredPhrase)
      Log.d(TAG, "Service transcript='$candidate' matched=$matched target='$configuredPhrase'")
      if (matched) {
        lastDetectionAtMs = now
        isPaused = true
        mainHandler.removeCallbacks(restartRunnable)
        cancelRecognizerOnly()
        updateState("active", running = true, listening = false)

        persistPendingVoiceTrigger(configuredPhrase, candidate, now)
        onVoiceDetectedCallback?.invoke(configuredPhrase, candidate, now)
        showVoiceTriggeredNotification()
        launchMainActivityForVoiceSos()
        return true
      }
    }
    return false
  }

  private fun launchMainActivityForVoiceSos() {
    try {
      val launchIntent = packageManager.getLaunchIntentForPackage(packageName)?.apply {
        addFlags(
          Intent.FLAG_ACTIVITY_NEW_TASK or
            Intent.FLAG_ACTIVITY_SINGLE_TOP or
            Intent.FLAG_ACTIVITY_CLEAR_TOP
        )
        putExtra("voice_sos_trigger", true)
      }
      if (launchIntent != null) {
        startActivity(launchIntent)
      }
    } catch (_: Exception) {
      // App may restrict background activity launch on newer Android OEMs; pending trigger is persisted
    }
  }

  private fun persistPendingVoiceTrigger(phrase: String, transcript: String, ts: Long) {
    getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .edit()
      .putLong(KEY_PENDING_VOICE_TS, ts)
      .putString(KEY_PENDING_VOICE_PHRASE, phrase)
      .putString(KEY_PENDING_VOICE_TRANSCRIPT, transcript)
      .apply()
  }

  private fun scheduleRestart(delayMs: Long) {
    mainHandler.removeCallbacks(restartRunnable)
    if (!stopping && isRunning && !isPaused) {
      mainHandler.postDelayed(restartRunnable, delayMs)
    }
  }

  private fun cancelRecognizerOnly() {
    isListening = false
    mainHandler.post {
      try {
        speechRecognizer?.cancel()
      } catch (_: Exception) {}
    }
  }

  private fun destroyRecognizer() {
    isListening = false
    mainHandler.post {
      try {
        speechRecognizer?.cancel()
        speechRecognizer?.destroy()
      } catch (_: Exception) {}
      speechRecognizer = null
    }
  }

  private fun stopVoiceServiceSafely() {
    stopping = true
    mainHandler.removeCallbacks(restartRunnable)
    destroyRecognizer()
    isRunning = false
    isListening = false
    isPaused = false
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
      stopForeground(STOP_FOREGROUND_REMOVE)
    } else {
      @Suppress("DEPRECATION")
      stopForeground(true)
    }
    stopSelf()
  }

  private fun updateState(
    status: String,
    running: Boolean,
    listening: Boolean,
    errorCode: Int = 0
  ) {
    currentStatus = status
    isRunning = running
    isListening = listening
    lastErrorCode = errorCode
    onVoiceStateChangedCallback?.invoke(status, running, listening, errorCode)
  }

  private fun saveConfigPrefs(phrase: String, language: String) {
    getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .edit()
      .putString(KEY_VOICE_PHRASE, phrase)
      .putString(KEY_VOICE_LANGUAGE, language)
      .apply()
  }

  private fun setVoiceEnabledPref(enabled: Boolean) {
    getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .edit()
      .putBoolean(KEY_VOICE_ENABLED, enabled)
      .apply()
  }

  private fun createNotificationChannel() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
      val channel = NotificationChannel(
        VOICE_CHANNEL_ID,
        "MamoriRx AI Voice SOS",
        NotificationManager.IMPORTANCE_LOW
      ).apply {
        description = "Persistent notification while Voice SOS microphone monitoring is active."
        setShowBadge(false)
      }
      nm.createNotificationChannel(channel)

      val alertChannel = NotificationChannel(
        VOICE_ALERT_CHANNEL_ID,
        "MamoriRx AI Voice SOS Alerts",
        NotificationManager.IMPORTANCE_HIGH
      ).apply {
        description = "High-priority alert when Voice SOS emergency phrase is detected."
      }
      nm.createNotificationChannel(alertChannel)
    }
  }

  private fun showVoiceTriggeredNotification() {
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    val openIntent = packageManager.getLaunchIntentForPackage(packageName)?.apply {
      addFlags(
        Intent.FLAG_ACTIVITY_NEW_TASK or
          Intent.FLAG_ACTIVITY_SINGLE_TOP or
          Intent.FLAG_ACTIVITY_CLEAR_TOP
      )
      putExtra("voice_sos_trigger", true)
    } ?: return
    val openPending = PendingIntent.getActivity(
      this,
      3,
      openIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    val notif = NotificationCompat.Builder(this, VOICE_ALERT_CHANNEL_ID)
      .setContentTitle("Voice SOS Detected")
      .setContentText("Tap to open MamoriRx AI SOS countdown screen.")
      .setSmallIcon(android.R.drawable.ic_btn_speak_now)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setAutoCancel(true)
      .setContentIntent(openPending)
      .build()
    nm.notify(VOICE_TRIGGER_NOTIFICATION_ID, notif)
  }

  private fun buildMonitoringNotification(): Notification {
    val stopIntent = Intent(this, SOSVoiceService::class.java).apply {
      action = ACTION_STOP
    }
    val stopPending = PendingIntent.getService(
      this,
      1,
      stopIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val openIntent = packageManager.getLaunchIntentForPackage(packageName)
    val openPending = if (openIntent != null) {
      PendingIntent.getActivity(
        this,
        2,
        openIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
    } else {
      null
    }

    val builder = NotificationCompat.Builder(this, VOICE_CHANNEL_ID)
      .setContentTitle("MamoriRx AI Voice SOS is active.")
      .setContentText("Listening for \"$configuredPhrase\" · Tap Stop to release microphone")
      .setSmallIcon(android.R.drawable.ic_btn_speak_now)
      .setOngoing(true)
      .setSilent(true)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Stop Voice SOS", stopPending)

    if (openPending != null) {
      builder.setContentIntent(openPending)
    }
    return builder.build()
  }
}
