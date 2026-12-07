'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Minus, Plus } from 'lucide-react';
import { LoadError, Spinner } from '@/components/pa/Section';
import { useExams, useNotices } from '@/lib/data';
import { Notice, dayMonth, fmtTime, noticeType, whatsappLink } from '@/lib/pinene';
import { cn } from '@/lib/utils';

const FILTERS = ['All notices', 'Exams', 'Results', 'Books', 'General'];

export default function NoticesPage() {
  const { items: notices, loading, error, reload } = useNotices();
  const { items: exams } = useExams();
  const [filter, setFilter] = useState('All notices');
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    const hash = typeof window !== 'undefined' ? window.location.hash : '';
    const m = hash.match(/^#n(\d+)$/);
    if (m) setOpen(Number(m[1]));
    else if (notices[0]) setOpen((cur) => cur ?? notices[0].id);
  }, [notices]);

  const live = exams.find((e) => e.current_status === 'ONGOING');
  const list = notices.filter((n) => filter === 'All notices' || noticeType(n.category).filter === filter);

  return (
    <div className="container max-w-[780px] pb-24 pt-8 md:pb-20 md:pt-12">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-[30px] font-bold leading-tight md:text-[40px]">Notice board</h1>
          <p className="mt-1.5 hidden text-[15px] text-slate sm:block">Exam schedules, results and announcements from Pinene Academy.</p>
        </div>
        <a href={whatsappLink('Please add me to Pinene Academy WhatsApp alerts.')} target="_blank" rel="noreferrer" className="btn btn-ghost shrink-0 max-sm:btn-sm">
          <span className="max-sm:hidden">Get alerts on WhatsApp</span>
          <span className="sm:hidden">WhatsApp alerts</span>
        </a>
      </div>

      {live && (
        <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-live/20 bg-live-soft p-4 sm:flex-row sm:items-center">
          <span className="tag self-start bg-live text-white sm:self-auto">Important</span>
          <p className="flex-1 text-sm">
            <b>{live.title} is live now.</b> The window closes today at {fmtTime(new Date(live.end_datetime))}. Late submissions are not accepted.
          </p>
          <Link href={`/test/${live.id}`} className="btn btn-danger self-start sm:self-auto">
            Start test
          </Link>
        </div>
      )}

      <div className="-mx-5 mt-6 flex gap-2 overflow-x-auto px-5 sm:mx-0 sm:px-0">
        {FILTERS.map((f) => (
          <button key={f} data-active={filter === f} onClick={() => setFilter(f)} className="chip shrink-0">
            {f}
          </button>
        ))}
      </div>

      <div className="mt-5 space-y-3">
        {loading ? (
          <div className="grid place-items-center py-16">
            <Spinner />
          </div>
        ) : error ? (
          <LoadError error={error} what="the notices" onRetry={reload} />
        ) : list.length ? (
          <ul className="pa-card divide-y divide-line overflow-hidden">
            {list.map((n) => (
              <NoticeItem key={n.id} n={n} open={open === n.id} onToggle={() => setOpen(open === n.id ? null : n.id)} />
            ))}
          </ul>
        ) : (
          <div className="pa-card p-10 text-center text-sm text-slate">No notices in this category yet.</div>
        )}
      </div>
    </div>
  );
}

function NoticeItem({ n, open, onToggle }: { n: Notice; open: boolean; onToggle: () => void }) {
  const { day, month } = dayMonth(n.publish_date);
  const t = noticeType(n.category);
  const isResult = t.label === 'Result';
  return (
    <li id={`n${n.id}`} className={cn(open && 'bg-paper/60')}>
      <button onClick={onToggle} aria-expanded={open} className="flex w-full items-start gap-4 px-5 py-4 text-left">
        <span className="w-9 shrink-0 text-center leading-none">
          <span className="block font-display text-[19px] font-semibold">{day}</span>
          <span className="text-[10px] font-semibold text-slate">{month}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold">{n.title}</span>
          <span className="block text-[13px] text-slate">{n.short_description}</span>
        </span>
        <span className={cn('tag mt-0.5 max-sm:hidden', t.cls)}>{t.label}</span>
        {open ? <Minus className="mt-1 h-4 w-4 shrink-0 text-slate" /> : <Plus className="mt-1 h-4 w-4 shrink-0 text-slate" />}
      </button>
      {open && (
        <div className="pb-5 pl-[76px] pr-5">
          <p className="max-w-[60ch] whitespace-pre-line text-[14px] leading-relaxed text-slate">{n.content}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {isResult && (
              <Link href="/dashboard/results" className="btn btn-teal btn-sm">
                View my result
              </Link>
            )}
            {t.label === 'Exam' && (
              <Link href="/examinations" className="btn btn-teal btn-sm">
                See the test
              </Link>
            )}
            {t.label === 'Books' && (
              <Link href="/books" className="btn btn-teal btn-sm">
                Browse books
              </Link>
            )}
            <Link href={`/notices/${n.id}`} className="btn btn-ghost btn-sm">
              Open notice
            </Link>
          </div>
        </div>
      )}
    </li>
  );
}
