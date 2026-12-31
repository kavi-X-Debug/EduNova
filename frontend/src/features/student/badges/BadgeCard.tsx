import { ArrowRight, Circle, CircleCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { BadgeImage, cn } from '@/components/ui';
import type { BadgeMetric, BadgeProgress } from '@/types';

/** Where a student goes to work towards a badge, by the counter its criteria uses. */
const EARN_ROUTE: Record<BadgeMetric, string> = {
  lessons_completed: '/student/path',
  practice_completed: '/student/path',
  units_completed: '/student/path',
  terms_completed: '/student/path',
  best_streak_days: '/student/path',
  comebacks: '/student/path',
  strong_quizzes: '/student/exams',
  reviews_completed: '/student/revision',
  revision_recall_streak: '/student/revision',
  tutor_questions: '/student/tutor',
  sources_checked: '/student/tutor',
  quests_completed: '/student/quests',
  games_played: '/student/games',
  game_subjects: '/student/games',
};

/**
 * One badge on the shelf.
 * Earned: bright artwork, its name and one short "you got this because..." sentence.
 * Not yet earned: a soft silhouette with a friendly "How to get it" hint. No dates, no ranks, no shame.
 */
export function BadgeCard({ item }: { item: BadgeProgress }) {
  const { t } = useTranslation();
  const { badge, earned } = item;
  const title = t(badge.titleKey);
  const showPips = !earned && item.target > 1 && item.target <= 7;
  return (
    <li className={cn('flex min-w-0 items-center gap-3 rounded-xl border-2 p-3 sm:gap-4 sm:p-4', earned ? 'border-accent-500 bg-warning-50 shadow-card' : 'border-line bg-surface-muted')}>
      <BadgeImage badgeId={badge.id} rarity={badge.rarity} locked={!earned} size="lg" className={earned ? 'motion-ok:animate-fx-pop-in' : undefined} />
      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        <h3 className={cn('text-lg font-bold', earned ? 'text-ink' : 'text-ink-soft')}>
          {title}
          {!earned && <span className="sr-only"> ({t('rewards.locked.label')})</span>}
        </h3>
        {earned ? (
          <p className="mt-1 text-base text-ink">{t(`kidsplay.badge.${badge.id}.why`)}</p>
        ) : (
          <>
            <p className="mt-1 text-base text-ink-soft">
              <Link
                to={EARN_ROUTE[badge.criteria.metric]}
                className="-my-2 flex min-h-[44px] w-fit items-center gap-1 rounded text-sm font-bold text-brand-700 underline underline-offset-2 hover:text-brand-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
              >
                {t('kidsplay.badges.how')}
                <ArrowRight aria-hidden className="h-4 w-4" />
              </Link>
              {t(`kidsplay.badge.${badge.id}.how`)}
            </p>
            {showPips && (
              <div role="img" aria-label={t('kidsplay.badges.pips', { done: item.progress, total: item.target })} className="mt-2 flex flex-wrap gap-1">
                {Array.from({ length: item.target }, (_, i) =>
                  i < item.progress ? <CircleCheck key={i} aria-hidden className="h-6 w-6 text-success-700" /> : <Circle key={i} aria-hidden className="h-6 w-6 text-ink-faint" />,
                )}
              </div>
            )}
          </>
        )}
      </div>
    </li>
  );
}
