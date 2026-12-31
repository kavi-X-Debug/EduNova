import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Locale } from '@/types';
import { historyOf, stateOfReply, stateOfTutor } from './conversation';
import { afterTutor, editDistance, emptyContext, respond, stem, understand, type BotContext, type BotEnv } from './engine';
import { KNOWLEDGE } from './intents';
import { HELD_OUT, PHRASINGS } from './phrasings';

const env = (over: Partial<BotEnv> = {}): BotEnv => ({ role: 'student', locale: 'en', theme: 'light', pathname: '/student', ...over });
const ask = (q: string, e: Partial<BotEnv> = {}, ctx: BotContext = emptyContext()) => respond(KNOWLEDGE, q, ctx, env(e));
const intentOf = (q: string, e: Partial<BotEnv> = {}) => ask(q, e).reply.intentId;

describe('text helpers', () => {
  it('stems common English endings', () => {
    expect(stem('badges')).toBe('badge');
    expect(stem('quizzes')).toBe('quiz');
    expect(stem('classes')).toBe('class');
    expect(stem('playing')).toBe('play');
    expect(stem('progress')).toBe('progress');
  });
  it('measures edit distance', () => {
    expect(editDistance('badge', 'bagde')).toBe(1);
    expect(editDistance('lesson', 'leson')).toBe(1);
  });
});

describe('understanding questions', () => {
  it.each([
    ['where are my badges?', 'badges'],
    ['How do I get more BADGES', 'badges'],
    ['bagdes', 'badges'],
    ['i want to play a game', 'games'],
    ['where are my lessons', 'lessons'],
    ['how do i change my avatar', 'profile'],
    ['turn on dark mode', 'theme'],
    ['it is too bright', 'theme'],
    ['make the text bigger', 'a11y'],
    ['reduce motion please', 'a11y'],
    ['change language to tamil', 'language'],
    ['i forgot my password', 'password'],
    ['how do i log out', 'signout'],
    ['what is xp', 'xp'],
    ['my test results', 'exams'],
    ['help me with my maths homework', 'schoolwork'],
    ['what can you do', 'about'],
    ['hi, where are my badges?', 'badges'],
    ['the page is not working', 'problem'],
    ['who can see my badges and xp ranking', 'privacy'],
  ])('student: %s -> %s', (q, id) => {
    expect(intentOf(q)).toBe(id);
  });

  it.each([
    ['මගේ ලාංඡන කොහෙද?', 'badges'],
    ['අඳුරු ප්‍රකාරය දාන්න', 'theme'],
    ['ක්‍රීඩා කොහෙද', 'games'],
  ])('Sinhala: %s -> %s', (q, id) => {
    expect(intentOf(q, { locale: 'si' })).toBe(id);
  });

  it.each([
    ['என் பதக்கங்கள் எங்கே?', 'badges'],
    ['இருண்ட பயன்முறையை இயக்கு', 'theme'],
    ['கடவுச்சொல்லை மாற்ற வேண்டும்', 'password'],
  ])('Tamil: %s -> %s', (q, id) => {
    expect(intentOf(q, { locale: 'ta' })).toBe(id);
  });

  it('answers in the person’s language', () => {
    const { reply } = ask('badges', { locale: 'si' });
    expect(reply.text).toContain('ලාංඡන');
  });

  it('answers teachers and admins about their own area', () => {
    expect(intentOf('show my classes', { role: 'teacher', pathname: '/teacher' })).toBe('classes');
    expect(intentOf('which topics are students struggling with', { role: 'teacher' })).toBe('weak-topics');
    expect(intentOf('audit log', { role: 'admin' })).toBe('audit');
    expect(intentOf('list all users', { role: 'admin' })).toBe('users');
    expect(intentOf('curriculum drafts', { role: 'admin' })).toBe('curriculum');
  });

  it('explains when a topic belongs to another area', () => {
    const { reply } = ask('where are the games', { role: 'teacher' });
    expect(reply.text).toMatch(/student area/);
    expect(reply.actions).toHaveLength(0);
  });

  it('asks guests to sign in first', () => {
    const { reply } = ask('show my badges', { role: 'guest', pathname: '/login' });
    expect(reply.text).toMatch(/Sign in first/);
  });
});

describe('conversation', () => {
  it('links to the right page', () => {
    const { reply } = ask('badges');
    expect(reply.actions).toEqual([expect.objectContaining({ kind: 'link', to: '/student/badges' })]);
  });

  it('links to the right profile for each role', () => {
    expect(ask('profile', { role: 'admin' }).reply.actions[0]).toMatchObject({ kind: 'link', to: '/admin/profile' });
  });

  it('carries out an offer when the person says yes', () => {
    const first = ask('dark mode');
    expect(first.reply.actions).toEqual([expect.objectContaining({ kind: 'theme', value: 'dark' })]);
    const second = ask('yes please', {}, first.ctx);
    expect(second.reply.perform).toMatchObject({ kind: 'theme', value: 'dark' });
  });

  it('does not offer to switch to the theme already on', () => {
    const { reply } = ask('dark mode', { theme: 'dark' });
    expect(reply.actions).toEqual([expect.objectContaining({ kind: 'theme', value: 'light' })]);
  });

  it('takes "no" gracefully', () => {
    const first = ask('dark mode');
    const second = ask('no', {}, first.ctx);
    expect(second.reply.perform).toBeUndefined();
    expect(second.reply.text).toMatch(/Okay/);
  });

  it('expands on the last topic for "tell me more"', () => {
    const first = ask('badges');
    const second = ask('tell me more', {}, first.ctx);
    expect(second.reply.intentId).toBe('badges');
    expect(second.reply.text).toMatch(/just for you/);
  });

  it('explains the page the person is on', () => {
    expect(ask('what is this page', { pathname: '/student/quests' }).reply.intentId).toBe('quests');
    expect(ask('what can i do here', { role: 'admin', pathname: '/admin/audit' }).reply.intentId).toBe('audit');
  });

  it('offers a second topic asked in the same message', () => {
    const { reply } = ask('where are badges and how do I turn on dark mode');
    expect([reply.intentId, reply.chips[0]].sort()).toEqual(['badges', 'theme']);
    expect(reply.text).toMatch(/You also asked about/);
  });

  it('suggests topics when it does not understand, then points to a person', () => {
    const first = ask('qwerty zxcv');
    expect(first.reply.intentId).toBeUndefined();
    expect(first.reply.chips.length).toBeGreaterThan(0);
    const second = ask('asdf ghjk', {}, first.ctx);
    expect(second.reply.text).toMatch(/teacher/);
  });

  it('greets by name', () => {
    expect(ask('hello', { name: 'Kumari' }).reply.text).toMatch(/^Hi Kumari!/);
  });
});

/** The topic that answers a student, or 'tutor' when the question goes to the tutor. */
const answersWith = (q: string, locale: Locale = 'en', ctx: BotContext = emptyContext()) => {
  const own = understand(KNOWLEDGE, q, ctx, env({ locale }));
  return own ? (own.reply.intentId ?? 'none') : 'tutor';
};

describe('what children really type', () => {
  it.each([...PHRASINGS, ...HELD_OUT])('%s: %s -> %s', (locale, text, want) => {
    expect(answersWith(text, locale)).toBe(want);
  });

  it('sends nearly every question of the lessons to the tutor', () => {
    const wrong: string[] = [];
    let all = 0;
    for (const subject of ['english', 'ict', 'maths', 'science', 'sinhala']) {
      const lessons = JSON.parse(readFileSync(`lessons/grade6/${subject}.json`, 'utf8')) as { checks: { question: Record<Locale, string> }[] }[];
      for (const { checks } of lessons)
        for (const { question } of checks)
          for (const locale of ['en', 'si', 'ta'] as const) {
            all++;
            if (answersWith(question[locale], locale) !== 'tutor') wrong.push(question[locale]);
          }
    }
    expect(all).toBeGreaterThan(300);
    expect(wrong.length / all, wrong.slice(0, 10).join('\n')).toBeLessThan(0.05);
  }, 60_000);

  it('does not mix up words that only look alike', () => {
    expect(answersWith('answer this question')).not.toBe('quests');
    expect(answersWith('why are there clouds')).toBe('tutor');
  });

  it('keeps talking to the tutor after a lesson answer, but still helps with the site', () => {
    expect(answersWith('tell me more', 'en', afterTutor())).toBe('tutor');
    expect(answersWith('where are my badges', 'en', afterTutor())).toBe('badges');
  });

  it('never sends a guest, a teacher or an admin to the tutor', () => {
    for (const role of ['guest', 'teacher', 'admin'] as const) expect(understand(KNOWLEDGE, 'what is photosynthesis', emptyContext(), env({ role }))).not.toBeNull();
  });
});

describe('conversation', () => {
  const tutor = (feeling?: 'care' | 'explain') => ({ id: 't', from: 'tutor' as const, text: 'x', sources: [], feeling });
  it('tells the tutor only about the lesson talk, never about a child in trouble', () => {
    const turns = historyOf([
      { from: 'bot', text: 'Hi' },
      { from: 'user', text: 'where are my badges' },
      { from: 'bot', text: 'Under Play' },
      { from: 'user', text: 'someone hurts me' },
      { from: 'bot', text: '1929', tutor: tutor('care') },
      { from: 'user', text: 'what is a magnet' },
      { from: 'bot', text: 'It pulls iron', tutor: tutor('explain') },
    ]);
    expect(turns).toEqual([{ from: 'student', text: 'what is a magnet' }, { from: 'tutor', text: 'It pulls iron' }]);
  });
  it('gives Nova a face for each reply', () => {
    expect(stateOfTutor('care')).toBe('care');
    expect(stateOfTutor(undefined)).toBe('idle');
    expect(stateOfReply(ask('hello').reply)).toBe('wave');
    expect(stateOfReply(ask('qwerty zxcv').reply)).toBe('puzzled');
  });
});
