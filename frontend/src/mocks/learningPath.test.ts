import { describe, expect, it } from 'vitest';
import type { LearningPathStep } from '@/types';
import { G6_BY_ID } from './concepts';
import { mockStudentService } from './mockServices';

const subjectOf = (s: LearningPathStep) => G6_BY_ID.get(s.conceptId)?.subject ?? '';
const openIn = (steps: LearningPathStep[], subject: string) => steps.filter((s) => subjectOf(s) === subject && s.status !== 'done' && s.status !== 'locked');
const subjectsOf = (steps: LearningPathStep[]) => [...new Set(steps.map(subjectOf))];

describe('learning path: finishing a step', () => {
  it('starts with exactly one open step in every subject', async () => {
    const steps = await mockStudentService.getLearningPath('u-path-start');
    for (const subject of subjectsOf(steps)) expect(openIn(steps, subject), subject).toHaveLength(1);
  });

  it('moves only that subject forward and never locks the other subjects', async () => {
    const user = 'u-path-one-subject';
    const before = await mockStudentService.getLearningPath(user);
    const step = openIn(before, 'maths')[0];
    await mockStudentService.completePathStep(user, step.id);
    const after = await mockStudentService.getLearningPath(user);

    // Maths: the finished step is done and the very next maths step is now the one open step.
    const mathsBefore = before.filter((s) => subjectOf(s) === 'maths');
    const following = mathsBefore[mathsBefore.findIndex((s) => s.id === step.id) + 1];
    expect(after.find((s) => s.id === step.id)?.status).toBe('done');
    expect(openIn(after, 'maths').map((s) => s.id)).toEqual([following.id]);

    // Every other subject keeps exactly the step it had open before.
    for (const subject of subjectsOf(before).filter((s) => s !== 'maths')) {
      expect(openIn(after, subject).map((s) => s.id), subject).toEqual(openIn(before, subject).map((s) => s.id));
    }
  });

  it('keeps one open step per subject after several steps in different subjects', async () => {
    const user = 'u-path-mixed';
    for (const subject of ['science', 'maths', 'science', 'ict']) {
      const steps = await mockStudentService.getLearningPath(user);
      await mockStudentService.completePathStep(user, openIn(steps, subject)[0].id);
    }
    const steps = await mockStudentService.getLearningPath(user);
    for (const subject of subjectsOf(steps)) expect(openIn(steps, subject).length, subject).toBeLessThanOrEqual(1);
    expect(steps.filter((s) => s.status === 'in_progress')).toHaveLength(0);
  });

  it('refuses to finish a locked step', async () => {
    const user = 'u-path-locked';
    const locked = (await mockStudentService.getLearningPath(user)).find((s) => s.status === 'locked')!;
    await expect(mockStudentService.completePathStep(user, locked.id)).rejects.toThrow(/locked/);
  });
});
