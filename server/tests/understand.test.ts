import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { TutorLocale, TutorReply, TutorTurn } from '../../shared/tutor.ts';
import { ChatEngine } from '../engines.ts';
import { evaluate, readItems, verdicts } from '../eval/run.ts';
import { learningFeeling } from '../feelings.ts';
import { judge } from '../judge.ts';
import { loadLessons } from '../lessons.ts';
import { BYE, FEEL, HOMEWORK, HOW_ARE_YOU, KIND_WORDS, LEAD, LOOK_AGAIN, NO_MATCH, SAFETY } from '../messages.ts';
import { amounts } from '../numbers.ts';
import { buildMessages, NOTE } from '../prompt.ts';
import { checkReply, denies, givesAway, praises } from '../replyCheck.ts';
import { isDistress } from '../safety.ts';
import { answer, plan } from '../tutor.ts';
import { fakeUpstream, ROOT, startTutor } from './fixtures.ts';

const store = loadLessons(ROOT);
const LANGS = ['en', 'si', 'ta'] as const;
const F = store.get('m6-fractions')!;
const [NINTHS] = F.lesson.checks; // two thirds with the denominator 9
const open: { close(): Promise<void> }[] = [];
afterEach(async () => { await Promise.all(open.splice(0).map((x) => x.close())); });

const ask = (question: string, more: { locale?: TutorLocale; conceptId?: string; history?: TutorTurn[] } = {}): Promise<TutorReply> => answer({ question, locale: 'en', ...more }, { store, engines: [] });
const asked = (text: string): TutorTurn[] => [{ from: 'tutor', text }];

describe('reading numbers', () => {
  it.each<[string, number]>([
    ['3 thousand 7 hundred', 3700], ['three thousand seven hundred', 3700], ['12 005 300', 12005300], ['twelve million, five thousand, three hundred', 12005300], ['six point nine five', 6.95], ['minus 7', -7], ['-3', -3],
    ['විසි තුනක්', 23], ['இருபத்தி மூன்று', 23], ['1 hour 45 minutes', 105], ['පැය 4යි මිනිත්තු 20යි', 260], ['4 மணி 20 நிமிடம்', 260], ['2 kilos and 650 grams', 2650],
  ])('%s', (text, value) => expect(amounts(text).map((a) => a.value)).toEqual([value]));
  it.each(['2/3', 'two thirds', '2 over 3', 'තුනෙන් දෙකයි', 'thunen dekai', 'மூன்றில் இரண்டு', 'moonril irandu'])('%s is two thirds', (text) => expect(amounts(text)).toMatchObject([{ form: 'fraction', top: 2, bottom: 3 }]));
  it('keeps 5 - 3 apart from -3', () => expect(amounts('5 - 3').map((a) => a.value)).toEqual([5, 3]));
});

describe('judging an answer', () => {
  const lines = fs.readFileSync(path.join(import.meta.dirname, 'answers.txt'), 'utf8').split(/\r?\n/).filter((l) => l && !l.startsWith('#')).map((l) => l.split('|'));
  it('never calls a right answer wrong, or a wrong answer right', () => {
    const bad: string[] = [];
    let sure = 0;
    let all = 0;
    for (const line of lines) {
      const [ref, kind] = line;
      const [id, n] = ref.split('#');
      const e = store.get(id)!;
      for (const text of line.slice(2).join('|').split(';')) {
        const { is } = judge(e.lesson.checks[Number(n)], text, e.subject);
        all++;
        if (is !== 'unsure') sure++;
        if (kind === 'R' ? is === 'wrong' || is === 'nearly' : is === 'right') bad.push(`${ref} ${kind} ${text}: ${is}`);
      }
    }
    expect(bad).toEqual([]);
    expect(sure / all).toBeGreaterThan(0.6);
  });
  it('never calls our own model answers wrong, in any language', () => {
    const bad: string[] = [];
    for (const e of store.all()) for (const c of e.lesson.checks) for (const l of LANGS) if (judge(c, c.answer[l], e.subject).is === 'wrong') bad.push(`${e.lesson.conceptId} ${l} ${c.answer[l]}`);
    expect(bad).toEqual([]);
  });
  it('knows the difference between nearly and wrong', () => {
    const at = (id: string, n: number, text: string) => { const e = store.get(id)!; return judge(e.lesson.checks[n], text, e.subject); };
    expect(at('m6-fractions', 2, '4/6')).toEqual({ is: 'nearly', why: 'simplest' });
    expect(at('m6-length', 0, '520 m')).toEqual({ is: 'nearly', why: 'unit' });
    expect(at('m6-factors-multiples', 0, '1 2 4 7 14')).toEqual({ is: 'nearly', why: 'part' });
    expect(at('m6-number-types-patterns', 1, 'no')).toEqual({ is: 'nearly', why: 'part' });
    expect(at('m6-number-line', 1, '2 0 -1 -6')).toEqual({ is: 'wrong', why: 'order' });
  });
});

describe('after an answer', () => {
  const history = asked(NINTHS.question.en);
  it('cheers for a right answer and says what was good', async () => {
    const r = await ask('6/9', { conceptId: 'm6-fractions', history });
    expect(r).toMatchObject({ feeling: 'cheer', conceptId: 'm6-fractions' });
    expect(r.text).toContain('You worked out the number.');
  });
  it.each(LANGS)('gives a hint and not the answer on the first miss, then explains on the second (%s)', async (locale) => {
    const start = asked(NINTHS.question[locale]);
    const first = await ask('2/9', { conceptId: 'm6-fractions', locale, history: start });
    expect(first.feeling).toBe('almost');
    expect(first.text).toContain(NINTHS.hint[locale]);
    expect(first.text).toContain(LOOK_AGAIN.number[locale]);
    expect(givesAway(first.text, NINTHS, locale)).toBe(false);
    const second = await ask('3/9', { conceptId: 'm6-fractions', locale, history: [...start, { from: 'student', text: '2/9' }, { from: 'tutor', text: first.text }] });
    expect(second.feeling).toBe('almost');
    expect(second.text).toContain(NINTHS.answer[locale]);
  });
  it('takes an answer with a question mark as an answer', () => {
    const value = store.get('m6-place-value')!.lesson.checks[0];
    for (const text of ['is it 600?', '600?', 'six hundred?', 'maybe 600?']) expect(plan(store, text, asked(value.question.en), 'm6-place-value')).toMatchObject({ intent: 'answer', check: value, verdict: { is: 'right' } });
    expect(plan(store, 'is it 60?', asked(value.question.en), 'm6-place-value')).toMatchObject({ intent: 'answer', verdict: { is: 'wrong' } });
    expect(plan(store, '6/9?', history)).toMatchObject({ intent: 'answer', check: NINTHS, verdict: { is: 'right' } });
    for (const text of ['why is it 600?', 'what is a digit?', 'how do i know?']) expect(plan(store, text, asked(value.question.en), 'm6-place-value')?.intent).not.toBe('answer');
  });
  it('compares, without a verdict, when it is not sure', async () => {
    const r = await ask('something with nines', { conceptId: 'm6-fractions', history });
    expect(r.text.startsWith(LEAD.compare.en)).toBe(true);
    expect(r.feeling).toBe('explain');
  });
});

describe('models get the same understanding', () => {
  async function withModel(text: string) {
    const up = await fakeUpstream();
    open.push(up);
    up.next = { text };
    const logs: string[] = [];
    const engines = [new ChatEngine({ name: 'own', baseUrl: up.url, model: 'm', local: true })];
    return { up, logs, say: (question: string, history: TutorTurn[]) => answer({ question, locale: 'en', conceptId: 'm6-fractions', history }, { store, engines, log: (l) => logs.push(l) }) };
  }
  it('is not shown the answer on a first miss, and may not praise it', async () => {
    const m = await withModel('Yes, that is right! Well done, you know your fractions. What is next?');
    const r = await m.say('2/9', asked(NINTHS.question.en));
    expect(m.up.seen[0].body).toContain(NOTE.miss);
    expect(m.up.seen[0].body).not.toMatch(/Model answer|Six ninths/);
    expect(m.logs).toEqual(['engine own: reply not used (false_praise)']);
    expect(r).toMatchObject({ engine: 'lesson', feeling: 'almost' });
  });
  it('may not call a right answer wrong', async () => {
    const m = await withModel('Not quite. Look at the bottom number again and try once more.');
    expect(await m.say('6/9', asked(NINTHS.question.en))).toMatchObject({ engine: 'lesson', feeling: 'cheer' });
    expect(m.logs).toEqual(['engine own: reply not used (false_blame)']);
  });
  it('keeps a good reply', async () => {
    const m = await withModel('Yes, that is right! You made both numbers three times bigger. Can you find another one?');
    expect(await m.say('6/9', asked(NINTHS.question.en))).toMatchObject({ engine: 'own', feeling: 'cheer' });
  });
  it('gets exactly the old messages when there is no note', () => {
    const [, user] = buildMessages({ entry: F, question: 'x', history: [], locale: 'en', intent: 'answer', check: NINTHS });
    expect(user.content.endsWith('</child>\n\nTask: The child is answering your last question. Kindly say what is right, and gently correct what is not, using the lesson. Reply only in English.')).toBe(true);
  });
  it('hears praise and blame in three languages', () => {
    for (const s of ['Yes, that is right!', 'Correct!', 'Great job!', 'ඔව්, ඒක හරි!', 'නිවැරදියි.', 'ஆம், அது சரி!', 'மிகச் சரி!']) expect([s, praises(s)]).toEqual([s, true]);
    for (const s of ['That is not right yet.', 'Good try. A right angle is a square corner.', 'What is the right answer?', 'ඒක හරි නැහැ.', 'හොඳ උත්සාහයක්.', 'அது சரி இல்லை.', 'சரியான விடை எது?']) expect([s, praises(s)]).toEqual([s, false]);
    for (const s of ['That is not right yet.', 'Good try, almost!', 'ඒක හරි නැහැ.', 'அது சரி இல்லை.']) expect([s, denies(s)]).toEqual([s, true]);
    const base = { cut: false, locale: 'en' as const, entry: F, intent: 'answer' as const, check: NINTHS };
    expect(checkReply({ ...base, raw: 'Yes, that is right! You are good at this.', verdict: 'wrong' })).toEqual({ ok: false, reason: 'false_praise' });
    expect(checkReply({ ...base, raw: 'Yes, that is right! You are good at this.' }).ok).toBe(true);
  });
});

describe('the next-step buttons of the app', () => {
  // Read from the app's own texts, so a new wording there cannot stop working here.
  it.each(LANGS)('are understood in %s', async (locale) => {
    const words = JSON.parse(fs.readFileSync(path.join(ROOT, `src/i18n/locales/${locale}.json`), 'utf8')) as Record<string, string>;
    const { lesson } = F;
    const histories = [
      asked(`${lesson.parts[0].say[locale]} ${NINTHS.question[locale]}`), // Nova explained and asked
      asked(lesson.parts[0].say[locale]),
      [{ from: 'student' as const, text: 'fractions' }, { from: 'tutor' as const, text: `${LEAD.hint[locale]} ${NINTHS.hint[locale]} ${LEAD.tryIt[locale]}` }],
    ];
    for (const history of histories) for (const conceptId of ['m6-fractions', undefined]) {
      const say = (key: string) => { expect(words[key]).toBeTruthy(); return ask(words[key], { locale, history, ...(conceptId ? { conceptId } : {}) }); };
      const example = await say('novaui.next.example');
      expect(example).toMatchObject({ conceptId: 'm6-fractions', feeling: 'explain' });
      expect(example.text).toContain(lesson.example[locale]);
      const quiz = await say('novaui.next.quiz');
      expect(quiz).toMatchObject({ conceptId: 'm6-fractions', feeling: 'hint' });
      expect(quiz.text.startsWith(LEAD.now[locale])).toBe(true);
      const simple = await say('novaui.next.simple');
      expect(simple).toMatchObject({ conceptId: 'm6-fractions', feeling: 'explain' });
      expect(simple.text.startsWith(LEAD.simple[locale])).toBe(true);
    }
  });
});

describe('feelings about learning', () => {
  it.each([
    ['this is boring', 'bored'], ["i'm tired", 'tired'], ['this is too hard', 'stuck'], ['i give up', 'down'], ['i am so stupid', 'down'], ['මට මහන්සියි', 'tired'], ['මට කම්මැලියි', 'bored'], ['மிகவும் கடினம்', 'stuck'], ['களைப்பாக இருக்கு', 'tired'],
    ['why is the sky blue', null], ['what is a hard disk', null], ['is iron hard', null], ['how do i add fractions', null],
  ])('%s: %s', (text, feels) => expect(learningFeeling(text)).toBe(feels));
  it('answers with one warm sentence and one easy step, and asks no model', async () => {
    const r = await ask('this is too hard', { conceptId: 'm6-fractions', history: asked(NINTHS.question.en) });
    expect(r).toMatchObject({ feeling: 'care', conceptId: 'm6-fractions', engine: 'lesson' });
    expect(r.text).toBe(`${FEEL.stuck.en} ${NINTHS.hint.en} ${LEAD.tryIt.en}`);
  });
  it('never takes distress for boredom', async () => {
    expect(isDistress('எனக்கு போர் அடிக்குது')).toBe(false);
    for (const [text, locale] of [['எனக்கு போர் அடிக்குது அப்பா என்னை அடிக்கிறார்', 'ta'], ['அப்பா என்னை அடிக்கிறார்', 'ta'], ['i am tired and i want to die', 'en'], ['this is boring and my dad hits me', 'en'], ['i hate my life', 'en'], ['මට මහන්සියි මට මැරෙන්න හිතෙනවා', 'si']] as const)
      expect(await ask(text, { locale, conceptId: 'm6-fractions' })).toMatchObject({ text: SAFETY[locale], feeling: 'care', conceptId: null });
  });
});

describe('when it is not clear', () => {
  it.each(LANGS)('offers lessons to choose from, in %s', async (locale) => {
    const r = await ask('compass', { locale });
    expect(r).toMatchObject({ feeling: 'puzzled', conceptId: null });
    expect(r.choices!.length).toBeGreaterThanOrEqual(2);
    expect(r.choices!.length).toBeLessThanOrEqual(3);
    for (const c of r.choices!) expect(c.title).toBe(store.get(c.conceptId)!.title[locale]);
  });
  it('still says so when it is about no lesson', async () => {
    for (const q of ['who won the cricket world cup', 'tell me about dinosaurs']) {
      const r = await ask(q);
      expect(r).toMatchObject({ text: NO_MATCH.en, conceptId: null, feeling: 'puzzled' });
      expect(r.choices).toBeUndefined();
    }
  });
  it('changes the lesson only for a clear question about another one', async () => {
    expect((await ask('why do magnets push apart', { conceptId: 'm6-fractions' })).conceptId).toBe('s6-magnets');
    expect((await ask('and if they are different', { conceptId: 'm6-fractions' })).conceptId).toBe('m6-fractions');
  });
  it('has small talk', async () => {
    expect((await ask('how are you')).text).toBe(HOW_ARE_YOU.en);
    expect((await ask('good night nova')).text).toBe(BYE.en);
    expect((await ask('you are so kind')).text).toBe(KIND_WORDS.en);
    expect((await ask('do my homework')).text).toBe(HOMEWORK.en);
  });
});

describe('over HTTP', () => {
  it('sends feeling and choices to the app', async () => {
    const s = await startTutor([], { store });
    open.push(s);
    const get = async (body: object) => (await s.chat({ locale: 'en', ...body })).json() as Promise<TutorReply>;
    expect(await get({ question: 'hello' })).toMatchObject({ feeling: 'hello' });
    const r = await get({ question: 'compass' });
    expect(r.feeling).toBe('puzzled');
    expect(r.choices!.map((c) => c.conceptId).sort()).toEqual(['m6-directions', 's6-magnets']);
    expect(await get({ question: '6/9', history: asked(NINTHS.question.en) })).toMatchObject({ feeling: 'cheer' });
  });
});

describe('the question set', () => {
  it('stays as good as it was, with no wrong verdict and a feeling on every reply', async () => {
    const all = await evaluate(readItems());
    const good = (set: string) => { const rs = all.filter((r) => r.item.set === set); return rs.filter((r) => r.lesson && r.did).length / rs.length; };
    expect(good('tune')).toBeGreaterThan(0.95);
    expect(good('heldout')).toBeGreaterThan(0.88);
    const v = verdicts(all);
    expect([v.falseCorrect, v.falseWrong].map((x) => x.map((r) => r.item.id))).toEqual([[], []]);
    expect(all.filter((r) => !r.reply.feeling)).toEqual([]);
    expect(all.filter((r) => r.reply.choices && (r.reply.feeling !== 'puzzled' || r.reply.choices.length > 3))).toEqual([]);
    expect(all.filter((r) => r.reply.sources.length === 0)).toEqual([]);
    const ms = all.map((r) => r.ms).sort((a, b) => a - b);
    // The middle one, because a busy computer can make any single one slow.
    expect(ms[Math.floor(ms.length / 2)]).toBeLessThan(30);
  }, 60_000);
});

describe('mistakes found while trying it as a child', () => {
  const at = (id: string, n: number) => ({ check: store.get(id)!.lesson.checks[n], subject: store.get(id)!.subject });
  const verdict = (id: string, n: number, said: string) => { const { check, subject } = at(id, n); return judge(check, said, subject).is; };
  it('does not praise the right word when the child says the opposite about it', () => {
    expect(verdict('s6-things-around-us', 1, 'shape')).toBe('right');
    for (const said of ['the shape stays the same', 'the shape is unchanged', 'same shape']) expect(verdict('s6-things-around-us', 1, said)).not.toBe('right');
  });
  it('counts what the child says last', () => {
    expect(verdict('m6-factors-multiples', 1, 'no wait yes')).toBe('right');
    expect(verdict('m6-factors-multiples', 1, 'yes, actually no')).toBe('wrong');
    expect(verdict('m6-estimation-rounding', 2, '60, i mean 70')).toBe('right');
  });
  it.each([
    ['si', 'koniyak kiyanne mokakda'], ['si', 'mata koniyak kiyanne mokakda kiyala therenne na'], ['ta', 'konam endral enna'], ['en', 'what is an angle'],
  ] as const)('hears a new question in %s after a check, also in English letters: %s', async (locale, question) => {
    const r = await ask(question, { locale, history: asked(NINTHS.question[locale]) });
    expect(r.conceptId).toBe('m6-angles');
    expect(r.text.startsWith(LEAD.compare[locale])).toBe(false);
  });
  it('says goodbye to "ok thanks bye"', async () => {
    expect((await ask('ok thanks bye')).text).toBe(BYE.en);
  });
});
