'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { BookCover } from '@/components/pa/BookCover';
import { H5_WRAP } from '@/components/pa/h5';
import { LoadError, Spinner } from '@/components/pa/Section';
import { useCart } from '@/lib/CartContext';
import { useBookSets, useBooks } from '@/lib/data';
import { bookHref, inr, type Book } from '@/lib/pinene';
import { RealCover, classShelf, kindOfBook, moduleOf, otherShelf, printedBook } from '@/components/pa/covers';
import { BookSet, CLASSES, SET_LOOK, SUBJECTS, SetKind, kindFor, setSubjects } from '@/lib/sets';
import { cn } from '@/lib/utils';

const ROMAN: Record<number, string> = { 9: 'IX', 10: 'X', 11: 'XI', 12: 'XII' };
const TWIN: Record<number, number> = { 9: 10, 10: 9, 11: 12, 12: 11 };
const SPINE_H = [80, 86, 76, 83, 78];

/** A drawn cover for one subject of a set, in the Pinene Academy print template. */
function SetCover({ subject, cls, className }: { subject: string; cls: number; className?: string }) {
  return (
    <BookCover
      book={{
        id: cls * 10 + SUBJECTS.indexOf(subject as (typeof SUBJECTS)[number]),
        title: subject,
        subject,
        image_url: '',
        classLevel: `Class ${cls}`,
        usefulFor: cls < 11 ? 'Foundation' : 'IIT-JEE NEET',
      }}
      className={cn('!w-full !rounded-[4px_8px_0_0] shadow-[inset_5px_0_0_rgba(0,0,0,.2),12px_0_16px_-10px_rgba(11,27,90,.6)]', className)}
    />
  );
}

const pickBtn =
  'rounded-lg border-2 border-h5-navy bg-white font-head font-bold leading-none text-h5-text transition-colors hover:bg-[#E6EFFF] aria-pressed:bg-h5-navy aria-pressed:text-white';

/** A row of printed covers: scrolls sideways on phones, wraps on bigger screens.
 *  A cover whose picture fails to load is left out, so no shelf shows an empty box. */
function CoverShelf({ shelf, label, title }: { shelf: Book[]; label: string; title?: string }) {
  const [broken, setBroken] = useState<Set<number>>(() => new Set());
  const shown = shelf.filter((b) => !broken.has(b.id));
  if (!shown.length) return null;
  const row = (
    <div role="group" aria-label={label} className="snap-x overflow-x-auto pb-1 [scrollbar-width:none] md:overflow-visible [&::-webkit-scrollbar]:hidden">
      <ul className="flex w-max min-w-full px-2 pt-4 md:w-auto md:flex-wrap md:gap-y-7 md:px-1">
        {shown.map((b) => {
          const k = kindOfBook(b);
          return (
            <li key={b.id} className="w-[134px] shrink-0 snap-start px-2 md:w-[160px] md:px-3 xl:w-[172px]">
              <Link
                href={bookHref(b)}
                aria-label={b.title}
                className="group block rounded-md focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-[#0A4DD0]"
              >
                <RealCover
                  book={b}
                  onError={() => setBroken((s) => new Set(s).add(b.id))}
                  className="rounded-[3px_8px_0_0] transition-[translate,box-shadow] duration-300 ease-out group-hover:-translate-y-2 group-hover:shadow-[0_24px_26px_-14px_rgba(7,16,61,.8)] group-focus-visible:-translate-y-2 motion-reduce:transition-none"
                />
                <span aria-hidden className="-mx-2 block h-3.5 bg-[#0A1652] md:-mx-3" />
                <span className="mt-2 block text-center leading-tight">
                  <span className="block font-semibold">{b.subject || b.title}</span>
                  <span className="block text-[15px] font-medium text-[#3B4675]">
                    {k ? SET_LOOK[k].short : moduleOf(b) ? `Module ${moduleOf(b)}` : '\u00a0'}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
  if (!title) return row;
  return (
    <div className="-mx-4 md:mx-0">
      <h3 className="px-4 font-head text-[25px] font-bold md:px-0">{title}</h3>
      {row}
    </div>
  );
}

function BookSetsPage() {
  const params = useSearchParams();
  const { items: sets, loading, error, reload } = useBookSets();
  const { items: books } = useBooks();
  const others = otherShelf(books);
  const { items, itemCount, subtotal, hasSet, addSet, removeFromCart } = useCart();
  const [cls, setCls] = useState(12);
  const [goal, setGoal] = useState<'jee' | 'neet'>('jee');
  const [turn, setTurn] = useState(0); // replays the covers' slide-in when the set changes
  const reviewRef = useRef<HTMLAnchorElement>(null);

  // /books?cls=11&goal=neet opens that set (book pages link here).
  useEffect(() => {
    const c = Number(params.get('cls'));
    if ((CLASSES as readonly number[]).includes(c)) setCls(c);
    const g = params.get('goal');
    if (g === 'jee' || g === 'neet') setGoal(g);
  }, [params]);

  const find = (kind: SetKind, c: number) => sets.find((s) => s.kind === kind && s.class_level === c);
  const kind = kindFor(cls, goal);
  const look = SET_LOOK[kind];
  const set = find(kind, cls);
  const added = !!set && hasSet(set.id);
  const twin = find(kind, TWIN[cls]);
  const many = `${itemCount} ${itemCount === 1 ? 'set' : 'sets'}`;
  const junior = cls < 11;

  const choose = (c: number, g = goal) => {
    setCls(c);
    setGoal(g);
    setTurn((t) => t + 1);
  };
  const jump = (c: number, g = goal) => {
    choose(c, g);
    document.getElementById('pick')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => document.getElementById(`cls-${c}`)?.focus({ preventScroll: true }), 60);
  };
  const order = (s: BookSet) => {
    addSet(s);
    setTimeout(() => reviewRef.current?.focus({ preventScroll: true }), 60);
  };

  // One row per kind of set, priced from its first class (both classes cost the same).
  const rows = (['foundation', 'jee', 'neet'] as SetKind[])
    .map((k) => ({ k, s: sets.find((x) => x.kind === k) }))
    .filter((r): r is { k: SetKind; s: BookSet } => !!r.s);

  return (
    <>
      {/* Pick a class and exam; see the set and its price. */}
      <section id="pick" className="scroll-mt-[100px] overflow-hidden bg-[linear-gradient(180deg,#EAF5FF_0,#CBE6FF_100%)]">
        <div className={H5_WRAP}>
          <div className="pt-5 md:pt-[52px] xl:pt-[60px]">
            <h1 className="font-head text-[26px] font-bold leading-[1.12] tracking-[0.035em] text-h5-text [word-spacing:0.06em] md:text-[40px] xl:text-[46px]">
              <span className="whitespace-nowrap">FOUNDATION (9–10)</span>
              <span aria-hidden className="mx-[0.32em] font-normal">|</span>
              IIT-JEE
              <span aria-hidden className="mx-[0.32em] font-normal">|</span>
              NEET
            </h1>
            <p className="mt-2 max-w-[640px] text-[16px] font-medium text-h5-text md:mt-2.5 md:text-[19px]">
              Tell us the class and the exam. We will show you the right set.
            </p>
          </div>

          <div className="mt-4 grid grid-cols-[minmax(0,1fr)] [grid-template-areas:'ask'_'stage'_'buy'] md:mt-6 md:grid-cols-2 md:gap-x-9 md:[grid-template-areas:'ask_buy'_'stage_stage'] xl:mt-[30px] xl:grid-cols-[384px_minmax(0,1fr)] xl:grid-rows-[auto_1fr] xl:gap-x-11 xl:[grid-template-areas:'ask_stage'_'buy_stage']">
            <div className="[grid-area:ask]">
              <fieldset>
                <legend className="mb-1.5 font-head text-[19px] font-bold [font-stretch:90%] md:mb-2 md:text-[21px]">Which class?</legend>
                <div className="grid grid-cols-4 gap-2">
                  {CLASSES.map((c) => (
                    <button
                      key={c}
                      id={`cls-${c}`}
                      type="button"
                      aria-pressed={cls === c}
                      aria-label={`Class ${c}`}
                      onClick={() => choose(c)}
                      className={cn(pickBtn, 'min-h-12 text-[23px] md:min-h-[62px] md:text-[27px]')}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset className="mt-3.5 md:mt-5">
                <legend className="mb-1.5 font-head text-[19px] font-bold [font-stretch:90%] md:mb-2 md:text-[21px]">Which exam?</legend>
                {junior ? (
                  <p className="flex min-h-12 items-center border-l-[5px] border-[#C24600] pl-3.5 text-[17px] font-medium">
                    Class 9 and 10 use one set for all exams: Foundation.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {(['jee', 'neet'] as const).map((g) => (
                      <button key={g} type="button" aria-pressed={goal === g} onClick={() => choose(cls, g)} className={cn(pickBtn, 'min-h-12 text-[20px] md:min-h-14 md:text-[21px]')}>
                        {SET_LOOK[g].short}
                      </button>
                    ))}
                  </div>
                )}
              </fieldset>
            </div>

            {/* The box of volumes and the covers inside it */}
            <div className="hidden flex-col justify-end [grid-area:stage] md:mt-7 md:flex xl:mt-0">
              <div
                role="img"
                aria-label={`${set?.name || look.short + ' Set'} for Class ${cls}: a box of ${set?.volumes ?? ''} volumes and its covers`}
                className="flex items-end gap-4 px-3.5 md:px-3 xl:pl-3.5 xl:pr-0"
              >
                <div aria-hidden className="relative z-[2] hidden h-[252px] shrink-0 basis-[176px] flex-col md:flex xl:h-[350px] xl:basis-[178px]">
                  <div className="flex flex-1 items-end gap-px bg-[#07103D] px-2.5 pt-3.5 [clip-path:polygon(0_0,100%_34px,100%_100%,0_100%)]">
                    {Array.from({ length: set?.volumes || 12 }, (_, i) => (
                      <i
                        key={i}
                        className="min-w-0 flex-1 rounded-t-sm shadow-[inset_2px_0_0_rgba(255,255,255,.22)]"
                        style={{ height: `${SPINE_H[(i * 3) % 5]}%`, background: look.tones[(i * 3 + (i >> 2)) % 4] }}
                      />
                    ))}
                  </div>
                  <div className="px-3.5 pb-3.5 pt-3 text-white" style={{ background: look.tone }}>
                    <strong className="block font-head text-[24px] font-bold leading-[1.1] [font-stretch:88%]">{look.short}</strong>
                    <span className="text-[16px] font-semibold">
                      Class {cls}
                      {set && `, ${set.volumes} volumes`}
                    </span>
                  </div>
                </div>
                <div key={turn} aria-hidden className="flex min-w-0 flex-1 items-end justify-center gap-[9px] md:justify-start md:gap-3.5">
                  {setSubjects(kind).map((sub, i) => {
                    const printed = printedBook(books, kind, cls, sub);
                    return (
                      <div
                        key={sub}
                        className="min-w-0 max-w-[76px] flex-1 basis-0 motion-safe:animate-set-in md:max-w-[176px] xl:max-w-[240px]"
                        style={{ animationDelay: `${i * 50}ms` }}
                      >
                        {printed ? <RealCover book={printed} className="rounded-[3px_8px_0_0]" /> : <SetCover subject={sub} cls={cls} />}
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="h-2 bg-[#0A1652] md:-mx-[200px] md:h-4 xl:ml-0 xl:mr-[-400px]" />
              <div className="hidden h-[26px] md:block" />
            </div>

            <div className="pb-7 pt-4 [grid-area:buy] md:p-0 xl:pb-[34px] xl:pt-6">
              {loading && !set ? (
                <Spinner />
              ) : error && !set ? (
                <LoadError error={error} what="the set prices" onRetry={reload} />
              ) : set ? (
                <>
                  <div role="status">
                    {/* Phones: one card with the set's covers fanned beside its name */}
                    <div className="flex items-center gap-3 rounded-[14px] border-2 border-h5-navy bg-white p-3 md:block md:rounded-none md:border-0 md:bg-transparent md:p-0">
                      <div key={turn} aria-hidden className="relative h-[104px] shrink-0 md:hidden" style={{ width: 62 + (setSubjects(kind).length - 1) * 11 }}>
                        {setSubjects(kind).map((sub, i, all) => {
                          const printed = printedBook(books, kind, cls, sub);
                          const tilt = (i - (all.length - 1) / 2) * 7;
                          return (
                            <div
                              key={sub}
                              className="absolute w-[62px] motion-safe:animate-set-in"
                              style={{ left: i * 11, top: 6 + Math.abs(tilt), rotate: `${tilt}deg`, animationDelay: `${i * 50}ms` }}
                            >
                              {printed ? <RealCover book={printed} className="rounded-[3px]" /> : <SetCover subject={sub} cls={cls} />}
                            </div>
                          );
                        })}
                      </div>
                      <div className="min-w-0">
                        <h2 className="font-head text-[20px] font-bold leading-[1.15] text-h5-text md:text-[31px] md:leading-[1.1]">
                          {set.name}, Class {cls}
                        </h2>
                        <p className="mt-1 text-[15px] font-medium leading-snug md:text-[17px] md:leading-normal">
                          {set.volumes} volumes: {set.subjects}
                        </p>
                      </div>
                    </div>
                    <div className="mt-3 flex items-baseline gap-3">
                      <b className="num font-head text-[42px] font-bold leading-none tracking-[-0.02em] [font-stretch:88%] md:text-[54px] xl:text-[60px]">
                        {inr(set.price)}
                      </b>
                      <span className="text-[17px] font-semibold">per student</span>
                    </div>
                  </div>
                  {added ? (
                    <>
                      <p role="status" className="mt-3.5 font-semibold text-[#07491A]">
                        In your order: {many}, {inr(subtotal)}
                      </p>
                      <Link ref={reviewRef} href="/checkout" className="h5-btn h5-btn-green mt-3 min-h-[60px] w-full text-[19px]">
                        Review order
                      </Link>
                    </>
                  ) : (
                    <button type="button" onClick={() => order(set)} className="h5-btn mt-3 min-h-14 w-full text-[19px] md:mt-4 md:min-h-[60px]">
                      Order Sets
                    </button>
                  )}
                  <div className="mt-1.5 flex flex-wrap gap-x-6 md:min-h-11">
                    {added && (
                      <button type="button" onClick={() => removeFromCart(set.id)} className="h5-link min-h-11 whitespace-normal text-left underline underline-offset-4">
                        Remove
                      </button>
                    )}
                    {added && twin && !hasSet(twin.id) && (
                      <button type="button" onClick={() => addSet(twin)} className="h5-link min-h-11 whitespace-normal text-left underline underline-offset-4">
                        Add Class {twin.class_level} too, {inr(twin.price)}
                      </button>
                    )}
                    {!added && items.length > 0 && (
                      <Link href="/checkout" className="h5-link min-h-11 whitespace-normal underline underline-offset-4">
                        Review order: {many}, {inr(subtotal)}
                      </Link>
                    )}
                  </div>
                  <p className="mt-1 text-[15px] font-medium text-[#3B4675] md:text-[16px]">Prices are per student for one class. Books are sold only as complete sets.</p>
                </>
              ) : (
                <p className="text-[17px] font-medium">This set is not on sale right now. Message us on WhatsApp to ask about it.</p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* How to order, and the payment policy */}
      <section className="bg-[#0A1652] text-white">
        <div className={cn(H5_WRAP, 'grid grid-cols-[minmax(0,1fr)] gap-10 pb-7 pt-[38px] md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] md:pb-14 md:pt-[52px] xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] xl:gap-[72px]')}>
          <div>
            <h2 className="font-head text-[29px] font-bold text-white md:text-[34px]">How to order</h2>
            <ol className="mt-5">
              {['Add your sets and send the order on WhatsApp.', 'We call you to confirm it.', 'You pay the advance by UPI.', 'We send the books to your address.'].map(
                (t, i, all) => (
                  <li key={t} className="relative grid grid-cols-[46px_1fr] items-start gap-3.5 pb-[22px] text-[18px] font-medium">
                    <span className="z-[1] grid h-[46px] w-[46px] place-items-center rounded-full border-2 border-h5-yellow bg-[#0A1652] font-head text-[20px] font-bold text-h5-yellow">
                      {i + 1}
                    </span>
                    {i < all.length - 1 && <span aria-hidden className="absolute bottom-0 left-[22px] top-[46px] w-0.5 bg-h5-yellow" />}
                    <span className="pt-2.5">{t}</span>
                  </li>
                ),
              )}
            </ol>
          </div>
          <div>
            <h2 className="font-head text-[29px] font-bold text-white md:text-[34px]">Payment Policy</h2>
            {[
              { name: 'Single or more sets', note: set ? `${look.short}: ${inr(set.price)} in advance` : '', parts: [100], text: 'Pay the full amount in advance.' },
              {
                name: 'Bulk set',
                note: set ? `${look.short}: ${inr(Number(set.price) * 0.75)} in advance, ${inr(Number(set.price) * 0.25)} on delivery` : '',
                parts: [75, 25],
                text: 'Pay 75% in advance and 25% when the books are delivered.',
              },
            ].map((w) => (
              <div key={w.name} className="mt-[22px]">
                <strong className="flex flex-col text-[20px] xl:flex-row xl:justify-between xl:gap-4">
                  {w.name}
                  <span className="self-start text-[16px] font-medium text-[#DCE6FF] xl:self-end xl:text-right">{w.note}</span>
                </strong>
                <div className="mt-2 flex h-[52px] overflow-hidden rounded-[5px] font-tight text-[17px] font-bold text-h5-text">
                  {w.parts.map((p, i) => (
                    <b key={p} className={cn('grid place-items-center whitespace-nowrap', i ? 'bg-white' : 'bg-h5-yellow')} style={{ width: `${p}%` }}>
                      {i ? `${p}%` : `${p}% advance`}
                    </b>
                  ))}
                </div>
                <p className="mt-2 font-medium text-[#DCE6FF]">{w.text}</p>
              </div>
            ))}
            <p className="mt-[22px] font-medium text-[#DCE6FF]">
              An order of 10 sets or more becomes a bulk order by itself. You pay the advance after we confirm your order. We send the books after that.
            </p>
          </div>
        </div>
      </section>

      {/* All sets and prices */}
      <section className={cn(H5_WRAP, 'pb-5 pt-10 md:pb-[60px] md:pt-14')}>
        <h2 className="font-head text-[29px] font-bold text-h5-text md:text-[36px]">All sets and prices</h2>
        <ul className="mt-[18px] border-t-[3px] border-[#0A1652]">
          {rows.map(({ k, s }) => {
            const cl = k === 'foundation' ? 'Class 9 or 10' : 'Class 11 or 12';
            return (
              <li
                key={k}
                className="grid grid-cols-[12px_minmax(0,1fr)_auto] items-center gap-x-3.5 gap-y-0.5 border-b-[1.5px] border-[#B9C6EA] py-4 text-[17px] font-medium md:grid-cols-[14px_1.1fr_1.1fr_auto_auto] md:gap-x-[18px] md:gap-y-1 md:py-[18px] xl:grid-cols-[14px_1.1fr_1fr_1.9fr_1fr_auto_auto] xl:gap-x-6"
              >
                <i aria-hidden className="h-full w-3 [grid-area:1/1/span_4/2] md:w-3.5 md:[grid-area:1/1/span_2/2] xl:h-11 xl:[grid-area:auto]" style={{ background: SET_LOOK[k].tone }} />
                <strong className="font-head text-[25px] font-bold leading-[1.1] [font-stretch:90%] [grid-area:1/2] xl:[grid-area:auto]">{s.name}</strong>
                <span className="hidden xl:block">{cl}</span>
                <span className="text-[16px] text-[#3B4675] [grid-area:3/2/4/4] md:[grid-area:2/2/3/4] xl:text-[17px] xl:text-h5-text xl:[grid-area:auto]">
                  {s.subjects}
                </span>
                <span className="hidden whitespace-nowrap xl:block">{s.volumes} volumes</span>
                <span className="[grid-area:2/2/3/4] md:[grid-area:1/3] xl:hidden">
                  {cl}, {s.volumes} volumes
                </span>
                <strong className="num text-right font-head text-[25px] font-bold [grid-area:1/3] md:[grid-area:1/4/span_2/5] xl:[grid-area:auto]">
                  {inr(s.price)}
                </strong>
                <button
                  type="button"
                  aria-label={`See the ${s.name}`}
                  onClick={() => jump(k === 'foundation' ? (junior ? cls : 9) : junior ? 11 : cls, k === 'foundation' ? goal : (k as 'jee' | 'neet'))}
                  className="h5-btn h5-btn-white mt-3 border-2 border-h5-navy shadow-none [grid-area:4/2/5/4] md:mt-0 md:[grid-area:1/5/span_2/6] xl:[grid-area:auto]"
                >
                  See this set
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Schools */}
      <section className="md:bg-h5-yellow">
        <div className={cn(H5_WRAP, 'pb-10 md:pb-0')}>
        <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-4 rounded-[14px] bg-[#FFF6D6] p-4 md:grid-cols-[minmax(0,1fr)_auto] md:gap-8 md:rounded-none md:bg-transparent md:px-0 md:py-9">
          <div>
            <h2 className="font-head text-[23px] font-bold text-h5-text md:text-[32px]">Schools and Coaching Centres</h2>
            <p className="mt-1.5 max-w-[760px] text-[16px] font-medium md:text-[18px]">
              Books are supplied per student, as per your enrolment. Online modular and chapter-wise tests cost ₹1,500 per student per year.
            </p>
          </div>
          <Link href="/contact" className="h5-btn w-full px-8 md:w-auto">
            Talk to us
          </Link>
        </div>
        </div>
      </section>

      {/* The covers in each set, class by class */}
      <section className={cn(H5_WRAP, 'pb-11 pt-10 md:pb-16 md:pt-14')}>
        <h2 className="font-head text-[29px] font-bold text-h5-text md:text-[36px]">Our books</h2>
        <p className="mt-1.5 text-[18px] font-medium">The covers in each set, class by class.</p>
        <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-9 md:mt-7 md:gap-12">
          {CLASSES.map((c) => {
            const shelf = classShelf(books, c);
            return (
              <div key={c} className="-mx-4 md:mx-0">
                <div className="flex items-center justify-between gap-4 px-4 md:px-0">
                  <h3 className="font-head text-[25px] font-bold">Class {c}</h3>
                  <button type="button" aria-label={`See the sets for Class ${c}`} onClick={() => jump(c)} className="h5-link min-h-11 underline underline-offset-4">
                    {c < 11 ? 'See Foundation Set' : 'See IIT-JEE and NEET'}
                  </button>
                </div>
                {shelf.length ? (
                  <CoverShelf shelf={shelf} label={`Class ${c} book covers`} />
                ) : (
                  <div tabIndex={0} role="group" aria-label={`Class ${c} book covers`} className="overflow-x-auto [scrollbar-width:none] md:overflow-visible">
                    <div className="w-[636px] md:w-auto md:max-w-[760px]">
                      <div className="grid grid-cols-4 gap-3.5 border-b-[14px] border-[#0A1652] px-4 pt-3.5 md:gap-[26px] md:px-[22px] xl:gap-4 xl:px-3.5">
                        {SUBJECTS.map((sub) => (
                          <SetCover key={sub} subject={sub} cls={c} />
                        ))}
                      </div>
                      <div aria-hidden className="grid grid-cols-4 gap-3.5 px-4 pt-2 text-center font-semibold md:gap-[26px] md:px-[22px] xl:gap-4 xl:px-3.5">
                        {SUBJECTS.map((sub) => (
                          <span key={sub}>{sub}</span>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          {others.length > 0 && <CoverShelf shelf={others} label="Other book covers" title="Other books" />}
        </div>
      </section>

      {/* FAQ */}
      <section className={cn(H5_WRAP, 'grid grid-cols-[minmax(0,1fr)] gap-x-[52px] gap-y-5 py-10 md:pb-16 md:pt-[54px] xl:grid-cols-[412px_minmax(0,1fr)]')}>
        <h2 className="font-head text-[29px] font-bold leading-[1.12] text-h5-text md:text-[34px]">Questions before you order</h2>
        <div>
          {[
            ['Can I buy one book?', 'No. Books are sold only as complete sets, so every subject for the class comes together.'],
            ['Can I order Class 11 and Class 12 together?', 'Yes. Add the set for each class. Each class has its own price.'],
            [
              'What do PCM and PCB mean?',
              'PCM is Physics, Chemistry and Mathematics, for IIT-JEE. PCB is Physics, Chemistry and Biology, for NEET. Both are taken from the full PCMB set.',
            ],
            ['When do I pay?', 'Only after we call and confirm your order. We send the UPI details on WhatsApp.'],
          ].map(([q, a]) => (
            <details key={q} className="group border-b-[1.5px] border-[#B9C6EA] first:border-t-[3px] first:border-t-[#0A1652]">
              <summary className="flex min-h-[62px] cursor-pointer list-none items-center justify-between gap-4 text-[18px] font-bold focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#0A4DD0] [&::-webkit-details-marker]:hidden">
                {q}
                <span aria-hidden className="font-tight text-[28px] font-semibold leading-none">
                  <span className="group-open:hidden">+</span>
                  <span className="hidden group-open:inline">−</span>
                </span>
              </summary>
              <p className="pb-5 text-[17px] md:pr-10">{a}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}

export default function BooksPage() {
  return (
    <Suspense fallback={null}>
      <BookSetsPage />
    </Suspense>
  );
}
