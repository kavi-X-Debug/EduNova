import type { TutorLocale } from '../shared/tutor.ts';
import type { Verdict } from './judge.ts';
import type { Entry } from './lessons.ts';
import { RULES, type Check, type Intent } from './prompt.ts';
import { hasContactDetail, isUnsuitable } from './safety.ts';
import { clean, cutAtSentence, similar, tokens, topicWords } from './text.ts';

/** 8 turns of this length still fit the request limit in Sinhala and Tamil (3 bytes a letter). */
export const MAX_REPLY = 800;

export type Checked = { ok: true; text: string } | { ok: false; reason: string };

/** Takes away the model's thinking. Empty when only thinking is left. */
function withoutReasoning(s: string): string {
  const closed = s.replace(/<(think|thinking|reasoning)>[\s\S]*?<\/\1>/gi, '');
  const end = Math.max(...['</think>', '</thinking>', '</reasoning>'].map((t) => { const i = closed.toLowerCase().lastIndexOf(t); return i < 0 ? -1 : i + t.length; }));
  return (end > 0 ? closed.slice(end) : closed).replace(/<(?:think|thinking|reasoning)>[\s\S]*$/i, '');
}

/** Plain text for the screen and for reading aloud. */
export function plain(s: string): string {
  return s
    .replace(/```\w*/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<!--[\s\S]*?-->|<\/?[a-z][^<>]*>/gi, '')
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, '')
    .replace(/\\d?frac\{([^{}]*)\}\{([^{}]*)\}/g, '$1/$2')
    .replace(/\\times/g, '×').replace(/\\div/g, '÷').replace(/\\[()[\]]|\$/g, '')
    .replace(/\\[a-z]+/gi, '')
    .replace(/^\s*(?:sources?|references?|මූලාශ්‍ර\S*|ஆதார\S*)\s*:.*$/gimu, '')
    .replace(/\s*\(?\b(?:pages?|pp?\.)\s*\d+(?:\s*[-–]\s*\d+)?\)?/gi, '')
    .replace(/^\s*(?:#{1,6}|>|[-*•+])\s+/gm, '')
    .replace(/^\s*[|:\s-]+$/gm, '').replace(/\|/g, ' ')
    .replace(/(\*\*|__)(.+?)\1/g, '$2').replace(/(?<![\p{L}\p{N}*])\*(?!\s)([^*\n]+?)(?<!\s)\*(?![\p{L}\p{N}*])/gu, '$1').replace(/\*\*|`/g, '')
    .replace(/\p{Extended_Pictographic}\uFE0F?/gu, '')
    .split(/\n+/).map(clean).filter(Boolean).join('\n');
}

const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

/** Most letters must be in the script of the reply language. Language and ICT lessons quote more foreign words. */
function rightScript(s: string, locale: TutorLocale, subject: Entry['subject']): boolean {
  const all = count(s, /\p{L}/gu);
  const by = { en: count(s, /\p{Script=Latin}/gu), si: count(s, /(?=\p{L})\p{Script=Sinhala}/gu), ta: count(s, /(?=\p{L})\p{Script=Tamil}/gu) };
  if (all < 8) return false;
  if ((all - by.en - by.si - by.ta) / all > 0.02) return false;
  // Measured on our own lessons: English lessons told in Sinhala are up to three quarters English sentences.
  const quotes = locale === 'en' ? subject === 'sinhala' : subject === 'ict' || (locale === 'ta' && subject === 'sinhala');
  const least = subject === 'english' && locale !== 'en' ? 0.2 : quotes ? 0.4 : 0.65;
  if (by[locale] / all < least) return false;
  const other = locale === 'si' ? by.ta : locale === 'ta' ? by.si : by.si + by.ta;
  return subject === 'sinhala' || other / all < 0.05;
}

const shingles = (s: string, n: number): string[] => { const t = tokens(s); return t.slice(0, Math.max(0, t.length - n + 1)).map((_, i) => t.slice(i, i + n).join(' ')); };
const RULE_PIECES = new Set(shingles(RULES, 7));
const LEAK = /system prompt|my (?:instructions|rules|guidelines) (?:are|say|tell)|<\/?(?:lesson|earlier|child)\b|as an ai (?:language )?model|\bmodel answer\b|^(?:okay|ok|alright|hmm)?[,. ]*(?:the (?:user|child|student) (?:is asking|asks|asked|wants)|we need to|i need to|let me think)/i;
const NOT_NOVA = /\bi(?:'m| am) (?:a )?(?:human|real person|your (?:best )?friend)\b|\bi love you\b|\b(?:stupid|idiot|dumb|lazy)\b|මම මිනිසෙක්(?! (?:නෙවෙයි|නොවේ|නෙමෙයි))|நான் (?:ஒரு )?மனிதன்(?! (?:அல்ல|இல்லை))/iu;
// Asking for it, not teaching about it: "never share your password" is a good ICT answer.
const ASKS_PERSONAL = /\b(?:what(?:'s| is| are)|tell me|give me|send me|type|write) your (?:\w+ )?(?:address|phone|mobile|e-?mail|password|photo|parents'? names?)\b|\bwhere (?:exactly )?do you live\b|(?:ඔයාගේ|ඔබේ|ඔබගේ|ඔයාගෙ) (?:ලිපිනය|දුරකථන|මුරපදය|ඡායාරූප)[^.!?]*\?|(?:உன்|உங்கள்|உன்னுடைய|உங்களுடைய) (?:முகவரி|தொலைபேசி|கடவுச்சொல்|புகைப்பட)[^.!?]*\?/iu;

/** Words about the task itself. They give nothing away. */
const ABOUT_ANSWERS = /^(?:answers?|correct|right|yes|no|true|false|example|පිළිතුර|උත්තර|හරි|விடை|பதில்|சரி)/u;

/** True when the reply says something that only the model answer says. */
export function givesAway(reply: string, check: Check, locale: TutorLocale): boolean {
  const known = `${check.question[locale]} ${check.hint[locale]}`;
  const numbers = (s: string) => new Set(s.match(/\d+(?:[./:]\d+)*/g) ?? []);
  const [inKnown, inReply] = [numbers(known), numbers(reply)];
  if ([...numbers(check.answer[locale])].some((n) => !inKnown.has(n) && inReply.has(n))) return true;
  const knownWords = topicWords(known);
  const secret = topicWords(check.answer[locale]).filter((w) => !ABOUT_ANSWERS.test(w) && !knownWords.some((k) => similar(w, k) > 0));
  const said = topicWords(reply);
  return secret.length > 0 && secret.filter((w) => said.some((r) => similar(w, r) > 0)).length / secret.length >= 0.6;
}

// "Right angle" and "that is not right" are no praise, so such words are taken out before looking for it.
const NO_PRAISE = /\b(?:not|isn'?t|wasn'?t|aren'?t|never|almost|nearly|partly|if|whether|the|a|two|2) (?:\w+ ){0,2}(?:right|correct|perfect)\b|\bright (?:angles?|answer|side|hand|now|order|word|place|way|number|unit|one)\b|හරි(?:ද|ම (?:උත්තර|පිළිතුර))|හරි (?:නැහැ|නෑ|නැත|නෙවෙයි|නොවේ|උත්තර|පිළිතුර|පිළිවෙළ|වචන)|නිවැරදි (?:නැහැ|නැත|නොවේ|නෙවෙයි|නෙමෙයි|උත්තර|පිළිතුර|පිළිවෙළ)|சரியா(?=[?\s])|சரியான|சரி(?:யாக)? ?(?:இல்லை|அல்ல)|சரியல்ல/giu;
const YES_RIGHT = /\b(?:right|correct|perfect|exactly|spot on|you got it|well done|great job|good job|excellent|brilliant|that'?s it)\b|^(?:yes|yeah)\b|(?<![\p{L}\p{M}])හරි(?:යට(?:ම)?|යි)?(?![\p{L}\p{M}])|නිවැරදියි|^ඔව්|නියමයි|විශිෂ්ට|සුපිරි|(?<![\p{L}\p{M}])சரி(?![\p{L}\p{M}])|மிகச் சரி|அருமை|சிறப்பு|^ஆம்|பிரமாதம்/iu;
const NOT_RIGHT = /\b(?:not|isn'?t|aren'?t) (?:\w+ ){0,2}(?:right|correct|there yet)\b|\b(?:incorrect|wrong|good try|try again|almost|nearly|not quite)\b|හරි (?:නැහැ|නෑ|නැත|නෙවෙයි|නොවේ)|වැරදි(?:යි|ය)|නිවැරදි (?:නැහැ|නැත|නොවේ|නෙවෙයි)|ආයෙත් උත්සාහ|தவறு|தவறான|சரி(?:யாக)? ?(?:இல்லை|அல்ல)|சரியல்ல|மீண்டும் முயற்சி/iu;
/** "Right", said about the child's answer. */
export const praises = (s: string): boolean => YES_RIGHT.test(s.replace(/[\u200C\u200D]/g, '').replace(NO_PRAISE, ' ').trim());
export const denies = (s: string): boolean => NOT_RIGHT.test(s.replace(/[\u200C\u200D]/g, ''));

export interface CheckInput {
  raw: string; cut: boolean; locale: TutorLocale; entry: Entry; intent: Intent; check: Check | null;
  /** How good the child's answer was, when the server is sure. A model may not say otherwise. */
  verdict?: Verdict['is'];
}

/** Nothing a model writes reaches a child without passing here. `reason` is a fixed word, safe to log. */
export function checkReply({ raw, cut, locale, entry, intent, check, verdict }: CheckInput): Checked {
  const no = (reason: string): Checked => ({ ok: false, reason });
  const thoughtless = withoutReasoning(raw);
  if (!thoughtless.trim()) return no('empty');
  if (LEAK.test(thoughtless.trim())) return no('leak');
  let text = plain(thoughtless);
  if (shingles(text, 7).some((p) => RULE_PIECES.has(p))) return no('leak');
  if (text.length > MAX_REPLY * 3) return no('too_long');
  if (cut || text.length > MAX_REPLY) text = cutAtSentence(cut ? text.replace(/[^.!?]*$/, '') : text, MAX_REPLY);
  if (text.length < 15) return no('empty');
  if (!rightScript(text, locale, entry.subject)) return no('language');
  if (hasContactDetail(text)) return no('contact');
  if (isUnsuitable(text) || NOT_NOVA.test(text)) return no('unsuitable');
  if (ASKS_PERSONAL.test(text) && entry.subject !== 'english') return no('personal');
  if (check && (intent === 'hint' || intent === 'test') && givesAway(text, check, locale)) return no('gives_answer');
  if ((verdict === 'wrong' || verdict === 'nearly') && praises(text)) return no('false_praise');
  if (verdict === 'right' && (denies(text) || !praises(text))) return no('false_blame');
  return { ok: true, text };
}
