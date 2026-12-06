/* eslint-disable @next/next/no-img-element */
import { cn } from '@/lib/utils';
import { Book, COVER_TONES, CoverTone, coverTone, hasRealCover } from '@/lib/pinene';

/**
 * A drawn book cover: solid colour, darker spine, small imprint line and
 * the title set low. Uses the uploaded cover image when the book has one.
 */
export function BookCover({
  book,
  tone,
  label = 'Pinene Academy',
  size = 'md',
  className,
  style,
}: {
  book: Pick<Book, 'title' | 'subject' | 'id' | 'image_url'> & { coverColor?: string };
  tone?: CoverTone;
  label?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
  style?: React.CSSProperties;
}) {
  const t = COVER_TONES[tone || coverTone(book)];
  const dims = {
    xs: 'w-8 h-11 rounded-[3px]',
    sm: 'w-[92px] max-w-full aspect-[92/124] rounded-md',
    md: 'w-[138px] max-w-full aspect-[138/184] rounded-md',
    lg: 'w-[150px] max-w-full aspect-[150/200] rounded-lg',
  }[size];
  // Title scales with the cover's width (container units) so narrow phones don't clip it.
  const titleSize = { xs: 'hidden', sm: 'text-[min(13px,14.1cqw)]', md: 'text-[min(17px,12.3cqw)]', lg: 'text-[min(19px,12.7cqw)]' }[size];

  if (hasRealCover(book)) {
    return (
      <img
        src={book.image_url}
        alt={`${book.title} cover`}
        className={cn(dims, 'object-cover shadow-book', className)}
        style={style}
      />
    );
  }

  return (
    <div
      role="img"
      aria-label={`${book.title} cover`}
      className={cn('relative flex shrink-0 flex-col overflow-hidden shadow-book [container-type:inline-size]', dims, className)}
      style={{ background: t.bg, color: t.fg, ...style }}
    >
      <span className="absolute inset-y-0 left-0 w-[7%]" style={{ background: t.spine }} />
      {size !== 'xs' && (
        <span
          className="relative pl-[14%] pt-[11%] text-[8px] font-semibold tracking-[0.12em] uppercase"
          style={{ color: t.label }}
        >
          {label}
        </span>
      )}
      <span className={cn('relative mt-auto break-words pb-[11%] pl-[14%] pr-[8%] font-display font-medium leading-[1.12]', titleSize)}>
        {book.title}
      </span>
    </div>
  );
}

/** The soft grey "shelf" tile books sit on in product cards. */
export function CoverTile({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('grid grid-cols-[minmax(0,1fr)] place-items-center rounded-xl bg-gradient-to-b from-[#F1F1EE] to-[#E9E9E4] px-3 pt-6 pb-5 sm:px-4', className)}>
      {children}
    </div>
  );
}
