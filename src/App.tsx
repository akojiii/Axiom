import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { useEffect, useState } from 'react';
import { LibraryView } from './components/LibraryView.tsx';
import { MasteryView } from './components/MasteryView.tsx';
import { PracticeView } from './components/PracticeView.tsx';
import { StudioView } from './components/StudioView.tsx';
import { TopBar } from './components/TopBar.tsx';
import type {
  AppView,
  DifficultyLevel,
  FocusMode,
  GenerationProgress,
  QuestionAttempt,
  QuizAttemptRecord,
  QuizDeck,
  QuizGenerationParams,
  UploadedLectureFile,
  UserSettings,
} from './types/quiz.ts';
import {
  loadAttemptRecords,
  loadSavedDecks,
  loadUserSettings,
  saveAttemptRecords,
  saveDecks,
  saveUserSettings,
} from './utils/storage.ts';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('studio');
  const [decks, setDecks] = useState<QuizDeck[]>(() => loadSavedDecks());
  const [attemptRecords, setAttemptRecords] = useState<Record<string, QuizAttemptRecord>>(() =>
    loadAttemptRecords()
  );
  const [sessionSourceFiles, setSessionSourceFiles] = useState<Record<string, UploadedLectureFile>>(
    {}
  );

  const [activeDeckId, setActiveDeckId] = useState<string | null>(() => {
    const initialDecks = loadSavedDecks();
    return initialDecks[0]?.id ?? null;
  });
  const [activeQuestionIndex, setActiveQuestionIndex] = useState(0);

  // Studio Intake State
  const [notesText, setNotesText] = useState('');
  const [uploadedFile, setUploadedFile] = useState<UploadedLectureFile | null>(null);
  const [questionCount, setQuestionCount] = useState<number>(5);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('Exam Prep');
  const [focusMode, setFocusMode] = useState<FocusMode>('Mixed');
  const [conceptualPercentage, setConceptualPercentage] = useState<number>(50);
  const [userSettings, setUserSettings] = useState<UserSettings>(() => loadUserSettings());
  const [isGenerating, setIsGenerating] = useState(false);
  const [progress, setProgress] = useState<GenerationProgress | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    saveDecks(decks);
  }, [decks]);

  useEffect(() => {
    saveAttemptRecords(attemptRecords);
  }, [attemptRecords]);

  useEffect(() => {
    saveUserSettings(userSettings);
  }, [userSettings]);

  const handleChangeMaxAttempts = (maxAttempts: 1 | 2 | 3) => {
    setUserSettings((prev) => ({ ...prev, maxAttempts }));
  };

  const rawActiveDeck = decks.find((d) => d.id === activeDeckId) ?? null;
  const activeDeck: QuizDeck | null =
    rawActiveDeck &&
    !rawActiveDeck.sourceNotes &&
    rawActiveDeck.sourcePreview &&
    notesText.trim().startsWith(rawActiveDeck.sourcePreview.trim())
      ? { ...rawActiveDeck, sourceNotes: notesText.trim() }
      : rawActiveDeck;

  const handleNewQuiz = () => {
    setErrorMessage(null);
    setActiveView('studio');
  };

  const runQuizGeneration = async (params: QuizGenerationParams): Promise<boolean> => {
    if (isGenerating || (!params.notesText.trim() && !params.file)) return false;

    setIsGenerating(true);
    setErrorMessage(null);
    setProgress({
      stage: 'analyzing',
      message: 'Reading lecture material and extracting core STEM concepts...',
      chars: 0,
    });

    try {
      const response = await fetch('/api/quiz/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          notesText: params.notesText,
          questionCount: params.questionCount,
          difficulty: params.difficulty,
          focusMode: params.focusMode,
          conceptualPercentage:
            params.focusMode === 'Mixed' ? params.conceptualPercentage ?? 50 : undefined,
          file: params.file,
        }),
      });

      if (!response.ok && !response.headers.get('content-type')?.includes('text/event-stream')) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.error || `Request failed with status ${response.status}`);
      }

      if (!response.body) {
        throw new Error('Streaming response is unavailable in this browser.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let generatedDeck: QuizDeck | null = null;

      const processSseBlock = (block: string): QuizDeck | null => {
        const trimmed = block.trim();
        if (!trimmed) return null;
        const lines = trimmed.split('\n');
        const eventLine = lines.find((l) => l.startsWith('event:'));
        const dataLines = lines
          .filter((l) => l.startsWith('data:'))
          .map((l) => l.slice(5).trim());
        if (dataLines.length === 0) return null;

        const eventType = eventLine ? eventLine.slice(6).trim() : 'message';
        const payload = JSON.parse(dataLines.join('\n')) as {
          stage?: string;
          message?: string;
          chars?: number;
          deck?: QuizDeck;
          reason?: string;
          error?: string;
        };

        if (eventType === 'progress') {
          setProgress({
            stage: payload.stage ?? 'analyzing',
            message: payload.message ?? 'Processing lecture notes...',
            chars: payload.chars ?? 0,
          });
        } else if (eventType === 'complete' && payload.deck) {
          return payload.deck;
        } else if (eventType === 'rejected') {
          throw new Error(
            payload.reason ||
              'Input could not be converted into a STEM quiz. Please provide clear math, science, or engineering notes.'
          );
        } else if (eventType === 'error') {
          throw new Error(payload.error || 'Failed to generate quiz.');
        }
        return null;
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
          const maybeDeck = processSseBlock(block);
          if (maybeDeck) generatedDeck = maybeDeck;
        }
      }

      if (buffer.trim()) {
        for (const block of buffer.replace(/\r\n/g, '\n').split('\n\n')) {
          const maybeDeck = processSseBlock(block);
          if (maybeDeck) generatedDeck = maybeDeck;
        }
      }

      if (!generatedDeck) {
        throw new Error('Quiz generation ended unexpectedly before returning questions.');
      }

      const savedDeck: QuizDeck = {
        ...generatedDeck,
        conceptualPercentage:
          generatedDeck.conceptualPercentage ??
          (params.focusMode === 'Mixed' ? params.conceptualPercentage ?? 50 : undefined),
        sourceNotes:
          generatedDeck.sourceNotes ??
          (params.notesText.trim() ? params.notesText.trim() : undefined),
        sourceFileName: generatedDeck.sourceFileName ?? params.file?.name ?? undefined,
        parentDeckId: params.parentDeckId,
        seriesId: params.seriesId,
      };

      if (params.file) {
        setSessionSourceFiles((prev) => ({
          ...prev,
          [savedDeck.id]: params.file!,
        }));
      }

      setDecks((prev) => [savedDeck, ...prev]);
      setAttemptRecords((prev) => ({
        ...prev,
        [savedDeck.id]: {
          deckId: savedDeck.id,
          startedAt: new Date().toISOString(),
          attempts: {},
        },
      }));
      setActiveDeckId(savedDeck.id);
      setActiveQuestionIndex(0);
      setActiveView('practice');
      return true;
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'An unexpected error occurred while generating the quiz.'
      );
      return false;
    } finally {
      setIsGenerating(false);
      setProgress(null);
    }
  };

  const handleGenerateQuiz = () => {
    void runQuizGeneration({
      notesText,
      file: uploadedFile,
      questionCount,
      difficulty,
      focusMode,
      conceptualPercentage,
    });
  };

  const handleUpdateAttempt = (
    deckId: string,
    questionId: string,
    patch: Partial<QuestionAttempt> & { selectedAnswer?: string; isCorrect?: boolean }
  ) => {
    setAttemptRecords((prev) => {
      const existingRecord = prev[deckId] ?? {
        deckId,
        startedAt: new Date().toISOString(),
        attempts: {},
      };
      const existingQuestionAttempt = existingRecord.attempts[questionId] ?? {
        selectedAnswer: '',
        isCorrect: false,
        revealedHint: false,
        followUpMessages: [],
        checkedAt: '',
      };

      const nextAttempt: QuestionAttempt = {
        ...existingQuestionAttempt,
        ...patch,
      };

      return {
        ...prev,
        [deckId]: {
          ...existingRecord,
          attempts: {
            ...existingRecord.attempts,
            [questionId]: nextAttempt,
          },
        },
      };
    });
  };

  const handleSaveAttemptRecordMeta = (
    deckId: string,
    patch: Partial<Pick<QuizAttemptRecord, 'studyNotes' | 'savedDocUrl' | 'savedDocTitle'>>
  ) => {
    setAttemptRecords((prev) => {
      const existingRecord = prev[deckId] ?? {
        deckId,
        startedAt: new Date().toISOString(),
        attempts: {},
      };
      return {
        ...prev,
        [deckId]: {
          ...existingRecord,
          ...patch,
        },
      };
    });
  };

  const handleRetakeDeck = (deckId: string) => {
    setDecks((prev) =>
      prev.map((d) => {
        if (d.id !== deckId) return d;
        return {
          ...d,
          questions: d.questions.map((q) => {
            if (q.questionType !== 'multiple_choice' || q.options.length < 2) return q;
            const shuffled = [...q.options];
            for (let i = shuffled.length - 1; i > 0; i -= 1) {
              const j = Math.floor(Math.random() * (i + 1));
              [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
            }
            return { ...q, options: shuffled };
          }),
        };
      })
    );
    setAttemptRecords((prev) => ({
      ...prev,
      [deckId]: {
        deckId,
        startedAt: new Date().toISOString(),
        attempts: {},
      },
    }));
    setActiveDeckId(deckId);
    setActiveQuestionIndex(0);
    setActiveView('practice');
  };

  const handleOpenDeck = (deckId: string, questionIdx = 0) => {
    setActiveDeckId(deckId);
    setActiveQuestionIndex(questionIdx);
    setActiveView('practice');
  };

  const handleDeleteDeck = (deckId: string) => {
    setDecks((prev) => prev.filter((d) => d.id !== deckId));
    setAttemptRecords((prev) => {
      const next = { ...prev };
      delete next[deckId];
      return next;
    });
    setSessionSourceFiles((prev) => {
      if (!(deckId in prev)) return prev;
      const next = { ...prev };
      delete next[deckId];
      return next;
    });
    if (activeDeckId === deckId) {
      const remaining = decks.filter((d) => d.id !== deckId);
      setActiveDeckId(remaining[0]?.id ?? null);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col google-ambient-canvas text-[#1F1F1F]">
        <TopBar
          activeView={activeView}
          onNavigate={setActiveView}
          onNewQuiz={handleNewQuiz}
          hasActiveDeck={Boolean(activeDeck)}
        />

        <div className="flex-1">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeView}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            >
              {activeView === 'studio' && (
                <StudioView
                  notesText={notesText}
                  onChangeNotesText={setNotesText}
                  uploadedFile={uploadedFile}
                  onChangeUploadedFile={setUploadedFile}
                  questionCount={questionCount}
                  onChangeQuestionCount={setQuestionCount}
                  difficulty={difficulty}
                  onChangeDifficulty={setDifficulty}
                  focusMode={focusMode}
                  onChangeFocusMode={setFocusMode}
                  conceptualPercentage={conceptualPercentage}
                  onChangeConceptualPercentage={setConceptualPercentage}
                  maxAttempts={userSettings.maxAttempts}
                  onChangeMaxAttempts={handleChangeMaxAttempts}
                  isGenerating={isGenerating}
                  progress={progress}
                  errorMessage={errorMessage}
                  onClearError={() => setErrorMessage(null)}
                  onGenerate={handleGenerateQuiz}
                />
              )}

              {activeView === 'practice' && (
                <PracticeView
                  deck={activeDeck}
                  attemptRecord={activeDeck ? attemptRecords[activeDeck.id] ?? null : null}
                  maxAttempts={userSettings.maxAttempts}
                  onChangeMaxAttempts={handleChangeMaxAttempts}
                  initialQuestionIndex={activeQuestionIndex}
                  sessionSourceFile={activeDeck ? sessionSourceFiles[activeDeck.id] ?? null : null}
                  isGenerating={isGenerating}
                  generationProgress={progress}
                  generationError={errorMessage}
                  onClearGenerationError={() => setErrorMessage(null)}
                  onGenerateContinuationQuiz={runQuizGeneration}
                  onUpdateAttempt={handleUpdateAttempt}
                  onSaveAttemptRecordMeta={handleSaveAttemptRecordMeta}
                  onRetakeDeck={handleRetakeDeck}
                  onGoToStudio={handleNewQuiz}
                  onGoToLibrary={() => setActiveView('library')}
                />
              )}

              {activeView === 'library' && (
                <LibraryView
                  decks={decks}
                  attemptRecords={attemptRecords}
                  onOpenDeck={handleOpenDeck}
                  onRetakeDeck={handleRetakeDeck}
                  onDeleteDeck={handleDeleteDeck}
                  onGoToStudio={() => setActiveView('studio')}
                />
              )}

              {activeView === 'mastery' && (
                <MasteryView
                  decks={decks}
                  attemptRecords={attemptRecords}
                  onOpenQuestion={handleOpenDeck}
                  onGoToStudio={() => setActiveView('studio')}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        <footer className="border-t border-[#E1E5EC] bg-white/80 backdrop-blur-xs mt-12">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#5F6368]">
          <p>Axiom Tutor · UN SDG 4: Quality Education — Automated STEM Practice &amp; Tutoring</p>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setActiveView('studio')}
              className="hover:text-[#202124] transition-colors"
            >
              Studio
            </button>
            <button
              type="button"
              onClick={() => setActiveView('library')}
              className="hover:text-[#202124] transition-colors"
            >
              Study Library
            </button>
            <button
              type="button"
              onClick={() => setActiveView('mastery')}
              className="hover:text-[#202124] transition-colors"
            >
              Mastery
            </button>
          </div>
        </div>
      </footer>
    </div>
    </MotionConfig>
  );
}
