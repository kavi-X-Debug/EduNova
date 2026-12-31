/**
 * Rule-based site help bot: no AI, no network. Every reply comes from the intents in ./intents.ts.
 * For a signed-in student, `understand` also says when a message is about schoolwork, so HelpBot can ask the real
 * tutor instead. Distress is checked before anything here (see HelpBot).
 *
 * How a message is understood:
 *  1. Normalise (lowercase, drop punctuation and zero-width joiners) and split into words.
 *  2. Score every intent: each keyword counts once, at its weight.
 *       Latin words: exact stem match = full weight, a usual ending more = 85%, one or two typos = 75%.
 *       Sinhala / Tamil words: found at the start of a word (the languages join endings onto words); letters that
 *       sound alike count as the same = 85%, one wrong letter in a longer word = 75%.
 *     Multi-word phrases score when the whole phrase appears.
 *  3. Decide:
 *       a clear winner                     -> answer it (and offer a strong runner-up as a chip)
 *       "yes" after the bot offered to do something -> do it
 *       a follow-up ("tell me more", "why?") -> expand on the last topic
 *       only weak matches                  -> "Did you mean ...?" with chips
 *       nothing                            -> say so, suggest topics; after two misses, point to a person
 *  Answers depend on who is asking (student / teacher / admin / not signed in) and on the page they are on.
 */
import type { Locale, Role } from '@/types';
import type { Theme } from '@/store';

export type BotRole = Role | 'guest';
export type L3 = Record<Locale, string>;

/** Something the person can tap under a reply. */
export type BotAction =
  | { kind: 'link'; to: string; label: L3 }
  | { kind: 'theme'; value: Theme; label: L3 }
  | { kind: 'locale'; value: Locale; label: L3 };

/** Who is asking and where they are; answers and actions adapt to it. */
export interface BotEnv {
  role: BotRole;
  locale: Locale;
  theme: Theme;
  pathname: string;
  /** First name, for a friendlier greeting. */
  name?: string;
}

type PerRole<T> = Partial<Record<BotRole | 'any', T>>;

export interface Intent {
  id: string;
  /** Short topic name, shown on suggestion chips. */
  label: L3;
  /** Single words (any language) and their weight. Latin words are matched by stem and with typo tolerance. */
  keywords: Record<string, number>;
  /** Multi-word phrases and their weight, matched as a whole. Start one with "=" when it must be the whole message. */
  phrases?: Record<string, number>;
  /** Who this topic is for. Others get a polite "that is in the X area" reply. Omit for everyone. */
  roles?: BotRole[];
  answer: PerRole<L3>;
  /** Extra detail for "tell me more" / "how?" / "why?" right after this topic. */
  more?: PerRole<L3>;
  actions?: PerRole<BotAction[]> | ((env: BotEnv) => BotAction[]);
  /** Topics to offer next, as chips. */
  next?: string[];
  /** Greetings, thanks and the like: never offered as a "did you mean" chip. */
  smallTalk?: boolean;
}

export interface BotReply {
  text: string;
  actions: BotAction[];
  /** Intent ids to offer as chips. */
  chips: string[];
  /** The intent that answered, if any (for tests and analytics). */
  intentId?: string;
  /** An action to carry out straight away (the person said "yes" to an offer). */
  perform?: BotAction;
}

export interface BotContext {
  lastIntent?: string;
  /** The action the bot offered in its last reply, so "yes" can carry it out. */
  offer?: BotAction;
  misses: number;
  /** The last answer came from the tutor, so "why?" and "give me an example" belong to it. */
  tutor?: boolean;
}

export const emptyContext = (): BotContext => ({ misses: 0 });

// ---------- text handling ----------

const ZW = /[\u200b-\u200d\ufeff]/g;
export function normalize(s: string): string {
  return s
    .normalize('NFC')
    .replace(ZW, '')
    .toLowerCase()
    .replace(/[’'`]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const LATIN = /^[a-z0-9]+$/;

/** Very small English stemmer: enough for badges/badge, playing/play, quizzes/quiz. */
export function stem(w: string): string {
  if (!LATIN.test(w) || w.length <= 3) return w;
  if (w.endsWith('ies') && w.length > 4) return `${w.slice(0, -3)}y`;
  if (/(zz|ss|x|ch|sh)es$/.test(w)) return w.endsWith('zzes') ? w.slice(0, -3) : w.slice(0, -2); // quizzes, classes, boxes
  for (const suf of ['ing', 'ed']) if (w.endsWith(suf) && w.length - suf.length >= 3) return w.slice(0, -suf.length);
  if (w.endsWith('s') && !w.endsWith('ss') && w.length >= 4) return w.slice(0, -1);
  return w;
}

/** Typo distance: insertions, deletions, substitutions and swapped neighbours (bagde / badge) each count 1. */
export function editDistance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** Real words that are one letter away from a keyword (these / theme, plane / plant): never read as a typo. */
const NOT_TYPOS = new Set(
  (
    'there these them then their than thing think three heard had has have hear here hole hope pay pan pat past plane plane planet paint ' +
    'print price pride proud quiet steam stream street steak stick stack state start stay still stand lean leaf leave lever list lift least ' +
    'smell shell train tail trial back block blank bring brick crush cash clan clash clean clear close bag bake base band bat bark aware away ' +
    'await avoid glide guild great green grass moon mention model more move noon number none nine record regard river tall tell text term name same ' +
    'date dark dart dare data home hard hand humid lend lens left let line link lion live local lot light might night point play plan ' +
    'story store stone spell speak space rain ring rule real read road role roll fact fun fin face fall far form from friction action sitting less audio remainder trace tank sign good wish well week'
  ).split(' '),
);
/** The same for Sinhala and Tamil, by how the word starts: verb / game, sun / tour, song / lesson. */
const NOT_ALIKE = ['ක්‍රියා', 'මූර්ධ', 'ප්‍රතිදාන', 'සංචරණ', 'தயாரி', 'தெரிவு', 'தெற்கு', 'சூரிய', 'பாடல்', 'பாரம்', 'வெளியேற்ற', 'சுற்றுலா'];

/** Endings that keep the meaning (achieve / achievement), unlike quest / question or light / lightning. */
const ENDING = /^(?:e|er|or|r|d|ed|s|es|y|ly|al|ful|ing|ings|ment)$/;

/** Letters children often swap, brought to one form: long and short vowels, the two n and l letters, doubled consonants. */
const SOUND_ALIKE: [RegExp, string][] = [
  [/ණ/g, 'න'], [/ළ/g, 'ල'], [/[ශෂ]/g, 'ස'], [/භ/g, 'බ'], [/ධ/g, 'ද'], [/ඛ/g, 'ක'], [/ඝ/g, 'ග'], [/ඡ/g, 'ච'], [/[ථ]/g, 'ත'], [/ඵ/g, 'ප'], [/ඨ/g, 'ට'],
  [/ෑ/g, 'ැ'], [/ී/g, 'ි'], [/ූ/g, 'ු'], [/ේ/g, 'ෙ'], [/ෝ/g, 'ො'],
  [/[ணந]/g, 'ன'], [/[ளழ]/g, 'ல'], [/ற/g, 'ர'], [/[ஸஷ]/g, 'ச'], [/ீ/g, 'ி'], [/ூ/g, 'ு'], [/ே/g, 'ெ'], [/ோ/g, 'ொ'],
  [/(\p{L})[\u0dca\u0bcd]\1/gu, '$1'],
];
export const soundAlike = (s: string): string => SOUND_ALIKE.reduce((out, [re, to]) => out.replace(re, to), s);

interface Parsed {
  text: string;
  words: string[];
  stems: string[];
  /** The same text with letters that sound alike brought together (Sinhala, Tamil). */
  alike: string;
  /** What was typed, with its symbols: "3/4 + 1/4". */
  raw: string;
}
const alikeText = (words: string[]) =>
  words
    .map(soundAlike)
    .filter((w) => !NOT_ALIKE.some((x) => w.startsWith(keywordForm(x).alike)))
    .join(' ');
export function parse(input: string): Parsed {
  const text = normalize(input);
  const words = text ? text.split(' ') : [];
  return { text, words, stems: words.map(stem), alike: alikeText(words), raw: input };
}

/** Same first letter and one small slip. Four-letter words only swapped, doubled or dropped letters (gmae, gme). */
function isTypo(typed: string, word: string): boolean {
  if (typed[0] !== word[0] || typed === word || NOT_TYPOS.has(typed) || typed.length < 3) return false;
  if (word.length >= 5) {
    const max = word.length >= 8 ? 2 : 1;
    return typed.length >= 4 && editDistance(typed, word, max) <= max;
  }
  if (word.length < 4 || editDistance(typed, word, 1) !== 1) return false;
  if (typed.length === word.length) return [...typed].sort().join('') === [...word].sort().join('');
  return typed.length < word.length || typed.replace(/(.)\1/g, '$1') === word;
}

/** One wrong letter somewhere in a longer Sinhala or Tamil word, whatever endings follow. */
function isTypoAlike(keyword: string, words: string[]): boolean {
  const n = keyword.length;
  if (n < 5) return false;
  return words.some((w) => w[0] === keyword[0] && [n - 1, n, n + 1].some((len) => w.length >= len && editDistance(w.slice(0, len), keyword, 1) <= 1));
}

const forms = new Map<string, { plain: string; alike: string }>();
/** A keyword, ready to compare. Kept, because every message is held against every keyword. */
function keywordForm(keyword: string): { plain: string; alike: string } {
  let form = forms.get(keyword);
  if (!form) {
    const plain = normalize(keyword);
    form = { plain, alike: LATIN.test(plain) ? stem(plain) : soundAlike(plain) };
    forms.set(keyword, form);
  }
  return form;
}

/** Sinhala and Tamil join endings onto a word, so only its start has to match. */
const startsWord = (text: string, start: string) => ` ${text}`.includes(` ${start}`);

/** How well one keyword matches the message (0..1), and which typed word it was (-1: somewhere in the text). */
function keywordHit(keyword: string, p: Parsed): { score: number; at: number } {
  const { plain: k, alike } = keywordForm(keyword);
  if (!LATIN.test(k)) {
    const found = (score: number) => ({ score, at: -1 });
    if (startsWord(p.text, k)) return found(1);
    if (k.length < 4) return found(0); // too short: light and sound are one letter apart in Tamil
    const ka = alike;
    if (ka.length >= 3 && startsWord(p.alike, ka)) return found(0.85);
    return isTypoAlike(ka, p.alike.split(' ')) ? found(0.75) : found(0);
  }
  const ks = alike;
  let best = 0;
  let at = -1;
  const hit = (score: number, i: number) => {
    if (score > best) [best, at] = [score, i];
  };
  p.stems.forEach((s, i) => {
    if (s === ks || p.words[i] === k) hit(1, i);
    // Shared start, only a short ending apart (achieve / achievement), never home / homework.
    else if (ks.length >= 4 && s.length >= 4 && ((s.startsWith(ks) && ENDING.test(s.slice(ks.length))) || (ks.startsWith(s) && ks.length - s.length <= 3 && !NOT_TYPOS.has(s)))) hit(0.85, i);
    else if (isTypo(s, ks) || (isTypo(p.words[i], k) && !NOT_TYPOS.has(s))) hit(0.75, i);
  });
  return { score: best, at };
}

function phraseHit(phrase: string, p: Parsed): boolean {
  const { plain: ph, alike } = keywordForm(phrase);
  if (!ph) return false;
  if (phrase.startsWith('=')) return p.text === ph; // the whole message
  return LATIN.test(ph.replace(/ /g, '')) ? ` ${p.text} `.includes(` ${ph} `) : p.text.includes(ph) || p.alike.includes(alike);
}

export function scoreIntent(intent: Intent, p: Parsed): number {
  let score = 0;
  // One typed word counts once, however many spellings of it the topic knows.
  const perWord = new Map<number, number>();
  for (const [k, w] of Object.entries(intent.keywords)) {
    const hit = keywordHit(k, p);
    if (hit.at < 0) score += w * hit.score;
    else perWord.set(hit.at, Math.max(perWord.get(hit.at) ?? 0, w * hit.score));
  }
  for (const v of perWord.values()) score += v;
  for (const [ph, w] of Object.entries(intent.phrases ?? {})) if (phraseHit(ph, p)) score += w;
  return score;
}

// ---------- conversation rules ----------

/** At or above this an intent is answered directly; between MAYBE and CONFIDENT the bot asks "did you mean". */
export const CONFIDENT = 2;
export const MAYBE = 1;

const YES = ['yes', 'yeah', 'yep', 'yup', 'ok', 'okay', 'sure', 'please', 'do it', 'go', 'ඔව්', 'හරි', 'කරන්න', 'ஆம்', 'சரி', 'ஆமாம்', 'செய்'];
const NO = ['no', 'nope', 'nah', 'not now', 'නැහැ', 'එපා', 'இல்லை', 'வேண்டாம்'];
const MORE = ['more', 'again', 'example', 'detail', 'details', 'explain', 'why', 'how', 'what else', 'tell me more', 'and then', 'තව', 'ඇයි', 'කොහොමද', 'වැඩිපුර', 'மேலும்', 'ஏன்', 'எப்படி', 'இன்னும்'];

function matchesAny(list: string[], p: Parsed, whole = false): boolean {
  return list.some((w) => {
    const n = normalize(w);
    if (whole) return p.text === n;
    return LATIN.test(n.replace(/ /g, '')) ? ` ${p.text} `.includes(` ${n} `) : p.text.includes(n);
  });
}

/** Words around "more" or "why" that add no topic of their own: "can you explain it to me again please". */
const FILLER = new Set('a an and about can could do does i is it me of one please pls plz tell that the them they this to u us work works you show give go on much some thing things does'.split(' '));
/** "Tell me more", but not "how do plants make food": nothing in it names another topic. */
function isFollowUp(p: Parsed): boolean {
  if (!matchesAny(MORE, p)) return false;
  const more = new Set(MORE.flatMap((m) => m.split(' ')));
  return p.words.every((w) => LATIN.test(w)) ? p.words.every((w) => FILLER.has(w) || more.has(w)) : isShort(p);
}

/** A short reply that is only "yes" or "no" (maybe with "please" / "thanks"). */
function isShort(p: Parsed): boolean {
  return p.words.length <= 3;
}

const fill = (s: string, env: BotEnv) => s.replace('{name}', env.name ? ` ${env.name}` : '');

function pick<T>(per: PerRole<T> | undefined, role: BotRole): T | undefined {
  return per?.[role] ?? per?.any;
}

export function actionsFor(intent: Intent, env: BotEnv): BotAction[] {
  const raw = typeof intent.actions === 'function' ? intent.actions(env) : pick(intent.actions, env.role) ?? [];
  // Never offer to switch to what is already on.
  return raw.filter((a) => !(a.kind === 'theme' && a.value === env.theme) && !(a.kind === 'locale' && a.value === env.locale));
}

export interface Knowledge {
  intents: Intent[];
  byId: Map<string, Intent>;
  /** Fixed sentences the engine needs, per locale. */
  text: {
    notForRole: L3; // {topic} {area}
    guestFirst: L3; // {topic}
    didYouMean: L3;
    noMatch: L3;
    noMatchAgain: PerRole<L3>;
    okNo: L3;
    done: L3;
    alsoAsked: L3; // {topic}
  };
  roleArea: Record<Role, L3>;
  /** Starter chips per role. */
  starters: PerRole<string[]>;
  /** Which intent describes a page, by path prefix (longest first). */
  pageIntent: [string, string][];
}

export function buildKnowledge(k: Omit<Knowledge, 'byId'>): Knowledge {
  return { ...k, byId: new Map(k.intents.map((i) => [i.id, i])) };
}

const visible = (i: Intent, role: BotRole) => !i.roles || i.roles.includes(role);

export function startersFor(k: Knowledge, role: BotRole): string[] {
  return pick(k.starters, role) ?? [];
}

/** Answer one intent for this person, as if they had asked it. */
export function answerIntent(k: Knowledge, intent: Intent, env: BotEnv): BotReply {
  const L = env.locale;
  if (!visible(intent, env.role)) {
    const owner = (intent.roles ?? []).find((r): r is Role => r !== 'guest');
    const topic = intent.label[L];
    const text =
      env.role === 'guest'
        ? k.text.guestFirst[L].replace('{topic}', topic)
        : k.text.notForRole[L].replace('{topic}', topic).replace('{area}', owner ? k.roleArea[owner][L] : '');
    return { text, actions: [], chips: startersFor(k, env.role).slice(0, 3), intentId: intent.id };
  }
  const text = fill(pick(intent.answer, env.role)?.[L] ?? '', env);
  const chips = (intent.next ?? startersFor(k, env.role)).filter((id) => {
    const n = k.byId.get(id);
    return n && visible(n, env.role) && id !== intent.id;
  });
  return { text, actions: actionsFor(intent, env), chips: chips.slice(0, 4), intentId: intent.id };
}

export interface Ranked {
  intent: Intent;
  score: number;
}
export function rank(k: Knowledge, input: string, role: BotRole): Ranked[] {
  const p = parse(input);
  return k.intents
    .map((intent) => {
      const s = scoreIntent(intent, p);
      // Topics for this person win ties against topics from another area.
      return { intent, score: visible(intent, role) ? s : s * 0.8 };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);
}

/** The intent that describes the page the person is on, if any. */
export function intentForPage(k: Knowledge, pathname: string): Intent | undefined {
  const hit = k.pageIntent.find(([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  return hit ? k.byId.get(hit[1]) : undefined;
}

/** "Yes" can only mean something when exactly one thing was offered. */
function offerOf(reply: BotReply): BotAction | undefined {
  return reply.actions.length === 1 ? reply.actions[0] : undefined;
}

/** One turn of the conversation: the reply and the updated context. */
export function respond(k: Knowledge, input: string, ctx: BotContext, env: BotEnv, skip?: string): { reply: BotReply; ctx: BotContext } {
  const L = env.locale;
  const p = parse(input);
  const ranked = rank(k, input, env.role).filter((r) => r.intent.id !== skip);
  // "Hi, where are my badges?": the real question wins over the greeting.
  const top = ranked.find((r) => !r.intent.smallTalk && r.score >= CONFIDENT) ?? ranked[0];
  const confident = top && top.score >= CONFIDENT;

  const finish = (reply: BotReply, miss = false): { reply: BotReply; ctx: BotContext } => ({
    reply,
    ctx: {
      lastIntent: reply.intentId ?? ctx.lastIntent,
      offer: reply.perform ? undefined : offerOf(reply),
      misses: miss ? ctx.misses + 1 : 0,
    },
  });

  // "yes" / "no" right after the bot offered something.
  if (ctx.offer && !confident && isShort(p)) {
    if (matchesAny(NO, p)) return finish({ text: k.text.okNo[L], actions: [], chips: startersFor(k, env.role).slice(0, 3) });
    if (matchesAny(YES, p)) return finish({ text: k.text.done[L], actions: [], chips: [], perform: ctx.offer, intentId: ctx.lastIntent });
  }

  // "What is this page?" answers for the page they are on.
  if (top?.intent.id === 'this-page' && top.score >= CONFIDENT) {
    const pageIntent = intentForPage(k, env.pathname);
    if (pageIntent) return finish(answerIntent(k, pageIntent, env));
  }

  // "Tell me more" / "why?" / "how?" about the last topic.
  if (!confident && ctx.lastIntent && isFollowUp(p)) {
    const last = k.byId.get(ctx.lastIntent);
    if (last && visible(last, env.role)) {
      const more = pick(last.more, env.role)?.[L];
      const base = answerIntent(k, last, env);
      return finish(more ? { ...base, text: fill(more, env) } : base);
    }
  }

  if (confident) {
    const reply = answerIntent(k, top.intent, env);
    // A second clear topic in the same message ("badges and dark mode"): offer it first.
    const second = ranked.find((r) => r.intent.id !== top.intent.id && !r.intent.smallTalk && visible(r.intent, env.role));
    if (second && second.score >= CONFIDENT && !top.intent.smallTalk) {
      reply.chips = [second.intent.id, ...reply.chips.filter((c) => c !== second.intent.id)].slice(0, 4);
      reply.text += `\n\n${k.text.alsoAsked[L].replace('{topic}', second.intent.label[L])}`;
    }
    return finish(reply);
  }

  // Weak matches: ask which one they meant.
  const maybes = ranked.filter((r) => r.score >= MAYBE && !r.intent.smallTalk && visible(r.intent, env.role)).slice(0, 3);
  if (maybes.length > 0) {
    return finish({ text: k.text.didYouMean[L], actions: [], chips: maybes.map((r) => r.intent.id) }, true);
  }

  // Nothing matched.
  const again = ctx.misses >= 1;
  const text = again ? pick(k.text.noMatchAgain, env.role)?.[L] ?? k.text.noMatch[L] : k.text.noMatch[L];
  return finish({ text, actions: [], chips: startersFor(k, env.role).slice(0, 4) }, true);
}

// ---------- schoolwork or website? (signed-in students) ----------

/** The entry that stands for "this is schoolwork"; the tutor answers those. */
const SCHOOLWORK = 'schoolwork';

/** Words the site uses that lessons use too: dark mode / why is it dark, points / a point on a line. */
const SHARED_WORDS = new Set(
  (
    'light night nite dark bright black eye point level home plan path step unit star learn study chapter english sinhala tamil translate compare data ' +
    'theme picture photo colour color name small size letter bigger font motion moving animation record history activity mark strong review remember memory forget revise ' +
    'help human slow guide around new safe secret alert fun play earn collect today page problem error test result score unlock award mission private ' +
    'ආලෝක රාත්‍රී අඳුරු භාෂා සිංහල දෙමළ ඉංග්‍රීසි අකුරු චලන මතක අමතක ලකුණු මට්ටම රූප පින්තූර ඉගෙන ඒකකය උදව් ' +
    'පෞද්ගලික සංචාර දත්ත ගැටලු දෝෂ ' +
    'தனிப்பட்ட அசைவு தரவு வேலை பிழை பிரச்சனை முடிவு ஒளி இரவு இருண்ட இருள் இருட்ட மொழி தமிழ் சிங்கள ஆங்கில எழுத்து நினைவு மறந் நிலை புள்ளி படம் பெயர் கற் அலகு உதவி இன்று'
  )
    .split(' ')
    .map(normalize),
);

const MATHS = /\d\s*(?:[+\-−–×x*÷/=<>]|times|plus|minus|divided by|multiplied by)\s*\d/i;
/** The shape of a question about how the world works. Sinhala and Tamil are compared in their sound-alike form. */
const ASKS_WHY = [
  /^(?:(?:hi|hello|hey|please|pls|nova|ok|so|can you|could you|tell me) )*(?:what (?:is|are|does|do|makes|causes|was|were|happens)|whats|why|explain|define|describe|teach me|how (?:does|is|are|many|much)|how do(?! i\b)|which|name (?:the|two|three|some))\b/,
  /\b(?:meaning of|difference between|examples? of|(?:do not|dont|cant|help me) understand|(?:question|learn|know|tell me) about)\b/,
  ...['කියන්නේ', 'යනු', 'ඇයි', 'තේරෙන්නේ', 'පැහැදිලි', 'අර්ථය', 'උදාහරණ', 'වෙනස මොක'].map((w) => new RegExp(soundAlike(normalize(w)))),
  ...['என்றால் என்ன', 'ஏன்', 'விளக்க', 'புரியவில்லை', 'புரியல', 'அர்த்த', 'உதாரண', 'எடுத்துக்காட்டு', 'வேறுபாடு'].map((w) => new RegExp(soundAlike(normalize(w)))),
];
/** Words people use about a screen or about their own things on it. */
const ABOUT_SITE = [
  /\b(?:my|mine|where|open|show|turn|switch|swich|change|chnage|screen|page|button|website|site|app|menu|click|tap|press|mode|theme|setting|settings|find|see|too|bigger|larger|(?:do|did|have|am|can) i)\b/,
  ...['මගේ', 'කොහෙද', 'කොහේද', 'මාරු', 'දාන්න', 'තිරය', 'පිටුව', 'බොත්තම', 'වෙනස් කර', 'පෙන්වන්න', 'වෙබ්', 'ප්‍රකාර', 'ලොකු', 'විශාල'].map((w) => new RegExp(soundAlike(normalize(w)))),
  ...['என் ', 'எனது', 'எங்கே', 'எங்க', 'மாற்ற', 'திரை', 'பக்க', 'பொத்தான்', 'திற', 'காட்டு', 'பயன்முறை', 'பெரிதா', 'பெரிய'].map((w) => new RegExp(soundAlike(normalize(w)) + (w.endsWith(' ') ? ' ' : ''))),
];
/** "How many points do I have" is never a lesson. */
const ABOUT_ME = /\b(?:do i have|have i|am i)\b/;
/** Questions about the site are short. A longer message with no word about the screen in it is a school question. */
const LONG = 8;
const VERY_LONG = 14;
const some = (list: RegExp[], p: Parsed) => list.some((re) => re.test(p.text) || re.test(p.alike));

/** The part of a score that comes from words only the site uses, and from whole phrases. */
function siteOnlyScore(intent: Intent, p: Parsed): number {
  const own = Object.entries(intent.keywords).filter(([w]) => !SHARED_WORDS.has(keywordForm(w).plain));
  return scoreIntent({ ...intent, keywords: Object.fromEntries(own) }, p);
}

/** Is this message for the website helper or for the tutor? Only asked for signed-in students. */
export function isForTutor(k: Knowledge, input: string, ctx: BotContext, env: BotEnv): boolean {
  const p = parse(input);
  if (!p.text) return false;
  if (MATHS.test(p.raw)) return true;

  const learning = some(ASKS_WHY, p);
  const aboutSite = some(ABOUT_SITE, p);
  if (p.words.length > VERY_LONG || (p.words.length > LONG && !aboutSite)) return true;

  const ranked = rank(k, input, env.role);
  const school = ranked.find((r) => r.intent.id === SCHOOLWORK)?.score ?? 0;
  // Topics from the teacher and admin areas ("user", "record") only when the message is about the site.
  const site = ranked.filter((r) => r.intent.id !== SCHOOLWORK && (aboutSite || visible(r.intent, env.role)));

  // A word that only the site uses: badges, dark mode, log out.
  const sure = Math.max(0, ...site.map((r) => siteOnlyScore(r.intent, p)));
  if (sure >= CONFIDENT) return school > sure || (school === sure && learning);
  if (ctx.tutor) return true; // "yes", "why?", "give me an example"
  if (school >= CONFIDENT) return true;

  // Only words that lessons use as well. One word alone ("points") is about the site.
  if ((site[0]?.score ?? 0) >= CONFIDENT) return !ABOUT_ME.test(p.text) && (learning || !(aboutSite || p.words.length === 1));

  // "yes", "no" and "tell me more" about what the helper just said.
  if ((ranked[0]?.score ?? 0) < CONFIDENT && respond(k, input, ctx, env, SCHOOLWORK).ctx.misses === 0) return false;
  return learning || !(aboutSite && (site[0]?.score ?? 0) >= MAYBE);
}

/** One turn: null when the tutor should answer, which only happens for a signed-in student. */
export function understand(k: Knowledge, input: string, ctx: BotContext, env: BotEnv): { reply: BotReply; ctx: BotContext } | null {
  if (env.role !== 'student') return respond(k, input, ctx, env);
  return isForTutor(k, input, ctx, env) ? null : respond(k, input, ctx, env, SCHOOLWORK);
}

/** What to remember after the tutor has answered. */
export const afterTutor = (): BotContext => ({ misses: 0, tutor: true });

/** The person tapped a suggestion chip: answer that topic directly. */
export function choose(k: Knowledge, intentId: string, ctx: BotContext, env: BotEnv): { reply: BotReply; ctx: BotContext } {
  const intent = k.byId.get(intentId);
  if (!intent) return respond(k, '', ctx, env);
  const reply = answerIntent(k, intent, env);
  return { reply, ctx: { lastIntent: intent.id, offer: offerOf(reply), misses: 0 } };
}
