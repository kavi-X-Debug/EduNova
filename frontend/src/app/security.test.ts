import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SECURITY_HEADERS } from '../../security-headers';
import { IDLE_LIMIT_MS, isIdle, restoreSession } from '../store/sessionPolicy';

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

describe('browser security policy', () => {
  it('vercel.json sends exactly the policy in security-headers.ts', () => {
    const sent = JSON.parse(read('vercel.json')).headers[0].headers as { key: string; value: string }[];
    expect(Object.fromEntries(sent.map((h) => [h.key, h.value]))).toEqual(SECURITY_HEADERS);
  });
  it('allows the microphone for our own pages only, and no other device access', () => {
    const allowed = SECURITY_HEADERS['Permissions-Policy'].split(', ').filter((p) => !p.endsWith('=()'));
    expect(allowed).toEqual(['microphone=(self)']);
  });
  it('allows no inline or evaluated code, and index.html contains none', () => {
    expect(SECURITY_HEADERS['Content-Security-Policy']).not.toMatch(/unsafe-/);
    expect(read('index.html')).not.toMatch(/<script(?![^>]*\bsrc=)/);
  });
});

describe('session', () => {
  const user = { id: 'stu-001', name: 'K', email: 'k@x.lk', role: 'student' };
  it('accepts a well-formed session and refuses an edited role or a damaged one', () => {
    expect(restoreSession({ user, role: 'student' })).toEqual(user);
    for (const bad of [null, 'x', {}, { user: null, role: null }, { user, role: 'admin' }, { user: { ...user, role: 'root' }, role: 'root' }, { user: { id: 1 }, role: 'student' }])
      expect(restoreSession(bad)).toBeNull();
  });
  it('times out after the limit, and a future timestamp does not extend it', () => {
    const now = 1_800_000_000_000;
    expect(isIdle(null, now)).toBe(false);
    expect(isIdle(now - IDLE_LIMIT_MS + 1, now)).toBe(false);
    expect(isIdle(now - IDLE_LIMIT_MS, now)).toBe(true);
    expect(isIdle(now + 86_400_000, now)).toBe(true);
  });
});
