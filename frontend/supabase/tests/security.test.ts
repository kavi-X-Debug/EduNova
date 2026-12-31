import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

/** Runs the migration on a real Postgres engine, then tries to break its rules through the same roles the API uses. */
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [KASUN, NETHMI, TEACHER, OTHER_TEACHER, ADMIN] = [1, 2, 3, 4, 5].map(id);
const [CLASS_A, CLASS_B] = [11, 12].map(id);
const DOC = id(21);
let db: PGlite;

/** Runs SQL as an API caller. `null` is a signed-out visitor. Rolls back, unless `keep` is set. */
async function as<T = Record<string, unknown>>(user: string | null, sql: string, keep = false): Promise<T[]> {
  await db.exec('begin');
  try {
    await db.query(`select set_config('request.jwt.claim.sub', $1, true)`, [user ?? '']);
    await db.exec(`set local role ${user ? 'authenticated' : 'anon'}`);
    const { rows } = await db.query<T>(sql);
    await db.exec(keep ? 'commit' : 'rollback');
    return rows;
  } catch (e) {
    await db.exec('rollback');
    throw e;
  }
}
const denied = /permission denied/;

beforeAll(async () => {
  db = new PGlite();
  // The parts of Supabase the migration relies on, including its open-by-default grants.
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant all on functions to anon, authenticated;
  `);
  await db.exec(readFileSync(new URL('../migrations/0001_secure_schema.sql', import.meta.url), 'utf8'));
  await db.exec(`
    insert into auth.users values
      ('${KASUN}', '{"display_name":"Kasun","role":"admin"}'), ('${NETHMI}', '{"display_name":"Nethmi"}'),
      ('${TEACHER}', '{"display_name":"Anura"}'), ('${OTHER_TEACHER}', '{"display_name":"Farah"}'), ('${ADMIN}', '{"display_name":"Mahesh"}');
    update public.profiles set role = 'teacher' where id in ('${TEACHER}', '${OTHER_TEACHER}');
    update public.profiles set role = 'admin' where id = '${ADMIN}';
    insert into public.classes values ('${CLASS_A}', '6A', 6), ('${CLASS_B}', '6B', 6);
    insert into public.class_teachers values ('${CLASS_A}', '${TEACHER}'), ('${CLASS_B}', '${OTHER_TEACHER}');
    insert into public.enrolments values ('${CLASS_A}', '${KASUN}'), ('${CLASS_B}', '${NETHMI}');
    insert into public.concepts values ('m6-frac', 'maths', 6);
    insert into public.path_steps values ('s1', 'm6-frac', 'maths', 1, 'lesson'), ('s2', 'm6-frac', 'maths', 2, 'practice');
    insert into public.questions values ('q1', 'm6-frac', 'p1'), ('q2', 'm6-frac', 'p2');
    insert into private.question_answers values ('q1', '1/2'), ('q2', '4');
    insert into public.revision_items (student_id, concept_id) values ('${KASUN}', 'm6-frac');
    insert into public.mastery values ('${KASUN}', 'm6-frac', 0.5), ('${NETHMI}', 'm6-frac', 0.5);
    insert into public.wellbeing_prompts (student_id, prompt_key) values ('${KASUN}', 'quiet');
    insert into public.curriculum_docs (id, title) values ('${DOC}', 'Maths');
  `);
}, 60_000);

describe('privacy', () => {
  it('every table has row-level security switched on', async () => {
    const { rows } = await db.query(`select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname in ('public', 'private') and relkind = 'r' and not relrowsecurity`);
    expect(rows).toEqual([]);
  });

  it('a signed-out visitor can read no table and call no function', async () => {
    const { rows } = await db.query<{ tablename: string }>(`select tablename from pg_tables where schemaname = 'public'`);
    expect(rows.length).toBeGreaterThan(10);
    for (const { tablename } of rows) await expect(as(null, `select * from public.${tablename}`)).rejects.toThrow(denied);
    await expect(as(null, `select public.record_game('g', 3)`)).rejects.toThrow(denied);
  });

  it('a student sees only their own records', async () => {
    expect(await as(KASUN, 'select id from public.profiles')).toEqual([{ id: KASUN }]);
    expect(await as(KASUN, 'select student_id from public.mastery')).toEqual([{ student_id: KASUN }]);
    expect(await as(KASUN, 'select name from public.classes')).toEqual([{ name: '6A' }]);
  });

  it('a teacher sees only their own class', async () => {
    expect(await as(TEACHER, 'select student_id from public.mastery')).toEqual([{ student_id: KASUN }]);
    expect(await as(OTHER_TEACHER, 'select student_id from public.mastery')).toEqual([{ student_id: NETHMI }]);
  });

  it('wellbeing prompts reach the own teacher only: not the child, other teachers or admins', async () => {
    const q = 'select prompt_key from public.wellbeing_prompts';
    expect(await as(TEACHER, q)).toHaveLength(1);
    for (const u of [KASUN, OTHER_TEACHER, ADMIN]) expect(await as(u, q)).toEqual([]);
  });

  it('nobody can read the answer key', async () => {
    for (const u of [KASUN, TEACHER, ADMIN]) await expect(as(u, 'select * from private.question_answers')).rejects.toThrow(denied);
  });
});

describe('roles', () => {
  it('asking for the admin role at sign-up still gives a student account', async () => {
    expect(await as(KASUN, 'select role from public.profiles')).toEqual([{ role: 'student' }]);
  });

  it('nobody can promote themselves', async () => {
    await expect(as(KASUN, `update public.profiles set role = 'admin'`)).rejects.toThrow(denied);
    await expect(as(KASUN, `select public.set_user_role('${KASUN}', 'admin')`)).rejects.toThrow(/Admins only/);
    await expect(as(TEACHER, `select public.set_user_role('${KASUN}', 'teacher')`)).rejects.toThrow(/Admins only/);
    await expect(as(ADMIN, `select public.set_user_role('${ADMIN}', 'student')`)).rejects.toThrow(/own role/);
  });

  it('people can rename themselves but not others, and bad names are refused', async () => {
    expect(await as(KASUN, `update public.profiles set display_name = 'K' returning id`)).toEqual([{ id: KASUN }]);
    expect(await as(KASUN, `update public.profiles set display_name = 'K' where id = '${NETHMI}' returning id`)).toEqual([]);
    await expect(as(KASUN, `update public.profiles set display_name = repeat('x', 61)`)).rejects.toThrow(/check constraint/);
  });
});

describe('integrity of learning records', () => {
  it('nobody can write a progress table directly, whatever their role', async () => {
    const writes = [
      `insert into public.mastery values ('${KASUN}', 'm6-frac', 1)`,
      `update public.mastery set level = 1`,
      `delete from public.quiz_attempts`,
      `insert into public.reward_ledger values ('${KASUN}', 'x', 500)`,
      `insert into public.path_progress values ('${KASUN}', 's2')`,
      `insert into public.audit_log (action, target, prev_hash, hash) values ('a', 'b', '', '')`,
    ];
    for (const u of [KASUN, TEACHER, ADMIN]) for (const w of writes) await expect(as(u, w)).rejects.toThrow(denied);
  });

  it('internal functions cannot be called to hand out points', async () => {
    await expect(as(KASUN, `select private.award('${KASUN}', 'x', 500)`)).rejects.toThrow(denied);
    await expect(as(KASUN, `select private.audit('fake', 'x')`)).rejects.toThrow(denied);
  });

  it('steps must be done in order, and finishing one twice gives points once', async () => {
    await expect(as(KASUN, `select public.complete_path_step('s2')`)).rejects.toThrow(/locked/);
    await as(KASUN, `select public.complete_path_step('s1')`, true);
    await as(KASUN, `select public.complete_path_step('s1')`, true);
    expect(await as(KASUN, `select sum(xp)::int as xp from public.reward_ledger where event_key like 'step:%'`)).toEqual([{ xp: 10 }]);
  });

  it('the database marks quizzes: a forged "correct" and repeated answers are ignored, and a retry counts once', async () => {
    const attempt = id(31);
    const answers = JSON.stringify([
      { question_id: 'q1', response: 'wrong', correct: true },
      { question_id: 'q1', response: '1/2' },
      { question_id: 'q2', response: ' 4 ' },
      { question_id: 'made-up', response: '1' },
    ]);
    const send = (u: string) => as(u, `select * from public.submit_quiz('${attempt}', '${answers}') order by question_id`, true);
    const marked = [{ question_id: 'q1', correct: false }, { question_id: 'q2', correct: true }];
    expect(await send(KASUN)).toEqual(marked);
    const level = () => as<{ level: string }>(KASUN, 'select level from public.mastery');
    const after = await level();
    expect(Number(after[0].level)).toBeCloseTo(0.5 * 0.7 + 0.5 * 0.3, 3);
    expect(await send(KASUN)).toEqual(marked);
    expect(await level()).toEqual(after);
    await expect(send(NETHMI)).rejects.toThrow(/Not your attempt/);
  });

  it('impossible values are refused', async () => {
    await expect(as(KASUN, `select public.record_review('m6-frac', 9)`)).rejects.toThrow(/0 to 5/);
    await expect(as(KASUN, `select public.record_game('g', 99)`)).rejects.toThrow(/check constraint/);
    await expect(as(KASUN, `select * from public.submit_quiz('${id(32)}', '{}')`)).rejects.toThrow(/between 1 and 50/);
  });

  it('a card reviewed twice in a row moves once', async () => {
    await as(KASUN, `select public.record_review('m6-frac', 5)`, true);
    await as(KASUN, `select public.record_review('m6-frac', 5)`, true);
    expect(await as(KASUN, 'select interval_days from public.revision_items')).toEqual([{ interval_days: 3 }]);
  });

  it('game results are limited per hour', async () => {
    await db.exec(`insert into public.game_plays (student_id, game_id, stars) select '${NETHMI}', 'g', 1 from generate_series(1, 60)`);
    await expect(as(NETHMI, `select public.record_game('g', 1)`)).rejects.toThrow(/Too many games/);
  });

  it('teachers and admins cannot act as a student', async () => {
    for (const u of [TEACHER, ADMIN]) await expect(as(u, `select public.complete_path_step('s1')`)).rejects.toThrow(/student/);
  });
});

describe('audit log', () => {
  it('records admin actions with the real actor, is admin-only, and cannot be changed', async () => {
    await expect(as(TEACHER, `select public.set_curriculum_status('${DOC}', 'published')`)).rejects.toThrow(/Admins only/);
    await as(ADMIN, `select public.set_curriculum_status('${DOC}', 'published')`, true);
    await as(ADMIN, `select public.set_user_role('${NETHMI}', 'student')`, true);
    expect(await as(ADMIN, 'select actor_id, action from public.audit_log order by id')).toEqual([
      { actor_id: ADMIN, action: 'curriculum.published' },
      { actor_id: ADMIN, action: 'user.roleChange:student' },
    ]);
    expect(await as(TEACHER, 'select * from public.audit_log')).toEqual([]);
    // Even the database owner is stopped by the triggers.
    for (const s of [`update public.audit_log set action = 'x'`, 'delete from public.audit_log', 'truncate public.audit_log'])
      await expect(db.exec(s)).rejects.toThrow(/append-only/);
  });

  it('detects an entry edited by someone who switched the protection off', async () => {
    const check = () => as<{ verify_audit_log: number | null }>(ADMIN, 'select public.verify_audit_log()');
    expect(await check()).toEqual([{ verify_audit_log: null }]);
    await db.exec(`alter table public.audit_log disable trigger all; update public.audit_log set action = 'nothing happened' where id = 1;
      alter table public.audit_log enable trigger all;`);
    expect(await check()).toEqual([{ verify_audit_log: 1 }]);
  });
});
