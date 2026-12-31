import type { AdminService } from '@/services/admin';
import type { AuthService } from '@/services/auth';
import type { StudentProfile, StudentService } from '@/services/student';
import type { TeacherService } from '@/services/teacher';
import type { ExamReport, LearningPathStep, Mastery, Quest, RevisionItem } from '@/types';
import { makeMastery } from '@/lib/mastery';
import { INTERVALS } from './learning';
import { listStats, recordGame } from './games';
import { DAY } from './rng';
import { clone, orEmpty, simulate } from './config';
import { CONCEPTS, G6_BY_ID, MVP_GRADE, SUBJECTS } from './concepts';
import { CURRICULUM, QUESTIONS, isCorrect } from './content';
import { TUTOR_FALLBACK, TUTOR_TOPICS } from './tutorContent';
import { buildExamReports, buildMastery, buildPath, buildQuests, buildRevisionQueue, conceptsForGrade } from './learning';
import { currentActor, setActor } from './session';
import { InvalidInputError, MAX_QUESTION, isRecord, num, requireInt, requireOneOf } from './validate';
import { ALL_USERS, CLASS_DEFS, TEACHERS, buildAuditEvents, buildClassSummary, buildStudentRows, demoUserFor, findUser } from './people';

// ---------- in-memory state (resets on reload; swap for a real backend later) ----------
const masteryStore = new Map<string, Mastery[]>();
const pathStore = new Map<string, LearningPathStep[]>();
const questStore = new Map<string, Quest[]>();
const examStore = new Map<string, ExamReport[]>();
const revisionStore = new Map<string, RevisionItem[]>();
const PROFILE_KEY = 'edunova.mock.profile.';
const profileStore = new Map<string, StudentProfile>();
const curriculum = clone(CURRICULUM);
const audit = buildAuditEvents();

function gradeOf(userId: string): number {
  return findUser(userId)?.grade ?? MVP_GRADE;
}
/** Classmates share a teaching pace, so mastery and path are seeded by class. */
function cohortOf(userId: string): string {
  return findUser(userId)?.classIds?.[0] ?? userId;
}
function masteryOf(userId: string): Mastery[] {
  let m = masteryStore.get(userId);
  if (!m) masteryStore.set(userId, (m = buildMastery(userId, cohortOf(userId))));
  return m;
}
function memo<T>(store: Map<string, T>, userId: string, make: () => T): T {
  let v = store.get(userId);
  if (v === undefined) store.set(userId, (v = make()));
  return v;
}

/** A profile only counts if every field is valid, whether it comes from a form or from browser storage. */
function toProfile(v: unknown): StudentProfile | null {
  if (!isRecord(v) || !Array.isArray(v.subjects)) return null;
  const { locale } = v;
  if (locale !== 'en' && locale !== 'si' && locale !== 'ta') return null;
  const chosen = v.subjects;
  return { grade: num(v.grade, 1, 13, MVP_GRADE), subjects: SUBJECTS.filter((s) => chosen.includes(s)), locale };
}

export const mockAuthService: AuthService = {
  signIn: (email, role) =>
    simulate(() => {
      const user = demoUserFor(email, role);
      setActor(user);
      return clone(user);
    }),
  signOut: () => simulate(() => setActor(null)),
  currentUser: () => simulate(() => clone(currentActor())),
};

export const mockStudentService: StudentService = {
  listConcepts: (subject) =>
    simulate(() => clone(CONCEPTS.filter((c) => !subject || c.subject === subject))),

  getMastery: (userId) => simulate(() => clone(orEmpty(masteryOf(userId)))),

  getDiagnosticQuestions: (userId) =>
    simulate(() => {
      const subjectOf = new Map(conceptsForGrade(gradeOf(userId)).map((c) => [c.id, c.subject]));
      // Easiest first within each subject, then one per subject in turn (max 10).
      const queues = SUBJECTS.map((s) =>
        QUESTIONS.filter((q) => subjectOf.get(q.conceptId) === s).sort((a, b) => a.difficulty - b.difficulty),
      );
      const picked: typeof QUESTIONS = [];
      for (let round = 0; picked.length < 10 && queues.some((q) => q.length > round); round++)
        for (const q of queues) if (q[round] && picked.length < 10) picked.push(q[round]);
      return clone(picked);
    }),

  submitQuiz: (attempt) =>
    simulate(() => {
      // Marks are worked out here, never taken from the caller. One answer per known question.
      const seen = new Set<string>();
      const answers = attempt.answers
        .filter((a) => QUESTIONS.some((q) => q.id === a.questionId) && !seen.has(a.questionId) && seen.add(a.questionId))
        .map((a) => ({ questionId: a.questionId, response: a.response.slice(0, 200), correct: isCorrect(a.questionId, a.response.slice(0, 200)) }));
      // Nudge mastery for each answered concept (EMA), so dashboards reflect the attempt.
      const mastery = masteryOf(attempt.userId);
      const now = new Date().toISOString();
      for (const a of answers) {
        const q = QUESTIONS.find((x) => x.id === a.questionId);
        if (!q) continue;
        const i = mastery.findIndex((m) => m.conceptId === q.conceptId);
        const prev = i >= 0 ? mastery[i].level : 0.3;
        const next = makeMastery(q.conceptId, prev * 0.7 + (a.correct ? 1 : 0) * 0.3, now);
        if (i >= 0) mastery[i] = next;
        else mastery.push(next);
      }
      return clone({ ...attempt, answers, submittedAt: attempt.submittedAt ?? now });
    }),

  getLearningPath: (userId) =>
    simulate(() => clone(orEmpty(memo(pathStore, userId, () => buildPath(userId, cohortOf(userId)))))),

  askTutor: (_userId, text, locale) =>
    simulate(() => {
      if (!text.trim() || text.length > MAX_QUESTION) throw new InvalidInputError('Question is empty or too long');
      // Answer and source titles come back in the requested language (en fallback).
      const lang = locale in TUTOR_FALLBACK ? locale : 'en';
      const topic = TUTOR_TOPICS.find((t) => t.match.test(text));
      const answer = topic ? topic.answers(lang) : TUTOR_FALLBACK[lang];
      // Contract: AI answers ALWAYS carry sources.
      const sources = answer.sources.length ? answer.sources : TUTOR_FALLBACK[lang].sources;
      return { id: `tm-${Date.now()}`, from: 'tutor' as const, text: answer.text, sources: clone(sources), locale: lang };
    }),

  // Lessons live on the tutor server (docs/TUTOR.md). Without it there is no spoken lesson; the page offers the chat.
  getSpokenLesson: () => simulate(() => null),

  listExamReports: (userId) =>
    simulate(() => clone(orEmpty(memo(examStore, userId, () => buildExamReports(userId, masteryOf(userId)))))),

  listQuests: (userId) => simulate(() => clone(orEmpty(memo(questStore, userId, () => buildQuests(userId))))),

  completeMission: (userId, missionId) =>
    simulate(() => {
      const quests = memo(questStore, userId, () => buildQuests(userId));
      for (const q of quests) {
        const m = q.missions.find((x) => x.id === missionId || x.id.endsWith(`:${missionId}`));
        if (m) {
          m.progress = m.target;
          m.done = true;
          if (q.missions.every((x) => x.done)) q.status = 'complete';
          return clone(m);
        }
      }
      throw new Error(`Mission not found: ${missionId}`);
    }),

  getRevisionQueue: (userId) =>
    simulate(() => clone(orEmpty(memo(revisionStore, userId, () => buildRevisionQueue(userId, masteryOf(userId)))))),

  recordReview: (userId, revisionItemId, quality) =>
    simulate(() => {
      requireInt(quality, 0, 5, 'Recall quality');
      const queue = memo(revisionStore, userId, () => buildRevisionQueue(userId, masteryOf(userId)));
      const item = queue.find((r) => r.id === revisionItemId);
      if (!item) throw new Error(`Revision item not found: ${revisionItemId}`);
      const pos = INTERVALS.indexOf(item.intervalDays);
      const idx = quality >= 3 ? Math.min(INTERVALS.length - 1, Math.max(0, pos) + 1) : 0; // recalled: next interval; forgot: restart
      item.intervalDays = INTERVALS[idx];
      item.dueAt = new Date(Date.now() + item.intervalDays * DAY).toISOString();
      queue.sort((a, b) => a.dueAt.localeCompare(b.dueAt));
      return clone(item);
    }),

  completePathStep: (userId, stepId) =>
    simulate(() => {
      const steps = memo(pathStore, userId, () => buildPath(userId, cohortOf(userId)));
      const step = steps.find((s) => s.id === stepId);
      if (!step) throw new Error(`Path step not found: ${stepId}`);
      if (step.status === 'locked') throw new Error(`Path step is locked: ${stepId}`);
      step.status = 'done';
      // Same rule as buildPath: each subject has its own trail, and in it the first unfinished step is 'next' and
      // the rest are locked. Finishing a step only moves its own subject forward; other subjects keep their place.
      const subjectOf = (s: LearningPathStep) => G6_BY_ID.get(s.conceptId)?.subject;
      const subject = subjectOf(step);
      steps
        .filter((s) => s.status !== 'done' && subjectOf(s) === subject)
        .forEach((s, i) => (s.status = i === 0 ? 'next' : 'locked'));
      return clone(step);
    }),

  recordGamePlay: (userId, gameId, input) => simulate(() => clone(recordGame(userId, gameId, input, masteryOf(userId)))),

  listGameStats: (userId) => simulate(() => clone(orEmpty(listStats(userId)))),

  getProfile: (userId) =>
    simulate(() => {
      const mem = profileStore.get(userId);
      if (mem) return clone(mem);
      try {
        const raw = window.localStorage.getItem(PROFILE_KEY + userId);
        return raw ? toProfile(JSON.parse(raw)) : null;
      } catch {
        return null;
      }
    }),

  saveProfile: (userId, profile) =>
    simulate(() => {
      const valid = toProfile(profile);
      if (!valid) throw new InvalidInputError('Profile is not valid');
      profileStore.set(userId, valid);
      try {
        window.localStorage.setItem(PROFILE_KEY + userId, JSON.stringify(valid));
      } catch {
        /* storage unavailable */
      }
      return clone(valid);
    }),
};

export const mockTeacherService: TeacherService = {
  listClasses: (teacherId) =>
    simulate(() => {
      const teacher = TEACHERS.find((t) => t.id === teacherId);
      const ids = teacher?.classIds ?? []; // unknown teacher: no classes
      return clone(orEmpty(CLASS_DEFS.filter((c) => ids.includes(c.id)).map((c) => buildClassSummary(c, masteryOf))));
    }),
  getStudent: (studentId) =>
    simulate(() => {
      const u = findUser(studentId);
      const row = u?.classIds && buildStudentRows(u.classIds[0], masteryOf).find((r) => r.id === studentId);
      if (!row) throw new Error(`Student not found: ${studentId}`);
      return clone(row);
    }),
  getClass: (classId) =>
    simulate(() => {
      const def = CLASS_DEFS.find((c) => c.id === classId);
      if (!def) throw new Error(`Class not found: ${classId}`);
      return clone(buildClassSummary(def, masteryOf));
    }),
  listStudents: (classId) => simulate(() => clone(orEmpty(buildStudentRows(classId, masteryOf)))),
};

export const mockAdminService: AdminService = {
  listUsers: () => simulate(() => clone(orEmpty(ALL_USERS))),
  listCurriculum: () => simulate(() => clone(orEmpty(curriculum))),
  updateCurriculumStatus: (id, status) =>
    simulate(() => {
      requireOneOf(status, ['draft', 'in_review', 'published'], 'status');
      const doc = curriculum.find((d) => d.id === id);
      if (!doc) throw new Error(`Curriculum doc not found: ${id}`);
      doc.status = status;
      doc.updatedAt = new Date().toISOString();
      audit.unshift({ id: `aud-${Date.now()}`, actorId: currentActor()?.id ?? 'unknown', action: `curriculum.${status}`, target: id, at: doc.updatedAt });
      return clone(doc);
    }),
  listAuditEvents: () => simulate(() => clone(orEmpty(audit))),
};
