import type { GamePlayInput, GameStat, Locale, Concept, ExamReport, LearningPathStep, Mastery, Mission, Question, QuizAttempt, Quest, RevisionItem, TutorMessage } from '@/types';
import type { SpokenLesson, TutorTurn } from '../../shared/tutor';

export type { SpokenLesson, TutorTurn };
/** What the tutor may know besides the question. Never put the child's name, id or email in it. */
export interface TutorContext {
  /** Set when the child is inside a lesson. */
  conceptId?: string;
  /** Earlier messages, most recent last. Only the last 8 are sent. */
  history?: TutorTurn[];
}
export interface StudentProfile { grade: number; subjects: string[]; locale: Locale }
export interface StudentService {
  listConcepts(subject?: string): Promise<Concept[]>;
  getMastery(userId: string): Promise<Mastery[]>;
  getDiagnosticQuestions(userId: string): Promise<Question[]>;
  submitQuiz(attempt: QuizAttempt): Promise<QuizAttempt>;
  getLearningPath(userId: string): Promise<LearningPathStep[]>;
  /** `locale` is the UI language: the reply text AND source titles must be written in it (LLM: pass it in the system prompt). `sources` must be non-empty. */
  askTutor(userId: string, text: string, locale: Locale, context?: TutorContext): Promise<TutorMessage>;
  /** The lesson Nova teaches aloud for one concept, or null when there is none (or the tutor server is not running). */
  getSpokenLesson(conceptId: string, locale: Locale): Promise<SpokenLesson | null>;
  listExamReports(userId: string): Promise<ExamReport[]>;
  listQuests(userId: string): Promise<Quest[]>;
  completeMission(userId: string, missionId: string): Promise<Mission>;
  getRevisionQueue(userId: string): Promise<RevisionItem[]>;
  /** quality 0-5 (>=3 = recalled). Reschedules by spaced interval; returns the updated item. */
  recordReview(userId: string, revisionItemId: string, quality: number): Promise<RevisionItem>;
  /** Marks a learning-path step done and unlocks the next one. Awards XP/badges through the rewards service. */
  completePathStep(userId: string, stepId: string): Promise<LearningPathStep>;
  /**
   * Records a finished game. May nudge the mastery BAND of `conceptIds` a little (bounded; never a mark or percent)
   * and feeds rewards (first game, 5 games, a game in each subject). Returns the updated per-game summary.
   */
  recordGamePlay(userId: string, gameId: string, input: GamePlayInput): Promise<GameStat>;
  /** Games this student has played (private; never compared with other students). */
  listGameStats(userId: string): Promise<GameStat[]>;
  getProfile(userId: string): Promise<StudentProfile | null>;
  saveProfile(userId: string, profile: StudentProfile): Promise<StudentProfile>;
}
