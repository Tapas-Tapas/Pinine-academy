'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Search } from 'lucide-react';
import { ExamBadge, ExamMetaLine, StatusLabel, TypeTag, useExamAction } from '@/components/pa/exam';
import { NEEDS_ACCESS, NeedsAccess } from '@/components/pa/access';
import { Kicker, LoadError, Spinner } from '@/components/pa/Section';
import { useExams, usePYQs, usePractice } from '@/lib/data';
import { Exam, examMeta, examWhen } from '@/lib/pinene';
import { useAuth } from '@/lib/AuthContext';
import { cn } from '@/lib/utils';

const TYPES = ['All', 'JEE Main', 'JEE Advanced', 'NEET', 'Class 9', 'Class 10', 'Class 11', 'Class 12'];
type Tab = 'live' | 'pyq' | 'practice';

function MockTests() {
  const params = useSearchParams();
  const { isAuthenticated } = useAuth();
  const { items: exams, loading, error, reload } = useExams();
  const { items: pyqs, loading: pyqLoading, error: pyqError, reload: pyqReload } = usePYQs();
  const { items: practice, loading: practiceLoading, error: practiceError, reload: practiceReload } = usePractice();
  const action = useExamAction();
  const [tab, setTab] = useState<Tab>('live');
  const [type, setType] = useState('All');
  const [q, setQ] = useState('');

  useEffect(() => {
    const t = params.get('type');
    if (t && TYPES.includes(t)) setType(t);
    const tb = params.get('tab');
    if (tb === 'pyq' || tb === 'practice') setTab(tb);
  }, [params]);

  const live = exams.filter((e) => e.current_status !== 'COMPLETED').sort((a, b) => {
    if (a.current_status !== b.current_status) return a.current_status === 'ONGOING' ? -1 : 1;
    return +new Date(a.start_datetime) - +new Date(b.start_datetime);
  });

  const list = useMemo(() => {
    const src = tab === 'pyq' ? pyqs : tab === 'practice' ? practice : live;
    return src.filter((e) => {
      if (type !== 'All' && examMeta(e.exam_type ? { ...e, kind: undefined } : e).type !== type) return false;
      if (q && !e.title.toLowerCase().includes(q.toLowerCase())) return false;
      return true;
    });
  }, [tab, pyqs, practice, live, type, q]);
  const busy = tab === 'live' ? loading : tab === 'pyq' ? pyqLoading : practiceLoading;
  const [failed, retry] = tab === 'live' ? [error, reload] : tab === 'pyq' ? [pyqError, pyqReload] : [practiceError, practiceReload];

  return (
    <>
      <section className="bg-ink text-white">
        <div className="container flex flex-col gap-6 py-10 md:flex-row md:items-end md:justify-between md:py-14">
          <div>
            <Kicker tone="onDark">Exam-pattern practice</Kicker>
            <h1 className="mt-3 font-display text-[32px] font-bold leading-tight text-white md:text-[42px]">Mock tests &amp; PYQ papers</h1>
            <p className="mt-2 max-w-[480px] text-[15px] leading-relaxed text-white/70">
              Live scheduled tests, previous-year papers and practice tests, all in the NTA computer-based format. Your attempts and
              results are on your dashboard.
            </p>
          </div>
          <label className="relative block w-full md:w-[280px]">
            <span className="sr-only">Search tests or papers</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate" />
            <input className="field pl-9" placeholder="Search tests or papers" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
      </section>

      <section className="container py-7 md:py-9">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="seg self-start" role="tablist">
            <button role="tab" aria-selected={tab === 'live'} data-active={tab === 'live'} onClick={() => setTab('live')}>
              Live &amp; upcoming <span className="text-slate-light">({live.length})</span>
            </button>
            <button role="tab" aria-selected={tab === 'pyq'} data-active={tab === 'pyq'} onClick={() => setTab('pyq')}>
              PYQ papers <span className="text-slate-light">({pyqs.length})</span>
            </button>
            <button role="tab" aria-selected={tab === 'practice'} data-active={tab === 'practice'} onClick={() => setTab('practice')}>
              Practice <span className="text-slate-light">({practice.length})</span>
            </button>
          </div>
          {(
            <div className="-mx-5 flex gap-2 overflow-x-auto px-5 lg:mx-0 lg:px-0">
              {TYPES.map((t) => (
                <button key={t} data-active={type === t} onClick={() => setType(t)} className="chip shrink-0">
                  {t}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="mt-5 space-y-3">
          {busy ? (
            <div className="grid place-items-center py-16">
              <Spinner />
            </div>
          ) : failed ? (
            <LoadError error={failed} what="the tests" onRetry={retry} />
          ) : list.length ? (
            list.map((e) => <ExamRow key={e.id} exam={e} onAction={() => action.go(e)} label={action.label(e)} />)
          ) : (
            <div className="pa-card p-10 text-center text-sm text-slate">
              {type === 'All' && !q ? (
                tab === 'live' ? 'No live tests are scheduled right now. Check the notice board for the next one.' : 'No papers here yet.'
              ) : (
                <>
                  No tests match these filters. Try{' '}
                  <button className="font-semibold text-teal" onClick={() => { setType('All'); setQ(''); }}>
                    showing all tests
                  </button>
                  .
                </>
              )}
            </div>
          )}
          {isAuthenticated && (
            <p className="pt-2 text-center text-[13px] text-slate">
              Your attempts and results are on your{' '}
              <Link href="/dashboard/results" className="font-semibold text-teal">
                dashboard
              </Link>
              .
            </p>
          )}
        </div>
      </section>
      {action.dialog}
    </>
  );
}

function ExamRow({ exam, onAction, label }: { exam: Exam; onAction: () => void; label: string }) {
  const m = examMeta(exam);
  const primary = label === 'Start test' || label === 'Attempt' || label.startsWith('Continue');
  return (
    <article className="pa-card flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:gap-5 sm:p-5">
      <div className="flex min-w-0 flex-1 items-start gap-4">
        <ExamBadge exam={exam} className="max-sm:hidden" />
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <TypeTag type={m.type} />
            <StatusLabel exam={exam} />
          </div>
          <h2 className="mt-1.5 font-display text-[17px] font-semibold leading-snug">
            <Link href={`/examinations/${exam.id}`} className="hover:text-teal">
              {exam.title}
            </Link>
          </h2>
          <p className="text-[13px] text-slate">
            <ExamMetaLine exam={exam} />
          </p>
        </div>
      </div>
      <div className="flex items-center justify-between gap-5 sm:justify-end">
        <span className="text-[13px] text-slate">{examWhen(exam)}</span>
        {label === NEEDS_ACCESS ? (
          <NeedsAccess className="min-w-[112px]" />
        ) : (
          <button
            onClick={onAction}
            disabled={label === 'Ended' || label === 'Registration closed'}
            className={cn('btn min-w-[112px]', primary ? 'btn-teal' : 'btn-soft')}
          >
            {label}
          </button>
        )}
      </div>
    </article>
  );
}

export default function ExaminationsPage() {
  return (
    <Suspense fallback={null}>
      <MockTests />
    </Suspense>
  );
}
