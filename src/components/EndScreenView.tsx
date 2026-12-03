import type { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import React, { useEffect, useRef, useState } from 'react';
import type {
  DifficultyLevel,
  FocusMode,
  GenerationProgress,
  PersonalizedStudyNotes,
  QuestionAttempt,
  QuizAttemptRecord,
  QuizDeck,
  QuizGenerationParams,
  UploadedLectureFile,
} from '../types/quiz.ts';
import {
  createStudyNotesGoogleDoc,
  getGoogleAccessToken,
  initGoogleAuth,
  logoutGoogleDocs,
  signInWithGoogleDocs,
} from '../utils/googleDocs.ts';
import { MathText } from '../utils/mathFormat.tsx';
import { recoverDeckSourceNotes } from '../utils/storage.ts';

interface EndScreenViewProps {
  deck: QuizDeck;
  attemptRecord: QuizAttemptRecord | null;
  maxAttempts: 1 | 2 | 3;
  onChangeMaxAttempts: (attempts: 1 | 2 | 3) => void;
  sessionSourceFile: UploadedLectureFile | null;
  isGenerating: boolean;
  generationProgress: GenerationProgress | null;
  generationError: string | null;
  onClearGenerationError: () => void;
  onGenerateContinuationQuiz: (params: QuizGenerationParams) => Promise<boolean>;
  onReviewQuestion: (questionIndex: number) => void;
  onRetakeDeck: (deckId: string) => void;
  onGoToStudio: () => void;
  onGoToLibrary: () => void;
  onSaveAttemptRecordMeta: (
    deckId: string,
    patch: Partial<Pick<QuizAttemptRecord, 'studyNotes' | 'savedDocUrl' | 'savedDocTitle'>>
  ) => void;
}

const MAX_SLIDER_QUESTIONS = 15;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ACCEPTED_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'text/markdown',
]);

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const EndScreenView: React.FC<EndScreenViewProps> = ({
  deck,
  attemptRecord,
  maxAttempts,
  onChangeMaxAttempts,
  sessionSourceFile,
  isGenerating,
  generationProgress,
  generationError,
  onClearGenerationError,
  onGenerateContinuationQuiz,
  onReviewQuestion,
  onRetakeDeck,
  onGoToStudio,
  onGoToLibrary,
  onSaveAttemptRecordMeta,
}) => {
  const attemptsMap: Record<string, QuestionAttempt> = attemptRecord?.attempts ?? {};
  const studyNotes = attemptRecord?.studyNotes ?? null;

  const [docTitleInput, setDocTitleInput] = useState(
    studyNotes?.docTitle || `${deck.title} — Personalized Study Notes`
  );
  const [isGeneratingNotes, setIsGeneratingNotes] = useState(false);
  const [notesProgress, setNotesProgress] = useState<{ percent: number; message: string }>({
    percent: 0,
    message: '',
  });
  const [notesError, setNotesError] = useState<string | null>(null);

  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [hasGoogleToken, setHasGoogleToken] = useState<boolean>(() => Boolean(getGoogleAccessToken()));
  const [isSigningInGoogle, setIsSigningInGoogle] = useState(false);
  const [isSavingToDocs, setIsSavingToDocs] = useState(false);
  const [docsProgress, setDocsProgress] = useState<{ percent: number; message: string }>({
    percent: 0,
    message: '',
  });
  const [showDocConfirmModal, setShowDocConfirmModal] = useState(false);
  const [docsError, setDocsError] = useState<string | null>(null);
  const [copiedNotes, setCopiedNotes] = useState(false);

  // Inline "Continue with Same Notes" quiz builder state
  const { notes: originalNotes, isTruncatedLegacyPreview } = recoverDeckSourceNotes(deck);
  const initialCount = Math.min(30, Math.max(1, deck.questions.length || 5));
  const [showContinuationBuilder, setShowContinuationBuilder] = useState(false);
  const [contNotesText, setContNotesText] = useState(originalNotes);
  const [contFile, setContFile] = useState<UploadedLectureFile | null>(sessionSourceFile);
  const [contFileError, setContFileError] = useState<string | null>(null);
  const [contQuestionCount, setContQuestionCount] = useState<number>(initialCount);
  const [contIsCustomCount, setContIsCustomCount] = useState<boolean>(
    initialCount >= MAX_SLIDER_QUESTIONS
  );
  const [contCustomCountInput, setContCustomCountInput] = useState<string>(String(initialCount));
  const [contDifficulty, setContDifficulty] = useState<DifficultyLevel>(deck.difficulty);
  const [contFocusMode, setContFocusMode] = useState<FocusMode>(deck.focusMode);
  const [contConceptualPct, setContConceptualPct] = useState<number>(
    deck.conceptualPercentage ?? 50
  );
  const continuationSectionRef = useRef<HTMLElement>(null);
  const contFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      (user, token) => {
        setGoogleUser(user);
        setHasGoogleToken(Boolean(token));
      },
      (user) => {
        setGoogleUser(user);
        setHasGoogleToken(false);
      }
    );
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (studyNotes?.docTitle) {
      setDocTitleInput(studyNotes.docTitle);
    } else {
      setDocTitleInput(`${deck.title} — Personalized Study Notes`);
    }
  }, [deck.id, studyNotes?.docTitle]);

  useEffect(() => {
    const { notes: nextNotes } = recoverDeckSourceNotes(deck);
    const nextCount = Math.min(30, Math.max(1, deck.questions.length || 5));
    setContNotesText(nextNotes);
    setContFile(sessionSourceFile);
    setContFileError(null);
    setContQuestionCount(nextCount);
    setContIsCustomCount(nextCount >= MAX_SLIDER_QUESTIONS);
    setContCustomCountInput(String(nextCount));
    setContDifficulty(deck.difficulty);
    setContFocusMode(deck.focusMode);
    setContConceptualPct(deck.conceptualPercentage ?? 50);
    setShowContinuationBuilder(false);
    onClearGenerationError();
  }, [deck.id, deck.sourceNotes, sessionSourceFile]);

  const totalQuestions = deck.questions.length;
  const correctCount = deck.questions.filter((q) => Boolean(attemptsMap[q.id]?.isCorrect)).length;
  const firstTryCount = deck.questions.filter((q) => {
    const att = attemptsMap[q.id];
    return Boolean(att?.isCorrect) && (att?.attemptsUsed ?? 1) <= 1;
  }).length;
  const retriedCorrectCount = deck.questions.filter((q) => {
    const att = attemptsMap[q.id];
    return Boolean(att?.isCorrect) && (att?.attemptsUsed ?? 1) > 1;
  }).length;
  const missedCount = totalQuestions - correctCount;
  const scorePercent = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

  const handleGenerateNotes = async () => {
    if (isGeneratingNotes) return;
    setIsGeneratingNotes(true);
    setNotesProgress({ percent: 20, message: 'Reviewing exam answers and try counts...' });
    setNotesError(null);
    setDocsError(null);

    const stageTimer1 = window.setTimeout(() => {
      setNotesProgress({ percent: 55, message: 'Diagnosing weak areas and error patterns...' });
    }, 800);
    const stageTimer2 = window.setTimeout(() => {
      setNotesProgress({ percent: 82, message: 'Writing personalized revision points...' });
    }, 2100);

    try {
      const results = deck.questions.map((q, idx) => {
        const att = attemptsMap[q.id];
        return {
          questionNumber: idx + 1,
          keyConcept: q.keyConcept,
          questionType: q.questionType,
          prompt: q.prompt,
          correctAnswer: q.correctAnswer,
          selectedAnswer: att?.selectedAnswer ?? '',
          isCorrect: Boolean(att?.isCorrect),
          attemptsUsed: att?.attemptsUsed ?? 1,
          wrongAnswers: att?.wrongAnswers ?? [],
          revealedHint: Boolean(att?.revealedHint),
        };
      });

      const response = await fetch('/api/notes/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deck: {
            title: deck.title,
            subjectArea: deck.subjectArea,
            difficulty: deck.difficulty,
            focusMode: deck.focusMode,
          },
          maxAttempts,
          results,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        notes?: PersonalizedStudyNotes;
        error?: string;
      };

      if (!response.ok || !payload.notes) {
        throw new Error(payload.error || 'Failed to generate personalized study notes.');
      }

      setNotesProgress({ percent: 100, message: 'Study notes ready!' });
      setDocTitleInput(payload.notes.docTitle);
      onSaveAttemptRecordMeta(deck.id, {
        studyNotes: payload.notes,
        savedDocUrl: undefined,
        savedDocTitle: undefined,
      });
    } catch (err) {
      setNotesError(
        err instanceof Error ? err.message : 'Unable to generate personalized study notes.'
      );
    } finally {
      window.clearTimeout(stageTimer1);
      window.clearTimeout(stageTimer2);
      setIsGeneratingNotes(false);
    }
  };

  const formatAuthError = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : String(err || '');
    const lower = raw.toLowerCase();
    if (lower.includes('access_denied') || lower.includes('403') || lower.includes('verification')) {
      return 'This Google account is not listed as an approved tester while the app is in Testing mode. Sign in with the Google account that owns this project, or add your email under Test users in Google Cloud Console.';
    }
    if (lower.includes('popup-closed-by-user') || lower.includes('cancelled-popup-request')) {
      return 'Google Sign-In window was closed before completing sign-in.';
    }
    return raw || 'Google Sign-In did not complete. Please try again.';
  };

  const handleCopyNotes = async () => {
    if (!studyNotes) return;
    const lines = [
      `# ${docTitleInput.trim() || studyNotes.docTitle}`,
      '',
      `## Overall Assessment`,
      studyNotes.overallAssessment,
      '',
      `## Weak Areas Identified`,
      ...(studyNotes.weakAreas.length === 0
        ? ['- None — all questions solved on the first try.']
        : studyNotes.weakAreas.flatMap((w) => [
            `### ${w.concept} (${w.severity})`,
            `- Tries: ${w.triesSummary}`,
            `- Diagnosis: ${w.diagnosis}`,
            w.keyFormulaOrRule ? `- Key Rule: ${w.keyFormulaOrRule}` : '',
            `- Study Action: ${w.studyAction}`,
            '',
          ])),
      `## Personalized Revision Points`,
      ...studyNotes.personalizedBulletPoints.map((p) => `- ${p}`),
      '',
      `## Recommended Next Steps`,
      ...studyNotes.practiceNextSteps.map((s, i) => `${i + 1}. ${s}`),
    ].filter((line) => line !== undefined);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedNotes(true);
      window.setTimeout(() => setCopiedNotes(false), 2000);
    } catch {
      // Ignore clipboard failures gracefully
    }
  };

  const handleGoogleSignIn = async () => {
    if (isSigningInGoogle) return;
    setIsSigningInGoogle(true);
    setDocsProgress({ percent: 15, message: 'Connecting to your Google account...' });
    setDocsError(null);
    try {
      const { user, accessToken } = await signInWithGoogleDocs();
      setGoogleUser(user);
      setHasGoogleToken(Boolean(accessToken));
    } catch (err) {
      setDocsError(formatAuthError(err));
    } finally {
      setIsSigningInGoogle(false);
    }
  };

  const handleGoogleSignOut = async () => {
    await logoutGoogleDocs();
    setGoogleUser(null);
    setHasGoogleToken(false);
  };

  const handleConfirmSaveToGoogleDocs = async () => {
    if (!studyNotes || isSavingToDocs) return;
    setShowDocConfirmModal(false);
    setDocsError(null);

    let token = getGoogleAccessToken();
    if (!token) {
      try {
        setIsSigningInGoogle(true);
        setDocsProgress({ percent: 15, message: 'Connecting to your Google account...' });
        const authResult = await signInWithGoogleDocs();
        setGoogleUser(authResult.user);
        setHasGoogleToken(true);
        token = authResult.accessToken;
      } catch (err) {
        setDocsError(
          err instanceof Error ? err.message : 'Please sign in with Google to save to Google Docs.'
        );
        setIsSigningInGoogle(false);
        return;
      } finally {
        setIsSigningInGoogle(false);
      }
    }

    setIsSavingToDocs(true);
    setDocsProgress({ percent: 25, message: 'Preparing Google Docs integration...' });
    try {
      const created = await createStudyNotesGoogleDoc(token, {
        title: docTitleInput,
        deck,
        notes: studyNotes,
        attemptsMap,
        maxAttempts,
        onProgress: (_stage, percent, message) => {
          setDocsProgress({ percent, message });
        },
      });
      onSaveAttemptRecordMeta(deck.id, {
        savedDocUrl: created.documentUrl,
        savedDocTitle: created.title,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create Google Doc.';
      setDocsError(msg);
      if (!getGoogleAccessToken()) {
        setHasGoogleToken(false);
      }
    } finally {
      setIsSavingToDocs(false);
    }
  };

  const handleOpenContinuationBuilder = () => {
    setShowContinuationBuilder(true);
    window.setTimeout(() => {
      continuationSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleContFileSelected = (file: File) => {
    setContFileError(null);
    onClearGenerationError();

    if (file.size > MAX_FILE_BYTES) {
      setContFileError(
        `File "${file.name}" is ${formatFileSize(file.size)}, which exceeds the 10 MB limit.`
      );
      return;
    }

    const lowerName = file.name.toLowerCase();
    const inferredMime = lowerName.endsWith('.pdf')
      ? 'application/pdf'
      : lowerName.endsWith('.png')
        ? 'image/png'
        : lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')
          ? 'image/jpeg'
          : lowerName.endsWith('.webp')
            ? 'image/webp'
            : lowerName.endsWith('.gif')
              ? 'image/gif'
              : lowerName.endsWith('.md')
                ? 'text/markdown'
                : 'text/plain';
    const mime = file.type || inferredMime;
    if (!ACCEPTED_TYPES.has(mime.toLowerCase())) {
      setContFileError(
        `Unsupported file type (${mime || file.name}). Upload a PNG, JPG, WEBP, PDF, TXT, or Markdown file.`
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : '';
      if (!base64) {
        setContFileError('Could not read the selected file. Please try another file.');
        return;
      }
      setContFile({
        name: file.name,
        mimeType: mime,
        base64Data: base64,
        sizeBytes: file.size,
      });
    };
    reader.onerror = () => {
      setContFileError('Failed to read the uploaded file.');
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateContinuation = () => {
    if (isGenerating || (!contNotesText.trim() && !contFile)) return;
    void onGenerateContinuationQuiz({
      notesText: contNotesText,
      file: contFile,
      questionCount: contQuestionCount,
      difficulty: contDifficulty,
      focusMode: contFocusMode,
      conceptualPercentage: contFocusMode === 'Mixed' ? contConceptualPct : undefined,
      parentDeckId: deck.id,
      seriesId: deck.seriesId || deck.id,
    });
  };

  const stageOrder = ['analyzing', 'formulating', 'verifying'];
  const currentStageIndex = generationProgress
    ? Math.max(0, stageOrder.indexOf(generationProgress.stage))
    : 0;

  return (
    <div className="space-y-6">
      {/* Top Exam Summary & Post-Exam Actions */}
      <section className="rounded-xl surface-card bg-gradient-to-br from-[#F3F8FF] via-white to-[#F2FBF5] p-6 sm:p-7 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <div
              className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${
                scorePercent >= 70
                  ? 'bg-gradient-to-br from-[#E6F4EA] to-[#CEEAD6] text-[#137333]'
                  : 'bg-gradient-to-br from-[#FEF7E0] to-[#FDE293]/75 text-[#B06000]'
              }`}
            >
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium text-[#0B57D0]">
                Practice Exam Completed · End Screen
              </p>
              <h2 className="font-display text-2xl font-semibold text-[#202124] tabular-nums">
                {correctCount} of {totalQuestions} Correct ({scorePercent}%)
              </h2>
              <p className="text-sm text-[#5F6368]">
                Review your question-by-question try counts, diagnose weak areas, or export personalized study notes straight to Google Docs.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onReviewQuestion(0)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-[#DADCE0] bg-white hover:bg-[#F1F3F4] text-xs font-medium text-[#3C4043] transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Review Questions
            </button>
            <button
              type="button"
              onClick={() => onRetakeDeck(deck.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-[#DADCE0] bg-white hover:bg-[#F1F3F4] text-xs font-medium text-[#202124] transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Retake Quiz
            </button>
            <button
              type="button"
              onClick={onGoToLibrary}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-[#DADCE0] bg-white hover:bg-[#F1F3F4] text-xs font-medium text-[#3C4043] transition-colors whitespace-nowrap"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Study Library
            </button>
            <button
              type="button"
              onClick={handleOpenContinuationBuilder}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg btn-google-primary text-xs font-medium text-white whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Another Quiz
            </button>
          </div>
        </div>

        {/* 4 Summary Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#E8EAED]">
          <div className="rounded-lg border border-[#D2E3FC] bg-gradient-to-br from-[#F3F8FF] to-white px-4 py-3">
            <p className="text-xs text-[#5F6368]">Final Accuracy</p>
            <p className="font-display text-xl font-semibold text-[#0B57D0] tabular-nums mt-0.5">
              {scorePercent}%
            </p>
          </div>
          <div className="rounded-lg border border-[#CEEAD6] bg-gradient-to-br from-[#F2FBF5] to-white px-4 py-3">
            <p className="text-xs text-[#5F6368]">1st-Try Mastery</p>
            <p className="font-display text-xl font-semibold text-[#137333] tabular-nums mt-0.5">
              {firstTryCount}/{totalQuestions}
            </p>
          </div>
          <div className="rounded-lg border border-[#FDE293] bg-gradient-to-br from-[#FFFBF0] to-white px-4 py-3">
            <p className="text-xs text-[#5F6368]">Solved on Retry</p>
            <p className="font-display text-xl font-semibold text-[#B06000] tabular-nums mt-0.5">
              {retriedCorrectCount}/{totalQuestions}
            </p>
          </div>
          <div className="rounded-lg border border-[#F6AEA9]/70 bg-gradient-to-br from-[#FFF7F6] to-white px-4 py-3">
            <p className="text-xs text-[#5F6368]">Missed Questions</p>
            <p className="font-display text-xl font-semibold text-[#C5221F] tabular-nums mt-0.5">
              {missedCount}/{totalQuestions}
            </p>
          </div>
        </div>
      </section>

      {/* Inline "Create Another Quiz · Continue with Same Notes" Panel in End Screen Tab */}
      <section
        ref={continuationSectionRef}
        className="rounded-xl surface-card overflow-hidden"
      >
        <div className="px-6 py-4 bg-gradient-to-r from-[#F8FAFD] via-white to-[#F3F8FF] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-xs font-medium text-[#1A73E8]">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Create Another Quiz · Continue with Same Notes</span>
            </div>
            <h3 className="font-display text-base font-semibold text-[#202124]">
              Generate a Follow-Up Quiz from These Notes
            </h3>
            <p className="text-xs text-[#5F6368]">
              Keep your current lecture notes, expand them with extra material, or adjust question count, difficulty, and focus right here.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onGoToStudio}
              disabled={isGenerating}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#DADCE0] bg-white hover:bg-[#F1F3F4] text-xs font-medium text-[#3C4043] transition-colors whitespace-nowrap disabled:opacity-50"
            >
              Start Fresh in Studio
            </button>
            <button
              type="button"
              onClick={() => setShowContinuationBuilder((prev) => !prev)}
              aria-expanded={showContinuationBuilder}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                showContinuationBuilder
                  ? 'border border-[#1A73E8] bg-[#E8F0FE] text-[#174EA6]'
                  : 'btn-google-primary text-white'
              }`}
            >
              <span>
                {showContinuationBuilder ? 'Hide Quiz Builder' : 'Customize & Continue'}
              </span>
              {showContinuationBuilder ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {showContinuationBuilder && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="border-t border-[#F1F3F4] bg-[#F8FAFD] p-6 space-y-6"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left: Editable & Expandable Lecture Notes + Optional Attachment */}
              <div className="lg:col-span-7 space-y-4">
                <div className="rounded-xl border border-[#DADCE0] bg-white overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[#F1F3F4]">
                    <label
                      htmlFor="continuation-notes-input"
                      className="text-xs font-semibold text-[#202124]"
                    >
                      Lecture Notes (Edit or Expand)
                    </label>
                    <div className="flex items-center gap-3 text-xs text-[#5F6368] tabular-nums">
                      <span>{contNotesText.length.toLocaleString()} chars</span>
                      {contNotesText !== originalNotes && (
                        <button
                          type="button"
                          onClick={() => {
                            setContNotesText(originalNotes);
                            onClearGenerationError();
                          }}
                          disabled={isGenerating}
                          className="text-[#1A73E8] hover:underline font-medium disabled:opacity-50"
                        >
                          Reset to Original
                        </button>
                      )}
                    </div>
                  </div>
                  <textarea
                    id="continuation-notes-input"
                    value={contNotesText}
                    onChange={(e) => {
                      setContNotesText(e.target.value);
                      if (generationError) onClearGenerationError();
                    }}
                    disabled={isGenerating}
                    placeholder="Expand on your lecture notes, add formulas or topics you want covered next..."
                    className="w-full min-h-[220px] px-4 py-3.5 text-[14px] leading-relaxed text-[#202124] placeholder:text-[#80868B] bg-white focus:outline-none resize-y disabled:bg-[#F8F9FA]"
                  />
                  {isTruncatedLegacyPreview && (
                    <div className="border-t border-[#FDE293] bg-[#FEF7E0]/70 px-4 py-2.5 text-xs text-[#3C4043]">
                      <span className="font-semibold text-[#B06000]">Earlier quiz notice: </span>
                      Only a 180-character preview was stored when this quiz was originally saved. Paste or expand the rest of your notes above (all newly created quizzes save full notes automatically).
                    </div>
                  )}
                </div>

                {/* Source File Attachment Card */}
                <div className="rounded-xl border border-[#DADCE0] bg-white px-4 py-3.5 space-y-2.5">
                  <input
                    ref={contFileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,.txt,.md"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleContFileSelected(file);
                      e.target.value = '';
                    }}
                  />

                  {contFile ? (
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-[#E8F0FE] text-[#1A73E8] flex items-center justify-center shrink-0">
                          {contFile.mimeType.startsWith('image/') ? (
                            <ImageIcon className="w-4 h-4" />
                          ) : (
                            <FileText className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[#202124] truncate">
                            {contFile.name}
                          </p>
                          <p className="text-[11px] text-[#5F6368] tabular-nums">
                            Attached from session · {formatFileSize(contFile.sizeBytes)}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setContFile(null)}
                        disabled={isGenerating}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#5F6368] hover:text-[#C5221F] px-2 py-1 rounded-md hover:bg-[#FCE8E6]/60 transition-colors shrink-0 disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-xs text-[#5F6368] leading-relaxed">
                        {deck.sourceFileName ? (
                          <span>
                            Original quiz used file{' '}
                            <span className="font-medium text-[#202124]">
                              {deck.sourceFileName}
                            </span>
                            . Expand text notes above or attach a file to include additional pages.
                          </span>
                        ) : (
                          <span>
                            Attach an additional photo, PDF, or text file if you want to expand these notes.
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => contFileInputRef.current?.click()}
                        disabled={isGenerating}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DADCE0] hover:bg-[#F1F3F4] text-xs font-medium text-[#1A73E8] transition-colors shrink-0 whitespace-nowrap disabled:opacity-50"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Attach File
                      </button>
                    </div>
                  )}

                  {contFileError && (
                    <p role="alert" className="text-xs text-[#C5221F]">
                      {contFileError}
                    </p>
                  )}
                </div>
              </div>

              {/* Right: Updated Quiz Parameters */}
              <div className="lg:col-span-5 rounded-xl border border-[#DADCE0] bg-white p-5 space-y-5">
                {/* Question Count */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="cont-question-count-slider"
                      className="text-xs font-medium text-[#5F6368]"
                    >
                      Number of Questions
                    </label>
                    <span className="text-xs font-semibold text-[#1A73E8] tabular-nums">
                      {contQuestionCount}{' '}
                      {contQuestionCount === 1 ? 'Question' : 'Questions'}
                    </span>
                  </div>
                  <input
                    id="cont-question-count-slider"
                    type="range"
                    min={1}
                    max={MAX_SLIDER_QUESTIONS}
                    step={1}
                    disabled={isGenerating}
                    value={
                      contIsCustomCount
                        ? MAX_SLIDER_QUESTIONS
                        : Math.min(contQuestionCount, MAX_SLIDER_QUESTIONS)
                    }
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (val >= MAX_SLIDER_QUESTIONS) {
                        setContIsCustomCount(true);
                        const nextVal = Math.max(MAX_SLIDER_QUESTIONS, contQuestionCount);
                        setContQuestionCount(nextVal);
                        setContCustomCountInput(String(nextVal));
                      } else {
                        setContIsCustomCount(false);
                        setContQuestionCount(val);
                        setContCustomCountInput(String(val));
                      }
                    }}
                    className="w-full h-2 bg-[#E8EAED] rounded-lg appearance-none cursor-pointer accent-[#1A73E8] disabled:opacity-50"
                  />
                  <div className="flex items-center justify-between text-[11px] text-[#80868B] tabular-nums">
                    <span>1</span>
                    <span>5</span>
                    <span>10</span>
                    <span>15+ Custom</span>
                  </div>

                  {contIsCustomCount && (
                    <div className="rounded-lg border border-[#DADCE0] bg-[#F8F9FA] px-3 py-2 flex items-center justify-between gap-3">
                      <label
                        htmlFor="cont-custom-question-count"
                        className="text-xs font-medium text-[#3C4043]"
                      >
                        Custom count (1–30)
                      </label>
                      <input
                        id="cont-custom-question-count"
                        type="number"
                        min={1}
                        max={30}
                        disabled={isGenerating}
                        value={contCustomCountInput}
                        onChange={(e) => {
                          const raw = e.target.value;
                          setContCustomCountInput(raw);
                          const parsed = Number.parseInt(raw, 10);
                          if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= 30) {
                            setContQuestionCount(parsed);
                          }
                        }}
                        onBlur={() => {
                          const parsed = Number.parseInt(contCustomCountInput, 10);
                          const clamped = Number.isNaN(parsed)
                            ? MAX_SLIDER_QUESTIONS
                            : Math.min(30, Math.max(1, parsed));
                          setContQuestionCount(clamped);
                          setContCustomCountInput(String(clamped));
                        }}
                        className="w-20 bg-white border border-[#DADCE0] rounded-md px-2.5 py-1 text-xs font-mono font-medium text-[#202124] text-right tabular-nums focus:outline-none focus:border-[#1A73E8]"
                      />
                    </div>
                  )}
                </div>

                {/* Difficulty Level with Explanations */}
                <div className="space-y-2">
                  <span className="block text-xs font-medium text-[#5F6368]">
                    Difficulty Level
                  </span>
                  <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#F1F3F4] rounded-lg">
                    {(['Foundational', 'Exam Prep', 'Challenge'] as DifficultyLevel[]).map(
                      (level) => {
                        const active = contDifficulty === level;
                        return (
                          <button
                            key={level}
                            type="button"
                            disabled={isGenerating}
                            onClick={() => setContDifficulty(level)}
                            className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-white text-[#1A73E8] shadow-xs'
                                : 'text-[#5F6368] hover:text-[#202124]'
                            }`}
                          >
                            {level}
                          </button>
                        );
                      }
                    )}
                  </div>
                  <p className="rounded-lg border border-[#E8EAED] bg-[#F8F9FA] px-3 py-2 text-[11.5px] text-[#5F6368] leading-relaxed">
                    {contDifficulty === 'Foundational' &&
                      'Core definitions, single-step formula applications, and direct concept checks for building baseline confidence.'}
                    {contDifficulty === 'Exam Prep' &&
                      'Multi-step derivations, realistic distractors, and unit or sign traps modeled after university exams.'}
                    {contDifficulty === 'Challenge' &&
                      'Edge-case reasoning, combined concepts, and rigorous analytical problems for deep mastery testing.'}
                  </p>
                </div>

                {/* Question Focus */}
                <div className="space-y-2">
                  <span className="block text-xs font-medium text-[#5F6368]">
                    Question Focus
                  </span>
                  <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#F1F3F4] rounded-lg">
                    {(['Mixed', 'Conceptual', 'Calculation'] as FocusMode[]).map((mode) => {
                      const active = contFocusMode === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          disabled={isGenerating}
                          onClick={() => setContFocusMode(mode)}
                          className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-white text-[#1A73E8] shadow-xs'
                              : 'text-[#5F6368] hover:text-[#202124]'
                          }`}
                        >
                          {mode}
                        </button>
                      );
                    })}
                  </div>

                  {contFocusMode === 'Mixed' && (
                    <div className="rounded-lg border border-[#E8EAED] bg-[#F8F9FA] p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#5F6368] tabular-nums">
                        <span className="font-medium text-[#3C4043]">Mixed Split</span>
                        <span>
                          ~{Math.round((contQuestionCount * contConceptualPct) / 100)} Conceptual · ~
                          {contQuestionCount -
                            Math.round((contQuestionCount * contConceptualPct) / 100)}{' '}
                          Calculation
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        disabled={isGenerating}
                        aria-label="Continuation conceptual versus calculation percentage"
                        value={contConceptualPct}
                        onChange={(e) => setContConceptualPct(Number(e.target.value))}
                        className="w-full h-2 bg-[#DADCE0] rounded-lg appearance-none cursor-pointer accent-[#1A73E8] disabled:opacity-50"
                      />
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="flex items-center justify-between bg-white border border-[#DADCE0] rounded-md px-2 py-1">
                          <label
                            htmlFor="cont-conceptual-pct"
                            className="text-[11px] font-medium text-[#5F6368]"
                          >
                            Conceptual
                          </label>
                          <div className="flex items-center gap-0.5">
                            <input
                              id="cont-conceptual-pct"
                              type="number"
                              min={0}
                              max={100}
                              disabled={isGenerating}
                              value={contConceptualPct}
                              onChange={(e) => {
                                const val = Number.parseInt(e.target.value, 10);
                                if (!Number.isNaN(val)) {
                                  setContConceptualPct(Math.min(100, Math.max(0, val)));
                                }
                              }}
                              className="w-10 text-right text-xs font-mono font-medium text-[#202124] tabular-nums focus:outline-none"
                            />
                            <span className="text-[11px] text-[#5F6368]">%</span>
                          </div>
                        </div>
                        <div className="flex items-center justify-between bg-white border border-[#DADCE0] rounded-md px-2 py-1">
                          <label
                            htmlFor="cont-calculation-pct"
                            className="text-[11px] font-medium text-[#5F6368]"
                          >
                            Calculation
                          </label>
                          <div className="flex items-center gap-0.5">
                            <input
                              id="cont-calculation-pct"
                              type="number"
                              min={0}
                              max={100}
                              disabled={isGenerating}
                              value={100 - contConceptualPct}
                              onChange={(e) => {
                                const val = Number.parseInt(e.target.value, 10);
                                if (!Number.isNaN(val)) {
                                  setContConceptualPct(100 - Math.min(100, Math.max(0, val)));
                                }
                              }}
                              className="w-10 text-right text-xs font-mono font-medium text-[#202124] tabular-nums focus:outline-none"
                            />
                            <span className="text-[11px] text-[#5F6368]">%</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Chances Before Answer Reveal */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#5F6368]">
                      Chances Before Reveal
                    </span>
                    <span className="text-[11px] text-[#80868B] tabular-nums">
                      {maxAttempts === 1 ? 'Single try' : `${maxAttempts} tries`}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#F1F3F4] rounded-lg">
                    {([1, 2, 3] as const).map((chances) => {
                      const active = maxAttempts === chances;
                      return (
                        <button
                          key={chances}
                          type="button"
                          disabled={isGenerating}
                          onClick={() => onChangeMaxAttempts(chances)}
                          className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors tabular-nums whitespace-nowrap ${
                            active
                              ? 'bg-white text-[#1A73E8] shadow-xs'
                              : 'text-[#5F6368] hover:text-[#202124]'
                          }`}
                        >
                          {chances} {chances === 1 ? 'Chance' : 'Chances'}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {generationError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-[#F6AEA9] bg-[#FCE8E6]/75 px-3.5 py-2.5 flex items-start gap-2 text-xs text-[#C5221F]"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{generationError}</span>
                  </div>
                )}

                {isGenerating && generationProgress && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="rounded-lg border border-[#AECBFA] bg-gradient-to-br from-[#F3F8FF] via-[#F8FBFF] to-[#F4FBF7] px-3.5 py-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#0B57D0]">
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        <span>{generationProgress.message}</span>
                      </span>
                      <span className="font-mono text-[11px] text-[#5F6368] tabular-nums shrink-0">
                        {generationProgress.chars.toLocaleString()} chars
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-[#E8F0FE] rounded-full overflow-hidden progress-shimmer-track">
                      <div
                        className="h-full bg-gradient-to-r from-[#4285F4] via-[#1A73E8] to-[#34A853] transition-all duration-300 rounded-full progress-shimmer-bar"
                        style={{
                          width: `${Math.min(94, 24 + currentStageIndex * 32)}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={handleGenerateContinuation}
                    disabled={isGenerating || (!contNotesText.trim() && !contFile)}
                    className="flex-1 inline-flex items-center justify-center gap-2 btn-google-primary disabled:text-[#80868B] text-white text-xs sm:text-sm font-medium py-2.5 px-4 rounded-lg whitespace-nowrap"
                  >
                    {isGenerating ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Generating Quiz...</span>
                      </>
                    ) : (
                      <>
                        <span>Generate Continuation Quiz</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowContinuationBuilder(false)}
                    disabled={isGenerating}
                    className="px-3.5 py-2.5 rounded-lg border border-[#DADCE0] bg-white hover:bg-[#F1F3F4] text-xs font-medium text-[#3C4043] transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* Main 2-Column End Screen Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Left: Personalized Study Notes & Google Docs Export */}
        <section className="lg:col-span-7 rounded-xl surface-card p-6 sm:p-7 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#F1F3F4] pb-5">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-medium text-[#1A73E8]">
                <FileText className="w-4 h-4" />
                <span>Personalized Study Notes &amp; Google Docs</span>
              </div>
              <h3 className="font-display text-xl font-semibold text-[#202124]">
                Weak-Area Diagnosis &amp; Revision Notes
              </h3>
              <p className="text-xs text-[#5F6368] leading-relaxed">
                Analyzes your correct answers, wrong selections, and how many tries each question took to create targeted study notes you can save directly to Google Docs.
              </p>
            </div>

            {studyNotes && (
              <button
                type="button"
                onClick={handleGenerateNotes}
                disabled={isGeneratingNotes}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#DADCE0] hover:bg-[#F1F3F4] text-xs font-medium text-[#3C4043] transition-colors shrink-0 whitespace-nowrap disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isGeneratingNotes ? 'animate-spin' : ''}`} />
                Regenerate Notes
              </button>
            )}
          </div>

          {notesError && (
            <div
              role="alert"
              className="rounded-xl border border-[#F6AEA9] bg-[#FCE8E6]/70 px-4 py-3 flex items-start gap-2.5 text-xs text-[#C5221F]"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{notesError}</span>
            </div>
          )}

          {isGeneratingNotes && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-[#AECBFA] bg-gradient-to-br from-[#F3F8FF] via-[#F8FBFF] to-[#F4FBF7] px-4 py-3.5 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="inline-flex items-center gap-2 font-medium text-[#0B57D0]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>{notesProgress.message || 'Generating personalized study notes...'}</span>
                </span>
                <span className="font-mono font-semibold text-[#0B57D0] tabular-nums shrink-0">
                  {notesProgress.percent}%
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="Personalized study notes generation progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={notesProgress.percent}
                className="w-full h-2 rounded-full bg-[#D2E3FC] overflow-hidden progress-shimmer-track"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#4285F4] via-[#1A73E8] to-[#34A853] transition-all duration-500 ease-out progress-shimmer-bar"
                  style={{ width: `${notesProgress.percent}%` }}
                />
              </div>
            </div>
          )}

          {!studyNotes ? (
            <div className="rounded-xl border border-dashed border-[#AECBFA] bg-gradient-to-br from-[#F8FAFD] via-white to-[#F3F8FF] p-6 sm:p-8 text-center space-y-4">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#E8F0FE] to-[#D2E3FC] text-[#0B57D0] flex items-center justify-center mx-auto shadow-xs">
                <FileText className="w-5 h-5" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <p className="font-display text-base font-semibold text-[#202124]">
                  Ready to build your personalized study notes
                </p>
                <p className="text-xs text-[#5F6368] leading-relaxed">
                  We will evaluate your {correctCount}/{totalQuestions} score, {retriedCorrectCount}{' '}
                  retried problems, and {missedCount} missed questions to pinpoint weak concepts and write revision bullets.
                </p>
              </div>
              <button
                type="button"
                onClick={handleGenerateNotes}
                disabled={isGeneratingNotes}
                className="inline-flex items-center gap-2 btn-google-primary disabled:text-[#80868B] text-white text-sm font-medium px-5 py-2.5 rounded-lg"
              >
                {isGeneratingNotes ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Analyzing Weak Areas &amp; Writing Notes...</span>
                  </>
                ) : (
                  <>
                    <FileText className="w-4 h-4" />
                    <span>Create Personalized Study Notes</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Google Docs Export & Account Bar */}
              <div className="rounded-xl border border-[#DADCE0] bg-gradient-to-br from-[#F8FAFD] to-[#F3F8FF]/60 p-4 sm:p-5 space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="google-doc-title"
                    className="block text-xs font-medium text-[#5F6368]"
                  >
                    Google Doc Title
                  </label>
                  <input
                    id="google-doc-title"
                    type="text"
                    value={docTitleInput}
                    onChange={(e) => setDocTitleInput(e.target.value)}
                    disabled={isSavingToDocs}
                    className="w-full rounded-lg border border-[#DADCE0] bg-white px-3.5 py-2 text-sm font-medium text-[#202124] focus:outline-none focus:border-[#1A73E8] focus:ring-2 focus:ring-[#E8F0FE]"
                  />
                </div>

                {(isSavingToDocs || isSigningInGoogle) && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="rounded-lg border border-[#AECBFA] bg-gradient-to-r from-white to-[#F3F8FF] px-3.5 py-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <span className="inline-flex items-center gap-2 font-medium text-[#0B57D0]">
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        <span>{docsProgress.message || 'Connecting to Google Docs...'}</span>
                      </span>
                      <span className="font-mono font-semibold text-[#0B57D0] tabular-nums shrink-0">
                        {docsProgress.percent}%
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-label="Google Docs export progress"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={docsProgress.percent}
                      className="w-full h-2 rounded-full bg-[#E8EAED] overflow-hidden progress-shimmer-track"
                    >
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#4285F4] via-[#1A73E8] to-[#34A853] transition-all duration-300 ease-out progress-shimmer-bar"
                        style={{ width: `${docsProgress.percent}%` }}
                      />
                    </div>
                  </div>
                )}

                {docsError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-[#F6AEA9] bg-[#FCE8E6]/80 px-3.5 py-2.5 flex items-start gap-2 text-xs text-[#C5221F]"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{docsError}</span>
                  </div>
                )}

                {attemptRecord?.savedDocUrl && (
                  <div className="rounded-lg border border-[#A8DAB5] bg-[#E6F4EA] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-[#137333] shrink-0 mt-0.5" />
                      <div className="text-xs text-[#0D652D]">
                        <p className="font-semibold">Saved to Google Docs</p>
                        <p className="opacity-90 mt-0.5">{attemptRecord.savedDocTitle || docTitleInput}</p>
                      </div>
                    </div>
                    <a
                      href={attemptRecord.savedDocUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 bg-[#137333] hover:bg-[#0D652D] text-white text-xs font-medium px-3.5 py-2 rounded-lg transition-colors shrink-0 whitespace-nowrap"
                    >
                      <span>Open in Google Docs</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  {!googleUser || !hasGoogleToken ? (
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={handleGoogleSignIn}
                        disabled={isSigningInGoogle}
                        className="gsi-material-button"
                      >
                        <div className="gsi-material-button-state" />
                        <div className="gsi-material-button-content-wrapper">
                          <div className="gsi-material-button-icon">
                            <svg
                              version="1.1"
                              xmlns="http://www.w3.org/2000/svg"
                              viewBox="0 0 48 48"
                              style={{ display: 'block' }}
                            >
                              <path
                                fill="#EA4335"
                                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                              />
                              <path
                                fill="#4285F4"
                                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                              />
                              <path
                                fill="#FBBC05"
                                d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                              />
                              <path
                                fill="#34A853"
                                d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                              />
                              <path fill="none" d="M0 0h48v48H0z" />
                            </svg>
                          </div>
                          <span className="gsi-material-button-contents">
                            {isSigningInGoogle ? 'Signing in...' : 'Sign in with Google'}
                          </span>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={handleCopyNotes}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#DADCE0] bg-white hover:bg-[#F1F3F4] text-xs font-medium text-[#3C4043] transition-colors whitespace-nowrap"
                      >
                        {copiedNotes ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#137333]" />
                            <span className="text-[#137333]">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy Notes</span>
                          </>
                        )}
                      </button>
                      <span className="text-xs text-[#5F6368]">
                        Connect your Google account (or an approved tester email) to save directly to Google Docs.
                      </span>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2 text-xs text-[#5F6368]">
                        <span className="font-medium text-[#202124]">
                          {googleUser.email || googleUser.displayName || 'Connected to Google'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={handleGoogleSignOut}
                          className="inline-flex items-center gap-1 text-[#5F6368] hover:text-[#202124] hover:underline"
                        >
                          <LogOut className="w-3 h-3" />
                          Sign out
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowDocConfirmModal(true)}
                        disabled={isSavingToDocs || !docTitleInput.trim()}
                        className="inline-flex items-center gap-2 btn-google-primary disabled:text-[#80868B] text-white text-xs sm:text-sm font-medium px-4 py-2.5 rounded-lg shrink-0 whitespace-nowrap"
                      >
                        {isSavingToDocs ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Saving to Google Docs...</span>
                          </>
                        ) : (
                          <>
                            <FileText className="w-4 h-4" />
                            <span>
                              {attemptRecord?.savedDocUrl
                                ? 'Save New Copy to Google Docs'
                                : 'Save Notes to Google Docs'}
                            </span>
                          </>
                        )}
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Overall Assessment */}
              <div className="space-y-1.5">
                <h4 className="font-display text-sm font-semibold text-[#202124]">
                  Overall Diagnostic Assessment
                </h4>
                <p className="text-sm text-[#3C4043] leading-relaxed">
                  <MathText text={studyNotes.overallAssessment} />
                </p>
              </div>

              {/* Weak Areas */}
              <div className="space-y-3">
                <h4 className="font-display text-sm font-semibold text-[#202124]">
                  Weak Areas Identified ({studyNotes.weakAreas.length})
                </h4>
                {studyNotes.weakAreas.length === 0 ? (
                  <div className="rounded-xl border border-[#A8DAB5] bg-[#E6F4EA]/50 px-4 py-3 text-xs text-[#0D652D]">
                    No weak areas flagged — you solved every question accurately on your first try.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {studyNotes.weakAreas.map((weak, idx) => (
                      <div
                        key={`${weak.concept}-${idx}`}
                        className="rounded-xl border border-[#DADCE0] bg-[#F8F9FA] p-4 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h5 className="text-sm font-semibold text-[#202124]">{weak.concept}</h5>
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-medium ${
                              weak.severity === 'Critical Gap'
                                ? 'text-[#C5221F]'
                                : 'text-[#B06000]'
                            }`}
                          >
                            <AlertCircle className="w-3.5 h-3.5" />
                            {weak.severity}
                          </span>
                        </div>
                        <p className="text-xs font-medium text-[#5F6368] tabular-nums">
                          <MathText text={weak.triesSummary} />
                        </p>
                        <p className="text-[13.5px] text-[#3C4043] leading-relaxed">
                          <MathText text={weak.diagnosis} />
                        </p>
                        {weak.keyFormulaOrRule && (
                          <div className="rounded-lg border border-[#E8EAED] bg-white px-3 py-2 text-xs text-[#202124]">
                            <span className="font-semibold text-[#5F6368] mr-1.5">
                              Key Rule:
                            </span>
                            <MathText text={weak.keyFormulaOrRule} />
                          </div>
                        )}
                        <p className="text-xs text-[#174EA6] font-medium">
                          Focus action: <MathText text={weak.studyAction} />
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Personalized Bullet Points */}
              <div className="space-y-2.5">
                <h4 className="font-display text-sm font-semibold text-[#202124]">
                  Personalized Revision Points
                </h4>
                <ul className="space-y-2 pl-5 list-disc text-sm text-[#3C4043] leading-relaxed">
                  {studyNotes.personalizedBulletPoints.map((point, idx) => (
                    <li key={idx}>
                      <MathText text={point} />
                    </li>
                  ))}
                </ul>
              </div>

              {/* Strengths */}
              {studyNotes.strengths.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="font-display text-sm font-semibold text-[#202124]">
                    Mastered Concepts
                  </h4>
                  <ul className="space-y-1.5 text-sm text-[#3C4043]">
                    {studyNotes.strengths.map((s, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#137333] shrink-0 mt-0.5" />
                        <span>
                          <span className="font-medium text-[#202124]">{s.concept}: </span>
                          <MathText text={s.note} />
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Next Practice Steps */}
              {studyNotes.practiceNextSteps.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-[#F1F3F4]">
                  <h4 className="font-display text-sm font-semibold text-[#202124]">
                    Recommended Next Steps
                  </h4>
                  <ol className="space-y-1.5 pl-5 list-decimal text-xs sm:text-[13px] text-[#5F6368] leading-relaxed">
                    {studyNotes.practiceNextSteps.map((step, idx) => (
                      <li key={idx}>
                        <MathText text={step} />
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right: Question-by-Question Tries & Navigation */}
        <aside className="lg:col-span-5 rounded-xl surface-card overflow-hidden">
          <div className="px-5 py-4 border-b border-[#F1F3F4] bg-gradient-to-r from-[#F8FAFD] via-white to-[#F3F8FF] flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-semibold text-[#202124]">
                Question Breakdown &amp; Tries
              </h3>
              <p className="text-xs text-[#5F6368] mt-0.5">
                Click any question to reopen its derivation and AI Tutor chat.
              </p>
            </div>
            <span className="text-xs text-[#5F6368] tabular-nums">
              {totalQuestions} total
            </span>
          </div>

          <div className="divide-y divide-[#F1F3F4]">
            {deck.questions.map((q, idx) => {
              const att = attemptsMap[q.id];
              const tries = att?.attemptsUsed ?? 1;
              const isCorrect = Boolean(att?.isCorrect);
              const wrongTries = att?.wrongAnswers ?? [];

              let statusColor = 'text-[#137333]';
              let statusLabel = 'Solved on 1st try';
              if (isCorrect && tries > 1) {
                statusColor = 'text-[#B06000]';
                statusLabel = `Solved in ${tries} tries`;
              } else if (!isCorrect) {
                statusColor = 'text-[#C5221F]';
                statusLabel = `Missed · ${tries}/${maxAttempts} ${maxAttempts === 1 ? 'try' : 'tries'}`;
              }

              return (
                <div key={q.id} className="p-4 hover:bg-[#F8F9FA] transition-colors space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2 text-xs tabular-nums">
                        <span className="font-mono font-semibold text-[#202124]">
                          Q{idx + 1}
                        </span>
                        <span className="text-[#5F6368] truncate">{q.keyConcept}</span>
                      </div>
                      <p className="text-xs font-medium flex items-center gap-1.5 tabular-nums mt-0.5">
                        {isCorrect ? (
                          <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${statusColor}`} />
                        ) : (
                          <XCircle className={`w-3.5 h-3.5 shrink-0 ${statusColor}`} />
                        )}
                        <span className={statusColor}>{statusLabel}</span>
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onReviewQuestion(idx)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#1A73E8] hover:underline shrink-0 whitespace-nowrap pt-0.5"
                    >
                      <span>Review</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <p className="text-xs text-[#5F6368] line-clamp-2 leading-relaxed">
                    <MathText text={q.prompt} />
                  </p>

                  {wrongTries.length > 0 && (
                    <div className="text-[11px] text-[#C5221F] leading-relaxed">
                      <span className="font-medium">Wrong attempts: </span>
                      {wrongTries.map((attemptText, wIdx) => (
                        <React.Fragment key={wIdx}>
                          {wIdx > 0 && <span aria-hidden="true"> · </span>}
                          <MathText text={attemptText} />
                        </React.Fragment>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </aside>
      </div>

      {/* Confirmation Modal before Creating Google Doc */}
      <AnimatePresence>
        {showDocConfirmModal && studyNotes && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-gdoc-title"
            className="fixed inset-0 z-50 bg-[#202124]/45 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 4 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="w-full max-w-md rounded-xl border border-[#DADCE0] bg-white p-6 space-y-4 shadow-xl"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-[#E8F0FE] to-[#D2E3FC] text-[#0B57D0] flex items-center justify-center shrink-0">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3 id="confirm-gdoc-title" className="font-display text-base font-semibold text-[#202124]">
                    Save Study Notes to Google Docs?
                  </h3>
                  <p className="text-xs text-[#5F6368] leading-relaxed">
                    This will create a new document in your Google Docs account ({googleUser?.email || 'signed-in account'}) containing your personalized weak-area diagnosis, bulleted revision points, and question try breakdown.
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-[#E8EAED] bg-[#F8FAFD] px-3.5 py-2.5 text-xs space-y-1">
                <p className="text-[#5F6368]">Document Title:</p>
                <p className="font-medium text-[#202124]">{docTitleInput.trim() || studyNotes.docTitle}</p>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDocConfirmModal(false)}
                  className="px-4 py-2 rounded-lg border border-[#DADCE0] bg-white hover:bg-[#F1F3F4] text-xs font-medium text-[#3C4043] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSaveToGoogleDocs}
                  className="px-4 py-2 rounded-lg btn-google-primary text-xs font-medium text-white"
                >
                  Confirm &amp; Create Google Doc
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
