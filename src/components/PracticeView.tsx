import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Eye,
  Lightbulb,
  Loader2,
  Send,
  SlidersHorizontal,
  XCircle,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import React, { useEffect, useRef, useState } from 'react';
import type {
  GenerationProgress,
  QuestionAttempt,
  QuizAttemptRecord,
  QuizDeck,
  QuizGenerationParams,
  QuizQuestion,
  TutorMessage,
  UploadedLectureFile,
} from '../types/quiz.ts';
import { FormulaBlock, MathText } from '../utils/mathFormat.tsx';
import { normalizeAnswerText } from '../utils/storage.ts';
import { EndScreenView } from './EndScreenView.tsx';

interface PracticeViewProps {
  deck: QuizDeck | null;
  attemptRecord: QuizAttemptRecord | null;
  maxAttempts: 1 | 2 | 3;
  onChangeMaxAttempts: (attempts: 1 | 2 | 3) => void;
  initialQuestionIndex?: number;
  sessionSourceFile: UploadedLectureFile | null;
  isGenerating: boolean;
  generationProgress: GenerationProgress | null;
  generationError: string | null;
  onClearGenerationError: () => void;
  onGenerateContinuationQuiz: (params: QuizGenerationParams) => Promise<boolean>;
  onUpdateAttempt: (
    deckId: string,
    questionId: string,
    patch: Partial<QuestionAttempt> & { selectedAnswer?: string; isCorrect?: boolean }
  ) => void;
  onSaveAttemptRecordMeta: (
    deckId: string,
    patch: Partial<Pick<QuizAttemptRecord, 'studyNotes' | 'savedDocUrl' | 'savedDocTitle'>>
  ) => void;
  onRetakeDeck: (deckId: string) => void;
  onGoToStudio: () => void;
  onGoToLibrary: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export const PracticeView: React.FC<PracticeViewProps> = ({
  deck,
  attemptRecord,
  maxAttempts,
  onChangeMaxAttempts,
  initialQuestionIndex = 0,
  sessionSourceFile,
  isGenerating,
  generationProgress,
  generationError,
  onClearGenerationError,
  onGenerateContinuationQuiz,
  onUpdateAttempt,
  onSaveAttemptRecordMeta,
  onRetakeDeck,
  onGoToStudio,
  onGoToLibrary,
}) => {
  const [questionIndex, setQuestionIndex] = useState(initialQuestionIndex);
  const [showEndScreen, setShowEndScreen] = useState(false);
  const [draftAnswer, setDraftAnswer] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [revealedSolutionOnly, setRevealedSolutionOnly] = useState<Record<string, boolean>>({});
  const [tutorInput, setTutorInput] = useState('');
  const [isTutorStreaming, setIsTutorStreaming] = useState(false);
  const [streamingTutorReply, setStreamingTutorReply] = useState('');
  const [tutorError, setTutorError] = useState<string | null>(null);
  const chatBottomRef = useRef<HTMLDivElement>(null);
  const tutorAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setQuestionIndex(initialQuestionIndex);
    setShowEndScreen(false);
  }, [deck?.id, initialQuestionIndex]);

  useEffect(() => {
    if (tutorAbortRef.current) {
      tutorAbortRef.current.abort('question-changed');
      tutorAbortRef.current = null;
    }
    setIsTutorStreaming(false);
    if (!deck) return;
    const currentQ = deck.questions[questionIndex];
    if (!currentQ) return;
    const existing = attemptRecord?.attempts[currentQ.id];
    setDraftAnswer(existing?.selectedAnswer ?? '');
    setTutorInput('');
    setTutorError(null);
    setStreamingTutorReply('');
  }, [deck?.id, questionIndex]);

  useEffect(() => {
    return () => {
      if (tutorAbortRef.current) {
        tutorAbortRef.current.abort('unmount');
        tutorAbortRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [streamingTutorReply, attemptRecord?.attempts]);

  if (!deck) {
    return (
      <main className="max-w-[960px] mx-auto px-4 sm:px-6 py-16">
        <div className="rounded-xl surface-card p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#E8F0FE] to-[#D2E3FC] text-[#0B57D0] flex items-center justify-center mx-auto shadow-xs">
            <BookOpen className="w-6 h-6" />
          </div>
          <h1 className="font-display text-2xl font-semibold text-[#202124]">
            No active practice quiz selected
          </h1>
          <p className="text-sm text-[#5F6368] max-w-md mx-auto">
            Generate a new quiz from your STEM lecture notes in Studio or open a saved deck from your Library.
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onGoToStudio}
              className="btn-google-primary text-white text-sm font-medium px-5 py-2.5 rounded-lg"
            >
              Go to Studio
            </button>
            <button
              type="button"
              onClick={onGoToLibrary}
              className="border border-[#DADCE0] bg-white hover:bg-[#F1F3F4] text-[#202124] text-sm font-medium px-5 py-2.5 rounded-lg transition-colors"
            >
              Browse Library
            </button>
          </div>
        </div>
      </main>
    );
  }

  const question: QuizQuestion = deck.questions[questionIndex] ?? deck.questions[0];
  const attemptsMap = attemptRecord?.attempts ?? {};
  const activeAttempt = attemptsMap[question.id];
  const isChecked = Boolean(activeAttempt?.checkedAt);
  const attemptsUsed = activeAttempt?.attemptsUsed ?? (isChecked ? 1 : 0);
  const wrongAnswers = activeAttempt?.wrongAnswers ?? [];
  const remainingChances = Math.max(0, maxAttempts - attemptsUsed);
  const isSolutionVisible = isChecked || Boolean(revealedSolutionOnly[question.id]);

  const answeredCount = deck.questions.filter((q) => Boolean(attemptsMap[q.id]?.checkedAt)).length;
  const allCompleted = deck.questions.length > 0 && answeredCount === deck.questions.length;

  const evaluateAnswer = (submitted: string): boolean => {
    const normSub = normalizeAnswerText(submitted);
    const normCorrect = normalizeAnswerText(question.correctAnswer);
    if (normSub === normCorrect) return true;
    if (question.acceptableAnswers && question.acceptableAnswers.length > 0) {
      return question.acceptableAnswers.some((alt) => normalizeAnswerText(alt) === normSub);
    }
    return false;
  };

  const handleCheckAnswer = () => {
    const trimmed = draftAnswer.trim();
    if (!trimmed || isChecked) return;

    const correct = evaluateAnswer(trimmed);
    const nextAttemptsUsed = attemptsUsed + 1;

    if (correct) {
      onUpdateAttempt(deck.id, question.id, {
        selectedAnswer: trimmed,
        isCorrect: true,
        attemptsUsed: nextAttemptsUsed,
        checkedAt: new Date().toISOString(),
      });
      return;
    }

    const nextWrongAnswers = wrongAnswers.some(
      (w) => normalizeAnswerText(w) === normalizeAnswerText(trimmed)
    )
      ? wrongAnswers
      : [...wrongAnswers, trimmed];

    if (nextAttemptsUsed < maxAttempts) {
      onUpdateAttempt(deck.id, question.id, {
        selectedAnswer: '',
        isCorrect: false,
        attemptsUsed: nextAttemptsUsed,
        wrongAnswers: nextWrongAnswers,
      });
      setDraftAnswer('');
    } else {
      onUpdateAttempt(deck.id, question.id, {
        selectedAnswer: trimmed,
        isCorrect: false,
        attemptsUsed: nextAttemptsUsed,
        wrongAnswers: nextWrongAnswers,
        checkedAt: new Date().toISOString(),
      });
    }
  };

  const handleToggleHint = () => {
    onUpdateAttempt(deck.id, question.id, {
      revealedHint: !activeAttempt?.revealedHint,
    });
  };

  const handleAskTutor = async (customPrompt?: string) => {
    const query = (customPrompt ?? tutorInput).trim();
    if (!query || isTutorStreaming) return;

    setTutorError(null);
    if (!customPrompt) setTutorInput('');

    const userMsg: TutorMessage = {
      id: `msg-${Date.now()}-u`,
      role: 'user',
      content: query,
      timestamp: new Date().toISOString(),
    };

    const existingMessages = activeAttempt?.followUpMessages ?? [];
    const updatedMessages = [...existingMessages, userMsg];

    onUpdateAttempt(deck.id, question.id, {
      followUpMessages: updatedMessages,
    });

    setIsTutorStreaming(true);
    setStreamingTutorReply('');

    const controller = new AbortController();
    tutorAbortRef.current = controller;
    let didTimeout = false;
    const timeoutId = window.setTimeout(() => {
      didTimeout = true;
      controller.abort('timeout');
    }, 50000);

    try {
      const response = await fetch('/api/tutor/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          question: {
            prompt: question.prompt,
            questionType: question.questionType,
            options: question.options,
            correctAnswer: question.correctAnswer,
            keyConcept: question.keyConcept,
            stepByStepExplanation: question.stepByStepExplanation,
          },
          studentAnswer: activeAttempt?.selectedAnswer ?? draftAnswer,
          wrongAnswers,
          isSolutionRevealed: isSolutionVisible,
          studentQuestion: query,
          history: existingMessages.map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      if (!response.ok || !response.body) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody.error || 'Unable to reach tutor service.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let assembled = '';

      const processSseBlock = (block: string) => {
        const trimmed = block.trim();
        if (!trimmed) return;
        const lines = trimmed.split('\n');
        const eventLine = lines.find((l) => l.startsWith('event:'));
        const dataLines = lines
          .filter((l) => l.startsWith('data:'))
          .map((l) => l.slice(5).trim());
        if (dataLines.length === 0) return;

        const eventType = eventLine ? eventLine.slice(6).trim() : 'message';
        const data = JSON.parse(dataLines.join('\n')) as { text?: string; error?: string };

        if (eventType === 'token' && data.text) {
          assembled += data.text;
          setStreamingTutorReply(assembled);
        } else if (eventType === 'error') {
          throw new Error(data.error || 'Tutor stream interrupted.');
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) {
          buffer += decoder.decode();
          break;
        }
        buffer += decoder.decode(value, { stream: true });
        buffer = buffer.replace(/\r\n/g, '\n');

        const blocks = buffer.split('\n\n');
        buffer = blocks.pop() ?? '';

        for (const block of blocks) {
          processSseBlock(block);
        }
      }

      if (buffer.trim()) {
        for (const block of buffer.replace(/\r\n/g, '\n').split('\n\n')) {
          processSseBlock(block);
        }
      }

      if (assembled.trim()) {
        const tutorMsg: TutorMessage = {
          id: `msg-${Date.now()}-t`,
          role: 'tutor',
          content: assembled.trim(),
          timestamp: new Date().toISOString(),
        };
        onUpdateAttempt(deck.id, question.id, {
          followUpMessages: [...updatedMessages, tutorMsg],
        });
      } else {
        setTutorError('The AI Tutor did not return a response. Please try again.');
      }
    } catch (err) {
      if (controller.signal.aborted && !didTimeout) {
        return;
      }
      setTutorError(
        didTimeout
          ? 'Tutor request timed out. Please try sending your question again.'
          : err instanceof Error
            ? err.message
            : 'Failed to receive tutor response.'
      );
    } finally {
      window.clearTimeout(timeoutId);
      if (tutorAbortRef.current === controller) {
        tutorAbortRef.current = null;
      }
      setIsTutorStreaming(false);
      setStreamingTutorReply('');
    }
  };

  return (
    <main className="max-w-[1320px] mx-auto px-4 sm:px-6 py-7 lg:py-9 space-y-6">
      {/* Header & Progress Bar */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#DADCE0] pb-5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#5F6368] tabular-nums">
            <span className="font-medium text-[#1A73E8]">{deck.subjectArea}</span>
            <span aria-hidden="true">·</span>
            <span>{deck.difficulty}</span>
            <span aria-hidden="true">·</span>
            <span>{deck.focusMode}</span>
            <span aria-hidden="true">·</span>
            <span>
              {maxAttempts} {maxAttempts === 1 ? 'Chance' : 'Chances'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {answeredCount}/{deck.questions.length} Answered
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-[28px] font-semibold text-[#202124] tracking-tight text-balance">
            {deck.title}
          </h1>
        </div>

        {/* Question Number Strip + Quiz Settings Toggle */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap" role="tablist" aria-label="Quiz questions">
            {deck.questions.map((q, idx) => {
              const att = attemptsMap[q.id];
              const isCurrent = !showEndScreen && idx === questionIndex;
              const solvedCorrect = att?.checkedAt && att.isCorrect;
              const solvedWrong = att?.checkedAt && !att.isCorrect;

              let classes =
                'bg-white border-[#DADCE0] text-[#5F6368] hover:border-[#AECBFA] hover:text-[#202124]';
              if (solvedCorrect) {
                classes = 'bg-[#E6F4EA] border-[#A8DAB5] text-[#137333]';
              } else if (solvedWrong) {
                classes = 'bg-[#FCE8E6] border-[#F6AEA9] text-[#C5221F]';
              }
              if (isCurrent) {
                classes += ' ring-2 ring-[#1A73E8] ring-offset-1 border-[#1A73E8] font-semibold';
              }

              return (
                <motion.button
                  key={q.id}
                  type="button"
                  role="tab"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.96 }}
                  transition={{ duration: 0.14 }}
                  aria-selected={isCurrent}
                  aria-label={`Question ${idx + 1}${
                    solvedCorrect ? ' (Correct)' : solvedWrong ? ' (Needs review)' : ''
                  }`}
                  onClick={() => {
                    setShowEndScreen(false);
                    setQuestionIndex(idx);
                  }}
                  className={`w-9 h-9 rounded-lg border text-xs font-medium tabular-nums transition-colors ${classes}`}
                >
                  {idx + 1}
                </motion.button>
              );
            })}

            {allCompleted && (
              <motion.button
                type="button"
                role="tab"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.97 }}
                transition={{ duration: 0.14 }}
                aria-selected={showEndScreen}
                onClick={() => setShowEndScreen(true)}
                className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                  showEndScreen
                    ? 'bg-gradient-to-r from-[#1A73E8] to-[#0B57D0] border-[#1A73E8] text-white ring-2 ring-[#1A73E8] ring-offset-1 shadow-xs'
                    : 'bg-gradient-to-r from-[#EEF4FF] to-[#E8F0FE] border-[#AECBFA] text-[#0B57D0] hover:border-[#8AB4F8]'
                }`}
              >
                <Award className="w-3.5 h-3.5" />
                End Screen
              </motion.button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowSettings((prev) => !prev)}
            aria-expanded={showSettings}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
              showSettings
                ? 'border-[#1A73E8] bg-[#E8F0FE] text-[#174EA6]'
                : 'border-[#DADCE0] bg-white hover:bg-[#F1F3F4] text-[#3C4043]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Settings
          </button>
        </div>
      </div>

      {/* Collapsible Quiz Settings Bar */}
      <AnimatePresence initial={false}>
        {showSettings && (
          <motion.section
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-xl surface-card px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div>
              <h2 className="font-display text-sm font-semibold text-[#202124]">
                Quiz Attempt Settings
              </h2>
              <p className="text-xs text-[#5F6368] mt-0.5">
                Choose how many chances you get on a wrong answer before the correct solution is revealed.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#F1F3F4] rounded-lg shrink-0">
              {([1, 2, 3] as const).map((chances) => {
                const active = maxAttempts === chances;
                return (
                  <button
                    key={chances}
                    type="button"
                    onClick={() => onChangeMaxAttempts(chances)}
                    className={`py-1.5 px-3 text-xs font-medium rounded-md transition-colors tabular-nums whitespace-nowrap ${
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
          </motion.section>
        )}
      </AnimatePresence>

      {/* Post-Exam End Screen OR Active Question Workspace */}
      {allCompleted && showEndScreen ? (
        <EndScreenView
          deck={deck}
          attemptRecord={attemptRecord}
          maxAttempts={maxAttempts}
          onChangeMaxAttempts={onChangeMaxAttempts}
          sessionSourceFile={sessionSourceFile}
          isGenerating={isGenerating}
          generationProgress={generationProgress}
          generationError={generationError}
          onClearGenerationError={onClearGenerationError}
          onGenerateContinuationQuiz={onGenerateContinuationQuiz}
          onReviewQuestion={(idx) => {
            setQuestionIndex(idx);
            setShowEndScreen(false);
          }}
          onRetakeDeck={(id) => {
            onRetakeDeck(id);
            setQuestionIndex(0);
            setRevealedSolutionOnly({});
            setShowEndScreen(false);
          }}
          onGoToStudio={onGoToStudio}
          onGoToLibrary={onGoToLibrary}
          onSaveAttemptRecordMeta={onSaveAttemptRecordMeta}
        />
      ) : (
        <>
          {/* Compact banner while reviewing old questions after exam completion */}
          {allCompleted && (
            <section className="rounded-xl border border-[#AECBFA] bg-gradient-to-r from-[#EEF4FF] via-[#F4F8FF] to-[#EEF9F2] px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
              <p className="text-xs sm:text-sm text-[#174EA6] font-medium">
                You have finished all {deck.questions.length} questions. Review any step-by-step derivation or return to the End Screen for personalized study notes and Google Docs export.
              </p>
              <button
                type="button"
                onClick={() => setShowEndScreen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg btn-google-primary text-xs font-medium text-white shrink-0 whitespace-nowrap"
              >
                <Award className="w-3.5 h-3.5" />
                Back to End Screen
              </button>
            </section>
          )}

          {/* Main 2-Column Practice Stage */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Left: Active Question */}
        <section className="lg:col-span-7 rounded-xl surface-card p-6 sm:p-7">
          <AnimatePresence mode="wait">
            <motion.div
              key={question.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
          <div className="flex items-center justify-between gap-4">
            <p className="text-xs font-medium text-[#5F6368] tabular-nums">
              Question {questionIndex + 1} of {deck.questions.length} · {question.keyConcept}
            </p>
            {isChecked && (
              <motion.span
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                  activeAttempt?.isCorrect ? 'text-[#137333]' : 'text-[#C5221F]'
                }`}
              >
                {activeAttempt?.isCorrect ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    Correct
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4" />
                    Needs Review
                  </>
                )}
              </motion.span>
            )}
          </div>

          <div className="text-[17px] leading-relaxed font-medium text-[#202124]">
            <MathText text={question.prompt} />
          </div>

          {/* Answer Input Area */}
          {question.questionType === 'multiple_choice' && question.options.length > 0 ? (
            <div className="space-y-2.5" role="radiogroup" aria-label="Answer choices">
              {question.options.map((option, optIdx) => {
                const normOption = normalizeAnswerText(option);
                const isSelected = (isChecked ? activeAttempt?.selectedAnswer : draftAnswer) === option;
                const isCorrectOpt = normOption === normalizeAnswerText(question.correctAnswer);
                const wasTriedWrong = wrongAnswers.some((w) => normalizeAnswerText(w) === normOption);

                let cardStyle =
                  'border-[#DADCE0] bg-white hover:border-[#AECBFA] hover:bg-gradient-to-r hover:from-[#F8FBFF] hover:to-[#F3F8FF] text-[#202124]';
                let letterStyle = 'bg-[#F1F3F4] text-[#5F6368]';

                if (isChecked) {
                  if (isCorrectOpt) {
                    cardStyle = 'border-[#81C995] bg-gradient-to-r from-[#E6F4EA] to-[#F2FBF5] text-[#0D652D] shadow-xs';
                    letterStyle = 'bg-[#137333] text-white';
                  } else if (isSelected && !isCorrectOpt) {
                    cardStyle = 'border-[#F28B82] bg-gradient-to-r from-[#FCE8E6] to-[#FFF4F3] text-[#A50E0E]';
                    letterStyle = 'bg-[#C5221F] text-white';
                  } else if (wasTriedWrong) {
                    cardStyle = 'border-[#F6AEA9] bg-[#FCE8E6]/35 text-[#A50E0E]/80';
                    letterStyle = 'bg-[#FCE8E6] text-[#C5221F]';
                  } else {
                    cardStyle = 'border-[#E8EAED] bg-[#F8F9FA] text-[#5F6368]';
                  }
                } else if (wasTriedWrong) {
                  cardStyle = 'border-[#F6AEA9] bg-[#FCE8E6]/40 text-[#A50E0E]/75 cursor-not-allowed';
                  letterStyle = 'bg-[#FCE8E6] text-[#C5221F]';
                } else if (isSelected) {
                  cardStyle = 'border-[#1A73E8] bg-gradient-to-r from-[#EDF4FF] to-[#F4F8FF] text-[#174EA6] shadow-xs';
                  letterStyle = 'bg-gradient-to-br from-[#1A73E8] to-[#0B57D0] text-white';
                }

                const interactive = !isChecked && !wasTriedWrong;

                return (
                  <motion.button
                    key={`${question.id}-opt-${optIdx}`}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={!interactive}
                    whileHover={interactive ? { y: -1 } : undefined}
                    whileTap={interactive ? { scale: 0.992 } : undefined}
                    transition={{ duration: 0.14 }}
                    onClick={() => setDraftAnswer(option)}
                    className={`w-full text-left flex items-start gap-3.5 rounded-xl border px-4 py-3.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] ${cardStyle}`}
                  >
                    <span
                      className={`w-6 h-6 rounded-md text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 transition-colors ${letterStyle}`}
                    >
                      {OPTION_LETTERS[optIdx] ?? optIdx + 1}
                    </span>
                    <span className="text-[14.5px] leading-relaxed flex-1">
                      <MathText text={option} />
                    </span>
                    {!isChecked && wasTriedWrong && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#C5221F] shrink-0 mt-0.5">
                        <XCircle className="w-3.5 h-3.5" />
                        Tried
                      </span>
                    )}
                    {isChecked && isCorrectOpt && (
                      <CheckCircle2 className="w-4 h-4 text-[#137333] shrink-0 mt-1" />
                    )}
                    {isChecked && isSelected && !isCorrectOpt && (
                      <XCircle className="w-4 h-4 text-[#C5221F] shrink-0 mt-1" />
                    )}
                  </motion.button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3">
              <label htmlFor="short-answer-input" className="block text-xs font-medium text-[#5F6368]">
                Your Answer
              </label>
              <input
                id="short-answer-input"
                type="text"
                value={isChecked ? activeAttempt?.selectedAnswer ?? '' : draftAnswer}
                onChange={(e) => setDraftAnswer(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCheckAnswer();
                }}
                disabled={isChecked}
                placeholder="Type your numeric value or simplified expression..."
                className="w-full rounded-lg border border-[#DADCE0] px-4 py-3 text-sm font-mono text-[#202124] focus:outline-none focus:border-[#1A73E8] focus:ring-2 focus:ring-[#E8F0FE] disabled:bg-[#F8F9FA] transition-shadow"
              />
              {isChecked && !activeAttempt?.isCorrect && (
                <p className="text-xs text-[#137333] font-medium">
                  Expected answer: <MathText text={question.correctAnswer} />
                </p>
              )}
            </div>
          )}

          {/* Second-Chance / Retry Feedback Notice */}
          <AnimatePresence>
            {!isChecked && attemptsUsed > 0 && remainingChances > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                role="status"
                className="rounded-xl border border-[#FDE293] bg-gradient-to-r from-[#FEF7E0] to-[#FFFDF5] px-4 py-3 flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 text-[#B06000] shrink-0 mt-0.5" />
                <div className="text-xs sm:text-[13px] text-[#3C4043] leading-relaxed">
                  <span className="font-semibold text-[#B06000]">Not quite — try again. </span>
                  <span className="tabular-nums">
                    You have {remainingChances} {remainingChances === 1 ? 'chance' : 'chances'} remaining before the correct answer is revealed.
                  </span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Hint Box */}
          <AnimatePresence>
            {activeAttempt?.revealedHint && (
              <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="rounded-xl border border-[#FDE293] bg-gradient-to-r from-[#FEF7E0] to-[#FFFBF0] px-4 py-3.5 space-y-1"
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#B06000]">
                  <Lightbulb className="w-3.5 h-3.5" />
                  <span>Guided Hint</span>
                </div>
                <p className="text-sm text-[#3C4043] leading-relaxed">
                  <MathText text={question.hint} />
                </p>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Bottom Controls */}
          <div className="pt-2 border-t border-[#F1F3F4] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {!isChecked && (
                <button
                  type="button"
                  onClick={handleCheckAnswer}
                  disabled={!draftAnswer.trim()}
                  className="btn-google-primary disabled:text-[#80868B] text-white text-sm font-medium px-5 py-2.5 rounded-lg whitespace-nowrap"
                >
                  Check Answer
                </button>
              )}
              <button
                type="button"
                onClick={handleToggleHint}
                className="inline-flex items-center gap-1.5 border border-[#DADCE0] bg-white hover:bg-[#F1F3F4] text-[#3C4043] text-xs font-medium px-3.5 py-2.5 rounded-lg transition-colors whitespace-nowrap"
              >
                <Lightbulb className="w-3.5 h-3.5 text-[#B06000]" />
                {activeAttempt?.revealedHint ? 'Hide Hint' : 'Show Hint'}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={questionIndex === 0}
                onClick={() => setQuestionIndex((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 border border-[#DADCE0] bg-white hover:bg-[#F1F3F4] disabled:opacity-40 text-[#3C4043] text-xs font-medium px-3 py-2 rounded-lg transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Previous
              </button>
              {allCompleted && questionIndex >= deck.questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setShowEndScreen(true)}
                  className="inline-flex items-center gap-1.5 btn-google-primary text-white text-xs font-medium px-4 py-2 rounded-lg whitespace-nowrap"
                >
                  <Award className="w-3.5 h-3.5" />
                  Finish Exam &amp; View End Screen
                </button>
              ) : (
                <button
                  type="button"
                  disabled={questionIndex >= deck.questions.length - 1}
                  onClick={() =>
                    setQuestionIndex((i) => Math.min(deck.questions.length - 1, i + 1))
                  }
                  className="inline-flex items-center gap-1 border border-[#DADCE0] bg-white hover:bg-[#F1F3F4] disabled:opacity-40 text-[#3C4043] text-xs font-medium px-3 py-2 rounded-lg transition-colors"
                >
                  Next
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
            </motion.div>
          </AnimatePresence>
        </section>

        {/* Right: Step-by-Step Derivation & Always-Available AI Tutor */}
        <aside className="lg:col-span-5 space-y-5">
          <AnimatePresence mode="wait">
            {!isSolutionVisible ? (
              <motion.div
                key={`${question.id}-locked`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="rounded-xl surface-card p-6 space-y-3"
              >
                <h2 className="font-display text-base font-semibold text-[#202124]">
                  Step-by-Step Derivation
                </h2>
                <p className="text-sm text-[#5F6368] leading-relaxed">
                  Submit your answer to unlock the full derivation for{' '}
                  <span className="font-medium text-[#202124]">{question.keyConcept}</span>, or ask the AI Tutor below for guidance while you work.
                </p>
                <div className="pt-1 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setRevealedSolutionOnly((prev) => ({ ...prev, [question.id]: true }))
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1A73E8] hover:underline"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Reveal solution early
                  </button>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key={`${question.id}-unlocked`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="rounded-xl surface-card overflow-hidden"
              >
                <div className="px-6 py-4 border-b border-[#F1F3F4] bg-gradient-to-r from-[#F6F9FF] via-white to-[#F4FBF6] flex items-center justify-between">
                  <h2 className="font-display text-base font-semibold text-[#202124]">
                    Step-by-Step Derivation
                  </h2>
                  <span className="text-xs text-[#5F6368] tabular-nums">
                    {question.stepByStepExplanation.length} steps
                  </span>
                </div>

                <div className="p-6 space-y-5">
                  {question.stepByStepExplanation.map((step, idx) => (
                    <motion.div
                      key={`${question.id}-step-${idx}`}
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.18,
                        delay: Math.min(idx * 0.04, 0.24),
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className="space-y-2"
                    >
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-mono text-xs font-semibold text-[#1A73E8] tabular-nums shrink-0">
                          {String(idx + 1).padStart(2, '0')}.
                        </span>
                        <h3 className="text-sm font-semibold text-[#202124]">
                          {step.stepTitle}
                        </h3>
                      </div>
                      <p className="text-[13.5px] text-[#3C4043] leading-relaxed pl-7">
                        <MathText text={step.detail} />
                      </p>
                      {step.formula && (
                        <div className="pl-7">
                          <FormulaBlock formula={step.formula} />
                        </div>
                      )}
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Always-available Socratic AI Tutor */}
          <div className="rounded-xl surface-card overflow-hidden">
            <div className="px-5 py-4 border-b border-[#F1F3F4] bg-gradient-to-r from-[#F8FAFD] via-white to-[#F3F8FF]">
              <h3 className="font-display text-sm font-semibold text-[#202124]">
                Ask AI Tutor
              </h3>
              <p className="text-xs text-[#5F6368] mt-0.5 leading-relaxed">
                {isSolutionVisible
                  ? 'Need help on a specific algebraic step or concept? Ask a follow-up question.'
                  : 'Ask for help setting up equations or checking your work. The tutor guides without giving away the answer unless asked directly.'}
              </p>
            </div>

            <div className="bg-[#F8FAFD] p-5 space-y-4">
              {/* Context-aware quick starters */}
              {(activeAttempt?.followUpMessages ?? []).length === 0 && !isTutorStreaming && (
                <div className="flex flex-wrap gap-2">
                  {(isSolutionVisible
                    ? [
                        'Why does this method apply here?',
                        'Walk through a similar example',
                        'What common mistake should I avoid?',
                      ]
                    : [
                        'Which formula or rule applies?',
                        'Help me set up the first step',
                        'What unit or sign trap should I watch for?',
                      ]
                  ).map((quick) => (
                    <button
                      key={quick}
                      type="button"
                      onClick={() => handleAskTutor(quick)}
                      className="text-xs text-[#0B57D0] bg-white hover:bg-[#EDF4FF] border border-[#DADCE0] hover:border-[#AECBFA] rounded-lg px-3 py-1.5 transition-colors text-left shadow-2xs"
                    >
                      {quick}
                    </button>
                  ))}
                </div>
              )}

              {/* Thread */}
              {((activeAttempt?.followUpMessages ?? []).length > 0 || isTutorStreaming) && (
                <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
                  {(activeAttempt?.followUpMessages ?? []).map((msg) => (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className={`rounded-xl px-4 py-3 text-[13.5px] leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-gradient-to-r from-[#E8F0FE] to-[#EDF4FF] text-[#174EA6] ml-6'
                          : 'bg-white border border-[#DADCE0] text-[#202124] mr-2 shadow-2xs'
                      }`}
                    >
                      <p className="text-[11px] font-medium mb-1 opacity-75">
                        {msg.role === 'user' ? 'You' : 'Axiom Tutor'}
                      </p>
                      <div className="whitespace-pre-wrap">
                        <MathText text={msg.content} />
                      </div>
                    </motion.div>
                  ))}

                  {isTutorStreaming && (
                    <div className="rounded-xl bg-white border border-[#AECBFA] px-4 py-3 text-[13.5px] leading-relaxed text-[#202124] mr-2 shadow-2xs">
                      <p className="text-[11px] font-medium text-[#1A73E8] mb-1 flex items-center gap-1.5">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>Axiom Tutor is typing...</span>
                      </p>
                      <div className="whitespace-pre-wrap">
                        <MathText text={streamingTutorReply || '...'} />
                      </div>
                    </div>
                  )}
                  <div ref={chatBottomRef} />
                </div>
              )}

              {tutorError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 text-xs text-[#C5221F] bg-[#FCE8E6]/70 border border-[#F6AEA9] rounded-lg px-3 py-2"
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{tutorError}</span>
                </div>
              )}

              {/* Input bar */}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={tutorInput}
                  onChange={(e) => setTutorInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAskTutor();
                  }}
                  disabled={isTutorStreaming}
                  placeholder={
                    isSolutionVisible
                      ? 'Ask about any step or formula...'
                      : 'Share your step or ask for a hint without spoiling...'
                  }
                  className="flex-1 bg-white border border-[#DADCE0] rounded-lg px-3.5 py-2 text-sm text-[#202124] placeholder:text-[#80868B] focus:outline-none focus:border-[#1A73E8] focus:ring-2 focus:ring-[#E8F0FE]"
                />
                <button
                  type="button"
                  onClick={() => handleAskTutor()}
                  disabled={!tutorInput.trim() || isTutorStreaming}
                  aria-label="Send message to AI Tutor"
                  className="btn-google-primary disabled:text-[#80868B] text-white p-2.5 rounded-lg shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </aside>
      </div>
        </>
      )}
    </main>
  );
};
