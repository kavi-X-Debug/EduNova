/**
 * Turns text for reading into text for a voice: signs a voice skips or misreads become words ("3/4", "+", "cm"),
 * emoji and markup go. The words follow the lessons (lessons/grade6): හතරෙන් තුන, நான்கில் மூன்று.
 */
import type { Locale } from '@/types';

type Words = Record<Locale, string>;
const w = (en: string, si: string, ta: string): Words => ({ en, si, ta });

const SIGNS: Record<string, Words> = {
  '+': w('plus', 'එකතු කිරීම', 'கூட்டல்'),
  '−': w('minus', 'අඩු කිරීම', 'கழித்தல்'),
  '×': w('times', 'ගුණ කිරීම', 'பெருக்கல்'),
  '÷': w('divided by', 'බෙදීම', 'வகுத்தல்'),
  '=': w('equals', 'සමානයි', 'சமம்'),
  '≈': w('is about', 'ආසන්න වශයෙන්', 'ஏறத்தாழ'),
  '<': w('is less than', 'කුඩායි', 'சிறியது'),
  '>': w('is more than', 'විශාලයි', 'பெரியது'),
};
const POINT = w('point', 'දශම', 'தசம்');
const AND = w('and', 'යි', 'உம்');
const HALF = w('one half', 'දෙකෙන් එක', 'இரண்டில் ஒன்று');

// "out of n": the bottom number of a fraction
const EN_PARTS = ['', '', 'half', 'third', 'quarter', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
const SI_FROM = ['', '', 'දෙකෙන්', 'තුනෙන්', 'හතරෙන්', 'පහෙන්', 'හයෙන්', 'හතෙන්', 'අටෙන්', 'නවයෙන්', 'දහයෙන්', 'එකොළහෙන්', 'දොළහෙන්'];
const SI_NUM = ['බිංදුව', 'එක', 'දෙක', 'තුන', 'හතර', 'පහ', 'හය', 'හත', 'අට', 'නවය', 'දහය', 'එකොළහ', 'දොළහ'];
const TA_IN = ['', '', 'இரண்டில்', 'மூன்றில்', 'நான்கில்', 'ஐந்தில்', 'ஆறில்', 'ஏழில்', 'எட்டில்', 'ஒன்பதில்', 'பத்தில்', 'பதினொன்றில்', 'பன்னிரண்டில்'];
const TA_NUM = ['பூச்சியம்', 'ஒன்று', 'இரண்டு', 'மூன்று', 'நான்கு', 'ஐந்து', 'ஆறு', 'ஏழு', 'எட்டு', 'ஒன்பது', 'பத்து', 'பதினொன்று', 'பன்னிரண்டு'];
const EN_BIG: Record<number, string> = { 100: 'hundredth', 1000: 'thousandth' };
const SI_BIG: Record<number, string> = { 100: 'සියයෙන්', 1000: 'දහසෙන්' };
const TA_BIG: Record<number, string> = { 100: 'நூறில்', 1000: 'ஆயிரத்தில்' };

export function fraction(top: number, bottom: number, locale: Locale): string {
  if (top === 1 && bottom === 2) return HALF[locale];
  if (locale === 'si') return `${SI_FROM[bottom] || SI_BIG[bottom] || `${bottom}න්`} ${SI_NUM[top] ?? top}`;
  if (locale === 'ta') return `${TA_IN[bottom] || TA_BIG[bottom] || `${bottom} இல்`} ${TA_NUM[top] ?? top}`;
  const part = EN_PARTS[bottom] || EN_BIG[bottom];
  if (!part) return `${top} over ${bottom}`;
  if (top === 1) return `one ${part}`;
  return `${top} ${bottom === 2 ? 'halves' : `${part}s`}`;
}

const ONE_SIGN_FRACTIONS: Record<string, string> = {
  '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅕': '1/5', '⅖': '2/5', '⅗': '3/5', '⅘': '4/5', '⅙': '1/6', '⅚': '5/6', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8',
};

/** After a number only. English has a word for one and a word for more. */
const UNITS: [RegExp, Words, one?: string][] = [
  [/km\/h|kmph/, w('kilometres an hour', 'පැයට කිලෝමීටර්', 'மணிக்கு கிலோமீற்றர்')],
  [/cm(?:²|\^2)/, w('square centimetres', 'වර්ග සෙන්ටිමීටර්', 'சதுர சென்ரிமீற்றர்'), 'square centimetre'],
  [/cm(?:³|\^3)/, w('cubic centimetres', 'ඝන සෙන්ටිමීටර්', 'கன சென்ரிமீற்றர்'), 'cubic centimetre'],
  [/m(?:²|\^2)/, w('square metres', 'වර්ග මීටර්', 'சதுர மீற்றர்'), 'square metre'],
  [/m(?:³|\^3)/, w('cubic metres', 'ඝන මීටර්', 'கன மீற்றர்'), 'cubic metre'],
  [/km/, w('kilometres', 'කිලෝමීටර්', 'கிலோமீற்றர்'), 'kilometre'],
  [/cm/, w('centimetres', 'සෙන්ටිමීටර්', 'சென்ரிமீற்றர்'), 'centimetre'],
  [/mm/, w('millimetres', 'මිලිමීටර්', 'மில்லிமீற்றர்'), 'millimetre'],
  [/kg/, w('kilograms', 'කිලෝග්‍රෑම්', 'கிலோகிராம்'), 'kilogram'],
  [/mg/, w('milligrams', 'මිලිග්‍රෑම්', 'மில்லிகிராம்'), 'milligram'],
  [/m[lL]/, w('millilitres', 'මිලිලීටර්', 'மில்லிலீற்றர்'), 'millilitre'],
  [/°\s?C/, w('degrees Celsius', 'සෙල්සියස් අංශක', 'பாகை செல்சியஸ்'), 'degree Celsius'],
  [/°/, w('degrees', 'අංශක', 'பாகை'), 'degree'],
  [/%/, w('percent', 'සියයට', 'சதவீதம்')],
  [/m/, w('metres', 'මීටර්', 'மீற்றர்'), 'metre'],
  [/g/, w('grams', 'ග්‍රෑම්', 'கிராம்'), 'gram'],
  [/[lL]/, w('litres', 'ලීටර්', 'லீற்றர்'), 'litre'],
];
const RUPEES = w('rupees', 'රුපියල්', 'ரூபா');
const BLANK = w('blank', 'හිස්තැන', 'இடைவெளி');

const NUM = String.raw`\d+(?:[.,]\d+)*`;
const digits = (s: string) => s.split('').join(' ');

export function speakable(text: string, locale: Locale): string {
  let s = text.normalize('NFC');

  // Pictures and markup. The joiner inside Sinhala letters (ක්‍ර) stays: only one next to a picture goes.
  const picture = String.raw`(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|\u{FE0F}|\u{20E3})`;
  s = s.replace(new RegExp(`${picture}+(?:\\u200d${picture}+)*`, 'gu'), ' ');
  s = s.replace(/`+|\*\*|~~|^#{1,6}\s+|^\s*[-*•]\s+/gm, '').replace(/https?:\/\/\S+/g, ' ');

  // "Rs. 50" -> "50 rupees", "රුපියල් 50"
  s = s.replace(new RegExp(String.raw`(?:\bRs\.?|\bLKR|රු\.)\s?(${NUM})`, 'g'), (_, n: string) => (locale === 'si' ? `${RUPEES.si} ${n}` : `${n} ${RUPEES[locale]}`));
  s = s.replace(/(\d),(?=\d{3}(?!\d))/g, '$1'); // 2,300 is one number

  // Units, before fractions so that km/h stays together. Never "3 m" inside a word.
  for (const [re, name, one] of UNITS) {
    s = s.replace(new RegExp(String.raw`(?<![\d.])(${NUM})\s?(?:${re.source})(?![\p{L}\p{M}\p{N}²³^/])`, 'gu'), (_, n: string) => {
      const word = locale === 'en' && n === '1' && one ? one : name[locale];
      return locale === 'si' ? `${word} ${n}` : `${n} ${word}`;
    });
  }

  // Fractions, also mixed ones, but not dates (12/05/2026).
  s = s.replace(/(\d?)\s?([½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞])/g, (_, whole: string, f: string) => `${whole ? `${whole} ` : ' '}${ONE_SIGN_FRACTIONS[f]}`);
  s = s.replace(/(?<![\d/.])(?:(\d{1,3}) )?(\d{1,3})\s?[/⁄]\s?(\d{1,4})(?![\d/]|\.\d)/g, (all, whole: string | undefined, top: string, bottom: string) => {
    if (Number(bottom) === 0) return all;
    const part = fraction(Number(top), Number(bottom), locale);
    if (!whole) return part;
    return locale === 'en' ? `${whole} ${AND.en} ${part}` : `${whole}${AND[locale]} ${part}`;
  });

  // 3.47 -> "3 point 4 7", one digit at a time as the lessons teach it
  s = s.replace(/(?<![\d.])(\d+)\.(\d+)(?!\d|\.\d)/g, (_, a: string, b: string) => `${a} ${POINT[locale]} ${digits(b)}`);

  // Signs. "-" and "x" and "*" only count as signs between numbers, and "-" only with spaces: "10-11" is a range.
  const say = (sign: string) => ` ${SIGNS[sign][locale]} `;
  s = s.replace(/(\d|\))\s*[x*]\s*(?=\d|\()/gi, (_, a: string) => `${a}${say('×')}`);
  s = s.replace(/(\d|\p{L}\p{M}*)\s+[-–]\s+(?=\d)/gu, (all, a: string) => (/\d/.test(a) || /[+×÷=]/.test(text) ? `${a}${say('−')}` : all));
  s = s.replace(/[+−×÷=≈]/g, say);
  s = s.replace(/(\d)\s*([<>])\s*(?=\d)/g, (_, a: string, sign: string) => `${a}${say(sign)}`);

  s = s.replace(/_{2,}|\[\s*\]|□/g, ` ${BLANK[locale]} `).replace(/\s*(?:→|⇒|->|=>)\s*/g, ', ');
  s = s.replace(/[*_~|<>^\\]/g, ' ');
  return s
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/ ([.,!?;:])/g, '$1')
    .trim();
}

/** Which language the letters belong to. Sinhala and Tamil have their own letters; everything else stays as asked. */
export function spokenLocale(text: string, asked: Locale): Locale {
  const count = (re: RegExp) => text.match(re)?.length ?? 0;
  const by: [Locale, number][] = [['si', count(/[\u0d80-\u0dff]/g)], ['ta', count(/[\u0b80-\u0bff]/g)], ['en', count(/[a-z]/gi)]];
  const [most, n] = by.reduce((a, b) => (b[1] > a[1] ? b : a));
  // A Sinhala or Tamil voice reads a few English words well enough; an English voice cannot read a Sinhala letter.
  return n === 0 || most === 'en' ? asked : most;
}
