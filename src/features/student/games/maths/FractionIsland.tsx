import { useEffect, useMemo, useRef, useState } from 'react';
import { Anchor, BookOpenCheck, Lightbulb, RotateCcw, Star } from 'lucide-react';
import { BigActionButton, Card } from '@/components/ui';
import { useGt as useT } from '@/features/student/games/useGt';
import { BigChoiceButton, ChoiceGroup, useGameContext } from '../engine';
import { makeFractionChallenge, makeGuidedChallenge, type FractionChallenge } from './fractionIsland.generator';

type Stage = 'first' | 'support' | 'guided' | 'fresh' | 'recall';
type Support = 'visual' | 'equalParts';

function FractionBars({ challenge, label }: { challenge: FractionChallenge; label: string }) {
  const total = challenge.denominator * challenge.factor;
  const shade = challenge.numerator * challenge.factor;
  const bars = [challenge.denominator, total] as const;
  return (
    <div role="img" aria-label={label} className="grid gap-3 rounded-xl bg-brand-50 p-4 sm:grid-cols-2">
      {bars.map((parts, row) => {
        const shadedParts = row === 0 ? challenge.numerator : shade;
        return (
          <div key={parts} className="flex min-w-0 flex-col gap-2">
            <span aria-hidden className="flex h-12 overflow-hidden rounded-lg border-2 border-brand-700 bg-surface">
              {Array.from({ length: parts }, (_, i) => (
                <span key={i} className={`min-w-0 flex-1 border-r border-surface ${i < shadedParts ? 'bg-accent-500' : 'bg-surface'}`} />
              ))}
            </span>
            <span className="text-center text-lg font-bold text-ink">{shadedParts}/{parts}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Proposal-focused learning loop: diagnose, select a reviewed explanation, guided check, fresh retry and recall. */
export default function FractionIsland({ seed, level }: { seed: string; level: 1 | 2 | 3 }) {
  const t = useT();
  const { reportProgress, complete } = useGameContext();
  const first = useMemo(() => makeFractionChallenge(seed, level, 0), [seed, level]);
  const guided = useMemo(() => makeGuidedChallenge(seed, 0), [seed]);
  const [stage, setStage] = useState<Stage>('first');
  const [support, setSupport] = useState<Support>('visual');
  const [supportChosen, setSupportChosen] = useState(false);
  const [supportTarget, setSupportTarget] = useState(first);
  const [freshIndex, setFreshIndex] = useState(1);
  const fresh = useMemo(() => makeFractionChallenge(seed, level, freshIndex), [seed, level, freshIndex]);
  const recall = useMemo(() => makeFractionChallenge(seed, level, freshIndex + 1), [seed, level, freshIndex]);
  const [selected, setSelected] = useState<string>();
  const [independentCorrect, setIndependentCorrect] = useState(0);
  const [outcome, setOutcome] = useState<'right' | 'wrong'>();
  const furthestProgress = useRef(0);
  const advanceProgress = (progress: number) => {
    if (progress <= furthestProgress.current) return;
    furthestProgress.current = progress;
    reportProgress(progress, 4);
  };
  useEffect(() => reportProgress(0, 4), [reportProgress]);

  const challenge = stage === 'first' ? first : stage === 'guided' ? guided : stage === 'fresh' ? fresh : recall;
  const question = stage === 'first'
    ? t('games.maths.fractionIsland.firstQuestion', { numerator: first.numerator, denominator: first.denominator })
    : stage === 'guided'
      ? t('games.maths.fractionIsland.guidedQuestion', { numerator: guided.numerator, denominator: guided.denominator })
      : t('games.maths.fractionIsland.retryQuestion', { numerator: challenge.numerator, denominator: challenge.denominator });

  const choose = (answer: string) => {
    setSelected(answer);
    const right = answer === challenge.answer;
    setOutcome(right ? 'right' : 'wrong');
    if (right && (stage === 'first' || stage === 'fresh' || stage === 'recall')) setIndependentCorrect((n) => n + 1);
    if ((stage === 'first' || stage === 'fresh') && !right) {
      setSupportTarget(challenge);
      const chosenNumerator = Number(answer.split('/')[0]);
      const correctNumerator = Number(challenge.answer.split('/')[0]);
      setSupport(chosenNumerator > correctNumerator ? 'visual' : 'equalParts');
      setSupportChosen(false);
      if (stage === 'fresh') setFreshIndex((n) => n + 1);
      setStage('support');
    }
  };

  const finishRecall = () => complete({ correct: independentCorrect, total: 3 });

  if (stage === 'support') {
    return (
      <section className="flex flex-col gap-5" aria-labelledby="fraction-island-support">
        <Card className="flex flex-col gap-4 p-4 md:p-6">
          <h2 id="fraction-island-support" className="text-2xl font-bold text-ink">{t('games.maths.fractionIsland.supportTitle')}</h2>
          {!supportChosen && <p className="text-lg text-ink">{t('games.maths.fractionIsland.supportChoice')}</p>}
          {supportChosen && <p className="text-lg text-ink">{t(support === 'visual' ? 'games.maths.fractionIsland.visualExplain' : 'games.maths.fractionIsland.equalPartsExplain', { numerator: supportTarget.numerator, denominator: supportTarget.denominator, factor: supportTarget.factor, answer: supportTarget.answer })}</p>}
          {supportChosen && support === 'visual' && <FractionBars challenge={supportTarget} label={t('games.maths.fractionIsland.visualLabel', { numerator: supportTarget.numerator, denominator: supportTarget.denominator, answer: supportTarget.answer })} />}
          <div className="grid gap-3 sm:grid-cols-2">
            {!supportChosen && <>
              <BigActionButton icon={<Lightbulb />} onClick={() => { setSupport('visual'); setSupportChosen(true); }}>
                {t('games.maths.fractionIsland.visualStyle')}
              </BigActionButton>
              <BigActionButton variant="secondary" icon={<BookOpenCheck />} onClick={() => { setSupport('equalParts'); setSupportChosen(true); }}>
                {t('games.maths.fractionIsland.partsStyle')}
              </BigActionButton>
            </>}
            {supportChosen && <BigActionButton icon={<Lightbulb />} onClick={() => { setOutcome(undefined); setSelected(undefined); advanceProgress(freshIndex > 1 ? 2 : 1); setStage('guided'); }}>
              {t('games.maths.fractionIsland.startGuided')}
            </BigActionButton>}
          </div>
        </Card>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-5" aria-labelledby="fraction-island-question">
      <Card className="flex flex-col gap-5 p-4 md:p-6">
        <div className="flex items-start gap-3 rounded-xl bg-success-50 p-4">
          <Anchor aria-hidden className="mt-1 h-7 w-7 shrink-0 text-success-700" />
          <div>
            <p className="text-lg font-bold text-success-700">{t('games.maths.fractionIsland.bridgeTitle')}</p>
            <p className="text-lg text-ink">{t('games.maths.fractionIsland.bridgeBody')}</p>
          </div>
        </div>
        <h2 id="fraction-island-question" className="text-2xl font-bold text-ink">{question}</h2>
        <ChoiceGroup label={question}>
          {challenge.options.map((option) => (
            <BigChoiceButton key={option} disabled={Boolean(outcome)} state={!outcome ? 'idle' : option === challenge.answer ? 'right' : option === selected ? 'wrong' : 'dim'} onClick={() => choose(option)}>
              {option}
            </BigChoiceButton>
          ))}
        </ChoiceGroup>
        {outcome && (
          <div role="status" aria-live="polite" className="flex flex-col gap-3 rounded-xl border-2 border-brand-100 bg-brand-50 p-4">
            <p className="text-lg font-bold text-ink">{outcome === 'right' ? t('games.maths.fractionIsland.correct') : t('games.maths.fractionIsland.tryAgain')}</p>
            {stage === 'guided' && outcome === 'wrong' ? (
              <p className="text-lg text-ink">{t('games.maths.fractionIsland.guidedHint', { answer: guided.answer })}</p>
            ) : null}
            {stage === 'guided' && outcome === 'wrong' && (
              <BigActionButton icon={<RotateCcw />} onClick={() => { setOutcome(undefined); setSelected(undefined); }}>
                {t('games.maths.fractionIsland.tryAgainButton')}
              </BigActionButton>
            )}
            {stage === 'guided' && outcome === 'right' && (
              <BigActionButton icon={<Anchor />} onClick={() => { setOutcome(undefined); setSelected(undefined); advanceProgress(2); setStage('fresh'); }}>
                {t('games.maths.fractionIsland.retryBridge')}
              </BigActionButton>
            )}
            {stage === 'first' && outcome === 'right' && (
              <BigActionButton icon={<Anchor />} onClick={() => { setOutcome(undefined); setSelected(undefined); advanceProgress(2); setStage('fresh'); }}>
                {t('games.maths.fractionIsland.continue')}
              </BigActionButton>
            )}
            {stage === 'fresh' && outcome === 'right' && (
              <BigActionButton icon={<Star />} onClick={() => { setOutcome(undefined); setSelected(undefined); advanceProgress(3); setStage('recall'); }}>
                {t('games.maths.fractionIsland.recall')}
              </BigActionButton>
            )}
            {stage === 'recall' && (
              <>
                <p className="text-lg text-ink">{t(outcome === 'right' ? 'games.maths.fractionIsland.recallSuccess' : 'games.maths.fractionIsland.recallTryAgain')}</p>
                <BigActionButton icon={<Star />} onClick={finishRecall}>{t('games.maths.fractionIsland.finish')}</BigActionButton>
              </>
            )}
          </div>
        )}
      </Card>
    </section>
  );
}
