import type { ReactNode } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AmbientShapes } from '@/components/ui/AmbientShapes';
import { SkipLink } from './SkipLink';

export interface AuthLayoutProps {
  brandKey?: string;
  /** Optional slot above the card (e.g. language switcher). */
  headerSlot?: ReactNode;
}

export function AuthLayout({ brandKey = 'app.name', headerSlot }: AuthLayoutProps) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  return (
    <div className="relative isolate flex min-h-screen flex-col bg-surface-muted text-ink">
      <SkipLink />
      <AmbientShapes />
      <header className="flex items-center justify-between gap-2 px-3 py-4 sm:px-4 md:px-8">
        <span className="min-w-0 truncate text-lg font-bold text-brand-700">{t(brandKey)}</span>
        <div className="shrink-0">{headerSlot}</div>
      </header>
      <main id="main-content" tabIndex={-1} className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 pb-28 outline-none md:pb-24">
        <div key={pathname} className="animate-fx-card-in rounded-lg border border-line bg-surface p-4 shadow-card sm:p-6 md:p-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
