import type { ProfileService } from '@/services/profile';
import type { UserProfile } from '@/types';
import { clone, simulate } from './config';
import { findUser } from './people';
import { currentActor, setActor } from './session';
import { cleanName, isRecord } from './validate';

const KEY = 'edunova.mock.userprofile.';
const store = new Map<string, UserProfile>();

/** Copies only known fields with the right type, so extra or malformed fields never get stored. */
function merge(cur: UserProfile, patch: unknown): UserProfile {
  if (!isRecord(patch)) return cur;
  const avatar = { ...cur.avatar } as Record<string, unknown>;
  if (isRecord(patch.avatar)) {
    if (patch.avatar.kind === 'initials' || patch.avatar.kind === 'preset') avatar.kind = patch.avatar.kind;
    for (const k of ['colour', 'presetId']) {
      const v = patch.avatar[k];
      if (typeof v === 'string' && /^[a-z0-9-]{1,30}$/i.test(v)) avatar[k] = v;
    }
  }
  const notifications = { ...cur.notifications };
  if (isRecord(patch.notifications)) {
    for (const k of Object.keys(notifications) as (keyof typeof notifications)[]) {
      const v = patch.notifications[k];
      if (typeof v === 'boolean') notifications[k] = v;
    }
  }
  return {
    userId: cur.userId,
    displayName: cleanName(patch.displayName) || cur.displayName,
    avatar: avatar as unknown as UserProfile['avatar'],
    notifications,
  };
}

function defaults(userId: string): UserProfile {
  const u = findUser(userId);
  return {
    userId,
    displayName: u?.name ?? '',
    avatar: { kind: 'initials', colour: 'brand' },
    notifications: { reminders: true, weeklySummary: true, teacherMessages: true, productNews: false },
  };
}

function load(userId: string): UserProfile {
  const mem = store.get(userId);
  if (mem) return mem;
  let p = defaults(userId);
  try {
    const raw = window.localStorage.getItem(KEY + userId);
    if (raw) p = merge(p, JSON.parse(raw));
  } catch {
    /* storage unavailable or corrupt: fall back to defaults */
  }
  store.set(userId, p);
  return p;
}

function persist(p: UserProfile): void {
  try {
    window.localStorage.setItem(KEY + p.userId, JSON.stringify(p));
    // Keep the mock "signed-in user" name in step with the display name.
    const u = currentActor();
    if (u && u.id === p.userId && p.displayName) setActor({ ...u, name: p.displayName });
  } catch {
    /* storage unavailable: change lasts for this session only */
  }
}

export const mockProfileService: ProfileService = {
  getProfile: (userId) => simulate(() => clone(load(userId))),

  updateProfile: (userId, patch) =>
    simulate(() => {
      const cur = load(userId);
      if (patch.displayName !== undefined && !cleanName(patch.displayName)) throw new Error('missing');
      const next = merge(cur, patch);
      store.set(userId, next);
      persist(next);
      return clone(next);
    }),

  // MOCK ONLY: nothing is stored or verified.
  changePassword: (_userId, change) =>
    simulate(() => {
      if (!change.current || !change.next) throw new Error('missing');
      if (change.next.length < 8 || change.next.length > 128) throw new Error('weak');
      if (change.next === change.current) throw new Error('same');
    }),
};
