import type { GameLevel } from '@/types';
import { createRng, type Rng } from '../engine/rng';

export interface FractionChallenge {
  numerator: number;
  denominator: number;
  factor: number;
  options: string[];
  answer: string;
}

const PAIRS: Record<GameLevel, [number, number][]> = {
  1: [[1, 2], [1, 3], [2, 3], [1, 4]],
  2: [[2, 5], [3, 4], [2, 3], [3, 5]],
  3: [[3, 7], [4, 5], [5, 6], [3, 8]],
};

function format(numerator: number, denominator: number): string {
  return `${numerator}/${denominator}`;
}

/** Seeded, original equivalent-fraction challenge. The index rotates through fresh base fractions and factors. */
export function makeFractionChallenge(seed: string, level: GameLevel, index: number): FractionChallenge {
  const rng = createRng(`${seed}:fraction-island:${level}:${index}`);
  const pairs = PAIRS[level];
  const [numerator, denominator] = pairs[index % pairs.length];
  const factors = level === 1 ? [2, 3] : level === 2 ? [2, 3, 4] : [2, 3, 5];
  const factor = factors[Math.floor(rng.next() * factors.length)];
  const top = numerator * factor;
  const bottom = denominator * factor;
  const answer = format(top, bottom);
  const distractors = [
    format(top + 1, bottom),
    format(top, bottom + factor),
    format(numerator, bottom),
    format(top - 1, bottom),
  ].filter((value) => value !== answer);
  const unique = [...new Set(distractors)];
  const options = rng.shuffle([answer, ...unique.slice(0, 3)]);
  return { numerator, denominator, factor, options, answer };
}

/** Small guided check shown after the learner chooses a support style. */
export function makeGuidedChallenge(seed: string, index: number): FractionChallenge {
  const rng: Rng = createRng(`${seed}:fraction-island:guided:${index}`);
  const [numerator, denominator] = [[1, 2], [1, 3], [2, 3]][index % 3];
  const factor = 2;
  const answer = format(numerator * factor, denominator * factor);
  const options = rng.shuffle([answer, format(numerator, denominator * factor), format(numerator * factor + 1, denominator * factor), format(numerator * factor, denominator * factor + 1)]);
  return { numerator, denominator, factor, options, answer };
}
