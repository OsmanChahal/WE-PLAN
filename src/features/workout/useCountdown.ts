import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Counts down in seconds. It compares clock times, so it stays right even when the
 * phone slows the app down in the background.
 */
export function useCountdown(onFinish: () => void) {
  const [end, setEnd] = useState<number | null>(null);
  const [left, setLeft] = useState(0);
  const finish = useRef(onFinish);
  useEffect(() => {
    finish.current = onFinish;
  });

  useEffect(() => {
    if (end === null) return;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(remaining);
      if (remaining === 0) {
        // Stops right here, so a slow phone cannot finish the same countdown twice.
        window.clearInterval(timer);
        setEnd(null);
        finish.current();
      }
    };
    const timer = window.setInterval(tick, 200);
    return () => window.clearInterval(timer);
  }, [end]);

  const start = useCallback((seconds: number) => {
    setLeft(seconds);
    setEnd(Date.now() + seconds * 1000);
  }, []);
  const stop = useCallback(() => setEnd(null), []);
  const addTime = useCallback((seconds: number) => {
    setLeft((value) => value + seconds);
    setEnd((value) => (value === null ? null : value + seconds * 1000));
  }, []);
  return { left, running: end !== null, start, stop, addTime };
}
