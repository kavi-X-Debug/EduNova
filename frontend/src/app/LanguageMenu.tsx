import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { cn } from '@/components/ui';
import { focusRing, touchTarget } from '@/components/ui/cn';
import { useLocale } from '@/i18n';
import { announce } from '@/lib/a11y';
import type { Locale } from '@/types';

/** Short label shown on the button, in each language's own script. */
const SHORT: Record<Locale, string> = { en: 'EN', si: 'සිං', ta: 'தமி' };

/**
 * Language switcher for the top bar: a globe button that opens a small menu of the three languages,
 * each written in its own script, with a tick on the current one.
 * Keyboard: Enter/Space/ArrowDown opens, arrows move, Home/End jump, Enter picks, Escape or Tab closes.
 */
export function LanguageMenu() {
  const { locale, setLocale, locales, names, t } = useLocale();
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const focusItem = (i: number) => itemRefs.current[(i + locales.length) % locales.length]?.focus();

  // When the menu opens, put focus on the current language.
  useEffect(() => {
    if (open) focusItem(Math.max(0, locales.indexOf(locale)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Close on a click or tap outside.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) buttonRef.current?.focus();
  };

  const choose = (next: Locale) => {
    close();
    if (next === locale) return;
    void setLocale(next);
    announce(t('a11y.language.changed', { language: names[next] }));
  };

  const onButtonKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
    }
  };

  const onMenuKey = (e: KeyboardEvent) => {
    const i = itemRefs.current.findIndex((el) => el === document.activeElement);
    if (e.key === 'ArrowDown') focusItem(i + 1);
    else if (e.key === 'ArrowUp') focusItem(i - 1);
    else if (e.key === 'Home') focusItem(0);
    else if (e.key === 'End') focusItem(locales.length - 1);
    else if (e.key === 'Escape') close();
    else if (e.key === 'Tab') return close(false);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div ref={wrapRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`${t('a11y.language.switcher')}: ${names[locale]}`}
        title={t('a11y.language.switcher')}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={onButtonKey}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-md border border-line-strong bg-surface px-2.5 text-sm font-semibold text-ink transition duration-fast ease-standard hover:bg-surface-sunken',
          open && 'bg-surface-sunken',
          touchTarget,
          focusRing,
        )}
      >
        <Globe aria-hidden className="h-5 w-5 text-brand-600" />
        <span lang={locale}>{SHORT[locale]}</span>
        <ChevronDown aria-hidden className={cn('h-4 w-4 text-ink-soft transition-transform duration-fast', open && 'rotate-180')} />
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={t('a11y.language.switcher')}
          onKeyDown={onMenuKey}
          className="absolute right-0 top-full z-50 mt-2 w-44 origin-top-right rounded-lg border border-line bg-surface p-1 shadow-raised motion-ok:animate-fx-menu-pop"
        >
          {locales.map((l, i) => {
            const current = l === locale;
            return (
              <button
                key={l}
                ref={(el) => {
                  itemRefs.current[i] = el;
                }}
                type="button"
                role="menuitemradio"
                aria-checked={current}
                lang={l}
                tabIndex={-1}
                onClick={() => choose(l)}
                className={cn(
                  'flex min-h-[44px] w-full items-center gap-2 rounded-md px-3 text-left text-base',
                  current ? 'bg-brand-50 font-semibold text-brand-700' : 'text-ink hover:bg-surface-sunken',
                  focusRing,
                )}
              >
                <span className="flex-1">{names[l]}</span>
                {current && <Check aria-hidden className="h-4 w-4" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
