'use client';

import Link from 'next/link';
import { Book, bookClassLabel, bookHref, whatsappLink } from '@/lib/pinene';
import { setHrefFor } from '@/lib/sets';
import { BookCover, CoverTile } from './BookCover';

/** Books are sold only as sets: a book's button opens its set on the Books page. */
export function SetLink({ book, className, children }: { book: Book; className?: string; children?: React.ReactNode }) {
  const href = setHrefFor(book);
  if (!href)
    return (
      <a href={whatsappLink(`Hi, I want to ask about ${book.title}.`)} target="_blank" rel="noreferrer" className={className}>
        Ask us on WhatsApp
      </a>
    );
  return (
    <Link href={href} className={className}>
      {children || 'See the set'}
    </Link>
  );
}

/** A book card: "More from this set" on a book's page. */
export function BookCard({ book }: { book: Book }) {
  return (
    <article className="h5-box group flex min-w-0 flex-col p-3">
      <Link href={bookHref(book)} className="relative block" aria-label={`${book.title} details`}>
        <CoverTile>
          <BookCover book={book} className="transition-transform duration-300 group-hover:-translate-y-1" />
        </CoverTile>
      </Link>
      <div className="flex flex-1 flex-col px-1.5 pb-1 pt-3">
        <p className="text-[12px] font-semibold text-h5-green">{bookClassLabel(book)}</p>
        <h3 className="mt-0.5 font-head text-[17px] font-semibold leading-snug">
          <Link href={bookHref(book)} className="hover:text-h5-blue font-bold">
            {book.title}
          </Link>
        </h3>
        {book.subtitle && <p className="text-[14px] text-h5-muted">{book.subtitle}</p>}

        <SetLink book={book} className="h5-btn h5-btn-soft mt-3 w-full" />
      </div>
    </article>
  );
}
