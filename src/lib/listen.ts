/**
 * Speech to text through the browser (SpeechRecognition / webkitSpeechRecognition).
 *
 * PRIVACY RULE: in Chrome and some other browsers the sound may go to the browser maker's servers to be turned into
 * words. So the microphone never opens before the child has read and accepted a short notice (remembered on this
 * device), and never without a press. EduNova itself gets only the words, never the sound.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Locale } from '@/types';
import { onSpeechStart, stopAllSpeech } from './speech';

/**
 * idle; listening; denied = no permission or no microphone; nothing = nothing heard; failed = no connection or
 * another problem; unsupported = this browser cannot listen (at all, or in this language).
 */
export type ListenState = 'idle' | 'listening' | 'denied' | 'nothing' | 'failed' | 'unsupported';

/** Indian English is the closest variety the browsers offer to Sri Lankan English. */
export const LISTEN_TAGS: Record<Locale, string> = { en: 'en-IN', si: 'si-LK', ta: 'ta-LK' };
const MAX_LISTEN_MS = 30_000;

interface ResultEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}
export interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: ResultEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
export type RecognitionCtor = new () => Recognition;

export function recognitionCtor(): RecognitionCtor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

/** Browser error code -> what to tell the child. */
export function problemOf(error: string): ListenState {
  switch (error) {
    case 'not-allowed':
    case 'service-not-allowed':
    case 'audio-capture':
      return 'denied';
    case 'no-speech':
      return 'nothing';
    case 'language-not-supported':
      return 'unsupported';
    case 'aborted':
      return 'idle';
    default:
      return 'failed';
  }
}

/** Everything heard so far, finished or not. */
export function transcriptOf(results: ResultEvent['results']): string {
  return Array.from(results, (r) => r[0]?.transcript ?? '')
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface ListenerEvents {
  onState: (s: ListenState) => void;
  /** Words so far, while the child is still speaking. */
  onInterim: (text: string) => void;
  /** Called once, with something in it, when the child has finished. */
  onHeard: (text: string) => void;
}
export interface Listener {
  /** The child is done: use what was heard. */
  stop: () => void;
  /** Throw it away and close the microphone. */
  abort: () => void;
}

/** One listening turn, from opening the microphone to the result. */
export function listenOnce(Ctor: RecognitionCtor, locale: Locale, events: ListenerEvents, maxMs = MAX_LISTEN_MS): Listener {
  const rec = new Ctor();
  let heard = '';
  let problem: ListenState | null = null;
  let over = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const finish = () => {
    if (over) return;
    over = true;
    clearTimeout(timer);
    rec.onresult = rec.onerror = rec.onend = null;
    if (heard && problem !== 'denied') {
      events.onState('idle');
      events.onHeard(heard);
    } else events.onState(problem ?? 'nothing');
  };
  const stop = () => {
    if (over) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      finish(); // some browsers never report the end
      rec.abort();
    }, 3000);
    rec.stop();
  };

  rec.lang = LISTEN_TAGS[locale];
  rec.continuous = false;
  rec.interimResults = true;
  rec.maxAlternatives = 1;
  rec.onresult = (e) => {
    heard = transcriptOf(e.results);
    events.onInterim(heard);
  };
  rec.onerror = (e) => {
    problem = problemOf(e.error);
  };
  rec.onend = finish;
  events.onInterim('');
  events.onState('listening');
  try {
    rec.start();
    timer = setTimeout(stop, maxMs);
  } catch {
    problem = 'failed';
    finish();
  }
  return {
    stop,
    abort: () => {
      if (over) return;
      over = true;
      clearTimeout(timer);
      rec.onresult = rec.onerror = rec.onend = null;
      rec.abort();
      events.onState('idle');
    },
  };
}

// ---- The notice, remembered on this device ----
const NOTICE_KEY = 'edunova.mic.notice';
const NOTICE_VERSION = '1'; // raise it when the wording changes in a way that matters, so it is shown again
let acceptedInMemory = false; // used when browser storage is blocked

export function micNoticeAccepted(): boolean {
  if (acceptedInMemory) return true;
  try {
    return window.localStorage.getItem(NOTICE_KEY) === NOTICE_VERSION;
  } catch {
    return false;
  }
}
export function acceptMicNotice(): void {
  try {
    window.localStorage.setItem(NOTICE_KEY, NOTICE_VERSION);
  } catch {
    acceptedInMemory = true;
  }
}

export interface Listen {
  /** False: hide every microphone button. */
  supported: boolean;
  state: ListenState;
  interim: string;
  /** Show the notice now (the child pressed the microphone for the first time on this device). */
  noticeOpen: boolean;
  acceptNotice: () => void;
  declineNotice: () => void;
  /** Call only from a press. Stops Nova's voice first. */
  start: () => void;
  stop: () => void;
  abort: () => void;
}

// The device has one microphone: opening it in one place closes it everywhere else.
let current: Listener | null = null;
export function stopListening(): void {
  current?.abort();
  current = null;
}

export function useListen(locale: Locale, onHeard: (text: string) => void): Listen {
  const [state, setState] = useState<ListenState>('idle');
  const [interim, setInterim] = useState('');
  const [noticeOpen, setNoticeOpen] = useState(false);
  const turn = useRef<Listener | null>(null);
  const heardRef = useRef(onHeard);
  useEffect(() => {
    heardRef.current = onHeard;
  });

  const abort = useCallback(() => {
    turn.current?.abort();
    turn.current = null;
  }, []);

  const open = useCallback(() => {
    const Ctor = recognitionCtor();
    if (!Ctor) return setState('unsupported');
    stopListening();
    stopAllSpeech(); // never listen while Nova is speaking
    current = turn.current = listenOnce(Ctor, locale, { onState: setState, onInterim: setInterim, onHeard: (text) => heardRef.current(text) });
  }, [locale]);

  // Close the microphone when Nova (or any read-aloud button) starts to speak, when the page is hidden,
  // when the language changes and when the screen goes away.
  useEffect(() => {
    const onHide = () => document.hidden && abort();
    const off = onSpeechStart(abort);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      off();
      document.removeEventListener('visibilitychange', onHide);
      abort();
    };
  }, [abort, locale]);

  return {
    supported: recognitionCtor() !== undefined,
    state,
    interim,
    noticeOpen,
    acceptNotice: () => {
      acceptMicNotice();
      setNoticeOpen(false);
      open();
    },
    declineNotice: () => setNoticeOpen(false),
    start: () => (micNoticeAccepted() ? open() : setNoticeOpen(true)),
    stop: () => turn.current?.stop(),
    abort,
  };
}
