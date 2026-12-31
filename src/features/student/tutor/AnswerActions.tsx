import { ArrowRight, Presentation } from 'lucide-react';
import { ButtonLink, cn } from '@/components/ui';
import { focusRing } from '@/components/ui/cn';
import { useT } from '@/i18n';
import type { TutorMessage } from '@/types';
import { NEXT_STEPS, hasNextSteps } from './nextSteps';
import type { TutorChatState } from './useTutorChat';

type Ask = (text: string, options?: Parameters<TutorChatState['ask']>[1]) => void;

const big =
  'group/card flex min-h-[56px] w-full items-center gap-3 rounded-xl bg-surface px-4 py-3 text-left text-lg font-bold text-ink shadow-card transition duration-base ease-standard motion-ok:hover:-translate-y-0.5 motion-ok:active:scale-[0.98] disabled:opacity-50';

/** "Did you mean...?": one big button for each lesson Nova thinks the child may have meant. */
export function Choices({ message, onAsk, disabled }: { message: TutorMessage; onAsk: Ask; disabled?: boolean }) {
  const t = useT();
  if (!message.choices?.length) return null;
  const id = `choices-${message.id}`;
  return (
    <section aria-labelledby={id} className="w-full text-left">
      <h3 id={id} className="mb-2 text-lg font-bold text-ink">{t('novaui.choices.title')}</h3>
      <ul className="flex flex-col gap-2">
        {message.choices.map((c) => (
          <li key={c.conceptId}>
            <button type="button" disabled={disabled} onClick={() => onAsk(c.title, { conceptId: c.conceptId })} className={cn(big, focusRing)}>
              <span lang={message.locale} className="min-w-0 flex-1 [overflow-wrap:anywhere]">{c.title}</span>
              <ArrowRight aria-hidden className="h-6 w-6 shrink-0 text-brand-700" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Three small things to do with the answer. */
export function NextSteps({ message, onAsk, disabled }: { message: TutorMessage; onAsk: Ask; disabled?: boolean }) {
  const t = useT();
  if (!hasNextSteps(message)) return null;
  return (
    <ul aria-label={t('novaui.next.title')} className="flex flex-wrap gap-2">
      {NEXT_STEPS.map(({ key, icon: Icon }) => (
        <li key={key} className="max-w-full">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onAsk(t(key), { conceptId: message.conceptId })}
            className={cn('inline-flex min-h-[48px] max-w-full items-center gap-2 rounded-full bg-brand-500/15 px-4 py-2 text-left text-base font-bold text-ink transition duration-fast ease-standard hover:bg-brand-500/25 motion-ok:active:scale-[0.98] disabled:opacity-50', focusRing)}
          >
            <Icon aria-hidden className="h-5 w-5 shrink-0 text-brand-700" />
            <span className="min-w-0 [overflow-wrap:anywhere]">{t(key)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** To the whole lesson an answer came from. */
export function OpenLesson({ message, className }: { message: TutorMessage; className?: string }) {
  const t = useT();
  if (!message.conceptId || message.offline || message.feeling === 'care' || message.feeling === 'puzzled') return null;
  return (
    <ButtonLink to={`/student/tutor/lesson/${message.conceptId}`} variant="ghost" size="lg" leftIcon={<Presentation className="h-5 w-5" />} className={cn('-ms-3 !px-3 text-left', className)}>
      {t('novaui.openLesson')}
    </ButtonLink>
  );
}
