// Checks lessons/grade6/<subject>.json. Usage: node scripts/check-lessons.mjs [subject ...]
import fs from 'node:fs';
const all = ['maths', 'science', 'sinhala', 'english', 'ict'];
const LOC = ['en', 'si', 'ta'];
const script = { si: /[\u0D80-\u0DFF]/, ta: /[\u0B80-\u0BFF]/ };
const errors = [];
let count = 0;
for (const subject of process.argv.slice(2).length ? process.argv.slice(2) : all) {
  const file = `lessons/grade6/${subject}.json`;
  if (!fs.existsSync(file)) { errors.push(`${file} is missing`); continue; }
  const want = JSON.parse(fs.readFileSync(`curriculum/grade6/${subject}/path.json`, 'utf8')).concepts.map((c) => c.id);
  const lessons = JSON.parse(fs.readFileSync(file, 'utf8'));
  const have = lessons.map((l) => l.conceptId);
  for (const id of want) if (have.filter((x) => x === id).length !== 1) errors.push(`${subject}: ${id} must appear exactly once`);
  for (const id of have) if (!want.includes(id)) errors.push(`${subject}: unknown concept ${id}`);
  for (const l of lessons) {
    count++;
    const at = `${subject}/${l.conceptId}`;
    const text = (v, name, max) => {
      for (const loc of LOC) {
        const s = v?.[loc];
        if (typeof s !== 'string' || !s.trim()) errors.push(`${at}: ${name}.${loc} is empty`);
        else if (s.length > max) errors.push(`${at}: ${name}.${loc} is ${s.length} characters (max ${max})`);
        else if (script[loc] && !script[loc].test(s)) errors.push(`${at}: ${name}.${loc} is not written in ${loc}`);
        if (/\uFFFD|<[a-z/]/i.test(s ?? '')) errors.push(`${at}: ${name}.${loc} has broken characters or HTML`);
      }
    };
    text(l.goal, 'goal', 250);
    if (!Array.isArray(l.parts) || l.parts.length < 3 || l.parts.length > 6) errors.push(`${at}: needs 3 to 6 parts`);
    l.parts?.forEach((p, i) => { text(p.say, `parts[${i}].say`, 420); if (p.show !== undefined && (typeof p.show !== 'string' || p.show.length > 120)) errors.push(`${at}: parts[${i}].show`); });
    text(l.example, 'example', 700);
    if (!Array.isArray(l.checks) || l.checks.length < 2 || l.checks.length > 3) errors.push(`${at}: needs 2 or 3 checks`);
    l.checks?.forEach((c, i) => { for (const k of ['question', 'answer', 'hint']) text(c[k], `checks[${i}].${k}`, 350); });
    text(l.mistake, 'mistake', 400);
    for (const loc of LOC) {
      const k = l.keywords?.[loc];
      if (!Array.isArray(k) || k.length < 3 || k.length > 15 || k.some((w) => typeof w !== 'string' || !w.trim() || w !== w.toLowerCase())) errors.push(`${at}: keywords.${loc} needs 3 to 15 lower-case entries`);
    }
  }
}
if (errors.length) { console.error(errors.slice(0, 60).join('\n') + `\n${errors.length} problem(s)`); process.exit(1); }
console.log(`lessons ok: ${count}`);
