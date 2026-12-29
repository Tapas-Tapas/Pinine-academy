'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowRight, ChevronLeft, Trophy } from 'lucide-react';
import apiClient, { errorCode, errorMessage } from '@/lib/apiClient';
import { useAuth } from '@/lib/AuthContext';
import { MathText } from '@/components/pa/MathText';
import { H5_WRAP } from '@/components/pa/h5';
import { SiteHeader } from '@/components/pa/SiteHeader';
import { SiteFooter } from '@/components/pa/SiteFooter';
import { MobileTabBar } from '@/components/pa/MobileTabBar';
import { Spinner } from '@/components/pa/Section';
import { cn } from '@/lib/utils';

interface Result {
  exam_title: string;
  score: number;
  max_score: number;
  correct: number;
  wrong: number;
  unattempted: number;
  accuracy: string;
  rank: number | null;
  participants: number | null;
  percentile: string | null;
  weak_topics: { topic: string; percent: number; chapter_id: number | null }[];
  time_used_seconds: number;
  submitted_at: string;
  subjects: { subject: string; score: number; max_score: number; correct: number; wrong: number; unattempted: number }[];
}

interface ReviewItem {
  number: number;
  subject: string;
  topic: string;
  qtype: 'mcq' | 'numerical';
  text: string;
  image_url: string;
  options: { id: string; text: string }[];
  your_answer: string;
  correct_answer: string | null;
  is_correct: boolean;
  solution: string;
}

type Mark = 'c' | 'w' | 's';
const mark = (q: ReviewItem): Mark => (!q.your_answer ? 's' : q.is_correct ? 'c' : 'w');

function fmtUsed(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m`;
}

const CELL = { c: 'bg-[#0A7016] text-white', w: 'bg-[#C70A0A] text-white', s: 'bg-[#DDE3F3] text-h5-text' } as const;
const OUTLINE = 'h5-btn h5-btn-white border-[1.5px] border-[#8E9CC8] !shadow-none';

const ENDED: Record<string, string> = {
  tab_switch: 'Your test was submitted automatically because you left the exam screen after 2 warnings.',
  screenshot: 'Your test was submitted automatically because of screenshot attempts after 2 warnings.',
};

/** Why the test ended early, when the exam screen sent the student here after it did. */
function EndedNote({ className }: { className?: string }) {
  const [reason, setReason] = useState('');
  useEffect(() => setReason(new URLSearchParams(window.location.search).get('ended') || ''), []);
  if (!ENDED[reason]) return null;
  return (
    <p role="alert" className={cn('rounded-xl bg-[#FFDADA] px-4 py-3 text-left text-[16px] font-semibold text-[#9E0808]', className)}>
      {ENDED[reason]} Your saved answers were graded.
    </p>
  );
}

export default function ResultPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { isAuthenticated, isLoadingAuth } = useAuth();
  const [r, setR] = useState<Result | null>(null);
  const [review, setReview] = useState<ReviewItem[]>([]);
  const [waiting, setWaiting] = useState<'grading' | 'not_published' | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Mark | null>(null);
  const [open, setOpen] = useState<ReviewItem | null>(null);

  useEffect(() => {
    if (!isLoadingAuth && !isAuthenticated) router.replace(`/sign-in?next=/results/${id}`);
  }, [isLoadingAuth, isAuthenticated, id, router]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let alive = true;
    let timer: number | undefined;
    const load = async () => {
      try {
        const res = await apiClient.get(`/attempts/${id}/result`);
        if (!alive) return;
        setR(res.data);
        setWaiting(null);
        apiClient
          .get(`/attempts/${id}/review`)
          .then((x) => alive && setReview(x.data))
          .catch(() => {});
      } catch (err) {
        if (!alive) return;
        const code = errorCode(err);
        if (code === 'grading') {
          setWaiting('grading');
          timer = window.setTimeout(load, 5000); // grading runs in the background, about a minute
        } else if (code === 'not_published') setWaiting('not_published');
        else setError(errorMessage(err, 'We could not load this result.'));
      }
    };
    load();
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [id, isAuthenticated]);

  const page = (body: React.ReactNode) => (
    <div className="flex min-h-screen flex-col bg-[#FCFCFF] font-tight text-h5-text">
      <SiteHeader />
      <main id="main" className="flex-1">
        <div className={cn(H5_WRAP, 'flex flex-col gap-[18px] pb-2 pt-5 md:gap-[22px] md:pt-[30px] xl:pt-[54px]')}>
          <Link href="/dashboard/results" className="h5-link self-start">
            <ChevronLeft className="h-5 w-5" aria-hidden /> Back to my results
          </Link>
          {body}
        </div>
      </main>
      <SiteFooter />
      <MobileTabBar />
    </div>
  );

  if (error || waiting)
    return page(
      <section className="h5-card mx-auto w-full max-w-xl text-center md:!p-8">
        <EndedNote className="mb-6" />
        {waiting === 'grading' && (
          <>
            <Spinner />
            <h1 className="mt-4 font-head text-[29px] font-bold">Checking your answers</h1>
            <p className="mt-2 text-[17px] text-[#3B4675]">Your test is submitted. Your marks appear here in about a minute; this page updates itself.</p>
          </>
        )}
        {waiting === 'not_published' && (
          <>
            <h1 className="font-head text-[29px] font-bold">Your test is submitted</h1>
            <p className="mt-2 text-[17px] text-[#3B4675]">
              Results, ranks and the answer key come out together after the test window closes. We post a notice and email you when they are published.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link href="/notices" className="h5-btn h5-btn-green">
                Notice board
              </Link>
              <Link href="/dashboard" className={OUTLINE}>
                My dashboard
              </Link>
            </div>
          </>
        )}
        {error && (
          <>
            <h1 className="font-head text-[26px] font-bold">{error}</h1>
            <Link href="/dashboard/results" className="h5-btn h5-btn-green mt-5">
              My results
            </Link>
          </>
        )}
      </section>,
    );

  if (!r)
    return (
      <div className="grid min-h-screen place-items-center bg-[#FCFCFF]">
        <Spinner />
      </div>
    );

  const published = r.rank != null;
  const date = new Date(r.submitted_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
  const counts = { c: r.correct, w: r.wrong, s: r.unattempted };
  const shown = open || review.find((q) => mark(q) === 'w') || review[0] || null;
  const tiles: [string, string][] = [
    [published ? String(r.rank) : '—', published && r.participants ? `Rank of ${r.participants}` : 'Rank (live tests only)'],
    [r.percentile != null ? String(Number(r.percentile)) : '—', 'Percentile'],
    [`${Math.round(Number(r.accuracy) * 10) / 10}%`, 'Accuracy'],
    [fmtUsed(r.time_used_seconds), 'Time used'],
  ];

  return page(
    <>
      <section className="h5-card h5-navy flex flex-wrap items-center gap-6 md:gap-8 md:!p-[30px]">
        <span className="grid h-[86px] w-[86px] shrink-0 place-items-center rounded-full bg-white/10 text-[#FFD21A] max-md:hidden">
          <Trophy className="h-11 w-11" aria-hidden />
        </span>
        <div className="min-w-[240px] flex-1">
          <p className="font-semibold">
            {r.exam_title}, {date}
          </p>
          <h1 className="num mt-1.5 font-head text-[32px] font-bold leading-[1.15] text-[#FFD21A] md:text-[38px]">
            {r.score} / {r.max_score} marks
          </h1>
          <p className="mt-2 text-[17px] md:text-[18px]">
            {r.correct} correct, {r.wrong} wrong, {r.unattempted} skipped.{!published && ' Rank appears for live tests once results are published.'}
          </p>
        </div>
      </section>
      <EndedNote />

      <div className="grid grid-cols-2 gap-3 md:gap-3.5 xl:grid-cols-4 xl:gap-[22px]">
        {tiles.map(([v, l]) => (
          <div key={l} className="h5-card">
            <b className="num block font-head text-[26px] font-bold leading-[1.1] md:text-[30px]">{v}</b>
            <span className="text-[15px] font-semibold text-[#3B4675]">{l}</span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-[18px] md:gap-[22px] xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex flex-col gap-[18px] md:gap-[22px]">
          {r.subjects.length > 0 && (
            <section className="h5-card flex flex-col gap-5">
              <h2 className="font-head text-[23px] font-bold md:text-[25px]">Marks by subject</h2>
              {r.subjects.map((x) => {
                const total = x.correct + x.wrong + x.unattempted || 1;
                const words = `${x.correct} correct, ${x.wrong} wrong, ${x.unattempted} skipped`;
                return (
                  <div key={x.subject} className="flex flex-col gap-[7px]">
                    <div className="flex items-center justify-between gap-3">
                      <strong className="text-[18px]">{x.subject}</strong>
                      <strong className="num">
                        {x.score} / {x.max_score}
                      </strong>
                    </div>
                    <div className="flex h-3 overflow-hidden rounded-full bg-[#DDE3F3]" role="img" aria-label={words}>
                      <i style={{ width: `${(x.correct / total) * 100}%`, background: '#12913A' }} />
                      <i style={{ width: `${(x.wrong / total) * 100}%`, background: '#D90A0A' }} />
                    </div>
                    <span className="text-[15px] text-[#3B4675]">{words}</span>
                  </div>
                );
              })}
            </section>
          )}

          <section className="h5-card">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3.5">
              <h2 className="font-head text-[23px] font-bold md:text-[25px]">Question by question</h2>
              <div className="flex flex-wrap gap-2.5 text-[15px] font-medium">
                {(
                  [
                    ['c', 'Correct'],
                    ['w', 'Wrong'],
                    ['s', 'Skipped'],
                  ] as const
                ).map(([k, l]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setFilter(filter === k ? null : k)}
                    aria-pressed={filter === k}
                    className={cn('flex min-h-11 items-center gap-[9px] rounded-lg px-1.5', filter === k && 'bg-[#E9EFFD] font-bold')}
                  >
                    <i className={cn('num grid h-8 min-w-[34px] place-items-center rounded-lg text-[15px] font-bold not-italic', CELL[k])}>{counts[k]}</i>
                    {l}
                  </button>
                ))}
              </div>
            </div>
            {review.length ? (
              <>
                <ol className="grid grid-cols-[repeat(auto-fill,minmax(46px,1fr))] gap-[9px]">
                  {review.map((q) => {
                    const g = mark(q);
                    const cur = shown?.number === q.number;
                    return (
                      <li key={q.number}>
                        <button
                          type="button"
                          onClick={() => setOpen(q)}
                          aria-current={cur ? 'true' : undefined}
                          className={cn(
                            'num grid h-11 w-full place-items-center rounded-lg text-[15px] font-bold transition-opacity',
                            CELL[g],
                            filter && filter !== g && 'opacity-20',
                            cur && 'outline outline-[3px] outline-offset-2 outline-[#FFB400]',
                          )}
                          aria-label={`Question ${q.number}, ${g === 'c' ? 'correct' : g === 'w' ? 'wrong' : 'skipped'}. Show the solution`}
                        >
                          {q.number}
                        </button>
                      </li>
                    );
                  })}
                </ol>
                {shown && <Solution q={shown} />}
              </>
            ) : (
              <p className="text-[16px] text-[#3B4675]">The answer key opens when results are published.</p>
            )}
          </section>
        </div>

        <aside className="flex flex-col gap-[18px] md:gap-[22px]">
          <section className="h5-card flex flex-col gap-3">
            <h2 className="font-head text-[23px] font-bold md:text-[25px]">Revise these next</h2>
            {r.weak_topics.length ? (
              <ul className="divide-y divide-[#DDE5F8]">
                {r.weak_topics.map((t) => (
                  <li key={t.topic} className="flex flex-col gap-1.5 py-3.5 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-3">
                      <strong className="text-[17px]">{t.topic}</strong>
                      <strong className="num text-[#9A3E00]">{t.percent}%</strong>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-[#DDE3F3]">
                      <i className="block h-full" style={{ width: `${t.percent}%`, background: '#E06A00' }} />
                    </div>
                    <span className="text-[15px] text-[#3B4675]">Marks you scored in this topic</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[#3B4675]">No weak topics: you scored at least half the marks in every topic with 2 or more questions.</p>
            )}
          </section>
          <section className="h5-card flex flex-col gap-3 !border-[#F2CE62] !bg-[#FFF1C9]">
            <h2 className="font-head text-[23px] font-bold md:text-[25px]">Practise again</h2>
            <p>{r.weak_topics[0] ? `Take a short practice test on ${r.weak_topics[0].topic.toLowerCase()}.` : 'Take a short practice test to keep your speed up.'}</p>
            <Link href="/examinations?tab=practice" className="h5-btn">
              Start practice test <ArrowRight className="h-[18px] w-[18px]" aria-hidden />
            </Link>
            <Link href="/books" className={OUTLINE}>
              See the books
            </Link>
          </section>
        </aside>
      </div>
    </>,
  );
}

/** The question under the grid: what was asked, your answer, the right answer and the solution. */
function Solution({ q }: { q: ReviewItem }) {
  const g = mark(q);
  const letter = (id: string) => {
    const i = q.options.findIndex((o) => o.id === id);
    return i < 0 ? null : { l: String.fromCharCode(65 + i), t: q.options[i].text };
  };
  const show = (id: string | null) => {
    if (!id) return <strong>Not answered</strong>;
    if (q.qtype !== 'mcq') return <strong className="num">{id}</strong>;
    const o = letter(id);
    return o ? (
      <strong>
        {o.l}. <MathText inline>{o.t}</MathText>
      </strong>
    ) : (
      <strong>{id}</strong>
    );
  };
  return (
    <div className="mt-[18px] flex flex-col gap-3.5 rounded-2xl border border-[#CBD9F6] bg-[#F7F9FF] p-4 md:p-5" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-head text-[20px] font-bold">
          Question {q.number}, {q.subject}
        </h3>
        <span className="h5-k" data-k={g === 'c' ? 'g' : g === 'w' ? 'r' : undefined}>
          {g === 'c' ? 'Correct' : g === 'w' ? 'Wrong' : 'Skipped'}
        </span>
      </div>
      <MathText className="text-[17px] leading-relaxed">{q.text}</MathText>
      {q.image_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={q.image_url} alt="Diagram for this question" className="max-h-60 max-w-full rounded-lg border border-[#CBD9F6]" />
      )}
      <div className="grid gap-2.5 md:grid-cols-2">
        {g !== 'c' && (
          <div className={cn('rounded-[14px] border px-4 py-3.5', g === 'w' ? 'border-[#E79A9A] bg-[#FFDADA] text-[#7E0606]' : 'border-[#CBD9F6] bg-white')}>
            Your answer
            <br />
            {show(q.your_answer || null)}
          </div>
        )}
        <div className="rounded-[14px] border border-[#8ED7A5] bg-[#DDF6E0] px-4 py-3.5 text-[#07491A]">
          {g === 'c' ? 'Your answer, correct' : 'Correct answer'}
          <br />
          {show(q.correct_answer)}
        </div>
      </div>
      {q.solution && (
        <div>
          <strong>Solution:</strong> <MathText inline>{q.solution}</MathText>
        </div>
      )}
    </div>
  );
}
