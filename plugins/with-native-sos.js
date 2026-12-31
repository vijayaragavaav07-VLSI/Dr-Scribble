const { withAndroidManifest } = require('@expo/config-plugins');

const REQUIRED_PERMISSIONS = [
  'android.permission.ACCESS_COARSE_LOCATION',
  'android.permission.ACCESS_FINE_LOCATION',
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_HEALTH',
  'android.permission.FOREGROUND_SERVICE_LOCATION',
  'android.permission.FOREGROUND_SERVICE_MICROPHONE',
  'android.permission.FOREGROUND_SERVICE_SPECIAL_USE',
  'android.permission.RECORD_AUDIO',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.WAKE_LOCK',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.SEND_SMS',
  'android.permission.SCHEDULE_EXACT_ALARM',
  'android.permission.ACTIVITY_RECOGNITION',
  'android.permission.health.READ_STEPS',
  'android.permission.health.READ_HEART_RATE',
  'android.permission.health.READ_DISTANCE',
  'android.permission.health.READ_ACTIVE_CALORIES_BURNED',
  'android.permission.health.READ_OXYGEN_SATURATION',
  'android.permission.health.READ_SLEEP',
];

/**
 * Expo Config Plugin ensuring MediScan AI's AndroidManifest includes the required
 * foreground-service and boot-recovery permissions across `expo prebuild`.
 */
module.exports = function withNativeSos(config) {
  return withAndroidManifest(config, (modConfig) => {
    const manifest = modConfig.modResults.manifest;
    if (!manifest.$['xmlns:tools']) {
      manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';
    }
    if (!manifest['uses-permission']) {
      manifest['uses-permission'] = [];
    }

    // Remove SYSTEM_ALERT_WINDOW (not used by CareShield AI)
    manifest['uses-permission'] = manifest['uses-permission'].filter(
      (item) => item.$?.['android:name'] !== 'android.permission.SYSTEM_ALERT_WINDOW'
    );
    manifest['uses-permission'].push({
      $: {
        'android:name': 'android.permission.SYSTEM_ALERT_WINDOW',
        'tools:node': 'remove',
      },
    });

    const existing = new Set(
      manifest['uses-permission'].map((item) => item.$?.['android:name'])
    );
    for (const perm of REQUIRED_PERMISSIONS) {
      if (!existing.has(perm)) {
        manifest['uses-permission'].push({
          $: { 'android:name': perm },
        });
      }
    }

    if (!manifest.queries) {
      manifest.queries = [{}];
    }
    if (!manifest.queries[0].intent) {
      manifest.queries[0].intent = [];
    }
    const existingActions = new Set(
      manifest.queries[0].intent.map((i) => i.action?.[0]?.$?.['android:name'])
    );
    for (const actionName of [
      'android.speech.RecognitionService',
      'android.speech.action.GET_LANGUAGE_DETAILS',
    ]) {
      if (!existingActions.has(actionName)) {
        manifest.queries[0].intent.push({
          action: [{ $: { 'android:name': actionName } }],
        });
      }
    }

    return modConfig;
  });
};
