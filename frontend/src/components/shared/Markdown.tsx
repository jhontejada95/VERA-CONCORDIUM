import { Fragment, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface MarkdownProps {
  readonly source: string;
  readonly className?: string;
}

/** Inline: **bold** and `code`. Rendered as React nodes (never raw HTML). */
function renderInline(text: string, keyBase: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);
  return parts.map((part, i) => {
    const key = `${keyBase}-${i}`;
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={key} className="font-semibold text-fg">
          {renderInline(part.slice(2, -2), key)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={key} className="break-all rounded-[3px] bg-surface-2 px-1 py-0.5 font-mono text-[0.86em] text-info">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={key}>{part}</Fragment>;
  });
}

type Block =
  | { readonly kind: 'h'; readonly level: number; readonly text: string }
  | { readonly kind: 'ul'; readonly items: string[] }
  | { readonly kind: 'quote'; readonly text: string }
  | { readonly kind: 'p'; readonly text: string };

function parse(source: string): Block[] {
  const blocks: Block[] = [];
  let list: string[] | null = null;
  const flushList = () => {
    if (list) blocks.push({ kind: 'ul', items: list });
    list = null;
  };
  for (const raw of source.split('\n')) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      flushList();
      continue;
    }
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    if (heading) {
      flushList();
      blocks.push({ kind: 'h', level: heading[1].length, text: heading[2] });
      continue;
    }
    const item = /^\s*[-*]\s+(.*)$/.exec(line);
    if (item) {
      (list ??= []).push(item[1]);
      continue;
    }
    if (line.startsWith('>')) {
      flushList();
      blocks.push({ kind: 'quote', text: line.replace(/^>\s?/, '') });
      continue;
    }
    flushList();
    blocks.push({ kind: 'p', text: line });
  }
  flushList();
  return blocks;
}

export function Markdown({ source, className }: MarkdownProps) {
  const blocks = parse(source);
  return (
    <div className={cn('space-y-3 text-[13.5px] leading-relaxed text-mute', className)}>
      {blocks.map((block, i) => {
        const key = `b-${i}`;
        switch (block.kind) {
          case 'h':
            return block.level === 1 ? (
              <h3 key={key} className="font-display text-xl font-semibold tracking-tight text-fg">
                {renderInline(block.text, key)}
              </h3>
            ) : (
              <h4 key={key} className="pt-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-fg">
                {renderInline(block.text, key)}
              </h4>
            );
          case 'ul':
            return (
              <ul key={key} className="space-y-1.5">
                {block.items.map((it, j) => (
                  <li key={`${key}-${j}`} className="relative pl-4 before:absolute before:left-0 before:top-[0.6em] before:h-1 before:w-1 before:rounded-full before:bg-faint">
                    {renderInline(it, `${key}-${j}`)}
                  </li>
                ))}
              </ul>
            );
          case 'quote':
            return (
              <blockquote key={key} className="border-l-2 border-warn pl-3 text-fg/80">
                {renderInline(block.text, key)}
              </blockquote>
            );
          case 'p':
            return <p key={key}>{renderInline(block.text, key)}</p>;
        }
      })}
    </div>
  );
}
