import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface AiMarkdownProps {
  readonly text: string;
  readonly knownSymbols?: ReadonlySet<string>;
  readonly onNavigateStock?: () => void;
}

const SAFE_URL_RE = /^https?:\/\//i;
const INLINE_TOKEN_RE = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|\b[A-Z]{2,5}(?:\.(?:KS|KQ))?\b|\b\d{6}\.(?:KS|KQ)\b)/g;

function renderInline(
  line: string,
  knownSymbols: ReadonlySet<string> | undefined,
  onNavigateStock?: () => void,
): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  INLINE_TOKEN_RE.lastIndex = 0;

  while ((match = INLINE_TOKEN_RE.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${match.index}-${token}`;

    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key} className="font-bold text-[var(--text-primary)]">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="rounded bg-[var(--bg-subtle)] px-1 py-0.5 font-mono text-[11.5px] font-semibold text-[var(--text-primary)]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('[')) {
      const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (m && SAFE_URL_RE.test(m[2]!)) {
        nodes.push(
          <a
            key={key}
            href={m[2]}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-[var(--accent)] underline hover:opacity-80"
          >
            {m[1]}
          </a>,
        );
      } else {
        nodes.push(token);
      }
    } else if (knownSymbols && knownSymbols.has(token.toUpperCase())) {
      const sym = token.toUpperCase();
      nodes.push(
        <Link
          key={key}
          to={`/stock/${encodeURIComponent(sym)}`}
          onClick={onNavigateStock}
          className="mx-0.5 inline-flex items-center rounded-[4px] border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-1.5 py-0 font-mono text-[11px] font-bold text-[var(--accent)] no-underline hover:border-[var(--accent)]"
        >
          {sym}
        </Link>,
      );
    } else {
      nodes.push(token);
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < line.length) {
    nodes.push(line.slice(lastIndex));
  }
  return nodes;
}

function isTableSeparator(line: string): boolean {
  return /^\|?[\s:-]+\|[\s|:-]+\|?$/.test(line.trim());
}

function splitTableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

/**
 * Lightweight, zero-dependency, XSS-safe Markdown renderer tailored for financial research prose.
 * Supports headings, bold, inline code, tables, bullet/numbered lists, safe URLs, and clickable ticker chips.
 */
export function AiMarkdown({ text, knownSymbols, onNavigateStock }: AiMarkdownProps) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i] ?? '';
    const trimmed = raw.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Markdown table block
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1] ?? '')) {
      const headers = splitTableCells(trimmed);
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && (lines[i] ?? '').trim().includes('|')) {
        bodyRows.push(splitTableCells(lines[i]!));
        i += 1;
      }
      blocks.push(
        <div key={`tbl-${i}`} className="my-2 overflow-x-auto rounded-[var(--radius-tag)] border border-[var(--border-subtle)]">
          <table className="w-full border-collapse text-[12px] tabular">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-left">
                {headers.map((h, hi) => (
                  <th key={hi} className="whitespace-nowrap px-2.5 py-1.5 font-semibold text-[var(--text-primary)]">
                    {renderInline(h, knownSymbols, onNavigateStock)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {bodyRows.map((row, ri) => (
                <tr key={ri}>
                  {row.map((cell, ci) => (
                    <td key={ci} className="px-2.5 py-1.5 text-[var(--text-secondary)]">
                      {renderInline(cell, knownSymbols, onNavigateStock)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Bracketed section header like [핵심 결론] or Markdown ### Heading
    const headingMatch = /^#{1,3}\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      blocks.push(
        <h4 key={`h-${i}`} className="mt-2.5 mb-1 text-[13px] font-bold text-[var(--text-primary)] first:mt-0">
          {renderInline(headingMatch[1]!, knownSymbols, onNavigateStock)}
        </h4>,
      );
      i += 1;
      continue;
    }
    if (/^\[[^\]]{2,44}\]$/.test(trimmed)) {
      blocks.push(
        <div
          key={`bh-${i}`}
          className="mt-2.5 mb-1 text-[12px] font-bold tracking-tight text-[var(--accent)] first:mt-0"
        >
          {trimmed.slice(1, -1)}
        </div>,
      );
      i += 1;
      continue;
    }

    // Unordered bullet list
    if (/^(?:[-*•·])\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^(?:[-*•·])\s+/.test((lines[i] ?? '').trim())) {
        items.push((lines[i] ?? '').trim().replace(/^(?:[-*•·])\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="my-1.5 space-y-1 pl-4">
          {items.map((item, idx) => (
            <li key={idx} className="list-disc leading-relaxed">
              {renderInline(item, knownSymbols, onNavigateStock)}
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    // Ordered list
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test((lines[i] ?? '').trim())) {
        items.push((lines[i] ?? '').trim().replace(/^\d+[.)]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="my-1.5 space-y-1 pl-4">
          {items.map((item, idx) => (
            <li key={idx} className="list-decimal leading-relaxed">
              {renderInline(item, knownSymbols, onNavigateStock)}
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    // Regular paragraph (group adjacent plain lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      (lines[i] ?? '').trim() !== '' &&
      !/^#{1,3}\s+/.test((lines[i] ?? '').trim()) &&
      !/^(?:[-*•·]|\d+[.)])\s+/.test((lines[i] ?? '').trim()) &&
      !/^\[[^\]]{2,44}\]$/.test((lines[i] ?? '').trim()) &&
      !((lines[i] ?? '').includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1] ?? ''))
    ) {
      paraLines.push((lines[i] ?? '').trim());
      i += 1;
    }
    blocks.push(
      <p key={`p-${i}`} className="my-1.5 leading-relaxed first:mt-0 last:mb-0">
        {paraLines.map((line, idx) => (
          <Fragment key={idx}>
            {idx > 0 ? <br /> : null}
            {renderInline(line, knownSymbols, onNavigateStock)}
          </Fragment>
        ))}
      </p>,
    );
  }

  return <div className="space-y-0.5 text-[13px] text-[var(--text-primary)]">{blocks}</div>;
}
