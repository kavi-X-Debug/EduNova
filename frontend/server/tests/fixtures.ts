import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import type { Lesson } from '../../shared/tutor.ts';
import { createApp, type Limits } from '../app.ts';
import type { Engine } from '../engines.ts';
import { loadLessons, type LessonStore } from '../lessons.ts';

export const ROOT = path.resolve(import.meta.dirname, '../..');
/** Small made-up lessons, so these tests do not depend on the real lesson files. The second science one is broken on purpose. */
const LESSONS = path.join(import.meta.dirname, 'lessons');
const [FRACTIONS] = JSON.parse(fs.readFileSync(path.join(LESSONS, 'maths.json'), 'utf8')) as Lesson[];
export { FRACTIONS };

export const fixtureStore = (): LessonStore => loadLessons(ROOT, LESSONS);

const listen = (server: http.Server): Promise<number> => new Promise((ok) => { server.listen(0, '127.0.0.1', () => ok((server.address() as AddressInfo).port)); });
const close = (server: http.Server): Promise<void> => new Promise((ok) => { server.close(() => ok()); server.closeAllConnections(); });

export interface Upstream {
  url: string;
  /** Every body and key that arrived. */
  seen: { body: string; key: string | undefined }[];
  /** What to answer next: text, a status, or 'hang'. */
  next: { text?: string; status?: number; hang?: boolean; raw?: string; finish?: string; extra?: object };
  close(): Promise<void>;
}
/** A stand-in for Ollama or NVIDIA. */
export async function fakeUpstream(): Promise<Upstream> {
  const up: Upstream = { url: '', seen: [], next: {}, close: () => close(server) };
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d: Buffer) => { body += d.toString('utf8'); });
    req.on('end', () => {
      if (req.url?.endsWith('/models')) { res.end(JSON.stringify({ data: [{ id: 'fake:latest' }] })); return; }
      up.seen.push({ body, key: req.headers.authorization });
      const n = up.next;
      if (n.hang) return;
      res.statusCode = n.status ?? 200;
      res.setHeader('Content-Type', 'application/json');
      res.end(n.raw ?? JSON.stringify({ choices: [{ message: { content: n.text ?? '', ...n.extra }, finish_reason: n.finish ?? 'stop' }] }));
    });
  });
  up.url = `http://127.0.0.1:${await listen(server)}/v1`;
  return up;
}

export interface TestServer { url: string; logs: string[]; close(): Promise<void>; chat(body: unknown, headers?: Record<string, string>): Promise<Response> }
export async function startTutor(engines: Engine[] = [], options: { limits?: Partial<Limits>; engineTimeoutMs?: number; totalTimeoutMs?: number; store?: LessonStore } = {}): Promise<TestServer> {
  const logs: string[] = [];
  const app = createApp({ store: fixtureStore(), engines, allowedHosts: ['127.0.0.1', 'localhost'], log: (l) => logs.push(l), ...options, limits: { chatPerMinute: 1000, readPerMinute: 1000, chatPerMinuteAll: 1000, ...options.limits } });
  const server = http.createServer(app);
  const url = `http://127.0.0.1:${await listen(server)}`;
  return {
    url, logs, close: () => close(server),
    chat: (body, headers = {}) => fetch(`${url}/api/tutor/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) }),
  };
}
