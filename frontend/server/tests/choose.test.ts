// @vitest-environment node
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { lessonAnswer } from '../lessonAnswer.ts';
import { loadLessons } from '../lessons.ts';

const store = loadLessons(path.resolve(import.meta.dirname, '../..'));
const teach = (question: string, locale: 'en' | 'si' | 'ta' = 'en') => {
  const entry = store.find(question)!.entry;
  return lessonAnswer({ entry, intent: 'explain', check: null, question, history: [], locale });
};

describe('choosing the right lesson and part', () => {
  it('teaches adding when asked how to add fractions', () => {
    expect(teach('how do i add fractions')).toMatch(/^Adding is easy/);
  });
  it('finds a grammar topic made only of small words', () => {
    expect(store.find('when do i use was and were')?.entry.lesson.conceptId).toBe('en6-was-it-yesterday');
    expect(store.find('was were')?.entry.lesson.conceptId).toBe('en6-was-it-yesterday');
  });
  it('still finds nothing for small talk', () => {
    for (const q of ['who won the cricket world cup', 'what is it', 'can you help me']) expect(store.find(q)).toBeNull();
  });
});
