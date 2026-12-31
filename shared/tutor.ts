/** Shapes shared by the app and the tutor server. Changing one here means changing docs/TUTOR.md too. */
export type TutorLocale = 'en' | 'si' | 'ta';
export type L3 = Record<TutorLocale, string>;

/** One spoken-length idea. `say` is read aloud, so: short sentences, no symbols a voice cannot read. */
export interface LessonPart { say: L3; /** Optional text to show while speaking, e.g. "1/2 = 2/4". */ show?: string }

export interface Lesson {
  conceptId: string;
  /** What the child will be able to do, one sentence. */
  goal: L3;
  /** 3 to 6 parts, in teaching order. */
  parts: LessonPart[];
  /** One worked example from everyday Sri Lankan life, with the steps. */
  example: L3;
  /** 2 or 3 quick checks. `answer` is the model answer; `hint` never gives it away. */
  checks: { question: L3; answer: L3; hint: L3 }[];
  /** A mistake children often make, and the kind correction. */
  mistake: L3;
  /** Words a child may type or say about this topic (lower case), used to find the lesson. */
  keywords: Record<TutorLocale, string[]>;
}

export interface TutorTurn { from: 'student' | 'tutor'; text: string }
export interface TutorRequest {
  question: string; // 1..500 characters
  locale: TutorLocale;
  /** Set when the child is inside a lesson. */
  conceptId?: string;
  /** Most recent last, at most 8. Never contains the child's name or id. */
  history?: TutorTurn[];
}
/** own = our fine-tuned model; nvidia = Nemotron; lesson = no AI, taken straight from the lesson. */
export type TutorEngine = 'own' | 'nvidia' | 'lesson';
/** How Nova should look and sound while giving this reply. `care` is calm and kind: never cheerful about something sad. */
export type NovaFeeling = 'hello' | 'explain' | 'hint' | 'cheer' | 'almost' | 'puzzled' | 'care';
/** A lesson the child may have meant, offered as a button when the question was not clear. */
export interface TutorChoice { conceptId: string; title: string }
export interface TutorReply {
  text: string;
  locale: TutorLocale;
  sources: { title: string; ref: string }[];
  conceptId: string | null;
  engine: TutorEngine;
  /** Missing means 'explain'. */
  feeling?: NovaFeeling;
  /** At most 3. Only with feeling 'puzzled'. */
  choices?: TutorChoice[];
}
export interface TutorHealth { engines: Record<TutorEngine, boolean> }
/** GET /api/lessons/:conceptId, for one language. */
export interface SpokenLesson {
  conceptId: string; locale: TutorLocale; title: string; goal: string;
  parts: { say: string; show?: string }[];
  example: string; checks: { question: string; answer: string; hint: string }[]; mistake: string;
  source: { title: string; ref: string };
}
