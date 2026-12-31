/** Text helpers that work for English, Sinhala and Tamil. */

/** Unicode NFC, no control or invisible direction characters. Keeps the joiners Sinhala needs. */
export function clean(s: string): string {
  return s
    .normalize('NFC')
    .replace(/[\uFF01-\uFF5E]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[\p{Cc}\u200B\u200E\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF\u{E0000}-\u{E007F}]/gu, (c) => (/\s/.test(c) ? ' ' : ''))
    .replace(/ {2,}/g, ' ')
    .trim();
}

/** For comparing only: lower case, straight apostrophes, no joiners. */
export const fold = (s: string): string => clean(s).toLowerCase().replace(/[\u2018\u2019\u02BC`]/g, "'").replace(/[\u200C\u200D]/g, '');

export const tokens = (s: string): string[] => fold(s).match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu) ?? [];

/** Words that say nothing about the topic. */
const STOP = new Set(
  tokens(`a an the is are am was were be been do does did can could will would shall should may might must have has had i me my you your we us our he she it its
  they them their this that these those there here to of in on at by for from with without about into and or but if so as not no yes what whats which who whom when where
  how please tell explain teach show give say want need know understand learn mean means meaning called define definition question lesson nova hi hello hey thanks thank
  why again more another other example examples hint clue help stuck ok okay let lets get got go im dont cant some any many much very just also than then
  මම මං මට මගේ මාව ඔයා ඔබ ඔබට අපි අපට ඒ මේ එය මෙය ඒක මේක එක කියන්නේ කියන්න කියන කියලා කියා දෙන්න දෙනවාද මොකක්ද මොකද මොනවද මොනවාද කුමක්ද කුමන යනු යන කොහොමද කෙසේද ඇයි ඇයිද
  තව තවත් ආයෙත් නැවත උදාහරණයක් උදාහරණ නිදසුනක් ගැන පාඩම පාඩමක් තේරෙන්නේ තේරුම් කරන්න කරනවා කරන්නේ පැහැදිලි නෑ නැහැ ඔව් සහ හා හෝ ද ය වේ වෙන්නේ පුළුවන්ද කරුණාකර නෝවා ඉඟියක් උදව් ස්තුතියි
  நான் எனக்கு என்னை என் நீ நீங்கள் உங்கள் நாம் அது இது அந்த இந்த ஒரு என்ன என்றால் எப்படி ஏன் எது எவை எங்கே எப்போது யார் சொல்லுங்கள் சொல்லு விளக்கு விளக்கவும் விளக்குங்கள் பற்றி தயவுசெய்து
  மீண்டும் மேலும் இன்னும் இன்னொரு மற்றொரு உதாரணம் எடுத்துக்காட்டு குறிப்பு உதவி உதவுங்கள் பாடம் புரியவில்லை மற்றும் அல்லது ஆம் இல்லை ஆகும் நோவா நன்றி வேண்டும் தாருங்கள் தா`),
);
export const isStop = (t: string): boolean => STOP.has(t) || (t.length === 1 && !/\p{N}/u.test(t));
/** Topic words, without repeats. */
export const topicWords = (s: string): string[] => [...new Set(tokens(s).filter((t) => !isStop(t) && !/^\p{N}+$/u.test(t)))];

/** 0..1. Endings change a lot in Sinhala and Tamil, so a shared beginning counts. */
export function similar(a: string, b: string): number {
  if (a === b) return 1;
  const min = Math.min(a.length, b.length);
  if (min < 3 || a[0] !== b[0]) return 0;
  let p = 0;
  while (p < min && a[p] === b[p]) p++;
  const latin = /^[a-z]/.test(a);
  if (p === min && (min >= 4 || !latin) && Math.max(a.length, b.length) - min <= (latin ? 4 : 7)) return 0.85;
  if (latin) return p >= 5 && p >= min * 0.8 ? 0.6 : 0;
  return p >= 4 && p >= min * 0.65 ? 0.6 : 0;
}

/** Share of the words of `a` that are also in `b`. */
export function overlap(a: string, b: string): number {
  const [x, y] = [topicWords(a), topicWords(b)];
  return x.length ? x.filter((t) => y.some((u) => similar(t, u) > 0)).length / x.length : 0;
}

/** Cuts at the end of a sentence so that at most `max` characters stay. Empty when there is no whole sentence. */
export function cutAtSentence(s: string, max: number): string {
  if (s.length <= max) return s;
  const head = s.slice(0, max);
  const ends = [...head.matchAll(/[.!?](?=\s)|[.!?]$/g)];
  const last = ends.at(-1);
  return last ? head.slice(0, last.index + 1) : '';
}
