/** localStorage can be blocked, for example in private browsing. The app still works. */
export function readStored(key: string): string | null {
  try {
    return localStorage.getItem(`we-plan:${key}`);
  } catch {
    return null;
  }
}

export function writeStored(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(`we-plan:${key}`);
    else localStorage.setItem(`we-plan:${key}`, value);
  } catch {
    // Nothing is lost that cannot be asked again.
  }
}
