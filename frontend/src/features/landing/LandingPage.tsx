import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { Link } from 'react-router-dom';
import {
  Accessibility,
  ArrowRight,
  BadgeCheck,
  BookOpenCheck,
  Check,
  ChevronDown,
  Gamepad2,
  Globe,
  HeartHandshake,
  Languages,
  LayoutDashboard,
  Lock,
  Menu,
  MessageCircleQuestionMark,
  Moon,
  RefreshCcw,
  Route as RouteIcon,
  School,
  ShieldCheck,
  Sparkles,
  Sun,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { LanguageMenu } from '@/app/LanguageMenu';
import { homeFor } from '@/app/home';
import { IconButton, cn } from '@/components/ui';
import { focusRing } from '@/components/ui/cn';
import { useLocale, type TKey } from '@/i18n';
import { SkipLink } from '@/layouts/SkipLink';
import { useSessionStore, useThemeStore } from '@/store';
import { LANDING_BADGES, LANDING_GAME_THUMBS, LANDING_STATS } from './stats';
import './landing.css';

type Tone = 'cyan' | 'pink' | 'green' | 'violet';

const SECTIONS = ['how', 'features', 'audiences', 'faq'] as const;
const SUBJECTS = ['maths', 'science', 'sinhala', 'english', 'ict'] as const;

/** Adds `is-in` to every `.lp-reveal` inside `root` once it scrolls into view (CSS only hides them when motion is allowed). */
function useReveal(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const els = root.current?.querySelectorAll<HTMLElement>('.lp-reveal') ?? [];
    if (!('IntersectionObserver' in window)) {
      els.forEach((el) => el.classList.add('is-in'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add('is-in');
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.1 },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [root]);
}

function Eyebrow({ children, dot = false }: { children: ReactNode; dot?: boolean }) {
  return (
    <p className="lp-eyebrow">
      {dot && <span aria-hidden className="lp-eyebrow-dot" />}
      {children}
    </p>
  );
}

function SectionHead({
  id,
  eyebrow,
  title,
  subtitle,
  center = false,
}: {
  id: string;
  eyebrow: string;
  title: string;
  subtitle?: string;
  center?: boolean;
}) {
  return (
    <div className={cn('lp-reveal max-w-2xl', center && 'mx-auto text-center')}>
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 id={id} className="mt-4 text-3xl font-extrabold leading-tight tracking-tight md:text-4xl">
        {title}
      </h2>
      {subtitle && <p className="mt-3 text-lg text-ink-soft">{subtitle}</p>}
    </div>
  );
}

function Browser({
  src,
  alt,
  height = 1200,
  eager = false,
  className,
}: {
  src: string;
  alt: string;
  height?: number;
  eager?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('lp-browser', className)}>
      <div aria-hidden className="lp-browser-bar">
        <span />
        <span />
        <span />
      </div>
      <img
        src={src}
        alt={alt}
        width={1920}
        height={height}
        loading={eager ? 'eager' : 'lazy'}
        fetchPriority={eager ? 'high' : 'auto'}
        decoding="async"
      />
    </div>
  );
}

function Checklist({ items, tone }: { items: string[]; tone: Tone }) {
  return (
    <ul className="space-y-3">
      {items.map((text) => (
        <li key={text} className="flex items-start gap-3 text-base">
          <span aria-hidden className={cn('lp-icon !h-6 !w-6 !rounded-full', `lp-tone-${tone}`)}>
            <Check className="h-3.5 w-3.5" strokeWidth={3} />
          </span>
          <span>{text}</span>
        </li>
      ))}
    </ul>
  );
}

/** Students / Teachers / Admins as accessible tabs (arrow keys, Home/End), so each audience sees only what matters to them. */
function AudienceTabs() {
  const { t } = useLocale();
  const tk = (k: string) => t(k as TKey);
  const tabs = [
    { id: 'students', icon: Sparkles, tone: 'pink', image: '/landing/games.webp', height: 1200 },
    {
      id: 'teachers',
      icon: School,
      tone: 'cyan',
      image: '/landing/teacher-class.webp',
      height: 1020,
    },
    {
      id: 'admins',
      icon: LayoutDashboard,
      tone: 'violet',
      image: '/landing/admin-curriculum.webp',
      height: 1200,
    },
  ] as const;
  const [active, setActive] = useState(0);
  const base = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent) => {
    const next = (
      { ArrowRight: active + 1, ArrowLeft: active - 1, Home: 0, End: tabs.length - 1 } as Record<
        string,
        number
      >
    )[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const i = (next + tabs.length) % tabs.length;
    setActive(i);
    refs.current[i]?.focus();
  };
  const tab = tabs[active];
  return (
    <div className="lp-reveal mt-10">
      <div
        role="tablist"
        aria-label={t('landing.audiences.tabsLabel')}
        onKeyDown={onKey}
        className="inline-flex max-w-full flex-wrap gap-1 rounded-2xl border border-line bg-surface p-1.5"
      >
        {tabs.map((x, i) => {
          const selected = i === active;
          return (
            <button
              key={x.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              id={`${base}-tab-${x.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`${base}-panel`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActive(i)}
              className={cn(
                'inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-bold transition-colors sm:text-base',
                selected
                  ? 'bg-brand-600 text-surface shadow-raised'
                  : 'text-ink-soft hover:bg-surface-sunken hover:text-ink',
                focusRing,
              )}
            >
              <x.icon aria-hidden className="h-4 w-4" />
              {tk(`landing.audiences.${x.id}.tab`)}
            </button>
          );
        })}
      </div>

      <div
        id={`${base}-panel`}
        role="tabpanel"
        aria-labelledby={`${base}-tab-${tab.id}`}
        tabIndex={0}
        className={cn(
          'lp-card mt-6 grid items-center gap-8 p-6 md:grid-cols-[2fr_3fr] md:p-10',
          `lp-tone-${tab.tone}`,
          focusRing,
        )}
      >
        <div>
          <span aria-hidden className="lp-icon">
            <tab.icon className="h-6 w-6" />
          </span>
          <h3 className="mt-5 text-2xl font-extrabold md:text-3xl">
            {tk(`landing.audiences.${tab.id}.title`)}
          </h3>
          <div className="mt-6">
            <Checklist
              tone={tab.tone}
              items={[1, 2, 3].map((n) => tk(`landing.audiences.${tab.id}.p${n}`))}
            />
          </div>
        </div>
        <Browser
          key={tab.id}
          src={tab.image}
          height={tab.height}
          alt={tk(`landing.audiences.${tab.id}.alt`)}
        />
      </div>
    </div>
  );
}

/** Public landing page: what EduNova is, how it works and who it is for, with screenshots of the real app. */
export default function LandingPage() {
  const { t } = useLocale();
  const tk = (k: string) => t(k as TKey);
  const user = useSessionStore((s) => s.user);
  const theme = useThemeStore((s) => s.theme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);
  const rootRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  useReveal(rootRef);

  const startTo = user ? homeFor(user.role) : '/login';
  const startLabel = user ? t('landing.nav.dashboard') : t('landing.nav.demo');
  const dark = theme === 'dark';

  // Close the mobile menu with Escape.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const navLinks = (onClick: (() => void) | undefined, className: string) =>
    SECTIONS.map((id) => (
      <a key={id} href={`#${id}`} onClick={onClick} className={className}>
        {t(`landing.nav.${id}`)}
      </a>
    ));

  return (
    <div ref={rootRef} data-neon="off" className="lp relative isolate min-h-screen">
      <SkipLink />

      {/* ---------- header ---------- */}
      <header className="sticky top-0 z-30 border-b border-line/70 bg-surface-muted/80 backdrop-blur-md">
        <div className="mx-auto flex min-h-[64px] max-w-6xl items-center gap-2 px-4 md:gap-4 md:px-8">
          <Link
            to="/"
            className={cn('flex min-w-0 items-center gap-2 rounded-md font-extrabold', focusRing)}
          >
            <span aria-hidden className="lp-step !h-8 !w-8 shrink-0">
              <Sparkles className="h-4 w-4" />
            </span>
            <span className="truncate text-base sm:text-lg">{t('app.name')}</span>
          </Link>
          <nav
            aria-label={t('landing.nav.label')}
            className="ml-6 hidden items-center gap-1 lg:flex"
          >
            {navLinks(
              undefined,
              cn(
                'rounded-lg px-3 py-2 text-sm font-semibold text-ink-soft hover:bg-surface-sunken hover:text-ink',
                focusRing,
              ),
            )}
          </nav>
          <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
            <LanguageMenu />
            <IconButton
              className="hidden md:inline-flex"
              label={t(dark ? 'a11y.theme.toLight' : 'a11y.theme.toDark')}
              onClick={toggleTheme}
              icon={dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            />
            {!user && (
              <Link
                to="/login"
                className={cn(
                  'hidden rounded-lg px-3 py-2 text-sm font-semibold text-ink-soft hover:text-ink md:inline-flex',
                  focusRing,
                )}
              >
                {t('landing.nav.signin')}
              </Link>
            )}
            <Link
              to={startTo}
              className={cn('lp-btn lp-btn-primary lp-btn-sm hidden md:inline-flex', focusRing)}
            >
              {startLabel}
            </Link>
            <IconButton
              className="lg:hidden"
              label={menuOpen ? t('landing.nav.menuClose') : t('landing.nav.menu')}
              aria-expanded={menuOpen}
              aria-controls={menuId}
              onClick={() => setMenuOpen((o) => !o)}
              icon={menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            />
          </div>
        </div>
        {menuOpen && (
          <div id={menuId} className="border-t border-line bg-surface px-4 pb-5 pt-3 lg:hidden">
            <nav aria-label={t('landing.nav.label')} className="flex flex-col">
              {navLinks(
                () => setMenuOpen(false),
                cn(
                  'flex min-h-[48px] items-center rounded-lg px-3 text-base font-semibold hover:bg-surface-sunken',
                  focusRing,
                ),
              )}
            </nav>
            <div className="mt-3 flex flex-col gap-2 border-t border-line pt-4">
              <button
                type="button"
                onClick={toggleTheme}
                className={cn(
                  'flex min-h-[48px] items-center gap-3 rounded-lg px-3 text-base font-semibold hover:bg-surface-sunken md:hidden',
                  focusRing,
                )}
              >
                {dark ? (
                  <Sun aria-hidden className="h-5 w-5" />
                ) : (
                  <Moon aria-hidden className="h-5 w-5" />
                )}
                {t(dark ? 'a11y.theme.toLight' : 'a11y.theme.toDark')}
              </button>
              {!user && (
                <Link to="/login" className={cn('lp-btn lp-btn-secondary inline-flex', focusRing)}>
                  {t('landing.nav.signin')}
                </Link>
              )}
              <Link to={startTo} className={cn('lp-btn lp-btn-primary inline-flex', focusRing)}>
                {startLabel}
                <ArrowRight aria-hidden className="h-5 w-5" />
              </Link>
            </div>
          </div>
        )}
      </header>

      <main id="main-content" tabIndex={-1} className="outline-none">
        {/* ---------- hero: one message, one main action ---------- */}
        <section className="relative">
          <div aria-hidden className="lp-dots" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-12 md:grid-cols-[1fr_1.1fr] md:px-8 md:pb-24 md:pt-20">
            <div className="lp-reveal">
              <Eyebrow dot>{t('landing.hero.eyebrow')}</Eyebrow>
              <h1 className="mt-5 text-4xl font-extrabold leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl">
                {t('landing.hero.title')}{' '}
                <span className="lp-accent block pb-1">{t('landing.hero.titleAccent')}</span>
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-soft md:text-xl">
                {t('landing.hero.body')}
              </p>
              <div className="mt-8 flex flex-col gap-3 md:flex-row md:items-center">
                <Link to={startTo} className={cn('lp-btn lp-btn-primary inline-flex', focusRing)}>
                  {startLabel}
                  <ArrowRight aria-hidden className="h-5 w-5" />
                </Link>
                <a href="#how" className={cn('lp-btn lp-btn-secondary inline-flex', focusRing)}>
                  {t('landing.hero.secondary')}
                </a>
              </div>
              <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-ink-soft">
                {(
                  [
                    ['landing.hero.trust1', BadgeCheck],
                    ['landing.hero.trust2', Globe],
                    ['landing.hero.trust3', Lock],
                  ] as const
                ).map(([key, I]) => (
                  <li key={key} className="flex items-center gap-2">
                    <I aria-hidden className="h-4 w-4 text-success-700" />
                    {t(key)}
                  </li>
                ))}
              </ul>
            </div>

            <div className="lp-reveal relative">
              <div aria-hidden className="lp-halo" />
              <Browser
                eager
                src="/landing/student-home.webp"
                alt={t('landing.hero.imageAlt')}
                className="relative"
              />
              <div className="lp-phone lp-float absolute -bottom-10 -left-10 hidden w-[28%] min-w-[7.5rem] md:block">
                <img
                  src="/landing/student-home-mobile.webp"
                  alt={t('landing.hero.phoneAlt')}
                  width={585}
                  height={1170}
                  loading="lazy"
                  decoding="async"
                />
              </div>
            </div>
          </div>
        </section>

        {/* ---------- proof: what it is built on, in numbers ---------- */}
        <section
          aria-label={t('landing.stats.label')}
          className="border-y border-line/70 bg-surface/60"
        >
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 md:grid-cols-[1.3fr_1fr] md:items-center md:px-8">
            <div className="lp-reveal">
              <p className="text-sm font-semibold text-ink-soft">{t('landing.proof.title')}</p>
              <ul className="mt-4 flex flex-wrap gap-2">
                {SUBJECTS.map((s) => (
                  <li
                    key={s}
                    className="flex items-center gap-2 rounded-full border border-line bg-surface py-1.5 pl-1.5 pr-4 text-sm font-semibold"
                  >
                    <img
                      src={`/subjects/${s}.png`}
                      alt=""
                      width={28}
                      height={28}
                      loading="lazy"
                      className="h-7 w-7 rounded-full"
                    />
                    {t(`subject.${s}`)}
                  </li>
                ))}
              </ul>
            </div>
            <dl className="lp-reveal grid grid-cols-4 gap-2 text-center">
              {(
                [
                  [LANDING_STATS.subjects, 'landing.stats.subjects'],
                  [LANDING_STATS.languages, 'landing.stats.languages'],
                  [LANDING_STATS.games, 'landing.stats.games'],
                  [LANDING_STATS.badges, 'landing.stats.badges'],
                ] as const
              ).map(([value, label]) => (
                <div key={label} className="flex flex-col">
                  <dt className="text-xs font-semibold text-ink-soft">{t(label)}</dt>
                  <dd className="lp-accent order-first text-3xl font-extrabold md:text-4xl">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* ---------- how it works ---------- */}
        <section
          id="how"
          aria-labelledby="how-title"
          className="scroll-mt-20 border-b border-line/70"
        >
          <div className="mx-auto max-w-6xl px-4 py-20 md:px-8 md:py-28">
            <SectionHead
              id="how-title"
              eyebrow={t('landing.how.eyebrow')}
              title={t('landing.how.title')}
              center
            />
            <div className="relative mt-14">
              <div
                aria-hidden
                className="absolute left-[16%] right-[16%] top-5 hidden h-px bg-gradient-to-r from-transparent via-line-strong to-transparent md:block"
              />
              <ol className="relative grid gap-10 md:grid-cols-3 md:gap-8">
                {(['s1', 's2', 's3'] as const).map((s, i) => (
                  <li key={s} className="lp-reveal text-center">
                    <span className="lp-step">{i + 1}</span>
                    <h3 className="mt-5 text-xl font-bold">{t(`landing.how.${s}.title`)}</h3>
                    <p className="mx-auto mt-2 max-w-xs text-base text-ink-soft">
                      {t(`landing.how.${s}.desc`)}
                    </p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* ---------- features: bento grid ---------- */}
        <section
          id="features"
          aria-labelledby="features-title"
          className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20 md:px-8 md:py-28"
        >
          <SectionHead
            id="features-title"
            eyebrow={t('landing.features.eyebrow')}
            title={t('landing.features.title')}
            subtitle={t('landing.features.subtitle')}
          />
          <ul className="mt-12 grid gap-5 md:grid-cols-6">
            <li className="lp-card lp-reveal lp-tone-violet flex flex-col overflow-hidden md:col-span-4 md:row-span-2">
              <div className="p-6 md:p-8">
                <span aria-hidden className="lp-icon">
                  <MessageCircleQuestionMark className="h-6 w-6" />
                </span>
                <h3 className="mt-5 text-xl font-bold md:text-2xl">
                  {t('landing.features.nova.title')}
                </h3>
                <p className="mt-2 max-w-lg text-base text-ink-soft">
                  {t('landing.features.nova.desc')}
                </p>
              </div>
              <div className="mt-auto pl-6 md:pl-8">
                <Browser
                  src="/landing/ask-nova.webp"
                  alt={t('landing.features.nova.alt')}
                  className="!rounded-b-none !rounded-r-none !border-b-0 !border-r-0"
                />
              </div>
            </li>
            <li className="lp-card lp-reveal lp-tone-cyan flex flex-col overflow-hidden md:col-span-2 md:row-span-2">
              <div className="p-6">
                <span aria-hidden className="lp-icon">
                  <RouteIcon className="h-6 w-6" />
                </span>
                <h3 className="mt-5 text-xl font-bold">{t('landing.features.trail.title')}</h3>
                <p className="mt-2 text-base text-ink-soft">{t('landing.features.trail.desc')}</p>
              </div>
              <div className="relative min-h-[14rem] flex-1 overflow-hidden">
                <img
                  src="/landing/learning-trail.webp"
                  alt={t('landing.features.trail.alt')}
                  width={1920}
                  height={1200}
                  loading="lazy"
                  decoding="async"
                  className="absolute left-6 top-0 h-full w-auto max-w-none rounded-tl-xl border-l border-t border-line"
                />
              </div>
            </li>
            <li className="lp-card lp-reveal lp-tone-pink p-6 md:col-span-3">
              <span aria-hidden className="lp-icon">
                <Gamepad2 className="h-6 w-6" />
              </span>
              <h3 className="mt-5 text-xl font-bold">
                {t('landing.features.games.title', { count: LANDING_STATS.games })}
              </h3>
              <p className="mt-2 text-base text-ink-soft">{t('landing.features.games.desc')}</p>
              <ul aria-hidden className="mt-5 grid grid-cols-6 gap-2">
                {LANDING_GAME_THUMBS.map((id) => (
                  <li key={id}>
                    <img
                      src={`/games/${id}.webp`}
                      alt=""
                      width={120}
                      height={120}
                      loading="lazy"
                      decoding="async"
                      className="aspect-square w-full rounded-lg border border-line object-cover"
                    />
                  </li>
                ))}
              </ul>
            </li>
            <li className="lp-card lp-reveal lp-tone-green p-6 md:col-span-3">
              <span aria-hidden className="lp-icon">
                <Trophy className="h-6 w-6" />
              </span>
              <h3 className="mt-5 text-xl font-bold">{t('landing.features.rewards.title')}</h3>
              <p className="mt-2 text-base text-ink-soft">{t('landing.features.rewards.desc')}</p>
              <ul aria-hidden className="mt-5 flex gap-2">
                {LANDING_BADGES.map((id) => (
                  <li key={id}>
                    <img
                      src={`/badges/${id}.png`}
                      alt=""
                      width={56}
                      height={56}
                      loading="lazy"
                      decoding="async"
                      className="h-12 w-12 object-contain md:h-14 md:w-14"
                    />
                  </li>
                ))}
              </ul>
            </li>
            {(
              [
                ['revision', RefreshCcw, 'cyan'],
                ['languages', Languages, 'violet'],
                ['comfort', Accessibility, 'pink'],
              ] as const
            ).map(([id, I, tone]) => (
              <li key={id} className={cn('lp-card lp-reveal p-6 md:col-span-2', `lp-tone-${tone}`)}>
                <span aria-hidden className="lp-icon">
                  <I className="h-6 w-6" />
                </span>
                <h3 className="mt-5 text-lg font-bold">{tk(`landing.features.${id}.title`)}</h3>
                <p className="mt-2 text-base text-ink-soft">{tk(`landing.features.${id}.desc`)}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* ---------- audiences ---------- */}
        <section
          id="audiences"
          aria-labelledby="audiences-title"
          className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20 md:px-8 md:py-28"
        >
          <SectionHead
            id="audiences-title"
            eyebrow={t('landing.audiences.eyebrow')}
            title={t('landing.audiences.title')}
          />
          <AudienceTabs />
        </section>

        {/* ---------- principles ---------- */}
        <section
          aria-labelledby="values-title"
          className="mx-auto max-w-6xl px-4 pb-20 md:px-8 md:pb-28"
        >
          <SectionHead
            id="values-title"
            eyebrow={t('landing.values.eyebrow')}
            title={t('landing.values.title')}
          />
          <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                ['rank', Users, 'pink'],
                ['private', ShieldCheck, 'green'],
                ['gentle', HeartHandshake, 'violet'],
                ['sources', BookOpenCheck, 'cyan'],
              ] as const
            ).map(([id, I, tone]) => (
              <li key={id} className={cn('lp-card lp-reveal p-6', `lp-tone-${tone}`)}>
                <span aria-hidden className="lp-icon">
                  <I className="h-6 w-6" />
                </span>
                <h3 className="mt-5 text-lg font-bold">{tk(`landing.values.${id}.title`)}</h3>
                <p className="mt-2 text-base text-ink-soft">{tk(`landing.values.${id}.desc`)}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* ---------- FAQ ---------- */}
        <section
          id="faq"
          aria-labelledby="faq-title"
          className="scroll-mt-20 border-t border-line/70 bg-surface/60"
        >
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 md:grid-cols-[1fr_2fr] md:px-8 md:py-28">
            <SectionHead
              id="faq-title"
              eyebrow={t('landing.faq.eyebrow')}
              title={t('landing.faq.title')}
            />
            <div className="lp-reveal divide-y divide-line rounded-2xl border border-line bg-surface">
              {[1, 2, 3, 4, 5].map((n) => (
                <details key={n} className="lp-faq">
                  <summary
                    className={cn(
                      'flex min-h-[56px] items-center justify-between gap-4 rounded-2xl px-5 py-4 text-left text-base font-bold md:text-lg',
                      focusRing,
                    )}
                  >
                    {tk(`landing.faq.q${n}`)}
                    <ChevronDown
                      aria-hidden
                      className="lp-chevron h-5 w-5 shrink-0 text-ink-soft"
                    />
                  </summary>
                  <p className="px-5 pb-5 text-base leading-relaxed text-ink-soft">
                    {tk(`landing.faq.a${n}`)}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- closing call to action ---------- */}
        <section
          aria-labelledby="cta-title"
          className="mx-auto max-w-6xl px-4 py-20 md:px-8 md:py-24"
        >
          <div className="lp-cta lp-reveal grid items-center gap-8 px-6 py-12 text-center md:grid-cols-[1fr_auto] md:px-14 md:text-left">
            <div>
              <h2 id="cta-title" className="text-3xl font-extrabold leading-tight md:text-4xl">
                {t('landing.cta.title')}
              </h2>
              <p className="mt-3 text-lg opacity-90">{t('landing.cta.body')}</p>
              <Link
                to={startTo}
                className={cn('lp-btn lp-btn-primary mt-8 inline-flex', focusRing)}
              >
                {startLabel}
                <ArrowRight aria-hidden className="h-5 w-5" />
              </Link>
            </div>
            <img
              src="/mascot/nova-wave.png"
              alt=""
              aria-hidden
              width={400}
              height={400}
              className="lp-float mx-auto hidden w-40 md:block lg:w-48"
            />
          </div>
        </section>
      </main>

      {/* ---------- footer ---------- */}
      <footer className="border-t border-line/70">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 pb-32 pt-12 text-sm text-ink-soft md:grid-cols-[2fr_1fr_1fr] md:px-8 md:pb-14">
          <div>
            <p className="flex items-center gap-2 text-base font-extrabold text-ink">
              <span aria-hidden className="lp-step !h-7 !w-7">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
              {t('app.name')}
            </p>
            <p className="mt-3 max-w-sm">{t('landing.footer.tagline')}</p>
            <p className="mt-1 max-w-sm">{t('landing.footer.demo')}</p>
          </div>
          <nav aria-label={t('landing.footer.product')}>
            <p className="font-bold text-ink">{t('landing.footer.product')}</p>
            <ul className="mt-3 space-y-1">
              {SECTIONS.map((id) => (
                <li key={id}>
                  <a
                    href={`#${id}`}
                    className={cn(
                      'inline-flex min-h-[40px] items-center rounded hover:text-ink',
                      focusRing,
                    )}
                  >
                    {t(`landing.nav.${id}`)}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <nav aria-label={t('landing.footer.getStarted')}>
            <p className="font-bold text-ink">{t('landing.footer.getStarted')}</p>
            <ul className="mt-3 space-y-1">
              {!user && (
                <li>
                  <Link
                    to="/login"
                    className={cn(
                      'inline-flex min-h-[40px] items-center rounded hover:text-ink',
                      focusRing,
                    )}
                  >
                    {t('landing.nav.signin')}
                  </Link>
                </li>
              )}
              <li>
                <Link
                  to={startTo}
                  className={cn(
                    'inline-flex min-h-[40px] items-center rounded hover:text-ink',
                    focusRing,
                  )}
                >
                  {startLabel}
                </Link>
              </li>
            </ul>
          </nav>
        </div>
      </footer>
    </div>
  );
}
