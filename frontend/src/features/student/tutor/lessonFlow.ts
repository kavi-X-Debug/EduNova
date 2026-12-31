import type { SpokenLesson } from '@/services';

/** One screen of a spoken lesson. `say` is what Nova reads aloud and also what is written on the screen. */
export type LessonStep =
  | { kind: 'goal' | 'example' | 'mistake'; say: string }
  | { kind: 'part'; say: string; show?: string }
  | { kind: 'check'; say: string; answer: string; hint: string };

/** Goal, the parts one at a time, the example, the common mistake, then the checks. */
export function lessonSteps(lesson: SpokenLesson): LessonStep[] {
  return [
    { kind: 'goal', say: lesson.goal },
    ...lesson.parts.map((p): LessonStep => ({ kind: 'part', ...p })),
    { kind: 'example', say: lesson.example },
    { kind: 'mistake', say: lesson.mistake },
    ...lesson.checks.map((c): LessonStep => ({ kind: 'check', say: c.question, answer: c.answer, hint: c.hint })),
  ];
}

/** Help on a check comes in this order, one press at a time: nothing yet, the hint, the model answer. */
export type Help = 'none' | 'hint' | 'answer';
export const moreHelp = (help: Help): Help => (help === 'none' ? 'hint' : 'answer');

/** How big the words to look at can be: a sum fills the screen, a sentence must still fit on a phone. */
export const showSize = (show: string): 'word' | 'line' | 'long' => {
  const longest = Math.max(...show.split(/\s+/).map((w) => w.length));
  return show.length <= 12 ? 'word' : show.length <= 36 && longest <= 14 ? 'line' : 'long';
};
