import type { NovaState } from '@/components/ui';
import type { TutorMessage } from '@/types';

type Feeling = NonNullable<TutorMessage['feeling']>;

const AFTER: Record<Feeling, NovaState> = { hello: 'wave', explain: 'idle', hint: 'thinking', cheer: 'cheer', almost: 'almost', puzzled: 'puzzled', care: 'care' };

export interface NovaMoment {
  /** The microphone is open. */
  listening?: boolean;
  /** Waiting for an answer. */
  thinking?: boolean;
  /** The voice is on. */
  speaking?: boolean;
  /** How the last reply felt. Missing means 'explain'. */
  feeling?: Feeling;
  /** No answer came: a break or an error. */
  resting?: boolean;
}

/** What Nova is doing right now. One rule for the chat, the talk screen and the lessons. */
export function novaStateOf({ listening, thinking, speaking, feeling = 'explain', resting }: NovaMoment): NovaState {
  if (listening) return 'listening';
  if (thinking) return 'thinking';
  if (feeling === 'care') return 'care'; // calm and kind, also while speaking
  if (speaking) return 'speaking';
  return resting ? 'sleepy' : AFTER[feeling];
}
