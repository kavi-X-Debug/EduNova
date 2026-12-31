/**
 * MOCK ONLY: the "signed-in user" as the mock backend sees it. Anyone can edit localStorage, so this is NOT
 * authentication. It still refuses anything that is not a known account, and it always takes role and classes from
 * the user list, never from the stored copy, so editing the stored role changes nothing.
 */
import type { User } from '@/types';
import { ALL_USERS } from './people';
import { cleanName } from './validate';

const AUTH_KEY = 'edunova.mock.user';
/** Used only when browser storage is blocked (e.g. strict private mode). */
let memory: User | null = null;
let storageBlocked = false;

function toKnownUser(raw: unknown): User | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { id, name, email } = raw as Partial<Record<keyof User, unknown>>;
  const known = ALL_USERS.find((u) => u.id === id);
  if (!known) return null;
  return {
    ...known,
    name: cleanName(name) || known.name,
    email: typeof email === 'string' && email.length <= 254 ? email : known.email,
  };
}

export function currentActor(): User | null {
  if (storageBlocked) return memory;
  try {
    const raw = window.localStorage.getItem(AUTH_KEY);
    return raw ? toKnownUser(JSON.parse(raw)) : null;
  } catch {
    return memory;
  }
}

export function setActor(user: User | null): void {
  memory = user;
  try {
    if (user) window.localStorage.setItem(AUTH_KEY, JSON.stringify(user));
    else window.localStorage.removeItem(AUTH_KEY);
    storageBlocked = false;
  } catch {
    storageBlocked = true;
  }
}
