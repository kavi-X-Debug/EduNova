import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocale } from '@/i18n';
import { TutorApiError, studentService } from '@/services';
import { useSessionStore } from '@/store';
import type { TutorMessage } from '@/types';
import { turnsOf, withoutLastQuestion } from './chatHistory';

/** Upper bound on one question, so input is never unbounded. */
export const MAX_QUESTION_LENGTH = 500;

export interface ChatProblem {
  /** The question that got no answer, for "Try again". */
  text: string;
  /** break = too many questions for now; failed = anything else. */
  kind: 'break' | 'failed';
  /** The lesson the question was about, if it was asked from a button. */
  conceptId?: string;
}
export interface AskOptions {
  retry?: boolean;
  /** The lesson this question is about, e.g. after pressing "Give me an example". */
  conceptId?: string;
}
export interface TutorChatState {
  messages: TutorMessage[];
  pending: boolean;
  problem: ChatProblem | null;
  /** Resolves to Nova's answer, or null when there was none. */
  ask: (text: string, options?: AskOptions) => Promise<TutorMessage | null>;
  /** "Not what I said": takes the last question (and any answer to it) out of the chat and stops waiting for it. */
  takeBack: () => void;
}

/** One conversation with Nova. `opening` is something Nova said first, e.g. the question of a check in a lesson. */
export function useTutorChat({ conceptId, opening }: { conceptId?: string; opening?: string } = {}): TutorChatState {
  const { locale } = useLocale();
  const userId = useSessionStore((s) => s.user?.id) ?? '';
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<ChatProblem | null>(null);
  const requestRef = useRef(0);
  // An answer that arrives after the child has left is dropped.
  useEffect(() => {
    const ref = requestRef;
    return () => void ref.current++;
  }, []);

  const ask = useCallback(
    async (raw: string, { retry = false, conceptId: about }: AskOptions = {}) => {
      const text = raw.trim().slice(0, MAX_QUESTION_LENGTH);
      if (!text || pending) return null;
      const requestId = ++requestRef.current;
      // On a retry the question is already the last message; it must not also be sent as history.
      const history = turnsOf(retry ? messages.slice(0, -1) : messages, opening);
      setProblem(null);
      setPending(true);
      if (!retry) setMessages((prev) => [...prev, { id: `q-${Date.now()}`, from: 'student', text, sources: [], locale }]);
      try {
        const reply = await studentService.askTutor(userId, text, locale, { conceptId: conceptId ?? about, history });
        if (requestId !== requestRef.current) return null;
        setMessages((prev) => [...prev, reply]);
        return reply;
      } catch (e) {
        if (requestId === requestRef.current) setProblem({ text, kind: e instanceof TutorApiError && e.problem === 'busy' ? 'break' : 'failed', conceptId: about });
        return null;
      } finally {
        if (requestId === requestRef.current) setPending(false);
      }
    },
    [conceptId, locale, messages, opening, pending, userId],
  );

  const takeBack = useCallback(() => {
    requestRef.current++;
    setPending(false);
    setProblem(null);
    setMessages(withoutLastQuestion);
  }, []);

  return { messages, pending, problem, ask, takeBack };
}
