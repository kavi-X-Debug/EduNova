import { useEffect } from 'react';
import { useSessionStore } from '@/store';
import { isIdle, markActive, readLastActive } from '@/store/sessionPolicy';

const EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
const WRITE_EVERY_MS = 15_000;
const CHECK_EVERY_MS = 20_000;

/**
 * Keeps the session honest while the app is open: checks it with the auth service, signs out after a long pause
 * (activity in any tab counts), and follows sign-in and sign-out done in another tab. Renders nothing.
 */
export function SessionGuard() {
  const userId = useSessionStore((s) => s.user?.id);

  useEffect(() => {
    // The session timed out while the app was closed: end it with the auth service too.
    const s = useSessionStore.getState();
    if (!s.user && s.timedOut) s.expire();
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'edunova.session' || e.key === null) void useSessionStore.persist.rehydrate();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    if (!userId) return;
    void useSessionStore.getState().verify();
    let written = 0;
    const check = () => {
      if (!isIdle(readLastActive(), Date.now())) return false;
      useSessionStore.getState().expire();
      return true;
    };
    const active = () => {
      // Check first: the click that wakes a forgotten computer must not renew the old session.
      if (check()) return;
      const now = Date.now();
      if (now - written < WRITE_EVERY_MS) return;
      written = now;
      markActive(now);
    };
    active();
    const timer = window.setInterval(check, CHECK_EVERY_MS);
    EVENTS.forEach((n) => window.addEventListener(n, active, { passive: true, capture: true }));
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(timer);
      EVENTS.forEach((n) => window.removeEventListener(n, active, { capture: true }));
      document.removeEventListener('visibilitychange', check);
    };
  }, [userId]);

  return null;
}
