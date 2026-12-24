import { useEffect } from 'react';

/** Keeps the screen on during a workout, where the phone allows it. */
export function useWakeLock(): void {
  useEffect(() => {
    if (!('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    let closed = false;
    const request = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        lock = await navigator.wakeLock.request('screen');
        if (closed) void lock.release();
      } catch {
        // For example when the battery is low. The workout still works.
      }
    };
    void request();
    // The phone drops the lock whenever the app goes to the background.
    document.addEventListener('visibilitychange', request);
    return () => {
      closed = true;
      document.removeEventListener('visibilitychange', request);
      void lock?.release();
    };
  }, []);
}
