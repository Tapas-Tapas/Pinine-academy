import Link from 'next/link';
import { ModuleSegment, bookHref, moduleRange } from '@/lib/pinene';
import { cn } from '@/lib/utils';

/**
 * A series' modules as one numbered strip, split into the books that bind them, each in the
 * colour of its printed cover and named by what sets it apart (Class 11, Physics…).
 * Each run links to its book. With `currentId`, that book's run is solid and the rest are tinted.
 * With `asExample`, the strip only illustrates how a series is split, and nothing links.
 */
export function ModuleMap({
  series,
  segments,
  currentId,
  asExample = false,
  compact = false,
  showLabels = true,
  className,
}: {
  series: string;
  segments: ModuleSegment[];
  currentId?: number;
  asExample?: boolean;
  compact?: boolean;
  /** Off when the labels are given elsewhere (they don't fit under short runs in a narrow column). */
  showLabels?: boolean;
  className?: string;
}) {
  if (segments.length < 2) return null;
  return (
    <ol aria-label={`Modules in ${series}`} className={cn('flex', compact ? 'gap-1.5' : 'gap-2', className)}>
      {segments.map((s) => {
        const count = s.last - s.first + 1;
        const here = s.book.id === currentId;
        const muted = currentId !== undefined && !here;
        const body = (
          <>
            <span className="flex gap-[3px]" aria-hidden={asExample || undefined}>
              {Array.from({ length: count }, (_, i) => (
                <span
                  key={i}
                  className={cn(
                    'num grid min-w-0 flex-1 place-items-center font-semibold',
                    compact ? 'h-6 text-[12px]' : 'h-8 text-[13px]',
                    !asExample && 'transition-[filter] group-hover:brightness-110',
                    i === 0 && 'rounded-l-md',
                    i === count - 1 && 'rounded-r-md',
                  )}
                  style={muted ? { background: `${s.color}1f`, color: s.color } : { background: s.color, color: '#fff' }}
                >
                  {s.first + i}
                </span>
              ))}
            </span>
            <span
              className={cn(
                'mt-1.5 block text-[12px] leading-tight sm:text-[13px]',
                !showLabels && 'sr-only',
                here ? 'font-semibold text-h5-text' : asExample ? 'text-h5-muted' : 'text-h5-muted group-hover:text-h5-text',
              )}
            >
              {s.label}
            </span>
          </>
        );
        return (
          <li
            key={s.book.id}
            className="min-w-0"
            style={{ flex: `${count} 1 0%` }}
            aria-label={asExample ? `${moduleRange(s.book)}: ${s.label}` : undefined}
          >
            {asExample ? (
              body
            ) : (
              <Link
                href={bookHref(s.book)}
                aria-current={here ? 'page' : undefined}
                aria-label={`${moduleRange(s.book)}, ${s.label}: ${s.book.title}`}
                className="group block rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-h5-text"
              >
                {body}
              </Link>
            )}
          </li>
        );
      })}
    </ol>
  );
}
