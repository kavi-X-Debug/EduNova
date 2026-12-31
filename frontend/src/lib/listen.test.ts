import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { acceptMicNotice, listenOnce, micNoticeAccepted, problemOf, recognitionCtor, type ListenState, type Recognition } from './listen';
import { speechChunks } from './speech';

/** Stands in for the browser's recognition: no real microphone is involved in these tests. */
class FakeRecognition implements Recognition {
  static last: FakeRecognition;
  lang = '';
  continuous = true;
  interimResults = false;
  maxAlternatives = 0;
  onresult: Recognition['onresult'] = null;
  onerror: Recognition['onerror'] = null;
  onend: Recognition['onend'] = null;
  start = vi.fn();
  stop = vi.fn(() => this.onend?.());
  abort = vi.fn();
  constructor() {
    FakeRecognition.last = this;
  }
  hear(...pieces: string[]) {
    this.onresult?.({ results: pieces.map((transcript) => [{ transcript }]) });
  }
}

let states: ListenState[];
let heard: string[];
let interim: string[];
const listen = (Ctor = FakeRecognition) =>
  listenOnce(Ctor, 'ta', { onState: (s) => states.push(s), onHeard: (x) => heard.push(x), onInterim: (x) => interim.push(x) });

beforeEach(() => {
  vi.useFakeTimers();
  states = [];
  heard = [];
  interim = [];
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('one listening turn', () => {
  it('listens in the right language, shows words early and reports them once', () => {
    listen();
    const r = FakeRecognition.last;
    expect(r.lang).toBe('ta-LK');
    r.hear('what is');
    r.hear('what is', ' a half ');
    r.onend?.();
    expect(interim).toEqual(['', 'what is', 'what is a half']);
    expect(heard).toEqual(['what is a half']);
    expect(states).toEqual(['listening', 'idle']);
  });
  it('says so when nothing was heard or there is no permission', () => {
    listen();
    FakeRecognition.last.onend?.();
    listen();
    FakeRecognition.last.onerror?.({ error: 'not-allowed' });
    FakeRecognition.last.onend?.();
    expect(states).toEqual(['listening', 'nothing', 'listening', 'denied']);
    expect(heard).toEqual([]);
  });
  it('abort closes the microphone and throws the words away', () => {
    const turn = listen();
    const r = FakeRecognition.last;
    r.hear('secret');
    turn.abort();
    expect(r.abort).toHaveBeenCalled();
    expect(r.onresult).toBeNull();
    expect(heard).toEqual([]);
    expect(states.at(-1)).toBe('idle');
  });
  it('never stays open: stops after the limit, also when the browser never reports the end', () => {
    listen();
    const r = FakeRecognition.last;
    r.stop.mockImplementation(() => undefined);
    r.hear('hello');
    vi.advanceTimersByTime(30_000);
    expect(r.stop).toHaveBeenCalled();
    vi.advanceTimersByTime(3_000);
    expect(r.abort).toHaveBeenCalled();
    expect(heard).toEqual(['hello']);
  });
  it('a browser that refuses to start is reported, not thrown', () => {
    listen(class extends FakeRecognition { override start = vi.fn(() => { throw new Error('no'); }); });
    expect(states).toEqual(['listening', 'failed']);
  });
  it('maps browser errors', () => {
    expect(['service-not-allowed', 'audio-capture', 'no-speech', 'language-not-supported', 'aborted', 'network'].map(problemOf)).toEqual(['denied', 'denied', 'nothing', 'unsupported', 'idle', 'failed']);
  });
});

describe('support and notice', () => {
  it('finds either browser name, or nothing', () => {
    expect(recognitionCtor()).toBeUndefined();
    vi.stubGlobal('window', {});
    expect(recognitionCtor()).toBeUndefined();
    vi.stubGlobal('window', { webkitSpeechRecognition: FakeRecognition });
    expect(recognitionCtor()).toBe(FakeRecognition);
  });
  it('is not accepted until the child says yes, and is then remembered', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) } });
    expect(micNoticeAccepted()).toBe(false);
    acceptMicNotice();
    expect(micNoticeAccepted()).toBe(true);
    expect(store.size).toBe(1);
  });
});

describe('speechChunks', () => {
  it('cuts at sentences and keeps decimals whole', () => {
    expect(speechChunks('It is 3.5 cm. Is it?  Yes!\nGood')).toEqual(['It is 3.5 cm.', 'Is it?', 'Yes!', 'Good']);
  });
  it('cuts a very long sentence at a space and loses no word', () => {
    const long = 'word '.repeat(100).trim();
    const parts = speechChunks(long);
    expect(parts.every((p) => p.length <= 180)).toBe(true);
    expect(parts.join(' ')).toBe(long);
    expect(speechChunks('x'.repeat(400)).join('')).toHaveLength(400);
    expect(speechChunks('  ')).toEqual([]);
  });
});
