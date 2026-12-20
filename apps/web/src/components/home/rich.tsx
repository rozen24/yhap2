import type { ReactNode } from 'react';
import { isExternal, isSafeLink } from '@/lib/home';

/**
 * The little markup admins can type in titles and texts:
 *   **highlighted words**   and   [link text](https://example.org)
 * Anything else is shown as plain text, so nothing an admin pastes can run as code.
 */
export function Rich({ text }: { text: string | null | undefined }): ReactNode {
  if (!text) return null;
  const parts: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    if (m[1] !== undefined) parts.push(<span key={k++} className="highlight">{m[1]}</span>);
    else if (isSafeLink(m[3])) {
      const ext = isExternal(m[3]);
      parts.push(<a key={k++} href={m[3]} {...(ext ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{m[2]}</a>);
    } else parts.push(m[0]);
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

/** Blank lines separate paragraphs. */
export function Paragraphs({ text }: { text: string | null | undefined }) {
  const paras = (text ?? '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  return <>{paras.map((p, i) => <p key={i}><Rich text={p} /></p>)}</>;
}

/** Both languages side by side; the page's stylesheet shows the right one. Same trick as the original page. */
export function Duo({ bn, en, as: Tag = 'span', className = '' }: { bn?: string | null; en?: string | null; as?: 'span' | 'div' | 'p' | 'h2' | 'h3' | 'h4'; className?: string }) {
  if (!bn && !en) return null;
  return (
    <>
      <Tag className={`${className} bn`.trim()}><Rich text={bn ?? en} /></Tag>
      <Tag className={`${className} en`.trim()}><Rich text={en ?? bn} /></Tag>
    </>
  );
}

/** One heading element holding a bilingual span each: <h2><span class="bn">…</span><span class="en">…</span></h2> */
export function Heading({ as: Tag = 'h2', className, bn, en }: { as?: 'h2' | 'h3' | 'h4'; className: string; bn?: string | null; en?: string | null }) {
  if (!bn && !en) return null;
  return (
    <Tag className={className}>
      <span className="bn"><Rich text={bn ?? en} /></span>
      <span className="en"><Rich text={en ?? bn} /></span>
    </Tag>
  );
}
