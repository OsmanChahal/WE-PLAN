import { useSyncExternalStore } from 'react';

/** Android's own "install app" question, which has to be caught when it is offered. */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let offered: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function update(event: InstallPromptEvent | null) {
  offered = event;
  listeners.forEach((listener) => listener());
}

export function watchInstallPrompt(): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    update(event as InstallPromptEvent);
  });
  window.addEventListener('appinstalled', () => update(null));
}

export function useInstallPrompt(): (() => Promise<void>) | null {
  const event = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => offered,
  );
  if (!event) return null;
  return async () => {
    await event.prompt();
    // It can be used only once.
    update(null);
  };
}
