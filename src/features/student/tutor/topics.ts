import type { LearningPathStep } from '@/types';

/** The topics the child is on now: one for each subject, those already started first. */
export function currentTopics(steps: readonly LearningPathStep[], max = 5): string[] {
  const open = [...steps.filter((s) => s.status === 'in_progress'), ...steps.filter((s) => s.status === 'next')];
  return [...new Set(open.map((s) => s.conceptId))].slice(0, max);
}
