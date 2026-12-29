'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BellRing, ChevronDown } from 'lucide-react';
import { CardTitle, H5_WRAP, PageBand } from '@/components/pa/h5';
import { LoadError, Spinner } from '@/components/pa/Section';
import { useExams, useNotices } from '@/lib/data';
import { useAuth } from '@/lib/AuthContext';
import { Notice, dayMonth, fmtTime, noticeType, whatsappLink } from '@/lib/pinene';
import { cn } from '@/lib/utils';

const FILTERS = ['All notices', 'Exams', 'Results', 'Books', 'General'];

/** Label colour for each notice type: blue exams, green results, orange books, red important. */
const KIND: Record<string, string> = { Exam: 'b', Result: 'g', Books: 'o', Important: 'r' };

export default function NoticesPage() {
  const { items: notices, loading, error, reload } = useNotices();
  const { items: exams } = useExams();
  const { isAuthenticated } = useAuth();
  const [filter, setFilter] = useState('All notices');
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    const hash = typeof window !== 'undefined' ? window.location.hash : '';
    const m = hash.match(/^#n(\d+)$/);
    if (m) setOpen(Number(m[1]));
    else if (notices[0]) setOpen((cur) => cur ?? notices[0].id);
  }, [notices]);

  const live = exams.find((e) => e.current_status === 'ONGOING');
  const next = exams
    .filter((e) => e.current_status === 'UPCOMING')
    .sort((a, b) => +new Date(a.start_datetime) - +new Date(b.start_datetime))
    .slice(0, 3);
  const list = notices.filter((n) => filter === 'All notices' || noticeType(n.category).filter === filter);

  return (
    <div className="bg-[#FCFCFF] pb-24 font-tight text-h5-text md:pb-16">
      <PageBand title="Notice board" intro="Exam dates, results, book updates and class notices from Pinene Academy." />

      <div className={cn(H5_WRAP, 'flex flex-col gap-[18px] pt-5 md:gap-[22px] md:pt-[30px]')}>
        {live && (
          <div className="flex flex-wrap items-center gap-3.5 rounded-[14px] bg-h5-navy px-4 py-4 text-white md:px-[22px] md:py-[18px]">
            <BellRing className="h-7 w-7 shrink-0 text-[#FFD21A]" aria-hidden />
            <span className="min-w-[220px] flex-1">
              <strong className="text-[19px]">{live.title} is live now</strong>
              <br />
              <span className="font-medium text-white/85">The window closes today at {fmtTime(new Date(live.end_datetime))}. Late submissions are not accepted.</span>
            </span>
            <Link href={`/test/${live.id}`} className="h5-btn h5-btn-yellow">
              Start test <ArrowRight className="h-[18px] w-[18px]" strokeWidth={2.6} aria-hidden />
            </Link>
          </div>
        )}

        <div className="-mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1.5 pt-0.5 [scrollbar-width:none] md:mx-0 md:flex-wrap md:overflow-visible md:px-0" role="group" aria-label="Notice type">
          {FILTERS.map((f) => (
            <button key={f} type="button" data-on={filter === f} aria-pressed={filter === f} onClick={() => setFilter(f)} className="h5-tab h5-tab-lg">
              {f}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-[18px] md:gap-[22px] xl:grid-cols-[minmax(0,1fr)_380px]">
          {loading ? (
            <div className="grid place-items-center py-16">
              <Spinner />
            </div>
          ) : error ? (
            <LoadError error={error} what="the notices" onRetry={reload} />
          ) : list.length ? (
            <ul className="h5-card divide-y divide-[#DDE5F8] py-1 md:py-2">
              {list.map((n) => (
                <NoticeItem key={n.id} n={n} open={open === n.id} onToggle={() => setOpen(open === n.id ? null : n.id)} />
              ))}
            </ul>
          ) : (
            <div className="h5-card text-center">
              <CardTitle as="h3" className="text-[20px] md:text-[20px]">No notices here yet</CardTitle>
              <p className="mt-1 text-[#3B4675]">Pick another type to see more notices.</p>
            </div>
          )}

          <aside className="flex flex-col gap-[18px] md:gap-[22px]">
            <div className="h5-card flex flex-col items-start gap-3">
              <CardTitle>Get exam alerts</CardTitle>
              {isAuthenticated ? (
                <>
                  <p className="text-[#3B4675]">New dates and results show up in your dashboard. Want them on WhatsApp too?</p>
                  <a href={whatsappLink('Please add me to Pinene Academy WhatsApp alerts.')} target="_blank" rel="noreferrer" className="h5-btn h5-btn-green">
                    Get alerts on WhatsApp
                  </a>
                </>
              ) : (
                <>
                  <p className="text-[#3B4675]">With a free account you get new dates and results in your dashboard.</p>
                  <Link href="/sign-up" className="h5-btn">
                    Create free account
                  </Link>
                  <a href={whatsappLink('Please add me to Pinene Academy WhatsApp alerts.')} target="_blank" rel="noreferrer" className="h5-link">
                    Or get alerts on WhatsApp <ArrowRight className="h-[18px] w-[18px]" aria-hidden />
                  </a>
                </>
              )}
            </div>
            {next.length > 0 && (
              <div className="h5-card">
                <CardTitle>Next exams</CardTitle>
                <ul className="mt-3 divide-y divide-[#DDE5F8]">
                  {next.map((e) => {
                    const { day, month } = dayMonth(e.start_datetime);
                    return (
                      <li key={e.id} className="py-3.5 first:pt-0 last:pb-0">
                        <Link href={`/examinations/${e.id}`} className="flex items-center gap-3.5 hover:text-h5-blue">
                          <span className="h5-dt">
                            <b>{day}</b>
                            {month}
                          </span>
                          <span>
                            <strong>{e.title}</strong>
                            <br />
                            <span className="text-[15px] text-[#3B4675]">{fmtTime(new Date(e.start_datetime))}</span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}

function NoticeItem({ n, open, onToggle }: { n: Notice; open: boolean; onToggle: () => void }) {
  const { day, month } = dayMonth(n.publish_date);
  const t = noticeType(n.category);
  const cta =
    t.label === 'Result'
      ? { href: '/dashboard/results', text: 'View my result' }
      : t.label === 'Exam'
        ? { href: '/examinations', text: 'See the test' }
        : t.label === 'Books'
          ? { href: '/books', text: 'Browse books' }
          : null;
  return (
    <li id={`n${n.id}`} className="py-3.5">
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 text-left md:gap-4">
        <span className="h5-dt">
          <b>{day}</b>
          {month}
        </span>
        <span className="min-w-0 flex-1">
          <span className="h5-k" data-k={KIND[t.label] ?? ''}>
            {t.label}
          </span>
          <strong className="mt-[5px] block text-[17px] leading-[1.35] md:text-[18.5px]">{n.title}</strong>
          {n.short_description && <span className="block font-medium text-[#3B4675]">{n.short_description}</span>}
        </span>
        <ChevronDown className={cn('h-6 w-6 shrink-0 transition-transform motion-reduce:transition-none', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <div className="flex flex-col items-start gap-3.5 pb-1 pt-3 text-[17px] md:pl-[78px]">
          <p className="max-w-[64ch] whitespace-pre-line leading-relaxed">{n.content}</p>
          <div className="flex flex-wrap gap-3">
            {cta && (
              <Link href={cta.href} className="h5-btn min-h-[46px]">
                {cta.text} <ArrowRight className="h-[18px] w-[18px]" strokeWidth={2.6} aria-hidden />
              </Link>
            )}
            <Link href={`/notices/${n.id}`} className="h5-btn h5-btn-white min-h-[46px] border-[1.5px] border-[#8E9CC8] shadow-none">
              Open notice
            </Link>
          </div>
        </div>
      )}
    </li>
  );
}
