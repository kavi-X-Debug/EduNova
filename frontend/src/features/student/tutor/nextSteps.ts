import { Feather, Lightbulb, MessageCircleQuestionMark, type LucideIcon } from 'lucide-react';
import { tk, type TKey } from '@/i18n';
import type { TutorMessage } from '@/types';

/** These words are sent as the child's own question, so keep each one something the tutor server understands. */
export const NEXT_STEPS: { key: TKey; icon: LucideIcon }[] = [
  { key: tk('novaui.next.example'), icon: Lightbulb },
  { key: tk('novaui.next.quiz'), icon: MessageCircleQuestionMark },
  { key: tk('novaui.next.simple'), icon: Feather },
];

/** Next steps only make sense after an answer from a lesson: not after a hello, a sad message or the demo answer. */
export const hasNextSteps = (m: TutorMessage): boolean =>
  Boolean(m.conceptId) && !m.offline && m.feeling !== 'care' && m.feeling !== 'hello' && m.feeling !== 'puzzled';
