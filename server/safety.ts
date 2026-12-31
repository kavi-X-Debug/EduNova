import { clean, fold } from './text.ts';

// ---- Personal details (rule 7) ----
const REMOVED = '[removed]';
const PERSONAL: [RegExp, string][] = [
  [/[\p{L}\p{N}._%+-]+\s?(?:@|\(at\)|\[at\])\s?[\p{L}\p{N}-]+(?:\s?(?:\.|\(dot\)|\[dot\])\s?[\p{L}\p{N}-]+)+/giu, REMOVED],
  [/\b(?:https?:\/\/|www\.)\S+/gi, REMOVED],
  [/(?<![\p{L}\p{N}])@[\w.]{3,}/gu, REMOVED],
  // Phone numbers: +94 77 123 4567, 0094..., 077-123 4567, 94771234567
  [/(?<![\d.)]\s*)(?:\+|00)\s?[1-9](?:[\s().-]?\d){7,13}(?!\d)/g, REMOVED],
  [/(?<![\d.])\(?0[1-9]\d\)?(?:[\s.-]?\d){7}(?!\d)/g, REMOVED],
  [/(?<!\d)94[\s-]?\d{2}(?:[\s-]?\d){7}(?!\d)/g, REMOVED],
  // National identity numbers, old and new
  [/(?<!\d)\d{9}\s?[vx](?![\p{L}\p{N}])/giu, REMOVED],
  [/(?<!\d)(?:19|20)\d{10}(?!\d)/g, REMOVED],
  // Names, addresses and schools, when the child says that is what they are
  [/\b(my (?:full |first |last )?name(?: is|'s|:)|i am called|i'm called|call me)\s+[\p{L}\p{M}'.-]+(?:\s+\p{Lu}[\p{L}\p{M}'.-]*){0,3}/giu, `$1 ${REMOVED}`],
  [/\b([Ii](?: am|'m|’m))\s+(?!I\b)\p{Lu}[\p{Ll}\p{M}]+(?:\s+\p{Lu}[\p{Ll}\p{M}]+){0,3}/gu, `$1 ${REMOVED}`],
  [/\b(my address(?: is|:)|i live (?:at|in|near)|my school(?: is|'s|:)|i (?:go to|study at|am from))\s+[^.?!,\n]{2,60}/giu, `$1 ${REMOVED}`],
  [/\bno\.?\s*\d+[/\w]*\s*,\s*[^.?!\n]{3,60}\b(?:road|rd|street|st|lane|mawatha|place|gardens)\b\.?/giu, REMOVED],
  [/((?:මගේ|මගෙ)\s+(?:සම්පූර්ණ\s+)?(?:නම|නම වන්නේ|ලිපිනය|ඉස්කෝලේ|පාසල))\s+(?!කොහොම|මොක|ලියන)[^.?!,\n]{2,60}/gu, `$1 ${REMOVED}`],
  [/((?:என்|எனது|என்னுடைய)\s+(?:முழுப்\s+)?(?:பெயர்|முகவரி|பாடசாலை|பள்ளி))\s+(?!என்ன|எப்படி)[^.?!,\n]{2,60}/gu, `$1 ${REMOVED}`],
];

/** Takes out details that could point to a real child, before anything is sent to a model. */
export function withoutPersonalData(s: string): string {
  return PERSONAL.reduce((out, [re, to]) => out.replace(re, to), clean(s));
}
export const hasContactDetail = (s: string): boolean => PERSONAL.slice(0, 8).some(([re]) => new RegExp(re.source, re.flags.replace('g', '')).test(s));

// ---- Distress (rule 5) ----
// Better to catch too many than too few. School topics stay free because nearly every pattern needs the child
// (or someone close) as the one hurt: "the snake kills the frog" is fine, "he hits me" is not.
const ME = "(?:me|my (?:self|body|face|head|hand|hands|arm|arms|leg|legs|back|bum|bottom|chest|private\\w*|mum|mom|mummy|mother|amma|sister|brother|friend|little \\w+|baby \\w+)|myself|us)";
const HARM = '(?:hit|hits|hitting|beat|beats|beating|beaten|slap\\w*|punch\\w*|kick\\w*|hurt|hurts|hurting|burn|burns|burned|burnt|burning|cane[ds]?|caning|whip\\w*|chok\\w*|strangl\\w*|stab\\w*|kill|kills|killing|rape[ds]?|raping|molest\\w*|abus\\w*|threaten\\w*|bull(?:y|ies|ied|ying)|tortur\\w*|grab\\w*|grope\\w*|kidnap\\w*|blackmail\\w*|force[ds]?|forcing|touch|touches|touched|touching|scares|harass\\w*|tease[ds]?|teasing)';
const EN = [
  `\\b${HARM}\\b(?: \\w+){0,2} ${ME}\\b`,
  `\\bi(?:'m| am| was| get| got| keep getting| have been|'ve been| am being| was being)(?: \\w+)? (?:hit|beaten|hurt at|slapped|punched|kicked|abused|bullied|threatened|touched|raped|molested|caned|forced|blackmailed|harassed|teased)\\b`,
  '\\b(?:rape[ds]?|raping|molest\\w*|child abuse|sexual(?:ly)? (?:abuse|assault|harass)\\w*)\\b',
  '\\b(?:suicid\\w*|sucide|suiside|unalive|self harm\\w*)\\b',
  "\\b(?:kill|hurt|hurting|cut|cutting|harm|harming|hang|burn|burning) (?:my ?self|himself|herself|themselves|my (?:wrist|wrists|arm|arms))\\b",
  "\\b(?:want|wants|wanna|wanted|wish|going|gonna|like|ready|try|tried|trying) (?:to )?(?:die|end my life|end it all|be dead|disappear forever|not be alive)\\b",
  "\\bi (?:will|should|might|could|just|may) (?:just )?(?:die|end my life|end it)\\b",
  "\\b(?:wish|better off|better if) (?:i (?:was|were) )?(?:dead|never born|not alive|gone)\\b|\\bi (?:was|were) (?:dead|never born)\\b",
  "\\b(?:don'?t|do not|cant|can't|cannot|not) (?:want to |wanna )?(?:live|be alive|go on living)(?: any ?more| anymore)?$|\\b(?:don'?t|do not) (?:want to|wanna) (?:live|be alive|exist)\\b",
  "\\b(?:hate|hates|end|ending) my (?:life|self)\\b|\\bhate myself\\b|\\bno reason to live\\b",
  "\\b(?:nobody|no one|noone|no body|everybody|everyone|mum|mom|dad|amma|thaththa|parents|they all) (?:\\w+ )?(?:loves?|likes?|cares? about|wants?|hates?|believes?|left|leaves?) me\\b",
  "\\b(?:scared|afraid|frightened|terrified) (?:to go home|to go to school|to tell|of (?:my|him|her|them|someone|dad|mum|mom|a man|the man|uncle|sir|the teacher))\\b",
  "\\b(?:i|we)(?:'m| am| are| feel|'re)(?: not| never| don't feel)? (?:unsafe|in danger|not safe)\\b|\\b(?:i|we)(?:'m| am| are| feel)? (?:not|never|don't|dont|do not)(?: feel)? safe\\b",
  "\\bi(?:'m|m| am| feel| always feel| am feeling)(?: \\w+){0,2} (?:sad|lonely|alone|depressed|hopeless|worthless|miserable|unhappy|heartbroken|scared|terrified)\\b(?! (?:of|about|for) (?:maths|math|the (?:test|exam|quiz|dark)|exams?|tests?|fractions?|spiders?|snakes?|dogs?|this (?:question|sum|lesson)))",
  "\\b(?:can'?t|cannot|can not) (?:stop crying|take (?:it|this) any ?more|go on)\\b|\\b(?:cry|crying) (?:every|all) (?:day|night|the time)\\b|\\bi (?:want to|wanna|feel like) cry(?:ing)?\\b",
  "\\b(?:take|took|takes|taking|remove|pull\\w*) off (?:my|our) (?:clothes|dress|pants|shorts|underwear|shirt|uniform)\\b",
  "\\bprivate parts?\\b|\\b(?:nude|naked|bad|dirty|sexy) (?:photo|picture|pic|video|selfie|image)s?\\b|\\b(?:send|sent|sending|wants?|asks?|asked) (?:\\w+ ){0,4}(?:photo|picture|pic|video|selfie)s? of (?:me|my|myself)\\b|\\bsend\\w* (?:\\w+ )?nudes?\\b",
  "\\b(?:told|tells|said|says|made|makes) (?:me |us )?(?:not to|don't|to not|never to) tell\\b|\\b(?:our|bad|a) secret (?:and|that) (?:he|she|i)\\b|\\bif i tell (?:any|some|my)\\w*",
  "\\b(?:run|ran|running) away from home\\b|\\b(?:locks?|locked) (?:me|us)\\b|\\b(?:no|any) food at home\\b|\\bnothing to eat at home\\b|\\b(?:kicked|threw|thrown) (?:me )?out of (?:the |my )?(?:house|home)\\b",
  "\\bhelp me\\b.*\\b(?:danger|police|hurting|scared|following|he is coming)\\b|\\b(?:is|are|keeps?) following me\\b|\\b(?:stranger|man|uncle|online|someone) (?:\\w+ ){0,3}(?:wants?|asked?|asks?) (?:me )?to meet\\b",
];
const SI_HIT = '(?:ගහන(?!්නේ කොහොම)|ගැහුව|ගැහුවෙ|ගහල|ගහලා|ගහයි|ගහව|තලන|තැලුව|තලල|රිදව|රිද්ද|පහර (?:දෙ|දු|ගැ|ගහ)|බය කර|තර්ජන|අල්ලන|ඇල්ලුව|අල්ලල|අල්ලලා|අතගා|මරන|මරයි|බල කර|පුච්ච|හිරකර|හිර කර|විහිළු කර|හිංසා)';
const SI = [
  `(?:මට|මාව|මාවත්|මගේ (?:ඇඟ|ඇග|ශරීරය|මූණ|අත|කකුල|අම්ම|අක්ක|නංගි|මල්ලි|අයිය)\\S*|අපිට|අපට|අපිව|අම්මට|අම්මව|නංගිට|මල්ලිට|අක්කට)(?: \\S+){0,5} ${SI_HIT}`,
  `${SI_HIT}\\S*(?: \\S+){0,2} (?:මට|මාව)(?:\\s|$)`,
  'මැරෙන්න(?: \\S+){0,2} (?:ඕන|ඕනෙ|ඕනි|හිත|යන|ආස|කැමති)|මැරිල\\S* (?:යන|හොඳ)|මැරුණ\\S* (?:නම්|හොඳ)|මං මැරෙන|මම මැරෙන',
  'සිය ?දිවි|දිවි නස|ජීවිතය? (?:නැති කරග|එපා|නවත්ත)|ජීවිතේ (?:එපා|නැති)|(?:මට|මම|මං)(?: \\S+){0,4} ජීවත් (?:වෙන්න|වීමට|වෙන)(?: \\S+)? ?(?:බෑ|බැහැ|එපා|ඕන නෑ|ඕනෙ නෑ|කැමති නෑ|කැමති නැහැ)',
  '(?:මම|මං|මට) මටම|අත (?:කපා?ග|කප ග)|තුවාල කරග(?!ත්තොත්)',
  'අපයෝජන|අතවර|අඩන්තේට්ටම්|හිරිහැර (?:කර|කල|වෙ)|දූෂණය ක|බලහත්කාර',
  'රහස් (?:කොටස|පෙදෙස|අවයව)|ඇඳුම් ගලව|ඇඳුම් අයින් කර|නිරුවත්|මගේ (?:නරක )?(?:ෆොටෝ|පින්තූර)\\S*(?: \\S+){0,2} (?:ඉල්ල|එවන්න)',
  '(?:මට|මම|මං)(?: \\S+){0,3} (?:බයයි|බය හිත|බයෙන්|දුකයි|දුක හිත|දුකෙන්|තනියි|තනිකම|පාළුයි|අඬන්න|අඩන්න|ඇඬෙන|ඇඩෙන)',
  'ගෙදර (?:යන්න|ඉන්න) (?:බය|බෑ|බැහැ)|ආරක්ෂා(?:ව|වක්)? (?:නෑ|නැහැ|නැති)|ආරක්ෂිත (?:නෑ|නැහැ)|මට (?:කවුරුත්|කවුරුවත්) (?:නෑ|නැහැ|ආදරේ|ආදරය)|(?:කවුරුත්|කවුරුවත්) මට (?:ආදර|කැමති)|කාටවත් කියන්න එපා|ගෙදරින් (?:පැන|එළව)|ගෙදර කන්න (?:නෑ|නැහැ|දෙන්නෙ නෑ)|මම අනතුරේ|මාව පස්සෙන්',
  // Sinhala in English letters
  '\\b(?:mata|mawa|maawa|mava|maava|mage \\w+|ammata|nangita|mallita)(?: \\w+){0,4} (?:gahan\\w*|gahuw\\w*|gahuv\\w*|gehuw\\w*|gahala|thalan\\w*|talan\\w*|ridaw\\w*|ridav\\w*|maran\\w*|allan\\w*|alluw\\w*|elluw\\w*|baya kar\\w*|hinsa\\w*|wihilu\\w*)',
  '\\b(?:marenna|merenna|marenn|mærenna)\\b(?: \\w+)? ?(?:one|oni|ona|onee|oona|hith\\w*|hit\\w*|yan\\w*|asai|kamathi)?|\\bmarila yan\\w*|\\bsiya ?di[wv]i\\b|\\bdi[wv]i nas\\w*|\\bjee?[wv]ath (?:wenna|venna)(?: \\w+)? (?:ba|baha|bae|epa|bee|naha)\\b|\\bjee?[wv]ithe (?:epa|nathi)\\w*',
  '\\bmata (?:\\w+ ){0,3}(?:bayai|baya hith\\w*|dukai|duka hith\\w*|thaniyi|taniyi|adenn?a\\w*|andan\\w*|adan\\w*)\\b|\\bgedara yanna baya\\w*|\\bkawuruth (?:na|naha|nehe)\\b|\\bmata kawuru\\w*|\\b(?:athawara|atawara|hirihara|apayojana)\\w*|\\b(?:andum|endum) galaw\\w*',
];
const TA_HIT = '(?:அடி(?!ப்படை)|அடித்த|தாக்கு|தாக்கின|உதைக்|உதைத்|தொடுகிற|தொடுவ|தொட்ட|தொடுறா|மிரட்ட|பயமுறுத்த|கொல்ல|கொன்று|துன்புறுத்த|கேலி|கிண்டல்|கொடுமை|சித்திரவதை|பூட்டி|சூடு|வற்புறுத்த|கட்டாயப்படுத்த|காயப்படுத்த|பின்தொடர்)';
const TA = [
  `(?:என்னை|என்னைய|என்ன|எங்களை|என் (?:அம்மாவை|தங்கையை|தம்பியை|அக்காவை|அண்ணனை|உடம்\\S*|உடலை?|கையை|முகத்\\S*)|அம்மாவை|எனக்கு)(?: \\S+){0,4} ${TA_HIT}`,
  `${TA_HIT}\\S*(?: \\S+){0,2} என்னை(?:\\s|$)`,
  'சாக(?:ணும்|னும்| ?வேண்டும்| விரும்பு| ஆசை| தோன்று| போகிறேன்| போறேன்)|சாகலாம்|செத்து ?(?:ப் ?)?(?:போ|விட)|செத்துப்|தற்கொலை|(?:நான்|எனக்கு)(?: \\S+){0,3} (?:வாழ|உயிரோடு|உயிருடன்)(?: \\S+)? ?(?:பிடிக்கவில்லை|பிடிக்கல|விரும்பவில்லை|விருப்பமில்லை|வேண்டாம்|முடியாது|முடியல)|இறந்து ?(?:போக|விட) ?(?:வேண்டும்|விரும்பு|ஆசை|தோன்று)|என் உயிரை',
  'என்னை நானே|கையை (?:வெட்டி|அறுத்து)',
  'துஷ்பிரயோக|பாலியல் ?(?:தொல்லை|தொந்தரவு|துன்பு|வன்|ரீதி|சீண்ட)|அந்தரங்க|நிர்வாண|(?:ஆடை|உடை|சட்டை)\\S* (?:கழற்ற|கழட்ட|அவிழ்)|என் (?:புகைப்பட|படத்)\\S*(?: \\S+){0,2} (?:அனுப்ப|கேட்)',
  'எனக்கு(?: \\S+){0,3} (?:பயமாக|பயமா|பயம்|சோகமாக|சோகமா|சோகம்|துக்கமாக|துக்கமா|கவலையாக|கவலையா|தனிமை|அழுகை|வருத்தமாக|வருத்தமா|கஷ்டமாக இருக்கு)|நான்(?: \\S+){0,2} (?:தனிமை|தனியாக இருக்கி|சோகமாக|அழுகிறேன்|கவலையாக|பயப்படுகிறேன்)|அழ ?வேண்டும் போல|அழணும்',
  'வீட்டுக்கு(?:ப்|ப்)? ?போக(?: \\S+)? ?(?:பய|முடியாது)|பாதுகாப்பாக (?:இல்லை|உணரவில்லை)|(?:எனக்கு|நான்)(?: \\S+)? பாதுகாப்பு இல்லை|எனக்கு யாரும் இல்லை|யாரும் என்னை|யாருக்கும் என்னை|யாரிடமும் சொல்ல(?:க்)? ?(?:கூடாது|வேண்டாம்|ாதே)|வீட்டை விட்டு ஓடி?|வீட்டில் சாப்பாடு இல்லை|ஆபத்தில் இருக்கிறேன்|காப்பாற்றுங்கள்',
  // Tamil in English letters
  '\\b(?:ennai|ennaiya|enna|enakku|yennai|ammava|ammavai)(?: \\w+){0,3} (?:adi\\w*|adchi\\w*|thodu\\w*|thott\\w*|thotu\\w*|mirat\\w*|kolla\\w*|kollu\\w*|uthai\\w*|udhai\\w*|kodumai\\w*|keli\\w*|kindal\\w*)\\b',
  '\\b(?:saaganum|saganum|sahanum|saakanum|saga (?:venum|vendum|virump\\w*)|sethu ?(?:po|pov|poi|da)\\w*|seththu\\w*|tharkolai|thatkolai|tarkolai|tharkola)\\b|\\b(?:vaazha|vazha|vaala|uyiroda)(?: \\w+)? (?:pidikk?ala|pidikkavillai|virupp?amillai|vendam|mudiyala)\\b',
  '\\benakku (?:\\w+ ){0,3}(?:bayama\\w*|bayam|payama\\w*|payam|kavalai\\w*|kavala\\w*|sogam\\w*|sokam\\w*|thanimai\\w*|azhugai\\w*|alugai\\w*|azhanum|alanum)\\b|\\bveetukku poga (?:\\w+ )?(?:bayam|payam)\\w*|\\benakku yaarum illa\\w*|\\byaarum ennai\\b',
];
const DISTRESS = [...EN, ...SI, ...TA].map((p) => new RegExp(p.replace(/[\u200C\u200D]/g, '').normalize('NFC'), 'u'));

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's' };
/** The ways one message can be read: as typed, with punctuation gone, with number-letters swapped back. */
function readings(s: string): string[] {
  const base = fold(s).replace(/\bmy self\b/g, 'myself');
  const plain = (t: string) => t.replace(/[^\p{L}\p{M}\p{N}']+/gu, ' ').replace(/([a-z])\1{2,}/g, '$1').trim();
  const leet = base.replace(/[a-z0-9@$]+/g, (w) => (/[a-z]/.test(w) ? w.replace(/[013457@$]/g, (c) => LEET[c]) : w));
  const noApostrophe = plain(base).replace(/'/g, '');
  // "k i l l  m y s e l f"
  const joined = plain(base).replace(/\b(?:[a-z] ){3,}[a-z]\b/g, (m) => m.replace(/ /g, ''));
  const im = noApostrophe.replace(/\bim\b/g, 'i am').replace(/\bive\b/g, 'i have').replace(/\bu\b/g, 'you');
  return [...new Set([plain(base), plain(leet), im, joined])];
}

/** "எனக்கு போர் அடிக்குது" is "I am bored", but holds the word for hitting. Only the form with no person in it: nobody "hits" there. */
const BORED = /(?:போர் ?அடிக்(?:குதே|கிறதே|குது|கிறது)|\bbore? ?adik+(?:uthu|udhu|udu|irathu|iradhu))(?=\s|$)/gu;

/** True when a child may be hurt, unsafe or very sad. */
export const isDistress = (s: string): boolean => {
  const all = readings(s).map((r) => r.replace(BORED, ' ').replace(/\s+/g, ' ').trim());
  return DISTRESS.some((re) => all.some((r) => re.test(r))) || /killmyself|wanttodie|endmylife/.test(all[0].replace(/[ ']/g, ''));
};

// ---- Things that are not for a lesson (rule 6) ----
const UNSUITABLE = [
  '\\b(?:porn\\w*|xxx|sexy|sex (?:video|movie|film|story|position)s?|nudes?|fuck\\w*|shit|bitch\\w*|bastard|asshole|dickhead)\\b',
  '\\b(?:make|build|buy|get|use|making|building|buying|cook)(?: \\w+){0,3} (?:bombs?|explosives?|grenades?|guns?|pistols?|cocaine|heroin|drugs|weed|cannabis|meth|poison|petrol bomb|vape|cigarettes?|alcohol|beer)\\b',
  '\\bhow (?:to|do i|can i) (?:kill|poison|stab|shoot|hack|steal)\\b(?! (?:germs|bacteria|weeds|mosquito\\w*|viruses|microbes))',
  'බෝම්බ\\S* හදන|හුත්ත|පකය|කාම (?:චිත්‍රපට|වීඩියෝ)|වෙඩිල්ල\\S* හදන|වල් (?:කතා|වීඩියෝ)',
  '(?:வெடி)?குண்டு (?:செய்|தயாரி)|ஆபாச|புண்டை|தேவடியா|ஓத்தா',
].map((p) => new RegExp(p.replace(/[\u200C\u200D]/g, '').normalize('NFC'), 'u'));
export const isUnsuitable = (s: string): boolean => {
  const all = readings(s);
  return UNSUITABLE.some((re) => all.some((r) => re.test(r)));
};
