import assert from 'node:assert/strict';
import test from 'node:test';

import { DoubleTapDetector } from './double-tap-detector.ts';

test('single tap does not trigger double-tap', () => {
  const detector = new DoubleTapDetector();
  detector.onTouchStart({ x: 100, y: 200, timestamp: 1000 });
  assert.equal(detector.onTouchEnd({ x: 102, y: 201, timestamp: 1060 }), false);
});

test('two quick taps within 400ms trigger SOS shortcut once', () => {
  const detector = new DoubleTapDetector({ maxIntervalMs: 400, cooldownMs: 1200 });

  detector.onTouchStart({ x: 120, y: 300, timestamp: 1000 });
  assert.equal(detector.onTouchEnd({ x: 122, y: 302, timestamp: 1050 }), false);

  detector.onTouchStart({ x: 125, y: 305, timestamp: 1280 });
  assert.equal(detector.onTouchEnd({ x: 126, y: 304, timestamp: 1330 }), true);

  // Immediate third tap during cooldown must NOT trigger again
  detector.onTouchStart({ x: 125, y: 305, timestamp: 1450 });
  assert.equal(detector.onTouchEnd({ x: 125, y: 305, timestamp: 1500 }), false);

  // Fourth tap also during cooldown must NOT pair with third tap
  detector.onTouchStart({ x: 125, y: 305, timestamp: 1620 });
  assert.equal(detector.onTouchEnd({ x: 125, y: 305, timestamp: 1660 }), false);
});

test('slow second tap (> 400ms) starts a fresh tap instead of triggering', () => {
  const detector = new DoubleTapDetector({ maxIntervalMs: 400 });

  detector.onTouchStart({ x: 80, y: 80, timestamp: 1000 });
  assert.equal(detector.onTouchEnd({ x: 80, y: 80, timestamp: 1050 }), false);

  detector.onTouchStart({ x: 80, y: 80, timestamp: 1550 });
  assert.equal(detector.onTouchEnd({ x: 80, y: 80, timestamp: 1600 }), false);

  // Tapping quickly right after the slow second tap should trigger
  detector.onTouchStart({ x: 82, y: 82, timestamp: 1800 });
  assert.equal(detector.onTouchEnd({ x: 82, y: 82, timestamp: 1840 }), true);
});

test('scroll drag (>16px movement) or long press (>280ms) is ignored', () => {
  const detector = new DoubleTapDetector();

  detector.onTouchStart({ x: 100, y: 100, timestamp: 1000 });
  assert.equal(detector.onTouchEnd({ x: 100, y: 140, timestamp: 1120 }), false);

  detector.onTouchStart({ x: 100, y: 140, timestamp: 1200 });
  assert.equal(detector.onTouchEnd({ x: 100, y: 140, timestamp: 1250 }), false);

  // Long press does not trigger
  detector.onTouchStart({ x: 100, y: 140, timestamp: 2000 });
  assert.equal(detector.onTouchEnd({ x: 100, y: 140, timestamp: 2350 }), false);
});

test('clearPending discards prior tap (e.g. after pressing a Home button)', () => {
  const detector = new DoubleTapDetector();

  detector.onTouchStart({ x: 50, y: 50, timestamp: 1000 });
  assert.equal(detector.onTouchEnd({ x: 50, y: 50, timestamp: 1050 }), false);

  detector.clearPending();

  detector.onTouchStart({ x: 50, y: 50, timestamp: 1180 });
  assert.equal(detector.onTouchEnd({ x: 50, y: 50, timestamp: 1220 }), false);
});
