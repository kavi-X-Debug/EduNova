import fs from 'node:fs';
import path from 'node:path';
import type { L3, Lesson, SpokenLesson, TutorLocale } from '../shared/tutor.ts';
import { isStop, similar, tokens, topicWords } from './text.ts';
import { asHeard, isChatter, isEveryday, isRoman, meant, misspelt, sameSkeleton, skeleton, sound, subjectNamed, typedSinhala, typedTamil } from './words.ts';

export const LOCALES: readonly TutorLocale[] = ['en', 'si', 'ta'];
export const SUBJECTS = ['maths', 'science', 'sinhala', 'english', 'ict'] as const;
export type Subject = (typeof SUBJECTS)[number];
export interface Source { title: string; ref: string }
interface Concept { id: string; title_en: string; unit: string; textbookRef: string }
export interface Entry { subject: Subject; lesson: Lesson; title: L3; source: Record<TutorLocale, Source> }

// ---- Reading files ----
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max && !/<[a-z/]/i.test(v);
const isL3 = (v: unknown, max: number): v is L3 => isRecord(v) && LOCALES.every((l) => isText(v[l], max));

export function isLesson(v: unknown): v is Lesson {
  if (!isRecord(v) || typeof v.conceptId !== 'string' || !isL3(v.goal, 250) || !isL3(v.example, 700) || !isL3(v.mistake, 400)) return false;
  const { parts, checks, keywords } = v;
  return (
    Array.isArray(parts) && parts.length >= 3 && parts.length <= 6 &&
    parts.every((p) => isRecord(p) && isL3(p.say, 420) && (p.show === undefined || (typeof p.show === 'string' && p.show.length <= 120))) &&
    Array.isArray(checks) && checks.length >= 2 && checks.length <= 3 &&
    checks.every((c) => isRecord(c) && isL3(c.question, 350) && isL3(c.answer, 350) && isL3(c.hint, 350)) &&
    isRecord(keywords) && LOCALES.every((l) => { const k = keywords[l]; return Array.isArray(k) && k.length > 0 && k.length <= 15 && k.every((w) => isText(w, 80)); })
  );
}

const readJson = (file: string): unknown => JSON.parse(fs.readFileSync(file, 'utf8'));

// ---- Where an answer comes from, in the child's language (same wording as the app) ----
const BOOK: Record<string, L3> = {
  maths1: { en: 'Mathematics Grade 6 Part I', si: 'ගණිතය 6 ශ්‍රේණිය I කොටස', ta: 'கணிதம் தரம் 6 பகுதி I' },
  maths2: { en: 'Mathematics Grade 6 Part II', si: 'ගණිතය 6 ශ්‍රේණිය II කොටස', ta: 'கணிதம் தரம் 6 பகுதி II' },
  science: { en: 'Science Grade 6', si: 'විද්‍යාව 6 ශ්‍රේණිය', ta: 'அறிவியல் தரம் 6' },
  sinhala: { en: 'Sinhala Language and Literature Grade 6', si: 'සිංහල භාෂාව හා සාහිත්‍යය 6 ශ්‍රේණිය', ta: 'சிங்கள மொழியும் இலக்கியமும் தரம் 6' },
  english: { en: "English Pupil's Book Grade 6", si: 'ඉංග්‍රීසි ශිෂ්‍ය පොත 6 ශ්‍රේණිය', ta: 'ஆங்கில மாணவர் புத்தகம் தரம் 6' },
  ict: { en: 'ICT Grade 6 Reading Book', si: 'තොරතුරු හා සන්නිවේදන තාක්ෂණය 6 ශ්‍රේණිය කියවීම් පොත', ta: 'தகவல் தொடர்புத் தொழில்நுட்பம் தரம் 6 வாசிப்பு நூல்' },
};
const REF_WORDS: [RegExp, { si: string; ta: string }][] = [
  [/Pupil's Book/g, { si: 'ශිෂ්‍ය පොත', ta: 'மாணவர் புத்தகம்' }],
  [/Reading Book/g, { si: 'කියවීම් පොත', ta: 'வாசிப்பு நூல்' }],
  [/Workbook Activities/g, { si: 'වැඩපොත් ක්‍රියාකාරකම්', ta: 'வேலைப்புத்தக செயற்பாடுகள்' }],
  [/Workbook Activity/g, { si: 'වැඩපොත් ක්‍රියාකාරකම', ta: 'வேலைப்புத்தக செயற்பாடு' }],
  [/\bpp?\./g, { si: 'පිටු', ta: 'பக்.' }],
];
type Words = Record<TutorLocale, Record<string, unknown>>;

function sourceFor(subject: Subject, c: Concept, title: L3, words: Words, loc: TutorLocale): Source {
  const book = subject === 'maths' ? (/^Part 2/.test(c.textbookRef) ? 'maths2' : 'maths1') : subject;
  const key = `unit.${c.unit.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
  const known = words[loc][key];
  // Sinhala reading passages have no translated unit name: the printed title in Sinhala, our own title elsewhere.
  const number = /^\d+\.\s*/.exec(c.unit)?.[0] ?? '';
  const unit = typeof known === 'string' ? known
    : loc === 'si' && /[\u0D80-\u0DFF]/.test(c.unit) ? c.unit.replace(/\s*\([^)]*[A-Za-z][^)]*\)/g, '')
    : loc === 'en' && !/[\u0D80-\u0DFF]/.test(c.unit) ? c.unit : `${number}${title[loc]}`;
  let ref = c.textbookRef.replace(/^Part \d,\s*/, '');
  if (loc !== 'en') for (const [re, to] of REF_WORDS) ref = ref.replace(re, to[loc]);
  return { title: `${BOOK[book][loc]}, ${unit}`, ref };
}

// ---- Finding a lesson ----
const KEYWORD = 5, TITLE = 3, TEXT = 1;
/** A word that says this much about a lesson is a keyword, part of one, or in the title. */
const STRONG = TITLE * 0.6;
/** Two or more topic words with a lower score than this have nothing to do with the lesson. Measured with 90 lessons: scores are lower when there are fewer. */
const FAINT = 7.4;
/** "was and were" must find the keyword "was were", which is made only of words that are skipped elsewhere. */
const JOINING = new Set(tokens('and or සහ හා හෝ மற்றும் அல்லது'));
const phrase = (s: string): string => ` ${tokens(s).filter((t) => !JOINING.has(t)).join(' ')} `;
export interface Match { entry: Entry; score: number }
interface Term { word: string; at: Map<string, number>; /** Keyword or title word. */ strong: boolean; sound: string; skeleton: string }
/** What a message is about. `words` are the lesson words it was understood as, for choosing the part to tell. */
export interface Look { ranked: { entry: Entry; score: number; strong: boolean }[]; words: string[]; /** Topic words the child used, and how many of them no lesson knows. */ said: number; unknown: number; guessed: boolean }

const isLatin = (w: string) => /^[a-z]/.test(w);

export class LessonStore {
  readonly problems: string[] = [];
  private readonly byId = new Map<string, Entry>();
  /** First letter -> words, each with lesson id -> weight. One index for all three languages, so any of them can be typed. */
  private readonly index = new Map<string, Map<string, Term>>();
  private readonly strongLatin: Term[] = [];
  private readonly strongOther: Term[] = [];
  private readonly phrases: { text: string; id: string }[] = [];

  constructor(entries: Entry[], problems: string[] = []) {
    this.problems.push(...problems);
    for (const e of entries) {
      const id = e.lesson.conceptId;
      this.byId.set(id, e);
      const add = (text: string, weight: number) => {
        for (const t of topicWords(text)) {
          const group = this.index.get(t[0]) ?? new Map<string, Term>();
          this.index.set(t[0], group);
          const term = group.get(t) ?? { word: t, at: new Map<string, number>(), strong: false, sound: '', skeleton: '' };
          group.set(t, term);
          term.at.set(id, Math.max(term.at.get(id) ?? 0, weight));
          term.strong ||= weight > TEXT;
        }
      };
      for (const l of LOCALES) {
        for (const k of e.lesson.keywords[l]) {
          const words = tokens(k);
          // One word of a longer keyword ("living" in "living things") says less than the whole.
          add(k, words.length > 1 ? 3.5 : KEYWORD);
          if (words.length > 1) this.phrases.push({ text: phrase(k), id });
        }
        add(e.title[l], TITLE);
        for (const t of [e.lesson.goal, ...e.lesson.parts.map((p) => p.say), e.lesson.example, ...e.lesson.checks.map((c) => c.question)]) add(t[l], TEXT);
      }
    }
    for (const group of this.index.values()) for (const t of group.values()) {
      if (!t.strong) continue;
      if (isLatin(t.word)) { t.sound = sound(t.word); this.strongLatin.push(t); } else { t.skeleton = skeleton(t.word); this.strongOther.push(t); }
    }
  }

  get size(): number { return this.byId.size; }
  all(): Entry[] { return [...this.byId.values()]; }
  get(id: string): Entry | undefined { return this.byId.get(id); }

  /** The lesson words one typed word may stand for, each with how sure that is. */
  private termsFor(w: string, roman: boolean): { term: Term; sure: number }[] {
    const out: { term: Term; sure: number }[] = [];
    let best = 0;
    for (const term of this.index.get(w[0])?.values() ?? []) {
      const s = similar(w, term.word);
      if (s > 0) { out.push({ term, sure: s }); best = Math.max(best, term.strong || s === 1 ? s : s / 2); }
    }
    if (!isLatin(w) || best >= 0.85 || w.length < 3) {
      // A slip in Sinhala or Tamil spelling, such as න for ණ, sounds the same.
      if (out.length > 0 || isLatin(w) || w.length < 3) return out;
      const typed = skeleton(w);
      for (const term of this.strongOther) { const s = sameSkeleton(typed, term.skeleton); if (s >= 0.7) out.push({ term, sure: s * 0.85 }); }
      return out;
    }
    if (roman || out.length === 0) {
      const [si, ta] = [typedSinhala(w), typedTamil(w)];
      for (const term of this.strongOther) {
        const s = sameSkeleton(/[\u0D80-\u0DFF]/.test(term.word) ? si : ta, term.skeleton);
        if (s > 0) out.push({ term, sure: s * (roman ? 1 : 0.8) });
      }
      if (roman && out.some((o) => o.sure >= 0.7 && !isLatin(o.term.word))) return out.filter((o) => !isLatin(o.term.word));
    }
    if (!isEveryday(w)) {
      const typed = sound(w);
      const near = this.strongLatin.map((term) => ({ term, sure: misspelt(w, term.word, term.sound, typed) })).filter((o) => o.sure > 0);
      const top = Math.max(0, ...near.map((o) => o.sure));
      out.push(...near.filter((o) => o.sure === top));
    }
    return out;
  }

  /** Every lesson these words could be about, best first. */
  look(text: string): Look {
    const heard = asHeard(text);
    const raw = tokens(heard);
    const roman = raw.some(isRoman) && raw.every((t) => isLatin(t) || /^\p{N}/u.test(t));
    const said = topicWords(heard).filter((w) => !isChatter(w)).slice(0, 40);
    // "sir kit", "desi mals": one word that was heard as two.
    const joined = raw.slice(0, 40).flatMap((t, i) => { const next = raw[i + 1]; return next && isLatin(t) && isLatin(next) && t.length + next.length >= 6 && !isRoman(t) && !isRoman(next) && !isStop(t) && !isStop(next) ? [t + next] : []; });
    const means = meant(heard);
    const extra = means.filter((w) => !said.includes(w));
    const all = phrase(`${heard} ${means.join(' ')}`);
    const score = new Map<string, number>();
    const strong = new Set<string>();
    const hits = new Map<string, number>();
    const words = new Set<string>();
    let unknown = 0;
    let guessed = false;
    const count = (terms: { term: Term; sure: number }[], worth: number): boolean => {
      const best = new Map<string, number>();
      for (const { term, sure } of terms) {
        for (const [id, weight] of term.at) best.set(id, Math.max(best.get(id) ?? 0, weight * sure));
        if (sure >= 0.6) words.add(term.word);
      }
      if (best.size === 0) return false;
      const rarity = Math.log(1 + this.byId.size / best.size);
      for (const [id, weight] of best) {
        score.set(id, (score.get(id) ?? 0) + weight * rarity * worth);
        hits.set(id, (hits.get(id) ?? 0) + 1);
        if (weight >= STRONG) strong.add(id);
      }
      return true;
    };
    for (const w of said) {
      const terms = this.termsFor(w, roman);
      if (!count(terms, 1)) unknown++;
      else if (!terms.some((t) => t.sure >= 0.85)) guessed = true;
    }
    for (const w of extra) count(this.termsFor(w, false).filter((t) => t.sure >= 0.85), 0.9);
    for (const w of joined) {
      const typed = sound(w);
      const near = this.strongLatin.map((term) => ({ term, sure: term.word === w ? 1 : term.word.length >= 6 ? misspelt(w, term.word, term.sound, typed) : 0 })).filter((o) => o.sure >= 0.7);
      if (near.length && count(near, 1)) unknown = Math.max(0, unknown - 2);
    }
    for (const p of this.phrases) {
      if (!all.includes(p.text)) continue;
      score.set(p.id, (score.get(p.id) ?? 0) + 12);
      strong.add(p.id);
    }
    const subject = subjectNamed(heard);
    const ranked = [...score].map(([id, s]) => {
      const entry = this.byId.get(id)!;
      // Without a keyword or title word, most of the question must be in the lesson text.
      const n = hits.get(id) ?? 0;
      return { entry, score: subject === entry.subject ? s * 1.5 + 4 : s, strong: strong.has(id) || (n >= 3 && n >= said.length * 0.6) };
    }).sort((a, b) => b.score - a.score);
    // "Who won the match last night": everyday words that a lesson happens to use too. Or hardly anything fits at all.
    const nothing = (said.length >= 3 && said.every(isEveryday)) || (said.length >= 2 && (ranked[0]?.score ?? 0) < FAINT * Math.log(1 + this.byId.size) / Math.log(1 + 90));
    if (nothing) for (const x of ranked) x.strong = false;
    return { ranked, words: [...new Set([...said, ...words])], said: said.length, unknown, guessed };
  }

  /** The best lesson for these words, or null when nothing is a clear enough match. */
  find(text: string): Match | null {
    const { ranked } = this.look(text);
    const top = ranked.find((r) => r.strong);
    return top ? { entry: top.entry, score: top.score } : null;
  }

  spoken(id: string, l: TutorLocale): SpokenLesson | null {
    const e = this.byId.get(id);
    if (!e) return null;
    const { lesson } = e;
    return {
      conceptId: id, locale: l, title: e.title[l], goal: lesson.goal[l],
      parts: lesson.parts.map((p) => (p.show ? { say: p.say[l], show: p.show } : { say: p.say[l] })),
      example: lesson.example[l],
      checks: lesson.checks.map((c) => ({ question: c.question[l], answer: c.answer[l], hint: c.hint[l] })),
      mistake: lesson.mistake[l], source: e.source[l],
    };
  }
}

/** True when the words of the question appear somewhere in this lesson. */
export function touches(e: Entry, question: string, words = topicWords(question)): boolean {
  if (words.length === 0) return true;
  const own = LOCALES.flatMap((l) => topicWords([e.title[l], ...e.lesson.keywords[l], e.lesson.goal[l], ...e.lesson.parts.map((p) => p.say[l]), e.lesson.example[l]].join(' ')));
  return words.some((w) => own.some((t) => similar(w, t) > 0));
}

/** Loads what is there. A missing file or a broken lesson is reported and skipped, never fatal. */
export function loadLessons(root: string, lessonDir = path.join(root, 'lessons/grade6')): LessonStore {
  const problems: string[] = [];
  const words = Object.fromEntries(LOCALES.map((l) => {
    const json = readJson(path.join(root, `src/i18n/locales/${l}.json`));
    return [l, isRecord(json) ? json : {}];
  })) as Words;
  const entries: Entry[] = [];
  for (const subject of SUBJECTS) {
    const file = path.join(lessonDir, `${subject}.json`);
    if (!fs.existsSync(file)) { problems.push(`${subject}: no lessons yet`); continue; }
    let list: unknown;
    let concepts: Concept[];
    try {
      list = readJson(file);
      concepts = (readJson(path.join(root, `curriculum/grade6/${subject}/path.json`)) as { concepts: Concept[] }).concepts;
    } catch { problems.push(`${subject}: file cannot be read`); continue; }
    if (!Array.isArray(list)) { problems.push(`${subject}: not a list`); continue; }
    const seen = new Set<string>();
    list.forEach((lesson: unknown, i) => {
      const c = isLesson(lesson) ? concepts.find((x) => x.id === lesson.conceptId) : undefined;
      if (!isLesson(lesson)) problems.push(`${subject}: lesson ${i + 1} is not valid, skipped`);
      else if (!c || seen.has(lesson.conceptId)) problems.push(`${subject}: lesson ${i + 1} is ${c ? 'a repeat' : 'not in the curriculum'}, skipped`);
      else {
        seen.add(c.id);
        const title = Object.fromEntries(LOCALES.map((l) => { const t = words[l][`concept.${c.id}`]; return [l, typeof t === 'string' ? t : c.title_en]; })) as L3;
        const source = Object.fromEntries(LOCALES.map((l) => [l, sourceFor(subject, c, title, words, l)])) as Record<TutorLocale, Source>;
        entries.push({ subject, lesson, title, source });
      }
    });
  }
  return new LessonStore(entries, problems);
}
