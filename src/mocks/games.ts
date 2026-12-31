import type { GamePlayInput, GameStat, GameSubject, Mastery } from '@/types';
import { makeMastery } from '@/lib/mastery';
import { InvalidInputError, int, isDate, isRecord, num, requireInt, requireOneOf } from './validate';

/**
 * Mock game progress (in memory + localStorage), per student. Private: nothing here lists or compares students.
 * Mastery nudge rules (educationally safe): small, bounded, and only ever moves the BAND through `makeMastery`;
 * no mark or percent is stored or shown. Total movement a game can cause per concept is capped
 * (-NUDGE_FLOOR .. +NUDGE_CEIL), so playing games can never replace lessons and quizzes.
 */
const KEY = 'edunova.mock.games.';
export const NUDGE_FLOOR = 0.05;
export const NUDGE_CEIL = 0.15;

interface State {
  stats: Record<string, GameStat>;
  /** Cumulative mastery change per concept caused by games. */
  nudged: Record<string, number>;
}

const GAME_ID = /^[a-z0-9-]{1,60}$/;
const GAME_SUBJECTS: readonly GameSubject[] = ['maths', 'science', 'sinhala', 'english', 'ict', 'mixed'];

/** Rebuilds saved progress field by field; anything malformed or out of range is dropped or clamped. */
export function restoreGames(raw: unknown): State {
  const s: State = { stats: {}, nudged: {} };
  if (!isRecord(raw)) return s;
  if (isRecord(raw.stats))
    for (const [id, v] of Object.entries(raw.stats)) {
      if (!GAME_ID.test(id) || !isRecord(v) || !GAME_SUBJECTS.includes(v.subject as GameSubject) || !isDate(v.lastPlayedAt)) continue;
      const bestStars = int(v.bestStars, 1, 3, 1);
      s.stats[id] = {
        gameId: id,
        subject: v.subject as GameSubject,
        plays: int(v.plays, 1, 100_000, 1),
        bestStars,
        lastStars: int(v.lastStars, 1, bestStars, 1),
        lastPlayedAt: v.lastPlayedAt,
      };
    }
  if (isRecord(raw.nudged))
    for (const [id, v] of Object.entries(raw.nudged)) if (/^[a-z0-9-]{1,80}$/.test(id)) s.nudged[id] = num(v, -NUDGE_FLOOR, NUDGE_CEIL, 0);
  return s;
}

const states = new Map<string, State>();

function load(userId: string): State {
  const mem = states.get(userId);
  if (mem) return mem;
  let s: State = { stats: {}, nudged: {} };
  try {
    const raw = window.localStorage.getItem(KEY + userId);
    if (raw) s = restoreGames(JSON.parse(raw));
  } catch {
    /* ignore unreadable storage */
  }
  states.set(userId, s);
  return s;
}

function save(userId: string, s: State): void {
  try {
    window.localStorage.setItem(KEY + userId, JSON.stringify(s));
  } catch {
    /* storage unavailable: progress lasts for this session only */
  }
}

/** Pure: how much one play moves a concept (before the cumulative cap). Between -0.02 and +0.04. */
export function nudgeFor(correct: number, total: number): number {
  const ratio = total > 0 ? correct / total : 0;
  return Math.min(0.04, Math.max(-0.02, (ratio - 0.6) * 0.1));
}

export function recordGame(userId: string, gameId: string, input: GamePlayInput, mastery: Mastery[]): GameStat {
  if (!GAME_ID.test(gameId)) throw new InvalidInputError('Unknown game');
  requireOneOf(input.subject, GAME_SUBJECTS, 'subject');
  requireInt(input.total, 0, 200, 'Total');
  requireInt(input.correct, 0, input.total, 'Correct answers');
  const s = load(userId);
  const now = new Date().toISOString();
  const stars = Math.round(num(input.stars, 1, 3, 1));
  const prev = s.stats[gameId];
  const stat: GameStat = {
    gameId,
    subject: input.subject,
    plays: (prev?.plays ?? 0) + 1,
    bestStars: Math.max(prev?.bestStars ?? 0, stars),
    lastStars: stars,
    lastPlayedAt: now,
  };
  s.stats[gameId] = stat;

  const delta = nudgeFor(input.correct, input.total);
  for (const conceptId of new Set(input.conceptIds)) {
    const i = mastery.findIndex((m) => m.conceptId === conceptId);
    if (i < 0) continue; // never invent mastery for a concept the child has not started
    const before = s.nudged[conceptId] ?? 0;
    const after = Math.min(NUDGE_CEIL, Math.max(-NUDGE_FLOOR, before + delta));
    const applied = after - before;
    if (applied === 0) continue;
    s.nudged[conceptId] = after;
    mastery[i] = makeMastery(conceptId, mastery[i].level + applied, now);
  }
  save(userId, s);
  return { ...stat };
}

export function listStats(userId: string): GameStat[] {
  return Object.values(load(userId).stats).map((x) => ({ ...x }));
}
