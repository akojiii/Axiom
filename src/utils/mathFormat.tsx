import katex from 'katex';
import React from 'react';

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

function renderFormattedNodes(input: string, keyPrefix = 'm'): React.ReactNode[] {
  if (!input) return [];
  const nodes: React.ReactNode[] = [];
  const regex =
    /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$|\*\*(?!\s)([^\n]+?)(?<!\s)\*\*|`([^`\n]+?)`|\*(?!\s|\*)([^*\n]+?)(?<!\s|\*)\*/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(
        <React.Fragment key={`${keyPrefix}-t-${idx++}`}>
          {input.slice(lastIndex, match.index)}
        </React.Fragment>
      );
    }

    if (match[1] !== undefined) {
      const tex = match[1].trim();
      const html = renderLatexToHtml(tex, true);
      nodes.push(
        html ? (
          <span
            key={`${keyPrefix}-bm-${idx++}`}
            className="block my-2 overflow-x-auto"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        ) : (
          <code
            key={`${keyPrefix}-bmc-${idx++}`}
            className="font-mono text-sm bg-[#F1F3F4] px-1.5 py-0.5 rounded"
          >
            {tex}
          </code>
        )
      );
    } else if (match[2] !== undefined) {
      const tex = match[2].trim();
      const html = renderLatexToHtml(tex, false);
      nodes.push(
        html ? (
          <span
            key={`${keyPrefix}-im-${idx++}`}
            className="inline-block align-baseline mx-0.5"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        ) : (
          <code
            key={`${keyPrefix}-imc-${idx++}`}
            className="font-mono text-sm bg-[#F1F3F4] px-1.5 py-0.5 rounded"
          >
            {tex}
          </code>
        )
      );
    } else if (match[3] !== undefined) {
      const inner = match[3];
      nodes.push(
        <strong key={`${keyPrefix}-b-${idx++}`} className="font-semibold">
          {renderFormattedNodes(inner, `${keyPrefix}-b-${idx}`)}
        </strong>
      );
    } else if (match[4] !== undefined) {
      nodes.push(
        <code
          key={`${keyPrefix}-c-${idx++}`}
          className="font-mono text-[0.9em] bg-[#F1F3F4] text-[#1F1F1F] px-1.5 py-0.5 rounded"
        >
          {match[4]}
        </code>
      );
    } else if (match[5] !== undefined) {
      const inner = match[5];
      nodes.push(
        <em key={`${keyPrefix}-i-${idx++}`} className="italic">
          {renderFormattedNodes(inner, `${keyPrefix}-i-${idx}`)}
        </em>
      );
    }

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < input.length) {
    nodes.push(
      <React.Fragment key={`${keyPrefix}-tail-${idx}`}>
        {input.slice(lastIndex)}
      </React.Fragment>
    );
  }

  return nodes;
}

export const MathText: React.FC<{ text: string; className?: string }> = ({ text, className = '' }) => {
  return <span className={className}>{renderFormattedNodes(text)}</span>;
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
