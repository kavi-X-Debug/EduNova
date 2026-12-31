/**
 * MOCK ONLY: the user and role persisted in localStorage here are a demo convenience and are NOT
 * authenticated. At go-live replace them with real session verification (server-validated session /
 * Supabase auth); route guards must then trust the verified session, never this persisted state.
 * UI language lives in useUiStore, not here.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { authService } from '@/services';
import type { Role, User } from '@/types';
import { isIdle, markActive, readLastActive, restoreSession } from './sessionPolicy';
import { useUiStore } from './useUiStore';

interface SessionState {
  user: User | null;
  role: Role | null;
  /** True after an idle sign-out, so the sign-in page can explain what happened. */
  timedOut: boolean;
  signIn: (email: string, role: Role) => Promise<User>;
  signOut: () => Promise<void>;
  /** Signs out locally at once, then tells the auth service. Used when the session has been idle too long. */
  expire: () => void;
  /** Asks the auth service who is really signed in and signs out if it disagrees with the stored copy. */
  verify: () => Promise<void>;
}

export const useSessionStore = create<SessionState>()(
  persist(
    (set, get) => ({
      user: null,
      role: null,
      timedOut: false,
      signIn: async (email, role) => {
        const user = await authService.signIn(email, role);
        useUiStore.getState().applyProfileLocale(user.locale); // no-op if the person already chose a language
        markActive();
        set({ user, role: user.role, timedOut: false });
        return user;
      },
      signOut: async () => {
        // Sign out here first: a shared computer must not stay signed in because the network failed.
        set({ user: null, role: null });
        await authService.signOut();
      },
      expire: () => {
        set({ user: null, role: null, timedOut: true });
        void authService.signOut().catch(() => undefined);
      },
      verify: async () => {
        const before = get().user;
        if (!before) return;
        let real: User | null;
        try {
          real = await authService.currentUser();
        } catch {
          return; // cannot reach the service: keep the screens, it still refuses data on its own
        }
        if (get().user?.id !== before.id) return; // signed out or switched account meanwhile
        if (!real || real.id !== before.id || real.role !== before.role) set({ user: null, role: null });
      },
    }),
    {
      name: 'edunova.session',
      partialize: (s) => ({ user: s.user, role: s.role }),
      merge: (stored, current) => {
        const user = restoreSession(stored);
        const timedOut = user !== null && isIdle(readLastActive(), Date.now());
        return timedOut || !user ? { ...current, user: null, role: null, timedOut: timedOut || current.timedOut } : { ...current, user, role: user.role };
      },
    },
  ),
);
