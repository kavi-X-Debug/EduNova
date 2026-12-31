import { BigActionButton, MascotMessage } from '@/components/ui';
import { useT } from '@/i18n';
import type { ChatProblem } from './useTutorChat';

/** No answer: either "let's take a short break" (too many questions) or "Oops", always with a way to try again. */
export function AskProblem({ problem, onRetry }: { problem: ChatProblem; onRetry: () => void }) {
  const t = useT();
  const rest = problem.kind === 'break';
  return (
    <div role="alert" className="flex flex-col gap-3">
      <MascotMessage mood={rest ? 'sleepy' : 'oops'} size="md">
        <span className="block text-xl font-bold">{t(rest ? 'nova.break.title' : 'kidsplay.ask.error.title')}</span>
        <span className="mt-1 block font-normal text-ink-soft">{t(rest ? 'nova.break.body' : 'kidsplay.ask.error.body')}</span>
      </MascotMessage>
      <BigActionButton variant="secondary" onClick={onRetry} className="self-start">
        {t('kidsplay.ask.again')}
      </BigActionButton>
    </div>
  );
}
