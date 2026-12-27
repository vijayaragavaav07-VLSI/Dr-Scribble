# Android Permissions & Native Requirements

## 1. Phase 1 Permissions (MediScan AI)
All permissions are requested **just-in-time** when the user invokes the feature (never upfront during onboarding):
- `CAMERA`: Capturing prescription pages.
- `READ_MEDIA_IMAGES` (Android 13+) / `READ_EXTERNAL_STORAGE` (older): Uploading prescription images from gallery.

## 2. Phase 2 & 3 Permissions (Hidden SOS)
- `ACCESS_FINE_LOCATION` / `ACCESS_COARSE_LOCATION`: Attaching GPS coordinates to SOS alerts.
- `ACCESS_BACKGROUND_LOCATION` (only when user enables background/shake SOS, with clear prominent disclosure).
- `RECORD_AUDIO`: Attempting 5-second audio recording on SOS trigger.
- `CAMERA`: Attempting 5-second video recording on SOS trigger.
- `FOREGROUND_SERVICE` & `FOREGROUND_SERVICE_SPECIAL_USE` / `FOREGROUND_SERVICE_LOCATION` (Android 14+): Required for persistent 24/7 shake-detection service.
- `POST_NOTIFICATIONS` (Android 13+): Required to display the foreground service notification and SOS cancellation countdown.
- `WAKE_LOCK`: Keeping accelerometer listener responsive when screen is off (subject to OEM battery policies).
- `RECEIVE_BOOT_COMPLETED`: Optional restart of shake-detection service after device reboot if user enabled it.
- `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` (optional settings intent): Guiding users on Doze/OEM battery savers.

## 3. Honest Android OS Limitations
- **Screen-off / Locked Camera & Mic**: Android 11+ restricts background apps from starting camera/microphone capture when the screen is off or locked unless specific foreground-service-type exemptions apply. Therefore, **SOS alert delivery MUST NEVER block on audio/video recording**. If recording fails or is restricted, the alert is sent immediately without media.
- **OEM Battery Killers**: Manufacturers (Xiaomi, Samsung, Oppo, Vivo, Realme) aggressively kill background services under battery optimization. The app provides clear battery-optimization guidance and never claims 100% immunity to OS restrictions.
- **No Silent Unpermitted SMS**: Sending SMS silently requires `SEND_SMS` (heavily restricted on Google Play) or backend SMS gateway / user-initiated SMS intent. Phase 4 uses a secure backend delivery pipeline with explicit delivery status tracking (`pending` → `sending` → `sent` → `delivered` / `failed`).
