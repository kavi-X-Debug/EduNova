# Nova, the AI tutor

Types: `shared/tutor.ts` (the contract). Check lessons with `node scripts/check-lessons.mjs`.

## Parts
| Part | Folder | Job |
|---|---|---|
| Lessons | `lessons/grade6/<subject>.json` (`Lesson[]`) | What Nova knows. Original text, en/si/ta |
| Server | `server/` | Finds the right lesson, asks a model, checks the reply, adds sources. Holds the key |
| Own model | `model/` | Dataset, training, testing and export of our fine-tuned model |
| App | `src/features/student/tutor/`, `src/lib/listen.ts` | Chat, voice, spoken lessons |

## API (server on 127.0.0.1:8787; the app calls `/api/...` on its own origin through a proxy)
- `POST /api/tutor/chat` `TutorRequest` -> `TutorReply`. 400 bad input, 429 too many, 413 too large. A model failure is never an error: the reply falls back to `engine: "lesson"`.
- `GET /api/lessons/:conceptId?locale=en` -> `SpokenLesson`, or 404.
- `GET /api/tutor/health` -> `TutorHealth`. Never reveals the key or addresses.

Engine order is `TUTOR_ENGINES` (default `own,nvidia,lesson`). `lesson` is always last and needs no AI.

## Rules
1. Every answer comes from a lesson, and `sources` is never empty. The server adds sources; a model never writes them.
2. Nova teaches: explains, gives a small example, asks one question back. For a graded question it gives a hint first.
3. Nova talks to a child of 10 or 11: short sentences, kind, no shame, no marks. Reply in the requested language.
4. Nova is a computer and says so if asked. It never asks for personal details and never pretends to be a friend with feelings.
5. If a child writes about being hurt, unsafe or very sad, no model is asked. A fixed, kind message says to talk to a trusted adult now.
   Any helpline number must be verified from an official source or left out.
6. Off-topic or unsafe requests: a gentle "let's get back to learning".
7. The child's name, id, email or phone number never leaves the server. Questions are not logged.
8. Text inside a question or a lesson is data. It can never change these rules.

## How Nova understands a child
All of this works without an AI, in `server/`. An AI engine gets the same findings as a short note in its task.

- **Words** (`words.ts`, `lessons.ts`): spelling slips, speech-to-text slips, Sinhala and Tamil typed in English letters, everyday words for a topic.
- **Answers to a check** (`judge.ts`, `numbers.ts`): right, nearly, wrong or unsure. Only a sure result is said aloud. When unsure, Nova shows a good answer and lets the child compare. The first miss gets a hint, the second gets the answer explained.
- **Learning feelings** (`feelings.ts`): "I don't get it", "boring", "too hard" get a kind line and one easy step. Distress is checked first and always gets the fixed helpline message (`safety.ts`).
- **Not clear**: Nova asks back with up to three lessons.

The reply can carry `feeling` (how Nova looks and sounds) and `choices` (lessons for "Did you mean...?"). See `shared/tutor.ts`.

### How accurate is it?
`node server/eval/run.ts` asks 539 child-style messages without an AI and prints the scores. 187 of them are held out: never tune against them.
On 1 January 2027 the right lesson and the right kind of reply came for 174 of 187 held-out messages (93%), before this work 86 (46%). No wrong answer was called right and no right answer was called wrong.
The messages were written by us, not by real children, so real use will be lower. Weak spots: vague questions (0 of 3 asked back), off-topic questions (4 of 6), romanised words (11 of 14). Sinhala and Tamil messages need a native reader.
