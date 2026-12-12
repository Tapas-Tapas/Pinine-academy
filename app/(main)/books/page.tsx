'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Search, SlidersHorizontal } from 'lucide-react';
import { BookCard } from '@/components/pa/BookCard';
import { ModuleMap } from '@/components/pa/ModuleMap';
import { LoadError, Spinner } from '@/components/pa/Section';
import { useBooks } from '@/lib/data';
import { Book, SITE, bookFilterKey, groupBySeries, inr, moduleRange } from '@/lib/pinene';
import { useCart } from '@/lib/CartContext';
import { cn } from '@/lib/utils';

const CHIPS = ['All', 'Class 9–10', 'Class 11–12', 'JEE', 'NEET', 'Solved papers'];
const SUBJECTS = ['Physics', 'Chemistry', 'Mathematics', 'Biology', 'Social Science', 'Mental Ability', 'Social Studies'];
const SORTS = [
  ['series', 'By series'],
  ['popular', 'Most popular'],
  ['low', 'Price: low to high'],
  ['high', 'Price: high to low'],
] as const;

/** The three ways the books are split, each matched to the series that show it. */
const GUIDES = [
  { chip: 'Class 9–10', name: 'Class 9 and 10', match: (n: string) => /^Class (9|10) Foundation$/.test(n) },
  { chip: 'JEE', name: 'JEE', match: (n: string) => n.startsWith('JEE ') },
  { chip: 'NEET', name: 'NEET', match: (n: string) => n.startsWith('NEET ') },
];

const joinWords = (w: string[]) => (w.length < 2 ? w.join('') : `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}`);

/** "Which books do I need?": how each course is split into modules, from the books themselves. */
function ModulesGuide({ books, onPick }: { books: Book[]; onPick: (chip: string) => void }) {
  const rows = useMemo(() => {
    const shelves = groupBySeries(books);
    return GUIDES.flatMap((g) => {
      const list = shelves.filter((s) => g.match(s.name) && s.segments.length > 1);
      if (!list.length) return [];
      const rep = list[0];
      let text: string;
      let segments = rep.segments;
      if (g.chip === 'Class 9–10') {
        const sizes = Array.from(new Set(segments.map((s) => s.last - s.first + 1)));
        const parts = segments.map((s) => `${s.label} ${s.first}–${s.last}`);
        text = `One book for each subject${sizes.length === 1 ? `, ${sizes[0]} modules each` : ''}: ${joinWords(parts)}. Class 9 and Class 10 are split the same way.`;
      } else {
        const subjects = list.map((s) => s.name.replace(/^\S+ /, ''));
        text =
          `${joinWords(subjects)}: ${rep.total} modules each, sold as ${segments.length} books. ` +
          `${joinWords(segments.map((s) => `${s.label} is ${moduleRange(s.book).toLowerCase()}`))}.`;
        // The split is the same for every subject, so show it in neutral colours.
        segments = segments.map((s, i) => ({ ...s, color: i % 2 ? '#02834B' : '#161A47' }));
      }
      return [{ ...g, text, segments, labels: g.chip !== 'Class 9–10' }];
    });
  }, [books]);
  if (!rows.length) return null;
  return (
    <section aria-labelledby="modules-guide" className="pa-card p-5">
      <h2 id="modules-guide" className="font-display text-[18px] font-bold leading-tight">How the books are split</h2>
      <p className="mt-1 text-[13px] text-slate">Each subject comes in modules. Buy the book that covers your class.</p>
      <div className="mt-4 grid gap-5 md:grid-cols-3 md:gap-0 md:divide-x md:divide-line">
        {rows.map((r) => (
          <div key={r.chip} className="flex flex-col md:px-5 md:first:pl-0 md:last:pr-0">
            <h3 className="font-display text-[16px] font-semibold">{r.name}</h3>
            <p className="mt-1 text-[13px] leading-relaxed text-slate">{r.text}</p>
            <ModuleMap series={`${r.name} (example)`} segments={r.segments} asExample compact showLabels={r.labels} className="mt-auto pt-3" />
            <button onClick={() => onPick(r.chip)} className="mt-3 self-start text-[13px] font-semibold text-teal hover:underline">
              Show {r.name} books
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Sidebar filters, kept for this tab so they are still set when the visitor comes back. */
const SIDE_KEY = 'pa-books-side';
type Side = { subjects: string[]; maxPrice: number | null; inStockOnly: boolean };
const SIDE_DEFAULT: Side = { subjects: SUBJECTS, maxPrice: null, inStockOnly: false };
function readSide(): Side {
  try {
    return { ...SIDE_DEFAULT, ...JSON.parse(sessionStorage.getItem(SIDE_KEY) || '{}') };
  } catch {
    return SIDE_DEFAULT;
  }
}

function BooksStore() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { items: books, loading, error, reload } = useBooks();
  const { itemCount, subtotal } = useCart();

  // Filter, sort and search live in the address (/books?filter=JEE&q=physics), so Back, reload
  // and shared links show the same list, and each list keeps its own scroll position.
  const setParams = (next: Record<string, string | null>) => {
    const p = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(next)) (v ? p.set(k, v) : p.delete(k));
    const s = p.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  };
  const rawChip = params.get('filter');
  const chip = rawChip && CHIPS.includes(rawChip) ? rawChip : 'All';
  const setChip = (c: string) => setParams({ filter: c === 'All' ? null : c });
  const rawSort = params.get('sort');
  const sort = SORTS.some(([v]) => v === rawSort) ? rawSort! : 'series';
  const setSort = (v: string) => setParams({ sort: v === 'series' ? null : v });

  // Search updates the list as the visitor types and the address a moment later.
  const urlQ = params.get('q') || '';
  const [q, setQ] = useState(urlQ);
  const wroteQ = useRef(urlQ);
  useEffect(() => {
    if (urlQ !== wroteQ.current) setQ(urlQ); // changed from outside, e.g. the header search
    wroteQ.current = urlQ;
  }, [urlQ]);
  useEffect(() => {
    if (q === wroteQ.current) return;
    const t = setTimeout(() => {
      wroteQ.current = q;
      setParams({ q: q.trim() || null });
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const [side, setSide] = useState<Side>(readSide);
  useEffect(() => {
    try {
      sessionStorage.setItem(SIDE_KEY, JSON.stringify(side));
    } catch {
      /* not remembered, still works */
    }
  }, [side]);
  const { subjects, maxPrice, inStockOnly } = side;
  const setSubjects = (f: (cur: string[]) => string[]) => setSide((s) => ({ ...s, subjects: f(s.subjects) }));
  // null = no price limit; the slider's top is the dearest book, so module sets aren't hidden.
  const setMaxPrice = (v: number | null) => setSide((s) => ({ ...s, maxPrice: v }));
  const setInStockOnly = (v: boolean) => setSide((s) => ({ ...s, inStockOnly: v }));
  const [showFilters, setShowFilters] = useState(false);
  // Set when a guide button picks a filter: scroll to the list once it has redrawn.
  const [jumpToList, setJumpToList] = useState(false);
  useEffect(() => {
    if (!jumpToList) return;
    setJumpToList(false);
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById('book-list')?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
  }, [jumpToList]);

  const priceTop = useMemo(() => Math.max(500, Math.ceil(Math.max(0, ...books.map((b) => Number(b.price))) / 100) * 100), [books]);

  const list = useMemo(() => {
    let l = books.filter((b) => {
      if (chip !== 'All' && !bookFilterKey(b).includes(chip)) return false;
      // With every subject ticked, keep books such as solved papers whose subject isn't in the list.
      if (subjects.length < SUBJECTS.length && !subjects.includes(b.subject)) return false;
      if (maxPrice !== null && Number(b.price) > maxPrice) return false;
      if (inStockOnly && b.inStock === false) return false;
      if (q) {
        const hay = `${b.title} ${b.series || ''} ${b.subject} ${b.category} ${b.usefulFor || ''}`.toLowerCase();
        if (!hay.includes(q.toLowerCase())) return false;
      }
      return true;
    });
    if (sort === 'low') l = [...l].sort((a, b) => Number(a.price) - Number(b.price));
    if (sort === 'high') l = [...l].sort((a, b) => Number(b.price) - Number(a.price));
    if (sort === 'popular') l = [...l].sort((a, b) => Number(!!b.is_bestseller) - Number(!!a.is_bestseller));
    return l;
  }, [books, chip, subjects, maxPrice, inStockOnly, q, sort]);
  const shelves = useMemo(() => (sort === 'series' ? groupBySeries(list) : []), [list, sort]);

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
          min={100}
          max={priceTop}
          step={50}
          value={maxPrice ?? priceTop}
          onChange={(e) => setMaxPrice(Number(e.target.value) >= priceTop ? null : Number(e.target.value))}
          className="w-full accent-teal"
          aria-label="Maximum price"
        />
        <p className="text-[12px] text-slate">{maxPrice === null ? 'Any price' : `Up to ${inr(maxPrice)}`}</p>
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
          {!loading && !error && chip === 'All' && !q && (
            <ModulesGuide
              books={books}
              onPick={(c) => {
                setChip(c);
                setJumpToList(true);
              }}
            />
          )}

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


          <div id="book-list" className="flex scroll-mt-24 flex-wrap items-center justify-between gap-3">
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
          ) : list.length && sort === 'series' ? (
            <div className="space-y-10">
              {shelves.map((s) => (
                <section key={s.name} aria-labelledby={`shelf-${s.name.replace(/\W+/g, '-')}`}>
                  <div className="border-b border-line pb-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <h2 id={`shelf-${s.name.replace(/\W+/g, '-')}`} className="font-display text-[20px] font-bold leading-tight md:text-[22px]">
                        {s.name}
                      </h2>
                      {s.span && <p className="text-[13px] text-slate">{s.span}</p>}
                    </div>
                    <ModuleMap series={s.name} segments={s.segments} className="mt-3 max-w-[560px]" />
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-4">
                    {s.books.map((b) => (
                      <BookCard key={b.id} book={b} />
                    ))}
                  </div>
                </section>
              ))}
            </div>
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
                  wroteQ.current = '';
                  setQ('');
                  setParams({ filter: null, q: null });
                  setSide(SIDE_DEFAULT);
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
