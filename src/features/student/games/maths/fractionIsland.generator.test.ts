import { describe, expect, it } from 'vitest';
import { makeFractionChallenge, makeGuidedChallenge } from './fractionIsland.generator';

describe('Fraction Island question generator', () => {
  it('is repeatable for the same seed, level, and challenge index', () => {
    expect(makeFractionChallenge('test-seed', 2, 3)).toEqual(makeFractionChallenge('test-seed', 2, 3));
    expect(makeGuidedChallenge('test-seed', 1)).toEqual(makeGuidedChallenge('test-seed', 1));
  });

  it.each([1, 2, 3] as const)('makes a valid challenge at level %s', (level) => {
    const round = makeFractionChallenge('test-seed', level, 0);
    expect(round.options).toHaveLength(4);
    expect(new Set(round.options).size).toBe(4);
    expect(round.options).toContain(round.answer);
    const [n, d] = round.answer.split('/').map(Number);
    expect(n * round.denominator).toBe(d * round.numerator);
  });

  it('uses a different base fraction for a fresh retry variant', () => {
    const first = makeFractionChallenge('test-seed', 1, 0);
    const retry = makeFractionChallenge('test-seed', 1, 1);
    expect([retry.numerator, retry.denominator]).not.toEqual([first.numerator, first.denominator]);
  });
});
