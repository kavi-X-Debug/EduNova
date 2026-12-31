import type { TutorLocale, TutorRequest, TutorTurn } from '../shared/tutor.ts';
import { clean } from './text.ts';

const MAX_QUESTION = 500;
const MAX_TURN = 1000;
const MAX_HISTORY = 8;
const CONCEPT_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

export const isLocale = (v: unknown): v is TutorLocale => v === 'en' || v === 'si' || v === 'ta';
export const isConceptId = (v: unknown): v is string => typeof v === 'string' && CONCEPT_ID.test(v);

const isPlainObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const onlyKeys = (v: Record<string, unknown>, keys: string[]) => Object.keys(v).every((k) => keys.includes(k));
/** The cleaned text, or null when it is empty or too long. */
const text = (v: unknown, max: number): string | null => {
  if (typeof v !== 'string' || v.length > max) return null;
  return clean(v) || null;
};

function parseTurn(v: unknown): TutorTurn | null {
  if (!isPlainObject(v) || !onlyKeys(v, ['from', 'text'])) return null;
  const words = text(v.text, MAX_TURN);
  return (v.from === 'student' || v.from === 'tutor') && words ? { from: v.from, text: words } : null;
}

/** Exactly the shape in shared/tutor.ts, or null. Unknown fields are refused, so nothing extra can slip through. */
export function parseRequest(v: unknown): TutorRequest | null {
  if (!isPlainObject(v) || !onlyKeys(v, ['question', 'locale', 'conceptId', 'history'])) return null;
  const question = text(v.question, MAX_QUESTION);
  if (!question || !isLocale(v.locale)) return null;
  if (v.conceptId !== undefined && !isConceptId(v.conceptId)) return null;
  const out: TutorRequest = { question, locale: v.locale };
  if (v.conceptId !== undefined) out.conceptId = v.conceptId;
  if (v.history !== undefined) {
    if (!Array.isArray(v.history) || v.history.length > MAX_HISTORY) return null;
    const turns = v.history.map(parseTurn);
    if (!turns.every((t) => t !== null)) return null;
    out.history = turns;
  }
  return out;
}
