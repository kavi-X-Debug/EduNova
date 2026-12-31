import { ChevronRight } from 'lucide-react';
import { NovaLive, cn } from '@/components/ui';
import { focusRing } from '@/components/ui/cn';
import { useT } from '@/i18n';
import ProfilePage from '@/features/profile/ProfilePage';
import { useTourStore } from '../tour/useTourStore';
import { TINT } from '../tutor/tints';

/** Me: the child's profile page, with "Show me around" (replays the welcome tour) as one slim row at the top. Save is the one primary action. */
export default function MePage() {
  const t = useT();
  const intro = (
    <button
      type="button"
      onClick={() => useTourStore.getState().openTour()}
      className={cn('group/card flex w-full items-center gap-4 rounded-xl px-4 pt-3 text-left text-ink transition duration-base ease-standard motion-ok:hover:-translate-y-0.5', TINT.brand, focusRing)}
    >
      <NovaLive state="idle" size="md" className="self-end" />
      <span className="min-w-0 flex-1 pb-3 [overflow-wrap:anywhere]">
        <span className="block text-xl font-bold">{t('kids.me.tour.title')}</span>
        <span className="mt-0.5 block text-lg leading-snug text-ink-soft">{t('kids.me.tour.desc')}</span>
      </span>
      <ChevronRight aria-hidden className="mb-3 h-6 w-6 shrink-0 text-brand-700 transition-transform duration-base ease-standard motion-ok:group-hover/card:translate-x-1" />
    </button>
  );
  return <ProfilePage intro={intro} />;
}
