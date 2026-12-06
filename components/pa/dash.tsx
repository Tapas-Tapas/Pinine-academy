'use client';

import Link from 'next/link';
import { cn } from '@/lib/utils';
import type { MyAttempt } from '@/lib/data';

export function DashHeader({ title, sub, children }: { title: string; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4 px-4 pt-6 sm:flex-row sm:items-start sm:justify-between md:px-8 md:pt-8">
      <div>
        <h1 className="font-display text-[26px] font-bold leading-tight md:text-[30px]">{title}</h1>
        {sub && <p className="mt-1 text-[14px] text-slate">{sub}</p>}
      </div>
      {children && <div className="flex items-center gap-2">{children}</div>}
    </div>
  );
}

export function Panel({ title, action, children, className }: { title?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn('pa-card p-5', className)}>
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-3">
          {title && <h2 className="font-display text-[18px] font-semibold">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function StatTile({ label, value, sub, subTone }: { label: string; value: React.ReactNode; sub?: string; subTone?: 'teal' | 'mustard' | 'slate' }) {
  return (
    <div className="pa-card p-4">
      <p className="text-[13px] text-slate">{label}</p>
      <p className="num mt-1 font-display text-[26px] font-semibold leading-tight">{value}</p>
      {sub && <p className={cn('mt-0.5 text-[12px] font-semibold', subTone === 'mustard' ? 'text-mustard-dark' : subTone === 'slate' ? 'text-slate' : 'text-teal')}>{sub}</p>}
    </div>
  );
}

export function TrendBars({ values, labels }: { values: number[]; labels?: string[] }) {
  const max = Math.max(...values, 1);
  if (!values.length) return <p className="py-6 text-center text-sm text-slate">Your score trend appears after your first graded test.</p>;
  return (
    <div className="flex h-40 items-end gap-3 sm:gap-6" role="img" aria-label={`Score trend: ${values.join('%, ')}%`}>
      {values.map((v, i) => (
        <div key={i} className="flex flex-1 flex-col items-center gap-1.5">
          <span className="num text-[12px] font-semibold">{v}%</span>
          <span className={cn('w-full max-w-[60px] rounded-t-md', i === values.length - 1 ? 'bg-teal' : 'bg-teal-mid')} style={{ height: `${(v / max) * 100}px` }} />
          <span className="text-[11px] text-slate">{labels?.[i] || `MT ${i + 1}`}</span>
        </div>
      ))}
    </div>
  );
}

/** Score as a percentage of the maximum, or null if the result is not out yet. */
export const pct = (a: MyAttempt) => (a.result_ready && a.score != null && a.max_score ? Math.round((a.score / a.max_score) * 100) : null);

export function attemptStats(attempts: MyAttempt[]) {
  const ready = attempts.filter((a) => pct(a) != null);
  const avg = ready.length ? Math.round(ready.reduce((t, a) => t + (pct(a) || 0), 0) / ready.length) : null;
  const ranks = ready.map((a) => a.rank).filter((r): r is number => r != null);
  const best = ranks.length ? Math.min(...ranks) : null;
  const bestExam = best != null ? ready.find((a) => a.rank === best)?.exam_title : undefined;
  const chrono = [...ready].reverse().slice(-6);
  return {
    taken: attempts.filter((a) => a.status !== 'in_progress').length,
    avg,
    best,
    bestExam,
    trend: chrono.map((a) => pct(a) as number),
    trendLabels: chrono.map((a, i) => shortTitle(a.exam_title, i)),
  };
}

function shortTitle(t: string, i: number) {
  const m = t.match(/(\d+)\s*$/);
  return m ? `#${m[1]}` : `T${i + 1}`;
}

const STATUS_WORD: Record<MyAttempt['status'], string> = {
  in_progress: 'In progress',
  submitted: 'Checking',
  auto_submitted: 'Checking',
  graded: 'Waiting for results',
};

export function HistoryTable({ rows }: { rows: MyAttempt[] }) {
  if (!rows.length)
    return (
      <p className="py-6 text-center text-sm text-slate">
        No attempts yet.{' '}
        <Link href="/examinations" className="font-semibold text-teal">
          Take a mock test
        </Link>
      </p>
    );
  return (
    <div className="-mx-5 overflow-x-auto">
      <table className="w-full min-w-[520px] text-left text-sm">
        <thead className="text-[12px] text-slate">
          <tr className="border-b border-line">
            <th className="px-5 py-2.5 font-medium">Test</th>
            <th className="px-3 py-2.5 font-medium">Date</th>
            <th className="px-3 py-2.5 font-medium">Score</th>
            <th className="px-3 py-2.5 font-medium">Accuracy</th>
            <th className="px-3 py-2.5 font-medium">Rank</th>
            <th className="px-5" />
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((h) => (
            <tr key={h.attempt_id}>
              <td className="px-5 py-3 font-semibold">{h.exam_title}</td>
              <td className="px-3">{new Date(h.submitted_at || h.started_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</td>
              {h.result_ready ? (
                <>
                  <td className="num px-3">
                    {h.score} / {h.max_score}
                  </td>
                  <td className="num px-3">{h.accuracy != null ? `${Math.round(Number(h.accuracy))}%` : '—'}</td>
                  <td className="num px-3">{h.rank ?? '—'}</td>
                </>
              ) : (
                <td colSpan={3} className="px-3 text-slate">
                  {STATUS_WORD[h.status]}
                </td>
              )}
              <td className="px-5 text-right">
                {h.status === 'in_progress' ? (
                  <Link href={`/test/${h.exam_id}`} className="font-semibold text-teal">
                    Continue
                  </Link>
                ) : (
                  <Link href={`/results/${h.attempt_id}`} className="font-semibold text-teal">
                    {h.result_ready ? 'Analysis' : 'Status'}
                  </Link>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
