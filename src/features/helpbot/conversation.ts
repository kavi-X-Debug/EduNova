import type { NovaState } from '@/components/ui';
import type { TutorTurn } from '@/services';
import type { TutorMessage } from '@/types';
import type { BotReply } from './engine';

/** How Nova looks with one of the helper's own replies. */
export function stateOfReply(r: BotReply): NovaState {
  if (r.intentId === 'greeting' || r.intentId === 'bye') return 'wave';
  if (r.perform || r.intentId === 'thanks') return 'cheer';
  if (!r.intentId) return 'puzzled';
  return 'idle';
}

const FEELING: Record<NonNullable<TutorMessage['feeling']>, NovaState> = {
  hello: 'wave',
  explain: 'idle',
  hint: 'thinking',
  cheer: 'cheer',
  almost: 'almost',
  puzzled: 'puzzled',
  care: 'care',
};
export const stateOfTutor = (feeling: TutorMessage['feeling']): NovaState => FEELING[feeling ?? 'explain'];

interface Turn {
  from: 'bot' | 'user';
  text: string;
  tutor?: TutorMessage;
}
/**
 * What the tutor may know about the talk so far: its own answers and the questions they belong to. How-to talk is left
 * out, and so is anything about a child in trouble.
 */
export function historyOf(messages: readonly Turn[]): TutorTurn[] {
  const out: TutorTurn[] = [];
  messages.forEach((m, i) => {
    const question = messages[i - 1];
    if (!m.tutor || m.tutor.feeling === 'care') return;
    if (question?.from === 'user') out.push({ from: 'student', text: question.text });
    out.push({ from: 'tutor', text: m.text });
  });
  return out.slice(-8);
}
