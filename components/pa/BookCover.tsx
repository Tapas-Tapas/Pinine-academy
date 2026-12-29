/* eslint-disable @next/next/no-img-element */
import { BookOpen } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Book, COVER_TONES, CoverTone, coverTone, hasRealCover } from '@/lib/pinene';

/**
 * Drawn in the Pinene Academy print template (the real Class XI module covers):
 * black base with subject-coloured side bands, a notched white panel with the logo,
 * a round subject photo under a coloured arc, "Std. XI", the subject name and an exam pill.
 * Uses the uploaded cover photo instead when the book has one.
 */

type Look = { band: string; accent: string; pillText: string; photo?: string };

// Colours sampled from the printed covers (design/book-covers).
const SUBJECTS: Record<string, Look & { name: string }> = {
  physics: { name: 'Physics', band: '#CEB274', accent: '#CEB274', pillText: '#1B1C1C', photo: '/books/subjects/physics.webp' },
  chemistry: { name: 'Chemistry', band: '#008EC4', accent: '#008EC4', pillText: '#FFFFFF', photo: '/books/subjects/chemistry.webp' },
  biology: { name: 'Biology', band: '#157D47', accent: '#85C03C', pillText: '#FFFFFF', photo: '/books/subjects/biology.webp' },
  mathematics: { name: 'Mathematics', band: '#CD3082', accent: '#CD3082', pillText: '#FFFFFF', photo: '/books/subjects/mathematics.webp' },
};

const INK = '#1B1C1C';
const ROMAN: Record<string, string> = { '9': 'IX', '10': 'X', '11': 'XI', '12': 'XII' };

type CoverBook = Pick<Book, 'title' | 'subject' | 'id' | 'image_url'> &
  Partial<Pick<Book, 'category' | 'classLevel' | 'usefulFor' | 'subtitle'>> & { coverColor?: string };

function subjectKey(b: CoverBook) {
  const s = `${b.subject || ''} ${b.title || ''}`.toLowerCase();
  if (s.includes('physic')) return 'physics';
  if (s.includes('chem')) return 'chemistry';
  if (s.includes('bio')) return 'biology';
  if (s.includes('math')) return 'mathematics';
  return null;
}

/** "Class 11" → XI, "Class 11 and 12" → XI–XII; nothing for exam-only books. */
function stdLabel(b: CoverBook) {
  // The readable class text first; the category is a code like "class_11_12".
  for (const src of [b.classLevel, b.usefulFor, b.category]) {
    const nums = Array.from(new Set((src || '').replace(/_/g, ' ').match(/\b(9|10|11|12)\b/g) || []))
      .map(Number)
      .sort((x, y) => x - y);
    if (nums.length) return nums.map((n) => ROMAN[String(n)]).join('–');
  }
  return null;
}

function examLabel(b: CoverBook) {
  if (b.usefulFor === 'Foundation') return 'FOUNDATION'; // the set covers on the Books page
  const s = `${b.category || ''} ${b.usefulFor || ''} ${b.title}`.toUpperCase();
  const jee = s.includes('JEE');
  const neet = s.includes('NEET');
  if (jee && !neet) return 'IIT-JEE';
  if (neet && !jee) return 'NEET';
  return 'IIT-JEE-NEET';
}

/** Title in cqw (percent of cover width): 9.5cqw like the print covers, smaller if the longest word would not fit. */
function titleSize(text: string) {
  const words = text.split(/\s+/);
  const longest = Math.max(4, ...words.map((w) => w.length));
  const base = text.length > 12 ? 7.5 : 9.5;
  return `${Math.min(base, 78 / (longest * 0.7)).toFixed(2)}cqw`;
}

export function BookCover({
  book,
  tone,
  label: _label,
  size = 'md',
  className,
  style,
  plain,
}: {
  book: CoverBook;
  tone?: CoverTone;
  /** Kept for older callers; the template always shows the Pinene Academy logo. */
  label?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
  style?: React.CSSProperties;
  /** Leave the class off the drawn cover ("Std. XI" and the module line), as on the home page. */
  plain?: boolean;
}) {
  const dims = {
    xs: 'w-8 h-11 rounded-[3px]',
    sm: 'w-[92px] max-w-full aspect-[92/124] rounded-md',
    md: 'w-[138px] max-w-full aspect-[138/184] rounded-md',
    lg: 'w-[150px] max-w-full aspect-[150/200] rounded-lg',
  }[size];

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

  // The subject decides the look; a given tone (or the admin's colour) is the fallback for other books.
  const key = subjectKey(book);
  const preset = key ? SUBJECTS[key] : null;
  const toneBg = COVER_TONES[tone || coverTone(book)].bg;
  const look: Look = preset || { band: toneBg, accent: toneBg, pillText: '#FFFFFF' };
  const title = (preset?.name || book.subject || book.title || '').toUpperCase();
  const std = plain ? null : stdLabel(book);
  const module = !plain && book.subtitle && /\b(module|part|vol(ume)?)\b/i.test(book.subtitle) ? book.subtitle.toUpperCase() : null;
  const tiny = size === 'xs';
  const small = size === 'sm';

  return (
    <div
      role="img"
      aria-label={`${book.title} cover`}
      className={cn('relative shrink-0 overflow-hidden shadow-book [container-type:inline-size]', dims, className)}
      style={{ background: look.band, ...style }}
    >
      {/* Black body: thin black strips beside the white panel, widening into the bottom half. */}
      <span
        className="absolute inset-0"
        style={{
          background: INK,
          clipPath: 'polygon(13% 0,87% 0,87% 49%,93% 55%,97.5% 60%,100% 65%,100% 100%,0 100%,0 65%,2.5% 60%,7% 55%,13% 49%)',
        }}
      />
      {/* White panel with its notch down towards the photo. */}
      <span
        className="absolute inset-0 bg-white"
        style={{ clipPath: 'polygon(17.5% 0,82.5% 0,82.5% 47%,64% 58%,36% 58%,17.5% 47%)' }}
      />

      {/* Logo */}
      {!tiny && (
        <span className="absolute inset-x-0 top-[7%] flex items-center justify-center gap-[2cqw]">
          <img src="/brand/pinene-mark.png" alt="" className="h-auto w-[13cqw]" />
          {!small && (
            <span className="text-center font-head text-[4.6cqw] font-bold leading-[1.15] text-[#02834B]">
              Pinene Academy
              <br />
              New Delhi
            </span>
          )}
        </span>
      )}

      {/* Arc, white ring and subject photo, all centred on the same point. */}
      <span
        className="absolute left-1/2 top-[51%] h-[45cqw] w-[45cqw] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{ background: `conic-gradient(from -68deg, ${look.accent} 0deg 136deg, transparent 136deg)` }}
      />
      <span className="absolute left-1/2 top-[51%] h-[40cqw] w-[40cqw] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white" />
      <span className="absolute left-1/2 top-[51%] grid h-[34.5cqw] w-[34.5cqw] -translate-x-1/2 -translate-y-1/2 place-items-center overflow-hidden rounded-full bg-[#EEF0EF]">
        {preset?.photo ? (
          <img src={preset.photo} alt="" className="h-full w-full object-cover" />
        ) : (
          <BookOpen className="h-[45%] w-[45%]" style={{ color: look.accent }} strokeWidth={1.75} />
        )}
      </span>

      {!tiny && (
        <>
          {std && (
            <span className="absolute left-[11%] top-[59.5%] font-head font-extrabold leading-[0.9] text-white">
              <span className="block text-[4.6cqw]">Std.</span>
              <span className={cn('block', std.length > 3 ? 'text-[6.5cqw]' : 'text-[10.5cqw]')}>{std}</span>
            </span>
          )}

          {/* Title and pill stack up from the bottom, so a two-line title grows upwards. */}
          <span className="absolute inset-x-[8%] bottom-[5.5%] flex flex-col items-center text-white">
            {module && !small && <span className="self-end pr-[6%] font-head text-[4.4cqw] font-semibold leading-none">{module}</span>}
            <span
              className="mt-[1.5cqw] line-clamp-2 text-center font-head font-extrabold leading-[0.95] tracking-[-0.01em]"
              style={{ fontSize: titleSize(title) }}
            >
              {title}
            </span>
            <span
              className="mt-[3.5cqw] w-[76%] rounded-full px-[3cqw] py-[1.6cqw] text-center font-serif leading-[1.15]"
              style={{ background: look.accent, color: look.pillText }}
            >
              <span className="block text-[4.4cqw]">{examLabel(book)}</span>
              {!small && <span className="block text-[3.6cqw]">Corp. Office : New Delhi</span>}
            </span>
          </span>
        </>
      )}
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
