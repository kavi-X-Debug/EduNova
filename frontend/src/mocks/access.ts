/**
 * Who may call what. This mirrors the row-level security in supabase/migrations, so the app is built and tested
 * against the same rules the real backend enforces. In the browser it is a safety net, not a security boundary.
 */
import type { AdminService } from '@/services/admin';
import type { ProfileService } from '@/services/profile';
import type { RewardsService } from '@/services/rewards';
import type { StudentService } from '@/services/student';
import type { TeacherService } from '@/services/teacher';
import type { Role, User } from '@/types';
import { findUser } from './people';

export class AccessDeniedError extends Error {
  constructor(method: string) {
    super(`Access denied: ${method}`);
    this.name = 'AccessDeniedError';
  }
}

export type GetActor = () => User | null;
type AnyFn = (...args: never[]) => Promise<unknown>;
/** One rule per method. A method added to a service without a rule does not compile. */
type Rules<T> = { [K in keyof T]: T[K] extends (...args: infer A) => unknown ? (actor: User, ...args: A) => boolean : never };

function guard<T extends object>(base: T, getActor: GetActor, rules: Rules<T>): T {
  const out = {} as Record<string, unknown>;
  for (const name of Object.keys(rules)) {
    const rule = rules[name as keyof T] as (actor: User, ...args: never[]) => boolean;
    const method = base[name as keyof T] as unknown as AnyFn;
    out[name] = async (...args: never[]) => {
      const actor = getActor();
      if (!actor || !rule(actor, ...args)) throw new AccessDeniedError(name);
      return method(...args);
    };
  }
  return out as T;
}

const is = (actor: User, role: Role) => actor.role === role;
const self = (actor: User, userId: string) => actor.id === userId;
const ownStudent = (actor: User, userId: string) => is(actor, 'student') && self(actor, userId);
const teaches = (actor: User, classId: string) => is(actor, 'teacher') && (actor.classIds ?? []).includes(classId);
const teachesStudent = (actor: User, studentId: string) => {
  const student = findUser(studentId);
  return student?.role === 'student' && (student.classIds ?? []).some((c) => teaches(actor, c));
};

export const guardStudent = (base: StudentService, getActor: GetActor): StudentService =>
  guard<StudentService>(base, getActor, {
    listConcepts: () => true,
    getMastery: (a, id) => ownStudent(a, id) || teachesStudent(a, id),
    getDiagnosticQuestions: ownStudent,
    submitQuiz: (a, attempt) => ownStudent(a, attempt.userId),
    getLearningPath: ownStudent,
    askTutor: ownStudent,
    getSpokenLesson: (a) => is(a, 'student'),
    listExamReports: ownStudent,
    listQuests: ownStudent,
    completeMission: ownStudent,
    getRevisionQueue: ownStudent,
    recordReview: ownStudent,
    completePathStep: ownStudent,
    recordGamePlay: ownStudent,
    listGameStats: ownStudent,
    getProfile: ownStudent,
    saveProfile: ownStudent,
  });

export const guardTeacher = (base: TeacherService, getActor: GetActor): TeacherService =>
  guard<TeacherService>(base, getActor, {
    listClasses: (a, teacherId) => is(a, 'teacher') && self(a, teacherId),
    listStudents: teaches,
    getStudent: teachesStudent,
    getClass: teaches,
  });

export const guardAdmin = (base: AdminService, getActor: GetActor): AdminService =>
  guard<AdminService>(base, getActor, {
    listUsers: (a) => is(a, 'admin'),
    listCurriculum: (a) => is(a, 'admin'),
    updateCurriculumStatus: (a) => is(a, 'admin'),
    listAuditEvents: (a) => is(a, 'admin'),
  });

export const guardProfile = (base: ProfileService, getActor: GetActor): ProfileService =>
  guard<ProfileService>(base, getActor, { getProfile: self, updateProfile: self, changePassword: self });

export const guardRewards = (base: RewardsService, getActor: GetActor): RewardsService =>
  guard<RewardsService>(base, getActor, {
    getSummary: ownStudent,
    listBadges: ownStudent,
    listRecentBadges: ownStudent,
    getBadgeCount: (a, id) => ownStudent(a, id) || teachesStudent(a, id),
    recordEvent: ownStudent,
  });
