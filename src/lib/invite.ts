import { readStored, writeStored } from './storage';

/**
 * Invite links look like ".../WE-PLAN/?join=ABCD2345". The code is kept until it is
 * used, because signing in leaves the page and comes back without it.
 */
export function inviteLink(code: string): string {
  return `${window.location.origin}${import.meta.env.BASE_URL}?join=${code}`;
}

export function capturePendingInvite(): void {
  const url = new URL(window.location.href);
  const code = url.searchParams.get('join');
  if (!code) return;
  writeStored('invite', cleanCode(code));
  url.searchParams.delete('join');
  window.history.replaceState(window.history.state, '', url);
}

export const pendingInvite = () => readStored('invite');
export const clearPendingInvite = () => writeStored('invite', null);

export function cleanCode(text: string): string {
  return text
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

/** "ABCD2345" is easier to read aloud as "ABCD-2345". */
export function showCode(code: string): string {
  return code.length > 4 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
}
