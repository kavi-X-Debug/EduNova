import type { ComponentType } from 'react';
import { Magnet, Pizza, Workflow } from 'lucide-react';
import { HelpBubble, SpeakButton, cn } from '@/components/ui';
import { focusRing } from '@/components/ui/cn';
import { tk, useLocale, type TKey } from '@/i18n';
import { useSessionStore } from '@/store';
import { NovaHill } from './NovaHill';
import { STATE_TINT, TINT, type Tint } from './tints';
import { TopicsToTeach } from './TopicsToTeach';
import { TutorChat } from './TutorChat';
import { useTutorChat } from './useTutorChat';

type IconType = ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
const SUGGESTIONS: { key: TKey; icon: IconType; tint: Tint }[] = [
  { key: tk('student.tutor.suggestion.fractions'), icon: Pizza, tint: 'brand' },
  { key: tk('student.tutor.suggestion.magnets'), icon: Magnet, tint: 'leaf' },
  { key: tk('student.tutor.suggestion.flowcharts'), icon: Workflow, tint: 'sky' },
];

/** Ask Nova: type or talk, or let Nova teach one of today's topics. */
export default function TutorPage() {
  const { t } = useLocale();
  const user = useSessionStore((s) => s.user);
  const firstName = (user?.name ?? '').trim().split(/\s+/)[0] ?? '';
  const chat = useTutorChat();
  const hello = t('kidsplay.ask.hello', { name: firstName });

  const greeting = (
    <div className="flex items-center justify-center gap-3 min-[1100px]:justify-start min-[1100px]:pe-14">
      <p className="min-w-0 text-center text-2xl font-bold text-ink [overflow-wrap:anywhere] md:text-3xl min-[1100px]:text-left min-[1100px]:text-4xl">{hello}</p>
      <SpeakButton text={hello} size="sm" />
    </div>
  );
  const suggestions = (ask: (text: string) => void) => (
    <ul aria-label={t('kidsplay.ask.try')} className="mt-4 flex flex-col gap-2 min-[1100px]:mt-6 min-[1100px]:grid min-[1100px]:grid-cols-3 min-[1100px]:gap-3">
      {SUGGESTIONS.map(({ key, icon: Icon, tint }) => {
        const label = t(key);
        return (
          <li key={key}>
            <button
              type="button"
              onClick={() => ask(label)}
              className={cn(
                'group/card flex h-full min-h-[56px] w-full items-center gap-3 rounded-xl bg-surface p-2 pe-4 text-left shadow-card transition duration-base ease-standard motion-ok:hover:-translate-y-0.5 motion-ok:active:scale-[0.98] min-[1100px]:flex-col min-[1100px]:items-start min-[1100px]:p-4',
                focusRing,
              )}
            >
              <span aria-hidden className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-ink', TINT[tint])}>
                <Icon aria-hidden className="fx-icon h-6 w-6" />
              </span>
              <span className="min-w-0 text-lg font-bold text-ink [overflow-wrap:anywhere]">{label}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );

  const welcome = (ask: (text: string) => void) => (
    <>
      <NovaHill state="wave" tint={STATE_TINT.wave} size="lg" className="min-[1100px]:hidden">
        {greeting}
        {suggestions(ask)}
      </NovaHill>
      <div className="hidden min-[1100px]:block">
        {greeting}
        {suggestions(ask)}
      </div>
      <TopicsToTeach userId={user?.id ?? ''} />
      <p className="text-base text-ink-soft">{t('nova.honest')}</p>
    </>
  );

  return (
    <div className="relative mx-auto -mb-28 flex min-h-[calc(100dvh-9.25rem)] max-w-2xl flex-col md:min-h-[calc(100dvh-5.25rem)] min-[1100px]:max-w-[60rem]">
      <h1 className="sr-only">{t('kidsplay.ask.title')}</h1>
      <HelpBubble textKey="kidsplay.ask.help" align="end" className="!absolute right-0 top-0 z-20" />
      <TutorChat
        chat={chat}
        welcome={welcome}
        stage={(state) => (
          <NovaHill state={state} tint={STATE_TINT[state]} size="xl">
            <p className="text-center text-xl font-bold text-ink">{t('kidsplay.ask.title')}</p>
            <p className="mt-1 text-center text-lg text-ink-soft">{t('kidsplay.ask.subtitle')}</p>
          </NovaHill>
        )}
      />
    </div>
  );
}
