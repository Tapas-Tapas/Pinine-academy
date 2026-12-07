'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { Book } from '@/lib/pinene';
import { BookCard } from './BookCard';

/**
 * One row of books that scrolls sideways: swipe on a phone, arrow buttons on a computer.
 * The last tile opens the full Books page, so the home page stays short.
 */
export function BookShelf({ books, total, title }: { books: Book[]; total: number; title: React.ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });

  const update = useCallback(() => {
    const el = row.current;
    if (!el) return;
    setEdge({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8 });
  }, []);

  useEffect(() => {
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [update, books.length]);

  const move = (dir: 1 | -1) => {
    const el = row.current;
    if (!el) return;
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: smooth ? 'smooth' : 'auto' });
  };

  const arrow = 'grid h-10 w-10 place-items-center rounded-full border border-line bg-white text-ink transition-colors hover:border-ink/40 disabled:opacity-35';

  return (
    <div>
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>{title}</div>
        <div className="flex items-center gap-4">
          <Link href="/books" className="text-sm font-semibold text-teal hover:text-teal-dark">
            See all {total} books
          </Link>
          <div className="hidden gap-2 md:flex">
          <button type="button" className={arrow} onClick={() => move(-1)} disabled={edge.start} aria-label="Show previous books">
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button type="button" className={arrow} onClick={() => move(1)} disabled={edge.end} aria-label="Show more books">
            <ChevronRight className="h-5 w-5" />
          </button>
          </div>
        </div>
      </div>

      <div
        ref={row}
        onScroll={update}
        className="-mx-5 mt-5 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-5 px-5 pb-2 [scrollbar-width:none] md:mx-0 md:scroll-px-0 md:gap-4 md:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {books.map((b) => (
          <div key={b.id} className="flex w-[46%] shrink-0 snap-start [&>*]:w-full sm:w-[31%] md:w-[calc((100%-48px)/4)]">
            <BookCard book={b} variant="home" />
          </div>
        ))}
        <Link
          href="/books"
          className="group flex w-[46%] shrink-0 snap-start flex-col justify-between rounded-2xl bg-ink p-5 text-white sm:w-[31%] md:w-[calc((100%-48px)/4)]"
        >
          <span className="font-display text-[22px] font-bold leading-tight">
            Browse all {total} books
          </span>
          <span className="text-sm text-white/70">Filter by class, exam and subject.</span>
          <span className="grid h-11 w-11 place-items-center rounded-full bg-mustard text-ink transition-transform group-hover:translate-x-1">
            <ArrowRight className="h-5 w-5" />
          </span>
        </Link>
      </div>
    </div>
  );
}
