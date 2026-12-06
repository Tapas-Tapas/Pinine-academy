'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ChevronLeft, Truck } from 'lucide-react';
import apiClient from '@/lib/apiClient';
import { BookCover, CoverTile } from '@/components/pa/BookCover';
import { BookCard, useAddBook } from '@/components/pa/BookCard';
import { Spinner } from '@/components/pa/Section';
import { useBooks } from '@/lib/data';
import { ApiBook, Book, SAMPLE_BOOKS, SITE, bookClassLabel, fromApiBook, inr } from '@/lib/pinene';

export default function BookDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [book, setBook] = useState<Book | null>(null);
  const [loading, setLoading] = useState(true);
  const [chapters, setChapters] = useState<{ id: number; number: number; title: string; subject: string }[]>([]);
  const { items: all } = useBooks();
  const { add, inCart } = useAddBook();

  // Books are addressed by slug (/books/mastering-physics).
  useEffect(() => {
    apiClient
      .get<ApiBook>(`/books/${encodeURIComponent(id)}`)
      .then((r) => {
        setBook(fromApiBook(r.data));
        return apiClient.get(`/books/${encodeURIComponent(id)}/chapters`).then((c) => setChapters(c.data || []));
      })
      .catch((err) => {
        // Offline: fall back to the sample catalogue so the page still renders.
        if (!err?.response) setBook(SAMPLE_BOOKS.find((b) => String(b.id) === id) || null);
        else setBook(null);
      })
      .finally(() => setLoading(false));
  }, [id]);

  if (loading)
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <Spinner />
      </div>
    );

  if (!book)
    return (
      <div className="container py-20 text-center">
        <h1 className="font-display text-2xl font-bold">We couldn&apos;t find that book</h1>
        <p className="mt-2 text-slate">It may be out of print. Browse the current titles instead.</p>
        <Link href="/books" className="btn btn-teal mt-5">
          Browse books
        </Link>
      </div>
    );

  const out = book.inStock === false;
  const related = all.filter((b) => b.id !== book.id && (b.subject === book.subject || b.category === book.category)).slice(0, 3);

  return (
    <div className="container pb-24 pt-6 md:pb-20 md:pt-10">
      <Link href="/books" className="inline-flex items-center gap-1 text-sm font-semibold text-slate hover:text-ink">
        <ChevronLeft className="h-4 w-4" /> All books
      </Link>

      <div className="mt-5 grid gap-8 md:grid-cols-[minmax(0,420px)_1fr] md:gap-12">
        <CoverTile className="rounded-3xl py-12">
          <BookCover book={book} size="lg" className="h-[280px] w-[210px]" />
        </CoverTile>

        <div>
          <p className="text-[13px] font-semibold text-teal">{bookClassLabel(book)}</p>
          <h1 className="mt-1 font-display text-[32px] font-bold leading-tight md:text-[40px]">{book.title}</h1>
          {book.subtitle && <p className="mt-1 text-[16px] text-slate">{book.subtitle}</p>}
          <div className="mt-4 flex items-center gap-3">
            <span className="font-display text-[28px] font-semibold">{inr(book.price)}</span>
            {book.mrp && Number(book.mrp) > Number(book.price) && (
              <>
                <s className="text-slate-light">{inr(book.mrp)}</s>
                <span className="tag bg-teal-soft text-teal">Save {inr(Number(book.mrp) - Number(book.price))}</span>
              </>
            )}
          </div>
          <p className={`mt-2 text-sm font-semibold ${out ? 'text-live' : 'text-ok'}`}>{out ? 'Out of stock' : 'In stock'}</p>

          <div className="mt-6 flex flex-wrap gap-3">
            <button disabled={out} onClick={() => add(book)} className="btn btn-teal btn-lg">
              {inCart(book.id) ? 'Add another copy' : 'Add to order'}
            </button>
            <button
              disabled={out}
              onClick={async () => {
                if (!inCart(book.id)) await add(book);
                router.push('/checkout');
              }}
              className="btn btn-outline btn-lg"
            >
              Order now
            </button>
          </div>
          <p className="mt-4 flex items-center gap-2 text-[13px] text-slate">
            <Truck className="h-4 w-4" /> Ships within 24 hours. Free delivery on orders above {inr(SITE.freeDeliveryAbove)}.
          </p>

          {book.description && (
            <>
              <h2 className="mt-8 font-display text-lg font-semibold">About this book</h2>
              <p className="mt-2 max-w-[62ch] leading-relaxed text-slate">{book.description}</p>
            </>
          )}

          {chapters.length > 0 && (
            <>
              <h2 className="mt-8 font-display text-lg font-semibold">Chapters</h2>
              <ol className="mt-2 max-w-md divide-y divide-line rounded-xl bg-white text-sm ring-1 ring-line">
                {chapters.map((c) => (
                  <li key={c.id} className="flex gap-3 px-4 py-2.5">
                    <span className="num w-6 text-slate">{c.number}</span>
                    <span>{c.title}</span>
                  </li>
                ))}
              </ol>
            </>
          )}

          <dl className="mt-6 grid max-w-md grid-cols-2 gap-3 text-sm">
            {[
              ['Subject', book.subject || '—'],
              ['For', book.classLevel || book.category],
              ['Pages', book.pages || '—'],
              ['Author', book.author || '—'],
            ].map(([k, v]) => (
              <div key={String(k)} className="rounded-xl bg-white p-3 ring-1 ring-line">
                <dt className="text-xs text-slate">{k}</dt>
                <dd className="font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {related.length > 0 && (
        <section className="mt-16">
          <h2 className="font-display text-2xl font-bold">Students also study</h2>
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
