// Runs the server's own code on dataset rows (JSON on stdin), so the training data cannot drift from the real app.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const [root, lessons] = process.argv.slice(2);
const load = (f) => import(pathToFileURL(`${root}/server/${f}`).href);
const [{ buildMessages }, { checkReply }, { loadLessons }, { plan }] = await Promise.all(['prompt.ts', 'replyCheck.ts', 'lessons.ts', 'tutor.ts'].map(load));
const store = loadLessons(root, lessons);
const out = [];
for (const r of JSON.parse(fs.readFileSync(0, 'utf8'))) {
  const entry = store.get(r.conceptId);
  if (!entry) { out.push({ id: r.id, missing: true }); continue; }
  const check = r.check === null ? null : entry.lesson.checks[r.check];
  const { question, history } = r.meta;
  const messages = buildMessages({ entry, question, history, locale: r.locale, intent: r.intent, check });
  const reply = checkReply({ raw: r.messages[2].content, cut: false, locale: r.locale, entry, intent: r.intent, check });
  const p = plan(store, question, history, r.conceptId);
  out.push({
    id: r.id, same: JSON.stringify(messages) === JSON.stringify(r.messages.slice(0, 2)), prompt: messages, ok: reply.ok, reason: reply.ok ? '' : reply.reason,
    intent: p.intent, check: p.check ? entry.lesson.checks.indexOf(p.check) : null,
  });
}
process.stdout.write(JSON.stringify(out));
