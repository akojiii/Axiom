import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Layers,
  Play,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import React, { useMemo, useState } from 'react';
import type { QuizAttemptRecord, QuizDeck } from '../types/quiz.ts';

interface LibraryViewProps {
  decks: QuizDeck[];
  attemptRecords: Record<string, QuizAttemptRecord>;
  onOpenDeck: (deckId: string, questionIndex?: number) => void;
  onRetakeDeck: (deckId: string) => void;
  onDeleteDeck: (deckId: string) => void;
  onGoToStudio: () => void;
}

interface DeckGroup {
  groupId: string;
  decks: QuizDeck[];
  latestCreatedAt: number;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  decks,
  attemptRecords,
  onOpenDeck,
  onRetakeDeck,
  onDeleteDeck,
  onGoToStudio,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('All');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [collapsedSeries, setCollapsedSeries] = useState<Record<string, boolean>>({});

  const subjects = useMemo(() => {
    const unique = Array.from(new Set(decks.map((d) => d.subjectArea))).sort();
    return ['All', ...unique];
  }, [decks]);

  const filteredDecks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return decks.filter((deck) => {
      const matchesSubject = selectedSubject === 'All' || deck.subjectArea === selectedSubject;
      if (!matchesSubject) return false;
      if (!q) return true;
      return (
        deck.title.toLowerCase().includes(q) ||
        deck.subjectArea.toLowerCase().includes(q) ||
        deck.summary.toLowerCase().includes(q)
      );
    });
  }, [decks, searchQuery, selectedSubject]);

  const groupedDecks = useMemo<DeckGroup[]>(() => {
    const map = new Map<string, QuizDeck[]>();
    for (const deck of filteredDecks) {
      const key = deck.seriesId || deck.id;
      const existing = map.get(key);
      if (existing) {
        existing.push(deck);
      } else {
        map.set(key, [deck]);
      }
    }

    const groups: DeckGroup[] = [];
    for (const [groupId, items] of map.entries()) {
      const sortedItems = [...items].sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
      const latestCreatedAt = Math.max(
        ...sortedItems.map((d) => new Date(d.createdAt).getTime() || 0)
      );
      groups.push({
        groupId,
        decks: sortedItems,
        latestCreatedAt,
      });
    }

    return groups.sort((a, b) => b.latestCreatedAt - a.latestCreatedAt);
  }, [filteredDecks]);

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    } catch {
      return '';
    }
  };

  const renderDeckCard = (
    deck: QuizDeck,
    options?: { stepLabel?: string; nested?: boolean }
  ) => {
    const record = attemptRecords[deck.id];
    const attempts = record?.attempts ?? {};
    const answered = deck.questions.filter((q) => Boolean(attempts[q.id]?.checkedAt)).length;
    const correct = deck.questions.filter((q) => Boolean(attempts[q.id]?.isCorrect)).length;
    const accuracy = answered > 0 ? Math.round((correct / deck.questions.length) * 100) : null;
    const isConfirmingDelete = pendingDeleteId === deck.id;

    return (
      <motion.article
        key={deck.id}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className={`rounded-xl surface-card-interactive p-5 flex flex-col justify-between gap-5 ${
          options?.nested ? 'border-[#DADCE0]' : 'border-[#E1E5EC]'
        }`}
      >
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#5F6368] tabular-nums">
            {options?.stepLabel ? (
              <>
                <span className="font-semibold text-[#1A73E8]">{options.stepLabel}</span>
                <span aria-hidden="true">·</span>
              </>
            ) : (
              <>
                <span className="font-medium text-[#1A73E8]">{deck.subjectArea}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span>{deck.questions.length} Questions</span>
            <span aria-hidden="true">·</span>
            <span>{deck.difficulty}</span>
          </div>

          <h2 className="font-display text-lg font-semibold text-[#202124] leading-snug">
            {deck.title}
          </h2>

          <p className="text-xs text-[#5F6368] leading-relaxed line-clamp-2">
            {deck.summary}
          </p>
        </div>

        <div className="space-y-3 pt-3 border-t border-[#F1F3F4]">
          <div className="flex items-center justify-between text-xs text-[#5F6368] tabular-nums">
            <span>{formatDate(deck.createdAt)}</span>
            {answered > 0 ? (
              <span className="inline-flex items-center gap-1 font-medium text-[#137333]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {correct}/{deck.questions.length} ({accuracy}%)
              </span>
            ) : (
              <span>Not started</span>
            )}
          </div>

          {isConfirmingDelete ? (
            <div className="flex items-center justify-between gap-2 bg-[#FCE8E6]/60 border border-[#F6AEA9] rounded-lg px-3 py-2">
              <span className="text-xs font-medium text-[#A50E0E]">Delete deck?</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPendingDeleteId(null)}
                  className="text-xs font-medium text-[#5F6368] hover:text-[#202124] px-2 py-1"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteDeck(deck.id);
                    setPendingDeleteId(null);
                  }}
                  className="text-xs font-medium text-white bg-[#C5221F] hover:bg-[#A50E0E] px-2.5 py-1 rounded-md"
                >
                  Delete
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenDeck(deck.id, 0)}
                  className="inline-flex items-center gap-1.5 bg-gradient-to-r from-[#E8F0FE] to-[#EDF4FF] hover:from-[#D2E3FC] hover:to-[#E2ECFE] text-[#0B57D0] text-xs font-medium px-3.5 py-2 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" />
                  {answered > 0 ? 'Review' : 'Practice'}
                </button>
                {answered > 0 && (
                  <button
                    type="button"
                    onClick={() => onRetakeDeck(deck.id)}
                    className="inline-flex items-center gap-1 border border-[#DADCE0] bg-white hover:bg-[#F1F3F4] text-[#3C4043] text-xs font-medium px-3 py-2 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Retake
                  </button>
                )}
              </div>
              <button
                type="button"
                aria-label={`Delete ${deck.title}`}
                onClick={() => setPendingDeleteId(deck.id)}
                className="p-2 text-[#5F6368] hover:text-[#C5221F] hover:bg-[#FCE8E6]/60 rounded-lg transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </motion.article>
    );
  };

  return (
    <main className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 lg:py-10 space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-[30px] font-semibold text-[#202124] tracking-tight">
            Study Library
          </h1>
          <p className="text-sm text-[#5F6368] mt-1">
            Revisit saved STEM practice decks, inspect solutions, or retake completed quizzes. Follow-up quizzes stay grouped with their original exam.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToStudio}
          className="btn-google-primary text-white text-sm font-medium px-4 py-2.5 rounded-lg whitespace-nowrap self-start sm:self-auto"
        >
          Generate New Deck
        </button>
      </div>

      {decks.length === 0 ? (
        <div className="rounded-xl surface-card p-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#E8F0FE] to-[#D2E3FC] text-[#0B57D0] flex items-center justify-center mx-auto shadow-xs">
            <BookOpen className="w-6 h-6" />
          </div>
          <h2 className="font-display text-lg font-semibold text-[#202124]">
            Your study library is empty
          </h2>
          <p className="text-sm text-[#5F6368] max-w-md mx-auto">
            Every practice quiz you generate in Studio is saved here automatically so you can review derivations before exams.
          </p>
          <button
            type="button"
            onClick={onGoToStudio}
            className="btn-google-primary text-white text-sm font-medium px-5 py-2.5 rounded-lg"
          >
            Create Your First Quiz
          </button>
        </div>
      ) : (
        <>
          {/* Search & Subject Filters */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="relative w-full md:max-w-sm">
              <Search className="w-4 h-4 text-[#5F6368] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search quizzes by topic or concept..."
                aria-label="Search saved quizzes"
                className="w-full bg-white border border-[#DADCE0] rounded-lg pl-10 pr-4 py-2 text-sm text-[#202124] placeholder:text-[#80868B] focus:outline-none focus:border-[#1A73E8]"
              />
            </div>

            <div className="flex items-center gap-1.5 flex-wrap p-1 bg-[#F1F3F4] rounded-lg self-start">
              {subjects.map((subject) => {
                const active = selectedSubject === subject;
                return (
                  <button
                    key={subject}
                    type="button"
                    onClick={() => setSelectedSubject(subject)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white text-[#1A73E8] shadow-xs'
                        : 'text-[#5F6368] hover:text-[#202124]'
                    }`}
                  >
                    {subject}
                  </button>
                );
              })}
            </div>
          </div>

          {groupedDecks.length === 0 ? (
            <div className="rounded-xl border border-[#DADCE0] bg-white p-10 text-center text-sm text-[#5F6368]">
              No saved quiz decks match your current search or subject filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {groupedDecks.map((group) => {
                if (group.decks.length === 1) {
                  return renderDeckCard(group.decks[0]);
                }

                const rootDeck = group.decks[0];
                const isCollapsed = Boolean(collapsedSeries[group.groupId]);
                const totalQuestions = group.decks.reduce((sum, d) => sum + d.questions.length, 0);
                const totalCorrect = group.decks.reduce((sum, d) => {
                  const attempts = attemptRecords[d.id]?.attempts ?? {};
                  return sum + d.questions.filter((q) => Boolean(attempts[q.id]?.isCorrect)).length;
                }, 0);
                const totalAnswered = group.decks.reduce((sum, d) => {
                  const attempts = attemptRecords[d.id]?.attempts ?? {};
                  return sum + d.questions.filter((q) => Boolean(attempts[q.id]?.checkedAt)).length;
                }, 0);

                return (
                  <section
                    key={group.groupId}
                    className="md:col-span-2 lg:col-span-3 rounded-xl surface-card border-[#AECBFA] overflow-hidden"
                  >
                    <div className="px-5 py-4 bg-gradient-to-r from-[#F3F8FF] via-[#F8FBFF] to-[#F3FBF6] border-b border-[#E8EAED] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#5F6368] tabular-nums">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B57D0]">
                            <Layers className="w-3.5 h-3.5" />
                            Exam Series
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{rootDeck.subjectArea}</span>
                          <span aria-hidden="true">·</span>
                          <span>{group.decks.length} Exams</span>
                          <span aria-hidden="true">·</span>
                          <span>{totalQuestions} Questions</span>
                        </div>
                        <h2 className="font-display text-lg font-semibold text-[#202124]">
                          {rootDeck.title}
                        </h2>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        {totalAnswered > 0 && (
                          <span className="text-xs font-medium text-[#137333] tabular-nums">
                            {totalCorrect}/{totalQuestions} correct overall
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setCollapsedSeries((prev) => ({
                              ...prev,
                              [group.groupId]: !prev[group.groupId],
                            }))
                          }
                          aria-expanded={!isCollapsed}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DADCE0] bg-white hover:bg-[#F1F3F4] text-xs font-medium text-[#3C4043] transition-colors whitespace-nowrap"
                        >
                          <span>{isCollapsed ? 'Show Exams' : 'Hide Exams'}</span>
                          {isCollapsed ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronUp className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    <AnimatePresence initial={false}>
                      {!isCollapsed && (
                        <motion.div
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                          className="p-5 bg-[#F8FAFD] grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
                        >
                          {group.decks.map((deck, idx) =>
                            renderDeckCard(deck, {
                              stepLabel:
                                idx === 0 && !deck.parentDeckId
                                  ? `Exam 1 · Original`
                                  : `Exam ${idx + 1} · Follow-up`,
                              nested: true,
                            })
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </section>
                );
              })}
            </div>
          )}
        </>
      )}
    </main>
  );
};
