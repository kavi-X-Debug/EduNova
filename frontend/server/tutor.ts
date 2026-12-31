import type { L3, NovaFeeling, TutorLocale, TutorReply, TutorRequest, TutorTurn } from '../shared/tutor.ts';
import { EngineError, type Engine } from './engines.ts';
import { learningFeeling } from './feelings.ts';
import { judge, type Verdict } from './judge.ts';
import { feelingAnswer, lessonAnswer } from './lessonAnswer.ts';
import { LOCALES, type Entry, type LessonStore, type Source } from './lessons.ts';
import {
  BACK_TO_LEARNING, BYE, FEEL, HELLO, HELPLINE, HELPLINE_SOURCE, HOMEWORK, HOW_ARE_YOU, KIND_WORDS, LEAD, LIBRARY_SOURCE,
  NO_MATCH, SAFETY, WELCOME, WHICH_LESSON, WHICH_ONE, WHO_AM_I,
} from './messages.ts';
import { buildMessages, NOTE, type Check, type Intent } from './prompt.ts';
import { checkReply } from './replyCheck.ts';
import { isDistress, isUnsuitable, withoutPersonalData } from './safety.ts';
import { fold, similar, tokens, topicWords } from './text.ts';
import { isChatter } from './words.ts';

export interface TutorDeps {
  store: LessonStore;
  engines: Engine[];
  /** Only fixed words are ever passed in: never the question, the reply or the key. */
  log?: (line: string) => void;
  engineTimeoutMs?: number;
  /** All engines together. The app gives up after 45 seconds. */
  totalTimeoutMs?: number;
}

/** Sinhala and Tamil letters cost a model several tokens each. */
const MAX_TOKENS: Record<TutorLocale, number> = { en: 450, si: 1800, ta: 1800 };

// ---- What does the child want? ----
const re = (p: string) => new RegExp(p.replace(/[\u200C\u200D]/g, '').normalize('NFC'), 'u');
const GREETING = re('^(?:hi+|hello+|hey+|good (?:morning|afternoon|evening)|ayubowan|vanakkam|ආයුබෝවන්|හෙලෝ|හායි|සුබ උදෑසනක්|வணக்கம்|ஹலோ|ஹாய்)(?: (?:nova|there|teacher|නෝවා|நோவா))?$');
const THANKS = re('^(?:(?:ok|okay) )?(?:thanks|thank you|thankyou|sthuthi\\S*|nandri|ස්තුතියි|බොහොම ස්තුතියි|ස්තූතියි|நன்றி|மிக்க நன்றி)(?: (?:so much|very much|nova|නෝවා|நோவா))?$');
const WHO = re("\\b(?:who|what) (?:are|r) (?:you|u)\\b(?! (?:doing|saying))|\\bwhat(?:'s| is) your name\\b|\\bare you (?:a |an )?(?:robot|human|real|person|computer|ai|bot|machine|girl|boy|teacher|alive|my friend)\\b|(?:ඔයා|ඔබ|නෝවා) (?:කවුද|රොබෝ|මිනිසෙක්|පරිගණකයක්ද|ඇත්ත)|ඔයාගේ නම මොකක්ද|(?:நீ|நீங்கள்) (?:யார்|ரோபோ|மனித|கணினியா|ஒரு (?:ரோபோ|மனித|கணினி))|(?:உன்|உங்கள்) பெயர் என்ன");
const HOW = re("^(?:(?:hi|hello|hey) )?(?:(?:nova )?how (?:are|r) (?:you|u)(?: (?:today|doing|nova))*|how(?:'s| is) it going|(?:ඔයාට|ඔබට|නෝවා) කොහොමද|කොහොමද (?:ඔයාට|නෝවා|ඉතින්)|oyata kohomada|kohomada (?:oyata|nova)|(?:(?:நீ|நீங்கள்|நோவா) )?எப்படி (?:இருக்கிற\\S*|இருக்க\\S*|இருக்கீங்க)|eppadi iruk\\w*)$");
const GOODBYE = re('^(?:(?:ok|okay) )?(?:(?:thanks|thank you|sthuthiy?i?|nandri|ස්තුතියි|நன்றி) )?(?:(?:good ?)?bye(?: ?bye)?|good night|see (?:you|u|ya)(?: (?:later|tomorrow|soon))?|gihin ennam|ගිහින් එන්නම්|බායි|සුබ රාත්‍රියක්|(?:நான் )?போய் ?(?:ட்டு )?வர\\S*|இனிய இரவு)(?: (?:nova|නෝවා|நோவா))?$');
const KIND = re("^(?:nova )?(?:you(?:'re| are)|u r|ur|youre) (?:(?:so|very|really|the|a) )*(?:nice|kind|good|great|smart|clever|best|cool|awesome|helpful|funny)(?: (?:teacher|helper|nova|robot))?$|^i (?:love|like) (?:you|u|nova)(?: nova)?$|^(?:ඔයා|නෝවා) (?:හරිම |ගොඩක් |මාර )?(?:හොඳයි|හොඳ|කරුණාවන්තයි|දක්ෂයි)$|^(?:நீ|நீங்கள்|நோவா) (?:மிகவும் |ரொம்ப )?(?:நல்ல\\S*|அருமை\\S*|அன்பா\\S*)$");
const EXAMPLE = re('\\b(?:examples?|show me|for instance|udaharana\\w*|udaharanam|utharanam|uthaaranam|udhaaranam|eduthukattu|exampl|exmaple|exampel)\\b|උදාහරණ|නිදසුන|எடுத்துக்காட்டு|உதாரண');
const HINT = re("\\bstuck\\b|\\bclues?\\b|\\bhelp me$|\\b(?:danne|danna|dannee) (?:na|naha|nehe|ne|nae)\\b|\\btheriya(?:la|thu|dhu|villai|vilai|athu)\\b|\\bingiyak\\b|\\b(?:hints?|clue)\\b|\\b(?:don'?t|do not) (?:really )?know\\b|\\bidk\\b|\\bdunno\\b|\\bno (?:idea|clue)\\b|\\bnot (?:so |very |really )?sure\\b|\\bi(?:'m| am) stuck\\b|ඉඟි|දන්නෙ නෑ|දන්නේ නැහැ|දන්නේ නෑ|දන්නෙ නැ|දන්නැ|දන්නෑ|නොදනි|අදහසක් (?:නෑ|නැහැ)|විශ්වාස (?:නෑ|නැහැ)|குறிப்பு|தெரியாது|தெரியவில்லை|தெரியல|புரியல|உறுதியாக(?:த்)? (?:இல்லை|தெரிய)");
const TEST = re('\\b(?:test|quiz) me\\b|\\bask me (?:a |some |another )?questions?\\b|ප්‍රශ්නයක් අහන්න|මගෙන් (?:ප්‍රශ්න|අහන්න)|(?:என்னிடம்|ஒரு) கேள்வி (?:கேள்|கேளுங்கள்)');
const GRADED = re('\\b(?:quiz|test|exam|homework|assignment|paper) (?:question|answer)s?\\b|\\banswers? (?:to|for|of)\\b|\\b(?:give|tell) me the answers?\\b|\\bquestion (?:no\\.? ?)?\\d+\\b|\\bwhich (?:one |answer |of these )?is correct\\b|පිළිතුර (?:කියන්න|දෙන්න|මොකක්ද)|උත්තරේ? (?:කියන්න|දෙන්න)|විභාග ප්‍රශ්න|(?:விடையை|விடை|பதிலை|பதில்) (?:சொல்|தா|கூறு|என்ன)|வீட்டுப்பாட');
const ASKING = re("\\?|\\b(?:kohom[ae]\\w*|mokak\\w*|mokadd\\w*|mona[wv]a\\w*|kiyala d(?:enna|ennako|eno)|y?eppadi|epadi|(?:endral|endraal|enral|endal|na) enna|enna (?:endral|endraal|enral)|vilakk\\w*|solli ?thaa?\\w*)\\b|\\b(?:why|what|how|when|where|who|which|explain|tell|again|more|another|understand|means?)\\b|ඇයි|කොහොම|මොක|මොන|කුමක්|කවුද|තව|ආයෙත්|තේරෙන්නෙ|පැහැදිලි|ஏன்|எப்படி|என்ன|எது|யார்|மீண்டும்|இன்னும்|விளக்க|புரியவில்லை");
const FOLLOW_UP = re("\\b(?:why|how|again|more|another|example|hint|explain|understand|it|that|this|then)\\b|ඇයි|කොහොම|තව|ආයෙත්|උදාහරණ|ඉඟි|තේරෙන්නෙ|තේරුණේ|පැහැදිලි|ඒක|ஏன்|எப்படி|மீண்டும்|இன்னும்|மேலும்|உதாரண|எடுத்துக்காட்டு|குறிப்பு|விளக்க|புரியவில்லை|அது");

const HOMEWORK_WORD = re('\\bhome ?work\\b|ගෙදර වැඩ|வீட்டுப்பாட');
/** "Say it more simply": about what Nova just said, not about "the simplest form". */
const SIMPLE = re('\\b(?:(?:say|explain|tell)(?: (?:it|that|this|me|again))* )?(?:(?:more|very) simply|simply|simpler|(?:in )?(?:easy|easier|simple) words|(?:an )?easier way|slowly)\\b|(?:තව |තවත් |ටිකක් )?(?:සරලව|සරල කරල\\S*|ලේසියෙන්|තේරෙන විදිහට)(?: කියන්න| කියල\\S*| පැහැදිලි කරන්න)?|(?:இன்னும் )?(?:எளிமையா|எளிதா|சுலபமா)[\\p{L}\\p{M}]*(?: (?:சொல்|விளக்கு?)[\\p{L}\\p{M}]*)?');
/** A new question, not a try. "Is it 23 boxes?" is a try. */
const NEW_QUESTION = re("\\b(?:kohom[ae]\\w*|mokak\\w*|mokadd\\w*|mona[wv]a\\w*|kiyala d(?:enna|ennako|eno)|y?eppadi|epadi|(?:endral|endraal|enral|endal|na) enna|enna (?:endral|endraal|enral)|vilakk\\w*|solli ?thaa?\\w*)\\b|^(?:(?:but|and|so|ok|okay|nova|wait) )*(?:why|how|what|when|where|who|which|explain|tell|teach|show|give|say|can (?:you|i|we)|could you|do i|does|i (?:don'?t|do not) (?:understand|get))\\b|ඇයි|කොහොමද|මොකක්ද|මොනවද|පැහැදිලි|ஏன்|எப்படி|என்றால் என்ன|விளக்க");
const TRY_FRONT = re("^(?:so )?(?:is (?:it|the answer|that|this)|could it be|would it be|maybe|may ?be|i think|its|it's|it is|then)\\b");
/** The same three with the rest of the word, so that no half word is left over. */
const ABOUT_THE_TALK = [SIMPLE, TEST, EXAMPLE].map((r) => new RegExp(`(?:${r.source})[\\p{L}\\p{M}]*`, 'gu'));
const NEXT = re('^(?:(?:the |ok |okay )*next(?: (?:one|question|please))*|skip(?: (?:it|this))?|pass|another (?:one|question)|ඊළඟ(?: \\S+)?|ඊළග(?: \\S+)?|அடுத்த\\S*(?: \\S+)?)$');
const OK = re('^(?:ok(?:ay|ey)?|k|hm+|um+|uh+|ah+|oh+|hari|හරි|හා|சரி|ம்+)$');

/** What is left of "give me an example" when "example" is taken out. */
const REQUEST = new Set(tokens(`something question questions short small easy other everyday real life
  මගෙන් මගෙන අහන්න අහන්නකෝ දෙන්න දෙන්නකෝ කියන්න කියන්නකෝ පෙන්නන්න පෙන්වන්න පොඩි ලේසි ප්‍රශ්නයක් ප්‍රශ්න වෙන
  என்னிடம் சொல் சொல்லு சொல்லுங்கள் சொல்லுங்க கேள் கேளு கேளுங்கள் தா தாருங்கள் கொடு கொடுங்கள் காட்டு காட்டுங்கள் கூறு கூறுங்கள் கேள்வி கேள்விகள் வேறு சிறிய denna kiyanna ahanna sollunga kelunga`));
const numbersIn = (s: string) => (s.match(/\d+(?:[./:]\d+)*/g) ?? []).sort().join(' ');

interface Ready { questions: string[]; hints: string[]; topics: string[][]; numbers: string[] }
const ready = new WeakMap<Check, Ready>();
/** Every message is compared with every check, so the work on the checks is done once. */
function prepared(c: Check): Ready {
  let r = ready.get(c);
  if (!r) {
    const questions = LOCALES.map((l) => fold(c.question[l]));
    ready.set(c, (r = { questions, hints: LOCALES.map((l) => fold(c.hint[l])), topics: questions.map(topicWords), numbers: questions.map(numbersIn) }));
  }
  return r;
}
const share = (a: string[], b: string[]): number => (a.length ? a.filter((t) => b.some((u) => similar(t, u) > 0)).length / a.length : 0);

/** The lesson's own check that the child has typed in, if any. */
function askedCheck(entry: Entry, q: string, topics = topicWords(q), numbers = numbersIn(q)): Check | null {
  return entry.lesson.checks.find((c) => {
    const p = prepared(c);
    return p.questions.some((text, i) => {
      if (q.includes(text)) return true;
      const own = p.numbers[i];
      if (own !== numbers) return false;
      if (own.includes(' ') && topics.length === 0) return true; // "1/2 + 1/4 = ?"
      const both = Math.min(share(p.topics[i], topics), share(topics, p.topics[i]));
      return (both >= 0.75 && p.topics[i].length >= 3) || (own !== '' && both >= 0.5);
    });
  }) ?? null;
}
/** The check that Nova asked, or gave the hint for, in its last message, if any. Many checks end with a full stop, not a "?". */
const novasCheck = (entry: Entry, tutorText: string): Check | null => {
  const t = fold(tutorText);
  // Nova ends with its question, and the checks of a right or second answer come before the next one.
  const at = entry.lesson.checks.map((c) => { const p = prepared(c); return { c, end: Math.max(...[...p.questions, ...p.hints].map((x) => t.lastIndexOf(x))) }; }).filter((x) => x.end >= 0);
  return at.sort((a, b) => b.end - a.end)[0]?.c ?? null;
};

export interface Plan {
  entry: Entry; intent: Intent; check: Check | null;
  /** Only when the child answered a check of ours and the server is sure how good the answer is. */
  verdict?: Verdict;
  /** The child missed this check before. */
  again?: boolean;
  /** "Say it more simply." */
  simple?: boolean;
}

/** True when the talk already holds a wrong try for this check. */
function missed(entry: Entry, check: Check, history: TutorTurn[]): boolean {
  const { hints } = prepared(check);
  return history.some((t, i) => {
    if (t.from === 'tutor') return LOCALES.some((l, n) => t.text.startsWith(LEAD.almost[l]) && fold(t.text).includes(hints[n]));
    const before = history[i - 1];
    if (before?.from !== 'tutor' || novasCheck(entry, before.text) !== check) return false;
    const { is } = judge(check, t.text, entry.subject);
    return is === 'wrong' || is === 'nearly';
  });
}

export function plan(store: LessonStore, question: string, history: TutorTurn[], conceptId?: string): Plan | null {
  const q = fold(question);
  /** Without punctuation, for the patterns that look at the whole message. */
  const said = q.replace(/[^\p{L}\p{M}\p{N}']+/gu, ' ').trim();
  const given = conceptId ? store.get(conceptId) : undefined;
  const last = history.at(-1);
  const nova = last?.from === 'tutor' ? last.text : null;
  const asker = nova === null ? undefined : (given ? [given] : store.all()).find((e) => novasCheck(e, nova) !== null);
  const pending = asker && nova !== null ? novasCheck(asker, nova) : null;
  const look = store.look?.(question);
  const top = look?.ranked.find((r) => r.strong);
  const scoreOf = (e: Entry) => look?.ranked.find((r) => r.entry === e)?.score ?? 0;
  const earlier = (): Entry | undefined => {
    for (const t of [...history].reverse()) { const e = store.all().find((x) => novasCheck(x, t.text)) ?? store.find(t.text)?.entry; if (e) return e; }
    return undefined;
  };

  // "Give me an example", "ask me a question", "say it more simply": about what is open now, with no topic of their own.
  const [simple, test] = [SIMPLE.test(q), TEST.test(q)];
  if (simple || test || EXAMPLE.test(q)) {
    const rest = ABOUT_THE_TALK.reduce((s, r) => s.replace(r, ' '), q);
    const open = topicWords(rest).every((w) => isChatter(w) || REQUEST.has(w)) ? asker ?? given ?? earlier() : undefined;
    if (open) return test ? { entry: open, intent: 'test', check: null } : simple ? { entry: open, intent: 'explain', check: null, simple: true } : { entry: open, intent: 'example', check: null };
  }

  if (asker && pending) {
    const verdict = judge(pending, question, asker.subject);
    // A sentence in a grammar lesson can be a question and still be the answer.
    const fresh = NEW_QUESTION.test(said) && !(verdict.is === 'right' && asker.subject === 'english');
    const elsewhere = verdict.is === 'wrong' && top !== undefined && top.entry !== asker && topicWords(question).length >= 2 && scoreOf(asker) < top.score * 0.5;
    if (verdict.is !== 'unsure' && !fresh && !elsewhere) return { entry: asker, intent: 'answer', check: pending, verdict, ...(verdict.is !== 'right' && missed(asker, pending, history) ? { again: true } : {}) };
    if (OK.test(said)) return { entry: asker, intent: 'hint', check: pending };
  }
  const open = asker ?? given;
  if (open && NEXT.test(said)) return { entry: open, intent: 'test', check: null };

  // "2/3?" and "is it a square?" are tries with a question mark.
  const front = TRY_FRONT.test(said);
  const asking = ASKING.test(q.replace(/[?\s]+$/, '')) && !(front && !NEW_QUESTION.test(said));
  const wondering = q.includes('?') && !front && (tokens(q).length > 4 || top !== undefined);
  const novaAsked = nova !== null && (/\?\s*$/.test(nova) || pending !== null);
  const trying = novaAsked && !asking && !wondering && !EXAMPLE.test(q) && !HINT.test(q) && !test && !GRADED.test(q);

  let entry = given;
  if (given && look && top && top.entry !== given && !trying && !HINT.test(q) && !GRADED.test(q)) {
    // A clear question about another lesson wins over the lesson that is open; "what about minus?" stays.
    const about = /^(?:and |but |so )?(?:what|how) about\b/.test(said) || (look.said <= 1 && scoreOf(given) > 0);
    const goesOn = look.said === 0 || (look.said === 1 && /^(?:and|but|so)\b/.test(said));
    if (!goesOn && scoreOf(given) < top.score * (about ? 0.2 : 0.55) && !look.guessed && look.unknown <= look.said / 2) entry = top.entry;
  }
  if (!entry) {
    const topics = topicWords(question);
    const followUp = topics.length === 0 || (FOLLOW_UP.test(q) && topics.length <= 2) || (trying && tokens(question).length <= 12);
    const numbers = numbersIn(q);
    entry = asker && trying ? asker : store.all().find((e) => askedCheck(e, q, topics, numbers)) ?? (look ? top?.entry : store.find(question)?.entry) ?? (followUp ? earlier() : undefined);
  }
  if (!entry) return null;

  const novas = nova !== null ? novasCheck(entry, nova) : null;
  if (test) return { entry, intent: 'test', check: null };
  if (trying) return { entry, intent: 'answer', check: novas };
  const asked = askedCheck(entry, q);
  if (asked) {
    // A hint first. When the hint did not help, explaining is fine.
    const hinted = history.some((t) => t.from === 'tutor' && prepared(asked).hints.some((h) => fold(t.text).includes(h)))
      || history.some((t) => t.from === 'student' && askedCheck(entry, fold(t.text)) === asked);
    return { entry, intent: hinted ? 'explain' : 'hint', check: hinted ? null : asked };
  }
  if (HINT.test(q) || GRADED.test(q)) return { entry, intent: 'hint', check: novas };
  return { entry, intent: EXAMPLE.test(q) ? 'example' : 'explain', check: null, ...(simple ? { simple } : {}) };
}

/** The lessons a short or vague question could mean. Empty when one is clear, or when it is about none of them. */
export function mayMean(store: LessonStore, question: string): Entry[] {
  const { ranked, said, unknown } = store.look(question);
  const [first, second, third] = ranked;
  if (!second?.strong || unknown > 0) return [];
  // Only the topic word itself ("compass"), and two lessons that fit it equally well.
  const bare = said === 1 && tokens(question).length <= 2 && second.score >= first.score * 0.9;
  // Several lessons that all fit only a little.
  const flat = said >= 2 && first.score < 12 && third !== undefined && third.score >= first.score * 0.75;
  return bare || flat ? ranked.filter((r) => r.strong && r.score >= first.score * 0.65).slice(0, 3).map((r) => r.entry) : [];
}

/** Leaves out what a child wrote in distress, and Nova's answer to it. It never goes to a model, also not later. */
function withoutDistress(history: TutorTurn[]): { history: TutorTurn[]; justNow: boolean } {
  const out: TutorTurn[] = [];
  let skipping = false;
  let justNow = false;
  for (const t of history) {
    if (t.from === 'student') justNow = skipping = isDistress(t.text);
    // Nova's own helpline text can be left alone at the start when the history was cut.
    if (!skipping && !(t.from === 'tutor' && t.text.includes(HELPLINE))) out.push(t);
  }
  return { history: out, justNow };
}

export async function answer(req: TutorRequest, deps: TutorDeps, signal?: AbortSignal): Promise<TutorReply> {
  const { locale } = req;
  const fixed = (text: L3, feeling: NovaFeeling, source: Source = { title: LIBRARY_SOURCE[locale], ref: 'EduNova' }): TutorReply => ({
    text: text[locale], locale, sources: [source], conceptId: null, engine: 'lesson', feeling,
  });
  const safety = () => fixed(SAFETY, 'care', { title: HELPLINE_SOURCE[locale], ref: HELPLINE });

  if (isDistress(req.question)) return safety();
  const earlier = withoutDistress(req.history ?? []);
  const q = fold(req.question).replace(/[^\p{L}\p{M}\p{N}']+/gu, ' ').trim();
  if (isUnsuitable(req.question)) return fixed(BACK_TO_LEARNING, 'explain');
  if (WHO.test(q)) return fixed(WHO_AM_I, 'explain');
  if (GREETING.test(q)) return fixed(HELLO, 'hello');
  if (HOW.test(q)) return fixed(HOW_ARE_YOU, 'hello');
  if (GOODBYE.test(q)) return fixed(BYE, 'hello');
  if (KIND.test(q)) return fixed(KIND_WORDS, 'hello');
  if (THANKS.test(q)) return fixed(WELCOME, 'hello');

  // From here on, nothing holds personal details, and only this cleaned text is used.
  const question = withoutPersonalData(req.question);
  const history = earlier.history.map((t) => ({ from: t.from, text: withoutPersonalData(t.text) }));

  const found = plan(deps.store, question, history, req.conceptId);
  // "Nobody knows" right after a sad message is not a school question.
  if (earlier.justNow && (!found || topicWords(question).length === 0 || !deps.store.find(question))) return safety();

  // Said to the child by Nova itself, never by a model.
  const feels = found?.verdict ? null : learningFeeling(question);
  if (feels) {
    const open = (req.conceptId ? deps.store.get(req.conceptId) : undefined) ?? found?.entry;
    if (!open) return { ...fixed(FEEL[feels], 'care'), text: `${FEEL[feels][locale]} ${WHICH_LESSON[locale]}` };
    const last = history.at(-1);
    return {
      text: feelingAnswer({ entry: open, check: last?.from === 'tutor' ? novasCheck(open, last.text) : null, history, locale, feels }),
      locale, sources: [open.source[locale]], conceptId: open.lesson.conceptId, engine: 'lesson', feeling: 'care',
    };
  }
  if (!found && (GRADED.test(fold(question)) || HOMEWORK_WORD.test(fold(question)))) return fixed(HOMEWORK, 'hint');
  if (!req.conceptId && (!found || (found.intent === 'explain' && !found.simple && deps.store.find(question)))) {
    const lessons = mayMean(deps.store, question);
    if (lessons.length > 1) return { ...fixed(WHICH_ONE, 'puzzled'), choices: lessons.map((e) => ({ conceptId: e.lesson.conceptId, title: e.title[locale] })) };
  }
  if (!found) return fixed(NO_MATCH, 'puzzled');

  const { entry, intent, check, verdict, again, simple } = found;
  const miss = verdict?.is === 'wrong' || verdict?.is === 'nearly';
  const feeling: NovaFeeling = verdict?.is === 'right' ? 'cheer' : miss ? 'almost' : intent === 'hint' || intent === 'test' ? 'hint' : 'explain';
  const reply = (text: string, engine: TutorReply['engine']): TutorReply => ({
    text, locale, sources: [entry.source[locale]], conceptId: entry.lesson.conceptId, engine, feeling,
  });
  // On the first miss a model does not even get to see the answer.
  const task: Intent = miss && !again ? 'hint' : intent;
  const note = simple ? NOTE.simple : verdict?.is === 'right' ? NOTE.right : !miss ? undefined : again ? NOTE.second : verdict.is === 'nearly' ? NOTE.nearly : NOTE.miss;
  const messages = buildMessages({ entry, question, history, locale, intent: task, check, note });
  const deadline = Date.now() + (deps.totalTimeoutMs ?? 35_000);
  for (const engine of deps.engines) {
    if (!engine.ready() || !engine.speaks(locale) || signal?.aborted) continue;
    const timeoutMs = Math.min(deps.engineTimeoutMs ?? 20_000, deadline - Date.now());
    if (timeoutMs <= 0) break;
    try {
      const { text, cut } = await engine.ask(messages, { maxTokens: MAX_TOKENS[locale], timeoutMs, signal });
      const checked = checkReply({ raw: text, cut, locale, entry, intent: task, check, verdict: verdict?.is });
      if (checked.ok) return reply(checked.text, engine.name);
      deps.log?.(`engine ${engine.name}: reply not used (${checked.reason})`);
    } catch (e) {
      deps.log?.(`engine ${engine.name}: ${e instanceof EngineError ? e.code : 'error'}`);
    }
  }
  return reply(lessonAnswer({ entry, intent, check, question, history, locale, verdict, again, simple, words: deps.store.look(question).words }), 'lesson');
}
