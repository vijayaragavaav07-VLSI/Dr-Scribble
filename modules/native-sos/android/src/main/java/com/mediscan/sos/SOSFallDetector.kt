package com.mediscan.sos

import android.hardware.SensorManager
import kotlin.math.abs
import kotlin.math.sqrt

/**
 * Experimental multi-stage accelerometer fall detector.
 *
 * NOTE: Thresholds below are initial experimental values and have NOT been
 * medically or physically validated across devices. False-positive protection
 * uses a 3-stage pattern (free-fall -> impact -> post-impact stationary) plus
 * cooldown and optional pickup-movement cancellation.
 */
class SOSFallDetector(
  initialSensitivity: String = "medium"
) {
  private enum class Stage {
    IDLE,
    FREE_FALL,
    POST_IMPACT
  }

  private data class Thresholds(
    val freeFallMaxG: Float,
    val impactMinG: Float,
    val stationaryMinG: Float,
    val stationaryMaxG: Float,
    val stationaryDurationMs: Long
  )

  private var sensitivity: String = normalizeSensitivity(initialSensitivity)
  private var stage: Stage = Stage.IDLE
  private var freeFallStartMs: Long = 0L
  private var impactMs: Long = 0L
  private var stationaryStartMs: Long = 0L
  private var lastSampleMs: Long = 0L
  private var lastTriggerMs: Long = 0L

  // Pickup-cancellation tracking during an active fall countdown
  private var pickupStartMs: Long = 0L
  private var pickupHitCount: Int = 0
  private var lastPickupHitMs: Long = 0L

  private val minSampleGapMs = 40L
  private val impactWindowMs = 1000L
  private val postImpactMaxWaitMs = 4500L
  private val triggerCooldownMs = 12000L

  private val pickupGraceMs = 1200L
  private val pickupWindowMs = 1500L
  private val pickupRequiredHits = 3
  private val pickupMinDeltaG = 0.35f

  fun setSensitivity(value: String) {
    sensitivity = normalizeSensitivity(value)
    reset()
  }

  fun getSensitivity(): String = sensitivity

  fun reset() {
    stage = Stage.IDLE
    freeFallStartMs = 0L
    impactMs = 0L
    stationaryStartMs = 0L
    lastSampleMs = 0L
    resetPickupTracking()
  }

  fun resetPickupTracking() {
    pickupStartMs = 0L
    pickupHitCount = 0
    lastPickupHitMs = 0L
  }

  /**
   * Feed an accelerometer sample (m/s^2). Returns true only when a complete
   * free-fall -> impact -> post-impact stationary pattern is observed and
   * the cooldown has elapsed.
   */
  fun onSensorSample(x: Float, y: Float, z: Float, timestampMs: Long): Boolean {
    if (timestampMs - lastSampleMs < minSampleGapMs) {
      return false
    }
    lastSampleMs = timestampMs

    val gForce = sqrt(x * x + y * y + z * z) / SensorManager.GRAVITY_EARTH
    val t = thresholdsFor(sensitivity)

    when (stage) {
      Stage.IDLE -> {
        if (gForce < t.freeFallMaxG) {
          stage = Stage.FREE_FALL
          freeFallStartMs = timestampMs
        }
      }

      Stage.FREE_FALL -> {
        if (timestampMs - freeFallStartMs > impactWindowMs) {
          stage = Stage.IDLE
          freeFallStartMs = 0L
          return false
        }
        if (gForce >= t.impactMinG) {
          stage = Stage.POST_IMPACT
          impactMs = timestampMs
          stationaryStartMs = 0L
        }
      }

      Stage.POST_IMPACT -> {
        if (timestampMs - impactMs > postImpactMaxWaitMs) {
          stage = Stage.IDLE
          impactMs = 0L
          stationaryStartMs = 0L
          return false
        }

        val inStationaryBand = gForce >= t.stationaryMinG && gForce <= t.stationaryMaxG
        if (inStationaryBand) {
          if (stationaryStartMs == 0L) {
            stationaryStartMs = timestampMs
          } else if (timestampMs - stationaryStartMs >= t.stationaryDurationMs) {
            stage = Stage.IDLE
            freeFallStartMs = 0L
            impactMs = 0L
            stationaryStartMs = 0L

            if (timestampMs - lastTriggerMs >= triggerCooldownMs) {
              lastTriggerMs = timestampMs
              return true
            }
            return false
          }
        } else if (gForce > t.stationaryMaxG + 0.35f || gForce < t.stationaryMinG - 0.25f) {
          // Significant movement after impact resets the stationary timer
          stationaryStartMs = 0L
        }
      }
    }

    return false
  }

  /**
   * Detects deliberate pickup/movement during an active fall countdown.
   * Requires a grace period after countdown start and sustained motion hits
   * so residual vibration does not cancel the countdown.
   */
  fun detectPickupMovement(
    x: Float,
    y: Float,
    z: Float,
    timestampMs: Long,
    countdownStartedAtMs: Long
  ): Boolean {
    if (timestampMs - countdownStartedAtMs < pickupGraceMs) {
      return false
    }

    val gForce = sqrt(x * x + y * y + z * z) / SensorManager.GRAVITY_EARTH
    val deltaFromGravity = abs(gForce - 1.0f)

    if (deltaFromGravity >= pickupMinDeltaG && timestampMs - lastPickupHitMs >= 120L) {
      lastPickupHitMs = timestampMs
      if (pickupStartMs == 0L || timestampMs - pickupStartMs > pickupWindowMs) {
        pickupStartMs = timestampMs
        pickupHitCount = 1
      } else {
        pickupHitCount += 1
      }

      if (pickupHitCount >= pickupRequiredHits) {
        resetPickupTracking()
        return true
      }
    }

    return false
  }

  private fun thresholdsFor(level: String): Thresholds {
    return when (level) {
      "low" -> Thresholds(
        freeFallMaxG = 0.45f,
        impactMinG = 3.0f,
        stationaryMinG = 0.75f,
        stationaryMaxG = 1.25f,
        stationaryDurationMs = 1800L
      )
      "high" -> Thresholds(
        freeFallMaxG = 0.65f,
        impactMinG = 2.2f,
        stationaryMinG = 0.70f,
        stationaryMaxG = 1.30f,
        stationaryDurationMs = 1200L
      )
      else -> Thresholds(
        freeFallMaxG = 0.55f,
        impactMinG = 2.5f,
        stationaryMinG = 0.75f,
        stationaryMaxG = 1.25f,
        stationaryDurationMs = 1500L
      )
    }
  }

  private fun normalizeSensitivity(value: String): String {
    return when (value.lowercase()) {
      "low", "medium", "high" -> value.lowercase()
      else -> "medium"
    }
  }
}
