export interface TouchSample {
  x: number;
  y: number;
  timestamp: number;
}

export interface DoubleTapConfig {
  minIntervalMs?: number;
  maxIntervalMs?: number;
  maxTapDurationMs?: number;
  maxMoveDistancePx?: number;
  maxSecondTapDistancePx?: number;
  cooldownMs?: number;
}

const DEFAULTS: Required<DoubleTapConfig> = {
  minIntervalMs: 40,
  maxIntervalMs: 400,
  maxTapDurationMs: 280,
  maxMoveDistancePx: 16,
  maxSecondTapDistancePx: 140,
  cooldownMs: 1200,
};

/**
 * Pure double-tap detector that rejects drags, long presses, single taps,
 * hardware bounce, and repeated triggers during navigation cooldown.
 */
export class DoubleTapDetector {
  private activeTouchStart: TouchSample | null = null;
  private lastTap: TouchSample | null = null;
  private lastTriggerAt: number | null = null;
  private readonly cfg: Required<DoubleTapConfig>;

  constructor(config?: DoubleTapConfig) {
    this.cfg = { ...DEFAULTS, ...config };
  }

  onTouchStart(sample: TouchSample): void {
    this.activeTouchStart = sample;
  }

  onTouchCancel(): void {
    this.activeTouchStart = null;
  }

  clearPending(): void {
    this.activeTouchStart = null;
    this.lastTap = null;
  }

  /**
   * Call on touchEnd. Returns true if a valid double-tap occurred and resets state.
   */
  onTouchEnd(sample: TouchSample): boolean {
    const start = this.activeTouchStart;
    this.activeTouchStart = null;
    if (!start) {
      return false;
    }

    if (
      this.lastTriggerAt !== null &&
      sample.timestamp - this.lastTriggerAt < this.cfg.cooldownMs
    ) {
      this.lastTap = null;
      return false;
    }

    const duration = sample.timestamp - start.timestamp;
    const moveDist = Math.hypot(sample.x - start.x, sample.y - start.y);
    if (
      duration < 0 ||
      duration > this.cfg.maxTapDurationMs ||
      moveDist > this.cfg.maxMoveDistancePx
    ) {
      // Treat drags/scrolls/long-presses as non-taps and break any sequence.
      this.lastTap = null;
      return false;
    }

    const prev = this.lastTap;
    if (prev) {
      const interval = sample.timestamp - prev.timestamp;
      const tapDist = Math.hypot(sample.x - prev.x, sample.y - prev.y);
      if (
        interval >= this.cfg.minIntervalMs &&
        interval <= this.cfg.maxIntervalMs &&
        tapDist <= this.cfg.maxSecondTapDistancePx
      ) {
        this.lastTap = null;
        this.lastTriggerAt = sample.timestamp;
        return true;
      }
    }

    this.lastTap = sample;
    return false;
  }
}
