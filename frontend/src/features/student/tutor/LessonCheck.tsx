import { useEffect, useRef, useState, type FormEvent } from 'react';
import { KeyRound, Lightbulb } from 'lucide-react';
import { Button } from '@/components/ui';
import { useLocale } from '@/i18n';
import { announce } from '@/lib/a11y';
import { useListen } from '@/lib/listen';
import { AskBox } from './AskBox';
import { AskProblem } from './AskProblem';
import { NovaBubble, StudentBubble, ThinkingBubble } from './ChatBubbles';
import { moreHelp, type Help, type LessonStep } from './lessonFlow';
import { DictateStatus, MicNotice } from './Microphone';
import { novaStateOf } from './novaState';
import { TINT } from './tints';
import type { NovaVoice } from './useNovaVoice';
import { MAX_QUESTION_LENGTH, useTutorChat } from './useTutorChat';

/**
 * A quick check inside a lesson. The child answers in their own words, by typing or speaking, and Nova replies and
 * reacts. The hint comes first (by itself after an almost right answer) and the model answer only when asked for.
 * No marks, and the child can always go on.
 */
export function LessonCheck({
  step,
  conceptId,
  voice,
  hidden,
  onStart,
  onDone,
}: {
  step: Extract<LessonStep, { kind: 'check' }>;
  conceptId: string;
  voice: NovaVoice;
  /** The child is asking something else meanwhile: say nothing. */
  hidden: boolean;
  /** The first answer was sent: from now on Nova stands by its replies. */
  onStart: () => void;
  /** Answered, or the answer was looked up: going on is now the main thing to do. */
  onDone: () => void;
}) {
  const { t, locale } = useLocale();
  const chat = useTutorChat({ conceptId, opening: step.say });
  const [draft, setDraft] = useState('');
  const [heardIntoBox, setHeardIntoBox] = useState(false);
  const [help, setHelp] = useState<Help>('none');
  const listen = useListen(locale, (heard) => {
    setDraft((d) => `${d} ${heard}`.trim().slice(0, MAX_QUESTION_LENGTH));
    setHeardIntoBox(true);
  });
  const listening = listen.state === 'listening';

  const now = useRef({ voice, hidden });
  const replyRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    now.current = { voice, hidden };
  });
  useEffect(() => {
    if (chat.messages.length) replyRef.current?.lastElementChild?.scrollIntoView({ block: 'nearest' });
  }, [chat.messages.length, chat.pending]);

  const showHelp = (next: Help) => {
    setHelp(next);
    if (next === 'answer') onDone();
    if (voice.active) voice.speak(next === 'hint' ? step.hint : step.answer);
    else announce(`${t(next === 'hint' ? 'nova.check.hint' : 'nova.check.answer')}. ${next === 'hint' ? step.hint : step.answer}`);
  };

  async function send(text: string, retry = false) {
    voice.stop();
    onStart();
    const reply = await chat.ask(text, { retry });
    if (!reply) return;
    onDone();
    // Almost right: the hint helps to get there. Without the server nobody can look at the answer, so give it to compare with.
    if ((reply.offline || reply.feeling === 'almost') && help === 'none') {
      setHelp('hint');
      announce(`${t('nova.check.hint')}. ${step.hint}`);
    }
    const live = now.current;
    if (!reply.offline && reply.locale === locale && live.voice.active && !live.hidden) live.voice.speak(reply.text);
  }
  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!draft.trim() || chat.pending) return;
    listen.abort();
    const text = draft;
    setDraft('');
    setHeardIntoBox(false);
    void send(text);
  }

  const last = chat.messages.at(-1);
  return (
    <div className="flex flex-col gap-5">
      <div role="log" aria-live={voice.active ? 'off' : 'polite'} aria-relevant="additions" aria-label={t('kidsplay.ask.log')} aria-busy={chat.pending} className="empty:hidden">
        {(chat.messages.length > 0 || chat.pending) && (
          <ul ref={replyRef} className="flex flex-col gap-5 [&>li]:scroll-mb-44">
            {chat.messages.map((m) =>
              m.from === 'student' ? (
                <StudentBubble key={m.id} message={m} answer />
              ) : m.offline ? (
                <li key={m.id} className="text-lg font-semibold text-ink">
                  {t('nova.check.cannot')}
                </li>
              ) : (
                <NovaBubble key={m.id} message={m} live={m === last ? novaStateOf({ speaking: voice.speaking, feeling: m.feeling }) : undefined} />
              ),
            )}
            {chat.pending && <ThinkingBubble />}
          </ul>
        )}
      </div>
      {chat.problem && <AskProblem problem={chat.problem} onRetry={() => void send(chat.problem?.text ?? '', true)} />}

      {help !== 'none' && (
        <div className={`rounded-xl p-4 motion-ok:animate-fx-pop-in ${TINT.sun}`}>
          <h3 className="flex items-center gap-2 text-lg font-bold text-ink">
            <Lightbulb aria-hidden className="h-6 w-6 shrink-0 text-accent-600" />
            {t('nova.check.hint')}
          </h3>
          <p className="mt-1 text-lg text-ink [overflow-wrap:anywhere]">{step.hint}</p>
        </div>
      )}
      {help === 'answer' && (
        <div className={`rounded-xl p-4 motion-ok:animate-fx-pop-in ${TINT.leaf}`}>
          <h3 className="flex items-center gap-2 text-lg font-bold text-ink">
            <KeyRound aria-hidden className="h-6 w-6 shrink-0 text-success-700" />
            {t('nova.check.answer')}
          </h3>
          <p className="mt-1 text-lg text-ink [overflow-wrap:anywhere]">{step.answer}</p>
        </div>
      )}

      <form onSubmit={onSubmit} className="flex flex-col gap-2">
        <AskBox
          value={draft}
          onChange={setDraft}
          label={t('nova.check.label')}
          sendLabel={t('nova.check.send')}
          pending={chat.pending}
          mic={listen.supported ? { label: t(listening ? 'nova.listen.done' : 'nova.listen.speak'), on: listening, press: listening ? listen.stop : listen.start } : undefined}
        />
        <DictateStatus listen={listen} checkWords={heardIntoBox && draft.trim() !== ''} />
      </form>
      {help !== 'answer' && (
        <Button variant="ghost" size="xl" onClick={() => showHelp(moreHelp(help))} leftIcon={<Lightbulb aria-hidden className="h-6 w-6" />} className="self-start !px-3 text-left">
          {t(help === 'none' ? 'nova.check.showHint' : 'nova.check.showAnswer')}
        </Button>
      )}
      <MicNotice listen={listen} />
    </div>
  );
}
