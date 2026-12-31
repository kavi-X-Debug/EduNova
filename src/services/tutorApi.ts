/**
 * Client for Nova's tutor server (docs/TUTOR.md, shared/tutor.ts), always on our own origin.
 * Nothing that comes back is trusted: every reply is checked field by field, and only checked fields are used.
 * What goes out is only the question, the language, the lesson id and a few earlier messages.
 */
import type { Locale, TutorMessage, User } from '@/types';
// Plain text and rules, no secrets: the same list and the same words as on the server, so they work when it is off too.
import { HELPLINE_SOURCE, SAFETY } from '../../server/messages.ts';
import { isDistress } from '../../server/safety.ts';
import type { NovaFeeling, SpokenLesson, TutorChoice, TutorEngine, TutorHealth, TutorReply, TutorRequest, TutorTurn } from '../../shared/tutor';
import type { StudentService, TutorContext } from './student';

export const MAX_HISTORY = 8;
const MAX_QUESTION = 500;
const MAX_TURN = 1000;
const MAX_TEXT = 4000;
const CHAT_TIMEOUT_MS = 45_000; // the server tries more than one model before it falls back to the lesson
const READ_TIMEOUT_MS = 10_000;

/**
 * unreachable = no tutor server there (use the built-in answer); busy = 429; notFound = no such lesson;
 * failed = the server answered, but with an error or something we cannot use.
 */
export type TutorApiProblem = 'unreachable' | 'busy' | 'notFound' | 'failed';
export class TutorApiError extends Error {
  readonly problem: TutorApiProblem;
  constructor(problem: TutorApiProblem) {
    super(`Tutor: ${problem}`);
    this.name = 'TutorApiError';
    this.problem = problem;
  }
}

// ---- Checking what came back ----
const LOCALES: readonly unknown[] = ['en', 'si', 'ta'];
const ENGINES: readonly TutorEngine[] = ['own', 'nvidia', 'lesson'];
const FEELINGS: readonly NovaFeeling[] = ['hello', 'explain', 'hint', 'cheer', 'almost', 'puzzled', 'care'];
const MAX_CHOICES = 3;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isLocale = (v: unknown): v is Locale => LOCALES.includes(v);
const text = (v: unknown, max = MAX_TEXT): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const list = (v: unknown, max: number): unknown[] => (Array.isArray(v) ? v.slice(0, max) : []);
const isConceptId = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/i.test(v);

function parseSource(v: unknown): { title: string; ref: string } | null {
  if (!isRecord(v)) return null;
  const title = text(v.title, 300);
  const ref = text(v.ref, 300);
  return title && ref ? { title, ref } : null;
}

function parseChoices(v: unknown): TutorChoice[] {
  const out: TutorChoice[] = [];
  for (const c of list(v, 10)) {
    const title = isRecord(c) ? text(c.title, 120) : null;
    if (!isRecord(c) || !title || !isConceptId(c.conceptId) || out.some((o) => o.conceptId === c.conceptId)) continue;
    out.push({ conceptId: c.conceptId, title });
  }
  return out.slice(0, MAX_CHOICES);
}

export function parseReply(v: unknown): TutorReply | null {
  if (!isRecord(v)) return null;
  const answer = text(v.text);
  const engine = ENGINES.find((e) => e === v.engine);
  if (!answer || !engine || !isLocale(v.locale)) return null;
  const feeling = FEELINGS.find((f) => f === v.feeling);
  const choices = feeling === 'puzzled' ? parseChoices(v.choices) : [];
  return {
    text: answer,
    locale: v.locale,
    // An empty list is shown as "Ask your teacher to check this", never hidden.
    sources: list(v.sources, 10).map(parseSource).filter((s) => s !== null),
    conceptId: isConceptId(v.conceptId) ? v.conceptId : null,
    engine,
    // Left out when missing or unknown: the page then shows a plain explanation.
    ...(feeling && { feeling }),
    ...(choices.length > 0 && { choices }),
  };
}

export function parseLesson(v: unknown): SpokenLesson | null {
  if (!isRecord(v) || !isConceptId(v.conceptId) || !isLocale(v.locale)) return null;
  const [title, goal, example, mistake, source] = [text(v.title, 300), text(v.goal), text(v.example), text(v.mistake), parseSource(v.source)];
  if (!title || !goal || !example || !mistake || !source) return null;
  const parts: SpokenLesson['parts'] = [];
  for (const p of list(v.parts, 20)) {
    const say = isRecord(p) ? text(p.say) : null;
    if (!isRecord(p) || !say) return null; // a lesson with a hole in it would teach something wrong
    const show = text(p.show, 300);
    parts.push(show ? { say, show } : { say });
  }
  if (parts.length === 0) return null;
  const checks: SpokenLesson['checks'] = [];
  for (const c of list(v.checks, 10)) {
    if (!isRecord(c)) return null;
    const [question, answer, hint] = [text(c.question), text(c.answer), text(c.hint)];
    if (!question || !answer || !hint) return null;
    checks.push({ question, answer, hint });
  }
  return { conceptId: v.conceptId, locale: v.locale, title, goal, parts, example, checks, mistake, source };
}

export function parseHealth(v: unknown): TutorHealth | null {
  if (!isRecord(v) || !isRecord(v.engines)) return null;
  const e = v.engines;
  return { engines: { own: e.own === true, nvidia: e.nvidia === true, lesson: e.lesson === true } };
}

// ---- Asking ----
const NO_SERVER = [404, 502, 504];

/** One request. Returns parsed JSON, or throws a TutorApiError that says what kind of problem it was. */
async function request(path: string, init: RequestInit, timeoutMs: number): Promise<unknown> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeoutMs);
  try {
    const res = await fetch(path, { credentials: 'omit', cache: 'no-store', ...init, signal: abort.signal });
    if (res.status === 429) throw new TutorApiError('busy');
    // A static host answers /api/... with its own page, and a dev proxy without a server with an empty error.
    const json = (res.headers.get('content-type') ?? '').toLowerCase().includes('json');
    if (!json) throw new TutorApiError('unreachable');
    if (res.ok) return await res.json().catch(() => Promise.reject(new TutorApiError(abort.signal.aborted ? 'unreachable' : 'failed')));
    if (res.status === 404 && path.startsWith('/api/lessons/')) throw new TutorApiError('notFound');
    throw new TutorApiError(NO_SERVER.includes(res.status) ? 'unreachable' : 'failed');
  } catch (e) {
    if (e instanceof TutorApiError) throw e;
    throw new TutorApiError('unreachable'); // network error or timeout
  } finally {
    clearTimeout(timer);
  }
}

function checked<T>(value: T | null): T {
  if (value === null) throw new TutorApiError('failed');
  return value;
}

export async function chat(body: TutorRequest): Promise<TutorReply> {
  const init = { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) };
  return checked(parseReply(await request('/api/tutor/chat', init, CHAT_TIMEOUT_MS)));
}

export async function fetchLesson(conceptId: string, locale: Locale): Promise<SpokenLesson> {
  if (!isConceptId(conceptId)) throw new TutorApiError('notFound');
  const path = `/api/lessons/${encodeURIComponent(conceptId)}?locale=${encodeURIComponent(locale)}`;
  const lesson = checked(parseLesson(await request(path, { headers: { Accept: 'application/json' } }, READ_TIMEOUT_MS)));
  if (lesson.conceptId !== conceptId || lesson.locale !== locale) throw new TutorApiError('failed');
  return lesson;
}

export async function tutorHealth(): Promise<TutorHealth> {
  return checked(parseHealth(await request('/api/tutor/health', { headers: { Accept: 'application/json' } }, READ_TIMEOUT_MS)));
}

// ---- Privacy ----
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Takes the child's own name, email and id out of a message ("X" instead), in case they typed it. */
export function withoutIdentity(message: string, who: Pick<User, 'id' | 'name' | 'email'> | null): string {
  if (!who) return message;
  const name = who.name.trim();
  const words = [who.email, who.id, name, ...name.split(/\s+/).filter((w) => w.length >= 3)].filter(Boolean);
  return words.reduce((out, w) => out.replace(new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${escapeRe(w)}(?![\\p{L}\\p{M}\\p{N}])`, 'giu'), 'X'), message);
}

/** Builds the request from named fields only, so nothing else can slip in. */
export function buildRequest(question: string, locale: Locale, context: TutorContext | undefined, who: Pick<User, 'id' | 'name' | 'email'> | null): TutorRequest {
  const clean = (s: string, max: number) => withoutIdentity(s.trim(), who).slice(0, max);
  const out: TutorRequest = { question: clean(question, MAX_QUESTION), locale };
  if (isConceptId(context?.conceptId)) out.conceptId = context.conceptId;
  const history: TutorTurn[] = (context?.history ?? [])
    .map((h) => ({ from: h.from, text: clean(h.text, MAX_TURN) }))
    .filter((h) => h.text)
    .slice(-MAX_HISTORY);
  if (history.length) out.history = history;
  return out;
}

/** Adds the tutor server to a StudentService. When no server answers, `base` (the mock) does, so the demo still works. */
export function withTutorApi(base: StudentService, getUser: () => User | null): StudentService {
  return {
    ...base,
    askTutor: async (userId, question, locale, context): Promise<TutorMessage> => {
      if (!question.trim() || question.length > MAX_QUESTION) return base.askTutor(userId, question, locale, context);
      try {
        const reply = await chat(buildRequest(question, locale, context, getUser()));
        // Whatever came back, Nova never cheers about something sad.
        const feeling = isDistress(question) ? 'care' : reply.feeling;
        return {
          id: `tm-${Date.now()}`, from: 'tutor', text: reply.text, sources: reply.sources, locale: reply.locale,
          ...(reply.conceptId && { conceptId: reply.conceptId }),
          ...(feeling && { feeling }),
          ...(feeling === 'puzzled' && reply.choices && { choices: reply.choices }),
        };
      } catch (e) {
        // Rule 5 of docs/TUTOR.md holds even when the server does not answer: never a study tip or an "Oops" here.
        if (isDistress(question))
          return { id: `tm-${Date.now()}`, from: 'tutor', text: SAFETY[locale], sources: [{ title: HELPLINE_SOURCE[locale], ref: 'lib:child-helpline' }], locale, feeling: 'care' };
        if (!(e instanceof TutorApiError) || e.problem !== 'unreachable') throw e;
        return { ...(await base.askTutor(userId, question, locale, context)), offline: true };
      }
    },
    getSpokenLesson: async (conceptId, locale) => {
      try {
        return await fetchLesson(conceptId, locale);
      } catch (e) {
        if (e instanceof TutorApiError && (e.problem === 'unreachable' || e.problem === 'notFound')) return base.getSpokenLesson(conceptId, locale);
        throw e;
      }
    },
  };
}
