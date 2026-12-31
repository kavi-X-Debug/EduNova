/**
 * Rules for a session kept in the browser. Pure functions, so they are easy to test.
 * The stored copy only decides which screens to show; the service layer decides what data may be read.
 */
import type { Role, User } from '@/types';

/** School computers are shared: sign out after this long with no activity. */
export const IDLE_LIMIT_MS = 30 * 60_000;

const ROLES: readonly Role[] = ['student', 'teacher', 'admin'];

export function isIdle(lastActive: number | null, now: number): boolean {
  // A time in the future means the clock or the value was changed: do not let it extend the session.
  return lastActive !== null && (now - lastActive >= IDLE_LIMIT_MS || lastActive - now > 60_000);
}

/** Returns the stored user only if it is well formed and its role matches; otherwise null (signed out). */
export function restoreSession(stored: unknown): User | null {
  if (typeof stored !== 'object' || stored === null) return null;
  const { user, role } = stored as { user?: unknown; role?: unknown };
  if (typeof user !== 'object' || user === null) return null;
  const u = user as Partial<User>;
  const ok =
    typeof u.id === 'string' &&
    u.id !== '' &&
    typeof u.name === 'string' &&
    typeof u.email === 'string' &&
    ROLES.includes(u.role as Role) &&
    u.role === role;
  return ok ? (user as User) : null;
}

const ACTIVE_KEY = 'edunova.lastActive';

export function readLastActive(): number | null {
  try {
    const n = Number(window.localStorage.getItem(ACTIVE_KEY));
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

export function markActive(now = Date.now()): void {
  try {
    window.localStorage.setItem(ACTIVE_KEY, String(now));
  } catch {
    /* storage unavailable: the session ends with the tab anyway */
  }
}
