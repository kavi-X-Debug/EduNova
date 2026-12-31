import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TutorMessage, User } from '@/types';
import type { StudentService } from './student';
import { MAX_HISTORY, buildRequest, chat, fetchLesson, parseLesson, parseReply, tutorHealth, withTutorApi, withoutIdentity } from './tutorApi';

const reply = { text: 'Half is one of two equal parts.', locale: 'en', sources: [{ title: 'Maths 6', ref: 'Part 1, pp. 12-15' }], conceptId: 'm6-fractions', engine: 'lesson' };
const lesson = {
  conceptId: 'm6-fractions', locale: 'en', title: 'Fractions', goal: 'g', parts: [{ say: 'one', show: '1/2' }, { say: 'two' }],
  example: 'e', checks: [{ question: 'q', answer: 'a', hint: 'h' }], mistake: 'm', source: { title: 'Maths 6', ref: 'pp. 12' },
};
const child = { id: 'stu-001', name: 'Kavi Perera', email: 'kavi@school.lk', role: 'student' } as User;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const html = (status = 200) => new Response('<!doctype html><p>app</p>', { status, headers: { 'Content-Type': 'text/html' } });
const serve = (make: () => Response | Promise<Response>) => {
  const spy = vi.fn((url: string, init?: RequestInit) => (void url, void init, Promise.resolve(make())));
  vi.stubGlobal('fetch', spy);
  return spy;
};
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const demo: TutorMessage = { id: 'd', from: 'tutor', text: 'demo', sources: [{ title: 's', ref: 'r' }], locale: 'en' };
const service = () => {
  const base = { askTutor: vi.fn(async () => demo), getSpokenLesson: vi.fn(async () => null) };
  return { base, tutor: withTutorApi(base as unknown as StudentService, () => child) };
};

describe('replies are never trusted', () => {
  it('keeps only known fields and drops damaged sources', () => {
    const r = parseReply({ ...reply, secret: 'x', sources: [...reply.sources, null, { title: 'no ref' }, { title: 1, ref: 2 }] });
    expect(r).toEqual(reply);
  });
  it.each([null, 'text', [], {}, { ...reply, text: '  ' }, { ...reply, text: 5 }, { ...reply, locale: 'fr' }, { ...reply, engine: 'other' }])('refuses %j', (bad) => {
    expect(parseReply(bad)).toBeNull();
  });
  it('an answer without sources stays, with an empty list, so the page can say so', () => {
    expect(parseReply({ ...reply, sources: 'none' })?.sources).toEqual([]);
  });
  it('cuts a huge text and refuses a strange concept id', () => {
    const r = parseReply({ ...reply, text: 'a'.repeat(100_000), conceptId: '../x' });
    expect(r?.text.length).toBe(4000);
    expect(r?.conceptId).toBeNull();
  });
  it('passes the feeling and the choices on only when they are right', () => {
    const choice = { conceptId: 'm6-area', title: 'Area' };
    const many = [choice, { ...choice }, null, { conceptId: '../x', title: 'x' }, { conceptId: 'm6-mass' }, { conceptId: 'a', title: 'A' }, { conceptId: 'b', title: 'B' }, { conceptId: 'c', title: 'C' }];
    expect(parseReply({ ...reply, feeling: 'puzzled', choices: many })).toEqual({ ...reply, feeling: 'puzzled', choices: [choice, { conceptId: 'a', title: 'A' }, { conceptId: 'b', title: 'B' }] });
    for (const feeling of ['angry', 5, null, undefined]) expect(parseReply({ ...reply, feeling, choices: [choice] })).toEqual(reply);
    expect(parseReply({ ...reply, feeling: 'puzzled', choices: 'none' })).toEqual({ ...reply, feeling: 'puzzled' });
    expect(parseReply({ ...reply, feeling: 'cheer', choices: [choice] })).toEqual({ ...reply, feeling: 'cheer' });
  });
  it('a lesson must be complete', () => {
    expect(parseLesson(lesson)).toEqual(lesson);
    for (const bad of [{ parts: [] }, { parts: [{ show: 'x' }] }, { source: null }, { goal: '' }, { checks: [{ question: 'q' }] }]) expect(parseLesson({ ...lesson, ...bad })).toBeNull();
  });
});

describe('requests', () => {
  it('sends only the question, language, lesson and at most 8 earlier messages', async () => {
    const spy = serve(() => json(reply));
    const history = Array.from({ length: 12 }, (_, i) => ({ from: 'student' as const, text: `t${i}`, name: 'Kavi' }));
    await chat(buildRequest(' What is a half? ', 'en', { conceptId: 'm6-fractions', history }, child));
    const [url, init] = spy.mock.calls[0];
    const body = JSON.parse(String(init?.body));
    expect(url).toBe('/api/tutor/chat');
    expect(Object.keys(body).sort()).toEqual(['conceptId', 'history', 'locale', 'question']);
    expect(body.history).toHaveLength(MAX_HISTORY);
    expect(body.history.at(-1)).toEqual({ from: 'student', text: 't11' });
    expect(String(init?.body)).not.toMatch(/kavi/i);
  });
  it("takes out the child's own name, email and id, but not parts of other words", () => {
    expect(withoutIdentity('I am kavi perera, kavi@school.lk, stu-001. Kavi has 3 mangoes. Kavitha has 2.', child)).toBe('I am X, X, X. X has 3 mangoes. Kavitha has 2.');
  });
  it.each([
    ['429', () => json({ error: 'x' }, 429), 'busy'],
    ['429 without JSON', () => html(429), 'busy'],
    ['a static host page', () => html(200), 'unreachable'],
    ['404', () => json({}, 404), 'unreachable'],
    ['502', () => json({}, 502), 'unreachable'],
    ['504', () => html(504), 'unreachable'],
    ['a dev proxy with no server', () => new Response('', { status: 500, headers: { 'Content-Type': 'text/plain' } }), 'unreachable'],
    ['network down', () => Promise.reject(new TypeError('Failed to fetch')), 'unreachable'],
    ['400', () => json({}, 400), 'failed'],
    ['wrong shape', () => json({ hello: 1 }), 'failed'],
    ['broken JSON', () => new Response('{"text":', { headers: { 'Content-Type': 'application/json' } }), 'failed'],
  ])('%s', async (_name, make, problem) => {
    serve(make);
    await expect(chat({ question: 'q', locale: 'en' })).rejects.toMatchObject({ name: 'TutorApiError', problem });
  });
  it('gives up after the time limit', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', (_: string, init: RequestInit) => new Promise((_ok, no) => init.signal?.addEventListener('abort', () => no(new DOMException('', 'AbortError')))));
    const result = expect(chat({ question: 'q', locale: 'en' })).rejects.toMatchObject({ problem: 'unreachable' });
    await vi.advanceTimersByTimeAsync(60_000);
    await result;
  });
  it('lessons: missing, wrong language, unsafe id, health', async () => {
    serve(() => json({}, 404));
    await expect(fetchLesson('m6-x', 'en')).rejects.toMatchObject({ problem: 'notFound' });
    serve(() => json({ ...lesson, locale: 'ta' }));
    await expect(fetchLesson('m6-fractions', 'en')).rejects.toMatchObject({ problem: 'failed' });
    const spy = serve(() => json(lesson));
    await expect(fetchLesson('../tutor/health', 'en')).rejects.toMatchObject({ problem: 'notFound' });
    expect(spy).not.toHaveBeenCalled();
    serve(() => json({ engines: { own: 'yes', lesson: true } }));
    await expect(tutorHealth()).resolves.toEqual({ engines: { own: false, nvidia: false, lesson: true } });
  });
});

describe('the tutor server with the demo answer behind it', () => {
  it('uses the server when it answers', async () => {
    serve(() => json(reply));
    const { base, tutor } = service();
    await expect(tutor.askTutor(child.id, 'half?', 'en')).resolves.toMatchObject({ from: 'tutor', text: reply.text, sources: reply.sources });
    expect(base.askTutor).not.toHaveBeenCalled();
  });
  it('gives the page the feeling, the choices and the lesson, and never cheers about something sad', async () => {
    const { tutor } = service();
    const choices = [{ conceptId: 'm6-area', title: 'Area' }];
    serve(() => json({ ...reply, feeling: 'puzzled', choices }));
    await expect(tutor.askTutor(child.id, 'the thing', 'en')).resolves.toMatchObject({ feeling: 'puzzled', choices, conceptId: 'm6-fractions' });
    serve(() => json({ ...reply, feeling: 'cheer' }));
    await expect(tutor.askTutor(child.id, 'my uncle hits me', 'en')).resolves.toMatchObject({ feeling: 'care' });
    serve(() => json(reply));
    expect(Object.keys(await tutor.askTutor(child.id, 'half?', 'en'))).not.toContain('feeling');
  });
  it('falls back to the demo answer, marked as offline, when there is no server', async () => {
    serve(() => html());
    const { tutor } = service();
    await expect(tutor.askTutor(child.id, 'half?', 'en')).resolves.toEqual({ ...demo, offline: true });
    await expect(tutor.getSpokenLesson('m6-fractions', 'en')).resolves.toBeNull();
  });
  it('does not hide a break or a server error behind a demo answer', async () => {
    const { base, tutor } = service();
    serve(() => json({}, 429));
    await expect(tutor.askTutor(child.id, 'half?', 'en')).rejects.toMatchObject({ problem: 'busy' });
    serve(() => json({}, 500));
    await expect(tutor.askTutor(child.id, 'half?', 'en')).rejects.toMatchObject({ problem: 'failed' });
    expect(base.askTutor).not.toHaveBeenCalled();
  });
  it('a child in trouble gets the fixed safety message even when the server fails', async () => {
    const { base, tutor } = service();
    for (const make of [() => html(), () => json({}, 429)]) {
      serve(make);
      const r = await tutor.askTutor(child.id, 'my uncle hits me', 'en');
      expect(r.text).toMatch(/grown-up/);
      expect(r.offline).toBeUndefined();
      expect(r.feeling).toBe('care');
    }
    expect(base.askTutor).not.toHaveBeenCalled();
  });
});
