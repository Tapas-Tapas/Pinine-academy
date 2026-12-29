'use client';

import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { cn } from '@/lib/utils';

/**
 * Question and solution text: Markdown with LaTeX between $ signs.
 * Raw HTML is never rendered (react-markdown ignores it by default and we don't add rehype-raw),
 * so text pasted into the admin can't inject markup.
 */
export function MathText({ children, inline, className }: { children: string; inline?: boolean; className?: string }) {
  return (
    <div className={cn('pa-md', inline && 'pa-md-inline', className)}>
      <ReactMarkdown
        remarkPlugins={[remarkMath]}
        rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: false }]]}
        skipHtml
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noreferrer noopener" className="text-h5-blue underline font-bold">
              {children}
            </a>
          ),
          img: ({ src, alt }) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={typeof src === 'string' ? src : ''} alt={alt || ''} className="my-3 max-h-72 max-w-full rounded-lg border border-h5-edge" />
          ),
        }}
      >
        {children || ''}
      </ReactMarkdown>
    </div>
  );
}
