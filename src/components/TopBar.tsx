import React from 'react';
import type { AppView } from '../types/quiz.ts';

interface TopBarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  onNewQuiz: () => void;
  hasActiveDeck: boolean;
}

const NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: 'studio', label: 'Studio' },
  { id: 'practice', label: 'Practice' },
  { id: 'library', label: 'Library' },
  { id: 'mastery', label: 'Mastery' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeView,
  onNavigate,
  onNewQuiz,
  hasActiveDeck,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#DADCE0]">
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('studio')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] rounded-md py-1"
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect x="2" y="2" width="20" height="20" rx="6" fill="#1A73E8" />
            <path
              d="M7.5 16.5L12 7L16.5 16.5M9.2 13.5H14.8"
              stroke="white"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="font-display text-[19px] font-semibold tracking-tight text-[#202124]">
            Axiom Tutor
          </span>
        </button>

        {/* Zone 2: 4 concise single-line text links */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            const isDisabled = item.id === 'practice' && !hasActiveDeck;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative py-5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1A73E8] rounded-sm ${
                  isActive
                    ? 'text-[#1A73E8]'
                    : isDisabled
                      ? 'text-[#80868B] hover:text-[#5F6368]'
                      : 'text-[#5F6368] hover:text-[#202124]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2.5px] bg-[#1A73E8] rounded-t-full"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary CTA */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onNewQuiz}
            className="bg-[#1A73E8] hover:bg-[#1765CC] active:bg-[#1557B0] text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#1A73E8]"
          >
            New Quiz
          </button>
        </div>
      </div>

      {/* Compact mobile navigation row */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden flex items-center justify-around border-t border-[#F1F3F4] bg-white px-2"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`relative py-2.5 px-3 text-xs font-medium whitespace-nowrap shrink-0 ${
                isActive ? 'text-[#1A73E8]' : 'text-[#5F6368]'
              }`}
            >
              {item.label}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-2 bottom-0 h-0.5 bg-[#1A73E8] rounded-t-full"
                />
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
