import katex from 'katex';
import React from 'react';

interface Segment {
  type: 'text' | 'inline-math' | 'block-math';
  content: string;
}

function splitMathSegments(input: string): Segment[] {
  if (!input) return [];
  const segments: Segment[] = [];
  // Match $$...$$ first, then $...$ (non-greedy, avoiding empty)
  const regex = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        type: 'text',
        content: input.slice(lastIndex, match.index),
      });
    }
    if (match[1] !== undefined) {
      segments.push({ type: 'block-math', content: match[1].trim() });
    } else if (match[2] !== undefined) {
      segments.push({ type: 'inline-math', content: match[2].trim() });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < input.length) {
    segments.push({
      type: 'text',
      content: input.slice(lastIndex),
    });
  }

  return segments;
}

function renderLatexToHtml(tex: string, displayMode: boolean): string | null {
  try {
    return katex.renderToString(tex, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return null;
  }
}

export const MathText: React.FC<{ text: string; className?: string }> = ({ text, className = '' }) => {
  const segments = splitMathSegments(text);

  return (
    <span className={className}>
      {segments.map((seg, idx) => {
        if (seg.type === 'text') {
          return <React.Fragment key={idx}>{seg.content}</React.Fragment>;
        }
        const isDisplay = seg.type === 'block-math';
        const html = renderLatexToHtml(seg.content, isDisplay);
        if (!html) {
          return (
            <code key={idx} className="font-mono text-sm bg-[#F1F3F4] px-1.5 py-0.5 rounded">
              {seg.content}
            </code>
          );
        }
        return (
          <span
            key={idx}
            className={isDisplay ? 'block my-2 overflow-x-auto' : 'inline-block align-baseline mx-0.5'}
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      })}
    </span>
  );
};

export const FormulaBlock: React.FC<{ formula: string; className?: string }> = ({ formula, className = '' }) => {
  const cleaned = formula.replace(/^\$\$|\$\$$/g, '').replace(/^\$|\$$/g, '').trim();
  const html = renderLatexToHtml(cleaned, true);

  if (!html) {
    return (
      <div className={`font-mono text-sm bg-[#F8F9FA] border border-[#DADCE0] rounded-lg px-3.5 py-2.5 text-[#202124] overflow-x-auto ${className}`}>
        {cleaned}
      </div>
    );
  }

  return (
    <div
      className={`bg-[#F8F9FA] border border-[#E8EAED] rounded-lg px-4 py-2.5 text-[#202124] overflow-x-auto ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};
