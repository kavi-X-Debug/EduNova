import { BookOpen, Info } from 'lucide-react';
import { useT } from '@/i18n';
import type { TutorMessage } from '@/types';
import { pagesOf } from './pagesOf';

/**
 * "Where this comes from": the book name and pages in simple words, quiet but never hidden.
 * It is ALWAYS shown for a tutor answer; with no sources it says to ask the teacher.
 * A "did you mean" question is not an answer yet, so it has nothing to show.
 */
export function WhereFrom({ message, className }: { message: Pick<TutorMessage, 'id' | 'sources' | 'locale' | 'choices'>; className?: string }) {
  const t = useT();
  const none = message.sources.length === 0;
  if (none && message.choices?.length) return null;
  const headingId = `from-${message.id}`;
  const Icon = none ? Info : BookOpen;
  return (
    <section aria-labelledby={headingId} className={`flex items-start gap-2.5 text-left text-base ${className ?? ''}`}>
      <Icon aria-hidden className={`mt-0.5 h-5 w-5 shrink-0 ${none ? 'text-warning-700' : 'text-success-700'}`} />
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <h3 id={headingId} className="font-semibold text-ink-soft">
          {t('kidsplay.ask.from.title')}
        </h3>
        {none ? (
          <p className="font-semibold text-ink">{t('kidsplay.ask.from.none')}</p>
        ) : (
          <ul>
            {message.sources.map((s, i) => {
              const pages = pagesOf(s.ref);
              return (
                <li key={`${s.ref}-${i}`} className="text-ink">
                  <span lang={message.locale} className="font-semibold">{s.title}</span>
                  {pages && <span className="block text-ink-soft">{t('kidsplay.ask.from.pages', { pages })}</span>}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
