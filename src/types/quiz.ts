export type DifficultyLevel = 'Foundational' | 'Exam Prep' | 'Challenge';

export type FocusMode = 'Mixed' | 'Conceptual' | 'Calculation';

export type QuestionType = 'multiple_choice' | 'short_answer';

export type AppView = 'studio' | 'practice' | 'library' | 'mastery';

export interface DerivationStep {
  stepTitle: string;
  detail: string;
  formula?: string;
}

export interface QuizQuestion {
  id: string;
  questionType: QuestionType;
  prompt: string;
  options: string[];
  correctAnswer: string;
  acceptableAnswers?: string[];
  hint: string;
  stepByStepExplanation: DerivationStep[];
  keyConcept: string;
}

export interface GenerationProgress {
  stage: string;
  message: string;
  chars: number;
}

export interface QuizGenerationParams {
  notesText: string;
  file: UploadedLectureFile | null;
  questionCount: number;
  difficulty: DifficultyLevel;
  focusMode: FocusMode;
  conceptualPercentage?: number;
  parentDeckId?: string;
  seriesId?: string;
}

export interface QuizDeck {
  id: string;
  title: string;
  subjectArea: string;
  summary: string;
  difficulty: DifficultyLevel;
  focusMode: FocusMode;
  conceptualPercentage?: number;
  createdAt: string;
  sourcePreview: string;
  sourceNotes?: string;
  sourceFileName?: string;
  parentDeckId?: string;
  seriesId?: string;
  questions: QuizQuestion[];
}

export interface TutorMessage {
  id: string;
  role: 'user' | 'tutor';
  content: string;
  timestamp: string;
}

export interface QuestionAttempt {
  selectedAnswer: string;
  isCorrect: boolean;
  revealedHint: boolean;
  followUpMessages: TutorMessage[];
  checkedAt: string;
  attemptsUsed?: number;
  wrongAnswers?: string[];
}

export interface UserSettings {
  maxAttempts: 1 | 2 | 3;
}

export interface WeakAreaInsight {
  concept: string;
  severity: 'Critical Gap' | 'Needs Reinforcement';
  triesSummary: string;
  diagnosis: string;
  keyFormulaOrRule: string;
  studyAction: string;
}

export interface StrengthInsight {
  concept: string;
  note: string;
}

export interface PersonalizedStudyNotes {
  docTitle: string;
  overallAssessment: string;
  weakAreas: WeakAreaInsight[];
  strengths: StrengthInsight[];
  personalizedBulletPoints: string[];
  practiceNextSteps: string[];
  generatedAt: string;
}

export interface QuizAttemptRecord {
  deckId: string;
  startedAt: string;
  completedAt?: string;
  attempts: Record<string, QuestionAttempt>;
  studyNotes?: PersonalizedStudyNotes;
  savedDocUrl?: string;
  savedDocTitle?: string;
}

export interface UploadedLectureFile {
  name: string;
  mimeType: string;
  base64Data: string;
  sizeBytes: number;
}

export interface SampleLectureDeck {
  id: string;
  title: string;
  subjectArea: string;
  courseLabel: string;
  excerpt: string;
  fullNotes: string;
  recommendedDifficulty: DifficultyLevel;
}
