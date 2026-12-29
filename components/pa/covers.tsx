import type { Book } from '@/lib/pinene';
import { hasRealCover } from '@/lib/pinene';
import type { SetKind } from '@/lib/sets';
import { cn } from '@/lib/utils';

/** A printed cover from the books folder, with a little spine shading so it reads as a book. */
export function RealCover({ book, className, style, onError }: { book: Book; className?: string; style?: React.CSSProperties; onError?: () => void }) {
  return (
    <span className={cn('relative block overflow-hidden bg-white shadow-[0_16px_22px_-14px_rgba(7,16,61,.75)]', className)} style={style}>
      <img src={book.image_url} alt="" width={600} height={776} loading="lazy" onError={onError} className="block aspect-[600/776] w-full object-cover" />
      <span aria-hidden className="absolute inset-y-0 left-0 w-[7%] bg-[linear-gradient(90deg,rgba(0,0,0,.3),rgba(255,255,255,.14)_60%,transparent)]" />
    </span>
  );
}

const slugOf = (b: Book) => b.slug || '';
export const kindOfBook = (b: Book): SetKind | null =>
  slugOf(b).startsWith('jee-') ? 'jee' : slugOf(b).startsWith('neet-') ? 'neet' : slugOf(b).includes('-foundation-') ? 'foundation' : null;
// The class is in the cover's file name (…-class-11-…); books added in the admin panel may only have it as "Class 11".
const classOfBook = (b: Book) =>
  Number(slugOf(b).match(/class-(9|10|11|12)(?!\d)/)?.[1] || b.classLevel?.match(/\b(9|10|11|12)\b/)?.[1]) || null;
// The printed module number is in the cover's file name (…-module-5).
export const moduleOf = (b: Book) => Number(slugOf(b).match(/-module-(\d+)$/)?.[1]) || b.module || null;
const slugWord = (sub: string) => sub.toLowerCase().replace(/\s+/g, '-');

/** The printed book for one subject of a set (e.g. jee-physics-class-11-…), if its cover is in the folder. */
export function printedBook(books: Book[], kind: SetKind, cls: number, subject: string) {
  const start = kind === 'foundation' ? `class-${cls}-foundation-${slugWord(subject)}-` : `${kind}-${slugWord(subject)}-class-${cls}-`;
  return books.find((b) => slugOf(b).startsWith(start) && hasRealCover(b));
}

const KIND_ORDER: (SetKind | null)[] = ['foundation', 'jee', 'neet', null];
const SUBJECT_ORDER = ['Physics', 'Chemistry', 'Mathematics', 'Biology', 'Social Science', 'Social Studies', 'Mental Ability'];
const rank = (list: unknown[], v: unknown) => (list.indexOf(v) + list.length + 1) % (list.length + 1);

/** Books with a cover but no single class (e.g. added in the admin panel without one), by title. */
export function otherShelf(books: Book[]) {
  return books.filter((b) => classOfBook(b) === null && hasRealCover(b)).sort((a, b) => a.title.localeCompare(b.title));
}

/** Every printed book of one class, sets first, subjects in the usual order. */
export function classShelf(books: Book[], cls: number) {
  return books
    .filter((b) => classOfBook(b) === cls && hasRealCover(b))
    .sort(
      (a, b) =>
        rank(KIND_ORDER, kindOfBook(a)) - rank(KIND_ORDER, kindOfBook(b)) ||
        rank(SUBJECT_ORDER, a.subject) - rank(SUBJECT_ORDER, b.subject) ||
        (a.module ?? 0) - (b.module ?? 0),
    );
}

