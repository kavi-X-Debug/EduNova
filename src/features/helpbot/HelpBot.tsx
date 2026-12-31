import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { ArrowRight, Mic, RotateCcw, SendHorizontal, Square, X } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { IconButton, NovaLive, cn, type NovaState } from '@/components/ui';
import { focusRing } from '@/components/ui/cn';
import { Choices, OpenLesson } from '@/features/student/tutor/AnswerActions';
import { listenText } from '@/features/student/tutor/listenText';
import { MicNotice } from '@/features/student/tutor/Microphone';
import { WhereFrom } from '@/features/student/tutor/WhereFrom';
import { useLocale } from '@/i18n';
import { useListen } from '@/lib/listen';
import { useSpeech } from '@/lib/speech';
import { TutorApiError, studentService } from '@/services';
import { useSessionStore, useThemeStore } from '@/store';
import type { Locale, TutorMessage } from '@/types';
// Plain words and rules, no secrets: the same check and the same message as on the tutor server.
import { HELPLINE_SOURCE, SAFETY } from '../../../server/messages.ts';
import { isDistress } from '../../../server/safety.ts';
import {
  afterTutor,
  answerIntent,
  choose,
  emptyContext,
  respond,
  understand,
  type BotAction,
  type BotContext,
  type BotEnv,
  type BotReply,
} from './engine';
import { KNOWLEDGE } from './intents';
import { historyOf, stateOfReply, stateOfTutor } from './conversation';

interface Message {
  id: number;
  from: 'bot' | 'user';
  text: string;
  actions: BotAction[];
  chips: string[];
  /** How Nova looks with this message. */
  state: NovaState;
  /** An answer about schoolwork (or the safety message), with its sources. */
  tutor?: TutorMessage;
  /** The question that got no answer, for "Ask again". */
  retry?: string;
}

/** Conversation lives in memory: it survives page changes, and starts over on reload or when someone else signs in. */
interface ChatState {
  open: boolean;
  owner: string;
  messages: Message[];
  ctx: BotContext;
  /** null, or what Nova is busy with. */
  busy: 'writing' | 'looking' | null;
  setOpen: (open: boolean) => void;
}
const useChat = create<ChatState>()((set) => ({
  open: false,
  owner: '',
  messages: [],
  ctx: emptyContext(),
  busy: null,
  setOpen: (open) => set({ open }),
}));

/** The voice switch, remembered on this device. Until someone presses it: on for students, off for everyone else. */
const useBotVoice = create<{ on: boolean | null; setOn: (on: boolean) => void }>()(
  persist((set) => ({ on: null, setOn: (on) => set({ on }) }), { name: 'edunova.novabot.voice', partialize: (s) => ({ on: s.on }) }),
);

let nextId = 1;
const message = (from: Message['from'], text: string, rest: Partial<Message> = {}): Message => ({ id: nextId++, from, text, actions: [], chips: [], state: 'idle', ...rest });
const fromReply = (r: BotReply): Message => message('bot', r.text, { actions: r.actions, chips: r.chips, state: stateOfReply(r) });
const setBusy = (busy: ChatState['busy']) => useChat.setState({ busy });
const add = (...m: Message[]) => useChat.setState((s) => ({ messages: [...s.messages, ...m] }));

const REPLY_DELAY_MS = 450;
/** Nova is already on these pages, so the round button stays away unless the panel is open. */
const NOVA_PAGES = '/student/tutor';
const PHONE = '(max-width: 833px)';

/** Height of the menu at the bottom of a phone screen (it grows with long Sinhala and Tamil words), or 0. */
function useBottomMenu(...changes: unknown[]): number {
  const [height, setHeight] = useState(0);
  useLayoutEffect(() => {
    const menu = () =>
      [...document.querySelectorAll<HTMLElement>('nav')].find((n) => {
        const box = n.getBoundingClientRect();
        return getComputedStyle(n).position === 'fixed' && box.height > 0 && box.height < 160 && Math.abs(box.bottom - window.innerHeight) < 2;
      });
    const measure = () => setHeight(Math.round(menu()?.getBoundingClientRect().height ?? 0));
    measure();
    const seen = new ResizeObserver(measure);
    const el = menu();
    if (el) seen.observe(el);
    const late = window.setTimeout(measure, 400); // pages load lazily
    window.addEventListener('resize', measure);
    return () => {
      seen.disconnect();
      window.clearTimeout(late);
      window.removeEventListener('resize', measure);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, changes);
  return height;
}

/**
 * Nova, the floating helper for the whole site. How-to questions are answered by the rules in ./engine.ts; for a
 * signed-in student, a question about schoolwork goes to the real tutor. A message that sounds like a child in trouble
 * is caught before both. Nova can read the replies aloud and listen, but only while the chat is open.
 */
export function HelpBot() {
  const { locale, setLocale, t } = useLocale();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const user = useSessionStore((s) => s.user);
  const role = useSessionStore((s) => s.role);
  const theme = useThemeStore((s) => s.theme);
  const setTheme = useThemeStore((s) => s.setTheme);
  const { open, messages, busy, setOpen } = useChat();
  const [draft, setDraft] = useState('');
  const panelId = useId();
  const panelRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const lastRef = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  /** Closed by hand: put the focus back on the round button, once it can be seen again. */
  const refocus = useRef(false);
  /** Goes up on every question, and when the chat starts over: a late answer to an old one is dropped. */
  const turn = useRef(0);

  const student = role === 'student' && user !== null;
  const env: BotEnv = {
    role: role ?? 'guest',
    locale,
    theme,
    pathname,
    name: user?.name.split(' ')[0],
  };
  const owner = user?.id ?? 'guest';

  // ---- voice ----
  const speech = useSpeech(locale);
  const { stop: hush, speak, speaking, available: hasVoice } = speech;
  const { on: chosen, setOn } = useBotVoice();
  const voiceOn = chosen ?? student;
  const voiceActive = voiceOn && hasVoice;
  const say = useCallback(
    (m: Message) => {
      if (!voiceActive || !useChat.getState().open) return; // closed meanwhile: stay quiet
      const names = m.tutor?.choices?.map((c) => c.title).join('. ');
      speak(names ? `${m.text}\n${names}.` : m.text, m.state === 'care' ? { rate: 0.82 } : undefined);
    },
    [speak, voiceActive],
  );

  const startOver = useCallback(() => {
    window.clearTimeout(timer.current);
    turn.current++;
    setBusy(null);
    hush();
  }, [hush]);

  // A new person (sign in / sign out) gets a fresh conversation.
  useEffect(() => {
    if (useChat.getState().owner === owner) return;
    startOver();
    useChat.setState({ owner, messages: [], ctx: emptyContext(), open: false });
  }, [owner, startOver]);

  const hello = () => {
    const greeting = KNOWLEDGE.byId.get('greeting');
    if (!greeting) return;
    const m = fromReply(answerIntent(KNOWLEDGE, greeting, env));
    useChat.setState({ messages: [m], ctx: emptyContext() });
    say(m);
  };

  // Say hello the first time the chat opens.
  useEffect(() => {
    if (open && useChat.getState().messages.length === 0) hello();
    // read once, at the moment of opening
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) {
      if (refocus.current) launcherRef.current?.focus();
      refocus.current = false;
      return;
    }
    // On a phone the text box would bring up the keyboard and hide half of Nova.
    if (window.matchMedia(PHONE).matches) panelRef.current?.focus({ preventScroll: true });
    else inputRef.current?.focus();
  }, [open]);

  // Bring the newest message to the top of its room, so a long answer is read from its first line.
  useEffect(() => {
    lastRef.current?.scrollIntoView({ block: 'nearest' });
  }, [messages.length, busy, open]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const leave = () => {
    hush();
    setOpen(false);
  };

  const perform = (a: BotAction) => {
    if (a.kind === 'theme') setTheme(a.value);
    else if (a.kind === 'locale') void setLocale(a.value);
    else {
      navigate(a.to);
      leave();
    }
  };

  const reply = (m: Message, ctx: BotContext) => {
    useChat.setState({ ctx });
    add(m);
    setBusy(null);
    say(m);
  };

  /** Show the bot's reply after a short "writing" pause. */
  const answer = (run: (ctx: BotContext) => { reply: BotReply; ctx: BotContext }) => {
    const mine = ++turn.current;
    setBusy('writing');
    timer.current = window.setTimeout(() => {
      if (mine !== turn.current) return;
      const r = run(useChat.getState().ctx);
      reply(fromReply(r.reply), r.ctx);
      if (r.reply.perform) perform(r.reply.perform);
    }, REPLY_DELAY_MS);
  };

  /** Ask the real tutor. `conceptId` when the child chose a lesson. */
  const askTutor = async (text: string, conceptId?: string) => {
    if (!user) return;
    const mine = ++turn.current;
    setBusy('looking');
    const before = useChat.getState().messages;
    try {
      const r = await studentService.askTutor(user.id, text, locale, { conceptId, history: historyOf(before.slice(0, -1)) });
      if (mine !== turn.current) return;
      // No tutor server: the small demo answer would not fit the question, so say that kindly instead.
      if (r.offline) reply(message('bot', t('novabot.offline'), { state: 'puzzled', retry: text, chips: ['lessons', 'games', 'badges'] }), emptyContext());
      else reply(message('bot', r.text, { state: stateOfTutor(r.feeling), tutor: r }), r.feeling === 'care' ? emptyContext() : afterTutor());
    } catch (e) {
      if (mine !== turn.current) return;
      const tired = e instanceof TutorApiError && e.problem === 'busy';
      reply(message('bot', tired ? t('nova.break.body') : t('novabot.failed'), { state: tired ? 'sleepy' : 'puzzled', retry: text }), emptyContext());
    }
  };

  /** Everything a person says comes through here. The order matters: someone in trouble first, then the site, then lessons. */
  const ask = (raw: string, options: { conceptId?: string; again?: boolean } = {}) => {
    const text = raw.trim();
    if (!text || busy) return;
    hush();
    if (!options.again) add(message('user', text));
    if ((student || role === null) && isDistress(text)) {
      turn.current++;
      reply(safetyMessage(locale), emptyContext());
    } else if (options.conceptId || options.again) void askTutor(text, options.conceptId);
    else if (!understand(KNOWLEDGE, text, useChat.getState().ctx, env)) void askTutor(text);
    else answer((ctx) => understand(KNOWLEDGE, text, ctx, env) ?? respond(KNOWLEDGE, text, ctx, env));
  };

  const listen = useListen(locale, (words) => ask(words));
  const listening = listen.state === 'listening';

  const close = () => {
    listen.abort();
    hush();
    refocus.current = true;
    setOpen(false);
  };

  const send = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim() || busy) return;
    listen.abort();
    ask(draft);
    setDraft('');
  };

  const pickChip = (id: string) => {
    if (busy) return;
    hush();
    add(message('user', KNOWLEDGE.byId.get(id)?.label[locale] ?? id));
    answer((ctx) => choose(KNOWLEDGE, id, ctx, env));
  };

  const reset = () => {
    startOver();
    listen.abort();
    hello();
    inputRef.current?.focus();
  };

  const switchVoice = () => {
    if (voiceOn) hush();
    setOn(!voiceOn);
  };

  const last = messages[messages.length - 1];
  const resting = last?.from === 'bot' ? last.state : 'idle';
  const state: NovaState = listening ? 'listening' : busy ? 'thinking' : speaking && resting !== 'care' ? 'speaking' : resting;
  const problem = listenText(listen.state);
  const status = problem
    ? t(problem)
    : busy
      ? t(busy === 'looking' ? 'novabot.looking' : 'helpbot.typing')
      : speaking
        ? t('nova.talk.speaking')
        : t(student ? 'novabot.subtitle' : 'helpbot.subtitle');

  const novaPage = pathname.startsWith(NOVA_PAGES);
  const menu = useBottomMenu(pathname, locale, open, owner);
  const room = { '--menu': `${menu}px`, '--lift': `${menu || 72}px` } as CSSProperties;
  const pill = cn(
    'inline-flex min-h-[44px] items-center gap-2 rounded-full bg-brand-50 px-4 py-2 text-left text-base font-semibold text-brand-700 transition-colors duration-fast ease-standard hover:bg-brand-100',
    focusRing,
  );
  const round = cn('inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition duration-fast ease-standard motion-ok:active:scale-95 disabled:opacity-50', focusRing);

  return (
    <>
      {open && (
        <section
          id={panelId}
          ref={panelRef}
          role="dialog"
          aria-labelledby={`${panelId}-title`}
          tabIndex={-1}
          style={room}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              close();
            }
          }}
          className="fixed inset-x-0 bottom-[var(--menu)] top-3 z-40 flex flex-col overflow-hidden rounded-t-xl bg-surface shadow-nova-panel ring-1 ring-line motion-ok:animate-sheet-up md:inset-auto md:bottom-28 md:right-6 md:h-[min(42rem,calc(100dvh-9rem))] md:w-[27rem] md:origin-bottom-right md:rounded-xl md:motion-ok:animate-fx-menu-pop"
        >
          <header className="relative flex items-center gap-3 bg-gradient-to-b from-brand-100 to-brand-50 pb-3 pl-4 pr-2 pt-3">
            <NovaLive state={state} size="md" className="-my-1" />
            <div className="min-w-0 flex-1">
              <h2 id={`${panelId}-title`} className="text-xl font-bold text-ink">
                {t(student ? 'novabot.title' : 'helpbot.title')}
              </h2>
              <p role="status" className="text-base leading-snug text-ink-soft">
                {status}
              </p>
            </div>
            <div className="flex self-start">
              <IconButton label={t('helpbot.reset')} icon={<RotateCcw className="h-5 w-5" />} onClick={reset} />
              <IconButton label={t('helpbot.close')} icon={<X className="h-6 w-6" />} onClick={close} />
            </div>
          </header>

          <div className="flex min-h-[52px] flex-wrap items-center justify-between gap-x-3 border-b border-line px-4 py-1">
            {hasVoice ? (
              <button type="button" role="switch" aria-checked={voiceOn} onClick={switchVoice} className={cn('-ml-2 inline-flex min-h-[44px] items-center gap-3 rounded-lg px-2 text-base font-semibold text-ink', focusRing)}>
                <span aria-hidden className={cn('flex h-7 w-12 items-center rounded-full p-1 transition-colors duration-base', voiceOn ? 'bg-brand-600' : 'bg-ink-soft')}>
                  <span className={cn('h-5 w-5 rounded-full bg-surface shadow-card motion-ok:transition-transform motion-ok:duration-base', voiceOn && 'translate-x-5')} />
                </span>
                {t('novabot.voice')}
              </button>
            ) : (
              <p className="py-2 text-sm text-ink-soft">{t('nova.voice.none')}</p>
            )}
            {speaking && (
              <button type="button" onClick={hush} aria-label={t('nova.talk.stop')} title={t('nova.talk.stop')} className={cn(pill, 'px-4')}>
                <Square aria-hidden className="h-4 w-4 fill-current" />
              </button>
            )}
          </div>

          <div
            role="log"
            aria-label={t('helpbot.log')}
            // Nova reads the answer aloud: a screen reader on top of that would be two voices at once.
            aria-live={voiceActive ? 'off' : 'polite'}
            className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-5"
          >
            {messages.map((m) => (
              <div
                key={m.id}
                ref={m === last ? lastRef : undefined}
                className={cn('flex scroll-my-4 flex-col gap-3', m.from === 'user' ? 'items-end' : 'items-start')}
              >
                <p
                  lang={m.tutor?.locale}
                  className={cn(
                    'whitespace-pre-line px-4 py-3 text-lg [overflow-wrap:anywhere]',
                    m.from === 'user'
                      ? 'max-w-[85%] rounded-xl rounded-br-sm bg-brand-600 text-surface motion-ok:animate-fx-bubble-right'
                      : 'max-w-full rounded-xl rounded-tl-sm bg-surface-sunken text-ink motion-ok:animate-fx-bubble-left',
                  )}
                >
                  <span className="sr-only">{m.from === 'user' ? t('helpbot.you') : t(student ? 'novabot.title' : 'helpbot.bot')}: </span>
                  {m.text}
                </p>
                {m.tutor && (
                  <>
                    <div className="w-full empty:hidden [&_button]:bg-brand-50">
                      <Choices message={m.tutor} disabled={busy !== null || m !== last} onAsk={(text, options) => ask(text, { conceptId: options?.conceptId })} />
                    </div>
                    <div className="w-full [&>section]:mt-0">
                      <WhereFrom message={m.tutor} />
                    </div>
                    {/* The link closes the chat, so the lesson is in view. */}
                    <div className="contents" onClick={(e) => (e.target as HTMLElement).closest('a') && leave()}>
                      <OpenLesson message={m.tutor} className="!ms-0" />
                    </div>
                  </>
                )}
                {m.retry && m === last && !busy && (
                  <button type="button" onClick={() => ask(m.retry ?? '', { again: true })} className={pill}>
                    <RotateCcw aria-hidden className="h-4 w-4 shrink-0" />
                    {t('novabot.again')}
                  </button>
                )}
                {m.actions.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {m.actions.map((a, i) =>
                      a.kind === 'link' ? (
                        <Link key={i} to={a.to} onClick={leave} className={cn(pill, 'bg-brand-600 text-surface hover:bg-brand-700')}>
                          {a.label[locale]}
                          <ArrowRight aria-hidden className="h-4 w-4 shrink-0" />
                        </Link>
                      ) : (
                        <button key={i} type="button" onClick={() => perform(a)} className={cn(pill, 'bg-brand-600 text-surface hover:bg-brand-700')}>
                          {a.label[locale]}
                        </button>
                      ),
                    )}
                  </div>
                )}
              </div>
            ))}
            {busy && (
              <div aria-hidden className="flex w-fit items-center gap-1.5 rounded-xl rounded-tl-sm bg-surface-sunken px-5 py-4">
                {[0, 150, 300].map((d) => (
                  <span key={d} className="h-2.5 w-2.5 rounded-full bg-ink-faint motion-ok:animate-fx-typing" style={{ animationDelay: `${d}ms` }} />
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-line bg-surface px-4 pb-3 pt-3">
            {last?.from === 'bot' && last.chips.length > 0 && !busy && !listening && (
              <ul aria-label={t('helpbot.suggestions')} className="mb-3 flex flex-wrap gap-2">
                {last.chips.map((id) => (
                  <li key={id}>
                    <button type="button" onClick={() => pickChip(id)} className={pill}>
                      {KNOWLEDGE.byId.get(id)?.label[locale] ?? id}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {listening && listen.interim && <p className="mb-2 text-lg font-semibold text-ink">{listen.interim}</p>}
            <form onSubmit={send} className="flex items-center gap-2">
              {student && listen.supported && (
                <button
                  type="button"
                  aria-label={t(listening ? 'nova.listen.done' : 'novabot.mic')}
                  title={t(listening ? 'nova.listen.done' : 'novabot.mic')}
                  disabled={busy !== null}
                  onClick={listening ? listen.stop : listen.start}
                  className={cn(round, listening ? 'bg-danger-700 text-surface' : 'bg-brand-50 text-brand-700 hover:bg-brand-100')}
                >
                  {listening ? <Square aria-hidden className="h-5 w-5 fill-current" /> : <Mic aria-hidden className="h-6 w-6" />}
                </button>
              )}
              <label htmlFor={`${panelId}-input`} className="sr-only">
                {t('helpbot.input')}
              </label>
              <input
                id={`${panelId}-input`}
                ref={inputRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={t('novaui.box.placeholder')}
                autoComplete="off"
                enterKeyHint="send"
                maxLength={300}
                className={cn('min-h-[48px] min-w-0 flex-1 rounded-full border-2 border-line-strong bg-surface px-4 text-lg text-ink placeholder:text-ink-soft', focusRing)}
              />
              <button type="submit" aria-label={t('helpbot.send')} title={t('helpbot.send')} disabled={!draft.trim() || busy !== null} className={cn(round, 'bg-brand-600 text-surface hover:bg-brand-700')}>
                <SendHorizontal aria-hidden className="h-5 w-5" />
              </button>
            </form>
            {student && <p className="mt-2 text-sm text-ink-soft">{t('novaui.honest.short')}</p>}
          </div>
          {student && <MicNotice listen={listen} />}
        </section>
      )}

      <button
        ref={launcherRef}
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={open ? t('helpbot.close') : t('helpbot.open')}
        title={open ? t('helpbot.close') : t('helpbot.open')}
        style={room}
        onClick={() => (open ? close() : setOpen(true))}
        className={cn(
          'fixed bottom-[calc(var(--lift)+0.75rem)] right-3 z-40 inline-flex items-center justify-center rounded-full border-2 border-brand-500 shadow-raised transition duration-fast ease-standard motion-ok:hover:scale-105 md:bottom-6 md:right-6',
          'h-16 w-16 md:h-[4.5rem] md:w-[4.5rem]',
          novaPage && !open && 'hidden',
          open ? 'bg-brand-600 text-surface hover:bg-brand-700 max-md:hidden' : 'bg-surface hover:bg-brand-50',
          focusRing,
        )}
      >
        {open ? <X aria-hidden className="h-6 w-6" /> : <NovaLive state="idle" size="md" className="!h-[3.25rem] !w-[3.25rem] md:!h-14 md:!w-14" />}
      </button>
    </>
  );
}

/** The fixed message for a child who may be hurt, unsafe or very sad, with the helpline as its source. Never cheerful. */
function safetyMessage(locale: Locale): Message {
  const tutor: TutorMessage = {
    id: `safe-${Date.now()}`,
    from: 'tutor',
    text: SAFETY[locale],
    sources: [{ title: HELPLINE_SOURCE[locale], ref: 'lib:child-helpline' }],
    locale,
    feeling: 'care',
  };
  return message('bot', tutor.text, { state: 'care', tutor });
}
