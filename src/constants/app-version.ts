import Constants from 'expo-constants';

/**
 * CareShield AI App Versioning (Single Source of Truth for JS UI)
 *
 * MANDATORY VERSIONING POLICY:
 * For every feature update (Phase 3C, Phase 3D, and all future releases):
 * 1. Inspect current versionName and versionCode in app.json, package.json,
 *    android/app/build.gradle, and this file.
 * 2. Increment versionName appropriately (e.g. 1.0.0 -> 1.1.0 -> 1.2.0).
 * 3. Increment versionCode by exactly 1 (never reuse or decrease a released versionCode).
 * 4. Keep all config files and Settings UI synchronized.
 */
export const APP_VERSION_NAME =
  Constants.expoConfig?.version ?? '1.3.11';

export const APP_VERSION_CODE =
  Constants.expoConfig?.android?.versionCode ?? 15;

export const APP_VERSION_DISPLAY = `${APP_VERSION_NAME} (Build ${APP_VERSION_CODE})`;
