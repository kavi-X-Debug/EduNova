/**
 * Read-aloud through the browser's Web Speech API (window.speechSynthesis).
 *
 * HONESTY RULE: Sinhala and Tamil voices are NOT installed on most devices. We only report a language as
 * available when the device lists a voice for it (checked again on `voiceschanged`). Never claim or imply
 * si/ta read-aloud support elsewhere in the UI; SpeakButton hides (or disables) itself when there is no voice.
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Locale } from '@/types';
import { useLocale } from '@/i18n';
import { speakable, spokenLocale } from './speakable';

/** BCP-47 tags we ask for, per UI language. A voice for the same primary language (e.g. ta-IN) also counts. */
export const SPEECH_TAGS: Record<Locale, string> = { en: 'en-US', si: 'si-LK', ta: 'ta-LK' };

export const speechApiPresent = (): boolean => typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

const norm = (s: string) => s.replace('_', '-').toLowerCase();

/** What makers call their better voices. */
const NATURAL = /natural|neural|premium|enhanced|siri|wavenet/i;
/** Sound effects that some computers list as English voices, and the oldest robot voices. */
const ODD = /\b(?:albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|fred|good news|hysterical|jester|junior|organ|ralph|superstar|trinoids|whisper|wobble|zarvox)\b|espeak|compact/i;

/**
 * Best voice for the language, or none: a voice of another language is never used. An installed voice comes before
 * one that sends the text over the internet, then a natural-sounding one, then the exact country.
 */
export function pickVoice(voices: readonly SpeechSynthesisVoice[], locale: Locale): SpeechSynthesisVoice | undefined {
  const tag = norm(SPEECH_TAGS[locale]);
  const primary = tag.split('-')[0];
  const score = (v: SpeechSynthesisVoice) =>
    (ODD.test(v.name) ? 0 : 8) + (v.localService === false ? 0 : 4) + (NATURAL.test(v.name) ? 2 : 0) + (norm(v.lang) === tag ? 1 : 0);
  return voices
    .filter((v) => norm(v.lang).split('-')[0] === primary)
    .reduce<SpeechSynthesisVoice | undefined>((best, v) => (best && score(best) >= score(v) ? best : v), undefined);
}

function readVoices(): SpeechSynthesisVoice[] {
  return speechApiPresent() ? window.speechSynthesis.getVoices() : [];
}

/** Cuts a long text into sentence-sized pieces. Some browsers go silent in the middle of one long text. */
export function speechChunks(text: string, max = 180): string[] {
  const out: string[] = [];
  for (const sentence of text.split(/(?<=[.!?])\s+|\n+/)) {
    let rest = sentence.trim();
    while (rest.length > max) {
      const space = rest.lastIndexOf(' ', max);
      const cut = space > 0 ? space : max;
      out.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) out.push(rest);
  }
  return out;
}

// ---- The mouth: what Nova's face does while a voice is heard ----
/** 0 = shut, 1 = a little open, 2 = open, 3 = wide open. */
export type Mouth = 0 | 1 | 2 | 3;
let mouth: Mouth = 0;
let sounding = false;
const mouthListeners = new Set<() => void>();
const mouthTimers = new Set<ReturnType<typeof setTimeout>>();

/** Hear every change of the mouth and of `voiceSounding`. */
export function onMouth(listener: () => void): () => void {
  mouthListeners.add(listener);
  return () => mouthListeners.delete(listener);
}
export const mouthNow = (): Mouth => mouth;
/** A voice can be heard right now: it has started, and has not paused, failed or ended. */
export const voiceSounding = (): boolean => sounding;

function setVoice(nextMouth: Mouth, nextSounding = sounding): void {
  if (nextMouth === mouth && nextSounding === sounding) return;
  mouth = nextMouth;
  sounding = nextSounding;
  mouthListeners.forEach((l) => l());
}
function clearMouthTimers(): void {
  mouthTimers.forEach(clearTimeout);
  mouthTimers.clear();
}
function shut(): void {
  clearMouthTimers();
  setVoice(0, false);
}
function later(ms: number, run: () => void): void {
  const id = setTimeout(() => {
    mouthTimers.delete(id);
    run();
  }, ms);
  mouthTimers.add(id);
}

/** About how many times the mouth opens for a word, in English, Sinhala or Tamil. */
export function syllables(word: string): number {
  const indic = word.match(/[\u0d85-\u0d96\u0b85-\u0b94]|[\u0d9a-\u0dc6\u0b95-\u0bb9](?![\u0dca\u0bcd])/g)?.length ?? 0;
  if (indic) return indic;
  const latin = word.toLowerCase().replace(/e\b/, '').match(/[aeiouy]+/g)?.length ?? 0;
  return Math.max(1, latin);
}

/** Moves the mouth for one word. Returns how long that takes. */
function mouthWord(word: string, rate: number): number {
  clearMouthTimers();
  const beat = 165 / rate;
  const n = Math.min(syllables(word), 8);
  setVoice(((word.codePointAt(0) ?? 0) % 2) + 2 as Mouth);
  for (let i = 0; i < n; i++) {
    if (i > 0) later(i * beat, () => setVoice(((word.codePointAt(i % word.length) ?? 0) % 2) + 2 as Mouth));
    later(i * beat + beat * 0.6, () => setVoice(i === n - 1 ? 0 : 1));
  }
  return n * beat;
}

/** How long to wait for the browser to report words before guessing the rhythm from the text. */
const BOUNDARY_WAIT_MS = 300;

/** Ties the mouth to one utterance. `live` is false once that utterance was stopped or replaced. */
function driveMouth(u: SpeechSynthesisUtterance, live: () => boolean): void {
  let reported = false;
  let at = 0;
  const words = u.text.split(/\s+/);
  const guess = () => {
    if (!live() || reported || at >= words.length) return;
    const word = words[at++];
    const ms = mouthWord(word, u.rate);
    later(ms + (/[.,!?;:]$/.test(word) ? 260 : 60) / u.rate, guess);
  };
  const begin = () => {
    if (!live()) return;
    setVoice(0, true);
    if (!reported) later(BOUNDARY_WAIT_MS, guess);
  };
  u.onstart = begin;
  u.onresume = begin;
  u.onpause = () => live() && shut();
  u.onboundary = (e) => {
    if (!live() || (e.name && e.name !== 'word')) return;
    reported = true;
    setVoice(mouth, true);
    const word = u.text.slice(e.charIndex, e.charLength ? e.charIndex + e.charLength : undefined).split(/\s/)[0];
    if (word) mouthWord(word, u.rate);
  };
}

// ---- One voice at a time, across the whole app ----
interface Run {
  chunks: string[];
  at: number;
  make: (text: string) => SpeechSynthesisUtterance;
  /** Kept here because Chrome forgets the events of an utterance nobody holds on to. */
  now?: SpeechSynthesisUtterance;
  /** finished = read to the end; false when it was stopped or failed. */
  onEnd: () => void;
}
let active: Run | null = null;
const startListeners = new Set<() => void>();

/** Hear when any voice starts, e.g. to close the microphone. */
export function onSpeechStart(listener: () => void): () => void {
  startListeners.add(listener);
  return () => startListeners.delete(listener);
}

/** Silence whoever is speaking. */
export function stopAllSpeech(): void {
  const was = active;
  active = null;
  shut();
  if (was) window.speechSynthesis.cancel();
  was?.onEnd();
}

function sayNext(run: Run): void {
  const u = run.make(run.chunks[run.at]);
  run.now = u;
  const ended = (ok: boolean) => {
    if (active !== run || run.now !== u) return; // stopped or replaced meanwhile
    shut();
    run.at += 1;
    if (ok && run.at < run.chunks.length) return sayNext(run);
    active = null;
    run.onEnd();
  };
  u.onend = () => ended(true);
  u.onerror = () => ended(false);
  driveMouth(u, () => active === run && run.now === u);
  window.speechSynthesis.speak(u);
}

function startRun(run: Run): void {
  stopAllSpeech();
  startListeners.forEach((l) => l());
  active = run;
  sayNext(run);
}

export interface SpeakOptions {
  /** Default 0.9, a little slower than normal for young readers. */
  rate?: number;
}

/** Gets a text ready to be spoken, or null when this device has no voice that can read it. */
function prepare(text: string, asked: Locale, { rate = 0.9 }: SpeakOptions, onEnd: () => void): Run | null {
  if (!speechApiPresent()) return null;
  const locale = spokenLocale(text, asked);
  const voices = readVoices();
  const voice = pickVoice(voices, locale);
  // Chrome fills the voice list late: while it is empty, trust the default (English) voice only.
  if (!voice && !(voices.length === 0 && locale === 'en')) return null;
  const chunks = speechChunks(speakable(text, locale));
  if (chunks.length === 0) return null;
  return {
    chunks,
    at: 0,
    make: (chunk) => {
      const u = new SpeechSynthesisUtterance(chunk);
      u.lang = voice?.lang ?? SPEECH_TAGS[locale];
      if (voice) u.voice = voice;
      u.rate = rate;
      u.pitch = 1.05; // a touch brighter: friendly, not squeaky
      return u;
    },
    onEnd,
  };
}

/** Speak outside a component. False when it cannot: no voice for the language, or nothing to say. */
export function speakOnce(text: string, locale: Locale, onEnd: () => void = () => {}, options: SpeakOptions = {}): boolean {
  const run = prepare(text, locale, options, onEnd);
  if (run) startRun(run);
  return run !== null;
}

const neverChanges = () => () => {};
/** The mouth of whoever is speaking, for a mascot. Listens only while `on`. */
export function useMouth(on: boolean): Mouth {
  return useSyncExternalStore(on ? onMouth : neverChanges, () => (on ? mouth : 0), () => 0);
}

export interface Speech {
  /** The browser has the API at all. */
  supported: boolean;
  /** There is a usable voice for `locale` on this device (English is allowed while the voice list is still loading). */
  available: boolean;
  speaking: boolean;
  /** Stopped in the middle with pause(); resume() goes on from the same sentence. */
  paused: boolean;
  speak: (text: string, options?: SpeakOptions) => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
}

/** Speak text in `locale` (default: the current UI language). Stops by itself on unmount. */
export function useSpeech(localeOverride?: Locale): Speech {
  const { locale: uiLocale } = useLocale();
  const locale = localeOverride ?? uiLocale;
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => readVoices());
  const [status, setStatus] = useState<'silent' | 'speaking' | 'paused'>('silent');
  const mine = useRef<Run | null>(null);
  const supported = speechApiPresent();

  useEffect(() => {
    if (!supported) return;
    const update = () => setVoices(readVoices());
    update();
    window.speechSynthesis.addEventListener('voiceschanged', update);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', update);
  }, [supported]);

  const voice = pickVoice(voices, locale);
  // Chrome fills the voice list asynchronously: while it is empty, trust the default (English) voice only.
  const available = supported && (voice !== undefined || (voices.length === 0 && locale === 'en'));

  const stop = useCallback(() => {
    if (active && active === mine.current) stopAllSpeech();
    mine.current = null;
    setStatus('silent');
  }, []);

  const speak = useCallback(
    (text: string, options: SpeakOptions = {}) => {
      const run = prepare(text, locale, options, () => {
        if (mine.current === run) setStatus('silent');
      });
      if (!run) return;
      startRun(run);
      mine.current = run;
      setStatus('speaking');
    },
    [locale],
  );

  // The browser's own pause is unreliable on phones, so pausing stops and resuming repeats the current sentence.
  const pause = useCallback(() => {
    if (!active || active !== mine.current) return;
    stopAllSpeech();
    setStatus('paused');
  }, []);
  const resume = useCallback(() => {
    if (!mine.current) return;
    startRun(mine.current);
    setStatus('speaking');
  }, []);

  // Stop when the component goes away (page change) so nothing keeps talking.
  useEffect(
    () => () => {
      if (active && active === mine.current) stopAllSpeech();
      mine.current = null;
    },
    [],
  );

  return { supported, available, speaking: status === 'speaking', paused: status === 'paused', speak, pause, resume, stop };
}
