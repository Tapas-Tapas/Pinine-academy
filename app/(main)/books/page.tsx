'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Search, SlidersHorizontal } from 'lucide-react';
import { BookCard } from '@/components/pa/BookCard';
import { LoadError, Spinner } from '@/components/pa/Section';
import { useBooks } from '@/lib/data';
import { SITE, bookFilterKey, inr } from '@/lib/pinene';
import { useCart } from '@/lib/CartContext';
import { cn } from '@/lib/utils';

const CHIPS = ['All', 'Class 9–10', 'Class 11–12', 'JEE', 'NEET', 'Solved papers'];
const SUBJECTS = ['Physics', 'Chemistry', 'Mathematics', 'Biology'];
const SORTS = [
  ['popular', 'Most popular'],
  ['low', 'Price: low to high'],
  ['high', 'Price: high to low'],
] as const;

function BooksStore() {
  const params = useSearchParams();
  const { items: books, loading, error, reload } = useBooks();
  const { itemCount, subtotal } = useCart();
  const [chip, setChip] = useState('All');
  const [q, setQ] = useState('');
  const [subjects, setSubjects] = useState<string[]>(SUBJECTS);
  const [maxPrice, setMaxPrice] = useState(900);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sort, setSort] = useState<string>('popular');
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    const c = params.get('filter');
    if (c && CHIPS.includes(c)) setChip(c);
    const s = params.get('q');
    if (s) setQ(s);
  }, [params]);

  const list = useMemo(() => {
    let l = books.filter((b) => {
      if (chip !== 'All' && !bookFilterKey(b).includes(chip)) return false;
      if (!subjects.includes(b.subject)) return false;
      if (Number(b.price) > maxPrice) return false;
      if (inStockOnly && b.inStock === false) return false;
      if (q) {
        const hay = `${b.title} ${b.subject} ${b.category} ${b.usefulFor || ''}`.toLowerCase();
        if (!hay.includes(q.toLowerCase())) return false;
      }
      return true;
    });
    if (sort === 'low') l = [...l].sort((a, b) => Number(a.price) - Number(b.price));
    if (sort === 'high') l = [...l].sort((a, b) => Number(b.price) - Number(a.price));
    if (sort === 'popular') l = [...l].sort((a, b) => Number(!!b.is_bestseller) - Number(!!a.is_bestseller));
    return l;
  }, [books, chip, subjects, maxPrice, inStockOnly, q, sort]);

  const toggleSubject = (s: string) => setSubjects((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));

  const filters = (
    <div className="space-y-5 text-sm">
      <fieldset>
        <legend className="mb-2 text-[13px] font-semibold">Subject</legend>
        {SUBJECTS.map((s) => (
          <label key={s} className="flex items-center gap-2.5 py-1">
            <input type="checkbox" className="check" checked={subjects.includes(s)} onChange={() => toggleSubject(s)} />
            {s}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-[13px] font-semibold">Format</legend>
        <label className="flex items-center gap-2.5 py-1">
          <input type="checkbox" className="check" defaultChecked /> Paperback
        </label>
        <label className="flex items-center gap-2.5 py-1 text-slate">
          <input type="checkbox" className="check" disabled /> E-book <span className="text-[11px]">(coming soon)</span>
        </label>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-[13px] font-semibold">Price</legend>
        <input
          type="range"
          min={300}
          max={900}
          step={50}
          value={maxPrice}
          onChange={(e) => setMaxPrice(Number(e.target.value))}
          className="w-full accent-teal"
          aria-label="Maximum price"
        />
        <p className="text-[12px] text-slate">Up to {inr(maxPrice)}</p>
      </fieldset>
      <label className="flex items-center gap-2.5">
        <input type="checkbox" className="check" checked={inStockOnly} onChange={(e) => setInStockOnly(e.target.checked)} /> In stock only
      </label>
    </div>
  );

  return (
    <div className="container pb-28 pt-8 md:pb-20 md:pt-12">
      <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-[32px] font-bold leading-[1.08] md:max-w-[520px] md:text-[42px]">
            <span className="md:hidden">Books</span>
            <span className="hidden md:inline">Books for Class 9–12, JEE and NEET</span>
          </h1>
          <p className="mt-3 hidden max-w-[520px] text-[15px] leading-relaxed text-slate md:block">
            Written by subject experts, mapped to NCERT and the latest exam pattern. Free delivery on orders above {inr(SITE.freeDeliveryAbove)}.
          </p>
        </div>
        <label className="relative block w-full md:w-[300px]">
          <span className="sr-only">Search books</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate" />
          <input className="field pl-9" placeholder="Search by title, subject or class" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>

      <div className="-mx-5 mt-6 flex gap-2 overflow-x-auto px-5 md:mx-0 md:px-0">
        {CHIPS.map((c) => (
          <button key={c} data-active={chip === c} onClick={() => setChip(c)} className="chip shrink-0">
            {c}
          </button>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-[200px_1fr]">
        <aside className="hidden md:block">
          <div className="pa-card sticky top-24 p-4">{filters}</div>
        </aside>

        <div className="min-w-0 space-y-4">
          <div className="flex flex-col gap-4 rounded-2xl bg-ink p-5 text-white sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-display text-lg font-semibold text-white">NEET complete set for Class 11 and 12</p>
              <p className="mt-1 max-w-[460px] text-[13px] text-white/65">
                Physics, Chemistry and Biology for both years, plus 10 full mock tests. Save ₹600 compared with buying separately.
              </p>
            </div>
            <Link href="/contact?topic=NEET%20complete%20set" className="btn btn-mustard self-start sm:self-auto">
              Order the set
            </Link>
          </div>


          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate">
              {list.length} {list.length === 1 ? 'book' : 'books'}
            </p>
            <div className="flex min-w-0 items-center gap-2">
              <button onClick={() => setShowFilters((v) => !v)} className="btn btn-ghost btn-sm md:hidden" aria-expanded={showFilters}>
                <SlidersHorizontal className="h-4 w-4" /> Filters
              </button>
              <label className="flex min-w-0 items-center gap-2 text-sm text-slate">
                <span className="max-sm:sr-only">Sort by</span>
                <select className="field w-auto min-w-0 max-w-[11rem] py-1.5" value={sort} onChange={(e) => setSort(e.target.value)}>
                  {SORTS.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
          {showFilters && <div className="pa-card p-4 md:hidden">{filters}</div>}

          {loading ? (
            <div className="grid place-items-center py-20">
              <Spinner />
            </div>
          ) : error ? (
            <LoadError error={error} what="the books" onRetry={reload} />
          ) : list.length ? (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-4">
              {list.map((b) => (
                <BookCard key={b.id} book={b} />
              ))}
            </div>
          ) : (
            <div className="pa-card p-10 text-center text-sm text-slate">
              No books match these filters.{' '}
              <button
                className="font-semibold text-teal"
                onClick={() => {
                  setChip('All');
                  setQ('');
                  setSubjects(SUBJECTS);
                  setMaxPrice(900);
                  setInStockOnly(false);
                }}
              >
                Clear filters
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile order bar */}
      <div className={cn('fixed inset-x-3 bottom-[68px] z-30 md:hidden', itemCount ? 'block' : 'hidden')}>
        <Link href="/checkout" className="flex items-center justify-between rounded-xl bg-wa px-4 py-3 text-sm font-semibold text-white shadow-pop">
          <span>
            {itemCount} {itemCount === 1 ? 'book' : 'books'} · {inr(subtotal)}
          </span>
          <span>Order on WhatsApp</span>
        </Link>
      </div>
    </div>
  );
}

export default function BooksPage() {
  return (
    <Suspense fallback={null}>
      <BooksStore />
    </Suspense>
  );
}
