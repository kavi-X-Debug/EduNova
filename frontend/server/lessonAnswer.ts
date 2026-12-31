import type { L3, TutorLocale, TutorTurn } from '../shared/tutor.ts';
import type { Verdict } from './judge.ts';
import { LOCALES, touches, type Entry } from './lessons.ts';
import { FEEL, LEAD, LOOK_AGAIN, PRAISE, type LearningFeeling } from './messages.ts';
import type { Check, Intent } from './prompt.ts';
import { MAX_REPLY } from './replyCheck.ts';
import { fold, similar, topicWords } from './text.ts';

interface Input {
  entry: Entry; intent: Intent; check: Check | null; question: string; history: TutorTurn[]; locale: TutorLocale;
  /** What the child's answer was, when that is sure. */
  verdict?: Verdict;
  /** The child already missed this check once. */
  again?: boolean;
  /** "Say it more simply." */
  simple?: boolean;
  /** The words of the question and the lesson words they stand for. */
  words?: string[];
}

/** Joins the pieces that fit, in order. The first piece always fits: lesson texts are at most 700 characters. */
function join(pieces: (string | undefined)[]): string {
  let out = '';
  for (const p of pieces) {
    if (!p) continue;
    const next = out ? `${out} ${p.trim()}` : p.trim();
    if (next.length <= MAX_REPLY) out = next;
  }
  return out;
}

/** "Yes, that is right! ... No. It has ..." would puzzle a child, so a yes or no in front goes. */
const withoutYesNo = (s: string): string => s.replace(/^(?:yes|no|ඔව්|නැහැ|නැත|නෑ|බැහැ|ஆம்|இல்லை|முடியாது)\. (?=\S)/iu, '');

/** The answer without any AI: the lesson's own words, chosen for what was asked. */
export function lessonAnswer({ entry, intent, check, question, history, locale, verdict, again, simple, words = topicWords(question) }: Input): string {
  const { lesson } = entry;
  const said = history.filter((t) => t.from === 'tutor').map((t) => fold(t.text)).join('\n');
  const isNew = (t: L3) => !said.includes(fold(t[locale]));
  const relevance = (t: L3) => { const own = LOCALES.flatMap((l) => topicWords(t[l])); return words.filter((w) => own.some((o) => similar(w, o) > 0)).length; };

  const nextCheck = lesson.checks.find((c) => c !== check && isNew(c.question)) ?? lesson.checks.find((c) => c !== check) ?? lesson.checks[0];
  const ask = nextCheck.question[locale];
  const next = isNew(nextCheck.question) && nextCheck !== check ? [LEAD.now[locale], ask] : [];

  if (check && verdict && verdict.is !== 'unsure') {
    if (verdict.is === 'right') return join([LEAD.right[locale], (PRAISE[verdict.why] ?? PRAISE.word!)[locale], withoutYesNo(check.answer[locale]), ...next]);
    if (!again) return join([LEAD.almost[locale], LOOK_AGAIN[verdict.why][locale], check.hint[locale], LEAD.tryIt[locale]]);
    return join([LEAD.together[locale], check.answer[locale], ...next]);
  }
  if (intent === 'answer' && check) return join([LEAD.compare[locale], check.answer[locale], ...next]);
  if (intent === 'test') return join([LEAD.now[locale], ask]);
  if (intent === 'hint') {
    const c = check ?? [...lesson.checks].sort((a, b) => relevance(b.question) - relevance(a.question))[0];
    return join([LEAD.hint[locale], c.hint[locale], LEAD.tryIt[locale]]);
  }

  if (simple) {
    // The start of what was just explained, and something to picture it with.
    const lastSaid = fold(history.filter((t) => t.from === 'tutor').at(-1)?.text ?? '');
    const part = lesson.parts.find((p) => LOCALES.some((l) => lastSaid.includes(fold(p.say[l])))) ?? lesson.parts[0];
    return join([LEAD.simple[locale], part.say[locale].split(/(?<=[.!?])\s+/).slice(0, 2).join(' '), lesson.example[locale]]);
  }

  // A word found in only one part ("add") says more about which part is wanted than one found in most ("fraction").
  const typed = topicWords(question);
  const wanted = [...new Set([...typed, ...words])].filter((w, i, all) => !all.slice(0, i).some((x) => similar(w, x) >= 0.85));
  const inPart = (texts: string[]) => { const own = texts.flatMap(topicWords); return new Set(wanted.filter((w) => own.some((o) => similar(w, o) > 0))); };
  const inParts = lesson.parts.map((p) => inPart(LOCALES.map((l) => p.say[l])));
  // The first sentence says what a part is about.
  const inStart = lesson.parts.map((p) => inPart(LOCALES.map((l) => p.say[l].split(/(?<=[.!?])\s/)[0])));
  const worth = (i: number) => [...inParts[i]].reduce((sum, w) => sum + ((typed.includes(w) ? 1 : 0.8) * (inStart[i].has(w) ? 1.6 : 1)) / inParts.filter((s) => s.has(w)).length, 0);
  const ranked = lesson.parts.map((p, i) => ({ i, p, points: worth(i) + (isNew(p.say) ? 0.5 : -5) })).sort((a, b) => b.points - a.points || a.i - b.i);
  const fresh = ranked.filter((r) => isNew(r.p.say));
  if (intent === 'example' || fresh.length === 0) return isNew(lesson.example) || fresh.length === 0
    ? join([LEAD.example[locale], lesson.example[locale], ask])
    : join([fresh[0].p.say[locale], ask]);

  const first = fresh[0];
  const second = lesson.parts[first.i + 1];
  const lead = touches(entry, question, words) ? undefined : LEAD.unsure[locale];
  // Two short parts together, but never so long that a child stops reading.
  const both = second && isNew(second.say) && first.p.say[locale].length + second.say[locale].length <= 420;
  return join([lead, first.p.say[locale], both ? second.say[locale] : undefined, ask]);
}

/** One warm sentence, then one easier step: a hint for the check that is open, or the start of the lesson, or its example. */
export function feelingAnswer({ entry, check, history, locale, feels }: Pick<Input, 'entry' | 'check' | 'history' | 'locale'> & { feels: LearningFeeling }): string {
  const open = FEEL[feels][locale];
  if (check) return join([open, check.hint[locale], LEAD.tryIt[locale]]);
  const said = history.filter((t) => t.from === 'tutor').map((t) => fold(t.text)).join('\n');
  const { parts, example } = entry.lesson;
  const start = parts[0].say[locale];
  return join([open, feels === 'bored' || said.includes(fold(start)) ? example[locale] : start]);
}
