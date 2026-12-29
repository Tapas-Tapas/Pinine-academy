'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ChevronLeft, Truck } from 'lucide-react';
import apiClient from '@/lib/apiClient';
import { BookCover, CoverTile } from '@/components/pa/BookCover';
import { BookCard, SetLink } from '@/components/pa/BookCard';
import { Spinner, Unreachable, isUnreachable } from '@/components/pa/Section';
import { useBooks } from '@/lib/data';
import { ApiBook, Book, bookClassLabel, countModules, fromApiBook, moduleRange, seriesSegments } from '@/lib/pinene';
import { ModuleMap } from '@/components/pa/ModuleMap';

export default function BookDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [book, setBook] = useState<Book | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [chapters, setChapters] = useState<{ id: number; number: number; title: string; subject: string }[]>([]);
  const { items: all } = useBooks();

  // Books are addressed by slug (/books/mastering-physics).
  useEffect(() => {
    apiClient
      .get<ApiBook>(`/books/${encodeURIComponent(id)}`)
      .then((r) => {
        setBook(fromApiBook(r.data));
        return apiClient.get(`/books/${encodeURIComponent(id)}/chapters`).then((c) => setChapters(c.data || []));
      })
      .catch((err) => {
        setBook(null);
        setFailed(isUnreachable(err));
      })
      .finally(() => setLoading(false));
  }, [id]);

  if (loading)
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <Spinner />
      </div>
    );

  if (failed) return <Unreachable what="this book" />;

  if (!book)
    return (
      <div className="mx-auto w-full max-w-[1440px] px-4 md:px-[26px] xl:px-[34px] py-20 text-center">
        <h1 className="font-head text-2xl font-bold">We couldn&apos;t find that book</h1>
        <p className="mt-2 text-h5-muted">It may be out of print. Browse the current titles instead.</p>
        <Link href="/books" className="h5-btn h5-btn-green mt-5">
          Browse books
        </Link>
      </div>
    );

  // The book itself comes from the detail request, so it's in the map even if the list is still loading.
  const segments = book.series && book.module ? seriesSegments([book, ...all.filter((b) => b.series === book.series && b.id !== book.id)]) : [];
  const total = countModules(segments);
  const inSeries = segments.find((s) => s.book.id === book.id) || { label: '' };
  const related = all
    .filter((b) => b.id !== book.id && (!book.series || b.series !== book.series) && (b.subject === book.subject || b.category === book.category))
    // Same class first, so a Class 11 module suggests other Class 11 books.
    .sort((a, b) => Number(b.classLevel === book.classLevel) - Number(a.classLevel === book.classLevel))
    .slice(0, 3);

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 md:px-[26px] xl:px-[34px] pb-24 pt-6 md:pb-20 md:pt-10">
      <Link href="/books" className="inline-flex items-center gap-1 text-[15px] font-semibold text-h5-muted hover:text-h5-text">
        <ChevronLeft className="h-4 w-4" /> All books
      </Link>

      <div className="mt-5 grid gap-8 md:grid-cols-[minmax(0,420px)_1fr] md:gap-12">
        <CoverTile className="rounded-3xl py-12">
          <BookCover book={book} size="lg" className="h-[280px] w-[210px]" />
        </CoverTile>

        <div>
          <p className="text-[14px] font-semibold text-h5-green">{bookClassLabel(book)}</p>
          <h1 className="mt-1 font-head text-[32px] font-bold leading-tight md:text-[40px]">{book.title}</h1>
          {book.subtitle && <p className="mt-1 text-[17px] text-h5-muted">{book.subtitle}</p>}
          <p className="mt-4 max-w-[52ch] rounded-xl border-l-[5px] border-h5-navy bg-h5-ice px-4 py-3 text-[16px] font-medium text-h5-text">
            Books are sold only as complete sets for a class, one set per student. This book comes in its set.
          </p>

          {segments.length > 1 && (
            <section aria-labelledby="series-map" className="mt-6 max-w-[520px] rounded-2xl bg-white p-4 ring-1 ring-h5-edge">
              <h2 id="series-map" className="text-[15px] font-semibold">
                {book.series} has {total} modules in {segments.length} books
              </h2>
              <p className="mt-0.5 text-[14px] text-h5-muted">
                This book is {moduleRange(book).toLowerCase()}
                {inSeries.label && inSeries.label !== book.title ? ` (${inSeries.label})` : ''}. Pick another part below.
              </p>
              <ModuleMap series={book.series!} segments={segments} currentId={book.id} className="mt-3" />
            </section>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            <SetLink book={book} className="h5-btn h5-btn-green px-6">
              See the set and price
            </SetLink>
          </div>
          <p className="mt-4 flex items-center gap-2 text-[14px] text-h5-muted">
            <Truck className="h-4 w-4" /> Free delivery. You pay only after we call and confirm your order.
          </p>

          {book.description && (
            <>
              <h2 className="mt-8 font-head text-lg font-semibold">About this book</h2>
              <p className="mt-2 max-w-[62ch] leading-relaxed text-h5-muted">{book.description}</p>
            </>
          )}

          {chapters.length > 0 && (
            <>
              <h2 className="mt-8 font-head text-lg font-semibold">Chapters</h2>
              <ol className="mt-2 max-w-md divide-y divide-h5-edge rounded-xl bg-white text-[15px] ring-1 ring-h5-edge">
                {chapters.map((c) => (
                  <li key={c.id} className="flex gap-3 px-4 py-2.5">
                    <span className="num w-6 text-h5-muted">{c.number}</span>
                    <span>{c.title}</span>
                  </li>
                ))}
              </ol>
            </>
          )}

          <dl className="mt-6 grid max-w-md grid-cols-2 gap-3 text-[15px]">
            {[
              ['Subject', book.subject || '—'],
              ['For', book.classLevel || book.category],
              ['Pages', book.pages || '—'],
              ['Author', book.author || '—'],
            ].map(([k, v]) => (
              <div key={String(k)} className="rounded-xl bg-white p-3 ring-1 ring-h5-edge">
                <dt className="text-[13px] text-h5-muted">{k}</dt>
                <dd className="font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {related.length > 0 && (
        <section className="mt-16">
          <h2 className="font-head text-2xl font-bold">Students also study</h2>
          <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
            {related.map((b) => (
              <BookCard key={b.id} book={b} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
