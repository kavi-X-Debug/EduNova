import type { TutorEngine, TutorLocale } from '../shared/tutor.ts';
import type { Config } from './config.ts';

export interface ChatMessage { role: 'system' | 'user'; content: string }
export interface AskOptions { maxTokens: number; timeoutMs: number; signal?: AbortSignal }
export interface Answer { text: string; /** The model ran out of room, so the last sentence may be cut. */ cut: boolean }

/** `code` is safe to log: it never holds text from the child, the model or the key. */
export class EngineError extends Error {
  readonly code: string;
  constructor(code: string) { super(code); this.name = 'EngineError'; this.code = code; }
}

export interface Engine {
  readonly name: Exclude<TutorEngine, 'lesson'>;
  /** False while resting after repeated failures. */
  ready(): boolean;
  /** False for a language this model is not good enough in. */
  speaks(locale: TutorLocale): boolean;
  /** For the health page. May look at a local server, never at a paid one. */
  healthy(): Promise<boolean>;
  ask(messages: ChatMessage[], options: AskOptions): Promise<Answer>;
}

const MAX_RESPONSE_BYTES = 256 * 1024;
const FAILURES_BEFORE_REST = 3;
const REST_MS = 30_000;
const LONG_REST_MS = 60_000;

/** Reads at most `max` bytes, so a broken upstream cannot fill the memory. */
async function readLimited(res: Response, max: number): Promise<string> {
  if (!res.body) return '';
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.byteLength;
    if (size > max) throw new EngineError('too_large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function pickText(json: string): Answer {
  let data: unknown;
  try { data = JSON.parse(json); } catch { throw new EngineError('bad_json'); }
  const choice = (data as { choices?: { message?: { content?: unknown }; finish_reason?: unknown }[] } | null)?.choices?.[0];
  // Reasoning comes in `reasoning_content`; it is never read.
  const text = choice?.message?.content;
  if (typeof text !== 'string') throw new EngineError('no_text');
  return { text, cut: choice?.finish_reason === 'length' };
}

export interface ChatEngineSettings {
  name: Engine['name'];
  baseUrl: string;
  model: string;
  key?: string;
  /** Languages it may answer in. Left out = all. */
  locales?: TutorLocale[];
  /** Extra fields this service understands. */
  extra?: Record<string, unknown>;
  /** True for our own server: `healthy` then asks it for its model list. */
  local?: boolean;
  now?: () => number;
}

/** Any OpenAI-compatible chat completions service. */
export class ChatEngine implements Engine {
  readonly name: Engine['name'];
  private readonly s: ChatEngineSettings;
  private readonly now: () => number;
  private failures = 0;
  private restUntil = 0;
  private checked: { at: number; result: Promise<boolean> } | null = null;

  constructor(settings: ChatEngineSettings) {
    this.s = settings;
    this.name = settings.name;
    this.now = settings.now ?? Date.now;
  }

  ready(): boolean { return this.now() >= this.restUntil; }

  speaks(locale: TutorLocale): boolean { return this.s.locales?.includes(locale) ?? true; }

  healthy(): Promise<boolean> {
    if (!this.s.local) return Promise.resolve(this.ready());
    if (!this.checked || this.now() - this.checked.at > 10_000) this.checked = { at: this.now(), result: this.probe() };
    return this.checked.result;
  }

  private async probe(): Promise<boolean> {
    try {
      const res = await fetch(`${this.s.baseUrl}/models`, { redirect: 'error', signal: AbortSignal.timeout(1500) });
      if (!res.ok) { await res.body?.cancel(); return false; }
      const list = (JSON.parse(await readLimited(res, MAX_RESPONSE_BYTES)) as { data?: { id?: unknown }[] }).data;
      return Array.isArray(list) && list.some((m) => m.id === this.s.model || m.id === `${this.s.model}:latest`);
    } catch { return false; }
  }

  async ask(messages: ChatMessage[], { maxTokens, timeoutMs, signal }: AskOptions): Promise<Answer> {
    const timeout = AbortSignal.timeout(timeoutMs);
    try {
      const res = await fetch(`${this.s.baseUrl}/chat/completions`, {
        method: 'POST',
        redirect: 'error', // the key must never follow a redirect
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(this.s.key ? { Authorization: `Bearer ${this.s.key}` } : {}) },
        body: JSON.stringify({ model: this.s.model, messages, max_tokens: maxTokens, temperature: 0.3, top_p: 0.9, stream: false, ...this.s.extra }),
        signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
      });
      if (!res.ok) { await res.body?.cancel(); throw new EngineError(`http_${res.status}`); }
      const answer = pickText(await readLimited(res, MAX_RESPONSE_BYTES));
      this.failures = 0;
      return answer;
    } catch (e) {
      if (signal?.aborted) throw new EngineError('client_gone'); // not the engine's fault
      const error = e instanceof EngineError ? e : new EngineError(timeout.aborted ? 'timeout' : 'unreachable');
      this.failed(error.code);
      throw error;
    }
  }

  private failed(code: string): void {
    // A refused key or a used-up allowance will not fix itself in seconds.
    if (['http_401', 'http_402', 'http_403', 'http_429'].includes(code)) this.restUntil = this.now() + LONG_REST_MS;
    else if (++this.failures >= FAILURES_BEFORE_REST) this.restUntil = this.now() + REST_MS;
    else return;
    this.failures = 0;
  }
}

export function enginesFrom(config: Config): Engine[] {
  return config.engines.flatMap((name): Engine[] => {
    // Without reasoning_effort, Ollama lets some models think first, which uses up the time limit.
    if (name === 'own' && config.own) return [new ChatEngine({ name, ...config.own, local: true, extra: { reasoning_effort: 'none' } })];
    // NVIDIA's documented switch for answering without a reasoning text first.
    if (name === 'nvidia' && config.nvidia) return [new ChatEngine({ name, ...config.nvidia, extra: { chat_template_kwargs: { enable_thinking: false } } })];
    return [];
  });
}
