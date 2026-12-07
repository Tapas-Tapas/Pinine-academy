'use client';

import Link from 'next/link';
import { LoadError, Spinner } from '@/components/pa/Section';
import { Podium, PublicWeek, STREAMS, shortDate, sundayLabel } from '@/components/pa/toppers';
import { useWeeklyToppers } from '@/lib/data';
import { cn } from '@/lib/utils';

export default function ToppersPage() {
  const { latest, previous, loading, error, reload } = useWeeklyToppers();

  return (
    <div className="container max-w-[1040px] pb-24 pt-8 md:pb-20 md:pt-12">
      <h1 className="font-display text-[30px] font-bold leading-tight md:text-[40px]">Sunday test toppers</h1>
      {latest ? (
        <p className="mt-1.5 text-[15px] text-slate">
          Top 3 in JEE and NEET from the test on <span className="font-semibold text-ink">{sundayLabel(latest.test_date)}</span>.
        </p>
      ) : (
        <p className="mt-1.5 text-[15px] text-slate">The top 3 in JEE and NEET from every Sunday test.</p>
      )}

      {loading ? (
        <div className="grid place-items-center py-20">
          <Spinner />
        </div>
      ) : error ? (
        <div className="mt-8">
          <LoadError error={error} what="toppers" onRetry={reload} />
        </div>
      ) : latest ? (
        <>
          <div className="mt-8 grid gap-5 md:grid-cols-2">
            {STREAMS.map((s) => (
              <Podium key={s.key} stream={s} toppers={latest[s.key]} />
            ))}
          </div>
          {previous.length > 0 && (
            <section aria-labelledby="earlier" className="mt-14">
              <h2 id="earlier" className="font-display text-[22px] font-bold">
                Earlier Sundays
              </h2>
              <ul className="pa-card mt-4 divide-y divide-line">
                {previous.map((w) => (
                  <EarlierWeek key={w.test_date} w={w} />
                ))}
              </ul>
            </section>
          )}
          <p className="mt-10 text-[14px] text-slate">
            Want to see your name here?{' '}
            <Link href="/examinations" className="font-semibold text-teal underline-offset-2 hover:underline">
              Register for this Sunday&apos;s test
            </Link>
            .
          </p>
        </>
      ) : (
        <div className="pa-card mt-10 px-6 py-14 text-center">
          <p className="font-display text-lg font-semibold">The first toppers will appear after Sunday</p>
          <p className="mx-auto mt-1 max-w-[44ch] text-sm text-slate">Each week, the top 3 in JEE and NEET from the Sunday test are shown here.</p>
          <Link href="/examinations" className="btn btn-ink mt-5">
            See this week&apos;s test
          </Link>
        </div>
      )}
    </div>
  );
}

function EarlierWeek({ w }: { w: PublicWeek }) {
  return (
    <li className="grid gap-2 p-4 sm:grid-cols-[96px_minmax(0,1fr)_minmax(0,1fr)] sm:items-baseline sm:gap-5 sm:px-5">
      <p className="font-display text-[15px] font-semibold tabular-nums">{shortDate(w.test_date)}</p>
      {STREAMS.map((s) => (
        <div key={s.key} className="flex min-w-0 items-baseline gap-2.5">
          <span className={cn('w-11 shrink-0 rounded-md px-1.5 py-0.5 text-center text-[11px] font-bold', s.soft)}>{s.label}</span>
          {w[s.key].length ? (
            <ol className="min-w-0 text-[14px]">
              {w[s.key].map((t, i) => (
                <li key={t.place} className="inline">
                  <span className={cn(t.place === 1 && 'font-semibold')}>{t.name}</span>
                  {i < w[s.key].length - 1 && ', '}
                </li>
              ))}
            </ol>
          ) : (
            <span className="text-[14px] text-slate">No toppers</span>
          )}
        </div>
      ))}
    </li>
  );
}
