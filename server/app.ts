import express, { type ErrorRequestHandler, type Express, type RequestHandler } from 'express';
import type { TutorHealth } from '../shared/tutor.ts';
import { answer, type TutorDeps } from './tutor.ts';
import { isConceptId, isLocale, parseRequest } from './validate.ts';

/** About 16 KB: 8 turns of the longest Tamil replies must still fit. */
const BODY_LIMIT = 20 * 1024;

export interface Limits { chatPerMinute: number; readPerMinute: number; chatPerMinuteAll: number }
export const LIMITS: Limits = { chatPerMinute: 20, readPerMinute: 120, chatPerMinuteAll: 200 };

const fail = (error: string) => ({ error });

/** Counts per minute and address, in memory. Addresses are never logged and are forgotten after a minute. */
function rateLimit(perAddress: number, all = Infinity): RequestHandler {
  let counts = new Map<string, number>();
  let total = 0;
  let started = Date.now();
  return (req, res, next) => {
    const now = Date.now();
    if (now - started >= 60_000) { counts = new Map(); total = 0; started = now; }
    // One IPv6 home has a whole /64 of addresses.
    const ip = req.ip ?? '';
    const who = ip.includes(':') && !ip.includes('.') ? ip.split(':').slice(0, 4).join(':') : ip;
    const n = (counts.get(who) ?? 0) + 1;
    if (n > perAddress || total >= all) {
      res.setHeader('Retry-After', String(Math.ceil((started + 60_000 - now) / 1000)));
      res.status(429).json(fail('too_many_requests'));
      return;
    }
    counts.set(who, n);
    total++;
    next();
  };
}

/** Only our own pages may call. There are no CORS headers at all, and other sites are turned away here. */
function sameSiteOnly(allowedHosts: string[]): RequestHandler {
  return (req, res, next) => {
    const host = (req.headers.host ?? '').toLowerCase();
    const site = req.headers['sec-fetch-site'];
    const { origin } = req.headers;
    const ok = allowedHosts.includes(host.replace(/:\d+$/, ''))
      && (site === undefined || site === 'same-origin' || site === 'none')
      && (origin === undefined || (URL.canParse(origin) && new URL(origin).host === host));
    if (ok) next();
    else res.status(403).json(fail('forbidden'));
  };
}

export function createApp(deps: TutorDeps & { allowedHosts: string[]; limits?: Partial<Limits> }): Express {
  const limits = { ...LIMITS, ...deps.limits };
  const app = express();
  app.disable('x-powered-by');
  app.disable('etag');
  // The proxy in front runs on this computer and adds the visitor's address.
  app.set('trust proxy', 'loopback');
  app.set('query parser', 'simple');

  app.use((_req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Referrer-Policy': 'no-referrer',
    });
    next();
  });
  app.use(sameSiteOnly(deps.allowedHosts));

  const read = rateLimit(limits.readPerMinute);
  app.get('/api/tutor/health', read, async (_req, res) => {
    const state = await Promise.all(deps.engines.map(async (e) => [e.name, await e.healthy()] as const));
    const body: TutorHealth = { engines: { own: false, nvidia: false, ...Object.fromEntries(state), lesson: deps.store.size > 0 } };
    res.json(body);
  });

  app.get('/api/lessons/:conceptId', read, (req, res) => {
    const { conceptId } = req.params;
    const locale = req.query.locale ?? 'en';
    if (!isLocale(locale) || !isConceptId(conceptId)) { res.status(400).json(fail('bad_request')); return; }
    const lesson = deps.store.spoken(conceptId, locale);
    if (lesson) res.json(lesson);
    else res.status(404).json(fail('not_found'));
  });

  app.post(
    '/api/tutor/chat',
    rateLimit(limits.chatPerMinute, limits.chatPerMinuteAll),
    // A page on another site cannot send this type without asking first, and it is never told yes.
    (req, res, next) => { if (req.is('application/json')) next(); else res.status(400).json(fail('bad_request')); },
    express.json({ limit: BODY_LIMIT, strict: true, inflate: false }),
    async (req, res) => {
      const body = parseRequest(req.body);
      if (!body) { res.status(400).json(fail('bad_request')); return; }
      const gone = new AbortController();
      res.on('close', () => gone.abort());
      const reply = await answer(body, deps, gone.signal);
      if (!res.destroyed) res.json(reply);
    },
  );

  app.use((_req, res) => { res.status(404).json(fail('not_found')); });

  const onError: ErrorRequestHandler = (err: unknown, _req, res, next) => {
    if (res.headersSent) { next(err); return; }
    const status = (err as { status?: unknown } | null)?.status;
    if (status === 413) res.status(413).json(fail('too_large'));
    else if (typeof status === 'number' && status >= 400 && status < 500) res.status(400).json(fail('bad_request'));
    else {
      // Only the kind of error: a message could quote what the child wrote.
      deps.log?.(`request failed: ${err instanceof Error ? err.name : 'unknown'}`);
      res.status(500).json(fail('server_error'));
    }
  };
  app.use(onError);
  return app;
}
