import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@/types';
import { guardAdmin, guardProfile, guardRewards, guardStudent, guardTeacher } from './access';
import { recordGame, restoreGames } from './games';
import { mockAdminService, mockStudentService, mockTeacherService } from './mockServices';
import { ADMINS, STUDENTS, TEACHERS } from './people';
import { mockProfileService } from './profile';
import { mockRewardsService, restoreRewards, type State } from './rewards';
import { currentActor } from './session';

const pupil = STUDENTS[0]; // class 6A
const classmate = STUDENTS[1];
const otherTeacher = TEACHERS[1]; // class 6B only
const ownTeacher = TEACHERS[0];
const admin = ADMINS[0];

let actor: User | null;
const who = () => actor;
const student = guardStudent(mockStudentService, who);
const teacher = guardTeacher(mockTeacherService, who);
const adminSvc = guardAdmin(mockAdminService, who);
const profile = guardProfile(mockProfileService, who);
const rewards = guardRewards(mockRewardsService, who);
const no = { name: 'AccessDeniedError' };

beforeEach(() => {
  actor = null;
});

describe('access rules', () => {
  it('signed out: everything is refused', async () => {
    await expect(student.listConcepts()).rejects.toMatchObject(no);
    await expect(teacher.listStudents('class-6a')).rejects.toMatchObject(no);
    await expect(adminSvc.listUsers()).rejects.toMatchObject(no);
  });
  it('a student reaches only their own data', async () => {
    actor = pupil;
    await expect(student.getMastery(pupil.id)).resolves.toBeInstanceOf(Array);
    await expect(student.getMastery(classmate.id)).rejects.toMatchObject(no);
    await expect(student.submitQuiz({ id: 'a', quizId: 'q', userId: classmate.id, startedAt: '', answers: [] })).rejects.toMatchObject(no);
    await expect(student.askTutor(classmate.id, 'q', 'en', { history: [] })).rejects.toMatchObject(no);
    await expect(rewards.getSummary(classmate.id)).rejects.toMatchObject(no);
    await expect(profile.updateProfile(classmate.id, { displayName: 'x' })).rejects.toMatchObject(no);
    await expect(teacher.getStudent(pupil.id)).rejects.toMatchObject(no); // carries the wellbeing prompt
    await expect(adminSvc.listAuditEvents()).rejects.toMatchObject(no);
  });
  it('a teacher reaches only their own classes, and cannot act as a student', async () => {
    actor = ownTeacher;
    await expect(teacher.getStudent(pupil.id)).resolves.toMatchObject({ id: pupil.id });
    await expect(student.getMastery(pupil.id)).resolves.toBeInstanceOf(Array);
    await expect(student.getSpokenLesson('m6-fractions', 'en')).rejects.toMatchObject(no);
    await expect(student.getProfile(pupil.id)).rejects.toMatchObject(no);
    actor = otherTeacher;
    await expect(teacher.listStudents('class-6a')).rejects.toMatchObject(no);
    await expect(teacher.getStudent(pupil.id)).rejects.toMatchObject(no);
    await expect(teacher.listClasses(ownTeacher.id)).rejects.toMatchObject(no);
    await expect(rewards.getBadgeCount(pupil.id)).rejects.toMatchObject(no);
  });
  it('an admin manages users but cannot open a child record', async () => {
    actor = admin;
    await expect(adminSvc.listUsers()).resolves.toBeInstanceOf(Array);
    await expect(teacher.listStudents('class-6a')).rejects.toMatchObject(no);
    await expect(student.getMastery(pupil.id)).rejects.toMatchObject(no);
  });
  it('editing the stored account cannot change its role or invent a user', () => {
    let stored = JSON.stringify({ ...pupil, role: 'admin', classIds: ['class-6b'] });
    vi.stubGlobal('window', { localStorage: { getItem: () => stored } });
    expect(currentActor()).toMatchObject({ id: pupil.id, role: 'student', classIds: pupil.classIds });
    stored = JSON.stringify({ id: 'root', role: 'admin' });
    expect(currentActor()).toBeNull();
    vi.unstubAllGlobals();
  });
});

describe('stored and submitted data', () => {
  it('damaged or edited game progress is dropped or brought into range', () => {
    const at = '2026-01-01T00:00:00.000Z';
    const s = restoreGames({
      stats: { ok: { subject: 'maths', plays: -4, bestStars: 99, lastStars: 2, lastPlayedAt: at }, bad: { subject: 'hacking' }, '../x': {} },
      nudged: { 'm6-frac': 50 },
    });
    expect(s.stats).toEqual({ ok: { gameId: 'ok', subject: 'maths', plays: 1, bestStars: 3, lastStars: 2, lastPlayedAt: at } });
    expect(s.nudged['m6-frac']).toBe(0.15);
    expect(restoreGames('garbage')).toEqual({ stats: {}, nudged: {} });
  });
  it('edited rewards cannot add unknown badges, endless points or a frozen streak', () => {
    const r = restoreRewards({ xp: 1e99, streak: 3.7, freezes: 50, lastDay: '2999-01-01', earned: { fake: '2026-01-01', 'first-lesson': '2026-01-01' } }, { xp: 0 } as State);
    expect(r).toMatchObject({ xp: 10_000_000, streak: 3, freezes: 2, lastDay: null, earned: { 'first-lesson': '2026-01-01' } });
  });
  it('impossible submissions are refused', async () => {
    const play = { stars: 3, correct: 9, total: 5, durationSec: 1, conceptIds: [], subject: 'maths', level: 1 } as const;
    expect(() => recordGame(pupil.id, 'g', { ...play, conceptIds: [] }, [])).toThrow(/Correct answers/);
    await expect(mockStudentService.recordReview(pupil.id, 'x', 99)).rejects.toThrow(/Recall quality/);
    await expect(mockStudentService.askTutor(pupil.id, 'x'.repeat(501), 'en')).rejects.toThrow(/too long/);
  });
  it('a profile update keeps known fields only', async () => {
    const p = await mockProfileService.updateProfile(pupil.id, { displayName: '  Ka\u202Esun ', role: 'admin', userId: 'adm-001' } as never);
    expect(p).toMatchObject({ userId: pupil.id, displayName: 'Kasun' });
    expect(p).not.toHaveProperty('role');
  });
});
