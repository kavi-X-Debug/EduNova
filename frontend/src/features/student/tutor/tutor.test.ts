import { describe, expect, it } from 'vitest';
import type { LearningPathStep, TutorMessage } from '@/types';
import { turnsOf, withoutLastQuestion } from './chatHistory';
import { lessonSteps, moreHelp, showSize } from './lessonFlow';
import { hasNextSteps } from './nextSteps';
import { novaStateOf } from './novaState';
import { pagesOf } from './pagesOf';
import { subjectOfConcept, subjectTint } from './tints';
import { currentTopics } from './topics';

const msg = (from: TutorMessage['from'], text: string, offline?: boolean): TutorMessage => ({ id: text, from, text, sources: [], offline });
const step = (conceptId: string, status: LearningPathStep['status']): LearningPathStep => ({ id: `${conceptId}-${status}`, conceptId, status, kind: 'lesson', estimatedMinutes: 5 }) as LearningPathStep;

describe('lesson flow', () => {
  it('teaches in order: goal, parts, example, mistake, checks', () => {
    const steps = lessonSteps({
      conceptId: 'c', locale: 'en', title: 't', goal: 'g', parts: [{ say: 'p1', show: '1/2' }, { say: 'p2' }],
      example: 'e', mistake: 'm', checks: [{ question: 'q', answer: 'a', hint: 'h' }], source: { title: 's', ref: 'r' },
    });
    expect(steps.map((s) => `${s.kind}:${s.say}`)).toEqual(['goal:g', 'part:p1', 'part:p2', 'example:e', 'mistake:m', 'check:q']);
    expect(steps[1]).toMatchObject({ show: '1/2' });
    expect(steps[5]).toMatchObject({ hint: 'h', answer: 'a' });
  });
  it('gives the hint before the answer', () => {
    expect(moreHelp('none')).toBe('hint');
    expect(moreHelp(moreHelp('none'))).toBe('answer');
  });
  it('makes a sum big and a sentence or a very long word small enough for a phone', () => {
    expect(showSize('3/4')).toBe('word');
    expect(showSize('2 + 3 = 5 mangoes')).toBe('line');
    expect(showSize('පාරාන්ධපාරාන්ධපාරාන්ධ ද්‍රව්‍ය')).toBe('long');
    expect(showSize('My favourite sport is netball. | I like it because it is fast.')).toBe('long');
  });
});

describe('what the tutor is told about earlier messages', () => {
  it('starts with the question of the check and leaves demo answers out', () => {
    expect(turnsOf([msg('student', 'two'), msg('tutor', 'demo', true), msg('tutor', 'good')], 'What is 1 + 1?')).toEqual([
      { from: 'tutor', text: 'What is 1 + 1?' },
      { from: 'student', text: 'two' },
      { from: 'tutor', text: 'good' },
    ]);
  });
});

describe('taking back a question that was heard wrongly', () => {
  it('drops the last question and its answer, and keeps the rest', () => {
    const chat = [msg('student', 'a'), msg('tutor', 'b'), msg('student', 'c'), msg('tutor', 'd')];
    expect(withoutLastQuestion(chat).map((m) => m.text)).toEqual(['a', 'b']);
    expect(withoutLastQuestion(chat.slice(0, 3)).map((m) => m.text)).toEqual(['a', 'b']);
    expect(withoutLastQuestion([])).toEqual([]);
  });
});

describe('what Nova is doing', () => {
  it('puts listening before thinking before speaking', () => {
    expect(novaStateOf({ listening: true, thinking: true, speaking: true })).toBe('listening');
    expect(novaStateOf({ thinking: true, speaking: true })).toBe('thinking');
    expect(novaStateOf({ speaking: true, feeling: 'cheer' })).toBe('speaking');
    expect(novaStateOf({ feeling: 'cheer' })).toBe('cheer');
    expect(novaStateOf({})).toBe('idle');
    expect(novaStateOf({ resting: true })).toBe('sleepy');
  });
  it('stays calm after a sad message, also while speaking', () => {
    expect(novaStateOf({ feeling: 'care' })).toBe('care');
    expect(novaStateOf({ feeling: 'care', speaking: true })).toBe('care');
  });
});

describe('next steps after an answer', () => {
  const answer: TutorMessage = { ...msg('tutor', 'A half is...'), conceptId: 'm6-fractions' };
  it('are offered after an answer from a lesson only', () => {
    expect(hasNextSteps(answer)).toBe(true);
    expect(hasNextSteps({ ...answer, feeling: 'cheer' })).toBe(true);
    expect(hasNextSteps({ ...answer, conceptId: undefined })).toBe(false);
    expect(hasNextSteps({ ...answer, offline: true })).toBe(false);
    for (const feeling of ['care', 'hello', 'puzzled'] as const) expect(hasNextSteps({ ...answer, feeling })).toBe(false);
  });
});

describe('the colour of a lesson', () => {
  it('comes from its subject, with a plain one for an unknown lesson', () => {
    expect(['m6-fractions', 's6-magnets', 'si6-nouns', 'en6-verbs', 'ict6-files'].map(subjectOfConcept)).toEqual(['maths', 'science', 'sinhala', 'english', 'ict']);
    expect(subjectTint(subjectOfConcept('other'))).toBe('brand');
  });
});

describe('current topics', () => {
  it('lists each open topic once, started ones first, never a locked or finished one', () => {
    expect(currentTopics([step('a', 'done'), step('b', 'next'), step('c', 'locked'), step('d', 'in_progress'), step('d', 'next')])).toEqual(['d', 'b']);
  });
});

describe('page numbers of a source', () => {
  it('shows pages of a book, but not a helpline number or a library reference', () => {
    expect(pagesOf('Part 1, pp. 112-134')).toBe('112-134');
    expect(pagesOf('1929')).toBeUndefined();
    expect(pagesOf('lib:study-skills-01')).toBeUndefined();
  });
});
