package com.mediscan.sos

import android.hardware.SensorManager
import kotlin.math.sqrt

/**
 * Accelerometer-based shake detector with configurable sensitivity,
 * consecutive-sample verification, and cooldown debounce to prevent
 * repeated triggers from a single continuous shake gesture.
 */
class SOSShakeDetector(
  sensitivity: String = "medium"
) {
  private var gForceThreshold: Float = 2.1f
  private var requiredConsecutiveHits: Int = 3
  private var windowMs: Long = 900L

  private var hitCount: Int = 0
  private var firstHitTimeMs: Long = 0L
  private var lastSampleTimeMs: Long = 0L
  private var lastTriggerTimeMs: Long = 0L

  private val minSampleGapMs: Long = 80L
  private val triggerCooldownMs: Long = 5000L

  init {
    updateSensitivity(sensitivity)
  }

  fun updateSensitivity(sensitivity: String) {
    when (sensitivity.lowercase()) {
      "low" -> {
        gForceThreshold = 2.8f
        requiredConsecutiveHits = 3
        windowMs = 900L
      }
      "high" -> {
        gForceThreshold = 1.5f
        requiredConsecutiveHits = 2
        windowMs = 800L
      }
      else -> {
        gForceThreshold = 2.1f
        requiredConsecutiveHits = 3
        windowMs = 900L
      }
    }
    resetHits()
  }

  fun resetHits() {
    hitCount = 0
    firstHitTimeMs = 0L
  }

  /**
   * Processes an accelerometer sample (m/s^2).
   * Returns true once when a valid deliberate shake gesture is confirmed.
   */
  fun onAccelerometerSample(x: Float, y: Float, z: Float, nowMs: Long): Boolean {
    if (nowMs - lastSampleTimeMs < minSampleGapMs) {
      return false
    }
    lastSampleTimeMs = nowMs

    if (nowMs - lastTriggerTimeMs < triggerCooldownMs) {
      return false
    }

    val gX = x / SensorManager.GRAVITY_EARTH
    val gY = y / SensorManager.GRAVITY_EARTH
    val gZ = z / SensorManager.GRAVITY_EARTH
    val gForce = sqrt((gX * gX + gY * gY + gZ * gZ).toDouble()).toFloat()

    if (gForce >= gForceThreshold) {
      if (hitCount == 0 || (nowMs - firstHitTimeMs > windowMs)) {
        hitCount = 1
        firstHitTimeMs = nowMs
      } else {
        hitCount += 1
      }

      if (hitCount >= requiredConsecutiveHits) {
        lastTriggerTimeMs = nowMs
        resetHits()
        return true
      }
    } else if (hitCount > 0 && (nowMs - firstHitTimeMs > windowMs)) {
      resetHits()
    }

    return false
  }
}
