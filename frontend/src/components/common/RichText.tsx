import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

/**
 * Text written in the admin panel with simple formatting. It becomes React elements, never HTML, so
 * nothing typed there can run on the page.
 *   ## Heading   ### Small heading   - list   1. numbered list   > quote   **bold**   *italic*   [text](https://…)
 */
export function RichText({ text }: { text: string }) {
  return <>{blocks(text).map((b, i) => <Fragment key={i}>{render(b)}</Fragment>)}</>;
}

type Kind = 'h2' | 'h3' | 'ul' | 'ol' | 'quote' | 'p';
interface Block {
  kind: Kind;
  lines: string[];
}

const RULES: [Kind, RegExp][] = [
  ['h2', /^##\s+(.+)$/],
  ['h3', /^###\s+(.+)$/],
  ['ul', /^[-*•]\s+(.+)$/],
  ['ol', /^\d+[.)]\s+(.+)$/],
  ['quote', /^>\s?(.*)$/],
];

function blocks(text: string): Block[] {
  const out: Block[] = [];
  let current: Block | null = null;
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line) {
      current = null;
      continue;
    }
    const match = RULES.map(([kind, re]) => ({ kind, found: re.exec(line) })).find((m) => m.found);
    const kind = match?.kind ?? 'p';
    const content = match?.found?.[1] ?? line;
    if (current && current.kind === kind && kind !== 'h2' && kind !== 'h3') current.lines.push(content);
    else out.push((current = { kind, lines: [content] }));
  }
  return out;
}

function render({ kind, lines }: Block): ReactNode {
  const items = () => lines.map((l, i) => <li key={i}>{inline(l)}</li>);
  const broken = () => lines.map((l, i) => <Fragment key={i}>{i > 0 && <br />}{inline(l)}</Fragment>);
  switch (kind) {
    case 'h2':
      return <h2 className="h3">{inline(lines[0]!)}</h2>;
    case 'h3':
      return <h3 className="h4">{inline(lines[0]!)}</h3>;
    case 'ul':
      return <ul>{items()}</ul>;
    case 'ol':
      return <ol>{items()}</ol>;
    case 'quote':
      return <blockquote>{broken()}</blockquote>;
    default:
      return <p>{broken()}</p>;
  }
}

/** Bold, italic and links. Only web, e-mail and in-site addresses become links. */
const INLINE = /\*\*(.+?)\*\*|\*(\S(?:.*?\S)?)\*|\[([^\]]+)\]\(((?:https?:\/\/|mailto:|\/(?!\/))[^\s)]*)\)/g;

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let end = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > end) out.push(text.slice(end, m.index));
    const [all, bold, italic, label, href] = m;
    if (bold) out.push(<strong key={m.index}>{bold}</strong>);
    else if (italic) out.push(<em key={m.index}>{italic}</em>);
    else if (href?.startsWith('/')) out.push(<Link key={m.index} to={href}>{label}</Link>);
    else out.push(<a key={m.index} href={href} target="_blank" rel="noopener noreferrer">{label}</a>);
    end = m.index + all.length;
  }
  if (end < text.length) out.push(text.slice(end));
  return out;
}
