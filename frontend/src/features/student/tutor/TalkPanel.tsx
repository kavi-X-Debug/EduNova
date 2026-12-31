import { useEffect, useRef } from 'react';
import { Keyboard, Mic, Square } from 'lucide-react';
import { Button, cn } from '@/components/ui';
import { useT } from '@/i18n';
import type { Listen } from '@/lib/listen';
import { listenText } from './listenText';
import { TalkingNova, VoiceSwitch } from './NovaVoiceControls';
import type { NovaVoice } from './useNovaVoice';

/**
 * Hands-free talking: one big microphone button. What is heard is asked straight away, Nova answers aloud, and the
 * child presses again to answer back. The microphone opens only on a press, and that press silences Nova first.
 */
export function TalkPanel({ listen, voice, thinking, onType }: { listen: Listen; voice: NovaVoice; thinking: boolean; onType: () => void }) {
  const t = useT();
  const micRef = useRef<HTMLButtonElement>(null);
  useEffect(() => micRef.current?.focus({ preventScroll: true }), []); // the button that opened this panel is gone
  const listening = listen.state === 'listening';
  const problem = listenText(listen.state);
  const status = thinking ? t('kidsplay.ask.thinking') : problem ? t(problem) : t(voice.speaking ? 'nova.talk.speaking' : 'nova.talk.yourTurn');
  return (
    <section
      aria-label={t('nova.talk.title')}
      className="sticky bottom-[4.5rem] z-20 flex flex-col items-center gap-3 rounded-xl border-2 border-brand-100 bg-surface p-3 shadow-raised md:bottom-0 md:p-5"
    >
      <div className="flex w-full items-center gap-4 md:justify-center">
        <TalkingNova speaking={voice.speaking} mood={thinking ? 'thinking' : 'happy'} size="sm" />
        <div role="status" className="min-w-0 text-lg text-ink">
          <p className="font-bold">{status}</p>
          {listening && listen.interim && <p className="text-ink-soft">{listen.interim}</p>}
        </div>
      </div>
      <button
        ref={micRef}
        type="button"
        disabled={thinking}
        onClick={listening ? listen.stop : listen.start}
        className={cn(
          'inline-flex min-h-[72px] min-w-[13rem] max-w-[calc(100%-4.5rem)] items-center justify-center gap-3 rounded-full px-7 py-3 text-xl font-bold text-surface shadow-raised outline-none transition duration-fast ease-standard focus-visible:shadow-focus motion-ok:active:scale-[0.98] motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50 md:min-h-[88px]',
          listening ? 'bg-danger-700' : 'bg-brand-600 hover:bg-brand-700',
        )}
      >
        {listening ? <Square aria-hidden className="h-7 w-7 shrink-0 fill-current" /> : <Mic aria-hidden className="h-9 w-9 shrink-0" />}
        {t(listening ? 'nova.listen.done' : 'nova.talk.press')}
      </button>
      <div className="flex w-full flex-wrap items-center gap-x-2 pe-16 md:justify-center md:pe-0">
        {voice.speaking && (
          <Button variant="ghost" size="lg" onClick={voice.stop} leftIcon={<Square aria-hidden className="h-4 w-4 fill-current" />}>
            {t('nova.talk.stop')}
          </Button>
        )}
        <Button variant="ghost" size="lg" onClick={onType} leftIcon={<Keyboard aria-hidden className="h-5 w-5" />}>
          {t('nova.talk.type')}
        </Button>
        <VoiceSwitch voice={voice} />
      </div>
    </section>
  );
}
