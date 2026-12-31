import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, MessageCircleQuestionMark, Pause, Play, RotateCcw, Snail, Undo2, Volume2, VolumeX } from 'lucide-react';
import { useLocation, useParams } from 'react-router-dom';
import { BigActionButton, Button, ButtonLink, IconButton, cn } from '@/components/ui';
import { focusRing } from '@/components/ui/cn';
import { i18n, tk, useLocale, type TKey } from '@/i18n';
import { useAsync } from '@/lib';
import { stopListening } from '@/lib/listen';
import { studentService, type SpokenLesson } from '@/services';
import { KidEmpty, KidError, KidLoading } from '../learnKit/KidState';
import { DOCK } from './Composer';
import { LessonCheck } from './LessonCheck';
import { lessonSteps, showSize, type LessonStep } from './lessonFlow';
import { NovaHill } from './NovaHill';
import { NoVoiceNote } from './NovaVoiceControls';
import { subjectOfConcept, subjectTint } from './tints';
import { TutorChat } from './TutorChat';
import { useNovaVoice } from './useNovaVoice';
import { useTutorChat } from './useTutorChat';
import { WhereFrom } from './WhereFrom';

const HEADING: Record<LessonStep['kind'], TKey> = {
  goal: tk('nova.lesson.goal'),
  part: tk('nova.lesson.part'),
  example: tk('nova.lesson.example'),
  mistake: tk('nova.lesson.mistake'),
  check: tk('nova.lesson.check'),
};
const SHOW = { word: 'text-5xl md:text-6xl', line: 'text-3xl md:text-4xl', long: 'text-2xl md:text-3xl' };
const NORMAL = 0.9;
const SLOW = 0.65;

/** "Explain this lesson": Nova teaches one topic aloud, one idea on each screen. */
export default function LessonPage() {
  const { t, locale } = useLocale();
  const { conceptId = '' } = useParams();
  const from = useLocation().state as { stepId?: string } | null;
  const { data, loading, error, reload } = useAsync(() => studentService.getSpokenLesson(conceptId, locale), [conceptId, locale]);
  const titleKey = `concept.${conceptId}`;
  const title = i18n.exists(titleKey) ? t(titleKey as TKey) : (data?.title ?? t('nova.lesson.title'));

  return (
    <div className="mx-auto -mb-28 flex min-h-[calc(100dvh-9.25rem)] max-w-2xl flex-col md:min-h-[calc(100dvh-5.25rem)]">
      <div className="mb-2 flex items-start gap-1">
        <ButtonLink to="/student/path" state={from} variant="ghost" aria-label={t('kidslearn.path.back')} title={t('kidslearn.path.back')} className="-ms-2 h-12 w-12 shrink-0 !rounded-full !p-0">
          <ArrowLeft aria-hidden className="h-6 w-6" />
        </ButtonLink>
        <h1 className="min-w-0 flex-1 py-2 text-xl font-bold text-ink outline-none [overflow-wrap:anywhere] md:text-2xl">{title}</h1>
      </div>
      {loading && !(data && data.locale === locale) ? (
        <KidLoading />
      ) : error ? (
        <KidError onRetry={reload} />
      ) : data ? (
        <Lesson key={data.conceptId} lesson={data} trailState={from} />
      ) : (
        <KidEmpty
          mood="thinking"
          title={t('nova.lesson.none.title')}
          body={t('nova.lesson.none.body')}
          action={
            <BigActionButton to="/student/tutor" icon={<MessageCircleQuestionMark />} className="self-start">
              {t('kidslearn.path.askNova')}
            </BigActionButton>
          }
        />
      )}
    </div>
  );
}

function Lesson({ lesson, trailState }: { lesson: SpokenLesson; trailState: unknown }) {
  const { t } = useLocale();
  const steps = useMemo(() => lessonSteps(lesson), [lesson]);
  const [at, setAt] = useState(0); // === steps.length when finished
  const [asking, setAsking] = useState(false);
  const [slow, setSlow] = useState(false);
  /** The check on this screen: Nova has stepped to its reply; the child has answered (or looked the answer up). */
  const [check, setCheck] = useState({ started: false, done: false });
  const chat = useTutorChat({ conceptId: lesson.conceptId });
  const voice = useNovaVoice(lesson.locale);
  const { stop } = voice;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const askRef = useRef<HTMLHeadingElement>(null);
  const step = steps[at] as LessonStep | undefined;
  const tint = subjectTint(subjectOfConcept(lesson.conceptId));

  // The child moved to another screen: start at its top, with its heading in focus (this also reads it to a screen reader).
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    window.scrollTo({ top: 0 });
    (asking ? askRef : headingRef).current?.focus({ preventScroll: true });
  }, [at, asking]);
  useEffect(() => stop, [lesson, stop]); // language changed: the old words are gone

  const say = (index: number, slowly = slow) => {
    const next = steps[index];
    if (next && voice.active) voice.speak(next.say, { rate: slowly ? SLOW : NORMAL });
    else voice.stop();
  };
  const go = (index: number) => {
    setAt(index);
    setCheck({ started: false, done: false });
    say(index);
  };
  const toggleSlow = () => {
    setSlow(!slow);
    say(at, !slow);
  };

  if (!step) {
    return (
      <NovaHill state="cheer" tint="leaf" size="xl" className="mt-4" bodyClassName="flex flex-col items-center gap-5 text-center">
        <h2 ref={headingRef} tabIndex={-1} className="text-3xl font-bold text-ink outline-none md:text-4xl">
          {t('kidslearn.greatJob')}
        </h2>
        <p className="text-xl text-ink">{t('nova.lesson.done')}</p>
        <BigActionButton to="/student/path" state={trailState} icon={<ArrowRight />} fullWidth className="sm:max-w-sm">
          {t('kidslearn.path.back')}
        </BigActionButton>
        <Button variant="ghost" size="lg" onClick={() => go(0)} leftIcon={<RotateCcw aria-hidden className="h-5 w-5" />}>
          {t('nova.lesson.restart')}
        </Button>
      </NovaHill>
    );
  }

  const isCheck = step.kind === 'check';
  const show = step.kind === 'part' ? step.show : undefined;
  const small = Boolean(show) || step.say.length > 160; // leave the room to the words
  const mainNext = !isCheck || check.done;
  return (
    <>
      {asking && (
        <div className="flex flex-1 flex-col">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 ref={askRef} tabIndex={-1} className="text-2xl font-bold text-ink outline-none">
              {t('nova.lesson.askTitle')}
            </h2>
            <Button variant="secondary" size="xl" onClick={() => setAsking(false)} leftIcon={<Undo2 aria-hidden className="h-6 w-6" />} className="!rounded-full">
              {t('nova.lesson.return')}
            </Button>
          </div>
          <TutorChat
            chat={chat}
            inLesson
            welcome={() => (
              <NovaHill state="wave" tint={tint}>
                <p className="text-center text-xl font-bold text-ink">{t('nova.lesson.askHello')}</p>
              </NovaHill>
            )}
          />
        </div>
      )}
      {/* Kept in place while the child asks something, so the lesson (and a half-written answer) is still there afterwards. */}
      <div className={asking ? 'hidden' : 'flex flex-1 flex-col'}>
        <Progress current={at + 1} total={steps.length} label={t('nova.lesson.step', { n: at + 1, total: steps.length })} />

        <section aria-labelledby="nova-step" className="flex flex-col gap-5 pb-6 pt-3">
          <NovaHill state={check.started ? undefined : voice.speaking ? 'speaking' : at === 0 ? 'wave' : 'idle'} tint={tint} size={small ? 'md' : 'lg'}>
            <h2 id="nova-step" ref={headingRef} tabIndex={-1} aria-describedby={voice.active ? undefined : 'nova-say'} className="text-center text-lg font-bold text-ink-soft outline-none">
              {t(HEADING[step.kind])}
            </h2>
            {show && (
              <p lang={lesson.locale} className={cn('my-4 text-center font-bold text-ink [overflow-wrap:anywhere]', SHOW[showSize(show)])}>
                {show}
              </p>
            )}
            <p id="nova-say" key={at} lang={lesson.locale} className={cn('mt-3 whitespace-pre-line text-ink [overflow-wrap:anywhere] motion-ok:animate-fx-pop-in', small ? 'text-xl' : 'text-xl font-semibold md:text-2xl md:leading-relaxed')}>
              {step.say}
            </p>
          </NovaHill>

          {isCheck && (
            <LessonCheck
              key={at}
              step={step}
              conceptId={lesson.conceptId}
              voice={{ ...voice, speak: (text) => voice.speak(text, { rate: slow ? SLOW : NORMAL }) }}
              hidden={asking}
              onStart={() => setCheck((c) => ({ ...c, started: true }))}
              onDone={() => setCheck((c) => ({ ...c, done: true }))}
            />
          )}

          {voice.available ? (
            <div className="grid grid-cols-4 gap-1">
              <Tool icon={<RotateCcw />} label={t('nova.lesson.again')} onClick={() => say(at)} disabled={!voice.on} />
              <Tool icon={<Snail />} label={t(slow ? 'nova.lesson.faster' : 'nova.lesson.slower')} onClick={toggleSlow} disabled={!voice.on} />
              <Tool
                icon={voice.paused ? <Play /> : <Pause />}
                label={t(voice.paused ? 'nova.lesson.resume' : 'nova.lesson.pause')}
                onClick={voice.paused ? voice.resume : voice.pause}
                disabled={!voice.speaking && !voice.paused}
              />
              <Tool icon={voice.on ? <Volume2 /> : <VolumeX />} label={t(voice.on ? 'nova.voice.on' : 'nova.voice.off')} onClick={() => voice.setOn(!voice.on)} />
            </div>
          ) : (
            at === 0 && <NoVoiceNote voice={voice} />
          )}
          <Button
            variant="ghost"
            size="xl"
            onClick={() => {
              voice.stop();
              stopListening();
              setAsking(true);
            }}
            leftIcon={<MessageCircleQuestionMark aria-hidden className="h-6 w-6" />}
            className="self-start !px-3 text-left"
          >
            {t('nova.lesson.ask')}
          </Button>
          <WhereFrom message={{ id: 'lesson', sources: [lesson.source], locale: lesson.locale }} className="px-3" />
          <p className="px-3 text-base text-ink-soft">{t('nova.honest')}</p>
        </section>

        {/* Always on the screen, so a child never has to look for the way on. */}
        <div className={cn(DOCK, 'flex items-center gap-3 py-3')}>
          {at > 0 && (
            <IconButton variant="secondary" label={t('nova.lesson.previous')} title={t('nova.lesson.previous')} icon={<ArrowLeft className="h-6 w-6" />} onClick={() => go(at - 1)} className="!h-14 !w-14 shrink-0 !rounded-full" />
          )}
          <BigActionButton icon={<ArrowRight />} variant={mainNext ? 'primary' : 'secondary'} onClick={() => go(at + 1)} className="min-w-0 flex-1 !px-4">
            {t(at === 0 ? 'nova.lesson.start' : 'nova.lesson.next')}
          </BigActionButton>
        </div>
      </div>
    </>
  );
}

/** How far along: one short piece of a line for each screen. The words say it too. */
function Progress({ current, total, label }: { current: number; total: number; label: string }) {
  return (
    <div className="flex items-center gap-3">
      <div role="progressbar" aria-label={label} aria-valuemin={1} aria-valuemax={total} aria-valuenow={current} aria-valuetext={label} className="flex flex-1 gap-1">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} aria-hidden className={cn('h-2 flex-1 rounded-full transition-colors duration-slow motion-reduce:transition-none', i < current ? 'bg-brand-600' : 'bg-line-strong')} />
        ))}
      </div>
      <p aria-hidden className="shrink-0 text-base font-semibold text-ink-soft">{label}</p>
    </div>
  );
}

/** A picture with a short word under it. It keeps its place when it cannot be used, so nothing moves. */
function Tool({ icon, label, onClick, disabled }: { icon: ReactNode; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn('flex min-h-[72px] min-w-0 flex-col items-center gap-1 rounded-lg px-1 py-2 text-center text-base font-semibold leading-tight text-ink transition duration-fast ease-standard hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-40 [&>svg]:h-7 [&>svg]:w-7 [&>svg]:shrink-0 [&>svg]:text-brand-700', focusRing)}
    >
      {icon}
      <span className="max-w-full [overflow-wrap:anywhere]">{label}</span>
    </button>
  );
}
