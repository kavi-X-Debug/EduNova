import type { NovaState } from '@/components/ui';

/** Soft fields of colour. They are see-through, so the same ones work on light and dark. Text on them is always `text-ink`. */
export type Tint = 'brand' | 'sky' | 'sun' | 'leaf' | 'bloom';
export const TINT: Record<Tint, string> = {
  brand: 'bg-brand-500/15',
  sky: 'bg-badge-sky-400/20',
  sun: 'bg-badge-sun-400/25',
  leaf: 'bg-badge-leaf-400/25',
  bloom: 'bg-badge-bloom-400/20',
};

const SUBJECT: Record<string, Tint> = { maths: 'brand', science: 'leaf', sinhala: 'sun', english: 'bloom', ict: 'sky' };
export const subjectTint = (subject: string): Tint => SUBJECT[subject] ?? 'brand';

/** The subject of a lesson, from its id (m6-fractions, s6-magnets, si6-nouns, ...). Only used for its colour. */
const PREFIX: Record<string, string> = { m: 'maths', s: 'science', si: 'sinhala', en: 'english', ict: 'ict' };
export const subjectOfConcept = (conceptId: string): string => PREFIX[/^([a-z]+)\d/.exec(conceptId)?.[1] ?? ''] ?? '';

/** The ground under Nova changes colour with the turn, so a child sees whose turn it is. The words always say it too. */
export const STATE_TINT: Record<NovaState, Tint> = {
  idle: 'brand', wave: 'brand', speaking: 'brand', listening: 'sky', care: 'sky', thinking: 'sun', almost: 'sun', puzzled: 'bloom', sleepy: 'bloom', cheer: 'leaf',
};
