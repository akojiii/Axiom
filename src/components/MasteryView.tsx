import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  TrendingUp,
} from 'lucide-react';
import React, { useMemo } from 'react';
import type { QuizAttemptRecord, QuizDeck, QuizQuestion } from '../types/quiz.ts';
import { MathText } from '../utils/mathFormat.tsx';

interface MasteryViewProps {
  decks: QuizDeck[];
  attemptRecords: Record<string, QuizAttemptRecord>;
  onOpenQuestion: (deckId: string, questionIndex: number) => void;
  onGoToStudio: () => void;
}

interface SubjectStats {
  subjectArea: string;
  deckCount: number;
  answeredCount: number;
  correctCount: number;
  accuracyPercent: number;
}

interface MissedQuestionItem {
  deck: QuizDeck;
  question: QuizQuestion;
  questionIndex: number;
  studentAnswer: string;
}

export const MasteryView: React.FC<MasteryViewProps> = ({
  decks,
  attemptRecords,
  onOpenQuestion,
  onGoToStudio,
}) => {
  const analytics = useMemo(() => {
    let totalAnswered = 0;
    let totalCorrect = 0;
    let completedDecks = 0;
    const subjectMap = new Map<string, { deckCount: number; answered: number; correct: number }>();
    const missedItems: MissedQuestionItem[] = [];

    for (const deck of decks) {
      const entry = subjectMap.get(deck.subjectArea) ?? { deckCount: 0, answered: 0, correct: 0 };
      entry.deckCount += 1;

      const record = attemptRecords[deck.id];
      let deckAnswered = 0;

      deck.questions.forEach((q, idx) => {
        const att = record?.attempts[q.id];
        if (att?.checkedAt) {
          deckAnswered += 1;
          totalAnswered += 1;
          entry.answered += 1;
          if (att.isCorrect) {
            totalCorrect += 1;
            entry.correct += 1;
          } else {
            missedItems.push({
              deck,
              question: q,
              questionIndex: idx,
              studentAnswer: att.selectedAnswer,
            });
          }
        }
      });

      if (deck.questions.length > 0 && deckAnswered === deck.questions.length) {
        completedDecks += 1;
      }

      subjectMap.set(deck.subjectArea, entry);
    }

    const subjectStats: SubjectStats[] = Array.from(subjectMap.entries()).map(([subjectArea, s]) => ({
      subjectArea,
      deckCount: s.deckCount,
      answeredCount: s.answered,
      correctCount: s.correct,
      accuracyPercent: s.answered > 0 ? Math.round((s.correct / s.answered) * 100) : 0,
    }));

    subjectStats.sort((a, b) => b.answeredCount - a.answeredCount);

    const overallAccuracy =
      totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;

    return {
      totalDecks: decks.length,
      completedDecks,
      totalAnswered,
      totalCorrect,
      overallAccuracy,
      subjectCount: subjectMap.size,
      subjectStats,
      missedItems,
    };
  }, [decks, attemptRecords]);

  const getMasteryTier = (accuracy: number, answered: number) => {
    if (answered === 0) {
      return {
        label: 'Not Practiced',
        colorClass: 'text-[#5F6368]',
        barClass: 'bg-[#DADCE0]',
        icon: TrendingUp,
      };
    }
    if (accuracy >= 80) {
      return {
        label: 'Proficient',
        colorClass: 'text-[#137333]',
        barClass: 'bg-[#137333]',
        icon: CheckCircle2,
      };
    }
    if (accuracy >= 55) {
      return {
        label: 'Developing',
        colorClass: 'text-[#B06000]',
        barClass: 'bg-[#E37400]',
        icon: TrendingUp,
      };
    }
    return {
      label: 'Needs Practice',
      colorClass: 'text-[#C5221F]',
      barClass: 'bg-[#C5221F]',
      icon: AlertTriangle,
    };
  };

  return (
    <main className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 lg:py-10 space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-[30px] font-semibold text-[#202124] tracking-tight">
          Mastery &amp; Progress
        </h1>
        <p className="text-sm text-[#5F6368] mt-1">
          Track accuracy across your STEM courses and revisit missed derivations.
        </p>
      </div>

      {/* 4-Card KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Quizzes Saved', value: analytics.totalDecks.toString(), sub: `${analytics.completedDecks} completed` },
          { label: 'Questions Solved', value: analytics.totalAnswered.toString(), sub: `${analytics.totalCorrect} correct` },
          { label: 'Overall Accuracy', value: analytics.totalAnswered > 0 ? `${analytics.overallAccuracy}%` : '—', sub: 'Across solved items' },
          { label: 'STEM Subjects', value: analytics.subjectCount.toString(), sub: 'Active study areas' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-[#DADCE0] bg-white p-5 space-y-1.5"
          >
            <p className="text-xs font-medium text-[#5F6368]">{kpi.label}</p>
            <p className="font-display text-2xl sm:text-3xl font-semibold text-[#202124] tabular-nums">
              {kpi.value}
            </p>
            <p className="text-xs text-[#5F6368] tabular-nums">{kpi.sub}</p>
          </div>
        ))}
      </section>

      {analytics.totalDecks === 0 ? (
        <div className="rounded-xl border border-[#DADCE0] bg-white p-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-[#E8F0FE] text-[#1A73E8] flex items-center justify-center mx-auto">
            <Award className="w-6 h-6" />
          </div>
          <h2 className="font-display text-lg font-semibold text-[#202124]">
            Start practicing to build mastery insights
          </h2>
          <p className="text-sm text-[#5F6368] max-w-md mx-auto">
            Generate a practice quiz from your STEM lecture notes and check your answers to see topic mastery breakdowns here.
          </p>
          <button
            type="button"
            onClick={onGoToStudio}
            className="bg-[#1A73E8] hover:bg-[#1765CC] text-white text-sm font-medium px-5 py-2.5 rounded-lg transition-colors"
          >
            Open Studio
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* Subject Mastery Breakdown */}
          <section className="lg:col-span-7 rounded-xl border border-[#DADCE0] bg-white p-6 space-y-5">
            <h2 className="font-display text-base font-semibold text-[#202124]">
              Accuracy by STEM Subject
            </h2>
            <div className="space-y-4">
              {analytics.subjectStats.map((item) => {
                const tier = getMasteryTier(item.accuracyPercent, item.answeredCount);
                const TierIcon = tier.icon;
                return (
                  <div
                    key={item.subjectArea}
                    className="space-y-2 pb-4 border-b border-[#F1F3F4] last:border-b-0 last:pb-0"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-[#202124]">
                          {item.subjectArea}
                        </p>
                        <p className="text-xs text-[#5F6368] tabular-nums">
                          {item.deckCount} {item.deckCount === 1 ? 'deck' : 'decks'} · {item.correctCount}/{item.answeredCount} questions correct
                        </p>
                      </div>
                      <div className={`inline-flex items-center gap-1.5 text-xs font-medium tabular-nums ${tier.colorClass}`}>
                        <TierIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {item.answeredCount > 0 ? `${item.accuracyPercent}% · ` : ''}
                          {tier.label}
                        </span>
                      </div>
                    </div>

                    <div className="h-2 w-full bg-[#F1F3F4] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${tier.barClass}`}
                        style={{
                          width: `${item.answeredCount > 0 ? Math.max(6, item.accuracyPercent) : 0}%`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Concepts to Revisit */}
          <section className="lg:col-span-5 rounded-xl border border-[#DADCE0] bg-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#202124]">
                Questions to Revisit
              </h2>
              <span className="text-xs text-[#5F6368] tabular-nums">
                {analytics.missedItems.length} flagged
              </span>
            </div>

            {analytics.missedItems.length === 0 ? (
              <p className="text-sm text-[#5F6368] leading-relaxed">
                {analytics.totalAnswered > 0
                  ? 'Great work — no missed questions in your current attempts.'
                  : 'Answer questions in Practice to identify concepts that need extra review.'}
              </p>
            ) : (
              <div className="space-y-3">
                {analytics.missedItems.slice(0, 6).map((item) => (
                  <div
                    key={`${item.deck.id}-${item.question.id}`}
                    className="rounded-lg border border-[#E8EAED] bg-[#F8F9FA] p-4 space-y-2"
                  >
                    <p className="text-xs font-medium text-[#5F6368]">
                      {item.deck.subjectArea} · {item.question.keyConcept}
                    </p>
                    <div className="text-xs text-[#202124] line-clamp-2 leading-relaxed">
                      <MathText text={item.question.prompt} />
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenQuestion(item.deck.id, item.questionIndex)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#1A73E8] hover:underline pt-0.5"
                    >
                      <span>Review derivation</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </main>
  );
};
