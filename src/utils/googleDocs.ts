import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  PersonalizedStudyNotes,
  QuestionAttempt,
  QuizDeck,
} from '../types/quiz.ts';

export const SCOPES = ['https://www.googleapis.com/auth/documents'];

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({
  prompt: 'select_account',
});

// Cache the OAuth access token strictly in memory (never localStorage/sessionStorage).
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export const initGoogleAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: (user: User | null) => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.(user);
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.(null);
    }
  });
};

export const signInWithGoogleDocs = async (): Promise<{
  user: User;
  accessToken: string;
}> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain a Google Docs access token. Please try signing in again.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getGoogleAccessToken = (): string | null => {
  return cachedAccessToken;
};

export const getCurrentGoogleUser = (): User | null => {
  return auth.currentUser;
};

export const logoutGoogleDocs = async (): Promise<void> => {
  await auth.signOut();
  cachedAccessToken = null;
};

function cleanMathForGoogleDoc(raw: string): string {
  if (!raw) return '';
  let text = raw;

  text = text.replace(/\$\$([\s\S]*?)\$\$/g, '$1');
  text = text.replace(/\$([^$]+)\$/g, '$1');

  text = text
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)')
    .replace(/\\sqrt\{([^{}]+)\}/g, '√($1)')
    .replace(/\\text\{([^{}]+)\}/g, '$1')
    .replace(/\\mathrm\{([^{}]+)\}/g, '$1')
    .replace(/\\left/g, '')
    .replace(/\\right/g, '')
    .replace(/\\oint/g, '∮')
    .replace(/\\int/g, '∫')
    .replace(/\\sum/g, '∑')
    .replace(/\\prod/g, '∏')
    .replace(/\\infty/g, '∞')
    .replace(/\\pi/g, 'π')
    .replace(/\\theta/g, 'θ')
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\gamma/g, 'γ')
    .replace(/\\delta/g, 'δ')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\epsilon|\\varepsilon/g, 'ε')
    .replace(/\\eta/g, 'η')
    .replace(/\\lambda/g, 'λ')
    .replace(/\\mu/g, 'μ')
    .replace(/\\rho/g, 'ρ')
    .replace(/\\sigma/g, 'σ')
    .replace(/\\phi|\\varphi/g, 'φ')
    .replace(/\\psi/g, 'ψ')
    .replace(/\\omega/g, 'ω')
    .replace(/\\Omega/g, 'Ω')
    .replace(/\\leq|\\le/g, '≤')
    .replace(/\\geq|\\ge/g, '≥')
    .replace(/\\neq/g, '≠')
    .replace(/\\approx/g, '≈')
    .replace(/\\equiv/g, '≡')
    .replace(/\\propto/g, '∝')
    .replace(/\\times/g, '×')
    .replace(/\\cdot/g, '·')
    .replace(/\\pm/g, '±')
    .replace(/\\rightarrow|\\to/g, '→')
    .replace(/\\Rightarrow/g, '⇒')
    .replace(/\\partial/g, '∂')
    .replace(/\\nabla/g, '∇')
    .replace(/\\,/g, ' ')
    .replace(/\\;/g, ' ')
    .replace(/_\{([^{}]+)\}/g, '_$1')
    .replace(/\^\{([^{}]+)\}/g, '^$1')
    .replace(/\s+/g, ' ')
    .trim();

  return text;
}

interface DocSegment {
  text: string;
  paragraphStyle?: 'TITLE' | 'SUBTITLE' | 'HEADING_1' | 'HEADING_2' | 'NORMAL_TEXT';
  isBullet?: boolean;
  boldPrefix?: string;
}

export type GoogleDocProgressStage = 'creating' | 'formatting' | 'writing' | 'done';

export interface CreateStudyDocParams {
  title: string;
  deck: QuizDeck;
  notes: PersonalizedStudyNotes;
  attemptsMap: Record<string, QuestionAttempt>;
  maxAttempts: number;
  onProgress?: (stage: GoogleDocProgressStage, percent: number, message: string) => void;
}

export interface CreatedStudyDocResult {
  documentId: string;
  documentUrl: string;
  title: string;
}

export async function createStudyNotesGoogleDoc(
  accessToken: string,
  params: CreateStudyDocParams
): Promise<CreatedStudyDocResult> {
  const docTitle = params.title.trim() || params.notes.docTitle || `${params.deck.title} — Study Notes`;
  params.onProgress?.('creating', 30, 'Creating new document in Google Docs...');

  const createRes = await fetch('https://docs.googleapis.com/v1/documents', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ title: docTitle }),
  });

  if (!createRes.ok) {
    const errData = await createRes.json().catch(() => ({}));
    const msg = errData?.error?.message || `Failed to create Google Doc (${createRes.status}).`;
    if (createRes.status === 401 || createRes.status === 403) {
      cachedAccessToken = null;
    }
    throw new Error(msg);
  }

  const createdDoc = (await createRes.json()) as { documentId: string; title: string };
  const documentId = createdDoc.documentId;
  params.onProgress?.('formatting', 60, 'Formatting headings, weak-area cards, and bullet lists...');

  const totalQuestions = params.deck.questions.length;
  const correctCount = params.deck.questions.filter(
    (q) => Boolean(params.attemptsMap[q.id]?.isCorrect)
  ).length;
  const firstTryCount = params.deck.questions.filter((q) => {
    const att = params.attemptsMap[q.id];
    return Boolean(att?.isCorrect) && (att?.attemptsUsed ?? 1) === 1;
  }).length;
  const scorePct = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

  const segments: DocSegment[] = [];
  const pushLine = (
    text: string,
    options?: Omit<DocSegment, 'text'>
  ) => {
    segments.push({ text: `${text}\n`, ...options });
  };

  pushLine(docTitle, { paragraphStyle: 'TITLE' });
  pushLine(
    `${params.deck.subjectArea} · ${params.deck.difficulty} · Score: ${correctCount}/${totalQuestions} (${scorePct}%) · First-Try Mastery: ${firstTryCount}/${totalQuestions} · Generated ${new Date(
      params.notes.generatedAt
    ).toLocaleDateString()}`,
    { paragraphStyle: 'SUBTITLE' }
  );
  pushLine('');

  pushLine('Overall Assessment', { paragraphStyle: 'HEADING_1' });
  pushLine(cleanMathForGoogleDoc(params.notes.overallAssessment), { paragraphStyle: 'NORMAL_TEXT' });
  pushLine('');

  pushLine('Weak Areas & Targeted Review', { paragraphStyle: 'HEADING_1' });
  if (params.notes.weakAreas.length === 0) {
    pushLine(
      'No weak areas detected — you answered every question accurately on your first try.',
      { paragraphStyle: 'NORMAL_TEXT' }
    );
  } else {
    for (const weak of params.notes.weakAreas) {
      pushLine(`${weak.concept} (${weak.severity})`, { paragraphStyle: 'HEADING_2' });
      pushLine(`Tries & Attempt Pattern: ${cleanMathForGoogleDoc(weak.triesSummary)}`, {
        boldPrefix: 'Tries & Attempt Pattern:',
      });
      pushLine(`Diagnosis: ${cleanMathForGoogleDoc(weak.diagnosis)}`, {
        boldPrefix: 'Diagnosis:',
      });
      if (weak.keyFormulaOrRule) {
        pushLine(`Key Formula / Rule: ${cleanMathForGoogleDoc(weak.keyFormulaOrRule)}`, {
          boldPrefix: 'Key Formula / Rule:',
        });
      }
      pushLine(`Study Action: ${cleanMathForGoogleDoc(weak.studyAction)}`, {
        boldPrefix: 'Study Action:',
      });
      pushLine('');
    }
  }
  pushLine('');

  pushLine('Personalized Study Notes', { paragraphStyle: 'HEADING_1' });
  for (const point of params.notes.personalizedBulletPoints) {
    pushLine(cleanMathForGoogleDoc(point), { isBullet: true });
  }
  pushLine('');

  if (params.notes.strengths.length > 0) {
    pushLine('Strong & Mastered Concepts', { paragraphStyle: 'HEADING_1' });
    for (const s of params.notes.strengths) {
      pushLine(`${s.concept}: ${cleanMathForGoogleDoc(s.note)}`, {
        isBullet: true,
        boldPrefix: `${s.concept}:`,
      });
    }
    pushLine('');
  }

  pushLine('Question-by-Question Attempt & Tries Breakdown', { paragraphStyle: 'HEADING_1' });
  params.deck.questions.forEach((q, idx) => {
    const att = params.attemptsMap[q.id];
    const tries = att?.attemptsUsed ?? 1;
    const statusText = att?.isCorrect
      ? tries === 1
        ? 'Correct (1st try)'
        : `Correct (${tries} tries)`
      : `Missed (${tries}/${params.maxAttempts} tries)`;
    const wrongInfo =
      att?.wrongAnswers && att.wrongAnswers.length > 0
        ? ` | Wrong tries: ${att.wrongAnswers.map(cleanMathForGoogleDoc).join('; ')}`
        : '';

    pushLine(
      `Q${idx + 1} · ${q.keyConcept} — ${statusText}${wrongInfo}`,
      { isBullet: true, boldPrefix: `Q${idx + 1} · ${q.keyConcept}` }
    );
  });
  pushLine('');

  if (params.notes.practiceNextSteps.length > 0) {
    pushLine('Recommended Next Practice Steps', { paragraphStyle: 'HEADING_1' });
    for (const step of params.notes.practiceNextSteps) {
      pushLine(cleanMathForGoogleDoc(step), { isBullet: true });
    }
  }

  // Assemble full document text and exact 1-based UTF-16 indices for batchUpdate
  let fullText = '';
  const styleRequests: Array<Record<string, unknown>> = [];
  const bulletRanges: Array<{ startIndex: number; endIndex: number }> = [];

  for (const seg of segments) {
    const startIndex = 1 + fullText.length;
    fullText += seg.text;
    const endIndex = 1 + fullText.length;

    if (seg.paragraphStyle && seg.paragraphStyle !== 'NORMAL_TEXT') {
      styleRequests.push({
        updateParagraphStyle: {
          range: { startIndex, endIndex },
          paragraphStyle: { namedStyleType: seg.paragraphStyle },
          fields: 'namedStyleType',
        },
      });
    }

    if (seg.boldPrefix && seg.text.startsWith(seg.boldPrefix)) {
      styleRequests.push({
        updateTextStyle: {
          range: {
            startIndex,
            endIndex: startIndex + seg.boldPrefix.length,
          },
          textStyle: { bold: true },
          fields: 'bold',
        },
      });
    }

    if (seg.isBullet) {
      const prev = bulletRanges[bulletRanges.length - 1];
      if (prev && prev.endIndex === startIndex) {
        prev.endIndex = endIndex;
      } else {
        bulletRanges.push({ startIndex, endIndex });
      }
    }
  }

  const batchRequests: Array<Record<string, unknown>> = [
    {
      insertText: {
        location: { index: 1 },
        text: fullText,
      },
    },
    ...styleRequests,
    ...bulletRanges.map((range) => ({
      createParagraphBullets: {
        range,
        bulletPreset: 'BULLET_DISC_CIRCLE_SQUARE',
      },
    })),
  ];

  params.onProgress?.('writing', 85, 'Writing personalized study notes into Google Docs...');
  const updateRes = await fetch(
    `https://docs.googleapis.com/v1/documents/${documentId}:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ requests: batchRequests }),
    }
  );

  if (!updateRes.ok) {
    const errData = await updateRes.json().catch(() => ({}));
    throw new Error(
      errData?.error?.message || `Created document, but failed to write notes (${updateRes.status}).`
    );
  }

  params.onProgress?.('done', 100, 'Saved to Google Docs!');

  return {
    documentId,
    documentUrl: `https://docs.google.com/document/d/${documentId}/edit`,
    title: docTitle,
  };
}
