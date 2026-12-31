import type { TutorTurn } from '@/services';
import type { TutorMessage } from '@/types';

/** Earlier messages as the tutor server wants them. Demo answers are left out: the real Nova never said them. */
export function turnsOf(messages: readonly TutorMessage[], opening?: string): TutorTurn[] {
  const turns = messages.filter((m) => !m.offline).map((m): TutorTurn => ({ from: m.from, text: m.text }));
  return opening ? [{ from: 'tutor', text: opening }, ...turns] : turns;
}

/** The chat as it was before the last question. */
export function withoutLastQuestion(messages: readonly TutorMessage[]): TutorMessage[] {
  const at = messages.map((m) => m.from).lastIndexOf('student');
  return at === -1 ? [...messages] : messages.slice(0, at);
}
