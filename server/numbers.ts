/** Reads the numbers in what a child writes or says, in digits or words, in English, Sinhala and Tamil (also in English letters). */
import { fold } from './text.ts';

export type Dim = 'time' | 'length' | 'mass' | 'volume' | 'money' | 'area';
export interface Amount {
  /** In the smallest sense that can be compared: minutes, centimetres, grams, millilitres, or the plain number. */
  value: number;
  unit?: Dim;
  /** The unit words as written, such as "cm" or "h+min". */
  as?: string;
  /** How it was written, when that matters. */
  form: 'number' | 'fraction' | 'ratio' | 'clock';
  top?: number; bottom?: number;
  /** "3 hours 80 minutes": the small unit should have been carried over. */
  untidy?: boolean;
}

type Tok = { n: number; ord?: boolean; raw: string } | { n?: undefined; w: string };

const NUM = new Map<string, number>();
/** "...ths" words, and the Sinhala and Tamil "out of N" forms: "තුනෙන්", "மூன்றில்". */
const PARTS = new Map<string, number>();
const put = (map: Map<string, number>, words: string, n: number) => { for (const w of words.split(' ')) map.set(fold(w), n); };
'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ').forEach((w, i) => put(NUM, w, i));
put(NUM, 'nought nil', 0);
'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ').forEach((w, i) => put(NUM, w, (i + 2) * 10));
put(NUM, 'fourty', 40);
([[2, 'half halves halfs'], [3, 'third thirds'], [4, 'quarter quarters fourth fourths'], [5, 'fifth fifths'], [6, 'sixth sixths'], [7, 'seventh sevenths'], [8, 'eighth eighths eigth eigths'], [9, 'ninth ninths nineth nineths'], [10, 'tenth tenths'], [12, 'twelfth twelfths twelth twelths'], [100, 'hundredth hundredths']] as const).forEach(([n, w]) => put(PARTS, w, n));

// Sinhala: every number with the endings children use.
([[1, 'එක', 'එකෙන්'], [2, 'දෙක', 'දෙකෙන්'], [3, 'තුන', 'තුනෙන්'], [4, 'හතර', 'හතරෙන්'], [5, 'පහ', 'පහෙන්'], [6, 'හය', 'හයෙන්'], [7, 'හත', 'හතෙන්'], [8, 'අට', 'අටෙන්'], [9, 'නවය', 'නවයෙන්'], [9, 'නමය', 'නමයෙන්'], [10, 'දහය', 'දහයෙන්'], [11, 'එකොළහ', 'එකොළහෙන්'], [12, 'දොළහ', 'දොළහෙන්'],
  [13, 'දහතුන', ''], [14, 'දහහතර', ''], [15, 'පහළොව', ''], [15, 'පහලොව', ''], [16, 'දහසය', ''], [17, 'දහහත', ''], [18, 'දහඅට', ''], [19, 'දහනවය', ''], [20, 'විස්ස', ''], [30, 'තිහ', ''], [40, 'හතළිහ', ''], [50, 'පනහ', ''], [60, 'හැට', ''], [70, 'හැත්තෑව', ''], [80, 'අසූව', ''], [90, 'අනූව', ''], [100, 'සියය', ''], [1000, 'දහස', ''], [1000, 'දාහ', '']] as [number, string, string][])
  .forEach(([n, w, of]) => { put(NUM, `${w} ${w}යි ${w}ක් ${w}කි ${w}ද ${w}මයි`, n); if (of) { put(PARTS, of, n); } });
put(PARTS, 'බාගය බාගයක් බාගයයි', 2);
([[20, 'විසි'], [30, 'තිස්'], [40, 'හතළිස්'], [50, 'පනස්'], [60, 'හැට'], [70, 'හැත්තෑ'], [80, 'අසූ'], [90, 'අනූ']] as [number, string][]).forEach(([t, w]) => {
  put(NUM, w, t);
  ([[1, 'එක'], [2, 'දෙක'], [3, 'තුන'], [4, 'හතර'], [5, 'පහ'], [6, 'හය'], [7, 'හත'], [8, 'අට'], [9, 'නවය']] as [number, string][]).forEach(([u, x]) => put(NUM, ['', 'යි', 'ක්'].map((e) => w + x + e).join(' '), t + u));
});
// Sinhala and Tamil in English letters
([[1, 'eka ekai ekak', 'eken'], [2, 'deka dekai dekak', 'deken'], [3, 'thuna thunai tunai thunak', 'thunen tunen'], [4, 'hathara hatara hatharai hatharak', 'hatharen hataren'], [5, 'paha pahai pahak', 'pahen'], [6, 'haya hayai hayak', 'hayen'], [7, 'hatha hathai hathak', 'hathen haten'], [8, 'ata atai atak', 'aten'], [9, 'navaya nawaya namaya navayai nawayai namayai', 'navayen nawayen namayen'], [10, 'dahaya dahayai', 'dahayen'],
  [1, 'onru ondru onnu', 'onril ondril'], [2, 'irandu rendu randu', 'irandil rendil'], [3, 'moonru moondru moonu munru mundru', 'moonril moondril moonil munril'], [4, 'naangu naanku nangu naalu nalu', 'naangil nangil naalil'], [5, 'ainthu aindhu anju', 'ainthil aindhil anjil'], [6, 'aaru aru', 'aaril aril'], [7, 'ezhu elu', 'ezhil elil'], [8, 'ettu', 'ettil'], [9, 'onpathu ombathu onbathu', 'onpathil ombathil'], [10, 'paththu pathu', 'paththil pathil']] as [number, string, string][])
  .forEach(([n, w, of]) => { put(NUM, w, n); put(PARTS, of, n); });
// Tamil
([[1, 'ஒன்று ஒன்னு ஒண்ணு', 'ஒன்றில்'], [2, 'இரண்டு ரெண்டு', 'இரண்டில்'], [3, 'மூன்று மூணு', 'மூன்றில்'], [4, 'நான்கு நாலு', 'நான்கில்'], [5, 'ஐந்து அஞ்சு', 'ஐந்தில்'], [6, 'ஆறு', 'ஆறில்'], [7, 'ஏழு', 'ஏழில்'], [8, 'எட்டு', 'எட்டில்'], [9, 'ஒன்பது', 'ஒன்பதில்'], [10, 'பத்து', 'பத்தில்'], [11, 'பதினொன்று', ''], [12, 'பன்னிரண்டு பன்னிரெண்டு', 'பன்னிரண்டில்'],
  [13, 'பதின்மூன்று', ''], [14, 'பதினான்கு', ''], [15, 'பதினைந்து', ''], [16, 'பதினாறு', ''], [17, 'பதினேழு', ''], [18, 'பதினெட்டு', ''], [19, 'பத்தொன்பது', ''], [20, 'இருபது', ''], [30, 'முப்பது', ''], [40, 'நாற்பது', ''], [50, 'ஐம்பது', ''], [60, 'அறுபது', ''], [70, 'எழுபது', ''], [80, 'எண்பது', ''], [90, 'தொண்ணூறு', ''], [100, 'நூறு', ''], [1000, 'ஆயிரம்', '']] as [number, string, string][])
  .forEach(([n, w, of]) => { put(NUM, w, n); if (of) put(PARTS, of, n); });
([[20, 'இருபத்'], [30, 'முப்பத்'], [40, 'நாற்பத்'], [50, 'ஐம்பத்'], [60, 'அறுபத்'], [70, 'எழுபத்'], [80, 'எண்பத்'], [90, 'தொண்ணூற்']] as [number, string][]).forEach(([t, w]) => {
  put(NUM, `${w}து ${w}தி ${w}றி`, t);
  ([[1, 'தொன்று'], [2, 'திரண்டு'], [3, 'துமூன்று திமூன்று'], [4, 'துநான்கு திநான்கு'], [5, 'தைந்து'], [6, 'தாறு'], [7, 'தேழு'], [8, 'தெட்டு'], [9, 'தொன்பது']] as [number, string][]).forEach(([u, x]) => put(NUM, x.split(' ').map((e) => w + e).join(' '), t + u));
});
const OF_LOCAL = /[\u0D80-\u0DFF\u0B80-\u0BFF]|^(?:eken|deken|\w+(?:en|il))$/;
/** Thousands and so on multiply what came before. */
const BIG = new Map<string, number>();
put(BIG, 'hundred hundreds සියය සිය நூறு', 100); put(BIG, 'thousand thousands දහස් දහස දාහ ஆயிரம் ஆயிரத்து', 1000); put(BIG, 'million millions මිලියන මිලියනය මිලියනයි மில்லியன்', 1e6); put(BIG, 'billion billions බිලියන பில்லியன்', 1e9);
const FEW = /^(?:හතර|පන්|හය|හත්|අට|නව|දෙ|තුන්|එක්)$/;

const UNITS = new Map<string, [Dim, number, string]>();
const unit = (words: string, d: Dim, f: number, name: string) => { for (const w of words.split(' ')) UNITS.set(fold(w), [d, f, name]); };
unit('hour hours hr hrs h පැය පැයයි පැයක් மணி மணித்தியாலம் மணித்தியாலங்கள் மணிநேரம் paya', 'time', 60, 'h'); unit('minute minutes min mins මිනිත්තු විනාඩි මිනිත්තුවයි நிமிடம் நிமிடங்கள் winadi', 'time', 1, 'min'); unit('second seconds sec secs තත්පර செக்கன்', 'time', 1 / 60, 's');
unit('mm millimetre millimetres millimeter millimeters මිලිමීටර மில்லிமீற்றர் மில்லிமீட்டர்', 'length', 0.1, 'mm'); unit('cm cms centimetre centimetres centimeter centimeters සෙන්ටිමීටර සෙමී சென்ரிமீற்றர் சென்டிமீட்டர் சென்டிமீற்றர்', 'length', 1, 'cm'); unit('m metre metres meter meters මීටර මීටරයි மீற்றர் மீட்டர்', 'length', 100, 'm'); unit('km kms kilometre kilometres kilometer kilometers කිලෝමීටර කිමී கிலோமீற்றர் கிலோமீட்டர்', 'length', 1e5, 'km');
unit('g gram grams gm gms gramme grammes ග්‍රෑම් ග්‍රෑමය கிராம்', 'mass', 1, 'g'); unit('kg kgs kilo kilos kilogram kilograms කිලෝ කිලෝග්‍රෑම් කිලෝග්‍රෑමය கிலோ கிலோகிராம்', 'mass', 1000, 'kg');
unit('ml millilitre millilitres milliliter milliliters මිලිලීටර மில்லிலீற்றர் மில்லிலிட்டர் மில்லிலீட்டர்', 'volume', 1, 'ml'); unit('l litre litres liter liters ලීටර ලීටරයි லீற்றர் லிட்டர் லீட்டர்', 'volume', 1000, 'l');
unit('rupee rupees rs රුපියල් රුපියල් රු ரூபா ரூபாய்', 'money', 1, 'rs');
export const unitOf = (word: string): [Dim, number, string] | undefined => UNITS.get(fold(word));
const SQUARE = /^(?:square|sq|squared|වර්ග|சதுர)$/;
const MINUS = /^(?:minus|negative|සෘණ|ඍණ|மறை)$/;
const POINT = /^(?:point|දශම|தசம்|dashama|thasam)$/;

function lex(text: string): Tok[] {
  let s = fold(text).replace(/[−–—]/g, '-').replace(/½/g, ' 1/2 ').replace(/¼/g, ' 1/4 ').replace(/¾/g, ' 3/4 ')
    .replace(/\b(mm|cm|km|m) ?(?:²|\^ ?2|2\b)/g, 'sq $1').replace(/(?<=\d)(mm|cm|km|m) ?(?:²|\^ ?2|2\b)/g, ' sq $1').replace(/\ban? (?=(?:hour|litre|liter|kilo|kilogram|metre|meter|minute)\b)/g, '1 ');
  s = s.replace(/(?<![\d,.])(\d{1,3}(?:,\d{3})+)(?![\d,])/g, (m) => m.replace(/,/g, '')).replace(/(?<![\d.])(\d{1,3}(?: 000| \d{3}){2,})(?! ?\d)/g, (m) => m.replace(/ /g, ''));
  const out: Tok[] = [];
  // "-3" is a negative number, "5 - 3" and "5-3" are sums. A Sinhala ending on a number ("4යි") says nothing.
  for (const m of s.matchAll(/((?:(?<=^|[\s,;(])-(?=\d))?\d+(?:\.\d+)?)(?:(st|nd|rd|th)\b|[\u0D80-\u0DFF]{1,4}(?![\u0D80-\u0DFF]))?|[\p{L}][\p{L}\p{M}']*|[-+=/:x×*÷,]/gu)) {
    if (m[1] !== undefined) out.push({ n: Number(m[1]), raw: m[1], ord: m[2] !== undefined });
    else out.push({ w: m[0] });
  }
  return out;
}
const isN = (t: Tok | undefined): t is { n: number; ord?: boolean; raw: string } => t !== undefined && t.n !== undefined;
const word = (t: Tok | undefined): string => (t !== undefined && t.n === undefined ? t.w : '');

/** Number words become numbers: "three thousand seven hundred" -> 3700, "six point nine five" -> 6.95. */
function joinWords(toks: Tok[]): Tok[] {
  const out: Tok[] = [];
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    const small = (x: Tok | undefined): number | undefined => (isN(x) ? undefined : NUM.get(word(x)));
    let v = isN(t) ? t.n : small(t);
    const stem = !isN(t) && FEW.test(t.w) && BIG.has(word(toks[i + 1]));
    if (stem) v = { හතර: 4, පන්: 5, හය: 6, හත්: 7, අට: 8, නව: 9, දෙ: 2, තුන්: 3, එක්: 1 }[word(t)] ?? v;
    if (v === undefined) { out.push(t); continue; }
    if (isN(t) && !BIG.has(word(toks[i + 1])) && !POINT.test(word(toks[i + 1]))) { out.push(t); continue; }
    let total = 0;
    let current = v;
    let j = i + 1;
    let words = !isN(t);
    for (; j < toks.length; j++) {
      const w = word(toks[j]);
      const big = BIG.get(w);
      if (big !== undefined) { if (big === 100) current = (current || 1) * 100; else { total += (current || 1) * big; current = 0; } words = true; continue; }
      const next = small(toks[j]);
      const digits = isN(toks[j]) ? (toks[j] as { n: number }).n : undefined;
      // "twenty three", "seven hundred five", but never "one two three"
      if (next !== undefined && words && next > 0 && ((current % 100 >= 20 && current % 10 === 0 && next < 10) || (current % 100 === 0 && next < 100 && (current > 0 || total > 0)))) { current += next; continue; }
      if (digits !== undefined && total > 0 && current === 0 && digits < 1e6) { current = digits; continue; }
      if ((w === 'and' || (w === ',' && total > 0)) && (current % 100 === 0 && (current > 0 || total > 0)) && (small(toks[j + 1]) !== undefined || (isN(toks[j + 1]) && total > 0))) continue;
      break;
    }
    let value = total + current;
    if (POINT.test(word(toks[j]))) {
      let decimals = '';
      let k = j + 1;
      for (; k < toks.length; k++) { const x = toks[k]; const d = isN(x) ? x.raw : small(x)?.toString(); if (d === undefined || !/^\d+$/.test(d)) break; decimals += d; if (d.length > 1) { k++; break; } }
      if (decimals) { value = Number(`${value}.${decimals}`); j = k; }
    }
    out.push({ n: value, raw: String(value) });
    i = j - 1;
  }
  return out;
}

/** All amounts, in the order they were said. */
export function amounts(text: string): Amount[] {
  const t = joinWords(lex(text));
  const part = (x: Tok | undefined): number | undefined => (isN(x) ? (x.ord ? x.n : undefined) : PARTS.get(word(x)));
  // Sinhala puts the unit first ("පැය 4"), English and Tamil put it after.
  const firstUnit = t.findIndex((x) => !isN(x) && UNITS.has(word(x)));
  const firstNumber = t.findIndex((x) => isN(x));
  const before = firstUnit >= 0 && firstUnit < firstNumber && (/[\u0D80-\u0DFF]/.test(word(t[firstUnit])) || UNITS.get(word(t[firstUnit]))![0] === 'money');
  const out: (Amount & { at: number; end: number; factor?: number })[] = [];
  for (let i = 0; i < t.length; i++) {
    const x = t[i];
    const at = i;
    // "තුනෙන් දෙක", "மூன்றில் இரண்டு": the bottom number comes first.
    const of = part(x);
    if (of !== undefined && !isN(x) && OF_LOCAL.test(word(x)) && isN(t[i + 1])) { const top = (t[i + 1] as { n: number }).n; out.push({ value: top / of, form: 'fraction', top, bottom: of, at, end: ++i }); continue; }
    if (of !== undefined && !isN(x) && !OF_LOCAL.test(word(x)) && (of === 2 || of === 4 || /^an?$/.test(word(t[i - 1])))) { out.push({ value: 1 / of, form: 'fraction', top: 1, bottom: of, at, end: i }); continue; }
    if (word(x) === 'அரை') { out.push({ value: 0.5, form: 'fraction', top: 1, bottom: 2, at, end: i }); continue; }
    if (word(x) === 'முக்கால்') { out.push({ value: 0.75, form: 'fraction', top: 3, bottom: 4, at, end: i }); continue; }
    if (!isN(x)) continue;
    let n = x.n;
    const sign = word(t[i - 1]);
    if (MINUS.test(sign) || sign === '-') { const prev = t[i - 2]; if (!isN(prev) && !/^[a-z]$/.test(word(prev))) n = -n; }
    const [mid, next] = [word(t[i + 1]), t[i + 2]];
    if (isN(next)) {
      if (mid === '/' || mid === 'over' || mid === 'by') { out.push({ value: next.n ? n / next.n : NaN, form: 'fraction', top: n, bottom: next.n, at, end: i + 2 }); i += 2; continue; }
      if (mid === ':' || /^(?:to|ට|இற்கு|இக்கு)$/.test(mid)) {
        const clock = mid === ':' && next.raw.length === 2 && x.raw.length <= 2;
        out.push(clock ? { value: n * 60 + next.n, form: 'clock', top: n, bottom: next.n, at, end: i + 2 } : { value: next.n ? n / next.n : NaN, form: 'ratio', top: n, bottom: next.n, at, end: i + 2 });
        i += 2; continue;
      }
    }
    if (mid === 'out' && word(next) === 'of' && isN(t[i + 3])) { const b = (t[i + 3] as { n: number }).n; out.push({ value: n / b, form: 'fraction', top: n, bottom: b, at, end: i + 3 }); i += 3; continue; }
    const under = part(t[i + 1]);
    if (under !== undefined && !OF_LOCAL.test(word(t[i + 1]))) { out.push({ value: n / under, form: 'fraction', top: n, bottom: under, at, end: ++i }); continue; }
    const amount: Amount & { at: number; end: number; factor?: number } = { value: n, form: 'number', at, end: i };
    let u = before ? word(t[i - 1]) : word(t[i + 1]);
    let square = false;
    if (before) { square = SQUARE.test(word(t[i - 2])); } else if (SQUARE.test(u)) { square = true; u = word(t[i + 2]); amount.end = i + 1; }
    const found = UNITS.get(u);
    if (found) {
      const [dim, factor, name] = found;
      if (!before) amount.end++;
      Object.assign(amount, square ? { unit: 'area', as: `sq ${name}` } : { unit: dim, as: name, value: n * factor, factor });
    }
    // "1 litre 350 millilitres" is one amount.
    const last = out.at(-1);
    if (last?.unit && last.unit === amount.unit && last.factor && amount.factor && amount.factor < last.factor && (before ? at - last.end <= 2 : at - last.end <= 2 && !/^(?:or|plus|\+)$/.test(word(t[at - 1])))) {
      if (n * amount.factor >= last.factor) last.untidy = true;
      last.value += amount.value; last.as += `+${amount.as}`; last.factor = amount.factor; last.end = amount.end;
    } else out.push(amount);
    i = Math.max(i, before ? i : amount.end);
  }
  return out.map((a) => { const { at: _at, end: _end, factor: _factor, ...rest } = a as typeof a & Record<string, unknown>; void _at; void _end; void _factor; return rest as Amount; });
}

export const same = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
