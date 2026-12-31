import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/components/ui';
import { focusRing } from '@/components/ui/cn';
import { useT, type TKey } from '@/i18n';
import { useAsync } from '@/lib';
import { studentService } from '@/services';
import { SubjectIcon } from '../learnKit/SubjectIcon';
import { currentTopics } from './topics';

/** "Nova can teach you": the child's current topics, each opening a spoken lesson. Shows nothing until they are known. */
export function TopicsToTeach({ userId }: { userId: string }) {
  const t = useT();
  const { data } = useAsync(async () => {
    const [steps, concepts] = await Promise.all([studentService.getLearningPath(userId), studentService.listConcepts()]);
    return currentTopics(steps).flatMap((id) => concepts.find((c) => c.id === id) ?? []);
  }, [userId]);
  if (!data?.length) return null;
  return (
    <section aria-labelledby="nova-teach-title">
      <h2 id="nova-teach-title" className="mb-2 text-xl font-bold text-ink">
        {t('nova.teach.title')}
      </h2>
      <ul className="-mx-2 grid min-[1100px]:grid-cols-2">
        {data.map((c) => (
          <li key={c.id}>
            <Link to={`/student/tutor/lesson/${c.id}`} className={cn('group flex min-h-[72px] items-center gap-4 rounded-xl px-2 py-3 transition duration-base ease-standard hover:bg-surface', focusRing)}>
              <SubjectIcon subject={c.subject} size="md" />
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <span className="block text-lg font-bold text-ink">{t(c.titleKey as TKey)}</span>
                <span className="block text-base text-ink-soft">{t(`subject.${c.subject}` as TKey)}</span>
              </span>
              <ChevronRight aria-hidden className="h-6 w-6 shrink-0 text-ink-faint transition-transform duration-base ease-standard motion-ok:group-hover:translate-x-1" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
