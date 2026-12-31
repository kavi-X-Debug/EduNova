import { describe, expect, it } from 'vitest';
import type { TutorTurn } from '../../shared/tutor.ts';
import { loadConfig } from '../config.ts';
import { enginesFrom } from '../engines.ts';
import type { LessonStore } from '../lessons.ts';
import { givesAway } from '../replyCheck.ts';
import { plan } from '../tutor.ts';
import { fakeUpstream, fixtureStore, FRACTIONS } from './fixtures.ts';

const store: LessonStore = fixtureStore();
const entry = store.get(FRACTIONS.conceptId)!;
const check = entry.lesson.checks[0];
const said = (text: string): TutorTurn[] => [{ from: 'tutor', text }];

describe('answering a check from Nova', () => {
  // Many checks are instructions ("Find a fraction equal to ..."), so a "?" cannot be required.
  const instruction = { ...check, question: { en: 'Find a fraction equal to two thirds with the denominator nine.', si: 'x1', ta: 'x2' } };
  const withInstruction = { ...entry, lesson: { ...entry.lesson, checks: [instruction] } };
  const one = { all: () => [withInstruction], get: () => withInstruction, find: () => null } as unknown as LessonStore;

  it('treats the reply as an answer when the check ends with a full stop, inside a lesson or not', () => {
    for (const id of [entry.lesson.conceptId, undefined])
      expect(plan(one, 'six ninths', said(instruction.question.en), id)).toMatchObject({ intent: 'answer', check: instruction });
  });
  it('treats the reply after a hint as a new try', () => {
    expect(plan(store, 'three quarters', said(check.hint.en), entry.lesson.conceptId)).toMatchObject({ intent: 'answer', check });
  });
  it('still explains when the child asks something after a plain explanation', () => {
    expect(plan(store, 'three quarters', said('We learned about equal parts today.'), entry.lesson.conceptId)?.intent).toBe('explain');
  });
});

describe('a child who does not know', () => {
  it.each(["I don't know", 'dont know', 'I have no idea', 'Not sure', 'idk', 'මම දන්නෙ නෑ', 'අදහසක් නෑ', 'தெரியாது', 'எனக்கு தெரியல'])(
    '%s gets a hint, so the model is never shown the answer',
    (words) => {
      expect(plan(store, words, said(check.question.en), entry.lesson.conceptId)).toMatchObject({ intent: 'hint', check });
    },
  );
});

describe('own model', () => {
  it('answers only in the languages switched on, English by default, without thinking first', async () => {
    const engine = (extra = {}) => enginesFrom(loadConfig({ TUTOR_ENGINES: 'own', OWN_MODEL_URL: 'http://127.0.0.1:1/v1', ...extra }))[0];
    expect((['en', 'si', 'ta'] as const).map((l) => engine().speaks(l))).toEqual([true, false, false]);
    expect((['en', 'si', 'ta'] as const).map((l) => engine({ OWN_MODEL_LOCALES: 'en, ta' }).speaks(l))).toEqual([true, false, true]);
    expect(engine({ OWN_MODEL_LOCALES: 'fr' })).toBeUndefined();
    const up = await fakeUpstream();
    try {
      await enginesFrom(loadConfig({ TUTOR_ENGINES: 'own', OWN_MODEL_URL: up.url }))[0].ask([{ role: 'user', content: 'x' }], { maxTokens: 5, timeoutMs: 2000 }).catch(() => undefined);
      expect(JSON.parse(up.seen[0].body)).toMatchObject({ reasoning_effort: 'none' });
    } finally {
      await up.close();
    }
  });
});

describe('hint check', () => {
  it('lets a hint use the word "answer", and still stops the answer itself', () => {
    const c = { ...check, question: { ...check.question, en: 'Which animal lays eggs?' }, hint: { ...check.hint, en: 'Think of wings.' }, answer: { ...check.answer, en: 'The answer is the hen.' } };
    expect(givesAway('Think about wings before you choose your answer.', c, 'en')).toBe(false);
    expect(givesAway('It is the hen!', c, 'en')).toBe(true);
  });
});
