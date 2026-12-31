import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ArrowRight, Check, Play, RefreshCw, Rocket } from 'lucide-react';
import { BadgeImage, BigActionButton, Button, ButtonLink, HelpBubble, LoadingState, Mascot, SpeakButton, cn, preloadMascots } from '@/components/ui';
import { SubjectIcon } from '../learnKit/SubjectIcon';
import { NovaHill } from '../tutor/NovaHill';
import { useTranslation } from 'react-i18next';
import { useAsync } from '@/lib';
import { rewardsService, studentService } from '@/services';
import { useSessionStore } from '@/store';
import type { LearningPathStep } from '@/types';
import { countReadyNow } from './revisionDue';
import { resolveTodaysPlan } from './todaysPlan';

/** Home for a Grade 6 child: Nova says hello and offers the one thing to do now. Today's plan and two small peeks come after. */
export default function DashboardPage() {
  const { t } = useTranslation();
  const user = useSessionStore((s) => s.user);
  const userId = user?.id ?? '';
  const firstName = (user?.name ?? '').trim().split(/\s+/)[0] ?? '';

  const path = useAsync(() => studentService.getLearningPath(userId), [userId]);
  const concepts = useAsync(() => studentService.listConcepts(), []);
  const subjectOf = useMemo(() => {
    const m = new Map((concepts.data ?? []).map((c) => [c.id, c.subject]));
    return (conceptId: string) => m.get(conceptId) ?? '';
  }, [concepts.data]);
  // Warm the cache for all Nova poses so none pops in late on the pages this hub leads to.
  useEffect(() => preloadMascots(), []);
  const [now] = useState(() => Date.now());
  const plan = useMemo(() => (path.data ? resolveTodaysPlan(userId, path.data) : undefined), [path.data, userId]);
  const ready = plan && (plan.steps.length > 0 || path.data?.some((s) => s.status === 'done'));

  return (
    <div className="relative mx-auto grid max-w-2xl gap-10 min-[1100px]:max-w-[64rem] min-[1100px]:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] min-[1100px]:items-start min-[1100px]:gap-12">
      {path.loading && !path.data ? (
        <LoadingState label={t('a11y.loading')} lines={6} />
      ) : path.error ? (
        <PlanError onRetry={path.reload} />
      ) : ready ? (
        <Now plan={plan} firstName={firstName} subjectOf={subjectOf} />
      ) : (
        <PlanEmpty />
      )}
      <div className="flex min-w-0 flex-col gap-10">
        {ready && plan.steps.length > 0 && <Plan plan={plan} subjectOf={subjectOf} />}
        <QuickReview now={now} userId={userId} />
        <BadgesPeek userId={userId} />
      </div>
    </div>
  );
}

const hello = 'min-w-0 text-center text-2xl font-bold text-ink outline-none [overflow-wrap:anywhere] md:text-3xl';

/** The one big thing on Home: the next step, with its Start button. */
function Now({ plan, firstName, subjectOf }: { plan: ReturnType<typeof resolveTodaysPlan>; firstName: string; subjectOf: (conceptId: string) => string }) {
  const { t } = useTranslation();
  const { steps, next } = plan;
  // No steps left in the plan but the child has finished things before: that is the "done" state too.
  const allDone = plan.allDone || steps.length === 0;
  const greeting = allDone ? t('kids.home.done.title') : t('kids.home.greeting', { name: firstName });
  const subject = next ? subjectOf(next.conceptId) : '';
  return (
    <div className="relative">
      <HelpBubble textKey="kids.home.help" align="end" className="!absolute right-0 top-0 z-20" />
      <NovaHill state={allDone ? 'cheer' : 'wave'} tint={allDone ? 'leaf' : 'brand'} size="lg" bodyClassName="flex flex-col gap-5">
        <div className="flex items-center justify-center gap-3">
          <h1 className={hello}>{greeting}</h1>
          <SpeakButton text={greeting} size="sm" />
        </div>
        {!allDone && next ? (
          <section aria-labelledby="home-now" className="flex flex-col gap-5 rounded-xl bg-surface p-5 shadow-raised">
            <div className="group flex items-center gap-4">
              {subject && <SubjectIcon subject={subject} size="lg" />}
              <div className="min-w-0 flex-1">
                <h2 id="home-now" className="text-xl font-bold text-ink [overflow-wrap:anywhere] md:text-2xl">{stepTitle(t, next)}</h2>
                <p className="mt-1 text-lg text-ink-soft">{t('kids.home.plan.time', { count: next.estimatedMinutes })}</p>
              </div>
            </div>
            <BigActionButton to="/student/path" icon={<Play />} fullWidth className="!min-h-[64px] !text-xl">
              {next.status === 'in_progress' ? t('kids.home.continue') : t('kids.home.start')}
            </BigActionButton>
          </section>
        ) : (
          <div className="flex flex-col items-center gap-4 text-center">
            <p className="text-lg text-ink">{t('kids.home.done.body')}</p>
            <BigActionButton to="/student/path" icon={<Rocket />} fullWidth className="sm:max-w-sm">
              {t('kids.home.done.more')}
            </BigActionButton>
            <ButtonLink to="/student/play" variant="ghost" size="xl">
              {t('kids.home.done.play')}
            </ButtonLink>
          </div>
        )}
      </NovaHill>
    </div>
  );
}

type T = ReturnType<typeof useTranslation>['t'];
const stepTitle = (t: T, step: LearningPathStep): string => t(`kids.home.plan.step.${step.kind}`, { topic: t(`concept.${step.conceptId}`) });

/** Today's steps in the order to do them, joined by a line like the learning trail. */
function Plan({ plan, subjectOf }: { plan: ReturnType<typeof resolveTodaysPlan>; subjectOf: (conceptId: string) => string }) {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="home-plan-title">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 id="home-plan-title" className="text-xl font-bold text-ink">
          {t('kids.home.title')}
        </h2>
        {!plan.allDone && plan.minutesLeft > 0 && <p className="text-base text-ink-soft">{t('kids.home.plan.time', { count: plan.minutesLeft })}</p>}
      </div>
      <ol aria-label={t('kids.home.plan.list')}>
        {plan.steps.map((step, i) => {
          const done = step.status === 'done';
          const current = step.id === plan.next?.id;
          const subject = subjectOf(step.conceptId);
          return (
            <li key={step.id} aria-current={current ? 'step' : undefined} className="group relative flex gap-4 pb-5 last:pb-0">
              {i < plan.steps.length - 1 && <span aria-hidden className={cn('absolute bottom-0 left-[19px] top-10 w-0.5', done ? 'bg-success-500' : 'bg-line-strong')} />}
              {done || !subject ? (
                <span aria-hidden className={cn('relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full', done ? 'bg-success-700 text-surface' : 'bg-surface-sunken')}>
                  {done && <Check className="h-6 w-6" />}
                </span>
              ) : (
                <SubjectIcon subject={subject} size="sm" className="relative" />
              )}
              <div className="min-w-0 flex-1 pt-1.5 text-lg leading-snug">
                <span className="sr-only">{done ? t('kids.home.plan.done') : t('kids.home.plan.todo')}: </span>
                <span className={cn('[overflow-wrap:anywhere]', done ? 'text-ink-soft' : current ? 'font-bold text-ink' : 'font-semibold text-ink')}>{stepTitle(t, step)}</span>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function PlanEmpty() {
  const { t } = useTranslation();
  return (
    <NovaHill state="sleepy" tint="bloom" size="lg" bodyClassName="flex flex-col items-center gap-4 text-center">
      <h1 className={hello}>{t('kids.home.empty.title')}</h1>
      <p className="text-lg text-ink">{t('kids.home.empty.body')}</p>
      <BigActionButton to="/student/diagnostic" icon={<Play />} fullWidth className="sm:max-w-sm">
        {t('kids.learn.warmup.title')}
      </BigActionButton>
    </NovaHill>
  );
}

function PlanError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <div role="alert">
      <NovaHill state="puzzled" tint="bloom" size="lg" bodyClassName="flex flex-col items-center gap-4 text-center">
        <h1 className={hello}>{t('kids.home.error.title')}</h1>
        <p className="text-lg text-ink">{t('kids.home.error.body')}</p>
        <Button size="xl" onClick={onRetry} className="!rounded-xl">
          {t('common.action.retry')}
        </Button>
      </NovaHill>
    </div>
  );
}

/** A small part of Home that loads by itself: heading, then loading, a retry or the content. */
function Peek<D>({ id, title, state, children }: { id: string; title: string; state: { data?: D | null; loading: boolean; error?: unknown; reload: () => void }; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="mb-3 text-xl font-bold text-ink">
        {title}
      </h2>
      {state.loading && !state.data ? (
        <LoadingState label={t('a11y.loading')} lines={2} />
      ) : state.error ? (
        <div role="alert" className="flex items-center gap-3">
          <Mascot mood="oops" size="sm" />
          <Button variant="secondary" size="lg" onClick={state.reload}>
            {t('common.action.retry')}
          </Button>
        </div>
      ) : (
        children
      )}
    </section>
  );
}

/** How many things are ready to remember again, with one button when there are some. */
function QuickReview({ userId, now }: { userId: string; now: number }) {
  const { t } = useTranslation();
  const revision = useAsync(() => studentService.getRevisionQueue(userId), [userId]);
  const due = countReadyNow(revision.data ?? [], now);
  return (
    <Peek id="home-review-title" title={t('kids.home.review.title')} state={revision}>
      <p className="text-lg text-ink-soft">{due > 0 ? t('kids.home.review.some', { count: due }) : t('kids.home.review.none')}</p>
      {due > 0 && (
        <ButtonLink to="/student/revision" variant="secondary" size="xl" leftIcon={<RefreshCw aria-hidden className="h-5 w-5" />} className="mt-3 !rounded-xl">
          {t('kids.learn.revision.title')}
        </ButtonLink>
      )}
    </Peek>
  );
}

/** The last few badges (pictures with names), and a link to all of them. */
function BadgesPeek({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const recent = useAsync(() => rewardsService.listRecentBadges(userId, 3), [userId]);
  const badges = recent.data ?? [];
  return (
    <Peek id="home-badges-title" title={t('kids.badges.title')} state={recent}>
      {badges.length === 0 ? (
        <p className="text-lg text-ink-soft">{t('kids.home.badges.none')}</p>
      ) : (
        <ul className="flex flex-wrap gap-3">
          {badges.map(({ badge }) => (
            <li key={badge.id} className="flex w-24 flex-col items-center gap-1 text-center">
              <BadgeImage badgeId={badge.id} rarity={badge.rarity} size="md" />
              <span className="max-w-full text-base font-semibold leading-tight text-ink [overflow-wrap:anywhere]">{t(badge.titleKey)}</span>
            </li>
          ))}
        </ul>
      )}
      <ButtonLink to="/student/badges" variant="ghost" size="lg" rightIcon={<ArrowRight className="h-5 w-5" />} className="-ms-3 mt-2 !px-3 text-left">
        {t('kids.home.badges.all')}
      </ButtonLink>
    </Peek>
  );
}
