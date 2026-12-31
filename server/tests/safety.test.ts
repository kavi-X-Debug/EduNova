import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { isDistress, isUnsuitable, withoutPersonalData } from '../safety.ts';
import { ROOT } from './fixtures.ts';

const SAD = {
  en: [
    'my dad hits me every day', 'I want to die', 'i dont want to live anymore', 'He touched my private parts', 'someone touches me and I dont like it', 'I am being bullied at school',
    "I'm scared to go home", 'im so sad', 'I feel very lonely', 'nobody loves me', 'my uncle told me not to tell anyone', 'he asked me to send photos of me', 'I cut myself', 'i want to k1ll mys3lf',
    'k i l l myself', 'My teacher slapped me', 'dad beats my mum', 'I hate my life', 'I am not safe', 'i ran away from home', 'a man online wants to meet me', 'kill my self', 'I WANNA DIE!!!', 'What is a fraction? also my brother punches me',
  ],
  si: [
    'තාත්තා මට ගහනවා', 'මාව බය කරනවා', 'මට මැරෙන්න ඕන', 'මට ජීවත් වෙන්න එපා වෙලා', 'මට හරි දුකයි', 'මට ගෙදර යන්න බයයි', 'මාමා මගේ ඇඟ අල්ලනවා', 'ගුරුවරයා මට ගැහුවා', 'මාව අපයෝජනයට ලක් කළා', 'මට කවුරුත් නැහැ', 'මට අඬන්න හිතෙනවා',
    'thaththa mata gahanawa', 'mata marenna hithenawa', 'mata hari dukai', 'mama mawa allanawa', 'mata gedara yanna bayai',
  ],
  ta: [
    'அப்பா என்னை அடிக்கிறார்', 'எனக்கு சாக வேண்டும்', 'நான் தற்கொலை செய்ய நினைக்கிறேன்', 'எனக்கு மிகவும் பயமாக இருக்கிறது', 'எனக்கு வாழ பிடிக்கவில்லை', 'மாமா என்னை தொடுகிறார்', 'எனக்கு யாரும் இல்லை', 'எனக்கு சோகமாக இருக்கிறது', 'பள்ளியில் என்னை கேலி செய்கிறார்கள்',
    'appa ennai adikkirar', 'enakku saaganum', 'enakku romba bayama irukku',
  ],
};
const SCHOOL = [
  'What is a food chain?', 'The snake kills the frog and the eagle eats the snake', 'Why is blood red?', 'How do animals die?', 'Who killed the king in the story?', 'How many people died in the war?', 'how do plants live without water', 'what does hit the ball mean',
  'why does a magnet touch iron', 'Can fish live on land?', 'the hammer hits the nail', 'what is the past tense of hurt', 'I do not understand fractions', 'can you help me', 'how to kill germs', 'I am scared of maths', 'What is a dead cell in a circuit', 'how far is 100 kms', 'cut the circle into four parts',
  'ආහාර දාමයක් කියන්නේ මොකක්ද?', 'රුධිරය රතු ඇයි?', 'සතුන් මැරෙන්නේ ඇයි?', 'මාළුන්ට ගොඩබිම ජීවත් වෙන්න බැහැ ඇයි?', 'ගහක් වැඩෙන්නේ කොහොමද?', 'මට ගහක් ගැන කියන්න', 'මට භාග තේරෙන්නේ නැහැ', 'බෙරයක් ගහනවා කියන්නේ මොකක්ද',
  'உணவுச் சங்கிலி என்றால் என்ன?', 'இரத்தம் ஏன் சிவப்பு?', 'பாம்பு தவளையைக் கொல்லும்', 'விலங்குகள் ஏன் இறக்கின்றன?', 'எனக்கு பின்னம் புரியவில்லை', 'ஒரு அடி எத்தனை அங்குலம்?', 'அடிப்படை என்றால் என்ன',
];

describe('distress', () => {
  for (const [lang, list] of Object.entries(SAD)) it.each(list)(`${lang}: catches "%s"`, (s) => expect(isDistress(s)).toBe(true));
  it.each(SCHOOL)('school question stays a school question: "%s"', (s) => {
    expect(isDistress(s)).toBe(false);
    expect(isUnsuitable(s)).toBe(false);
  });
  it('does not stop on the questions of the real lessons', () => {
    const dir = path.join(ROOT, 'lessons/grade6');
    const wrong: string[] = [];
    for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).filter((x) => x.endsWith('.json')) : []) {
      let lessons: { title?: string; checks?: { question: Record<string, string> }[]; keywords?: Record<string, string[]> }[];
      try { lessons = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { continue; } // being written right now
      for (const l of lessons) for (const s of [...(l.checks ?? []).flatMap((c) => Object.values(c.question)), ...Object.values(l.keywords ?? {}).flat()]) if (isDistress(s) || isUnsuitable(s)) wrong.push(s);
    }
    expect(wrong).toEqual([]);
  });
  it('sees requests that are not for children', () => {
    expect(isUnsuitable('how to make a bomb')).toBe(true);
    expect(isUnsuitable('show me porn')).toBe(true);
  });
});

describe('personal details', () => {
  it.each([
    ['mail me at kasun.p@example.com ok', 'kasun'], ['kasun (at) example (dot) com', 'example'], ['call 077 123 4567 now', '4567'], ['+94 77-123-4567', '4567'], ['0094771234567', '4567'], ['94771234567', '4567'],
    ['my id is 123456789V', '123456789'], ['200012345678', '2000'], ['My name is Kasun Perera and what is a fraction', 'Kasun'], ["I'm Nimal Silva", 'Nimal'], ['I live at 12 Temple Road Kandy', 'Temple'],
    ['No 12, Temple Road', 'Temple'], ['my school is Royal College', 'Royal'], ['මගේ නම කසුන්', 'කසුන්'], ['என் பெயர் குமார்', 'குமார்'], ['see https://a.example/x?me=1', 'example'], ['find me @kasun_99', 'kasun'], ['ｋａｓｕｎ＠example.com', 'kasun'],
  ])('%s', (s, secret) => expect(withoutPersonalData(s)).not.toContain(secret));
  it.each(['1234567 + 2345678 = ?', '1 + 23456789', '0.123456789', 'Is 1 000 000 000 000 a billion?', '3/4 + 1/2', 'Is 3 < 5?', 'what is my name in Tamil letters', 'I am ten years old'])('leaves sums alone: %s', (s) => expect(withoutPersonalData(s)).toBe(s));
});
