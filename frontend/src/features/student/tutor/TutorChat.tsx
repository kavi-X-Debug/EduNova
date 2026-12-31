import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn, type NovaState } from '@/components/ui';
import { useLocale } from '@/i18n';
import { announce } from '@/lib/a11y';
import { useListen } from '@/lib/listen';
import { Choices, NextSteps, OpenLesson } from './AnswerActions';
import { AskProblem } from './AskProblem';
import { NovaBubble, StudentBubble, ThinkingBubble } from './ChatBubbles';
import { Composer } from './Composer';
import { MicNotice } from './Microphone';
import { novaStateOf } from './novaState';
import { TalkScreen } from './TalkScreen';
import { MAX_QUESTION_LENGTH, type AskOptions, type TutorChatState } from './useTutorChat';
import { useNovaVoice } from './useNovaVoice';

/**
 * The conversation with Nova, by typing or by voice. `welcome` is shown until the first question.
 * `stage` puts Nova beside the chat where the screen is wide enough; in a narrow one Nova stands by the newest message.
 */
export function TutorChat({
  chat,
  welcome,
  stage,
  inLesson,
}: {
  chat: TutorChatState;
  welcome: (ask: (text: string) => void) => ReactNode;
  stage?: (state: NovaState) => ReactNode;
  /** The child is already in this lesson: no link to it. */
  inLesson?: boolean;
}) {
  const { t, locale } = useLocale();
  const { messages, pending, problem } = chat;
  const [draft, setDraft] = useState('');
  const [talking, setTalking] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const voice = useNovaVoice(locale);
  // How things stand when an answer arrives, which may be some seconds after the question.
  const now = useRef({ talking, voice, locale });
  useEffect(() => {
    now.current = { talking, voice, locale };
  });

  const listen = useListen(locale, (heard) => void ask(heard));

  useEffect(() => {
    if (messages.length === 0) return;
    // An answer is shown from its first line, with the question above it when that is short. Everything else: the end.
    const answer = messages.at(-1)?.from === 'tutor' && !pending && !problem ? listRef.current?.lastElementChild : null;
    const question = answer?.previousElementSibling;
    if (answer) (question && question.clientHeight < 160 ? question : answer).scrollIntoView({ block: 'start' });
    else endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages, pending, problem]);

  async function ask(text: string, options?: AskOptions) {
    voice.stop();
    // The button that asked this goes away with it. Stay in the conversation (not in the box: that would open the keyboard).
    if (logRef.current?.contains(document.activeElement)) logRef.current.focus({ preventScroll: true });
    const reply = await chat.ask(text, options);
    if (!reply) return;
    // Nova speaks by itself only in talk mode, and only with a voice for that very language.
    const live = now.current;
    if (live.talking && live.voice.active && reply.locale === live.locale) live.voice.speak(reply.text);
  }

  const send = () => {
    const text = draft;
    setDraft('');
    void ask(text);
    // The button that was pressed may just have been switched off: keep the focus in the box.
    boxRef.current?.focus({ preventScroll: true });
  };
  const startTalking = () => {
    setTalking(true);
    listen.start();
  };
  const stopTalking = (words?: string) => {
    listen.abort();
    voice.stop();
    setTalking(false);
    if (words === undefined) return;
    if (words) setDraft(words.slice(0, MAX_QUESTION_LENGTH));
    announce(t('nova.talk.typing'));
    window.setTimeout(() => boxRef.current?.focus(), 0);
  };

  const fresh = messages.length === 0 && !pending && !problem;
  const last = messages.at(-1);
  const state = fresh ? 'wave' : novaStateOf({ thinking: pending, speaking: voice.speaking, feeling: last?.feeling, resting: problem !== null });

  const conversation = (
    <div className="flex min-w-0 flex-1 flex-col">
      <div
        ref={logRef}
        role="log"
        tabIndex={-1}
        // While Nova reads the answers aloud, a screen reader must not read them at the same time.
        aria-live={talking && voice.active ? 'off' : 'polite'}
        aria-relevant="additions"
        aria-label={t('kidsplay.ask.log')}
        aria-busy={pending}
        className="flex flex-col gap-6 pb-6 outline-none"
      >
        {fresh ? (
          welcome((text) => void ask(text))
        ) : (
          <ul ref={listRef} className={cn('flex flex-col gap-6 [&>li]:scroll-mt-4', stage && 'pt-14')} /* room for the help button */>
            {messages.map((m) =>
              m.from === 'student' ? (
                <StudentBubble key={m.id} message={m} />
              ) : (
                <NovaBubble key={m.id} message={m} live={m === last ? state : undefined}>
                  {m === last && !pending && (
                    <>
                      <Choices message={m} onAsk={(text, options) => void ask(text, options)} />
                      <NextSteps message={m} onAsk={(text, options) => void ask(text, options)} />
                      {!inLesson && <OpenLesson message={m} />}
                    </>
                  )}
                </NovaBubble>
              ),
            )}
            {pending && <ThinkingBubble />}
          </ul>
        )}
        {problem && <AskProblem problem={problem} onRetry={() => void ask(problem.text, { retry: true, conceptId: problem.conceptId })} />}
        <div ref={endRef} className="scroll-mb-56 md:scroll-mb-40" />
      </div>
      <Composer value={draft} onChange={setDraft} onSend={send} onTalk={listen.supported ? startTalking : undefined} pending={pending} boxRef={boxRef} />
      {talking && <TalkScreen chat={chat} listen={listen} voice={voice} onAsk={(text, options) => void ask(text, options)} onClose={stopTalking} />}
      <MicNotice listen={listen} onDecline={() => stopTalking('')} />
    </div>
  );

  if (!stage) return conversation;
  return (
    <div data-beside="true" className="group/chat flex flex-1 gap-10">
      <aside className="hidden w-72 shrink-0 min-[1100px]:block">
        <div className="sticky top-8">{stage(state)}</div>
      </aside>
      {conversation}
    </div>
  );
}
