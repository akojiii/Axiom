import { SAMPLE_LECTURE_DECKS } from '../data/sampleLectures.ts';
import type { QuizAttemptRecord, QuizDeck, UserSettings } from '../types/quiz.ts';

const DECKS_STORAGE_KEY = 'axiom_tutor_decks_v1';
const ATTEMPTS_STORAGE_KEY = 'axiom_tutor_attempts_v1';
const SETTINGS_STORAGE_KEY = 'axiom_tutor_settings_v1';

export function recoverDeckSourceNotes(deck: QuizDeck): {
  notes: string;
  isTruncatedLegacyPreview: boolean;
} {
  if (typeof deck.sourceNotes === 'string' && deck.sourceNotes.trim().length > 0) {
    return { notes: deck.sourceNotes, isTruncatedLegacyPreview: false };
  }

  const preview = typeof deck.sourcePreview === 'string' ? deck.sourcePreview : '';
  if (preview) {
    const matchedSample = SAMPLE_LECTURE_DECKS.find((sample) =>
      sample.fullNotes.trim().startsWith(preview.trim())
    );
    if (matchedSample) {
      return { notes: matchedSample.fullNotes, isTruncatedLegacyPreview: false };
    }

    if (deck.sourceFileName && preview.startsWith('Uploaded file:')) {
      return { notes: '', isTruncatedLegacyPreview: false };
    }

    return {
      notes: preview,
      isTruncatedLegacyPreview: preview.length >= 180,
    };
  }

  return { notes: '', isTruncatedLegacyPreview: false };
}

export function loadSavedDecks(): QuizDeck[] {
  try {
    const raw = localStorage.getItem(DECKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((deck: QuizDeck) => {
      if (deck && !deck.sourceNotes) {
        const recovered = recoverDeckSourceNotes(deck);
        if (recovered.notes && !recovered.isTruncatedLegacyPreview) {
          return { ...deck, sourceNotes: recovered.notes };
        }
      }
      return deck;
    });
  } catch {
    return [];
  }
}

export function saveDecks(decks: QuizDeck[]): void {
  try {
    localStorage.setItem(DECKS_STORAGE_KEY, JSON.stringify(decks));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function loadAttemptRecords(): Record<string, QuizAttemptRecord> {
  try {
    const raw = localStorage.getItem(ATTEMPTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveAttemptRecords(records: Record<string, QuizAttemptRecord>): void {
  try {
    localStorage.setItem(ATTEMPTS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function loadUserSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { maxAttempts: 2 };
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    if (parsed.maxAttempts === 1 || parsed.maxAttempts === 2 || parsed.maxAttempts === 3) {
      return { maxAttempts: parsed.maxAttempts };
    }
    return { maxAttempts: 2 };
  } catch {
    return { maxAttempts: 2 };
  }
}

export function saveUserSettings(settings: UserSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function normalizeAnswerText(val: string): string {
  return val
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/^\$|\$$/g, '');
}
