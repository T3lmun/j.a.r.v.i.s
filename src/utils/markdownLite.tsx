import React from 'react';

function isSafeLink(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\)|\*[^*\s][^*]*\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={`${keyPrefix}-b-${idx}`} className="font-semibold text-cyan-100">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={`${keyPrefix}-c-${idx}`}
          className="rounded bg-cyan-950/70 px-1.5 py-0.5 font-mono text-[0.86em] text-cyan-200 border border-cyan-500/20"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
      if (linkMatch && isSafeLink(linkMatch[2])) {
        parts.push(
          <a
            key={`${keyPrefix}-a-${idx}`}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-cyan-300 underline decoration-cyan-400/50 underline-offset-2 hover:text-cyan-200 break-words"
          >
            {linkMatch[1]}
          </a>
        );
      } else {
        parts.push(linkMatch ? linkMatch[1] : token);
      }
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={`${keyPrefix}-i-${idx}`} className="italic text-slate-200">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = pattern.lastIndex;
    idx++;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

export const MarkdownLite: React.FC<{ content: string }> = ({ content }) => {
  const blocks: React.ReactNode[] = [];
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (line.trim().startsWith('```')) {
      const lang = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing ```
      blocks.push(
        <div key={`code-${i}`} className="my-2.5 overflow-x-auto rounded-lg border border-cyan-500/20 bg-[#020814]">
          {lang && (
            <div className="border-b border-cyan-500/10 px-3 py-1 font-mono text-[11px] text-cyan-300/70">
              {lang}
            </div>
          )}
          <pre className="p-3 font-mono text-xs leading-relaxed text-cyan-100/95">
            <code>{codeLines.join('\n')}</code>
          </pre>
        </div>
      );
      continue;
    }

    // Empty line
    if (!line.trim()) {
      i++;
      continue;
    }

    // Heading
    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const cls =
        level === 1
          ? 'text-base font-semibold text-cyan-100 mt-3 mb-1.5'
          : level === 2
            ? 'text-[15px] font-semibold text-cyan-100 mt-2.5 mb-1'
            : 'text-sm font-semibold text-cyan-200 mt-2 mb-1';
      blocks.push(
        <h4 key={`h-${i}`} className={cls}>
          {renderInline(headingMatch[2], `h-${i}`)}
        </h4>
      );
      i++;
      continue;
    }

    // Unordered list
    if (/^\s*[-*•]\s+/.test(line)) {
      const items: React.ReactNode[] = [];
      while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
        const text = lines[i].replace(/^\s*[-*•]\s+/, '');
        items.push(
          <li key={`ul-${i}`} className="leading-relaxed">
            {renderInline(text, `ul-${i}`)}
          </li>
        );
        i++;
      }
      blocks.push(
        <ul key={`ulwrap-${i}`} className="my-1.5 list-disc space-y-1 pl-5 text-slate-200/95">
          {items}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: React.ReactNode[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const text = lines[i].replace(/^\s*\d+\.\s+/, '');
        items.push(
          <li key={`ol-${i}`} className="leading-relaxed">
            {renderInline(text, `ol-${i}`)}
          </li>
        );
        i++;
      }
      blocks.push(
        <ol key={`olwrap-${i}`} className="my-1.5 list-decimal space-y-1 pl-5 text-slate-200/95">
          {items}
        </ol>
      );
      continue;
    }

    // Paragraph (gather contiguous normal lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('```') &&
      !/^(#{1,3})\s+/.test(lines[i]) &&
      !/^\s*[-*•]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i])
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    blocks.push(
      <p key={`p-${i}`} className="leading-relaxed text-slate-100/95 whitespace-pre-wrap break-words">
        {renderInline(paraLines.join('\n'), `p-${i}`)}
      </p>
    );
  }

  return <div className="space-y-1.5 text-[14px] sm:text-[15px]">{blocks}</div>;
};
