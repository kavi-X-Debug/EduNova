import type { ReactNode } from 'react';
import { ArrowRight, ChevronRight, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { HelpBubble, cn } from '@/components/ui';
import { focusRing } from '@/components/ui/cn';
import type { TKey } from '@/i18n';
import { TINT, type Tint } from '../tutor/tints';

/** Title and one line, with the "?" on the same row so it never takes a line of its own. */
export function HubHeader({ title, description, helpKey }: { title: string; description: string; helpKey: TKey }) {
  return (
    <header className="mb-6 flex items-start gap-4">
      <div className="min-w-0 flex-1">
        <h1 className="text-3xl font-bold text-ink outline-none [overflow-wrap:anywhere] md:text-4xl">{title}</h1>
        <p className="mt-1 text-lg text-ink-soft">{description}</p>
      </div>
      <HelpBubble textKey={helpKey} align="end" />
    </header>
  );
}

/** The main thing to do on a hub: a field of colour with a picture. The whole of it is the link. */
export function HubHero({ to, title, description, tint, picture }: { to: string; title: string; description: string; tint: Tint; picture: ReactNode }) {
  return (
    <Link
      to={to}
      className={cn('group/card flex flex-col overflow-hidden rounded-xl transition duration-base ease-standard motion-ok:hover:-translate-y-1 motion-ok:active:scale-[0.99] md:flex-row md:items-center', TINT[tint], focusRing)}
    >
      <span aria-hidden className="flex shrink-0 items-center justify-center md:order-last">
        {picture}
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-4 p-5 lg:p-8">
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <span className="block text-2xl font-bold text-ink lg:text-3xl">{title}</span>
          <span className="mt-1 block text-lg text-ink">{description}</span>
        </span>
        <span aria-hidden className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand-600 text-surface shadow-raised">
          <ArrowRight className="h-7 w-7 transition-transform duration-base ease-standard motion-ok:group-hover/card:translate-x-1" />
        </span>
      </span>
    </Link>
  );
}

/** The other things on a hub: quiet rows, each with its own colour. */
export function HubRow({ to, icon: Icon, title, description, tint }: { to: string; icon: LucideIcon; title: string; description: string; tint: Tint }) {
  return (
    <Link to={to} className={cn('group/card flex min-h-[88px] items-center gap-4 rounded-xl px-2 py-3 transition duration-base ease-standard hover:bg-surface', focusRing)}>
      <span aria-hidden className={cn('flex h-14 w-14 shrink-0 items-center justify-center rounded-xl text-ink', TINT[tint])}>
        <Icon aria-hidden className="fx-icon h-7 w-7" />
      </span>
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        <span className="block text-xl font-bold text-ink">{title}</span>
        <span className="mt-0.5 block text-lg leading-snug text-ink-soft">{description}</span>
      </span>
      <ChevronRight aria-hidden className="h-6 w-6 shrink-0 text-ink-faint transition-transform duration-base ease-standard motion-ok:group-hover/card:translate-x-1" />
    </Link>
  );
}
