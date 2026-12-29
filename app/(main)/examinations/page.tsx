'use client';

import { CSSProperties, Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowRight, Search } from 'lucide-react';
import { ExamMetaLine, useExamAction } from '@/components/pa/exam';
import { CardTitle, H5_WRAP, PageBand } from '@/components/pa/h5';
import { NEEDS_ACCESS, NeedsAccess } from '@/components/pa/access';
import { LoadError, Spinner } from '@/components/pa/Section';
import { useExams, usePYQs, usePractice } from '@/lib/data';
import { Exam, examMeta, examWhen } from '@/lib/pinene';
import { useAuth } from '@/lib/AuthContext';
import { cn } from '@/lib/utils';

const LIVE_STEPS = ['Register before the test begins.', 'Attempt the test once within the scheduled time window.', 'View your rank once the results are officially published'];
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

  const tabs: [Tab, string, number][] = [
    ['live', 'Live & upcoming', live.length],
    ['pyq', 'PYQ papers', pyqs.length],
    ['practice', 'Practice', practice.length],
  ];

  return (
    <div className="bg-[#FCFCFF] pb-12 font-tight text-h5-text">
      <PageBand
        title="Mock Tests and PYQ Papers"
        intro="Live tests on a fixed date, previous-year papers and short practice tests. Same timer and question palette as the real exam."
      />

      <div className={cn(H5_WRAP, 'flex flex-col gap-[18px] pt-5 md:gap-[22px] md:pt-[30px]')}>
        <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="grid grid-cols-[1.45fr_1fr_1fr] gap-1 rounded-2xl border border-[#C6D4F4] bg-white p-1 lg:inline-grid lg:grid-cols-[repeat(3,auto)]" role="group" aria-label="Test type">
            {tabs.map(([k, name, n]) => (
              <button
                key={k}
                type="button"
                aria-pressed={tab === k}
                onClick={() => setTab(k)}
                className={cn(
                  'flex min-h-[54px] flex-col items-center justify-center rounded-xl px-1.5 text-center font-tight text-[15px] font-semibold leading-tight transition-colors sm:flex-row sm:gap-1.5 sm:px-4 md:text-[17px] lg:px-6',
                  tab === k ? 'bg-h5-navy text-white' : 'text-h5-text hover:bg-[#E6EFFF]'
                )}
              >
                <span className="whitespace-nowrap">{name}</span> <span className={cn('num text-[14px] md:text-[15px]', tab === k ? 'text-white/75' : 'text-[#5D688F]')}>({n})</span>
              </button>
            ))}
          </div>
          <label className="relative block w-full lg:w-[380px]">
            <span className="sr-only">Search tests or papers</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#3B4675]" aria-hidden />
            <input type="search" className="h5-input pl-11" placeholder="Search tests or papers" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-[18px] md:gap-[22px] xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="flex flex-col gap-4">
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 pt-0.5 [mask-image:linear-gradient(to_right,#000_calc(100%-40px),transparent)] [scrollbar-width:none] md:mx-0 md:px-0 lg:[mask-image:none]" role="group" aria-label="Exam">
              {TYPES.map((t) => (
                <button key={t} type="button" data-on={type === t} aria-pressed={type === t} onClick={() => setType(t)} className="h5-tab min-h-11 px-3.5 text-[15px] last:mr-8 lg:last:mr-0">
                  {t}
                </button>
              ))}
            </div>
            {busy ? (
              <div className="grid place-items-center py-16">
                <Spinner />
              </div>
            ) : failed ? (
              <LoadError error={failed} what="the tests" onRetry={retry} />
            ) : list.length ? (
              <div className="h5-box divide-y divide-h5-edge overflow-hidden">
                {list.map((e) => (
                  <ExamRow key={e.id} exam={e} onAction={() => action.go(e)} label={action.label(e)} />
                ))}
              </div>
            ) : (
              <div className="h5-card text-center">
                <h3 className="font-head text-[20px] font-bold [font-stretch:90%]">
                  {type === 'All' && !q ? (tab === 'live' ? 'No live tests are scheduled right now' : 'No papers here yet') : 'No tests match these filters'}
                </h3>
                <p className="mt-1 text-[#3B4675]">
                  {type === 'All' && !q ? (
                    'Pick another tab, or check the notice board for new dates.'
                  ) : (
                    <button type="button" className="h5-link" onClick={() => { setType('All'); setQ(''); }}>
                      Show all tests
                    </button>
                  )}
                </p>
              </div>
            )}
          </div>

          <aside className="flex flex-col gap-[18px] md:gap-[22px] xl:sticky xl:top-[104px]">
            <div className="h5-card h5-navy">
              <CardTitle className="text-[#FFD21A]">How Live Tests Work</CardTitle>
              {/* Three steps in order, joined by a dashed path; they step in once when the page opens. */}
              <ol className="mt-4 flex flex-col">
                {LIVE_STEPS.map((t, i) => (
                  <li key={t} className="pa-step relative flex gap-3.5 pb-[18px] last:pb-0" style={{ '--i': i } as CSSProperties}>
                    {i < LIVE_STEPS.length - 1 && <span aria-hidden className="absolute bottom-0 left-[16px] top-[38px] border-l-2 border-dashed border-[#FFD21A]/50" />}
                    <span aria-hidden className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full bg-[#FFD21A] font-head text-[17px] font-bold text-h5-navy shadow-[0_0_0_4px_rgba(255,210,26,.2)]">
                      {i + 1}
                    </span>
                    <span className="pt-[5px] text-[16px] font-medium leading-[1.4] text-white md:text-[16.5px]">{t}</span>
                  </li>
                ))}
              </ol>
            </div>
            <div className="h5-card">
              <CardTitle>Past papers</CardTitle>
              <p className="mt-3 text-[#3B4675]">After a live test closes, its paper stays here for practice. Practice attempts show marks, not a rank.</p>
              <Link href={isAuthenticated ? '/dashboard/results' : '/sign-in'} className="h5-link mt-2">
                {isAuthenticated ? 'See my past results' : 'Sign in to see your results'} <ArrowRight className="h-[18px] w-[18px]" aria-hidden />
              </Link>
            </div>
          </aside>
        </div>
      </div>
      {action.dialog}
    </div>
  );
}

/** The coloured block on the left of a test row: short exam name on the exam's colour. */
const TYPE_LOOK: Record<string, [string, string]> = {
  'JEE Main': ['JEE Main', 'linear-gradient(120deg,#0A1F7A,#0B3FB0)'],
  'JEE Advanced': ['JEE Adv.', 'linear-gradient(120deg,#4A1D9E,#6A36C4)'],
  NEET: ['NEET', 'linear-gradient(120deg,#06702F,#0C8A44)'],
};
const typeLook = (t: string): [string, string] => TYPE_LOOK[t] ?? [t, 'linear-gradient(120deg,#C24600,#D95A00)'];

function ExamRow({ exam, onAction, label }: { exam: Exam; onAction: () => void; label: string }) {
  const m = examMeta(exam);
  const [short, bg] = typeLook(m.type);
  const live = exam.current_status === 'ONGOING';
  const done = label === 'Ended' || label === 'Registration closed';
  const status =
    exam.kind === 'PYQ'
      ? { k: 'g', t: 'PYQ paper' }
      : exam.kind === 'PRACTICE'
        ? { k: 'b', t: 'Practice' }
        : live
          ? { k: 'r', t: 'Live now' }
          : exam.current_status === 'COMPLETED'
            ? { k: '', t: 'Ended' }
            : { k: 'v', t: 'Upcoming' };
  return (
    <article className="grid grid-cols-[64px_minmax(0,1fr)] items-start gap-x-3.5 gap-y-3 p-4 transition-colors hover:bg-[#F7F9FE] md:grid-cols-[92px_minmax(0,1fr)_auto] md:items-center md:gap-x-5 md:px-[22px] md:py-5">
      <div className="rounded-xl px-1 py-3 text-center font-head text-[14.5px] font-bold leading-[1.1] text-white [font-stretch:80%] md:py-4 md:[font-stretch:85%] md:text-[19px]" style={{ background: bg }}>
        {short}
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="h5-k" data-k={status.k}>
            {status.t}
          </span>
          <span className="text-[15px] font-semibold text-[#3B4675]">{exam.kind === 'PYQ' ? 'Start any time' : examWhen(exam)}</span>
        </div>
        <h2 className="mt-1.5 font-head text-[19px] font-bold leading-[1.25] [font-stretch:90%] md:text-[20px]">
          <Link href={`/examinations/${exam.id}`} className="hover:text-h5-blue">
            {exam.title}
          </Link>
        </h2>
        <p className="mt-[3px] font-medium text-[#3B4675]">
          <ExamMetaLine exam={exam} />
        </p>
      </div>
      <div className="col-start-2 md:col-start-auto">
        {label === NEEDS_ACCESS ? (
          <NeedsAccess className="min-h-11 w-full md:min-h-12 md:min-w-[158px]" />
        ) : (
          <button
            type="button"
            onClick={onAction}
            disabled={done}
            aria-label={`${label}: ${exam.title}`}
            className={cn(
              'h5-btn min-h-11 w-full md:min-h-12 md:min-w-[158px]',
              done ? 'pointer-events-none bg-[#E1E5F1] text-[#4B567F] shadow-none' : live || exam.kind ? 'h5-btn-green' : 'h5-btn-violet'
            )}
          >
            {label} {!done && <ArrowRight className="h-[18px] w-[18px]" strokeWidth={2.6} aria-hidden />}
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
