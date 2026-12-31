import { Award, Rocket } from 'lucide-react';
import { useT } from '@/i18n';
import { HubHeader, HubHero, HubRow } from './HubCards';

/** Play hub: games first, then adventures (quests) and badges. Rewards stay private to the student. */
export default function PlayHubPage() {
  const t = useT();
  return (
    <div className="mx-auto max-w-3xl">
      <HubHeader title={t('kids.play.title')} description={t('kids.play.subtitle')} helpKey="kids.play.help" />
      <HubHero
        to="/student/games"
        title={t('games.lib.title')}
        description={t('games.hub.desc')}
        tint="bloom"
        picture={<img src="/games/games-hero.webp" alt="" decoding="async" draggable={false} className="aspect-[16/9] w-full select-none object-cover md:aspect-square md:w-40 lg:w-72" />}
      />
      <ul className="-mx-2 mt-6">
        <li>
          <HubRow to="/student/quests" icon={Rocket} title={t('kids.play.adventures.title')} description={t('kids.play.adventures.desc')} tint="sky" />
        </li>
        <li>
          <HubRow to="/student/badges" icon={Award} title={t('kids.badges.title')} description={t('kids.badges.desc')} tint="sun" />
        </li>
      </ul>
    </div>
  );
}
