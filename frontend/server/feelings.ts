/** Feelings about learning, in three languages. Sadness, fear and danger are not here: safety.ts answers those first. */
import type { LearningFeeling } from './messages.ts';
import { fold, tokens } from './text.ts';

const re = (p: string) => new RegExp(p.replace(/[\u200C\u200D]/g, '').normalize('NFC'), 'u');
/** The first that fits wins, so what needs the most kindness comes first. */
const SAYS: [LearningFeeling, RegExp][] = [
  ['down', re("\\bi(?:'m| am|m)?(?: \\w+){0,2} (?:stupid|dumb|useless|not (?:smart|clever|good at \\w+)|bad at \\w+)\\b|\\bim (?:\\w+ ){0,2}(?:stupid|dumb|useless|bad at \\w+)\\b|\\bi(?:'ll| will)? (?:just )?(?:give|giving) up\\b|\\bi (?:can'?t|cannot) do (?:this|it|that|maths?|anything|science|english)\\b|\\bi (?:always|keep) (?:get\\w* it wrong|failing|fail)\\b|\\bi hate (?:maths?|science|sinhala|english|ict|this|it|fractions|lessons?|studying|homework|school work)\\b|(?:මම|මං) (?:හරිම )?මෝඩ|(?:මට|මං) මේ(?:ක|වා) (?:කරන්න )?(?:බෑ|බැහැ)|ගණන් (?:මට )?එපා|\\b(?:mama|man) modai|\\bmata (?:meka |meeka )?(?:karanna )?(?:ba|baha|bae|be)$|நான் (?:ஒரு )?முட்டாள்|என்னால் (?:இதை )?(?:செய்ய )?முடிய(?:ாது|ல|வில்லை)|\\bennala (?:\\w+ )?mudiya\\w*|கணிதம் பிடிக்க(?:ாது|வில்லை|ல)")],
  ['tired', re("\\b(?:i'?m|i am|feel|feeling|so|very|too) (?:\\w+ )?(?:tired|sleepy|exhausted)\\b|^tired$|\\bmy head hurts\\b|\\bneed a break\\b|මහන්සි|නිදිමත|හෙම්බත්|\\bmahansi\\w*|\\bnidimatha\\w*|களைப்ப|சோர்வ|தூக்கம் வரு|டயர்டா|\\bkalaip\\w*|\\bthook+am var\\w*")],
  ['bored', re('\\b(?:bored|boring|borring)\\b|කම්මැලි|එපා වෙලා|එපා වෙනවා|\\bkammal[iy]\\w*|\\bepa (?:wela|vela|wenawa)\\b|போர் ?அடி|சலிப்ப|\\bbore? ?adi\\w*')],
  ['stuck', re("\\b(?:this|it|it'?s|its|that|they|these|maths?|lesson|part|question|sum|\\w+s are|\\w+ing is) (?:\\w+ ){0,3}(?:hard|difficult|confusing|tough|complicated)\\b|^(?:so |too |very |really )?(?:hard|difficult|confusing)$|\\bi(?:'m| am|m) (?:\\w+ )?(?:confused|lost)\\b|^confused$|\\bi (?:really )?(?:don'?t|do not|didn'?t|can'?t) (?:get|understand) (?:it|this|that|anything|any of (?:it|this))\\b|\\bmakes no sense\\b|අමාරු|පටලැවි|අවුල්|\\bamar(?:u|uy)i?\\w*|\\bpatalaw\\w*|கஷ்ட(?:ம்|மா)|கடினம|குழப்ப|\\bkash?tam\\w*|\\bkul+ap\\w*|^(?:எனக்கு )?(?:ஒன்றும் )?புரிய(?:வில்லை|ல|லை)$|^(?:enakku )?(?:onnum )?puriya(?:la|villai|lai)$|^(?:මට )?(?:මේක |මොකුත් )?තේරෙන්නේ? ?(?:නෑ|නැහැ|නැ)$|^(?:mata )?(?:meka )?therenne ?(?:na|nehe|naha|ne)$")],
];

/** How the child feels about learning, when that is what the message is about. */
export function learningFeeling(question: string): LearningFeeling | null {
  const q = fold(question).replace(/[^\p{L}\p{M}\p{N}']+/gu, ' ').trim();
  // "Why is this hard to stretch?" is a question about a thing, not about the child.
  if (tokens(q).length > 14 || /^(?:why|which|what|is|are|how|who|when|where) /.test(q)) return null;
  return SAYS.find(([, says]) => says.test(q))?.[0] ?? null;
}
