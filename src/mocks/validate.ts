/** Input and stored-data checks for the mock backend. The real API and database must repeat every one of these. */

export class InvalidInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidInputError';
  }
}

export const MAX_NAME = 60;
export const MAX_QUESTION = 500;

/** A finite number inside [min, max], else the fallback. */
export function num(v: unknown, min: number, max: number, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}

/** Same, rounded down to a whole number. */
export function int(v: unknown, min: number, max: number, fallback: number): number {
  return Math.floor(num(v, min, max, fallback));
}

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function isDate(v: unknown): v is string {
  return typeof v === 'string' && v.length <= 40 && !Number.isNaN(Date.parse(v));
}

/** Trims, drops control and text-direction characters (used to spoof names), and caps the length. */
export function cleanName(v: unknown): string {
  if (typeof v !== 'string') return '';
  return v
    .replace(/[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu, '')
    .trim()
    .slice(0, MAX_NAME);
}

export function requireInt(v: number, min: number, max: number, what: string): number {
  if (!Number.isInteger(v) || v < min || v > max) throw new InvalidInputError(`${what} must be a whole number from ${min} to ${max}`);
  return v;
}

export function requireOneOf<T extends string>(v: T, allowed: readonly T[], what: string): T {
  if (!allowed.includes(v)) throw new InvalidInputError(`Unknown ${what}`);
  return v;
}
