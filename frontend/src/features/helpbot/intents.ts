/**
 * What the site help bot knows: one entry per topic, with keywords in English, Sinhala and Tamil and an answer
 * for each kind of person (student / teacher / admin / guest = not signed in, or `any`).
 * Answers are free text per locale (like mocks/tutorContent.ts), so they live here rather than in the locale files.
 * To teach the bot something new: add an intent, give it strong keywords (weight 3), a few weaker ones (1-2),
 * and add a case to helpbot.test.ts.
 */
import type { Role } from '@/types';
import { buildKnowledge, type BotAction, type BotEnv, type Intent, type L3 } from './engine';

const l = (en: string, si: string, ta: string): L3 => ({ en, si, ta });

/** Page names, as the menus call them. */
const P = {
  home: l('Home', 'මුල් පිටුව', 'முகப்பு'),
  learn: l('Learn', 'ඉගෙනුම', 'கற்க'),
  path: l('My learning trail', 'මගේ ඉගෙනුම් මාවත', 'என் கற்றல் பாதை'),
  warmup: l('Warm-up quiz', 'සූදානම් ප්‍රශ්න', 'தயார் வினாடி வினா'),
  revision: l('Remember it again', 'නැවත මතක් කරමු', 'மீண்டும் நினைவுபடுத்து'),
  exams: l('Test results', 'පරීක්ෂණ ප්‍රතිඵල', 'தேர்வு முடிவுகள்'),
  ask: l('Ask Nova', 'නෝවාගෙන් අහන්න', 'நோவாவிடம் கேள்'),
  play: l('Play', 'සෙල්ලම්', 'விளையாடு'),
  games: l('Games', 'ක්‍රීඩා', 'விளையாட்டுகள்'),
  quests: l('Adventures', 'අභියෝග', 'சாகசங்கள்'),
  badges: l('My badges', 'මගේ ලාංඡන', 'என் பதக்கங்கள்'),
  me: l('Me', 'මම', 'நான்'),
  profile: l('My profile', 'මගේ පැතිකඩ', 'என் சுயவிவரம்'),
  classes: l('Classes', 'පන්ති', 'வகுப்புகள்'),
  overview: l('Overview', 'දළ විශ්ලේෂණය', 'கண்ணோட்டம்'),
  users: l('Users', 'පරිශීලකයින්', 'பயனர்கள்'),
  curriculum: l('Curriculum', 'විෂය නිර්දේශය', 'பாடத்திட்டம்'),
  audit: l('Audit log', 'විගණන සටහන', 'தணிக்கைப் பதிவு'),
  signin: l('Sign in', 'පිවිසෙන්න', 'உள்நுழை'),
};
const go = (to: string, label: L3): BotAction => ({ kind: 'link', to, label });
const profilePath = (role: BotEnv['role']) => (role === 'guest' ? '/login' : `/${role}/profile`);
const toProfile = (env: BotEnv): BotAction[] => (env.role === 'guest' ? [go('/login', P.signin)] : [go(profilePath(env.role), P.profile)]);

const S: Role[] = ['student'];
const T: Role[] = ['teacher'];
const A: Role[] = ['admin'];

const INTENTS: Intent[] = [
  // ---------- small talk ----------
  {
    id: 'greeting',
    smallTalk: true,
    label: l('Hello', 'ආයුබෝවන්', 'வணக்கம்'),
    keywords: { hi: 3, hello: 3, hey: 3, hiya: 3, helo: 3, halo: 3, ayubowan: 3, vanakkam: 3, 'ආයුබෝවන්': 3, 'හායි': 3, 'හලෝ': 3, 'வணக்கம்': 3, 'ஹாய்': 3, 'ஹலோ': 3 },
    phrases: { 'good morning': 3, 'good afternoon': 3, 'good evening': 3, 'සුබ උදෑසනක්': 3, 'காலை வணக்கம்': 3 },
    answer: {
      student: l(
        'Hi{name}! I am Nova. Ask me about this website, or about your lessons.',
        'ආයුබෝවන්{name}! මම නෝවා. මේ වෙබ් අඩවිය ගැන හරි, ඔයාගේ පාඩම් ගැන හරි මගෙන් අහන්න.',
        'வணக்கம்{name}! நான் நோவா. இந்தத் தளத்தைப் பற்றியோ உங்கள் பாடங்களைப் பற்றியோ என்னிடம் கேளுங்கள்.',
      ),
      any: l(
        'Hi{name}! I can help you find your way around EduNova. What would you like to do?',
        'ආයුබෝවන්{name}! EduNova තුළ ඔබට අවශ්‍ය දේ සොයා ගැනීමට මට උදව් කළ හැකියි. ඔබට කුමක් කිරීමට අවශ්‍යද?',
        'வணக்கம்{name}! EduNova-வில் உங்களுக்குத் தேவையானதைக் கண்டுபிடிக்க நான் உதவுவேன். நீங்கள் என்ன செய்ய விரும்புகிறீர்கள்?',
      ),
    },
  },
  {
    id: 'thanks',
    smallTalk: true,
    label: l('Thanks', 'ස්තූතියි', 'நன்றி'),
    keywords: { thanks: 3, thank: 3, thx: 3, thanku: 3, thnx: 3, ty: 3, sthuthi: 3, isthuthi: 3, nandri: 3, cheers: 2, 'ස්තූතියි': 3, 'ස්තුතියි': 3, 'நன்றி': 3 },
    answer: {
      any: l(
        'You are welcome! Ask me anything else any time.',
        'සතුටුයි! වෙන ඕනෑම දෙයක් ඕනෑම වෙලාවක අහන්න.',
        'மகிழ்ச்சி! வேறு ஏதாவது தேவைப்பட்டால் எப்போது வேண்டுமானாலும் கேளுங்கள்.',
      ),
    },
  },
  {
    id: 'bye',
    smallTalk: true,
    label: l('Bye', 'ගිහින් එන්නම්', 'போய் வருகிறேன்'),
    keywords: { bye: 3, goodbye: 3, cya: 3, 'බායි': 3 },
    phrases: { 'see you': 3, 'ගිහින් එන්නම්': 3, 'போய் வருகிறேன்': 3, 'பிறகு பார்க்கலாம்': 3 },
    answer: {
      any: l(
        'Bye! I am here in the corner whenever you need help.',
        'ගිහින් එන්න! උදව් ඕනෑ වුණාම මම මේ කෙළවරේ ඉන්නවා.',
        'போய் வாருங்கள்! உதவி தேவைப்படும்போது நான் இந்த மூலையில் இருப்பேன்.',
      ),
    },
  },
  {
    id: 'about',
    smallTalk: true,
    label: l('What can you do?', 'ඔබට කළ හැක්කේ මොනවාද?', 'நீங்கள் என்ன செய்வீர்கள்?'),
    keywords: { help: 2, bot: 2, assistant: 2, helper: 2, chatbot: 3, 'උදව්': 2, 'உதவி': 2 },
    phrases: { 'what can you do': 3, '=who are you': 3, '=what are you': 3, 'who are you nova': 3, 'who is nova': 3, 'ඔබට කළ හැක්කේ': 3, 'ඔයාට පුළුවන් මොනවද': 3, '=நீங்கள் என்ன செய்வீர்கள்': 3, 'are you a robot': 3, 'ඔබ කවුද': 3, 'ඔයා කවුද': 3, 'நீ யார்': 3, 'நீங்கள் யார்': 3 },
    answer: {
      student: l(
        'I am Nova, a computer helper. I can show you where things are on this website, like "where are my badges?". I can also explain your Grade 6 lessons, like "what is a fraction?".',
        'මම නෝවා, පරිගණක උදව්කරුවෙක්. "මගේ ලාංඡන කොහෙද?" වගේ, මේ වෙබ් අඩවියේ දේවල් තියෙන තැන් මට පෙන්වන්න පුළුවන්. "භාග කියන්නේ මොනවද?" වගේ, 6 ශ්‍රේණියේ පාඩම් පැහැදිලි කරන්නත් පුළුවන්.',
        'நான் நோவா, ஒரு கணினி உதவியாளர். "என் பதக்கங்கள் எங்கே?" போல, இந்தத் தளத்தில் எது எங்கே உள்ளது என்று காட்டுவேன். "பின்னம் என்றால் என்ன?" போல, தரம் 6 பாடங்களையும் விளக்குவேன்.',
      ),
      any: l(
        'I am the EduNova helper. I answer questions about using this website: where things are, how they work and how to change settings. Short questions work best, like "where are my badges?" or "turn on dark mode".',
        'මම EduNova සහායකයා. මේ වෙබ් අඩවිය භාවිත කිරීම ගැන ප්‍රශ්නවලට මම පිළිතුරු දෙනවා: දේවල් තියෙන තැන, ඒවා වැඩ කරන විදිහ සහ සැකසුම් වෙනස් කරන විදිහ. කෙටි ප්‍රශ්න හොඳින්ම වැඩ කරනවා, උදා: "මගේ ලාංඡන කොහෙද?" හෝ "අඳුරු ප්‍රකාරය දාන්න".',
        'நான் EduNova உதவியாளர். இந்தத் தளத்தைப் பயன்படுத்துவது பற்றிய கேள்விகளுக்குப் பதில் சொல்வேன்: எது எங்கே உள்ளது, அவை எப்படி வேலை செய்கின்றன, அமைப்புகளை எப்படி மாற்றுவது. சிறிய கேள்விகள் சிறப்பாக வேலை செய்யும், உதாரணமாக "என் பதக்கங்கள் எங்கே?" அல்லது "இருண்ட பயன்முறையை இயக்கு".',
      ),
    },
    more: {
      student: l(
        'For questions about the website I look for words I know. For schoolwork I look in your Grade 6 lessons and show where the answer comes from. I can be wrong, so check your book or ask your teacher too.',
        'වෙබ් අඩවිය ගැන ප්‍රශ්නවලට මම දන්නා වචන සොයනවා. පාසල් වැඩවලට ඔයාගේ 6 ශ්‍රේණියේ පාඩම් බලලා, උත්තරය ආවේ කොහෙන්ද කියලාත් පෙන්වනවා. මට වැරදෙන්නත් පුළුවන්, ඒ නිසා පොතත් බලන්න, නැත්නම් ගුරුවරයාගෙන් අහන්න.',
        'தளத்தைப் பற்றிய கேள்விகளுக்கு எனக்குத் தெரிந்த சொற்களைத் தேடுவேன். பாடக் கேள்விகளுக்கு உங்கள் தரம் 6 பாடங்களில் தேடி, பதில் எங்கிருந்து வந்தது என்றும் காட்டுவேன். நான் தவறலாம், அதனால் உங்கள் நூலையும் பாருங்கள் அல்லது ஆசிரியரிடம் கேளுங்கள்.',
      ),
      any: l(
        'I work with simple rules, not AI: I look for words I know, so I can be wrong. If I do not understand, try other words or tap one of the suggestions.',
        'මම වැඩ කරන්නේ සරල නීති මගින්, AI නොවේ: මම දන්නා වචන සොයනවා, ඒ නිසා මට වැරදෙන්න පුළුවන්. මට තේරුණේ නැත්නම් වෙනත් වචන භාවිත කරන්න, නැත්නම් යෝජනාවක් ඔබන්න.',
        'நான் எளிய விதிகளால் வேலை செய்கிறேன், AI அல்ல: எனக்குத் தெரிந்த சொற்களைத் தேடுகிறேன், அதனால் தவறு நடக்கலாம். புரியவில்லை என்றால் வேறு சொற்களைப் பயன்படுத்துங்கள் அல்லது ஒரு பரிந்துரையைத் தட்டுங்கள்.',
      ),
    },
  },
  {
    id: 'this-page',
    label: l('This page', 'මේ පිටුව', 'இந்தப் பக்கம்'),
    keywords: { page: 1 },
    phrases: { 'this page': 3, 'what is this': 3, 'where am i': 3, 'what do i do here': 3, 'what can i do here': 3, 'මේ පිටුව': 3, 'මේ මොකක්ද': 3, 'இந்தப் பக்க': 3, 'இது என்ன': 3 },
    answer: {
      any: l(
        'I do not have notes about this page yet. Ask me about a part of the site, for example "games" or "profile".',
        'මේ පිටුව ගැන මට තවම සටහන් නැහැ. වෙබ් අඩවියේ කොටසක් ගැන අහන්න, උදා: "ක්‍රීඩා" හෝ "පැතිකඩ".',
        'இந்தப் பக்கம் பற்றி என்னிடம் இன்னும் குறிப்புகள் இல்லை. தளத்தின் ஒரு பகுதி பற்றிக் கேளுங்கள், உதாரணமாக "விளையாட்டுகள்" அல்லது "சுயவிவரம்".',
      ),
    },
  },

  // ---------- student area ----------
  {
    id: 'home',
    label: P.home,
    keywords: { home: 2.5, dashboard: 3, today: 2, plan: 1.5, 'මුල් පිටුව': 3, 'අද දවසේ': 2, 'முகப்பு': 3, 'இன்று': 1.5 },
    phrases: { 'main page': 3, 'start page': 3, 'what should i do': 2, 'what to do today': 3 },
    answer: {
      student: l(
        'Home shows your plan for today: your next lesson, a quick revision and anything you left halfway. Tap Home in the menu any time.',
        'මුල් පිටුවේ අද දවසේ සැලැස්ම තියෙනවා: ඊළඟ පාඩම, කෙටි පුනරීක්ෂණයක් සහ ඔබ අතරමඟ නැවැත්වූ දේ. ඕනෑම වෙලාවක මෙනුවේ මුල් පිටුව ඔබන්න.',
        'முகப்பில் இன்றைய திட்டம் இருக்கும்: அடுத்த பாடம், சிறிய மீள்பார்வை, பாதியில் விட்டவை. எப்போது வேண்டுமானாலும் மெனுவில் முகப்பைத் தட்டுங்கள்.',
      ),
      teacher: l(
        'Your home page is Classes. It lists each of your classes with a quick view of how it is doing.',
        'ඔබේ මුල් පිටුව පන්ති පිටුවයි. එහි ඔබේ එක් එක් පන්තිය කොහොමද යන්නේ කියා කෙටියෙන් පෙන්වනවා.',
        'உங்கள் முகப்புப் பக்கம் வகுப்புகள். உங்கள் ஒவ்வொரு வகுப்பும் எப்படிப் போகிறது என்பதைச் சுருக்கமாகக் காட்டும்.',
      ),
      admin: l(
        'Your home page is Overview: a summary of people, curriculum and records.',
        'ඔබේ මුල් පිටුව දළ විශ්ලේෂණයයි: පුද්ගලයින්, විෂය නිර්දේශය සහ වාර්තා පිළිබඳ සාරාංශයක්.',
        'உங்கள் முகப்புப் பக்கம் கண்ணோட்டம்: நபர்கள், பாடத்திட்டம், பதிவுகள் பற்றிய சுருக்கம்.',
      ),
      guest: l(
        'Sign in first. You will then land on your home page.',
        'මුලින්ම පිවිසෙන්න. එවිට ඔබ ඔබේ මුල් පිටුවට යනවා.',
        'முதலில் உள்நுழையுங்கள். பின்னர் உங்கள் முகப்புப் பக்கத்துக்குச் செல்வீர்கள்.',
      ),
    },
    actions: { student: [go('/student', P.home)], teacher: [go('/teacher', P.classes)], admin: [go('/admin', P.overview)], guest: [go('/login', P.signin)] },
  },
  {
    id: 'lessons',
    roles: S,
    label: P.path,
    keywords: { lesson: 3, padam: 3, paadam: 3, paadangal: 3, learn: 2.7, path: 3, trail: 3, unit: 2, study: 2, step: 1.5, continue: 1, chapter: 2, 'පාඩම': 3, 'ඉගෙන': 2, 'මාවත': 2.5, 'ඒකකය': 2, 'பாடம்': 3, 'பாடங்': 3, 'கற்': 2, 'பாதை': 2.5, 'அலகு': 2 },
    phrases: { 'learning trail': 3, 'learning path': 3, 'next lesson': 3 },
    answer: {
      student: l(
        'Your lessons are on My learning trail (Learn, then My learning trail). Do one step at a time: finished steps get a tick and the next one opens.',
        'ඔබේ පාඩම් තියෙන්නේ මගේ ඉගෙනුම් මාවතේ (ඉගෙනුම, ඊට පස්සේ මගේ ඉගෙනුම් මාවත). වරකට එක පියවරක් කරන්න: අවසන් කළ පියවරට හරි ලකුණක් ලැබී ඊළඟ එක විවෘත වෙනවා.',
        'உங்கள் பாடங்கள் என் கற்றல் பாதையில் உள்ளன (கற்க, பிறகு என் கற்றல் பாதை). ஒரு நேரத்தில் ஒரு படி செய்யுங்கள்: முடித்த படிக்கு டிக் கிடைக்கும், அடுத்தது திறக்கும்.',
      ),
    },
    more: {
      student: l(
        'Each unit is a set of steps: lessons, practice and a short quiz. Finish every step in a unit to complete it. Finishing steps also earns XP and badges.',
        'සෑම ඒකකයක්ම පියවර කිහිපයකින් සැදී තියෙනවා: පාඩම්, පුහුණුව සහ කෙටි ප්‍රශ්නාවලියක්. ඒකකයක සියලු පියවර අවසන් කළ විට එය සම්පූර්ණයි. පියවර අවසන් කිරීමෙන් XP සහ ලාංඡනත් ලැබෙනවා.',
        'ஒவ்வொரு அலகிலும் சில படிகள் உள்ளன: பாடங்கள், பயிற்சி, ஒரு சிறிய வினாடி வினா. அலகின் எல்லாப் படிகளையும் முடித்தால் அது நிறைவடையும். படிகளை முடித்தால் XP-யும் பதக்கங்களும் கிடைக்கும்.',
      ),
    },
    actions: { student: [go('/student/path', P.path)] },
    next: ['warmup', 'revision', 'xp'],
  },
  {
    id: 'warmup',
    roles: S,
    label: P.warmup,
    keywords: { warmup: 3, warm: 2.5, diagnostic: 3, placement: 2.5, 'සූදානම්': 3, 'தயார்': 3 },
    phrases: { 'warm up': 3, 'what i know': 2, 'what i already know': 3, 'first quiz': 2 },
    answer: {
      student: l(
        'The Warm-up quiz (Learn, then Warm-up quiz) shows Nova what you already know, so your lessons start at the right place. It is not a test: there are no marks.',
        'සූදානම් ප්‍රශ්න (ඉගෙනුම, ඊට පස්සේ සූදානම් ප්‍රශ්න) ඔබ දැනටමත් දන්නා දේ නෝවාට පෙන්වනවා, එවිට ඔබේ පාඩම් නිවැරදි තැනින් පටන් ගන්නවා. මෙය විභාගයක් නොවේ: ලකුණු නැහැ.',
        'தயார் வினாடி வினா (கற்க, பிறகு தயார் வினாடி வினா) நீங்கள் ஏற்கெனவே அறிந்ததை நோவாவுக்குக் காட்டும், அதனால் உங்கள் பாடங்கள் சரியான இடத்தில் தொடங்கும். இது தேர்வு அல்ல: மதிப்பெண்கள் இல்லை.',
      ),
    },
    actions: { student: [go('/student/diagnostic', P.warmup)] },
    next: ['lessons', 'exams'],
  },
  {
    id: 'revision',
    roles: S,
    label: P.revision,
    keywords: { revision: 3, revise: 3, review: 2.5, remember: 2.5, flashcard: 3, forget: 2, memory: 2, 'පුනරීක්ෂණ': 3, 'නැවත මතක්': 3, 'මතක': 1.5, 'අමතක': 2, 'மீள்பார்வை': 3, 'நினைவு': 3, 'மறந்': 2 },
    phrases: { 'remember it again': 3, 'practice old': 2 },
    answer: {
      student: l(
        'Remember it again (Learn, then Remember it again) asks a few quick questions about things you learned before, just when you might start to forget them.',
        'නැවත මතක් කරමු (ඉගෙනුම, ඊට පස්සේ නැවත මතක් කරමු) කලින් ඉගෙන ගත් දේ ගැන කෙටි ප්‍රශ්න කිහිපයක් අහනවා, ඔබට ඒවා අමතක වෙන්න පටන් ගන්න කලින්ම.',
        'மீண்டும் நினைவுபடுத்து (கற்க, பிறகு மீண்டும் நினைவுபடுத்து) முன்பு கற்றவை பற்றிச் சில சிறிய கேள்விகளைக் கேட்கும், நீங்கள் அவற்றை மறக்கத் தொடங்கும் நேரத்தில்.',
      ),
    },
    more: {
      student: l(
        'A few cards a day is enough. Doing your first card earns a badge, and remembering 5 cards in a row earns another.',
        'දවසකට කාඩ්පත් කිහිපයක් ඇති. පළමු කාඩ්පත කළාම ලාංඡනයක් ලැබෙනවා, කාඩ්පත් 5ක් පිළිවෙළින් මතක තියාගත්තොත් තවත් එකක් ලැබෙනවා.',
        'ஒரு நாளுக்குச் சில அட்டைகள் போதும். முதல் அட்டையைச் செய்தால் ஒரு பதக்கம் கிடைக்கும், தொடர்ந்து 5 அட்டைகளை நினைவில் வைத்தால் இன்னொன்று கிடைக்கும்.',
      ),
    },
    actions: { student: [go('/student/revision', P.revision)] },
    next: ['lessons', 'badges'],
  },
  {
    id: 'exams',
    roles: S,
    label: P.exams,
    keywords: { exam: 3, test: 3, result: 3, score: 2.5, mark: 2, quiz: 1.5, progress: 1.5, strong: 1, 'විභාග': 3, 'පරීක්ෂණ': 3, 'ප්‍රතිඵල': 3, 'ලකුණු': 2, 'தேர்வு': 3, 'முடிவு': 2.5, 'மதிப்பெண்': 2.5 },
    phrases: { 'my progress': 2, 'how am i doing': 3, 'how strong am i': 3, 'test results': 3 },
    answer: {
      student: l(
        'Your tests are in Test results (Learn, then Test results). Open one to see how strong you are in each topic and what to practise next.',
        'ඔබේ පරීක්ෂණ තියෙන්නේ පරීක්ෂණ ප්‍රතිඵලවල (ඉගෙනුම, ඊට පස්සේ පරීක්ෂණ ප්‍රතිඵල). එකක් විවෘත කළාම එක් එක් මාතෘකාවේ ඔබ කොච්චර ශක්තිමත්ද සහ ඊළඟට පුහුණු විය යුත්තේ මොනවාද කියා බලන්න පුළුවන්.',
        'உங்கள் தேர்வுகள் தேர்வு முடிவுகளில் உள்ளன (கற்க, பிறகு தேர்வு முடிவுகள்). ஒன்றைத் திறந்தால் ஒவ்வொரு தலைப்பிலும் நீங்கள் எவ்வளவு வலுவாக இருக்கிறீர்கள், அடுத்து எதைப் பயிற்சி செய்வது என்று பார்க்கலாம்.',
      ),
    },
    actions: { student: [go('/student/exams', P.exams)] },
    next: ['revision', 'lessons'],
  },
  {
    id: 'tutor',
    label: P.ask,
    keywords: { nova: 3, tutor: 3, ai: 2, ask: 1.5, 'නෝවා': 3, 'நோவா': 3 },
    phrases: { 'ask nova': 3, 'ask a question': 2.5, 'ai tutor': 3 },
    answer: {
      student: l(
        'Ask Nova (the Ask tab) answers questions about your schoolwork and shows the textbook page it used, so you can check it yourself.',
        'නෝවාගෙන් අහන්න (අහන්න ටැබය) ඔබේ පාසල් වැඩ ගැන ප්‍රශ්නවලට පිළිතුරු දෙනවා, සහ භාවිත කළ පෙළපොතේ පිටුවත් පෙන්වනවා, ඔබටම පරීක්ෂා කරන්න පුළුවන් වෙන්න.',
        'நோவாவிடம் கேள் (கேள் தாவல்) உங்கள் பள்ளிப் பாடக் கேள்விகளுக்குப் பதில் சொல்லும், பயன்படுத்திய பாடநூல் பக்கத்தையும் காட்டும், நீங்களே சரிபார்க்கலாம்.',
      ),
      teacher: l(
        'Nova is the students’ study helper (their Ask tab). It answers schoolwork questions and always shows the textbook pages it used.',
        'නෝවා යනු සිසුන්ගේ අධ්‍යයන සහායකයායි (ඔවුන්ගේ අහන්න ටැබය). එය පාසල් වැඩ ගැන ප්‍රශ්නවලට පිළිතුරු දෙන අතර භාවිත කළ පෙළපොත් පිටු සැමවිටම පෙන්වනවා.',
        'நோவா மாணவர்களின் படிப்பு உதவியாளர் (அவர்களின் கேள் தாவல்). இது பள்ளிப் பாடக் கேள்விகளுக்குப் பதில் சொல்லி, பயன்படுத்திய பாடநூல் பக்கங்களை எப்போதும் காட்டும்.',
      ),
      any: l(
        'Nova is the students’ study helper (their Ask tab). It answers schoolwork questions and always shows the textbook pages it used.',
        'නෝවා යනු සිසුන්ගේ අධ්‍යයන සහායකයායි (ඔවුන්ගේ අහන්න ටැබය). එය පාසල් වැඩ ගැන ප්‍රශ්නවලට පිළිතුරු දෙන අතර භාවිත කළ පෙළපොත් පිටු සැමවිටම පෙන්වනවා.',
        'நோவா மாணவர்களின் படிப்பு உதவியாளர் (அவர்களின் கேள் தாவல்). இது பள்ளிப் பாடக் கேள்விகளுக்குப் பதில் சொல்லி, பயன்படுத்திய பாடநூல் பக்கங்களை எப்போதும் காட்டும்.',
      ),
    },
    more: {
      student: l(
        'Type a question like "how do I add fractions?". Under each answer, tap "Where is this from?" to see the book and page. Asking your first question earns a badge.',
        '"භාග එකතු කරන්නේ කොහොමද?" වගේ ප්‍රශ්නයක් ලියන්න. සෑම පිළිතුරක් යටම, පොත සහ පිටුව බලන්න "මෙය කොහෙන්ද?" ඔබන්න. ඔබේ පළමු ප්‍රශ්නය ඇසීමෙන් ලාංඡනයක් ලැබෙනවා.',
        '"பின்னங்களை எப்படிக் கூட்டுவது?" போன்ற கேள்வியை எழுதுங்கள். ஒவ்வொரு பதிலின் கீழும், நூலையும் பக்கத்தையும் பார்க்க "இது எங்கிருந்து?" என்பதைத் தட்டுங்கள். முதல் கேள்வி கேட்டால் ஒரு பதக்கம் கிடைக்கும்.',
      ),
    },
    actions: { student: [go('/student/tutor', P.ask)] },
    next: ['schoolwork', 'lessons'],
  },
  {
    id: 'schoolwork',
    label: l('Schoolwork questions', 'පාසල් වැඩ ප්‍රශ්න', 'பள்ளிப் பாடக் கேள்விகள்'),
    keywords: {
      homework: 3, fraction: 3, maths: 2, math: 2, mathematics: 2, science: 2, ict: 1.5, grammar: 2, equation: 2.5, plant: 2, solve: 2, sum: 1.5, answer: 1, subject: 1,
      'ගෙදර වැඩ': 3, 'ගණිත': 2, 'විද්‍යා': 2, 'භාග': 3, 'வீட்டுப்பாட': 3, 'கணித': 2, 'அறிவியல்': 2, 'பின்ன': 3,
    },
    phrases: { 'what is a': 1, 'explain to me': 1.5, 'how do i solve': 3 },
    answer: {
      student: l(
        'Just ask me here, for example "how do plants make food?". I look in your Grade 6 lessons and show where the answer comes from.',
        'මෙතැනම මගෙන් අහන්න, උදා: "ශාක ආහාර හදන්නේ කොහොමද?". මම ඔයාගේ 6 ශ්‍රේණියේ පාඩම් බලලා, උත්තරය ආවේ කොහෙන්ද කියලාත් පෙන්වනවා.',
        'இங்கேயே என்னிடம் கேளுங்கள், உதாரணமாக "தாவரங்கள் எப்படி உணவு தயாரிக்கும்?". உங்கள் தரம் 6 பாடங்களில் தேடி, பதில் எங்கிருந்து வந்தது என்றும் காட்டுவேன்.',
      ),
      any: l(
        'I only help with using the website. Schoolwork questions are for Nova, the students’ tutor in their Ask tab.',
        'මම උදව් කරන්නේ වෙබ් අඩවිය භාවිතයට පමණයි. පාසල් වැඩ ප්‍රශ්න නෝවා සඳහායි, එය සිසුන්ගේ අහන්න ටැබයේ ඇති උපදේශකයායි.',
        'நான் தளத்தைப் பயன்படுத்த மட்டுமே உதவுவேன். பள்ளிப் பாடக் கேள்விகள் நோவாவுக்கானவை, அது மாணவர்களின் கேள் தாவலில் உள்ள ஆசிரியர்.',
      ),
    },
    actions: { student: [go('/student/tutor', P.ask)] },
    next: ['tutor'],
  },
  {
    id: 'games',
    roles: S,
    label: P.games,
    keywords: { game: 3, gamez: 3, play: 2, sellam: 3, kreeda: 3, vilaiyattu: 3, vilayattu: 3, fun: 1.5, star: 1, bored: 1.5, 'ක්‍රීඩා': 3, 'සෙල්ලම්': 3, 'ගේම්': 3, 'கேம்': 3, 'விளையாட்டு': 3, 'விளையாட': 3 },
    phrases: { 'wanna play': 3, 'want to play': 3, 'lets play': 3 },
    answer: {
      student: l(
        'Games are under Play, then Games. Pick a subject, play and earn stars. Finishing games earns badges too.',
        'ක්‍රීඩා තියෙන්නේ සෙල්ලම් යටතේ, ඊට පස්සේ ක්‍රීඩා. විෂයයක් තෝරා, සෙල්ලම් කර තරු ලබා ගන්න. ක්‍රීඩා අවසන් කිරීමෙන් ලාංඡනත් ලැබෙනවා.',
        'விளையாட்டுகள் விளையாடு பகுதியில், பிறகு விளையாட்டுகள். ஒரு பாடத்தைத் தேர்ந்தெடுத்து, விளையாடி நட்சத்திரங்களைப் பெறுங்கள். விளையாட்டுகளை முடித்தால் பதக்கங்களும் கிடைக்கும்.',
      ),
    },
    more: {
      student: l(
        'There are games for every subject. Playing games from 2 different subjects, and later from all 5, earns special badges.',
        'සෑම විෂයයකටම ක්‍රීඩා තියෙනවා. විෂය 2කින්, පසුව විෂය 5ම වලින් ක්‍රීඩා කිරීමෙන් විශේෂ ලාංඡන ලැබෙනවා.',
        'ஒவ்வொரு பாடத்துக்கும் விளையாட்டுகள் உள்ளன. 2 வெவ்வேறு பாடங்களிலிருந்தும், பின்னர் 5 பாடங்களிலிருந்தும் விளையாடினால் சிறப்புப் பதக்கங்கள் கிடைக்கும்.',
      ),
    },
    actions: { student: [go('/student/games', P.games)] },
    next: ['quests', 'badges'],
  },
  {
    id: 'quests',
    roles: S,
    label: P.quests,
    keywords: { quest: 3, adventure: 3, challenge: 2.5, mission: 2.5, 'අභියෝග': 3, 'சாகச': 3, 'சவால்': 2.5 },
    answer: {
      student: l(
        'Adventures (Play, then Adventures) are little challenges made of a few missions. Finish all the missions to complete one and earn XP.',
        'අභියෝග (සෙල්ලම්, ඊට පස්සේ අභියෝග) යනු මෙහෙයුම් කිහිපයකින් සැදුණු කුඩා අභියෝගයි. එකක් සම්පූර්ණ කිරීමට සියලු මෙහෙයුම් අවසන් කර XP ලබා ගන්න.',
        'சாகசங்கள் (விளையாடு, பிறகு சாகசங்கள்) சில பணிகளைக் கொண்ட சிறிய சவால்கள். ஒன்றை நிறைவு செய்ய எல்லாப் பணிகளையும் முடித்து XP பெறுங்கள்.',
      ),
    },
    actions: { student: [go('/student/quests', P.quests)] },
    next: ['games', 'xp'],
  },
  {
    id: 'badges',
    roles: S,
    label: P.badges,
    keywords: { badge: 3, lanchana: 3, pathakkam: 3, award: 2.5, prize: 2.5, reward: 2, achievement: 2.5, trophy: 2.5, unlock: 1.5, earn: 1, collect: 1, 'ලාංඡන': 3, 'ත්‍යාග': 2.5, 'பதக்க': 3, 'பரிசு': 2.5 },
    answer: {
      student: l(
        'My badges (Play, then Badges) shows the badges you got and the ones still to get. Under a badge you do not have yet, tap "How to get it" to go where you can earn it.',
        'මගේ ලාංඡන (සෙල්ලම්, ඊට පස්සේ ලාංඡන) ඔබට ලැබුණු ලාංඡන සහ තවම ලබාගත යුතු ඒවා පෙන්වනවා. තවම නැති ලාංඡනයක් යට "ලබාගන්නේ කොහොමද" ඔබා එය ලබාගත හැකි තැනට යන්න.',
        'என் பதக்கங்கள் (விளையாடு, பிறகு பதக்கங்கள்) நீங்கள் பெற்றவற்றையும் இன்னும் பெற வேண்டியவற்றையும் காட்டும். இன்னும் கிடைக்காத பதக்கத்தின் கீழ் "இதை எப்படிப் பெறுவது" என்பதைத் தட்டி, அதைப் பெறக்கூடிய இடத்துக்குச் செல்லுங்கள்.',
      ),
    },
    more: {
      student: l(
        'Badges are just for you: nobody else sees them and there is no ranking. Take your time, they wait for you.',
        'ලාංඡන ඔබට පමණයි: වෙන කිසිවෙකුට ඒවා පෙනෙන්නේ නැහැ, ශ්‍රේණිගත කිරීමකුත් නැහැ. හෙමින් කරන්න, ඒවා ඔබ එනතුරු බලා ඉන්නවා.',
        'பதக்கங்கள் உங்களுக்கு மட்டுமே: வேறு யாரும் அவற்றைப் பார்க்க முடியாது, தரவரிசையும் இல்லை. நிதானமாகச் செய்யுங்கள், அவை உங்களுக்காகக் காத்திருக்கும்.',
      ),
    },
    actions: { student: [go('/student/badges', P.badges)] },
    next: ['xp', 'games', 'privacy'],
  },
  {
    id: 'xp',
    roles: S,
    label: l('XP and levels', 'XP සහ මට්ටම්', 'XP மற்றும் நிலைகள்'),
    keywords: { xp: 3, level: 3, point: 2.5, streak: 3, 'මට්ටම': 3, 'ලකුණු': 1.5, 'நிலை': 2.5, 'புள்ளி': 2.5 },
    phrases: { 'level up': 3, 'days in a row': 2.5 },
    answer: {
      student: l(
        'You earn XP for finishing lessons, practice, quizzes, games and adventures. XP fills your level meter on the Badges page.',
        'පාඩම්, පුහුණුව, ප්‍රශ්නාවලි, ක්‍රීඩා සහ අභියෝග අවසන් කිරීමෙන් XP ලැබෙනවා. XP මගින් ලාංඡන පිටුවේ ඔබේ මට්ටම් මීටරය පිරෙනවා.',
        'பாடங்கள், பயிற்சி, வினாடி வினாக்கள், விளையாட்டுகள், சாகசங்களை முடித்தால் XP கிடைக்கும். XP பதக்கங்கள் பக்கத்தில் உங்கள் நிலை அளவியை நிரப்பும்.',
      ),
    },
    more: {
      student: l(
        'A streak counts the days in a row you learned. Missing a day is fine: coming back after a break even earns a Welcome back badge.',
        'අඛණ්ඩ දින ගණන කියන්නේ ඔබ පිළිවෙළින් ඉගෙන ගත් දවස් ගණනයි. දවසක් මඟ හැරුණත් කමක් නැහැ: විවේකයකින් පසු ආපසු ආවොත් "නැවත සාදරයෙන් පිළිගනිමු" ලාංඡනයක්ම ලැබෙනවා.',
        'தொடர் நாட்கள் என்பது நீங்கள் தொடர்ந்து கற்ற நாட்களின் எண்ணிக்கை. ஒரு நாள் தவறினாலும் பரவாயில்லை: இடைவெளிக்குப் பிறகு திரும்பி வந்தால் "மீண்டும் வருக" பதக்கம் கூடக் கிடைக்கும்.',
      ),
    },
    actions: { student: [go('/student/badges', P.badges)] },
    next: ['badges', 'lessons'],
  },
  {
    id: 'tour',
    roles: S,
    label: l('Show me around', 'මට පෙන්වන්න', 'எனக்குச் சுற்றிக் காட்டு'),
    keywords: { tour: 3, guide: 2, around: 1.5, new: 1, 'සංචාර': 3, 'சுற்றி': 3 },
    phrases: { 'show me around': 3, 'first time': 2.5, 'i am new': 3, 'im new': 3, 'මට පෙන්වන්න': 3, 'எனக்குச் சுற்றிக் காட்டு': 3 },
    answer: {
      student: l(
        'Go to Me, then Show me around. Nova will walk you through each part of the app, step by step.',
        'මම වෙත ගොස්, මට පෙන්වන්න ඔබන්න. නෝවා ඔබට යෙදුමේ සෑම කොටසක්ම පියවරෙන් පියවර පෙන්වයි.',
        'நான் பகுதிக்குச் சென்று, எனக்குச் சுற்றிக் காட்டு என்பதைத் தட்டுங்கள். நோவா செயலியின் ஒவ்வொரு பகுதியையும் படிப்படியாகக் காட்டும்.',
      ),
    },
    actions: { student: [go('/student/me', P.me)] },
    next: ['home', 'lessons'],
  },

  // ---------- settings (everyone) ----------
  {
    id: 'profile',
    label: P.profile,
    keywords: { profile: 3, avatar: 3, picture: 2.5, pic: 2.5, photo: 2.5, setting: 3, name: 2, account: 2, colour: 1.5, color: 1.5, initials: 2.5, 'පැතිකඩ': 3, 'මගේ නම': 2.5, 'රූප': 2, 'சுயவிவர': 3, 'அவதார்': 3, 'பெயர்': 1.5, 'படம்': 2 },
    phrases: { 'change my name': 3 },
    answer: {
      student: l(
        'Go to Me, then My profile to change your name, avatar and colour. Photos cannot be uploaded: pick your initials or a picture.',
        'ඔබේ නම, පැතිකඩ රූපය සහ වර්ණය වෙනස් කිරීමට මම වෙත ගොස් මගේ පැතිකඩ ඔබන්න. ඡායාරූප උඩුගත කළ නොහැක: ඔබේ මුලකුරු හෝ රූපයක් තෝරන්න.',
        'உங்கள் பெயர், அவதார், நிறத்தை மாற்ற நான் பகுதிக்குச் சென்று என் சுயவிவரத்தைத் தட்டுங்கள். புகைப்படங்களைப் பதிவேற்ற முடியாது: முதலெழுத்துகளையோ ஒரு படத்தையோ தேர்ந்தெடுங்கள்.',
      ),
      any: l(
        'Open Profile in the menu to change your name, avatar, language, notifications, accessibility and password.',
        'ඔබේ නම, පැතිකඩ රූපය, භාෂාව, දැනුම්දීම්, ප්‍රවේශ්‍යතාව සහ මුරපදය වෙනස් කිරීමට මෙනුවේ පැතිකඩ විවෘත කරන්න.',
        'உங்கள் பெயர், அவதார், மொழி, அறிவிப்புகள், அணுகல்தன்மை, கடவுச்சொல்லை மாற்ற மெனுவில் சுயவிவரத்தைத் திறவுங்கள்.',
      ),
      guest: l(
        'Sign in first, then open your profile to change your name, avatar and settings.',
        'මුලින්ම පිවිසී, පසුව ඔබේ නම, පැතිකඩ රූපය සහ සැකසුම් වෙනස් කිරීමට පැතිකඩ විවෘත කරන්න.',
        'முதலில் உள்நுழைந்து, பின்னர் உங்கள் பெயர், அவதார், அமைப்புகளை மாற்றச் சுயவிவரத்தைத் திறவுங்கள்.',
      ),
    },
    actions: toProfile,
    next: ['a11y', 'password', 'language'],
  },
  {
    id: 'language',
    label: l('Language', 'භාෂාව', 'மொழி'),
    keywords: { language: 3, lang: 3, bashawa: 3, mozhi: 3, sinhala: 2.5, tamil: 2.5, english: 2, translate: 2.5, 'භාෂා': 3, 'සිංහල': 2.5, 'දෙමළ': 2.5, 'ඉංග්‍රීසි': 2, 'மொழி': 3, 'தமிழ்': 2.5, 'சிங்கள': 2.5, 'ஆங்கில': 2 },
    answer: {
      any: l(
        'Use the language menu at the top of the page; the whole site changes straight away. Or pick one here:',
        'පිටුවේ ඉහළ ඇති භාෂා මෙනුව භාවිත කරන්න; මුළු වෙබ් අඩවියම වහාම වෙනස් වෙනවා. නැත්නම් මෙතැනින් තෝරන්න:',
        'பக்கத்தின் மேலே உள்ள மொழி மெனுவைப் பயன்படுத்துங்கள்; முழுத் தளமும் உடனே மாறும். அல்லது இங்கே தேர்ந்தெடுங்கள்:',
      ),
    },
    actions: () => [
      { kind: 'locale', value: 'en', label: l('English', 'English', 'English') },
      { kind: 'locale', value: 'si', label: l('සිංහල', 'සිංහල', 'සිංහල') },
      { kind: 'locale', value: 'ta', label: l('தமிழ்', 'தமிழ்', 'தமிழ்') },
    ],
    next: ['theme', 'a11y'],
  },
  {
    id: 'theme',
    label: l('Light and dark mode', 'ආලෝක සහ අඳුරු ප්‍රකාරය', 'ஒளி மற்றும் இருண்ட பயன்முறை'),
    keywords: { dark: 3, light: 2.5, night: 2.5, nite: 2.5, theme: 3, mode: 1.5, bright: 2, black: 1.5, eye: 1, 'අඳුරු': 3, 'ආලෝක': 2.5, 'රාත්‍රී': 2.5, 'இருண்ட': 3, 'இருள்': 3, 'இருட்ட': 3, 'ஒளி': 2.5, 'இரவு': 2.5 },
    phrases: { 'too bright': 3, 'dark mode': 3, 'light mode': 3, 'night mode': 3 },
    answer: {
      any: l(
        'Use the moon or sun button at the top of the page to switch between light and dark. I can switch it for you:',
        'ආලෝක සහ අඳුරු ප්‍රකාර අතර මාරු වීමට පිටුවේ ඉහළ ඇති සඳ හෝ හිරු බොත්තම ඔබන්න. මටත් එය මාරු කරන්න පුළුවන්:',
        'ஒளி, இருண்ட பயன்முறைகளுக்கு இடையே மாற, பக்கத்தின் மேலே உள்ள நிலா அல்லது சூரியன் பொத்தானைத் தட்டுங்கள். நானும் மாற்றித் தருவேன்:',
      ),
    },
    actions: () => [
      { kind: 'theme', value: 'dark', label: l('Turn on dark mode', 'අඳුරු ප්‍රකාරය දාන්න', 'இருண்ட பயன்முறையை இயக்கு') },
      { kind: 'theme', value: 'light', label: l('Turn on light mode', 'ආලෝක ප්‍රකාරය දාන්න', 'ஒளி பயன்முறையை இயக்கு') },
    ],
    next: ['a11y', 'language'],
  },
  {
    id: 'a11y',
    label: l('Accessibility', 'ප්‍රවේශ්‍යතාව', 'அணுகல்தன்மை'),
    keywords: { accessibility: 3, bigger: 2.5, font: 2.5, letter: 1.5, txt: 1.5, small: 1.5, size: 1.5, zoom: 2, motion: 3, animation: 3, moving: 2, dizzy: 2, 'ප්‍රවේශ්‍යතා': 3, 'අකුරු': 2.5, 'චලන': 3, 'அணுகல்': 3, 'எழுத்து': 2.5, 'அசைவூட்ட': 3 },
    phrases: { 'large text': 3, 'larger text': 3, 'இயக்கத்தைக் குறை': 3, 'text size': 3, 'reduce motion': 3, 'hard to read': 3, 'විශාල අකුරු': 3, 'பெரிய எழுத்து': 3 },
    answer: {
      any: l(
        'Open your profile, then Accessibility. Larger text makes text and buttons bigger; Reduce motion stops animations. Both are saved on this device and work straight away.',
        'ඔබේ පැතිකඩ විවෘත කර, ප්‍රවේශ්‍යතාව බලන්න. විශාල අකුරු මගින් අකුරු සහ බොත්තම් ලොකු වෙනවා; චලනය අඩු කරන්න මගින් සජීවිකරණ නවතිනවා. දෙකම මේ උපාංගයේ සුරැකෙන අතර වහාම ක්‍රියාත්මක වෙනවා.',
        'உங்கள் சுயவிவரத்தைத் திறந்து, அணுகல்தன்மையைப் பாருங்கள். பெரிய எழுத்து எழுத்துகளையும் பொத்தான்களையும் பெரிதாக்கும்; இயக்கத்தைக் குறை அசைவூட்டங்களை நிறுத்தும். இரண்டும் இந்தச் சாதனத்தில் சேமிக்கப்பட்டு உடனே வேலை செய்யும்.',
      ),
    },
    actions: toProfile,
    next: ['theme', 'language'],
  },
  {
    id: 'password',
    label: l('Password', 'මුරපදය', 'கடவுச்சொல்'),
    keywords: { password: 3, passcode: 3, pswd: 3, pwd: 3, pin: 1.5, forgot: 2, 'මුරපද': 3, 'පාස්වර්ඩ්': 3, 'கடவுச்சொல்': 3, 'பாஸ்வேர்ட்': 3, 'பாஸ்வேர்டு': 3, 'අමතක': 1, 'மறந்': 1 },
    answer: {
      any: l(
        'You can change it in your profile under Change password (at least 8 characters). If you have forgotten it, ask your teacher or the school’s EduNova admin for help.',
        'ඔබේ පැතිකඩේ මුරපදය වෙනස් කරන්න යටතේ එය වෙනස් කළ හැකියි (අවම වශයෙන් අක්ෂර 8). එය අමතක වී ඇත්නම්, ඔබේ ගුරුවරයාගෙන් හෝ පාසලේ EduNova පරිපාලකගෙන් උදව් ඉල්ලන්න.',
        'உங்கள் சுயவிவரத்தில் கடவுச்சொல்லை மாற்று என்பதில் மாற்றலாம் (குறைந்தது 8 எழுத்துகள்). மறந்துவிட்டால், உங்கள் ஆசிரியரிடம் அல்லது பள்ளியின் EduNova நிர்வாகியிடம் உதவி கேளுங்கள்.',
      ),
      guest: l(
        'This is a demo: on the sign-in page, just choose a role (student, teacher or admin) to look around. No real password is checked.',
        'මෙය නිරූපණයකි: පිවිසුම් පිටුවේ භූමිකාවක් (සිසු, ගුරු හෝ පරිපාලක) තෝරා බලන්න. සැබෑ මුරපදයක් පරීක්ෂා කරන්නේ නැහැ.',
        'இது ஒரு மாதிரி: உள்நுழைவுப் பக்கத்தில் ஒரு பங்கைத் (மாணவர், ஆசிரியர் அல்லது நிர்வாகி) தேர்ந்தெடுத்துப் பாருங்கள். உண்மையான கடவுச்சொல் சரிபார்க்கப்படாது.',
      ),
    },
    actions: toProfile,
    next: ['profile', 'signout'],
  },
  {
    id: 'notifications',
    label: l('Notifications', 'දැනුම්දීම්', 'அறிவிப்புகள்'),
    keywords: { notification: 3, notify: 3, reminder: 3, remind: 2.5, alert: 2, email: 1.5, 'දැනුම්දීම්': 3, 'මතක් කිරීම්': 3, 'அறிவிப்பு': 3, 'நினைவூட்ட': 3 },
    answer: {
      any: l(
        'Choose what you want to hear about in your profile under Notifications, for example study reminders. In this demo nothing is actually sent.',
        'ඔබට දැනගන්න ඕනෑ දේ ඔබේ පැතිකඩේ දැනුම්දීම් යටතේ තෝරන්න, උදා: අධ්‍යයන මතක් කිරීම්. මෙම නිරූපණයේදී කිසිවක් ඇත්තටම යවන්නේ නැහැ.',
        'நீங்கள் எதைப் பற்றி அறிய விரும்புகிறீர்கள் என்பதை உங்கள் சுயவிவரத்தில் அறிவிப்புகள் பகுதியில் தேர்ந்தெடுங்கள், உதாரணமாகப் படிப்பு நினைவூட்டல்கள். இந்த மாதிரியில் எதுவும் உண்மையில் அனுப்பப்படாது.',
      ),
    },
    actions: toProfile,
    next: ['profile'],
  },
  {
    id: 'privacy',
    label: l('Privacy and my data', 'පෞද්ගලිකත්වය සහ මගේ දත්ත', 'தனியுரிமையும் என் தரவும்'),
    keywords: { privacy: 3, private: 3, data: 2.5, ranking: 3, leaderboard: 3, compare: 2, secret: 2, safe: 1.5, 'පෞද්ගලික': 3, 'දත්ත': 2.5, 'தனியுரிமை': 3, 'தனிப்பட்ட': 2.5, 'தரவு': 2.5 },
    phrases: { 'who can see': 3, 'can my teacher see': 3, 'my data': 3 },
    answer: {
      student: l(
        'Your badges and XP are private to you: there are no rankings and you are never compared with others. In this demo your details stay in this browser. Read more in My profile, under My data.',
        'ඔබේ ලාංඡන සහ XP ඔබට පමණක් පෞද්ගලිකයි: ශ්‍රේණිගත කිරීම් නැහැ, ඔබව කිසිවිටෙක අන් අය සමඟ සසඳන්නේ නැහැ. මෙම නිරූපණයේදී ඔබේ විස්තර මේ බ්‍රවුසරයේම තියෙනවා. වැඩි විස්තර මගේ පැතිකඩේ මගේ දත්ත යටතේ කියවන්න.',
        'உங்கள் பதக்கங்களும் XP-யும் உங்களுக்கு மட்டுமே: தரவரிசை இல்லை, மற்றவர்களுடன் ஒப்பிடப்பட மாட்டீர்கள். இந்த மாதிரியில் உங்கள் விவரங்கள் இந்த உலாவியிலேயே இருக்கும். மேலும் அறிய என் சுயவிவரத்தில் என் தரவு பகுதியைப் படியுங்கள்.',
      ),
      teacher: l(
        'You see readiness by topic so you can plan lessons. Students’ badges and XP stay private to them and are never ranked. Check-in prompts are visible only to you.',
        'පාඩම් සැලසුම් කිරීමට ඔබට මාතෘකා අනුව සූදානම පෙනෙනවා. සිසුන්ගේ ලාංඡන සහ XP ඔවුන්ට පමණක් පෞද්ගලිකව පවතින අතර කිසිවිටෙක ශ්‍රේණිගත කරන්නේ නැහැ. සුවදුක් විමසීම් ඉඟි පෙනෙන්නේ ඔබට පමණයි.',
        'பாடங்களைத் திட்டமிட, தலைப்பு வாரியான தயார்நிலையைப் பார்க்கலாம். மாணவர்களின் பதக்கங்களும் XP-யும் அவர்களுக்கு மட்டுமே, ஒருபோதும் தரவரிசைப்படுத்தப்படாது. நலம் விசாரிப்புக் குறிப்புகள் உங்களுக்கு மட்டுமே தெரியும்.',
      ),
      any: l(
        'Students’ badges and XP are private and never ranked. In this demo, data stays in the browser. The Audit log records important actions.',
        'සිසුන්ගේ ලාංඡන සහ XP පෞද්ගලික වන අතර කිසිවිටෙක ශ්‍රේණිගත කරන්නේ නැහැ. මෙම නිරූපණයේදී දත්ත බ්‍රවුසරයේම තියෙනවා. විගණන සටහනේ වැදගත් ක්‍රියා සටහන් වෙනවා.',
        'மாணவர்களின் பதக்கங்களும் XP-யும் தனிப்பட்டவை, ஒருபோதும் தரவரிசைப்படுத்தப்படாது. இந்த மாதிரியில் தரவு உலாவியிலேயே இருக்கும். தணிக்கைப் பதிவு முக்கியச் செயல்களைப் பதிவு செய்யும்.',
      ),
    },
    actions: toProfile,
    next: ['badges', 'profile'],
  },
  {
    id: 'signin',
    label: P.signin,
    keywords: { login: 3, signin: 3, logon: 3, register: 2, demo: 2, 'පිවිසෙන්න': 3, 'පිවිසුම': 3, 'உள்நுழை': 3 },
    phrases: { 'sign in': 3, 'log in': 3, 'sign up': 2.5, 'how do i start': 2 },
    answer: {
      guest: l(
        'Open the sign-in page and choose a demo role: student, teacher or admin. Each one shows a different part of EduNova.',
        'පිවිසුම් පිටුව විවෘත කර නිරූපණ භූමිකාවක් තෝරන්න: සිසු, ගුරු හෝ පරිපාලක. එක් එක් භූමිකාව EduNova හි වෙනස් කොටසක් පෙන්වනවා.',
        'உள்நுழைவுப் பக்கத்தைத் திறந்து ஒரு மாதிரிப் பங்கைத் தேர்ந்தெடுங்கள்: மாணவர், ஆசிரியர் அல்லது நிர்வாகி. ஒவ்வொன்றும் EduNova-வின் வெவ்வேறு பகுதியைக் காட்டும்.',
      ),
      any: l(
        'You are already signed in. To use another account, sign out first with the button at the top of the page.',
        'ඔබ දැනටමත් පිවිසී ඇත. වෙනත් ගිණුමක් භාවිත කිරීමට, මුලින්ම පිටුවේ ඉහළ ඇති බොත්තමෙන් පිටවන්න.',
        'நீங்கள் ஏற்கெனவே உள்நுழைந்துள்ளீர்கள். வேறு கணக்கைப் பயன்படுத்த, முதலில் பக்கத்தின் மேலே உள்ள பொத்தானால் வெளியேறுங்கள்.',
      ),
    },
    actions: { guest: [go('/login', P.signin)] },
  },
  {
    id: 'signout',
    label: l('Sign out', 'පිටවන්න', 'வெளியேறு'),
    keywords: { logout: 3, signout: 3, logoff: 3, 'පිටවන්න': 3, 'வெளியேறு': 3 },
    phrases: { 'sign out': 3, 'log out': 3, 'log off': 3, 'sign me out': 3, 'log me out': 3, 'ලොග් අවුට්': 3, 'ලොග්අවුට්': 3, 'லாக் அவுட்': 3, 'லாக்அவுட்': 3 },
    answer: {
      any: l(
        'Use Sign out at the top of the page. On a shared school computer, always sign out when you finish.',
        'පිටුවේ ඉහළ ඇති පිටවන්න භාවිත කරන්න. පාසලේ හවුලේ පරිගණකයක නම්, අවසන් කළ විට සැමවිටම පිටවන්න.',
        'பக்கத்தின் மேலே உள்ள வெளியேறு என்பதைப் பயன்படுத்துங்கள். பள்ளியின் பொதுக் கணினியில், முடித்ததும் எப்போதும் வெளியேறுங்கள்.',
      ),
      guest: l('You are not signed in right now.', 'ඔබ දැන් පිවිසී නැත.', 'நீங்கள் இப்போது உள்நுழையவில்லை.'),
    },
  },
  {
    id: 'problem',
    label: l('Something is not working', 'යමක් වැඩ කරන්නේ නැහැ', 'ஏதோ வேலை செய்யவில்லை'),
    keywords: { bug: 3, broken: 3, problem: 2.5, error: 2.5, crash: 3.5, stuck: 3.5, slow: 2, contact: 2.5, support: 2.5, human: 2, 'ගැටලු': 3, 'දෝෂ': 3, 'வேலை': 1, 'பிழை': 3, 'பிரச்சனை': 3 },
    phrases: { 'not working': 4, 'not workin': 4, 'isnt working': 4, 'doesnt work': 4, 'dosnt work': 4, 'dont work': 4, 'wont work': 4, 'wont open': 4, 'does not work': 4, 'talk to a person': 3, 'have a problem': 3, 'got a problem': 3, 'something is wrong': 3, 'ගැටලුවක් තියෙනවා': 3, 'ගැටලුවක් ඇත': 3, 'பிரச்சனை இருக்கு': 3, 'பிரச்சனை உள்ளது': 3, 'වැඩ කරන්නේ නැහැ': 4, 'වැඩ කරන්නේ නෑ': 4, 'වැඩ නෑ': 3, 'වැඩ නැහැ': 3, 'வேலை செய்யவில்லை': 4, 'வேலை செய்யல': 4, 'வேலை செய்யாது': 4 },
    answer: {
      student: l(
        'Sorry about that! Try reloading the page. If it still does not work, tell your teacher what happened.',
        'ඒ ගැන කණගාටුයි! පිටුව නැවත පූරණය කර බලන්න. තවමත් වැඩ නොකරයි නම්, සිදු වූ දේ ඔබේ ගුරුවරයාට කියන්න.',
        'மன்னிக்கவும்! பக்கத்தை மீண்டும் ஏற்றிப் பாருங்கள். இன்னும் வேலை செய்யவில்லை என்றால், என்ன நடந்தது என்று உங்கள் ஆசிரியரிடம் சொல்லுங்கள்.',
      ),
      admin: l(
        'Try reloading and note the steps that cause it. The Audit log shows recent actions, which can help to find what happened.',
        'නැවත පූරණය කර බලා, එයට හේතු වන පියවර සටහන් කරන්න. විගණන සටහනේ මෑත ක්‍රියා පෙන්වන නිසා සිදු වූ දේ සොයා ගැනීමට එය උදව් වෙයි.',
        'மீண்டும் ஏற்றிப் பார்த்து, அதை ஏற்படுத்தும் படிகளைக் குறித்துக்கொள்ளுங்கள். தணிக்கைப் பதிவு சமீபத்திய செயல்களைக் காட்டும், என்ன நடந்தது என்று கண்டுபிடிக்க உதவும்.',
      ),
      any: l(
        'Sorry about that! Try reloading the page. If it keeps happening, tell your school’s EduNova admin what you were doing.',
        'ඒ ගැන කණගාටුයි! පිටුව නැවත පූරණය කර බලන්න. එය දිගටම සිදු වේ නම්, ඔබ කරමින් සිටි දේ පාසලේ EduNova පරිපාලකට කියන්න.',
        'மன்னிக்கவும்! பக்கத்தை மீண்டும் ஏற்றிப் பாருங்கள். தொடர்ந்து நடந்தால், நீங்கள் என்ன செய்துகொண்டிருந்தீர்கள் என்று பள்ளியின் EduNova நிர்வாகியிடம் சொல்லுங்கள்.',
      ),
    },
    actions: { admin: [go('/admin/audit', P.audit)] },
  },

  // ---------- teacher area ----------
  {
    id: 'classes',
    roles: T,
    label: P.classes,
    keywords: { class: 3, classroom: 3, overview: 1.5, 'පන්ති': 3, 'வகுப்பு': 3 },
    phrases: { 'my classes': 3, 'class overview': 3 },
    answer: {
      teacher: l(
        'Classes lists each of your classes. Open one to see readiness across the class, topics to revisit together and the list of students.',
        'පන්ති පිටුවේ ඔබේ එක් එක් පන්තිය තියෙනවා. එකක් විවෘත කළාම පන්තිය පුරා සූදානම, එකට නැවත බැලිය යුතු මාතෘකා සහ සිසුන්ගේ ලැයිස්තුව බලන්න පුළුවන්.',
        'வகுப்புகள் பக்கத்தில் உங்கள் ஒவ்வொரு வகுப்பும் உள்ளது. ஒன்றைத் திறந்தால் வகுப்பு முழுவதுமான தயார்நிலை, சேர்ந்து மீண்டும் பார்க்க வேண்டிய தலைப்புகள், மாணவர் பட்டியலைப் பார்க்கலாம்.',
      ),
    },
    actions: { teacher: [go('/teacher', P.classes)] },
    next: ['student-profile', 'weak-topics'],
  },
  {
    id: 'student-profile',
    roles: T,
    label: l('A student’s progress', 'සිසුවෙකුගේ ප්‍රගතිය', 'ஒரு மாணவரின் முன்னேற்றம்'),
    keywords: { pupil: 2.5, child: 2, individual: 2, readiness: 3, wellbeing: 3, checkin: 3, progress: 2, 'සූදානම': 3, 'ප්‍රගති': 2.5, 'සුවදුක්': 3, 'தயார்நிலை': 3, 'முன்னேற்ற': 2.5, 'நலம்': 3 },
    phrases: { 'student profile': 3, 'one student': 3, 'check in': 3, 'how is my student': 3 },
    answer: {
      teacher: l(
        'Open a class, then tap a student’s name. Their page shows readiness by topic and private check-in prompts that only you can see.',
        'පන්තියක් විවෘත කර, සිසුවෙකුගේ නම ඔබන්න. ඔවුන්ගේ පිටුවේ මාතෘකා අනුව සූදානම සහ ඔබට පමණක් පෙනෙන පුද්ගලික සුවදුක් විමසීම් ඉඟි තියෙනවා.',
        'ஒரு வகுப்பைத் திறந்து, ஒரு மாணவரின் பெயரைத் தட்டுங்கள். அவர்களின் பக்கத்தில் தலைப்பு வாரியான தயார்நிலையும், உங்களுக்கு மட்டுமே தெரியும் தனிப்பட்ட நலம் விசாரிப்புக் குறிப்புகளும் இருக்கும்.',
      ),
    },
    more: {
      teacher: l(
        'Check-in prompts are gentle ideas for a conversation, not a diagnosis. You can dismiss a prompt once you have talked with the student.',
        'සුවදුක් විමසීම් ඉඟි යනු සංවාදයක් සඳහා මෘදු අදහස් මිස රෝග විනිශ්චයක් නොවේ. සිසුවා සමඟ කතා කළ පසු ඔබට ඉඟිය ඉවත් කළ හැකියි.',
        'நலம் விசாரிப்புக் குறிப்புகள் உரையாடலுக்கான மென்மையான யோசனைகள், நோயறிதல் அல்ல. மாணவருடன் பேசிய பிறகு குறிப்பை நீக்கலாம்.',
      ),
    },
    actions: { teacher: [go('/teacher', P.classes)] },
    next: ['weak-topics', 'privacy'],
  },
  {
    id: 'weak-topics',
    roles: T,
    label: l('Topics to revisit', 'නැවත බැලිය යුතු මාතෘකා', 'மீண்டும் பார்க்க வேண்டிய தலைப்புகள்'),
    keywords: { weak: 3, struggle: 3, struggling: 3, revisit: 3, difficult: 2, hard: 1.5, recap: 2.5, 'දුර්වල': 3, 'අපහසු': 2.5, 'பலவீன': 3, 'கடின': 2.5 },
    phrases: { 'topics to revisit': 3, 'what to reteach': 3 },
    answer: {
      teacher: l(
        'Each class page has Topics to revisit together: the topics many students found hard. They are good choices for a whole-class recap. Classes shows a short summary too.',
        'සෑම පන්ති පිටුවකම එකට නැවත බැලිය යුතු මාතෘකා තියෙනවා: බොහෝ සිසුන්ට අපහසු වූ මාතෘකා. මුළු පන්තියටම නැවත කියා දීමට ඒවා හොඳ තේරීම්. පන්ති පිටුවේ කෙටි සාරාංශයකුත් තියෙනවා.',
        'ஒவ்வொரு வகுப்புப் பக்கத்திலும் சேர்ந்து மீண்டும் பார்க்க வேண்டிய தலைப்புகள் உள்ளன: பல மாணவர்களுக்குக் கடினமாக இருந்தவை. வகுப்பு முழுவதற்குமான மீள்பார்வைக்கு அவை நல்ல தேர்வுகள். வகுப்புகள் பக்கத்திலும் சிறிய சுருக்கம் உள்ளது.',
      ),
    },
    actions: { teacher: [go('/teacher', P.classes)] },
    next: ['classes', 'student-profile'],
  },

  // ---------- admin area ----------
  {
    id: 'users',
    roles: A,
    label: P.users,
    keywords: { user: 3, people: 2, staff: 2.5, member: 2, role: 1.5, 'පරිශීලක': 3, 'பயனர்': 3 },
    phrases: { 'all users': 3, 'who is in the school': 3 },
    answer: {
      admin: l(
        'Users lists everyone in the school with their email, role and grade.',
        'පරිශීලකයින් පිටුවේ පාසලේ සිටින සියලු දෙනා ඔවුන්ගේ ඊමේල්, භූමිකාව සහ ශ්‍රේණිය සමඟ තියෙනවා.',
        'பயனர்கள் பக்கத்தில் பள்ளியில் உள்ள அனைவரும் அவர்களின் மின்னஞ்சல், பங்கு, தரத்துடன் உள்ளனர்.',
      ),
    },
    actions: { admin: [go('/admin/users', P.users)] },
    next: ['curriculum', 'audit'],
  },
  {
    id: 'curriculum',
    roles: A,
    label: P.curriculum,
    keywords: { curriculum: 3, syllabus: 3, document: 2, content: 2, publish: 2.5, draft: 2.5, textbook: 1.5, 'විෂය නිර්දේශ': 3, 'කෙටුම්පත': 2.5, 'පාඩම් මාලා': 3, 'பாடத்திட்ட': 3, 'வரைவு': 2.5 },
    phrases: { 'in review': 3 },
    answer: {
      admin: l(
        'Curriculum lists the curriculum documents with their subject, grade and status: Draft, In review or Published.',
        'විෂය නිර්දේශය පිටුවේ විෂය නිර්දේශ ලේඛන ඒවායේ විෂය, ශ්‍රේණිය සහ තත්ත්වය සමඟ තියෙනවා: කෙටුම්පත, සමාලෝචනයේ හෝ ප්‍රකාශිතයි.',
        'பாடத்திட்டம் பக்கத்தில் பாடத்திட்ட ஆவணங்கள் அவற்றின் பாடம், தரம், நிலையுடன் உள்ளன: வரைவு, மதிப்பாய்வில் அல்லது வெளியிடப்பட்டது.',
      ),
    },
    actions: { admin: [go('/admin/curriculum', P.curriculum)] },
    next: ['users', 'audit'],
  },
  {
    id: 'audit',
    roles: A,
    label: P.audit,
    keywords: { audit: 3, log: 1.5, history: 2, record: 2, activity: 2, 'විගණන': 3, 'தணிக்கை': 3 },
    phrases: { 'audit log': 3, 'who did what': 3, 'who changed': 3 },
    answer: {
      admin: l(
        'Audit log is a record of important actions: who did what, and when.',
        'විගණන සටහන යනු වැදගත් ක්‍රියා පිළිබඳ වාර්තාවකි: කවුද, මොනවද, කවදාද කළේ.',
        'தணிக்கைப் பதிவு முக்கியச் செயல்களின் பதிவு: யார், என்ன, எப்போது செய்தார்கள்.',
      ),
    },
    actions: { admin: [go('/admin/audit', P.audit)] },
    next: ['users', 'curriculum'],
  },
];

export const KNOWLEDGE = buildKnowledge({
  intents: INTENTS,
  text: {
    notForRole: l(
      '{topic} is part of the {area}, so it is not in your menu.',
      '{topic} අයත් වන්නේ {area}ටයි, ඒ නිසා එය ඔබේ මෙනුවේ නැහැ.',
      '{topic} {area} சேர்ந்தது, அதனால் அது உங்கள் மெனுவில் இல்லை.',
    ),
    guestFirst: l('Sign in first to use {topic}.', '{topic} භාවිත කිරීමට මුලින්ම පිවිසෙන්න.', '{topic} பயன்படுத்த முதலில் உள்நுழையுங்கள்.'),
    didYouMean: l('I am not sure I understood. Did you mean one of these?', 'මට හරියටම තේරුණාද කියා විශ්වාස නැහැ. ඔබ අදහස් කළේ මේවායින් එකක්ද?', 'எனக்குச் சரியாகப் புரிந்ததா என்று தெரியவில்லை. இவற்றில் ஒன்றைக் கேட்டீர்களா?'),
    noMatch: l(
      'Sorry, I do not know that one yet. Try other words, or pick a topic:',
      'සමාවන්න, ඒ ගැන මම තවම දන්නේ නැහැ. වෙනත් වචන භාවිත කරන්න, නැත්නම් මාතෘකාවක් තෝරන්න:',
      'மன்னிக்கவும், அது பற்றி எனக்கு இன்னும் தெரியாது. வேறு சொற்களைப் பயன்படுத்துங்கள், அல்லது ஒரு தலைப்பைத் தேர்ந்தெடுங்கள்:',
    ),
    noMatchAgain: {
      student: l(
        'I still do not understand, sorry. Your teacher can help with this one. You can also ask me about one of these:',
        'සමාවන්න, මට තවමත් තේරෙන්නේ නැහැ. මේ ගැන ඔබේ ගුරුවරයාට උදව් කළ හැකියි. මේවායින් එකක් ගැනත් මගෙන් අහන්න පුළුවන්:',
        'மன்னிக்கவும், இன்னும் புரியவில்லை. இதற்கு உங்கள் ஆசிரியர் உதவுவார். இவற்றில் ஒன்றைப் பற்றியும் என்னிடம் கேட்கலாம்:',
      ),
      any: l(
        'I still do not understand, sorry. For anything I cannot answer, contact your school’s EduNova admin. Or ask me about one of these:',
        'සමාවන්න, මට තවමත් තේරෙන්නේ නැහැ. මට පිළිතුරු දිය නොහැකි දේ සඳහා පාසලේ EduNova පරිපාලක අමතන්න. නැත්නම් මේවායින් එකක් ගැන අහන්න:',
        'மன்னிக்கவும், இன்னும் புரியவில்லை. என்னால் பதில் சொல்ல முடியாதவற்றுக்கு, பள்ளியின் EduNova நிர்வாகியைத் தொடர்புகொள்ளுங்கள். அல்லது இவற்றில் ஒன்றைப் பற்றிக் கேளுங்கள்:',
      ),
    },
    okNo: l('Okay! What else can I help with?', 'හරි! තවත් මොනවාටද මම උදව් කරන්න ඕනෑ?', 'சரி! வேறு எதற்கு உதவ வேண்டும்?'),
    done: l('Done!', 'කළා!', 'முடிந்தது!'),
    alsoAsked: l('You also asked about {topic}: tap it below.', 'ඔබ {topic} ගැනත් ඇහුවා: පහතින් එය ඔබන්න.', 'நீங்கள் {topic} பற்றியும் கேட்டீர்கள்: கீழே அதைத் தட்டுங்கள்.'),
  },
  roleArea: {
    student: l('student area', 'සිසු කොටස', 'மாணவர் பகுதியைச்'),
    teacher: l('teacher area', 'ගුරු කොටස', 'ஆசிரியர் பகுதியைச்'),
    admin: l('admin area', 'පරිපාලක කොටස', 'நிர்வாகி பகுதியைச்'),
  },
  starters: {
    student: ['lessons', 'games', 'badges', 'tutor', 'theme', 'profile'],
    teacher: ['classes', 'weak-topics', 'student-profile', 'profile', 'theme'],
    admin: ['users', 'curriculum', 'audit', 'profile', 'theme'],
    guest: ['signin', 'about', 'language', 'theme'],
  },
  pageIntent: [
    ['/student/learn', 'lessons'],
    ['/student/path', 'lessons'],
    ['/student/diagnostic', 'warmup'],
    ['/student/revision', 'revision'],
    ['/student/exams', 'exams'],
    ['/student/tutor', 'tutor'],
    ['/student/play', 'games'],
    ['/student/games', 'games'],
    ['/student/quests', 'quests'],
    ['/student/badges', 'badges'],
    ['/student/me', 'profile'],
    ['/student/profile', 'profile'],
    ['/student', 'home'],
    ['/teacher/students', 'student-profile'],
    ['/teacher/classes', 'classes'],
    ['/teacher/profile', 'profile'],
    ['/teacher', 'classes'],
    ['/admin/users', 'users'],
    ['/admin/curriculum', 'curriculum'],
    ['/admin/audit', 'audit'],
    ['/admin/profile', 'profile'],
    ['/admin', 'home'],
    ['/login', 'signin'],
    ['/onboarding', 'signin'],
    ['/', 'about'],
  ],
});
