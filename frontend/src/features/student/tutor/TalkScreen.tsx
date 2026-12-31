import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Keyboard, Mic, PencilLine, Send, Square, X } from 'lucide-react';
import { BigActionButton, Button, Textarea, cn } from '@/components/ui';
import { focusRing } from '@/components/ui/cn';
import { useT } from '@/i18n';
import { useFocusTrap } from '@/lib/a11y';
import type { Listen } from '@/lib/listen';
import { AskProblem } from './AskProblem';
import { Choices, OpenLesson } from './AnswerActions';
import { listenText } from './listenText';
import { NovaHill } from './NovaHill';
import { novaStateOf } from './novaState';
import { NoVoiceNote, VoiceSwitch } from './NovaVoiceControls';
import { STATE_TINT } from './tints';
import type { NovaVoice } from './useNovaVoice';
import { MAX_QUESTION_LENGTH, type AskOptions, type TutorChatState } from './useTutorChat';
import { WhereFrom } from './WhereFrom';

/**
 * Talking with Nova, on the whole screen. One big round button always does the thing whose turn it is: speak, "I am
 * done", or stop Nova. The microphone opens only when that button is pressed. What was heard is shown as it is spoken,
 * and "Not what I said" lets the child put it right, before or after it was sent.
 */
export function TalkScreen({
  chat,
  listen,
  voice,
  onAsk,
  onClose,
}: {
  chat: TutorChatState;
  listen: Listen;
  voice: NovaVoice;
  onAsk: (text: string, options?: AskOptions) => void;
  /** `words`: what the child wants to go on typing. */
  onClose: (words?: string) => void;
}) {
  const t = useT();
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [fix, setFix] = useState<string | null>(null);
  const [here] = useState(chat.messages.length); // messages from before this talk are not shown
  const { noticeOpen } = listen;

  // The page behind cannot be reached meanwhile. The notice is its own dialog and looks after itself.
  useEffect(() => {
    if (noticeOpen) return;
    const root = document.getElementById('root');
    const scroll = document.body.style.overflow;
    root?.setAttribute('inert', '');
    document.body.style.overflow = 'hidden';
    return () => {
      root?.removeAttribute('inert');
      document.body.style.overflow = scroll;
    };
  }, [noticeOpen]);
  useFocusTrap(panelRef, !noticeOpen, { onEscape: () => onClose(), initialFocus: mainRef });

  const said = chat.messages.slice(here);
  const question = said.filter((m) => m.from === 'student').at(-1);
  const reply = said.at(-1)?.from === 'tutor' ? said.at(-1) : undefined;
  const listening = listen.state === 'listening';
  const thinking = chat.pending;
  const { speaking } = voice;
  const problem = listenText(listen.state);
  const state = novaStateOf({ listening, thinking, speaking, feeling: reply?.feeling, resting: chat.problem !== null });
  const words = listening ? listen.interim : question?.text;

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 }); // each turn starts at Nova
  }, [listening, reply?.id]);

  const status = thinking
    ? t('kidsplay.ask.thinking')
    : fix !== null && !listening
      ? t('novaui.talk.fix.label')
      : problem
        ? t(problem)
        : t(speaking ? 'nova.talk.speaking' : 'nova.talk.yourTurn');

  const notMine = () => {
    voice.stop();
    if (listening) listen.abort();
    else chat.takeBack();
    setFix(words ?? '');
  };
  const sendFix = (e: FormEvent) => {
    e.preventDefault();
    const text = fix?.trim();
    if (!text) return;
    setFix(null);
    onAsk(text);
    mainRef.current?.focus();
  };
  const main = listening
    ? { label: t('nova.listen.done'), Icon: Square, press: listen.stop }
    : speaking
      ? { label: t('nova.talk.stop'), Icon: Square, press: voice.stop }
      : {
          label: t('nova.talk.press'),
          Icon: Mic,
          press: () => {
            setFix(null);
            listen.start();
          },
        };
  const side = cn('flex min-h-[64px] w-full min-w-0 flex-col items-center justify-start gap-1 rounded-lg px-1 py-2 text-center text-base font-bold leading-tight text-brand-700 transition duration-fast ease-standard hover:bg-brand-50 [overflow-wrap:anywhere]', focusRing);

  return createPortal(
    <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="fixed inset-0 z-50 flex flex-col bg-surface-muted text-ink outline-none motion-ok:animate-fade-in">
      <header className="flex flex-wrap items-center gap-x-2 px-4 pt-3 md:px-8 md:pt-5">
        <h2 id={titleId} className="sr-only text-xl font-bold text-ink md:not-sr-only md:me-auto">{t('nova.talk.title')}</h2>
        <VoiceSwitch voice={voice} />
        <Button variant="secondary" size="lg" onClick={() => onClose()} leftIcon={<X aria-hidden className="h-5 w-5" />} className="ms-auto !rounded-full md:ms-0">
          {t('novaui.talk.finish')}
        </Button>
      </header>

      <div ref={bodyRef} className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-4 md:px-8">
        <div className="mx-auto flex min-h-full max-w-2xl flex-col">
          <NovaHill state={state} tint={STATE_TINT[state]} size={reply || fix !== null ? 'lg' : 'xl'} className="flex-1" bodyClassName="flex flex-col items-center gap-4 text-center">
            <p role="status" className="text-2xl font-bold text-ink">{status}</p>

            {fix !== null && !listening ? (
              <form onSubmit={sendFix} className="flex w-full flex-col gap-3 text-left">
                <Textarea
                  autoFocus
                  onFocus={(e) => e.target.setSelectionRange(e.target.value.length, e.target.value.length)}
                  label={t('novaui.talk.fix.label')}
                  value={fix}
                  maxLength={MAX_QUESTION_LENGTH}
                  rows={2}
                  className="min-h-[72px] !rounded-xl text-lg"
                  wrapperClassName="[&>label]:sr-only"
                  onChange={(e) => setFix(e.target.value)}
                />
                <BigActionButton type="submit" icon={<Send />} disabled={!fix.trim()}>{t('novaui.talk.fix.send')}</BigActionButton>
              </form>
            ) : (
              words && (
                <p className="max-w-full rounded-xl bg-brand-600 px-4 py-3 text-lg font-semibold text-surface [overflow-wrap:anywhere] md:text-xl">
                  <span className="sr-only">{t('novaui.talk.heard')}: </span>
                  {words}
                </p>
              )
            )}

            {/* What Nova says, in words as well. A screen reader reads it only when Nova does not. */}
            <div aria-live={voice.active ? 'off' : 'polite'} className="flex w-full flex-col items-start gap-4 text-left empty:hidden">
              {reply && !listening && (
                <>
                  <p lang={reply.locale} className="w-full whitespace-pre-wrap text-xl text-ink [overflow-wrap:anywhere] md:text-2xl md:leading-relaxed">{reply.text}</p>
                  <Choices message={reply} onAsk={onAsk} />
                  <WhereFrom message={reply} />
                  <OpenLesson message={reply} />
                </>
              )}
            </div>
            {chat.problem && (
              <div className="w-full text-left">
                <AskProblem problem={chat.problem} onRetry={() => onAsk(chat.problem?.text ?? '', { retry: true, conceptId: chat.problem?.conceptId })} />
              </div>
            )}
            <NoVoiceNote voice={voice} />
          </NovaHill>
        </div>
      </div>

      <footer className="bg-surface px-3 pb-3 pt-3 shadow-ui-dock md:pb-6">
        {/* Three fixed places, so no button moves under a finger. */}
        <div className="mx-auto grid max-w-2xl grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2">
          <div className="pt-3">
            {words && fix === null && reply?.feeling !== 'care' && (
              <button type="button" onClick={notMine} className={side}>
                <PencilLine aria-hidden className="h-6 w-6" />
                {t('novaui.talk.notMine')}
              </button>
            )}
          </div>
          <div className="flex w-32 flex-col items-center gap-2">
            <button
              ref={mainRef}
              type="button"
              aria-disabled={thinking || undefined}
              aria-label={main.label}
              onClick={() => !thinking && main.press()}
              className={cn(
                'inline-flex h-20 w-20 items-center justify-center rounded-full text-surface shadow-raised transition duration-base ease-standard motion-ok:active:scale-95 md:h-24 md:w-24',
                listening || speaking ? 'bg-danger-700' : 'bg-brand-600 hover:bg-brand-700',
                thinking && 'cursor-not-allowed opacity-50',
                focusRing,
              )}
            >
              <main.Icon aria-hidden className={cn('h-10 w-10', main.Icon === Square && '!h-8 !w-8 fill-current')} />
            </button>
            <span aria-hidden className="min-h-10 text-center text-base font-bold leading-tight text-ink [overflow-wrap:anywhere]">{main.label}</span>
          </div>
          <div className="pt-3">
            <button type="button" onClick={() => onClose(listening ? listen.interim : (fix ?? ''))} className={side}>
              <Keyboard aria-hidden className="h-6 w-6" />
              {t('nova.talk.type')}
            </button>
          </div>
        </div>
      </footer>
    </div>,
    document.body,
  );
}
