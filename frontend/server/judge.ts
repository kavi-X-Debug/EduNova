/**
 * Is the child's answer to Nova's check right? Works only from the check's own question and model answer.
 * Telling a child "right" or "not right" by mistake is the worst thing this file can do, so everything that is not clear is 'unsure'.
 */
import type { TutorLocale } from '../shared/tutor.ts';
import { LOCALES } from './lessons.ts';
import { amounts, same, unitOf, type Amount } from './numbers.ts';
import type { Check } from './prompt.ts';
import { fold, isStop, similar, tokens } from './text.ts';
import { asHeard, edits, isRoman, sound } from './words.ts';

/** What the child did well, or what to look at again. Each has its own words in messages.ts. */
export type Why = 'number' | 'word' | 'choice' | 'order' | 'all' | 'reason' | 'unit' | 'simplest' | 'form' | 'part' | 'extra';
/** nearly = some of it is right, or right but not in the way that was asked. */
export interface Verdict { is: 'right' | 'nearly' | 'wrong' | 'unsure'; why: Why }
const UNSURE: Verdict = { is: 'unsure', why: 'word' };
const right = (why: Why): Verdict => ({ is: 'right', why });
const nearly = (why: Why): Verdict => ({ is: 'nearly', why });
const wrong = (why: Why): Verdict => ({ is: 'wrong', why });

const re = (p: string, flags = 'u') => new RegExp(p.replace(/[\u200C\u200D]/g, '').normalize('NFC'), flags);
const YES = re('^(?:yes|yeah|yea|yep|yup|ya|correct|true|ow|owu|ඔව්|ඔවු|aam|aama|amam|ஆம்|ஆமா|ஆமாம்)(?=$|\\s|,|\\.)');
const NO = re('^(?:no|nope|nah|false|naha|nehe|nae|naa|නැහැ|නෑ|නැත|නැ|බැහැ|බෑ|illai|ille|illa|இல்லை|இல்ல|முடியாது)(?=$|\\s|,|\\.)');
const NOT = re("(?:^|\\s)(?:not|isn'?t|aren'?t|never|neither|nor|don'?t|doesn'?t|didn'?t|can'?t|cannot|won'?t|no|without|except|naha|nehe|illai)(?=$|\\s|,)|නෙවෙයි|නොවේ|නෙමෙයි|නැහැ|නෑ|නැත|බැහැ|அல்ல|இல்லை|இல்லாத");
const OPPOSITE = /\b(?:same|stays?|unchanged|unlike|opposite|other one|wrong|least|less|worse|weaker|stops?|loses?)\b/;
/** "no wait, yes" and "5, i mean 6": only what comes after counts. */
const TAKES_BACK = /^.*\b(?:no,? wait|wait,? no|wait|i mean|i meant|actually|sorry)\b[\s,.:]*(?=\S)/;
const BECAUSE = re('(?:^|\\s|,)(?:because|becuase|becoz|cause|cos|coz|since|mokada|yenna|මොකද|හේතුව|ஏனெனில்|ஏனென்றால்|ஏன்னா|enendral)(?=\\s|$)');
/** Things children put around an answer. */
const HEDGE = re("(?:^|\\s)(?:i think|i thinks?|i guess|i say|i believe|my answer is|my answer|the answer is|the answer|answer is|answer|maybe|may be|perhaps|probably|is it|it is|it's|its|thats|that's|that is|it will be|it would be|they are|there are|we get|i got|i get|um+|uh+|erm*|hmm+|nova|please|miss|sir|i dont know but|i don't know but|i dont know|i don't know|not sure but|i'?m not sure but|not sure|dont know but|idk but|idk|මම හිතන්නේ|මට හිතෙන්නේ|මං හිතන්නේ|පිළිතුර|උත්තරේ|උත්තරය|එය|ඒක|ඒ|தான்|நான் நினைக்கிறேன்|நினைக்கிறேன்|விடை|பதில்|அது|அவை|eka|answer eka|vidai|pathil)(?=$|\\s|,|\\.|\\?)", 'gu');
/** In a grammar lesson "they are" or "it is" can be the answer itself. */
const HEDGE_EXACT = re("^(?:(?:i think|i guess|my answer is|the answer is|answer is|maybe|perhaps|is it|um+|uh+|hmm+|nova|please|i dont know but|not sure but|idk but|මම හිතන්නේ|මට හිතෙන්නේ|පිළිතුර|උත්තරේ|நான் நினைக்கிறேன்|விடை)(?:\\s|,|$))", 'gu');
const OPEN = /\b(?:for example|one way is|your own|can be right too|other good ideas|any short|is just as good|property is fine|any two different)\b/i;
const WHY = re("\\bwhy\\b|how do you know|say why|ඇයි|හේතුව|දන්නේ කොහොමද|ஏன்|காரணம்|எப்படித் தெரியும்");
const FOR_ORDER = /\b(?:in order|from smallest|from greatest|from largest)\b/i;

/** Words of which only one can be right. When the child names another one than the answer does, the answer is not right. */
const FAMILIES: RegExp[][] = ([
  ['\\bacute|සුළු|கூர்ங்', '\\bobtuse|මහා|விரிகோண', '\\bright angle|සෘජුකෝණ|සෘජු කෝණ|செங்கோண', '\\bstraight|සරල කෝණ|நேர்கோண', '\\breflex|පරාවර්ත|பின்வளை'],
  ['\\bhorizontal|තිරස්|கிடை', '\\bvertical|සිරස්|நிலைக்குத்து'],
  ['\\btriang\\w*|\\btrangle|ත්‍රිකෝණ|முக்கோண', '\\brectang\\w*|සෘජුකෝණාස්‍ර|ඍජුකෝණාස්‍ර|செவ்வக', '\\bsquares?\\b(?! (?:cm|cent|met|mill|num))|සමචතුරස්‍ර|சதுர(?:ம்|மாக)', '\\bparallelogram|සමාන්තරාස්‍ර|இணைகர', '\\btrapezium|ත්‍රපීසි|சரிவக', '\\bdiamond|\\brhombus|රොම්බස|சாய்சதுர', '\\boval|ඕවල|நீள்வட்ட', '\\bcircle|වෘත්ත|(?<!நீள்)வட்ட'],
  ['\\bherb[ie]v\\w*|ශාකභක්ෂක|தாவரவுண்ணி|தாவர உண்ணி', '\\bcarn[ie]v\\w*|මාංසභක්ෂක|ஊனுண்ணி', '\\bomn[ie]v\\w*|සර්වභක්ෂක|அனைத்துமுண்ணி'],
  ['\\bclimate|දේශගුණ|காலநிலை', '\\bweather|කාලගුණ|வானிலை'],
  ['\\btransparent|පාරදෘශ්‍ය|ஊடுபுகவிடும்', '\\btranslucent|පාරභාසක|கசியவிடும்', '\\bopaque|පාරාන්ධ|ஊடுபுகவிடா'],
  ['\\bodd\\b|ඔත්තේ|ஒற்றை', '\\beven\\b|ඉරට්ට|இரட்டை'],
  ['(?<!un)\\blike poles|සමාන ධ්‍රැව|ஒத்த முனைவ', '\\bunlike|\\bopposite poles|\\bdifferent poles|අසමාන|ஒவ்வாத'],
  ['\\bknown (?:term|value)|දන්නා පද|தெரிந்த உறுப்பு', '\\bunknown|අඥාත|தெரியாத|தெரியாக்கணிய', '\\bvariables?\\b|විචල්‍ය|மாறி'],
  ['\\bmain memory|\\bram\\b|ප්‍රධාන මතක|பிரதான நினைவக|முதன்மை நினைவக', '\\bhard ?(?:disk|drive)|දෘඪ තැටි|வன்தட்டு'],
  ['\\bfull stop|නැවතීමේ තිත|முற்றுப்புள்ளி', '\\bcomma\\b|කොමාව|காற்புள்ளி', '\\bquestion mark|ප්‍රශ්නාර්ථ|வினாக்குறி', '\\bexclamation|විස්මයාදි|வியப்புக்குறி'],
  ['\\bshape\\b|හැඩය|வடிவம்', '\\bvolume\\b|පරිමාව|கனவளவு'], ['\\binside\\b|ඇතුළ|உள்ளே', '\\boutside\\b|පිටත|வெளியே'],
  ['(?<!milli|centi|kilo)\\b(?:grams?|g)\\b|(?<!කිලෝ)ග්‍රෑම්|(?<!கிலோ)கிராம்', '\\bkilo ?grams?\\b|\\bkilos?\\b|\\bkg\\b|කිලෝ(?!මීටර)|கிலோ(?!மீ)', '\\btonn?es?\\b'], ['\\bkilo ?met\\w+|\\bkms?\\b|කිලෝමීටර|கிலோமீற்றர்|கிலோமீட்டர்', '\\bcenti ?met\\w+|\\bcms?\\b|සෙන්ටිමීටර|சென்ரிமீற்றர்|சென்டிமீட்டர்', '\\bmilli ?met\\w+|\\bmm\\b|මිලිමීටර|மில்லிமீற்றர்', '\\bmet(?:er|re)s?\\b|\\bm\\b|(?<!\\p{L}|\\p{M})මීටර|(?<!\\p{L}|\\p{M})(?:மீற்றர்|மீட்டர்)'],
  ['\\bpast\\b|අතීත|இறந்தகால|கடந்தகால', '\\bpresent\\b|වර්තමාන|நிகழ்கால', '\\bfuture\\b|අනාගත|எதிர்கால'], ['\\bvowels?\\b|ස්වර|உயிரெழுத்து', '\\bconsonants?\\b|ව්‍යඤ්ජන|மெய்யெழுத்து'], ['\\bbelief|විශ්වාසය|நம்பிக்கை', '\\bfact\\b|කරුණ|உண்மை'],
  ['\\bsun\\b|සූර්ය|ඉර|சூரிய', '\\bmoon\\b|සඳ|හඳ|சந்திர|நிலா', '\\bearth\\b|පෘථිවි|பூமி'],
] as string[][]).map((f) => f.map((p) => re(p)));

/** One of the 8 directions, or null. Only when exactly one is named. */
const COMPASS: [string, string][] = [['north|uthura|uturu|උතුර\\S*|உத்தர|வடக்\\S*|வடக்கு|vadakku', 'n'], ['south|dakuna|දකුණ\\S*|දකුණු|தெற்\\S*|therku', 's'], ['east|නැගෙනහිර\\S*|கிழக்\\S*|kilakku', 'e'], ['west|බටහිර\\S*|மேற்\\S*|merku', 'w']];
function direction(s: string): string | null {
  const t = ` ${fold(s).replace(/[-,.?!]/g, ' ')} `
    .replace(/ ඊසාන\S*| வடகிழக்\S*/gu, ' ne ').replace(/ වයඹ\S*| வடமேற்\S*/gu, ' nw ').replace(/ ගිනිකොන\S*| தென்கிழக்\S*/gu, ' se ').replace(/ නිරිත\S*| தென்மேற்\S*/gu, ' sw ').replace(/ (north|south) ?(east|west)\S*/g, (_, a: string, b: string) => ` ${a[0]}${b[0]} `);
  const found = [...new Set([...COMPASS.filter(([p]) => re(`(?:^| )(?:${p})(?= |$)`).test(t)).map(([, d]) => d), ...(t.match(/ (?:ne|nw|se|sw)(?= )/g) ?? []).map((d) => d.trim())])];
  return found.length === 1 ? found[0] : null;
}

/** One-word grammar answers: another word of the same row is a different answer, not another spelling. */
const ROWS = ['he she him her his it them they', 'in on at under above over by behind', 'what when who how why which where', 'cloudy sunny rainy windy stormy', 'short tall long big fat taller', 'puppy kitten calf cub duckling chick lamb dog', 'go goes going went gone', 'uncle aunt mother niece grandmother sister', 'children child childs childrens childes', 'are is am was were'].map((x) => new Set(x.split(' ')));
/** "don't" and "dont" are "do not". */
const full = (s: string): string => fold(s).replace(/\b(do|does|did|is|are|was|were)n'?t\b/g, '$1 not').replace(/\b(what|it|he|she|that|where)'s\b/g, '$1 is').replace(/\b(you|they|we)'re\b/g, '$1 are');

const EMPTY = new Set(tokens(`a an the is are am was were be it its this that they them there of in on to for and or so because then we you i he she get gets has have had do does one ones only also some very just will would can called name say said all something must correct right order word
  හරි නිවැරදි පිළිවෙළ සරී சரி சரியான ஒழுங்கு சொல்
  එය ඒ ඒක මේ සහ හා හෝ ය ද වේ යි වන ලෙස එහි එක තමයි තියෙනවා තිබෙනවා தான் அது அவை ஆகும் மற்றும் ஒரு என்பது உள்ளது உள்ளன அதன்`));
const contentOf = (s: string): string[] => [...new Set(tokens(s).filter((t) => !EMPTY.has(t) && !isRoman(t) && !(t.length === 1 && !/\p{N}/u.test(t))))];
/** Grammar lessons ask for one exact form, so a near form is the mistake itself. */
const near = (a: string, b: string, exact: boolean): boolean => a === b || (!exact && (similar(a, b) >= 0.85 || (/^[a-z]/.test(a) && a[0] === b[0] && Math.min(a.length, b.length) >= 5 && (edits(a, b, 1) === 1 || (sound(a).length >= 4 && sound(a) === sound(b))))));

// Not "e.g." or "6.95": a full stop with a space after it ends a sentence.
const sentences = (s: string): string[] => s.split(/(?<=[.!?])\s+/).filter(Boolean);
/** The answer itself, without the reason after it. */
const mainOf = (answer: string): string => sentences(answer)[0].split(/, (?:because|so|with|as in|the spillway|the comma)\b|\bbecause\b|නිසා /)[0];

interface Key { open: boolean; main: string; rest: string; polarity: 'yes' | 'no' | null; numbers: Amount[]; either: boolean; algebra: boolean; next: boolean; ordered: boolean; options: { all: string[]; right: number } | null; twoPart: boolean }

/** "acute, obtuse or reflex" or "(ගයමි, ගයමු)" -> the choices, when exactly one of them is the answer. */
function optionsOf(question: string, main: string): Key['options'] {
  const q = fold(question);
  let all: string[];
  const inBrackets = /\(([^(),]+),\s*([^(),]+)\)/.exec(q);
  if (inBrackets) all = [inBrackets[1], inBrackets[2]];
  else {
    const colon = q.lastIndexOf(':');
    const list = colon >= 0 ? q.slice(colon + 1).replace(/[?.]\s*$/, '') : '';
    const m = /([^:;?]*?),? or ([^:;?.,]+)/.exec(/ or /.test(list) ? list : q);
    if (m) {
      const last = m[2].trim();
      const before = m[1].split(/[.!?] /).at(-1)!.split(',').map((x) => x.trim()).filter(Boolean);
      // The first choice still has the start of the question in front of it.
      const n = Math.max(1, tokens(before.length > 1 ? before[1] : last).length);
      all = [...before.map((x, i) => (i === 0 ? tokens(x).slice(-n).join(' ') : x)), last];
    } else if (list.split(',').length >= 3 && /^which\b/.test(q)) all = list.split(',').map((x) => x.trim());
    else return null;
  }
  const answer = tokens(main);
  // "a"/"an" only counts when it is the only difference.
  const bare = all.map((o) => tokens(o).filter((t) => !/^(?:a|an|the|its)$/.test(t)).join(' '));
  if (new Set(bare).size === bare.length) all = bare; else all = all.map((o) => tokens(o).join(' '));
  const fits = all.map((o) => tokens(o).length > 0 && tokens(o).every((t) => answer.includes(t)));
  return fits.filter(Boolean).length === 1 ? { all, right: fits.indexOf(true) } : null;
}

const keys = new WeakMap<Check, Key>();
export function keyOf(check: Check): Key {
  const known = keys.get(check);
  if (known) return known;
  const { en } = check.answer;
  const q = check.question.en;
  const main = mainOf(en);
  const polarity = /^yes\b/i.test(en) ? 'yes' : /^no\b[.,]/i.test(en) ? 'no' : null;
  const hasNumber = /\d|\b(?:half|thirds?|quarters?|(?:fif|six|seven|eigh|nin|ten|twelf)ths?)\b/.test(main) || /\bhow (?:many|much)\b/i.test(q);
  const algebra = /\b[a-z] (?:plus|minus|times) \d/.test(main);
  const numbers = polarity || algebra || !hasNumber ? [] : amounts(main);
  const key: Key = {
    open: OPEN.test(en) || /\b(?:any (?:one|two|three|different)|describe two|sort these)\b/i.test(`${en} ${q}`) || (/\bsort\b|\bdifferent rectangles\b/i.test(q)),
    main, rest: sentences(en).slice(1).join(' '), polarity, numbers, either: / or /.test(main) && numbers.length > 1, algebra, next: /\bnext two\b/i.test(q), ordered: FOR_ORDER.test(q),
    options: polarity ? null : optionsOf(q, main), twoPart: /,? and (?:what|which|how do|one way|one thing|one that|name)\b/i.test(q) && !/ and how many/i.test(q),
  };
  keys.set(check, key);
  return key;
}

function judgeNumbers(key: Key, check: Check, reply: string): Verdict | null {
  const want = key.numbers;
  let got = amounts(reply);
  if (got.length === 0) {
    const alone: Record<string, number> = { to: 2, too: 2, for: 4, ate: 8, won: 1, tree: 3, free: 3, sex: 6, sicks: 6 };
    const n = alone[tokens(reply).join(' ')];
    if (n === undefined) return null;
    got = [{ value: n, form: 'number' }];
  }
  const inQuestion = amounts(check.question.en);
  const explained = amounts(key.rest);
  const eq = (a: Amount, b: Amount) => same(a.value, b.value);
  // "10:15" is a time only when a time was asked for.
  if (want[0].form === 'ratio') got = got.map((g) => (g.form === 'clock' ? { ...g, form: 'ratio', value: g.top! / g.bottom! } : g));

  // "72 or 90" has not chosen, and "1/8 > 1/5" says more than which one.
  if (!key.either && got.length > 1 && /\bor\b|හෝ|அல்லது/.test(fold(reply))) return UNSURE;
  if (!key.ordered && /[<>]/.test(reply)) return UNSURE;
  if (key.either) {
    const fits = got.filter((g) => want.some((w) => eq(w, g)));
    return fits.length === got.length ? right('number') : fits.length === 0 && got.length === 1 ? wrong('number') : UNSURE;
  }
  if (want.every((w) => inQuestion.some((x) => eq(x, w))) && want.length > 1 && !key.ordered) return null; // "the base is 7 and the index is 2"

  if (/ to the power /.test(key.main)) {
    const [base, power] = want.slice(-2);
    const g = got.filter((x) => !eq(x, want[0]) || eq(x, base) || eq(x, power));
    if (g.length === 1) return eq(g[0], power) ? right('number') : wrong('number');
    return g.length === 2 && eq(g[0], base) ? (eq(g[1], power) ? right('number') : wrong('number')) : UNSURE;
  }
  if (want.length > 1 && /\d[^\d]*(?:,| and )[^\d]*\d|,.*,/.test(key.main)) {
    const uniq = (a: Amount[]) => a.filter((x, i) => a.findIndex((y) => eq(x, y)) === i);
    const [w, g] = [uniq(want), uniq(got)];
    if (g.some((x) => x.unit && !w.some((y) => y.unit === x.unit))) return UNSURE;
    const missing = w.filter((x) => !g.some((y) => eq(x, y))).length;
    const extra = g.filter((x) => !w.some((y) => eq(x, y))).length;
    if (missing === 0 && extra === 0) {
      if (w.length < want.length && got.length < want.length) return UNSURE;
      if (key.next && !w.every((x, i) => eq(x, g[i]))) return nearly('order');
      return key.ordered && !w.every((x, i) => eq(x, g[i])) ? wrong('order') : right(key.ordered ? 'order' : 'all');
    }
    if (missing < w.length) return extra === 0 ? nearly('part') : wrong('extra');
    return g.length >= 1 ? wrong('number') : UNSURE;
  }

  // One amount. Numbers that only repeat the question ("345 divided by 15 is 23") do not count.
  const e = want.at(-1)!;
  const about = got.filter((g) => eq(g, e) || !inQuestion.some((x) => eq(x, g)));
  const hits = about.filter((g) => eq(g, e));
  const others = about.filter((g) => !eq(g, e) && !explained.some((x) => eq(x, g)));
  const last = got.at(-1)!;
  const concluded = got.length > 1 && last === hits.at(-1) && /=|\bso\b|\bequals?\b|\btherefore\b|නිසා|ஆகவே/.test(fold(reply));
  if (hits.length > 0) {
    if (others.length > 0 && !concluded) return UNSURE;
    const g = hits.at(-1)!;
    if (hits.some((h) => h.form === 'fraction' && (h.top !== g.top || h.bottom !== g.bottom)) && !concluded) return UNSURE;
    if (g.untidy) return nearly('simplest');
    if (e.form === 'clock') return g.form === 'clock' ? right('number') : UNSURE;
    if (e.form === 'fraction' || e.form === 'ratio') {
      if (g.form === 'number') return UNSURE;
      if (g.top === e.top && g.bottom === e.bottom) return right('number');
      if (/simpl/i.test(check.question.en)) return nearly('simplest');
      return /denominator|equal to/i.test(check.question.en) ? nearly('form') : right('number');
    }
    if ((g.unit && !e.unit) || g.form === 'clock' || g.form === 'ratio' || (g.form === 'fraction' && g.bottom !== 1)) return UNSURE;
    if (e.unit && !g.unit) return e.as?.includes('+') ? UNSURE : /\bhow many \w+/i.test(check.question.en) || others.length === 0 ? right('number') : UNSURE;
    if (e.unit && g.unit !== e.unit) return nearly('unit');
    // "How many centimetres?" is not answered by "5.2 metres".
    if (e.unit && !e.as!.includes('+') && g.as !== e.as && /\bhow many \w*(?:met|lit|gram)/i.test(check.question.en)) return nearly('unit');
    return right('number');
  }
  if (got.length === 1 || about.length === 1) {
    const g = about.at(-1) ?? last;
    if (e.form === 'clock') {
      const digits = /^\D*(\d{1,2})[. ]?(\d{2})\D*$/.exec(fold(reply));
      if (digits && g.form !== 'clock') return Number(digits[1]) * 60 + Number(digits[2]) === e.value ? right('number') : wrong('number');
      return /p\.?m|night|රෑ|இரவு/.test(fold(reply)) && g.form === 'clock' && same(g.value + 720, e.value) ? nearly('form') : g.form === 'clock' ? wrong('number') : UNSURE;
    }
    if ((e.form === 'fraction' || e.form === 'ratio') && g.form !== 'fraction' && g.form !== 'ratio') return UNSURE;
    if (e.form === 'number' && g.form !== 'number') return UNSURE;
    // 520 metres instead of 520 centimetres: the number was found.
    if (e.unit && g.unit === e.unit && UNIT_FREE(g) !== null && same(UNIT_FREE(g)!, UNIT_FREE(e) ?? NaN)) return nearly('unit');
    // One part of "1 hour 45 minutes", or no unit at all, may only be unfinished.
    if (e.as?.includes('+') && (!g.unit || g.unit !== e.unit)) return UNSURE;
    if (e.unit && g.unit && g.unit !== e.unit) return UNSURE;
    return wrong('number');
  }
  return UNSURE;
}
/** The plain number that was written before its unit. */
const UNIT_FREE = (a: Amount): number | null => {
  if (!a.as || a.as.includes('+')) return a.unit ? null : a.value;
  if (a.unit === 'area') return a.value;
  const u = unitOf(a.as);
  return u ? a.value / u[1] : null;
};

/** Which items of a list the child named, in the child's order. */
function named(items: string[], reply: string): number[] {
  const said = tokens(reply);
  const found: { i: number; at: number }[] = [];
  items.forEach((item, i) => {
    const w = contentOf(item);
    const own = w.filter((x) => !items.some((o, j) => j !== i && contentOf(o).includes(x)));
    const at = own.length ? said.findIndex((s) => own.some((x) => near(s, x, false) && !items.some((o, j) => j !== i && contentOf(o).includes(s)))) : -1;
    if (at >= 0) found.push({ i, at });
  });
  return found.sort((a, b) => a.at - b.at).map((f) => f.i);
}

function judgeWords(key: Key, check: Check, reply: string, exact: boolean, l: TutorLocale): Verdict {
  const main = mainOf(check.answer[l]);
  const question = check.question[l];
  const said = contentOf(reply);
  const raw = tokens(reply);
  if (raw.length === 0) return UNSURE;
  const everything = contentOf(`${check.answer[l]} ${question} ${check.hint[l]}`);
  const odd = said.filter((s) => !everything.some((w) => near(s, w, false)));

  if (l === 'en') {
    const algebra = /\b([a-z]) (plus|minus|times) (\d+)/.exec(fold(main));
    if (algebra) {
      const sum = fold(reply).replace(/\bone hundred\b/g, '100').replace(/\s*[×*]\s*|(?<=[a-z]) x (?=\d)/g, ' times ').replace(/\s*\+\s*/g, ' plus ').replace(/\s*[-−]\s*/g, ' minus ');
      const m = /^\D*?\b([a-z]) (plus|minus|times) (\d+)\b|^\D*?(\d+) (plus) ([a-z])\b/.exec(sum);
      if (!m) return UNSURE;
      const [x, op, n] = m[1] ? [m[1], m[2], m[3]] : [m[6], m[5], m[4]];
      return x !== algebra[1] ? UNSURE : op !== algebra[2] ? wrong('word') : n === algebra[3] ? right('all') : wrong('number');
    }
    // "The shape stays the same" names the right thing and says the opposite about it.
    if (key.options && OPPOSITE.test(reply) && !OPPOSITE.test(main)) return UNSURE;
    if (key.options) {
      const { all, right: r } = key.options;
      const own = all.map((o, i) => tokens(o).filter((t) => !all.some((p, j) => j !== i && tokens(p).includes(t))));
      const chosen = own.map((w, i) => w.length > 0 && w.every((t) => raw.some((s) => near(s, t, true) || (!exact && t.length >= 5 && near(s, t, false) && !own.some((v, j) => j !== i && v.includes(s))))));
      const others = chosen.filter(Boolean).length;
      // "nail" is enough for "iron nail", but half a name is never enough to say that it is wrong.
      const part = own.map((w) => w.some((t) => raw.includes(t)));
      if (!others && part[r] && part.filter(Boolean).length === 1 && raw.length <= 2) return right('choice');
      if (!others && part.some(Boolean)) return UNSURE;
      if (chosen[r] && others === 1) return raw.length <= tokens(all[r]).length + 5 && odd.length <= (own[r].every(isStop) ? 0 : 1) ? right('choice') : UNSURE;
      if (!chosen[r] && others === 1) return raw.length <= 8 ? wrong('choice') : UNSURE;
      if (others > 1) return UNSURE;
    }
  }

  const items = (key.ordered ? sentences(check.answer[l])[0].replace(/[.:].*$/, '').split(/,| සහ | and /) : []).map((x) => x.trim()).filter(Boolean);
  if (items.length >= 3) {
    const got = named(items, reply);
    if (got.length === items.length) return got.every((x, i) => x === i) ? right('order') : wrong('order');
    return UNSURE;
  }

  const spot = [direction(main), direction(reply)];
  if (spot[0] && spot[1] && /direction|දිශාව|திசை/.test(fold(question)) || (spot[0] && spot[1] && /behind you/.test(check.question.en))) return spot[0] === spot[1] ? right('word') : wrong('word');

  if (exact) {
    // "in december" fills the gap of "My birthday is ... December".
    const gap = tokens(question.replace(/\s*\.\.\.\s*/, ` ${main.replace(/[.!?]+$/, '')} `)).join(' ');
    if (/\.\.\./.test(question) && raw.length <= 12 && tokens(main).every((t) => raw.includes(t)) && ` ${gap} `.includes(` ${raw.join(' ')} `)) return right('word');
    const other = (s: string) => tokens(s).filter((t) => !tokens(question).includes(t) && !/^(?:a|an|the)$/.test(t));
    const [w, g] = [other(main), other(reply)];
    if (w.length === 1 && g.length === 1 && w[0] !== g[0] && ROWS.some((x) => x.has(w[0]) && x.has(g[0]))) return wrong('word');
    // A whole sentence is right only when all its small words are right too.
    if (tokens(main).length >= 3 && raw.length >= 3) return tokens(full(main)).join(' ') === tokens(full(reply)).join(' ') ? right('all') : [...tokens(full(main))].sort().join() === [...tokens(full(reply))].sort().join() && key.ordered ? wrong('order') : UNSURE;
  }

  const [inMain, inReply] = [main, reply].map((s) => FAMILIES.map((f) => f.flatMap((p, i) => (p.test(fold(s)) ? [i] : []))));
  let matched = false;
  for (let f = 0; f < FAMILIES.length; f++) {
    const [w, g] = [inMain[f], inReply[f]];
    if (w.length !== 1 || g.length === 0) continue;
    if (g.length > 1) return UNSURE;
    if (g[0] !== w[0]) return said.length <= 6 ? wrong('word') : UNSURE;
    matched = true;
  }

  const asked = contentOf(question);
  // "තේමාව, the theme": the first piece is the whole answer, unless it is a list.
  const core = / and /.test(key.main) || key.ordered ? main : main.split(',')[0];
  const secret = contentOf(core).filter((w) => !asked.includes(w));
  if (secret.length === 0) {
    // "Who jumps further?": the names are in the story before the question.
    const lastQuestion = sentences(question).at(-1)!;
    if (/\bwho\b/i.test(sentences(check.question.en).at(-1)!)) {
      const who = contentOf(core).filter((w) => !contentOf(lastQuestion).some((x) => near(w, x, false)));
      const names = [...new Set((question.match(/\b\p{Lu}\p{L}+/gu) ?? []).map(fold))].filter((w) => !EMPTY.has(w) && !who.includes(w) && !contentOf(lastQuestion).includes(w));
      const [good, bad] = [who.length > 0 && who.every((w) => raw.some((s) => near(s, w, false))), l === 'en' && names.some((w) => raw.some((s) => near(s, w, false)))];
      return good && !bad ? (said.every((s) => everything.some((w) => near(s, w, false))) ? right('choice') : UNSURE) : bad && !good && said.length <= 4 ? wrong('choice') : UNSURE;
    }
    // Everything is already in the question: a sentence to put in order, or a choice.
    const [a, b] = [tokens(main), raw];
    if (a.join(' ') === b.join(' ')) return right(FOR_ORDER.test(check.question.en) || exact ? 'order' : 'choice');
    if (a.length >= 3 && [...a].sort().join(' ') === [...b].sort().join(' ')) return exact ? wrong('order') : UNSURE;
    return UNSURE;
  }
  const covers = secret.filter((w) => raw.some((s) => near(s, w, exact)));
  const strange = said.filter((s) => !everything.some((w) => near(s, w, false)) && !(matched && FAMILIES.some((f, i) => inMain[i].length === 1 && f[inMain[i][0]].test(s))));
  const familyOnly = matched && secret.length <= 2;
  if (covers.length === secret.length || familyOnly) {
    // One shared word is not yet an explanation.
    if (strange.length > 0 || (secret.length < 2 && !matched && /\b(?:why|how (?:do|does|can|should))\b/i.test(check.question.en))) return UNSURE;
    return right('word');
  }
  if (exact && secret.length === 1 && raw.length <= 3 && /\bform\b|\bplural\b|\badverb\b|\bopposite\b|\bfinish\b|\bsay this about\b/i.test(check.question.en)) {
    // A form of the right word, such as "read" for "reading" or "brushs" for "brushes".
    const w = secret[0];
    const form = raw.some((s) => s !== w && (edits(s, w, 2) <= (w.length >= 6 ? 2 : 1) || (Math.min(s.length, w.length) >= 2 && (w.startsWith(s) || s.startsWith(w.slice(0, Math.max(3, w.length - 3)))) && w[0] === s[0])));
    if (form && (l !== 'en' || !raw.some((s) => isStop(s) && s.length > 3))) return wrong('word');
  }
  return UNSURE;
}

/** Judges one try. `subject` matters because grammar lessons want the exact form. */
export function judge(check: Check, reply: string, subject: string): Verdict {
  const key = keyOf(check);
  const exact = subject === 'english' || subject === 'sinhala';
  const heard = (exact ? fold(reply) : asHeard(reply)).trim();
  let text = heard.replace(TAKES_BACK, '');
  for (let before = ''; before !== text; ) { before = text; text = text.replace(exact ? HEDGE_EXACT : HEDGE, ' ').replace(/\s+/g, ' ').replace(/^[\s,.]+/, '').trim(); }
  if (!text) text = heard;
  // An answer that is itself a sentence, such as "What is Ravi doing?", must not lose its words.
  if (exact && LOCALES.some((l) => tokens(mainOf(check.answer[l])).join(' ') === tokens(heard).join(' '))) {
    const raw = reply.trim();
    return /^fix\b/i.test(check.question.en) && !raw.startsWith(mainOf(check.answer.en)) ? UNSURE : right('all');
  }
  if (/^fix\b/i.test(check.question.en) || key.open) return UNSURE;

  const [claim, ...reason] = text.split(BECAUSE);
  const main = claim.replace(/[,\s]+$/, '');

  if (key.polarity) {
    const says = YES.test(text) ? 'yes' : NO.test(text) ? 'no' : null;
    if (!says) return UNSURE;
    const rest = text.replace(YES, '').replace(NO, '').replace(/^[\s,.]+/, '');
    if ((says === 'yes' && NO.test(rest)) || (says === 'no' && YES.test(rest))) return UNSURE;
    if (says !== key.polarity) return wrong('choice');
    if (!LOCALES.some((l) => WHY.test(fold(check.question[l])))) return rest && NOT.test(rest) ? UNSURE : right('choice');
    if (!rest) return nearly('part');
    // The reason must use something that is in the model answer and not already in the question.
    const why = LOCALES.flatMap((l) => { const asked = contentOf(check.question[l]); return contentOf(check.answer[l]).filter((w) => !asked.includes(w) && !YES.test(w) && !NO.test(w)); });
    const numbers = amounts(check.answer.en);
    const fits = contentOf(rest).some((s) => why.some((w) => near(s, w, false))) || (amounts(rest).length > 0 && amounts(rest).every((a) => numbers.some((b) => same(a.value, b.value))));
    return fits ? right('reason') : UNSURE;
  }

  if (!main && reason.length) return UNSURE;
  const negated = NOT.test(main);
  if (key.numbers.length > 0) {
    if (negated) return UNSURE;
    // The whole of it when a sum leads to the answer, only the claim when a reason follows.
    const known = LOCALES.flatMap((l) => contentOf(`${check.answer[l]} ${check.question[l]} ${check.hint[l]}`));
    const talk = contentOf(main).filter((w) => !/\p{N}/u.test(w) && amounts(w).length === 0 && !unitOf(w) && !known.some((k) => near(w, k, false)));
    const v = talk.length > 2 ? UNSURE : judgeNumbers(key, check, main);
    if (v) {
      if (v.is !== 'right' || !key.twoPart) return v;
      const more = contentOf(key.rest).filter((w) => !contentOf(check.question.en).includes(w) && w !== 'equal');
      return more.some((w) => tokens(main).some((s) => near(s, w, false))) ? right('all') : LOCALES.some((l) => contentOf(main).length > 0 && contentOf(sentences(check.answer[l]).slice(1).join(' ')).some((w) => tokens(main).some((s) => near(s, w, false)))) ? right('all') : contentOf(main).filter((w) => !/\d/.test(w) && !contentOf(check.question.en).some((x) => near(w, x, false))).length > 0 ? UNSURE : nearly('part');
    }
    return UNSURE;
  }
  if (negated && !NOT.test(fold(mainOf(check.answer.en)))) return UNSURE;
  if (key.twoPart) return UNSURE;

  // The child may answer in any of the three languages.
  const all = (key.algebra ? (['en'] as const) : LOCALES).map((l) => judgeWords(key, check, main, exact, l));
  const is = (x: Verdict['is']) => all.find((v) => v.is === x);
  if (is('right') && is('wrong')) return UNSURE;
  return is('right') ?? is('nearly') ?? is('wrong') ?? UNSURE;
}
