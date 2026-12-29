'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronRight } from 'lucide-react';
import { H5_WRAP, PageBand } from '@/components/pa/h5';
import { cn } from '@/lib/utils';
import type { MyAttempt } from '@/lib/data';

const TABS = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/dashboard/exams', label: 'My exams' },
  { href: '/dashboard/results', label: 'Results' },
  { href: '/dashboard/orders', label: 'My orders' },
  { href: '/dashboard/notices', label: 'Notices' },
  { href: '/dashboard/profile', label: 'Profile' },
];

/** The student area's tabs. They scroll sideways on phones. */
export function AccountTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="My account" className="-mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1.5 pt-0.5 [scrollbar-width:none] md:mx-0 md:flex-wrap md:overflow-visible md:p-0 [&::-webkit-scrollbar]:hidden">
      {TABS.map((t) => {
        const on = t.href === '/dashboard' ? pathname === t.href : pathname?.startsWith(t.href);
        return (
          <Link key={t.href} href={t.href} aria-current={on ? 'page' : undefined} data-on={on ? 'true' : undefined} className="h5-tab shrink-0">
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** The blue title band of a student page, with the account tabs under it. Page content follows inside DashBody. */
export function DashHeader({ title, sub, children }: { title: string; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <>
      <PageBand title={title} intro={sub}>
        {children && <div className="flex flex-wrap items-center gap-2.5">{children}</div>}
      </PageBand>
      <div className={cn(H5_WRAP, 'pt-5 md:pt-[30px]')}>
        <AccountTabs />
      </div>
    </>
  );
}

/** Width and spacing for everything under the band. */
export function DashBody({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn(H5_WRAP, 'flex flex-col gap-[18px] pb-2 pt-[18px] font-tight text-h5-text md:gap-[22px] md:pt-[22px]', className)}>{children}</div>;
}

export function Panel({ title, action, children, className }: { title?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn('h5-card', className)}>
      {(title || action) && (
        <div className="mb-3.5 flex items-center justify-between gap-3">
          {title && <h2 className="font-head text-[23px] font-bold leading-[1.2] text-h5-text md:text-[25px]">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** Each figure gets its own soft colour behind its icon, so a row of tiles is easy to tell apart. */
const TILE_TONE = {
  plain: 'bg-[#E7EBF7] text-[#2A3566]',
  teal: 'bg-[#CDF3D0] text-[#0A5A1B]',
  blue: 'bg-[#D5E5FF] text-[#0A3A9A]',
  mustard: 'bg-[#FFE7A6] text-[#6B4400]',
  rose: 'bg-[#E6D5FF] text-[#43129C]',
  red: 'bg-[#FFDADA] text-[#9E0808]',
};

export function StatTile({
  label,
  value,
  sub,
  subTone,
  tone = 'plain',
  icon: Icon,
}: {
  label: string;
  value: React.ReactNode;
  sub?: string;
  subTone?: 'teal' | 'mustard' | 'slate';
  tone?: keyof typeof TILE_TONE;
  icon?: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
}) {
  return (
    <div className="h5-card flex flex-col items-start gap-2.5 sm:flex-row sm:items-center sm:gap-4">
      {Icon && (
        <span className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-[14px] sm:h-[54px] sm:w-[54px]', TILE_TONE[tone])}>
          <Icon className="h-6 w-6" aria-hidden />
        </span>
      )}
      <span className="min-w-0">
        <b className="num block font-head text-[26px] font-bold leading-[1.1] text-h5-text sm:text-[30px]">{value}</b>
        <span className="text-[15px] font-semibold text-[#3B4675]">{label}</span>
        {sub && <span className={cn('block text-[13px] font-semibold', subTone === 'mustard' ? 'text-[#6B4400]' : subTone === 'slate' ? 'text-[#3B4675]' : 'text-h5-green')}>{sub}</span>}
      </span>
    </div>
  );
}

/** Marks in the last few tests as a line; the latest point is green. */
export function TrendBars({ values, labels }: { values: number[]; labels?: string[] }) {
  if (!values.length) return <p className="py-6 text-center text-[16px] text-[#3B4675]">Your marks chart appears after your first test result.</p>;
  const W = 540;
  const left = 40;
  const step = values.length > 1 ? (W - 2 * left) / (values.length - 1) : 0;
  const x = (i: number) => (values.length > 1 ? left + i * step : W / 2);
  const y = (v: number) => 170 - (Math.max(0, Math.min(100, v)) / 100) * 130;
  return (
    <svg viewBox={`0 0 ${W} 215`} role="img" aria-label={`Marks in the last ${values.length} tests: ${values.join('%, ')}%`} className="block h-auto max-h-[300px] w-full">
      {[50, 110, 170].map((g) => (
        <path key={g} d={`M20 ${g}h500`} stroke="#DDE5F8" />
      ))}
      <path d={values.map((v, i) => `${i ? 'L' : 'M'}${x(i)} ${y(v)}`).join(' ')} fill="none" stroke="#0B49D8" strokeWidth="4" strokeLinejoin="round" />
      {values.map((v, i) => {
        const last = i === values.length - 1;
        return (
          <g key={i}>
            <circle cx={x(i)} cy={y(v)} r={last ? 8 : 5} fill={last ? '#0A7016' : '#0B49D8'} />
            <text x={x(i)} y={y(v) - 15} textAnchor="middle" fontFamily="Inter Tight" fontSize="17" fontWeight="700" fill="#0B1B5A">
              {v}%
            </text>
            <text x={x(i)} y="204" textAnchor="middle" fontFamily="Inter Tight" fontSize="16" fill="#3B4675">
              {labels?.[i] || `Test ${i + 1}`}
            </text>
          </g>
        );
      })}
    </svg>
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
      <p className="py-6 text-center text-[16px] text-[#3B4675]">
        No tests taken yet.{' '}
        <Link href="/examinations" className="h5-link">
          Take a mock test
        </Link>
      </p>
    );
  const cell = 'block max-md:p-0 max-md:text-[15px] md:border-b md:border-[#DDE5F8] md:px-3 md:py-3.5';
  const tag = 'max-md:before:mr-1 max-md:before:font-medium max-md:before:text-[#3B4675] max-md:before:content-[attr(data-l)]';
  return (
    <table className="w-full text-left text-[16px]">
      <thead className="text-[14px] text-[#3B4675] max-md:hidden">
        <tr className="border-b-2 border-[#CBD9F6]">
          <th className="py-2.5 pr-3 font-semibold">Test</th>
          <th className="px-3 py-2.5 font-semibold">Date</th>
          <th className="px-3 py-2.5 font-semibold">Marks</th>
          <th className="px-3 py-2.5 font-semibold">Accuracy</th>
          <th className="px-3 py-2.5 font-semibold">Rank</th>
          <th />
        </tr>
      </thead>
      <tbody className="max-md:block">
        {rows.map((h) => (
          <tr
            key={h.attempt_id}
            className="max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-3 max-md:gap-y-1 max-md:border-b max-md:border-[#DDE5F8] max-md:py-3.5 max-md:last:border-0 md:table-row"
          >
            <td className={cn(cell, 'max-md:col-span-2 max-md:!text-[17px] md:table-cell md:pl-0')}>
              <strong>{h.exam_title}</strong>
            </td>
            <td className={cn(cell, 'md:table-cell')}>{new Date(h.submitted_at || h.started_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</td>
            {h.result_ready ? (
              <>
                <td data-l="Marks" className={cn(cell, tag, 'num md:table-cell md:before:hidden')}>
                  {h.score} / {h.max_score}
                </td>
                <td data-l="Accuracy" className={cn(cell, tag, 'num md:table-cell md:before:hidden')}>
                  {h.accuracy != null ? `${Math.round(Number(h.accuracy) * 10) / 10}%` : '—'}
                </td>
                <td data-l="Rank" className={cn(cell, tag, 'num md:table-cell md:before:hidden')}>
                  {h.rank ?? 'No rank'}
                </td>
              </>
            ) : (
              <td colSpan={3} className={cn(cell, 'text-[#3B4675] md:table-cell')}>
                {STATUS_WORD[h.status]}
              </td>
            )}
            <td className={cn(cell, 'max-md:col-span-2 md:table-cell md:pr-0 md:text-right')}>
              {h.status === 'in_progress' ? (
                <Link href={`/test/${h.exam_id}`} className="h5-link">
                  Continue
                </Link>
              ) : (
                <Link href={`/results/${h.attempt_id}`} className="h5-link" aria-label={`${h.result_ready ? 'See analysis of' : 'See status of'} ${h.exam_title}`}>
                  {h.result_ready ? 'Analysis' : 'Status'} <ChevronRight className="h-4 w-4" aria-hidden />
                </Link>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
