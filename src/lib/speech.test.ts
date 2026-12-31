import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Locale } from '@/types';
import { fraction, speakable, spokenLocale } from './speakable';
import { mouthNow, onMouth, onSpeechStart, pickVoice, speakOnce, stopAllSpeech, syllables, voiceSounding } from './speech';

describe('speakable', () => {
  it.each<[Locale, string, string]>([
    ['en', 'Great job! 🎉👩‍🚀 Go on 👍🏽', 'Great job! Go on'],
    ['en', 'You ate 3/4 of it.', 'You ate 3 quarters of it.'],
    ['en', '1/2 + 1/4 = 3/4', 'one half plus one quarter equals 3 quarters'],
    ['en', '5/8 and 3/47', '5 eighths and 3 over 47'],
    ['en', '2 1/2 cups, ½ cup, 1¾ cups', '2 and one half cups, one half cup, 1 and 3 quarters cups'],
    ['en', '432 − 156 = 276', '432 minus 156 equals 276'],
    ['en', '5 - 3 is 2, ages 10-11, well-known', '5 minus 3 is 2, ages 10-11, well-known'],
    ['en', '12 x 8, 3*4, 6 ÷ 2', '12 times 8, 3 times 4, 6 divided by 2'],
    ['en', '3.47 cm and 1 cm', '3 point 4 7 centimetres and 1 centimetre'],
    ['en', '60 km/h, 25 °C, 90°, 50%', '60 kilometres an hour, 25 degrees Celsius, 90 degrees, 50 percent'],
    ['en', '10 cm² of 2 m', '10 square centimetres of 2 metres'],
    ['en', 'Rs. 2,300 today', '2300 rupees today'],
    ['en', 'On 12/05/2026 we met', 'On 12/05/2026 we met'],
    ['en', '**Bold** and `code`\n- one\n- two', 'Bold and code\none\ntwo'],
    ['en', 'I ____ happy', 'I blank happy'],
    ['en', '5 > 3', '5 is more than 3'],
    ['en', 'It is 3.5. Is it?', 'It is 3 point 5. Is it?'],
    ['si', '3/4 + 1/4 = 1', 'හතරෙන් තුන එකතු කිරීම හතරෙන් එක සමානයි 1'],
    ['si', 'දිග 5 cm', 'දිග සෙන්ටිමීටර් 5'],
    ['si', '3.4 × 2', '3 දශම 4 ගුණ කිරීම 2'],
    ['ta', '3/4 − 1/4', 'நான்கில் மூன்று கழித்தல் நான்கில் ஒன்று'],
    ['ta', '6 ÷ 2 = 3', '6 வகுத்தல் 2 சமம் 3'],
    ['ta', '5 kg', '5 கிலோகிராம்'],
  ])('%s: %s', (locale, text, said) => {
    expect(speakable(text, locale)).toBe(said);
  });

  it('keeps the joiner inside Sinhala letters', () => {
    expect(speakable('ක්‍රීඩා 🎮', 'si')).toBe('ක්‍රීඩා');
  });
  it('leaves nothing to say of a lone picture', () => {
    expect(speakable('🎉', 'en')).toBe('');
  });
  it('names fractions it has no word for', () => {
    expect(fraction(7, 25, 'si')).toBe('25න් හත');
    expect(fraction(7, 25, 'ta')).toBe('25 இல் ஏழு');
    expect(fraction(3, 2, 'en')).toBe('3 halves');
  });
});

const voice = (name: string, lang: string, localService = true) => ({ name, lang, localService, default: false, voiceURI: name }) as SpeechSynthesisVoice;

describe('choosing a voice', () => {
  it('never reads Sinhala or Tamil with an English voice', () => {
    const voices = [voice('Microsoft David', 'en-US'), voice('Microsoft Aria Online (Natural)', 'en-US', false)];
    expect(pickVoice(voices, 'si')).toBeUndefined();
    expect(pickVoice(voices, 'ta')).toBeUndefined();
  });
  it('prefers a natural installed voice, then any installed one, then one over the internet', () => {
    const plain = voice('Microsoft David', 'en-US');
    const natural = voice('Microsoft Jenny (Natural)', 'en-GB');
    const online = voice('Microsoft Aria Online (Natural)', 'en-US', false);
    expect(pickVoice([plain, online, natural], 'en')).toBe(natural);
    expect(pickVoice([online, plain], 'en')).toBe(plain);
    expect(pickVoice([online], 'en')).toBe(online);
  });
  it('skips the joke voices some computers list first', () => {
    expect(pickVoice([voice('Albert', 'en-US'), voice('Bad News', 'en-US'), voice('Samantha', 'en-US')], 'en')?.name).toBe('Samantha');
  });
  it('takes a voice of the same language from another country', () => {
    expect(pickVoice([voice('Valluvar', 'ta_IN')], 'ta')?.name).toBe('Valluvar');
  });
  it('knows the language by its letters', () => {
    expect(spokenLocale('මම නෝවා', 'en')).toBe('si');
    expect(spokenLocale('நான் நோவா', 'en')).toBe('ta');
    expect(spokenLocale('XP 5', 'si')).toBe('si');
    expect(spokenLocale('The word පොත means book', 'en')).toBe('en');
  });
});

/** Stands in for the browser's voice: there are no Sinhala or Tamil voices on the machine these tests were written on. */
class FakeUtterance {
  text: string;
  lang = '';
  rate = 1;
  pitch = 1;
  voice: SpeechSynthesisVoice | null = null;
  onstart?: () => void;
  onend?: () => void;
  onerror?: () => void;
  onpause?: () => void;
  onresume?: () => void;
  onboundary?: (e: { name: string; charIndex: number; charLength?: number }) => void;
  constructor(text: string) {
    this.text = text;
  }
}

describe('the mouth follows the voice', () => {
  let said: FakeUtterance[];
  let shapes: number[];
  let off: () => void;
  let ended: ReturnType<typeof vi.fn<() => void>>;
  const voices: SpeechSynthesisVoice[] = [];
  beforeEach(() => {
    vi.useFakeTimers();
    said = [];
    shapes = [];
    voices.length = 0;
    voices.push(voice('Zira', 'en-US'));
    ended = vi.fn<() => void>();
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
    vi.stubGlobal('window', {
      SpeechSynthesisUtterance: FakeUtterance,
      speechSynthesis: { getVoices: () => voices, speak: (u: FakeUtterance) => said.push(u), cancel: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn() },
    });
    off = onMouth(() => shapes.push(mouthNow()));
  });
  afterEach(() => {
    stopAllSpeech();
    off();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('stays shut until the voice is really heard', () => {
    speakOnce('Hello there', 'en', ended);
    vi.advanceTimersByTime(3000);
    expect(voiceSounding()).toBe(false);
    expect(shapes).toEqual([]);
    said[0].onstart?.();
    expect(voiceSounding()).toBe(true);
    vi.advanceTimersByTime(500);
    expect(Math.max(...shapes)).toBeGreaterThan(0);
  });

  it('opens on each word the browser reports, and shuts between words', () => {
    speakOnce('One two', 'en', ended);
    said[0].onstart?.();
    said[0].onboundary?.({ name: 'word', charIndex: 0, charLength: 3 });
    vi.advanceTimersByTime(50);
    expect(mouthNow()).toBeGreaterThan(0);
    vi.advanceTimersByTime(1500); // nothing reported: no guessing once the browser reports words
    expect(mouthNow()).toBe(0);
    said[0].onboundary?.({ name: 'word', charIndex: 4 });
    vi.advanceTimersByTime(50);
    expect(mouthNow()).toBeGreaterThan(0);
  });

  it('guesses a rhythm when the browser reports no words, and stops at the end of the text', () => {
    speakOnce('Two words', 'en', ended);
    said[0].onstart?.();
    vi.advanceTimersByTime(600);
    expect(shapes.some((s) => s > 0)).toBe(true);
    vi.advanceTimersByTime(20_000);
    expect(mouthNow()).toBe(0);
  });

  it.each(['onend', 'onerror', 'onpause'] as const)('shuts at once on %s', (event) => {
    speakOnce('Hello there my friend', 'en', ended);
    said[0].onstart?.();
    vi.advanceTimersByTime(450);
    said[0][event]?.();
    expect(mouthNow()).toBe(0);
    expect(voiceSounding()).toBe(false);
    vi.advanceTimersByTime(2000);
    expect(mouthNow()).toBe(0);
  });

  it('shuts at once when someone stops the voice', () => {
    speakOnce('Hello there my friend', 'en', ended);
    said[0].onstart?.();
    vi.advanceTimersByTime(450);
    stopAllSpeech();
    expect(mouthNow()).toBe(0);
    expect(voiceSounding()).toBe(false);
    expect(ended).toHaveBeenCalledOnce();
    said[0].onboundary?.({ name: 'word', charIndex: 6 }); // late event from the stopped voice
    vi.advanceTimersByTime(100);
    expect(mouthNow()).toBe(0);
  });

  it('says nothing when there is no voice for the letters', () => {
    expect(speakOnce('ආයුබෝවන්', 'si', ended)).toBe(false);
    expect(speakOnce('வணக்கம்', 'en', ended)).toBe(false);
    expect(said).toHaveLength(0);
  });

  it('uses the voice of the language, with cleaned text, and closes the microphone first', () => {
    voices.push(voice('Fake Tamil', 'ta-LK'));
    const mic = vi.fn();
    const offMic = onSpeechStart(mic);
    expect(speakOnce('3/4 🎉', 'ta', ended)).toBe(true);
    expect(said[0]).toMatchObject({ text: 'நான்கில் மூன்று', lang: 'ta-LK' });
    expect(said[0].voice?.name).toBe('Fake Tamil');
    expect(mic).toHaveBeenCalledOnce();
    offMic();
  });

  it('counts syllables in all three languages', () => {
    expect(syllables('fraction')).toBe(2);
    expect(syllables('ගස')).toBe(2);
    expect(syllables('வணக்கம்')).toBe(3);
    expect(syllables('7')).toBe(1);
  });
});
