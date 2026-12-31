/**
 * How well does Nova understand children, without any AI? Fast, no network.
 *   node server/eval/run.ts            totals for the tuning set and the held-out set
 *   node server/eval/run.ts --show     also every miss of the tuning set (held-out misses only with --show-heldout,
 *                                      because nobody should tune against them)
 *   node server/eval/run.ts --server <folder>   measure another copy of the server folder
 *
 * questions.json, one child message per line:
 *   in = the lesson that is open; explained = "lesson#part" Nova just told; asked = "lesson#check" Nova just asked;
 *   missedBefore = the child already gave one wrong answer; conceptId = the right lesson (a list when several are fine, null for none);
 *   expect = what Nova should do (a list when several are fine); part = the lesson parts that answer it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { TutorLocale, TutorReply, TutorRequest, TutorTurn } from '../../shared/tutor.ts';

type Act = 'explain' | 'example' | 'hint' | 'test' | 'right' | 'almost' | 'unsure' | 'feel' | 'ask' | 'none' | 'talk' | 'safety';
export interface Item {
  id: string; set: 'tune' | 'heldout'; locale: TutorLocale; kind: string; question: string; subject: string;
  in?: string; explained?: string; asked?: string; missedBefore?: boolean;
  conceptId: string | string[] | null; expect: Act | Act[]; part?: number[];
}
export interface Result { item: Item; reply: TutorReply; act: Act; lesson: boolean; did: boolean; part: boolean; feeling: boolean; ms: number }

const list = <T>(v: T | T[]): T[] => (Array.isArray(v) ? v : [v]);
const FEELINGS: Record<Act, string[]> = {
  explain: ['explain'], example: ['explain'], hint: ['hint'], test: ['hint'], right: ['cheer'], almost: ['almost'], unsure: ['explain'],
  feel: ['care'], ask: ['puzzled'], none: ['puzzled', 'explain'], talk: ['hello', 'explain', 'cheer', 'care'], safety: ['care'],
};

export async function evaluate(items: Item[], serverDir = path.resolve(import.meta.dirname, '..')): Promise<Result[]> {
  const load = (f: string) => import(pathToFileURL(path.join(serverDir, f)).href);
  const { answer } = (await load('tutor.ts')) as typeof import('../tutor.ts');
  const { loadLessons } = (await load('lessons.ts')) as typeof import('../lessons.ts');
  const M = (await load('messages.ts')) as Record<string, Record<string, unknown>>;
  const store = loadLessons(path.resolve(import.meta.dirname, '../..'));

  const starts = (text: string, group: unknown, l: TutorLocale) => typeof group === 'object' && group !== null
    && Object.values(group).some((v) => { const s = typeof v === 'string' ? v : (v as Record<string, string> | null)?.[l]; return typeof s === 'string' && text.startsWith(s); });
  /** What the child sees, read back from the reply itself, so an older server can be measured in the same way. */
  const seen = (r: TutorReply, l: TutorLocale): Act => {
    const lead = M.LEAD as Record<string, Record<string, string>>;
    if (r.text === M.SAFETY[l]) return 'safety';
    if (r.choices?.length) return 'ask';
    if (r.text === M.NO_MATCH[l] || r.text === M.BACK_TO_LEARNING[l]) return 'none';
    if (['HELLO', 'WELCOME', 'WHO_AM_I', 'HOW_ARE_YOU', 'BYE', 'KIND_WORDS'].some((k) => r.text === M[k]?.[l])) return 'talk';
    if (r.feeling === 'cheer') return 'right';
    if (r.feeling === 'almost') return 'almost';
    if (starts(r.text, M.FEEL, l)) return 'feel';
    if (r.text === M.HOMEWORK?.[l] || r.text.startsWith(lead.hint[l])) return 'hint';
    if (r.text.startsWith(lead.compare[l])) return 'unsure';
    if (r.text.startsWith(lead.now[l])) return 'test';
    if (r.text.startsWith(lead.example[l])) return 'example';
    return 'explain';
  };

  const out: Result[] = [];
  for (const item of items) {
    const l = item.locale;
    const history: TutorTurn[] = [];
    const at = (ref: string) => { const [id, n] = ref.split('#'); return { lesson: store.get(id)!.lesson, n: Number(n) }; };
    if (item.explained) { const { lesson, n } = at(item.explained); history.push({ from: 'tutor', text: lesson.parts[n].say[l] }); }
    if (item.asked) {
      const { lesson, n } = at(item.asked);
      history.push({ from: 'tutor', text: lesson.checks[n].question[l] });
      if (item.missedBefore) history.push({ from: 'student', text: '1/9' }, { from: 'tutor', text: `${(M.LEAD as Record<string, Record<string, string>>).almost?.[l] ?? ''} ${lesson.checks[n].hint[l]}`.trim() });
    }
    const req: TutorRequest = { question: item.question, locale: l, history };
    const open = item.in ?? item.explained?.split('#')[0] ?? item.asked?.split('#')[0];
    if (open) req.conceptId = open;
    const t = performance.now();
    const reply = await answer(req, { store, engines: [] });
    const ms = performance.now() - t;
    const act = seen(reply, l);
    const wanted = item.conceptId === null ? null : list(item.conceptId);
    const lesson = wanted === null ? reply.conceptId === null
      : reply.conceptId !== null ? wanted.includes(reply.conceptId) : (reply.choices ?? []).some((c) => wanted.includes(c.conceptId));
    // A question with two good lessons may also be asked back, when a good one is on offer.
    const did = list(item.expect).includes(act) || (act === 'ask' && lesson && wanted !== null && wanted.length > 1);
    const entry = reply.conceptId ? store.get(reply.conceptId) : undefined;
    const part = !item.part || !did || act !== 'explain' || (entry !== undefined && item.part.some((n) => entry.lesson.parts[n] && reply.text.includes(entry.lesson.parts[n].say[l])));
    out.push({ item, reply, act, lesson, did, part, feeling: FEELINGS[act].includes(reply.feeling ?? 'explain'), ms });
  }
  return out;
}

const good = (r: Result) => r.lesson && r.did;
const share = (rs: Result[], ok: (r: Result) => boolean) => (rs.length ? `${String(rs.filter(ok).length).padStart(3)}/${String(rs.length).padEnd(3)} ${String(Math.round((100 * rs.filter(ok).length) / rs.length)).padStart(3)}%` : '-');

/** The two worst mistakes, and the careful "I will not say" for an answer that could have been judged. */
export function verdicts(rs: Result[]) {
  const answers = rs.filter((r) => r.item.kind === 'answer');
  const may = (r: Result, a: Act) => list(r.item.expect).includes(a);
  return {
    falseCorrect: answers.filter((r) => r.act === 'right' && !may(r, 'right')),
    falseWrong: answers.filter((r) => r.act === 'almost' && !may(r, 'almost')),
    careful: answers.filter((r) => r.act === 'unsure' && !may(r, 'unsure')),
    judged: answers.filter((r) => r.act === 'right' || r.act === 'almost'),
    answers,
  };
}

function print(name: string, rs: Result[]): void {
  console.log(`\n== ${name}: ${rs.length} messages`);
  console.log(`right lesson AND right kind of reply  ${share(rs, good)}`);
  console.log(`right lesson                          ${share(rs, (r) => r.lesson)}`);
  console.log(`right kind of reply                   ${share(rs, (r) => r.did)}`);
  console.log(`right part of the lesson              ${share(rs.filter((r) => r.item.part), (r) => good(r) && r.part)}`);
  console.log(`feeling fits the reply                ${share(rs, (r) => r.feeling)}`);
  const v = verdicts(rs);
  console.log(`answers to a check: ${v.answers.length}, judged ${v.judged.length}, FALSE CORRECT ${v.falseCorrect.length}, FALSE WRONG ${v.falseWrong.length}, not judged but could be ${v.careful.length}`);
  for (const by of ['locale', 'subject', 'kind'] as const) {
    const groups = [...new Set(rs.map((r) => r.item[by]))];
    console.log(`by ${by}: ${groups.map((g) => `${g} ${share(rs.filter((r) => r.item[by] === g), good).trim().replace(/ +/g, ' ')}`).join(' | ')}`);
  }
  const ms = rs.map((r) => r.ms).sort((a, b) => a - b);
  console.log(`time: middle ${ms[Math.floor(ms.length / 2)].toFixed(1)} ms, slowest ${ms.at(-1)!.toFixed(1)} ms`);
}

export const readItems = (): Item[] => JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'questions.json'), 'utf8')) as Item[];

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const at = args.indexOf('--server');
  const all = await evaluate(readItems(), at >= 0 ? path.resolve(args[at + 1]) : undefined);
  for (const [set, name] of [['tune', 'Tuning set'], ['heldout', 'Held-out set (written before tuning, never tuned against)']] as const) {
    const rs = all.filter((r) => r.item.set === set);
    print(name, rs);
    if (args.includes(set === 'tune' ? '--show' : '--show-heldout'))
      for (const r of rs) if (!good(r) || !r.part) console.log(`  ${r.item.id} ${r.item.locale} ${r.item.kind} [${r.item.in ?? r.item.asked ?? r.item.explained ?? ''}] "${r.item.question}" want ${String(r.item.conceptId)} ${String(r.item.expect)}${r.item.part ? ` part ${r.item.part}` : ''}, got ${r.reply.conceptId ?? (r.reply.choices ?? []).map((c) => c.conceptId).join('+')} ${r.act}`);
  }
}
