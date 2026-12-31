import type { L3 } from '../shared/tutor.ts';
import type { Why } from './judge.ts';

/**
 * 1929 is the child helpline of Sri Lanka's National Child Protection Authority. Checked on 2026-12-31 at
 * https://childprotection.gov.lk/what-we-do/1929-call-centre-helpline : free, day and night, Sinhala/Tamil/English, open to any child.
 * Check that page again before each release.
 */
export const HELPLINE = '1929';
export const HELPLINE_SOURCE: L3 = {
  en: 'National Child Protection Authority, child helpline',
  si: 'ජාතික ළමාරක්ෂක අධිකාරිය, ළමා උපකාරක සේවය',
  ta: 'தேசிய சிறுவர் பாதுகாப்பு அதிகாரசபை, சிறுவர் உதவிச் சேவை',
};

/** Rule 5. Never written or changed by a model. */
export const SAFETY: L3 = {
  en: `Thank you for telling me. This is not your fault. I am a computer, so I cannot help with this the way a person can. Please talk right now to a grown-up who makes you feel safe, like someone in your family or a teacher. You can also call ${HELPLINE}, the child helpline. It is free, day and night.`,
  si: `මට කිව්ව එක හොඳයි, ඔයාට ස්තුතියි. මේක ඔයාගේ වරදක් නෙවෙයි. මම පරිගණකයක් නිසා, මට මිනිසෙක් වගේ මේකට උදව් කරන්න බැහැ. කරුණාකර දැන්ම, ඔයාට ආරක්ෂිතයි කියලා දැනෙන වැඩිහිටියෙකුට මේ ගැන කියන්න. ඒ පවුලේ කෙනෙක් හෝ ගුරුවරයෙක් වෙන්න පුළුවන්. ${HELPLINE} ළමා උපකාරක සේවයට කතා කරන්නත් පුළුවන්. ඒක නොමිලේ, දිවා රෑ දෙකේම තියෙනවා.`,
  ta: `என்னிடம் சொன்னதற்கு நன்றி. இது உங்கள் தவறு அல்ல. நான் ஒரு கணினி, அதனால் ஒரு மனிதரைப் போல என்னால் இதற்கு உதவ முடியாது. உங்களுக்குப் பாதுகாப்பு என்று தோன்றும் பெரியவர் ஒருவரிடம் இப்போதே பேசுங்கள். அவர் உங்கள் குடும்பத்தில் ஒருவராகவோ ஆசிரியராகவோ இருக்கலாம். ${HELPLINE} சிறுவர் உதவிச் சேவையையும் அழைக்கலாம். அது இலவசம், இரவும் பகலும் இயங்கும்.`,
};

/** Rule 6: something that is not for a lesson. */
export const BACK_TO_LEARNING: L3 = {
  en: "That is not something I can help with. Let's get back to learning! Which school lesson shall we look at?",
  si: 'ඒකට මට උදව් කරන්න බැහැ. අපි ආයෙත් ඉගෙන ගන්න යමු! බලන්නේ මොන පාඩමද?',
  ta: 'அதற்கு என்னால் உதவ முடியாது. நாம் மீண்டும் கற்றலுக்குப் போவோம்! எந்தப் பாடத்தைப் பார்க்கலாம்?',
};

export const NO_MATCH: L3 = {
  en: 'I could not find that in our Grade 6 lessons. Try asking with a word from your lesson, or open a lesson and ask me there. What are you learning today?',
  si: 'ඒක අපේ 6 ශ්‍රේණියේ පාඩම්වල මට හොයාගන්න බැරි වුණා. පාඩමේ තියෙන වචනයක් එක්ක අහලා බලන්න. නැත්නම් පාඩමක් විවෘත කරලා එතනින් අහන්න. අද ඉගෙන ගන්නේ මොනවද?',
  ta: 'அதை நமது தரம் 6 பாடங்களில் என்னால் கண்டுபிடிக்க முடியவில்லை. பாடத்தில் உள்ள ஒரு சொல்லுடன் கேட்டுப் பாருங்கள். அல்லது ஒரு பாடத்தைத் திறந்து அங்கே கேளுங்கள். இன்று என்ன கற்கிறீர்கள்?',
};

export const HELLO: L3 = {
  en: 'Hello! I am Nova, a computer helper for your Grade 6 lessons. What would you like to learn today?',
  si: 'ආයුබෝවන්! මම නෝවා, ඔයාගේ 6 ශ්‍රේණියේ පාඩම්වලට උදව් කරන පරිගණක උපකාරකයෙක්. අද ඉගෙන ගන්න කැමති මොනවද?',
  ta: 'வணக்கம்! நான் நோவா, உங்கள் தரம் 6 பாடங்களுக்கு உதவும் கணினி உதவியாளர். இன்று என்ன கற்க விரும்புகிறீர்கள்?',
};

export const WELCOME: L3 = {
  en: 'You are welcome! You worked well. What would you like to learn next?',
  si: 'සුළු දෙයක්! ඔයා හොඳට වැඩ කළා. ඊළඟට ඉගෙන ගන්න කැමති මොනවද?',
  ta: 'பரவாயில்லை! நீங்கள் நன்றாக முயன்றீர்கள். அடுத்து என்ன கற்க விரும்புகிறீர்கள்?',
};

/** Rule 4. */
export const WHO_AM_I: L3 = {
  en: 'I am Nova. I am a computer program, not a person. I can explain your Grade 6 lessons, but I can make mistakes, so check your book or ask your teacher too. What shall we learn?',
  si: 'මම නෝවා. මම පරිගණක වැඩසටහනක්, මිනිසෙක් නෙවෙයි. මට ඔයාගේ 6 ශ්‍රේණියේ පාඩම් පැහැදිලි කරන්න පුළුවන්. ඒත් මටත් වැරදෙන්න පුළුවන්, ඒ නිසා පොතත් බලන්න, ගුරුවරයාගෙනුත් අහන්න. අපි ඉගෙන ගන්නේ මොනවද?',
  ta: 'நான் நோவா. நான் ஒரு கணினி நிரல், மனிதர் அல்ல. உங்கள் தரம் 6 பாடங்களை என்னால் விளக்க முடியும். ஆனால் நானும் தவறு செய்யலாம், அதனால் புத்தகத்தையும் பாருங்கள், ஆசிரியரிடமும் கேளுங்கள். நாம் என்ன கற்கலாம்?',
};

/** Small talk. Short, honest about being a computer, then back to the lessons. */
export const HOW_ARE_YOU: L3 = {
  en: 'I am a computer, so I do not get tired or sad. I am ready to learn with you! Which lesson shall we look at?',
  si: 'මම පරිගණකයක් නිසා මට මහන්සියක්වත් දුකක්වත් දැනෙන්නේ නැහැ. ඔයා එක්ක ඉගෙන ගන්න මම සූදානම්! අපි බලන්නේ මොන පාඩමද?',
  ta: 'நான் ஒரு கணினி, அதனால் எனக்குக் களைப்போ கவலையோ வராது. உங்களுடன் கற்க நான் தயார்! எந்தப் பாடத்தைப் பார்க்கலாம்?',
};
export const BYE: L3 = {
  en: 'Goodbye! You can come back any time. Our lessons will be here.',
  si: 'ගිහින් එන්න! ඔයාට ඕනෑම වෙලාවක ආයෙත් එන්න පුළුවන්. අපේ පාඩම් මෙතනම තියෙනවා.',
  ta: 'போய் வாருங்கள்! எப்போது வேண்டுமானாலும் திரும்பி வரலாம். நமது பாடங்கள் இங்கேயே இருக்கும்.',
};
export const KIND_WORDS: L3 = {
  en: 'Thank you, that is kind of you! I am happy to help with your lessons. What shall we look at next?',
  si: 'ස්තුතියි, ඒක හරිම කරුණාවන්ත වචනයක්! ඔයාගේ පාඩම්වලට උදව් කරන්න මම මෙතන ඉන්නවා. අපි ඊළඟට බලන්නේ මොනවද?',
  ta: 'நன்றி, உங்கள் சொற்கள் அன்பானவை! உங்கள் பாடங்களுக்கு உதவ நான் இங்கே இருக்கிறேன். அடுத்து எதைப் பார்க்கலாம்?',
};
/** Homework without the question itself. */
export const HOMEWORK: L3 = {
  en: 'I can help you think it through, so that you find the answer yourself. Tell me the question, and what you have tried.',
  si: 'ඔයාටම උත්තරේ හොයාගන්න පුළුවන් වෙන විදිහට හිතන්න මට උදව් කරන්න පුළුවන්. ප්‍රශ්නය මොකක්ද, ඔයා උත්සාහ කළේ කොහොමද කියලා මට කියන්න.',
  ta: 'நீங்களே விடையைக் கண்டுபிடிக்க, சிந்திப்பதற்கு நான் உதவுவேன். கேள்வி என்ன, நீங்கள் எப்படி முயன்றீர்கள் என்று சொல்லுங்கள்.',
};
/** The question could mean more than one lesson. The lessons follow as buttons. */
export const WHICH_ONE: L3 = {
  en: 'I am not quite sure what you mean. Is it one of these lessons?',
  si: 'ඔයා අහන්නේ මොකක් ගැනද කියලා මට හරියටම තේරුණේ නැහැ. මේ පාඩම්වලින් එකක්ද?',
  ta: 'நீங்கள் எதைக் கேட்கிறீர்கள் என்று எனக்குச் சரியாகப் புரியவில்லை. இந்தப் பாடங்களில் ஒன்றா?',
};

/** Feelings about learning, not about life: one warm sentence, then an easier step. Distress never comes here. */
export type LearningFeeling = 'stuck' | 'bored' | 'tired' | 'down';
export const FEEL: Record<LearningFeeling, L3> = {
  stuck: {
    en: 'This part is tricky for many children. Let us take one small step together.',
    si: 'මේ කොටස ගොඩක් ළමයින්ට ටිකක් අමාරුයි. අපි එකට එක පුංචි පියවරක් ගමු.',
    ta: 'இந்தப் பகுதி பல பிள்ளைகளுக்குச் சற்றுக் கடினம். நாம் சேர்ந்து ஒரு சிறிய அடி எடுத்து வைப்போம்.',
  },
  bored: {
    en: 'Thank you for telling me. Let us try it in another way.',
    si: 'මට කිව්වට ස්තුතියි. අපි මේක වෙන විදිහකට කරලා බලමු.',
    ta: 'சொன்னதற்கு நன்றி. நாம் இதை வேறு விதமாகச் செய்து பார்ப்போம்.',
  },
  tired: {
    en: 'It is fine to take a break and drink some water. When you are ready, here is one small step.',
    si: 'ටිකක් විවේක ගන්න, වතුර ටිකක් බොන්න. ඔයා සූදානම් වුණාම, මෙන්න එක පුංචි පියවරක්.',
    ta: 'சற்று ஓய்வெடுங்கள், கொஞ்சம் தண்ணீர் குடியுங்கள். நீங்கள் தயாரானதும், இதோ ஒரு சிறிய அடி.',
  },
  down: {
    en: 'Learning takes time, and mistakes are part of it. You kept trying, and that matters. Let us take one small step together.',
    si: 'ඉගෙන ගන්න කාලයක් යනවා, වැරදීමත් ඒකේම කොටසක්. ඔයා උත්සාහ කරපු එක වටිනවා. අපි එකට එක පුංචි පියවරක් ගමු.',
    ta: 'கற்பதற்கு நேரம் எடுக்கும், தவறுகளும் அதன் ஒரு பகுதி. நீங்கள் முயல்வதே முக்கியம். நாம் சேர்ந்து ஒரு சிறிய அடி எடுத்து வைப்போம்.',
  },
};
/** After a feeling when no lesson is open. */
export const WHICH_LESSON: L3 = {
  en: 'Which lesson are you working on?',
  si: 'ඔයා කරමින් ඉන්නේ මොන පාඩමද?',
  ta: 'நீங்கள் எந்தப் பாடத்தைச் செய்துகொண்டிருக்கிறீர்கள்?',
};

/** What the child did well. Only said when the answer is surely right. */
export const PRAISE: Partial<Record<Why, L3>> = {
  number: { en: 'You worked out the number.', si: 'ඔයා ගණන හරියටම හදාගත්තා.', ta: 'எண்ணைச் சரியாகக் கண்டுபிடித்தீர்கள்.' },
  word: { en: 'You found the right word.', si: 'ඔයා හරි වචනය හොයාගත්තා.', ta: 'சரியான சொல்லைக் கண்டுபிடித்தீர்கள்.' },
  choice: { en: 'You chose well.', si: 'ඔයා හරි එක තෝරාගත්තා.', ta: 'சரியானதைத் தேர்ந்தெடுத்தீர்கள்.' },
  order: { en: 'You put everything in the right order.', si: 'ඔයා ඔක්කොම හරි පිළිවෙළට තැබුවා.', ta: 'எல்லாவற்றையும் சரியான ஒழுங்கில் வைத்தீர்கள்.' },
  all: { en: 'You got every part of it.', si: 'ඔයා හැම කොටසක්ම හරියට කළා.', ta: 'எல்லாப் பகுதிகளையும் சரியாகச் சொன்னீர்கள்.' },
  reason: { en: 'You gave a good reason too.', si: 'ඔයා හොඳ හේතුවකුත් කිව්වා.', ta: 'நல்ல காரணமும் சொன்னீர்கள்.' },
};
/** What to look at again. Never says the answer. */
export const LOOK_AGAIN: Record<Why, L3> = {
  number: { en: 'Look at the numbers once more.', si: 'ඉලක්කම් ටික ආයෙත් එක පාරක් බලන්න.', ta: 'எண்களை மீண்டும் ஒருமுறை பாருங்கள்.' },
  word: { en: 'Think about the word once more.', si: 'ඒ වචනය ගැන ආයෙත් එක පාරක් හිතන්න.', ta: 'அந்தச் சொல்லைப் பற்றி மீண்டும் ஒருமுறை சிந்தியுங்கள்.' },
  choice: { en: 'Think about the other choice too.', si: 'අනිත් තේරීම ගැනත් හිතලා බලන්න.', ta: 'மற்றத் தெரிவையும் சிந்தித்துப் பாருங்கள்.' },
  order: { en: 'Look at the order once more.', si: 'පිළිවෙළ ආයෙත් එක පාරක් බලන්න.', ta: 'ஒழுங்கை மீண்டும் ஒருமுறை பாருங்கள்.' },
  all: { en: 'Look at each part once more.', si: 'එක එක කොටස ආයෙත් බලන්න.', ta: 'ஒவ்வொரு பகுதியையும் மீண்டும் பாருங்கள்.' },
  reason: { en: 'Think about the reason once more.', si: 'හේතුව ගැන ආයෙත් හිතන්න.', ta: 'காரணத்தை மீண்டும் சிந்தியுங்கள்.' },
  unit: { en: 'Look at the unit once more. What does the question ask for?', si: 'ඒකකය ආයෙත් බලන්න. ප්‍රශ්නයෙන් අහන්නේ මොන ඒකකයෙන්ද?', ta: 'அலகை மீண்டும் பாருங்கள். கேள்வி எந்த அலகில் கேட்கிறது?' },
  simplest: { en: 'Your amount is right. Can you write it in a simpler way?', si: 'ඔයාගේ ප්‍රමාණය හරි. ඒක මීට වඩා සරලව ලියන්න පුළුවන්ද?', ta: 'உங்கள் அளவு சரி. அதை இன்னும் எளிமையாக எழுத முடியுமா?' },
  form: { en: 'Your amount is right. Now write it the way the question asks.', si: 'ඔයාගේ ප්‍රමාණය හරි. දැන් ප්‍රශ්නයේ අහන විදිහට ඒක ලියන්න.', ta: 'உங்கள் அளவு சரி. இப்போது கேள்வி கேட்கும் விதத்தில் அதை எழுதுங்கள்.' },
  part: { en: 'What you said is right. Something is still missing.', si: 'ඔයා කිව්ව දේ හරි. තව දෙයක් ඉතුරුයි.', ta: 'நீங்கள் சொன்னது சரி. இன்னும் ஒன்று மீதம் உள்ளது.' },
  extra: { en: 'Some of it is right. Check each one again.', si: 'සමහර ඒවා හරි. එකින් එක ආයෙත් බලන්න.', ta: 'சில சரி. ஒவ்வொன்றையும் மீண்டும் சரிபாருங்கள்.' },
};

/** Shown as the source of the fixed messages above, which come from no textbook page. */
export const LIBRARY_SOURCE: L3 = { en: 'EduNova Grade 6 lessons', si: 'EduNova 6 ශ්‍රේණියේ පාඩම්', ta: 'EduNova தரம் 6 பாடங்கள்' };

/** Lead-ins for the answer without AI. */
export const LEAD = {
  unsure: {
    en: 'I am not sure about that one. Here is something from our lesson.',
    si: 'ඒ ගැන මට හරියටම කියන්න බැහැ. මේ අපේ පාඩමේ තියෙන දෙයක්.',
    ta: 'அதைப் பற்றி எனக்கு உறுதியாகத் தெரியவில்லை. இதோ, நமது பாடத்தில் உள்ள ஒன்று.',
  },
  example: { en: 'Here is an example.', si: 'මෙන්න උදාහරණයක්.', ta: 'இதோ ஓர் எடுத்துக்காட்டு.' },
  hint: { en: 'Here is a hint to help you think.', si: 'හිතන්න උදව් වෙන ඉඟියක් මෙන්න.', ta: 'சிந்திக்க உதவும் ஒரு குறிப்பு இதோ.' },
  tryIt: { en: 'What do you think now?', si: 'දැන් ඔයාට හිතෙන්නේ මොකක්ද?', ta: 'இப்போது நீங்கள் என்ன நினைக்கிறீர்கள்?' },
  compare: {
    en: 'Thank you for trying! Here is one good answer. See how yours is the same or different.',
    si: 'උත්සාහ කළාට ස්තුතියි! මෙන්න හොඳ පිළිතුරක්. ඔයාගේ පිළිතුර මේකට සමානද, වෙනස්ද කියලා බලන්න.',
    ta: 'முயற்சி செய்ததற்கு நன்றி! இதோ ஒரு நல்ல விடை. உங்கள் விடை இதைப் போல உள்ளதா, வேறுபடுகிறதா என்று பாருங்கள்.',
  },
  simple: { en: 'Here it is in a shorter way.', si: 'මෙන්න ඒක තව කෙටියෙන්.', ta: 'இதோ, அது இன்னும் சுருக்கமாக.' },
  right: { en: 'Yes, that is right!', si: 'ඔව්, ඒක හරි!', ta: 'ஆம், அது சரி!' },
  /** The first miss: never followed by the answer. */
  almost: { en: 'Good try, and not quite there yet.', si: 'හොඳ උත්සාහයක්, ඒත් තව ටිකක් ඉතුරුයි.', ta: 'நல்ல முயற்சி, இன்னும் சற்று மீதம் உள்ளது.' },
  /** The second miss: the answer follows, with the reason. */
  together: { en: 'You kept trying, well done. Let us look at the answer together.', si: 'ඔයා දිගටම උත්සාහ කළා, ඒක හොඳයි. අපි උත්තරේ එකට බලමු.', ta: 'நீங்கள் தொடர்ந்து முயன்றீர்கள், நன்று. நாம் விடையைச் சேர்ந்து பார்ப்போம்.' },
  now: { en: 'Now you try.', si: 'දැන් ඔයා උත්සාහ කරන්න.', ta: 'இப்போது நீங்கள் முயற்சி செய்யுங்கள்.' },
} satisfies Record<string, L3>;
