/** How children really write: spelling, speech-to-text mistakes, Sinhala and Tamil in English letters, everyday words. Not for the browser. */
import { fold, tokens } from './text.ts';

// ---- Spelling ----
/** Edits between two words, a swap of neighbours counting as one. Stops early above `max`. */
export function edits(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      let n = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) n = Math.min(n, before[j - 2] + 1);
      row.push(n);
      best = Math.min(best, n);
    }
    if (best > max) return max + 1;
    [before, last] = [last, row];
  }
  return last[b.length];
}

/** Roughly how an English word sounds: "sirkit" and "circuit" are both "srkt". */
export function sound(word: string): string {
  const s = word
    .replace(/(?:t|s|c|sh)i?(?:on|un)(?=s?$)/, 'sn').replace(/ture(?=s?$)/, 'tr')
    .replace(/ph/g, 'f').replace(/ck/g, 'k').replace(/qu/g, 'k').replace(/x/g, 'ks').replace(/gh/g, '').replace(/^kn/, 'n').replace(/^wr/, 'r').replace(/th/g, 't').replace(/sh|ch/g, 's')
    .replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/z/g, 's').replace(/dg/g, 'j').replace(/g(?=[eiy])/g, 'j');
  return (/^[aeiou]/.test(s) ? 'a' : s[0] ?? '') + s.slice(1).replace(/[aeiouyhw]/g, '').replace(/(.)\1+/g, '$1');
}

/** 0..1: how likely `typed` is a misspelling of the lesson word `known`. Latin letters only. */
export function misspelt(typed: string, known: string, knownSound: string, typedSound: string): number {
  const n = Math.min(typed.length, known.length);
  if (n < 4) return 0;
  const max = n >= 7 ? 2 : 1;
  const d = typed[0] === known[0] || n >= 6 ? edits(typed, known, max) : max + 1;
  if (d === 1) return n >= 5 ? 0.75 : 0.6;
  if (typedSound.length >= 3 && typedSound === knownSound) return 0.72;
  return d <= max ? 0.62 : 0;
}

/** Everyday words that must not be "corrected" into a lesson word. */
const EVERYDAY = new Set(tokens(`match matches phone dress pretty buy best last night movie song sing dance game games play playing player cricket football team food eat pizza rice cook cooking
  make made making take taking tell told time today tomorrow yesterday school home house friend friends father mother brother sister uncle aunt teacher money price color colour favourite favorite
  president king queen country city capital world won win winner lose lost love like likes nice good bad happy angry work works working weird cool funny joke story stories party trip travel bus car
  watch wash went come comes came going goes give gave find found look looking think thought said says asked asks thing things stuff really maybe please sorry minecraft youtube tiktok sweet sweets
  other mother there where these those through again answer answers question questions first second next finish start stop first letter better water winter summer paper pepper letter later later`));
export const isEveryday = (w: string): boolean => EVERYDAY.has(w);

// ---- Sinhala and Tamil in English letters ----
const SI: Record<string, string> = {
  ක: 'k', ඛ: 'k', ග: 'g', ඝ: 'g', ඞ: 'n', ඟ: 'ng', ච: 'c', ඡ: 'c', ජ: 'j', ඣ: 'j', ඤ: 'n', ඥ: 'n', ට: 't', ඨ: 't', ඩ: 'd', ඪ: 'd', ණ: 'n', ඬ: 'nd', ත: 't', ථ: 't', ද: 'd', ධ: 'd', න: 'n', ඳ: 'nd',
  ප: 'p', ඵ: 'p', බ: 'b', භ: 'b', ම: 'm', ඹ: 'mb', ය: 'y', ර: 'r', ල: 'l', ව: 'v', ශ: 's', ෂ: 's', ස: 's', හ: 'h', ළ: 'l', ෆ: 'f',
};
const TA: Record<string, string> = {
  க: 'k', ங: 'n', ச: 's', ஞ: 'n', ட: 't', ண: 'n', த: 't', ந: 'n', ப: 'p', ம: 'm', ய: 'y', ர: 'r', ல: 'l', வ: 'v', ழ: 'l', ள: 'l', ற: 'r', ன: 'n', ஜ: 's', ஷ: 's', ஸ: 's', ஹ: 'k',
};
const VOWELS: Record<string, string> = {
  අ: 'a', ආ: 'a', ඇ: 'a', ඈ: 'a', ඉ: 'i', ඊ: 'i', උ: 'u', ඌ: 'u', ඍ: 'ru', එ: 'e', ඒ: 'e', ඓ: 'ai', ඔ: 'o', ඕ: 'o', ඖ: 'au', අං: 'an',
  'ා': 'a', 'ැ': 'a', 'ෑ': 'a', 'ි': 'i', 'ී': 'i', 'ු': 'u', 'ූ': 'u', 'ෘ': 'ru', 'ෙ': 'e', 'ේ': 'e', 'ෛ': 'ai', 'ො': 'o', 'ෝ': 'o', 'ෞ': 'au', 'ං': 'n', 'ඃ': '',
  அ: 'a', ஆ: 'a', இ: 'i', ஈ: 'i', உ: 'u', ஊ: 'u', எ: 'e', ஏ: 'e', ஐ: 'ai', ஒ: 'o', ஓ: 'o', ஔ: 'au',
  'ா': 'a', 'ி': 'i', 'ீ': 'i', 'ு': 'u', 'ூ': 'u', 'ெ': 'e', 'ே': 'e', 'ை': 'ai', 'ொ': 'o', 'ோ': 'o', 'ௌ': 'au',
};
const single = (s: string) => s.replace(/(.)\1+/g, '$1');

/** A Sinhala or Tamil word as a plain sound skeleton in English letters: "භාගය" -> "bagaya". */
export function skeleton(word: string): string {
  const letters = [...word];
  let out = '';
  letters.forEach((c, i) => {
    const consonant = SI[c] ?? TA[c];
    if (consonant === undefined) { out += VOWELS[c] ?? ''; return; }
    const next = letters[i + 1] ?? '';
    out += consonant + (next === '\u0DCA' || next === '\u0BCD' || (VOWELS[next] !== undefined && /\p{M}/u.test(next) && next !== 'ං') ? '' : 'a');
  });
  return single(out);
}
const latin = (w: string) => w.replace(/aa+|ae/g, 'a').replace(/ee+|ii+/g, 'i').replace(/oo+|uu+/g, 'u').replace(/([tdkgbpsc])h/g, '$1').replace(/w/g, 'v').replace(/z/g, 's').replace(/x/g, 'ks');
/** The same skeleton for what a child typed. Tamil has one letter for k/g, t/d and p/b. */
export const typedSinhala = (w: string): string => single(latin(w).replace(/q/g, 'k'));
export const typedTamil = (w: string): string => single(latin(w.replace(/zh/g, 'l').replace(/ch/g, 's')).replace(/[gh]/g, 'k').replace(/d/g, 't').replace(/b/g, 'p').replace(/[cj]/g, 's'));

/** 0..1 for two skeletons. Endings change a lot, so a shared beginning counts. */
export function sameSkeleton(typed: string, known: string): number {
  if (typed === known) return typed.length >= 3 ? 0.95 : 0;
  const n = Math.min(typed.length, known.length);
  if (n < 4) return 0;
  let p = 0;
  while (p < n && typed[p] === known[p]) p++;
  if (p === n && Math.abs(typed.length - known.length) <= 5) return 0.85;
  if (n >= 5 && edits(typed, known, 1) === 1) return 0.75;
  if (n >= 8 && edits(typed, known, 2) === 2) return 0.65;
  return p >= 4 && p >= n * 0.7 ? 0.6 : 0;
}

/** Small words of Sinhala and Tamil in English letters. They say which language it is, and nothing about the topic. */
const ROMAN = new Set(tokens(`kohomada kohomeda kohoma mokakda mokadda mokada mokak monawada monavada monwada mona kiyanne kiyannee kiyanna kiyala kiyana kiyn karanne karanna karana wenne venne wenasa venasa hadanne hadenne
  gana ganna saha eka ekak ekata eke ewa eva athi ge denna denawada mata mama oya oyata mage api meka eeka wada nedda neda da puluwanda therenne therunne na naha nehe ne danne aayeth ayeth ayet thawa tawa udaharanayak udaharana wala walata
  eppadi epadi yeppadi enna yenna endral endraal enral endal enrale enru patri pathi sollunga sollu solunga solli seivathu seyvathu seiyarathu varuthu varum irukku iruku ithu athu ethu en yen ethanai oru enakku ennaku naan nan unga ungal
  puriyala puriyavillai marupadi meendum innum inoru innoru uthaaranam utharanam udaranam paadu padu paattu pattu heta yanawa yanava enawa giya theriyala theriyathu pannrathu panrathu pannurathu vithiyasam vendum kudunga kudu thaanga uruvaakirathu uruvakirathu`));
export const isRoman = (w: string): boolean => ROMAN.has(w);

/** Other words that say nothing about the topic, in talk rather than in writing. */
const CHATTER = new Set(tokens(`um uh umm er hmm so like really actually just sir miss madam teacher class classroom today yesterday homework exam said told asked call called calls thing things stuff something someone somebody anything
  know knew forgot remember difference different between kind sort type types word words name use used using way work works happen happens happened tell want wanted wants find found look looks see put puts doing done make makes made
  im ive dont didnt doesnt cant isnt whats hows thats wheres wat wot wht pls plz u r ur cos coz because then when while maybe also only one ones two bit lot always never still ever easy hard tomorrow trip get gets got goes comes
  මොකද්ද මොකෙන්ද කවුද කොහෙද කීයද වෙනස අතර කියන්නෙ හැටි අද පන්තියේ ගුරුතුමිය කිව්වා ටිකක් එහෙම කරපු දේවල්
  என்ன எப்படி எத்தனை வித்தியாசம் செய்வது வருது இன்று வகுப்பில் டீச்சர் சொன்னார் என்று பண்றது அப்படி கொஞ்சம் நடக்கிறது விளங்கவில்லை`));
export const isChatter = (w: string): boolean => CHATTER.has(w) || isRoman(w);

// ---- What speech-to-text hears ----
const HEARD: [RegExp, string][] = [
  [/\bfactions?\b/g, 'fraction'], [/\bangels?\b/g, 'angle'], [/\ba cute (?=angle)/g, 'acute '], [/\bdenominate her\b/g, 'denominator'], [/\bnew merator\b/g, 'numerator'],
  [/\bads?\b(?= )/g, 'add'], [/\bwon (?=half|third|quarter|fourth|fifth|sixth|seventh|eighth|ninth|tenth)/g, 'one '], [/\b(?:too|to) (?=thirds|fifths|sevenths|ninths|quarters)/g, 'two '],
  [/\bfossil fools?\b/g, 'fossil fuel'], [/\bfood change\b/g, 'food chain'], [/\bthe wait of\b/g, 'the weight of'], [/\bsells? (?=and (?:a )?bulb|in a torch)/g, 'cell '], [/\bkiller (?=grams?|met)/g, 'kilo'],
  [/\bsent (?:a|i) ?met(?:er|re)s?\b/g, 'centimetre'], [/\b(?:hard|soft) wear\b/g, 'software'], [/\bpro nouns?\b/g, 'pronoun'], [/\bflour (?=chart)/g, 'flow '],
];
export const asHeard = (s: string): string => HEARD.reduce((out, [re, to]) => out.replace(re, to), fold(s));

// ---- Everyday words for a topic ----
/** What the child says -> words that are in the lessons. */
const MEANS: [RegExp, string][] = ([
  ['\\bbottom number', 'denominator'], ['\\btop number', 'numerator'], ['\\bnumbers? (?:on )?(?:the )?top and (?:the )?bottom', 'fraction numerator denominator'], ['\\bover (?:three|four|five|six|eight|ten)\\b', 'fraction'],
  ['\\b(?:shar(?:e|es|ing)|split|give) .*\\b(?:with|between|among|equally|out)\\b|\\bwhen i share\\b|\\bleft ?overs?\\b', 'divide division remainder'], ['\\btak(?:e|ing) away|\\btook away', 'subtract subtraction'], ['\\bplus(?:s?ing)?\\b|\\bput together\\b', 'add addition'], ['\\btimes(?:ing)?\\b', 'multiply'],
  ['\\b(?:far|way|long|length|distance) (?:it is )?(?:all )?(?:a)?round\\b|\\baround (?:the )?(?:outside|edge)\\b', 'perimeter length'], ['\\bspace\\b.*\\b(?:floor|cover|takes?|inside|flat)|\\b(?:floor|cover)\\b.*\\bspace\\b', 'area'],
  ['\\bhow (?:heavy|much does it weigh)\\b', 'mass weigh'], ['\\bhow tall\\b', 'height length'], ['\\bcorners? (?:does|of) (?:a |the )?(?:cube|box|cuboid)', 'vertices vertex'],
  ['\\b(?:zeros?|noughts?) in (?:a |one )?(?:million|thousand|billion)', 'million place'], ['\\bcomes? next\\b|\\bnext (?:one|number)\\b', 'next number pattern'], ['\\b(?:below|under|less than) (?:zero|nought)', 'negative'], ['\\bminus (?:\\d|one|two|three|four|five|six|seven|eight|nine|ten)', 'negative integer'],
  ['\\bline up the (?:dots|points)\\b|\\bnumbers? with (?:a )?(?:dot|point)', 'decimal point'], ['\\bletters? (?:in|for|instead)\\b.*\\b(?:maths?|number)|\\bx in maths?\\b|\\b[xyn] mean', 'algebra letter symbol'], ['\\bnumber in place of (?:a |the )?letter|\\binstead of (?:a |the )?letter', 'substitute substitution expression'],
  ['\\b(?:things?|stuff|items?) (?:in|into|in to) groups?\\b', 'group sorting selection'], ['\\bgraph (?:is )?(?:tell|show|say|mean)', 'read graph interpret'], ['\\bflat shapes?\\b|\\bpushed (?:to|on) one side', 'shape parallelogram'],
  ['\\balive\\b|\\bliving\\b', 'living alive'], ['\\bgrow\\b|\\bbab(?:y|ies)\\b', 'growth baby'], ['\\bplants? (?:make|get|cook)|\\b(?:make|makes|making) (?:their |its |own )*food\\b', 'photosynthesis plant food'], ['\\bair\\b.*\\b(?:thing|stuff|something)\\b', 'matter air'],
  ['\\beats? (?:both )?(?:meat|animals|plants?|grass|everything)', 'eats herbivore carnivore omnivore'], ['\\bmeat and plants|\\bplants and (?:meat|animals)', 'omnivore'], ['\\bwho eats who|\\bwhat eats what', 'food chain'], ['\\bsee through\\b', 'transparent light'], ['\\bdark(?:ness)?\\b', 'light shadow'],
  ['\\bhear\\b', 'hearing sound'], ['\\bpush(?:es|ing)? (?:each other|apart|away)|\\bpush\\b.*\\bmagnet|\\bmagnet.*\\bpush', 'repel poles'], ['\\bstick(?:s|ing)? (?:to|on)\\b', 'attract'], ['\\b(?:light|lamp|bulb) (?:up|on|off|go|come)', 'bulb'], ['\\bgap\\b.*\\b(?:bulb|light|wire)|\\b(?:bulb|light|wire)\\b.*\\bgap\\b', 'circuit path'], ['\\bbicycle\\b.*\\blight|\\blight\\b.*\\bbicycle', 'dynamo'], ['\\btorch\\b', 'torch battery cell'],
  ['\\bwheel|\\bspins?\\b', 'turning'], ['\\bunder (?:the )?ground\\b', 'ground water'], ['\\bsalty\\b', 'salt sea water'], ['\\bhot(?:ter)?\\b.*\\b(?:ice|melt|water)|\\bboil|\\bmelt', 'heat melting'], ['\\bmeasure (?:the )?wind', 'wind anemometer vane'],
  ['\\btype (?:with|on)\\b', 'keyboard typing'], ['\\b(?:computer )?lab\\b', 'computer laboratory rules'], ['\\brecord my\\b', 'record sound'], ['\\bwon (?:a )?(?:prize|money|lottery)|\\bstrange (?:message|email)', 'scam suspicious message'], ['\\bstrangers?\\b', 'stranger online'],
  ['\\b(?:the )?past (?:tense )?(?:of|form)\\b|\\bhappened yesterday', 'past tense yesterday'], ['\\badd ing\\b|\\bwith ing\\b', 'ing present continuous'], ['\\bask (?:to|if i can) go\\b|\\bcan i go\\b|\\bpermission', 'permission may'], ['\\bopposites?\\b', 'opposite antonyms'],
  ['\\bcapitals? letters?|\\bbig letters?', 'capital letters'], ['\\bbaby (?:cat|dog|cow|goat|animal)', 'baby animals kitten puppy'], ['\\b(?:on|in|at) (?:monday|sunday|tuesday|wednesday|thursday|friday|saturday|january|december|night|the morning)', 'days months time words'], ['\\ba or an\\b|\\ban or a\\b', 'determiners egg'],
  ['\\b(?:this|that|these|those) (?:and|or) (?:this|that|these|those)\\b', 'this these that those'], ['\\b(?:can|be) (?:be )?divided? by \\d', 'divisible factor multiple'],
  ['\\bdo and does\\b|\\bdo or does\\b', 'simple present does'], ['\\b(?:is|am) (?:and|or|saha) are\\b', 'am is are'], ['\\b(?:give|giving|do|doing) (?:a )?(?:speech|talk)', 'speech stage fright'], ['\\bbirthday card', 'greeting card message'],
  // Sinhala and Tamil everyday words
  ['\\b(?:half|thirds?|quarters?|fifths?|sixths?|sevenths?|eighths?|ninths?|tenths?)\\b.*\\b(?:plus|minus|add|and|take)\\b.*\\b(?:half|thirds?|quarters?|fifths?|sixths?|sevenths?|eighths?|ninths?|tenths?)\\b', 'fraction denominators different'], ['\\bkavi (?:liyan|hadan)|කවි(?:යක්)? (?:ලියන|හදන)', 'කවි ලිවීම'],
  ['බෙදා ?(?:ගන්න|දෙන)|බෙදන්න', 'බෙදීම'], ['බල්බ\\S* .*(?:පත්තු|දැල්)', 'පරිපථය බල්බය'], ['වැස්ස\\S* මනි', 'වර්ෂාමානය'], ['සත්තු\\S* .*කන|කන දේවල්', 'සතුන්ගේ ආහාර මාංසභක්ෂක'], ['න සහ ණ|ල සහ ළ|න ද ණ ද', 'න ණ භේදය'], ['යට (?:තියෙන|ඇති)?', 'යට හරය'], ['උඩ (?:තියෙන|ඇති)', 'ලවය'], ['වටේ (?:දුර|දිග)', 'පරිමිතිය'], ['ලියුම', 'ලිපිය'], ['ලොකු(?:ම)? අකුර', 'capital'],
  ['ආ?යෙත් (?:කියන්න|පැහැදිලි)', ''], ['ஆவியா|சூடாக்கினால்|கொதிக்க', 'வெப்பம் நீராவி கொதித்தல்'], ['தாவரங்கள்.*உணவு|உணவு தயாரி', 'ஒளித்தொகுப்பு தாவரம்'], ['பகிர்ந்து|பங்கிடு', 'வகுத்தல்'], ['லீட்டர', 'லீற்றர் லிட்டர்'], ['சுத்தி அளவு|சுற்றி உள்ள தூரம்', 'சுற்றளவு'],
  ['ஆங்கில\\S*.*நேற்று|நேற்று.*ஆங்கில', 'past tense yesterday'], ['ඉංග්‍රීසි\\S*.*ඊයේ|ඊයේ.*ඉංග්‍රීසි', 'past tense yesterday'],
] as [string, string][]).map(([p, to]) => [new RegExp(p.replace(/[\u200C\u200D]/g, '').normalize('NFC'), 'u'), to]);

/** Sums written with signs name their topic too: "3/4 + 1/8" is about adding fractions. */
function fromSigns(s: string): string {
  const out: string[] = [];
  const op = /\d\s*(?:[-+−x×*÷]|plus|minus|and)\s*\d/.test(s);
  const doing = /\+|\bplus\b/.test(s) ? 'add' : /\d\s*[-−]\s*\d|\bminus\b/.test(s) ? 'subtract' : /[x×*]\s*\d/.test(s) ? 'multiply' : /÷/.test(s) ? 'divide' : '';
  if (/\d+\s*\/\s*\d+/.test(s)) {
    const under = new Set([...s.matchAll(/\d+\s*\/\s*(\d+)/g)].map((m) => m[1]));
    out.push('fraction', doing, ...(op && under.size > 1 ? ['denominators', 'different'] : []));
  } else if (/\d+\.\d+/.test(s)) out.push('decimal', doing);
  else if (/\b(?:[01]?\d|2[0-4]):[0-5]\d\b/.test(s)) out.push('time', 'clock');
  else if (/\d+\s*:\s*\d+/.test(s)) out.push('ratio');
  else if (/\d\s*\^\s*\d/.test(s)) out.push('power');
  else if ((s.match(/\d+/g) ?? []).length >= 4) out.push('pattern', 'next');
  else if (op && doing) out.push(doing, 'addition');
  return out.join(' ');
}

/** Extra topic words for what was said, for finding a lesson and the right part of it. */
export const meant = (heard: string): string[] => [...new Set(tokens([...MEANS.filter(([re]) => re.test(heard)).map(([, to]) => to), fromSigns(heard)].join(' ')))];

/** Which subject the child names, if any. */
const SUBJECT: [RegExp, 'maths' | 'science' | 'sinhala' | 'english' | 'ict'][] = [
  [/\bin (?:the )?english\b|\benglish\b|ඉංග්රීසි|ආංග්ල|ஆங்கில/u, 'english'], [/\bsinhala\b|සිංහල|சிங்கள/u, 'sinhala'], [/\bmaths?\b|\bsums?\b|ගණිත|கணித/u, 'maths'], [/\bscience\b|විද්යාව|விஞ்ஞான|அறிவியல்/u, 'science'],
  [/\bcomputers?\b|\bict\b|\bparigana|පරිගණක|கணினி|\bkanini/u, 'ict'],
];
export const subjectNamed = (heard: string) => SUBJECT.find(([re]) => re.test(heard))?.[1];
