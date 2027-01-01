const KNOWN_FRIENDLY_PATTERNS: {
  test: (lower: string, code: string) => boolean;
  message: string;
}[] = [
  {
    test: (lower) => lower.includes('digest(') && lower.includes('does not exist'),
    message:
      'Family Connect service needs a database update before linking can finish. Please try again shortly.',
  },
  {
    test: (lower, code) =>
      code === '42501' || lower.includes('permission denied'),
    message:
      'You do not have permission to complete this Family Connect action. Please sign in again.',
  },
  {
    test: (lower) =>
      lower.includes('authentication required') ||
      lower.includes('invalid or expired session'),
    message: 'Please sign in with your MamoriRx AI account first.',
  },
  {
    test: (lower) => lower.includes('no registered mamorirx ai account matched'),
    message:
      'No registered MamoriRx AI account matched that username and email.',
  },
  {
    test: (lower) => lower.includes('cannot link your own account'),
    message: 'You cannot link your own account.',
  },
  {
    test: (lower) => lower.includes('already linked with you'),
    message: 'This account is already linked with you.',
  },
  {
    test: (lower) => lower.includes('already pending'),
    message: 'A link request is already pending between these accounts.',
  },
  {
    test: (lower) =>
      lower.includes('username is already taken') ||
      lower.includes('mamori_profiles_username_key'),
    message: 'This username is already taken. Please choose another.',
  },
  {
    test: (lower, code) =>
      code === '23505' || lower.includes('duplicate key value'),
    message: 'This record already exists. Please refresh and try again.',
  },
  {
    test: (lower) =>
      lower.includes('username must be 3-32') ||
      lower.includes('mamori_profiles_username_format'),
    message: 'Username must be 3-32 characters (a-z, 0-9, _, ., -).',
  },
  {
    test: (lower) => lower.includes('display name is required'),
    message: 'Display name is required.',
  },
  {
    test: (lower) =>
      lower.includes('valid username and registered email'),
    message:
      'Please enter both a valid username and registered email address.',
  },
  {
    test: (lower) =>
      lower.includes('only the recipient can accept or reject'),
    message: 'Only the recipient can accept or reject a link request.',
  },
  {
    test: (lower) => lower.includes('not authorized'),
    message: 'You are not authorized to perform this action.',
  },
];

const RAW_PG_ERROR_RE =
  /function .* does not exist|relation .* does not exist|column .* does not exist|syntax error at|violates .* constraint|pgrst\d+|sqlstate/i;

export function formatFamilyConnectError(
  rawMessage?: string | null,
  pgCode?: string | null,
  fallback = 'Unable to complete Family Connect request. Please try again.'
): string {
  const message = (rawMessage ?? '').trim();
  const lower = message.toLowerCase();
  const code = (pgCode ?? '').trim();

  for (const rule of KNOWN_FRIENDLY_PATTERNS) {
    if (rule.test(lower, code)) {
      return rule.message;
    }
  }

  if (!message || RAW_PG_ERROR_RE.test(message)) {
    return fallback;
  }

  return message;
}
