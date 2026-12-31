import { useState, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { Button, NovaLive, SpeakButton, type NovaState } from '@/components/ui';
import { useLocale } from '@/i18n';
import { rewardsService } from '@/services';
import { useSessionStore } from '@/store';
import type { TutorMessage } from '@/types';
import { pagesOf } from './pagesOf';
import { WhereFrom } from './WhereFrom';

/** `answer`: the child is answering a check, not asking. */
export function StudentBubble({ message, answer }: { message: TutorMessage; answer?: boolean }) {
  const { t } = useLocale();
  return (
    <li className="flex justify-end motion-ok:animate-fx-bubble-right">
      <article className="max-w-[88%] rounded-xl rounded-ee-sm bg-brand-600 px-4 py-3 md:max-w-[75%]">
        <h2 className="sr-only">{t(answer ? 'nova.check.label' : 'kidsplay.ask.you')}</h2>
        <p lang={message.locale} className="whitespace-pre-wrap text-lg font-semibold text-surface [overflow-wrap:anywhere]">{message.text}</p>
      </article>
    </li>
  );
}

/** `live`: this is Nova's newest message, so Nova stands next to it. `children` are the things to do with the answer. */
export function NovaBubble({ message, live, children }: { message: TutorMessage; live?: NovaState; children?: ReactNode }) {
  const { t } = useLocale();
  const userId = useSessionStore((s) => s.user?.id) ?? '';
  const [looked, setLooked] = useState(false);
  const markLooked = () => {
    setLooked(true);
    void rewardsService.recordEvent(userId, { type: 'sources_checked', messageId: message.id }).catch(() => undefined);
  };
  return (
    <li className="flex flex-col items-start gap-3 motion-ok:animate-fx-bubble-left">
      <article className="flex w-full min-w-0 flex-col items-start gap-3">
        <h2 className="sr-only">{t('kidsplay.ask.nova')}</h2>
        <div className="w-full">
          {live && <LiveNova state={live} />}
          <div className="flex items-start gap-3 rounded-xl bg-surface p-4 shadow-card md:p-5">
            <p lang={message.locale} className="min-w-0 flex-1 whitespace-pre-wrap text-lg text-ink [overflow-wrap:anywhere] md:text-xl md:leading-relaxed">{message.text}</p>
            <SpeakButton text={message.text} locale={message.locale} size="sm" />
          </div>
        </div>
        {message.offline && <p className="px-1 text-base font-semibold text-ink">{t('novaui.offline')}</p>}
        {/* Sources ALWAYS show. No sources: "Ask your teacher to check this." */}
        <div className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1">
          <WhereFrom message={message} className="min-w-[60%] flex-1" />
          {message.sources.some((s) => pagesOf(s.ref)) && (
            <Button variant="ghost" size="lg" disabled={looked} onClick={markLooked} leftIcon={<Check aria-hidden className="h-5 w-5" />} className="-ms-3 !px-3 text-left">
              {t(looked ? 'kidsplay.ask.looked.done' : 'kidsplay.ask.looked')}
            </Button>
          )}
        </div>
      </article>
      {children}
    </li>
  );
}

/** Nova stands on its newest message. In the wide layout Nova stands beside the whole chat, so not here as well. */
const LiveNova = ({ state }: { state: NovaState }) => (
  <div className="pointer-events-none relative z-10 -mb-2 ms-3 flex group-data-[beside=true]/chat:min-[1100px]:hidden">
    <NovaLive state={state} size="md" />
  </div>
);

export function ThinkingBubble() {
  const { t } = useLocale();
  const dot = 'h-2.5 w-2.5 rounded-full bg-brand-500 motion-ok:animate-fx-typing';
  return (
    <li role="status" className="flex flex-col items-start">
      <LiveNova state="thinking" />
      <span className="flex min-w-0 items-center gap-3 rounded-xl bg-surface p-4 text-lg font-semibold text-ink shadow-card">
        <span aria-hidden className="flex gap-1">
          <span className={dot} />
          <span className={`${dot} [animation-delay:180ms]`} />
          <span className={`${dot} [animation-delay:360ms]`} />
        </span>
        {t('kidsplay.ask.thinking')}
      </span>
    </li>
  );
}
