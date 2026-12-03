import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Check,
  FileText,
  Image as ImageIcon,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import React, { useRef, useState } from 'react';
import { SAMPLE_LECTURE_DECKS } from '../data/sampleLectures.ts';
import type {
  DifficultyLevel,
  FocusMode,
  GenerationProgress,
  UploadedLectureFile,
} from '../types/quiz.ts';

interface StudioViewProps {
  notesText: string;
  onChangeNotesText: (text: string) => void;
  uploadedFile: UploadedLectureFile | null;
  onChangeUploadedFile: (file: UploadedLectureFile | null) => void;
  questionCount: number;
  onChangeQuestionCount: (count: number) => void;
  difficulty: DifficultyLevel;
  onChangeDifficulty: (diff: DifficultyLevel) => void;
  focusMode: FocusMode;
  onChangeFocusMode: (mode: FocusMode) => void;
  conceptualPercentage: number;
  onChangeConceptualPercentage: (pct: number) => void;
  maxAttempts: 1 | 2 | 3;
  onChangeMaxAttempts: (attempts: 1 | 2 | 3) => void;
  isGenerating: boolean;
  progress: GenerationProgress | null;
  errorMessage: string | null;
  onClearError: () => void;
  onGenerate: () => void;
}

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

export const StudioView: React.FC<StudioViewProps> = ({
  notesText,
  onChangeNotesText,
  uploadedFile,
  onChangeUploadedFile,
  questionCount,
  onChangeQuestionCount,
  difficulty,
  onChangeDifficulty,
  focusMode,
  onChangeFocusMode,
  conceptualPercentage,
  onChangeConceptualPercentage,
  maxAttempts,
  onChangeMaxAttempts,
  isGenerating,
  progress,
  errorMessage,
  onClearError,
  onGenerate,
}) => {
  const MAX_SLIDER_QUESTIONS = 15;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isCustomCountMode, setIsCustomCountMode] = useState(questionCount >= MAX_SLIDER_QUESTIONS);
  const [customCountInput, setCustomCountInput] = useState(String(questionCount));

  const handleFileSelected = (file: File) => {
    setFileError(null);
    onClearError();

    if (file.size > MAX_FILE_BYTES) {
      setFileError(
        `File "${file.name}" is ${formatFileSize(file.size)}, which exceeds the 10 MB limit. Please choose a smaller file.`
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
      setFileError(
        `Unsupported file type (${mime || file.name}). Upload a PNG, JPG, WEBP, PDF, TXT, or Markdown file.`
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : '';
      if (!base64) {
        setFileError('Could not read the selected file. Please try another file.');
        return;
      }
      onChangeUploadedFile({
        name: file.name,
        mimeType: mime,
        base64Data: base64,
        sizeBytes: file.size,
      });
    };
    reader.onerror = () => {
      setFileError('Failed to read the uploaded file.');
    };
    reader.readAsDataURL(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) {
      handleFileSelected(dropped);
    }
  };

  const handleLoadSample = (sampleId: string) => {
    const sample = SAMPLE_LECTURE_DECKS.find((item) => item.id === sampleId);
    if (!sample) return;
    setFileError(null);
    onClearError();
    onChangeUploadedFile(null);
    onChangeNotesText(sample.fullNotes);
    onChangeDifficulty(sample.recommendedDifficulty);
  };

  const stageOrder = ['analyzing', 'formulating', 'verifying'];
  const currentStageIndex = progress ? Math.max(0, stageOrder.indexOf(progress.stage)) : 0;

  return (
    <main className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 lg:py-10">
      <div className="mb-8 max-w-3xl">
        <p className="text-xs font-medium text-[#1A73E8] mb-2">
          SDG 4 · Quality Education · STEM Practice Studio
        </p>
        <h1 className="font-display text-3xl sm:text-[38px] font-semibold tracking-tight text-[#1F1F1F] leading-[1.15] text-balance">
          Turn lecture notes into{' '}
          <span className="bg-gradient-to-r from-[#1A73E8] via-[#0B57D0] to-[#1E8E3E] bg-clip-text text-transparent">
            guided STEM practice quizzes
          </span>
        </h1>
        <p className="mt-2.5 text-[15px] leading-relaxed text-[#5F6368] max-w-2xl">
          Paste formulas and concepts or upload photos and PDFs of your notes. Axiom Tutor builds targeted questions with step-by-step derivations.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Left Column: Multimodal Lecture Input */}
        <section className="lg:col-span-7 space-y-5">
          {/* File Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`rounded-xl border border-dashed transition-all duration-200 p-5 ${
              isDragging
                ? 'border-[#1A73E8] bg-gradient-to-br from-[#E8F0FE]/80 to-[#F3F8FF] scale-[1.01] shadow-sm'
                : 'border-[#D2D7E0] bg-white hover:border-[#AECBFA] shadow-[0_1px_2px_rgba(60,64,67,0.04)]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,.txt,.md"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileSelected(file);
                e.target.value = '';
              }}
            />

            {uploadedFile ? (
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-[#E8F0FE] to-[#D2E3FC] text-[#1A73E8] flex items-center justify-center shrink-0">
                    {uploadedFile.mimeType.startsWith('image/') ? (
                      <ImageIcon className="w-5 h-5" />
                    ) : (
                      <FileText className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#202124] truncate">
                      {uploadedFile.name}
                    </p>
                    <p className="text-xs text-[#5F6368] tabular-nums">
                      {uploadedFile.mimeType} · {formatFileSize(uploadedFile.sizeBytes)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onChangeUploadedFile(null)}
                  disabled={isGenerating}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5F6368] hover:text-[#C5221F] px-2.5 py-1.5 rounded-md hover:bg-[#FCE8E6]/60 transition-colors shrink-0 disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-[#F1F3F4] to-[#E8F0FE] text-[#1A73E8] flex items-center justify-center shrink-0">
                    <Upload className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-[#202124]">
                      Upload lecture photo, handwritten notes, or PDF
                    </p>
                    <p className="text-xs text-[#5F6368]">
                      Drag and drop or browse · PNG, JPG, WEBP, PDF, TXT up to 10 MB
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isGenerating}
                  className="px-4 py-2 text-xs font-medium text-[#1A73E8] bg-[#E8F0FE] hover:bg-[#D2E3FC] rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  Choose File
                </button>
              </div>
            )}
          </div>

          {fileError && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-xl border border-[#F6AEA9] bg-[#FCE8E6]/70 px-4 py-3 text-sm text-[#A50E0E]"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-[#C5221F]" />
              <div>
                <span className="font-medium">File validation notice: </span>
                <span>{fileError}</span>
              </div>
            </div>
          )}

          {/* Notes Editor */}
          <div className="rounded-xl surface-card overflow-hidden transition-shadow duration-200 focus-within:border-[#1A73E8] focus-within:ring-2 focus-within:ring-[#E8F0FE]">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#F1F3F4]">
              <label
                htmlFor="lecture-notes-input"
                className="text-sm font-medium text-[#202124]"
              >
                Lecture Notes or Problem Set Text
              </label>
              <div className="flex items-center gap-4 text-xs text-[#5F6368] tabular-nums">
                <span>{notesText.length.toLocaleString()} chars</span>
                {notesText.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onChangeNotesText('');
                      onClearError();
                    }}
                    disabled={isGenerating}
                    className="text-[#5F6368] hover:text-[#202124] font-medium disabled:opacity-50"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
            <textarea
              id="lecture-notes-input"
              value={notesText}
              onChange={(e) => {
                onChangeNotesText(e.target.value);
                if (errorMessage) onClearError();
              }}
              disabled={isGenerating}
              placeholder="Paste calculus derivations, physics formulas, algorithm notes, or chemistry mechanisms here — or pick a sample lecture below..."
              className="w-full min-h-[240px] px-5 py-4 text-[14.5px] leading-relaxed text-[#202124] placeholder:text-[#80868B] bg-white focus:outline-none resize-y disabled:bg-[#F8F9FA]"
            />
          </div>

          {/* Sample Lecture Starters */}
          <div className="pt-1">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-medium text-[#202124]">
                Try a sample university lecture
              </h2>
              <span className="text-xs text-[#5F6368]">
                One-click load
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {SAMPLE_LECTURE_DECKS.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => handleLoadSample(sample.id)}
                  disabled={isGenerating}
                  className="text-left rounded-xl surface-card-interactive hover:bg-gradient-to-br hover:from-white hover:to-[#F3F8FF] p-4 group disabled:opacity-50"
                >
                  <p className="text-xs text-[#5F6368] mb-1">
                    {sample.courseLabel} · {sample.recommendedDifficulty}
                  </p>
                  <p className="font-display text-sm font-semibold text-[#202124] group-hover:text-[#1A73E8] leading-snug mb-1.5 transition-colors">
                    {sample.title}
                  </p>
                  <p className="text-xs text-[#5F6368] line-clamp-2 leading-relaxed">
                    {sample.excerpt}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Right Column: Quiz Parameters & Live Generation Status */}
        <aside className="lg:col-span-5 space-y-5">
          <div className="rounded-xl surface-card p-6 space-y-6">
            <div>
              <h2 className="font-display text-base font-semibold text-[#202124]">
                Quiz Configuration
              </h2>
              <p className="text-xs text-[#5F6368] mt-1">
                Customize question depth and format for your study session.
              </p>
            </div>

            {/* Question Count Slider */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="question-count-slider"
                  className="block text-xs font-medium text-[#5F6368]"
                >
                  Number of Questions
                </label>
                <span className="text-xs font-semibold text-[#1A73E8] tabular-nums">
                  {questionCount} {questionCount === 1 ? 'Question' : 'Questions'}
                </span>
              </div>

              <input
                id="question-count-slider"
                type="range"
                min={1}
                max={MAX_SLIDER_QUESTIONS}
                step={1}
                disabled={isGenerating}
                value={isCustomCountMode ? MAX_SLIDER_QUESTIONS : Math.min(questionCount, MAX_SLIDER_QUESTIONS)}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (val >= MAX_SLIDER_QUESTIONS) {
                    setIsCustomCountMode(true);
                    const nextVal = Math.max(MAX_SLIDER_QUESTIONS, questionCount);
                    onChangeQuestionCount(nextVal);
                    setCustomCountInput(String(nextVal));
                  } else {
                    setIsCustomCountMode(false);
                    onChangeQuestionCount(val);
                    setCustomCountInput(String(val));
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

              {isCustomCountMode && (
                <div className="rounded-lg border border-[#DADCE0] bg-[#F8F9FA] px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <label
                    htmlFor="custom-question-count"
                    className="text-xs font-medium text-[#3C4043]"
                  >
                    Custom question count (1–30)
                  </label>
                  <input
                    id="custom-question-count"
                    type="number"
                    min={1}
                    max={30}
                    disabled={isGenerating}
                    value={customCountInput}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setCustomCountInput(raw);
                      const parsed = Number.parseInt(raw, 10);
                      if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= 30) {
                        onChangeQuestionCount(parsed);
                      }
                    }}
                    onBlur={() => {
                      const parsed = Number.parseInt(customCountInput, 10);
                      const clamped = Number.isNaN(parsed)
                        ? MAX_SLIDER_QUESTIONS
                        : Math.min(30, Math.max(1, parsed));
                      onChangeQuestionCount(clamped);
                      setCustomCountInput(String(clamped));
                    }}
                    className="w-20 bg-white border border-[#DADCE0] rounded-md px-2.5 py-1.5 text-xs font-mono font-medium text-[#202124] text-right tabular-nums focus:outline-none focus:border-[#1A73E8]"
                  />
                </div>
              )}
            </div>

            {/* Difficulty */}
            <div className="space-y-2.5">
              <span className="block text-xs font-medium text-[#5F6368]">
                Difficulty Level
              </span>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#F1F3F4] rounded-lg">
                {(['Foundational', 'Exam Prep', 'Challenge'] as DifficultyLevel[]).map((level) => {
                  const active = difficulty === level;
                  return (
                    <button
                      key={level}
                      type="button"
                      disabled={isGenerating}
                      onClick={() => onChangeDifficulty(level)}
                      className={`py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-white text-[#1A73E8] shadow-xs'
                          : 'text-[#5F6368] hover:text-[#202124]'
                      }`}
                    >
                      {level}
                    </button>
                  );
                })}
              </div>
              <AnimatePresence mode="wait">
                <motion.p
                  key={difficulty}
                  initial={{ opacity: 0, y: 3 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -3 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="rounded-lg border border-[#E8EAED] bg-gradient-to-r from-[#F8FAFD] to-[#F3F8FF] px-3.5 py-2.5 text-xs text-[#5F6368] leading-relaxed"
                >
                  {difficulty === 'Foundational' &&
                    'Core definitions, single-step formula applications, and direct concept checks for building baseline confidence.'}
                  {difficulty === 'Exam Prep' &&
                    'Multi-step derivations, realistic distractors, and unit or sign traps modeled after university exams.'}
                  {difficulty === 'Challenge' &&
                    'Edge-case reasoning, combined concepts, and rigorous analytical problems for deep mastery testing.'}
                </motion.p>
              </AnimatePresence>
            </div>

            {/* Question Focus */}
            <div className="space-y-2.5">
              <span className="block text-xs font-medium text-[#5F6368]">
                Question Focus
              </span>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#F1F3F4] rounded-lg">
                {(['Mixed', 'Conceptual', 'Calculation'] as FocusMode[]).map((mode) => {
                  const active = focusMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      disabled={isGenerating}
                      onClick={() => onChangeFocusMode(mode)}
                      className={`py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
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

              {focusMode === 'Mixed' && (
                <div className="rounded-lg border border-[#E8EAED] bg-[#F8F9FA] p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[#3C4043]">
                      Mixed Question Split
                    </span>
                    <span className="text-[11px] text-[#5F6368] tabular-nums">
                      ~{Math.round((questionCount * conceptualPercentage) / 100)} Conceptual · ~
                      {questionCount - Math.round((questionCount * conceptualPercentage) / 100)} Calculation
                    </span>
                  </div>

                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    disabled={isGenerating}
                    aria-label="Conceptual versus calculation percentage"
                    value={conceptualPercentage}
                    onChange={(e) => onChangeConceptualPercentage(Number(e.target.value))}
                    className="w-full h-2 bg-[#DADCE0] rounded-lg appearance-none cursor-pointer accent-[#1A73E8] disabled:opacity-50"
                  />

                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex items-center justify-between bg-white border border-[#DADCE0] rounded-md px-2.5 py-1.5">
                      <label htmlFor="conceptual-pct-input" className="text-[11px] font-medium text-[#5F6368]">
                        Conceptual
                      </label>
                      <div className="flex items-center gap-1">
                        <input
                          id="conceptual-pct-input"
                          type="number"
                          min={0}
                          max={100}
                          disabled={isGenerating}
                          value={conceptualPercentage}
                          onChange={(e) => {
                            const val = Number.parseInt(e.target.value, 10);
                            if (!Number.isNaN(val)) {
                              onChangeConceptualPercentage(Math.min(100, Math.max(0, val)));
                            }
                          }}
                          className="w-11 text-right text-xs font-mono font-medium text-[#202124] tabular-nums focus:outline-none"
                        />
                        <span className="text-[11px] text-[#5F6368]">%</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between bg-white border border-[#DADCE0] rounded-md px-2.5 py-1.5">
                      <label htmlFor="calculation-pct-input" className="text-[11px] font-medium text-[#5F6368]">
                        Calculation
                      </label>
                      <div className="flex items-center gap-1">
                        <input
                          id="calculation-pct-input"
                          type="number"
                          min={0}
                          max={100}
                          disabled={isGenerating}
                          value={100 - conceptualPercentage}
                          onChange={(e) => {
                            const val = Number.parseInt(e.target.value, 10);
                            if (!Number.isNaN(val)) {
                              const calc = Math.min(100, Math.max(0, val));
                              onChangeConceptualPercentage(100 - calc);
                            }
                          }}
                          className="w-11 text-right text-xs font-mono font-medium text-[#202124] tabular-nums focus:outline-none"
                        />
                        <span className="text-[11px] text-[#5F6368]">%</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Chances per Question */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="block text-xs font-medium text-[#5F6368]">
                  Chances Before Answer Reveal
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
                      className={`py-2 px-2 text-xs font-medium rounded-md transition-colors tabular-nums whitespace-nowrap ${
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

            {/* Generate Trigger */}
            <button
              type="button"
              onClick={onGenerate}
              disabled={isGenerating || (!notesText.trim() && !uploadedFile)}
              className="w-full inline-flex items-center justify-center gap-2 btn-google-primary disabled:text-[#80868B] text-white text-sm font-medium py-3 px-5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#1A73E8]"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Generating Practice Quiz...</span>
                </>
              ) : (
                <>
                  <span>Generate Practice Quiz</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>

          {/* Error or Rejection Feedback */}
          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-[#F6AEA9] bg-[#FCE8E6]/65 p-5 space-y-2"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-[#C5221F]">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Unable to Generate Quiz</span>
              </div>
              <p className="text-sm text-[#3C4043] leading-relaxed">
                {errorMessage}
              </p>
            </div>
          )}

          {/* Real-time Streaming Loader Card or Study Guide */}
          {isGenerating && progress ? (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              aria-live="polite"
              className="rounded-xl border border-[#AECBFA] bg-gradient-to-br from-[#F3F8FF] via-[#F8FBFF] to-[#F4FBF7] p-5 space-y-4 shadow-[0_2px_10px_rgba(26,115,232,0.08)]"
            >
              <div className="flex items-center justify-between gap-4">
                <span className="text-sm font-semibold text-[#0B57D0]">
                  Building Your Quiz
                </span>
                <span className="text-xs font-mono text-[#5F6368] tabular-nums">
                  {progress.chars.toLocaleString()} chars streamed
                </span>
              </div>

              <div className="h-2 w-full bg-[#E8F0FE] rounded-full overflow-hidden progress-shimmer-track">
                <div
                  className="h-full bg-gradient-to-r from-[#4285F4] via-[#1A73E8] to-[#34A853] transition-all duration-300 rounded-full progress-shimmer-bar"
                  style={{
                    width: `${Math.min(94, 24 + currentStageIndex * 32)}%`,
                  }}
                />
              </div>

              <p className="text-xs text-[#3C4043]">{progress.message}</p>

              <div className="space-y-2 pt-1">
                {[
                  { key: 'analyzing', label: '01. Parsing lecture formulas and concepts' },
                  { key: 'formulating', label: '02. Crafting targeted STEM questions' },
                  { key: 'verifying', label: '03. Verifying step-by-step derivations' },
                ].map((step, idx) => {
                  const done = idx < currentStageIndex;
                  const active = idx === currentStageIndex;
                  return (
                    <div
                      key={step.key}
                      className={`flex items-center gap-2.5 text-xs transition-colors duration-200 ${
                        done
                          ? 'text-[#137333]'
                          : active
                            ? 'text-[#0B57D0] font-medium'
                            : 'text-[#80868B]'
                      }`}
                    >
                      {done ? (
                        <Check className="w-3.5 h-3.5 shrink-0" />
                      ) : active ? (
                        <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                      ) : (
                        <span className="w-3.5 h-3.5 inline-flex items-center justify-center shrink-0">
                          ·
                        </span>
                      )}
                      <span>{step.label}</span>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          ) : (
            <div className="rounded-xl surface-card p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-medium text-[#202124]">
                <BookOpen className="w-4 h-4 text-[#1A73E8]" />
                <span>How Axiom Tutor Works</span>
              </div>
              <ol className="space-y-2 text-xs text-[#5F6368] leading-relaxed">
                <li>
                  <span className="font-medium text-[#202124]">01. Upload or paste notes:</span>{' '}
                  Supports equations, circuit laws, proofs, code snippets, and handwritten whiteboard photos.
                </li>
                <li>
                  <span className="font-medium text-[#202124]">02. Solve at your own pace:</span>{' '}
                  Request subtle hints before checking answers to strengthen active recall.
                </li>
                <li>
                  <span className="font-medium text-[#202124]">03. Inspect derivations & ask follow-ups:</span>{' '}
                  Every item includes a full step-by-step mathematical breakdown and live AI tutor Q&amp;A.
                </li>
              </ol>
            </div>
          )}
        </aside>
      </div>
    </main>
  );
};
