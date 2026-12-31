import { ClipboardList, Lightbulb, RefreshCw } from 'lucide-react';
import { useEffect } from 'react';
import { preloadMascots } from '@/components/ui';
import { useT } from '@/i18n';
import { HubHeader, HubHero, HubRow } from './HubCards';

/** Learn hub: the learning trail is the main thing; the warm-up, revision and test results are quieter rows below it. */
export default function LearnHubPage() {
  const t = useT();
  // Warm the cache so Nova never pops in late on the pages this hub leads to.
  useEffect(() => preloadMascots(), []);
  return (
    <div className="mx-auto max-w-3xl">
      <HubHeader title={t('kids.learn.title')} description={t('kids.learn.subtitle')} helpKey="kids.learn.help" />
      <HubHero
        to="/student/path"
        title={t('kids.learn.path.title')}
        description={t('kids.learn.path.desc')}
        tint="leaf"
        picture={<img src="/subjects/trail.png" alt="" width={256} height={256} decoding="async" draggable={false} className="mt-6 h-32 w-32 select-none object-contain md:m-6 md:h-36 md:w-36 lg:m-8 lg:h-44 lg:w-44" />}
      />
      <ul className="-mx-2 mt-6">
        <li>
          <HubRow to="/student/diagnostic" icon={Lightbulb} title={t('kids.learn.warmup.title')} description={t('kids.learn.warmup.desc')} tint="sun" />
        </li>
        <li>
          <HubRow to="/student/revision" icon={RefreshCw} title={t('kids.learn.revision.title')} description={t('kids.learn.revision.desc')} tint="brand" />
        </li>
        <li>
          <HubRow to="/student/exams" icon={ClipboardList} title={t('kids.learn.exams.title')} description={t('kids.learn.exams.desc')} tint="sky" />
        </li>
      </ul>
    </div>
  );
}
