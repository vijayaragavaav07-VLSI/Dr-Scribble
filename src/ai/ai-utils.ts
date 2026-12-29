/**
 * Redacts potential secrets, tokens, or oversized error payloads before
 * surfacing backend messages in the UI.
 */
export function sanitizeBackendError(val: string, maxLen = 200): string {
  return val
    .replace(/AIza[0-9A-Za-z_-]+/g, '[REDACTED]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/sb_(?:secret|publishable)_[0-9A-Za-z_-]+/gi, '[REDACTED]')
    .replace(/sbp_[0-9A-Za-z_-]+/gi, '[REDACTED]')
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[REDACTED]')
    .trim()
    .slice(0, maxLen);
}
