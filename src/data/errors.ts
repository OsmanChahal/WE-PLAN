import type { ParseKeys } from 'i18next';

/** Error names raised by the database functions, and what to tell the person. */
const messages: Record<string, ParseKeys> = {
  invalid_invite_code: 'errors.inviteCode',
  room_full: 'errors.roomFull',
};

export function errorKey(error: unknown): ParseKeys {
  const message =
    typeof error === 'object' && error !== null && 'message' in error
      ? String(error.message)
      : '';
  if (!navigator.onLine || /fetch|network|load failed/i.test(message)) {
    return 'errors.offline';
  }
  return messages[message] ?? 'errors.general';
}
