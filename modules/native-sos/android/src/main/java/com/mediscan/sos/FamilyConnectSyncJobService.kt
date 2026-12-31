package com.mediscan.sos

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import org.json.JSONArray
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.time.Instant

class FamilyConnectSyncJobService : JobService() {

  companion object {
    const val JOB_ID = 4301
    const val PREFS_NAME = "mamori_family_connect_sync_prefs"
    const val KEY_URL = "supabase_url"
    const val KEY_ANON_KEY = "supabase_anon_key"
    const val KEY_ACCESS_TOKEN = "access_token"
    const val KEY_USER_ID = "user_id"
    const val KEY_LOCK_PREVIEW = "lock_screen_preview"
    const val KEY_LAST_CHECK_ISO = "last_check_iso"

    fun schedule(context: Context) {
      val scheduler = context.getSystemService(Context.JOB_SCHEDULER_SERVICE) as? JobScheduler ?: return
      val component = ComponentName(context, FamilyConnectSyncJobService::class.java)
      val job = JobInfo.Builder(JOB_ID, component)
        .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
        .setPeriodic(15 * 60 * 1000L)
        .setPersisted(true)
        .build()
      scheduler.schedule(job)
    }

    fun cancel(context: Context) {
      val scheduler = context.getSystemService(Context.JOB_SCHEDULER_SERVICE) as? JobScheduler ?: return
      scheduler.cancel(JOB_ID)
    }
  }

  override fun onStartJob(params: JobParameters?): Boolean {
    Thread {
      try {
        pollPendingFamilyMessages()
      } catch (_: Exception) {
        // Ignore transient network errors; JobScheduler retries on next interval
      } finally {
        jobFinished(params, false)
      }
    }.start()
    return true
  }

  override fun onStopJob(params: JobParameters?): Boolean = true

  private fun pollPendingFamilyMessages() {
    val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val baseUrl = prefs.getString(KEY_URL, "")?.trimEnd('/') ?: ""
    val anonKey = prefs.getString(KEY_ANON_KEY, "") ?: ""
    val accessToken = prefs.getString(KEY_ACCESS_TOKEN, "") ?: ""
    val userId = prefs.getString(KEY_USER_ID, "") ?: ""
    val showPreview = prefs.getBoolean(KEY_LOCK_PREVIEW, false)
    val lastCheck = prefs.getString(KEY_LAST_CHECK_ISO, "") ?: ""

    if (baseUrl.isEmpty() || anonKey.isEmpty() || accessToken.isEmpty() || userId.isEmpty()) {
      return
    }

    val sinceIso = if (lastCheck.isNotEmpty()) lastCheck else Instant.now().minusSeconds(3600).toString()
    val encodedSince = URLEncoder.encode(sinceIso, "UTF-8")
    val endpoint =
      "$baseUrl/rest/v1/family_messages?recipient_id=eq.$userId&created_at=gt.$encodedSince&delivery_status=eq.sent&order=created_at.asc&limit=10"

    val conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
      requestMethod = "GET"
      connectTimeout = 8000
      readTimeout = 8000
      setRequestProperty("apikey", anonKey)
      setRequestProperty("Authorization", "Bearer $accessToken")
      setRequestProperty("Accept", "application/json")
    }

    val code = conn.responseCode
    if (code in 200..299) {
      val body = conn.inputStream.bufferedReader().use { it.readText() }
      val arr = JSONArray(body)
      var newestIso = sinceIso
      for (i in 0 until arr.length()) {
        val obj = arr.optJSONObject(i) ?: continue
        val msgId = obj.optString("id", "")
        val msgType = obj.optString("message_type", "text")
        val isEmergency = obj.optBoolean("is_emergency", false)
        val createdAt = obj.optString("created_at", Instant.now().toString())
        val transcript = obj.optString("transcript", "")
        if (msgId.isNotEmpty()) {
          FamilyConnectNotifier.showMessageNotification(
            context = applicationContext,
            messageId = msgId,
            senderName = "Family Member",
            messageType = msgType,
            isEmergency = isEmergency,
            timestampIso = createdAt,
            previewText = transcript,
            showLockScreenPreview = showPreview
          )
          newestIso = createdAt
        }
      }
      prefs.edit().putString(KEY_LAST_CHECK_ISO, newestIso).apply()
    }
    conn.disconnect()
  }
}
