'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import apiClient, { errorCode, errorMessage } from '@/lib/apiClient';
import { useAuth } from '@/lib/AuthContext';
import { MathText } from '@/components/pa/MathText';
import { Modal } from '@/components/pa/Modal';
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
  return `${h}:${String(m).padStart(2, '0')}`;
}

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
    <p role="alert" className={cn('rounded-lg bg-live-soft px-4 py-3 text-left text-sm font-semibold text-live', className)}>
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

  if (error || waiting)
    return (
      <div className="min-h-screen bg-paper">
        <header className="bg-ink text-white">
          <div className="container flex h-16 items-center justify-between">
            <span className="font-display text-[17px] font-bold">
              Pinene <span className="text-brand-light">Academy</span>
            </span>
            <Link href="/dashboard/results" className="text-sm font-semibold">
              My results
            </Link>
          </div>
        </header>
        <main className="container py-14">
          <div className="pa-card mx-auto max-w-lg p-8 text-center">
            <EndedNote className="mb-6" />
            {waiting === 'grading' && (
              <>
                <Spinner />
                <h1 className="mt-4 font-display text-2xl font-bold">Checking your answers</h1>
                <p className="mt-2 text-sm text-slate">Your test is submitted. Your score appears here in about a minute; this page updates itself.</p>
              </>
            )}
            {waiting === 'not_published' && (
              <>
                <h1 className="font-display text-2xl font-bold">Your test is submitted</h1>
                <p className="mt-2 text-sm text-slate">
                  Results, ranks and the answer key come out together after the exam window closes. We post a notice and email you when they are published.
                </p>
                <div className="mt-6 flex justify-center gap-3">
                  <Link href="/notices" className="btn btn-teal">
                    Notice board
                  </Link>
                  <Link href="/dashboard" className="btn btn-ghost">
                    Dashboard
                  </Link>
                </div>
              </>
            )}
            {error && (
              <>
                <h1 className="font-display text-2xl font-bold">{error}</h1>
                <Link href="/dashboard/results" className="btn btn-teal mt-5">
                  My results
                </Link>
              </>
            )}
          </div>
        </main>
      </div>
    );

  if (!r)
    return (
      <div className="grid min-h-screen place-items-center bg-paper">
        <Spinner />
      </div>
    );

  const cellCls = { c: 'bg-ok text-white', w: 'bg-bad text-white', s: 'bg-paper-2 text-ink' } as const;
  const published = r.rank != null;
  const date = new Date(r.submitted_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <div className="min-h-screen bg-paper pb-16">
      <header className="bg-ink pb-16 text-white md:pb-20">
        <div className="container flex h-16 items-center justify-between">
          <Link href="/dashboard/results" className="inline-flex min-w-0 items-center gap-1 font-display font-bold md:hidden">
            <ChevronLeft className="h-5 w-5 shrink-0" /> <span className="truncate">{r.exam_title}</span>
          </Link>
          <span className="hidden font-display text-[17px] font-bold md:inline">
            Pinene <span className="text-brand-light">Academy</span>
          </span>
          <Link href="/dashboard/results" className="hidden text-sm font-semibold md:inline">
            Back to my results
          </Link>
        </div>
        <div className="container">
          <EndedNote className="mt-2 bg-white" />
        </div>
        <div className="container mt-2 grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-[1fr_auto] md:items-end">
          <div>
            <p className="hidden text-sm text-white/65 md:block">
              {r.exam_title} · {date}
            </p>
            <p className="mt-1 flex items-baseline gap-2">
              <span className="num font-display text-[64px] font-bold leading-none text-white md:text-[88px]">{r.score}</span>
              <span className="num font-display text-2xl text-white/60">/ {r.max_score}</span>
            </p>
            <p className="mt-2 text-sm text-white/75">
              {r.correct} correct, {r.wrong} wrong, {r.unattempted} not attempted.
              {!published && ' Rank appears for live tests once results are published.'}
            </p>
          </div>
          <dl className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
            {[
              ['Rank', published ? String(r.rank) : '—', published && r.participants ? `of ${r.participants}` : 'live tests only'],
              ['Percentile', r.percentile != null ? String(Number(r.percentile)) : '—', r.percentile == null && published ? 'needs 30+ students' : ''],
              ['Accuracy', `${Math.round(Number(r.accuracy))}%`],
              ['Time used', fmtUsed(r.time_used_seconds)],
            ].map(([k, v, sub]) => (
              <div key={k} className="rounded-xl bg-white/[.07] px-4 py-3 md:min-w-[100px]">
                <dt className="text-[12px] text-white/60">{k}</dt>
                <dd className={cn('num font-display text-2xl font-semibold text-white', k === 'Rank' && published && 'text-mustard')}>{v}</dd>
                {sub && <dd className="text-[11px] text-white/50">{sub}</dd>}
              </div>
            ))}
          </dl>
        </div>
      </header>

      <main className="container -mt-10 space-y-4 md:-mt-12">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-3 md:gap-4">
          {r.subjects.map((s) => {
            const total = s.correct + s.wrong + s.unattempted || 1;
            return (
              <section key={s.subject} className="pa-card p-5">
                <div className="flex items-baseline justify-between">
                  <h2 className="font-display text-lg font-semibold">{s.subject}</h2>
                  <p className="num font-semibold">
                    {s.score} / {s.max_score}
                  </p>
                </div>
                <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-paper-2" aria-hidden>
                  <span className="bg-ok" style={{ width: `${(s.correct / total) * 100}%` }} />
                  <span className="bg-bad" style={{ width: `${(s.wrong / total) * 100}%` }} />
                </div>
                <p className="mt-2.5 flex gap-4 text-[13px]">
                  <span>
                    <b className="text-ok">{s.correct}</b> correct
                  </span>
                  <span>
                    <b className="text-bad">{s.wrong}</b> wrong
                  </span>
                  <span>
                    <b>{s.unattempted}</b> skipped
                  </span>
                </p>
              </section>
            );
          })}
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-[1.4fr_1fr]">
          <section className="pa-card order-2 p-5 md:order-1">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg font-semibold">Question-wise review</h2>
              <div className="flex gap-3 text-[12px]">
                {(
                  [
                    ['c', 'Correct', 'bg-ok'],
                    ['w', 'Wrong', 'bg-bad'],
                    ['s', 'Skipped', 'bg-paper-2'],
                  ] as const
                ).map(([k, l, c]) => (
                  <button key={k} onClick={() => setFilter(filter === k ? null : k)} aria-pressed={filter === k} className={cn('flex items-center gap-1.5 rounded px-1', filter === k && 'bg-paper')}>
                    <span className={cn('h-3 w-3 rounded-sm', c)} /> {l}
                  </button>
                ))}
              </div>
            </div>
            {review.length ? (
              <>
                <ol className="mt-4 grid grid-cols-8 gap-1.5 sm:grid-cols-10 lg:grid-cols-[repeat(15,minmax(0,1fr))]">
                  {review.map((q) => {
                    const g = mark(q);
                    return (
                      <li key={q.number}>
                        <button
                          onClick={() => setOpen(q)}
                          className={cn('num grid h-8 w-full place-items-center rounded-md text-[12px] font-semibold transition-opacity', cellCls[g], filter && filter !== g && 'opacity-20')}
                          aria-label={`Question ${q.number}: ${g === 'c' ? 'correct' : g === 'w' ? 'wrong' : 'skipped'}. Open solution`}
                        >
                          {q.number}
                        </button>
                      </li>
                    );
                  })}
                </ol>
                <p className="mt-3 text-[12px] text-slate">Tap a number to see the question, your answer and the solution.</p>
                <button onClick={() => setFilter(filter === 'w' ? null : 'w')} className="btn btn-ink mt-4">
                  {filter === 'w' ? 'Show all questions' : 'Show wrong answers'}
                </button>
              </>
            ) : (
              <p className="mt-4 text-sm text-slate">The answer key opens when results are published.</p>
            )}
          </section>

          <section className="pa-card order-1 p-5 md:order-2">
            <h2 className="font-display text-lg font-semibold">Topics to revise</h2>
            {r.weak_topics.length ? (
              <ul className="mt-2 divide-y divide-line">
                {r.weak_topics.map((t) => (
                  <li key={t.topic} className="flex items-center gap-3 py-3.5">
                    <span className="num grid h-10 w-11 place-items-center rounded-lg bg-mustard-soft text-[13px] font-bold text-mustard-dark">{t.percent}%</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-semibold">{t.topic}</span>
                      <span className="block text-[12px] text-slate">Marks scored in this topic</span>
                    </span>
                    <Link href="/books" className="text-[13px] font-semibold text-teal">
                      Find the book
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-slate">No weak topics: you scored at least half the marks in every topic with 2 or more questions.</p>
            )}
            <Link href="/examinations?tab=practice" className="btn btn-soft mt-3 w-full">
              Take a practice test
            </Link>
          </section>
        </div>
      </main>

      <Modal open={!!open} onOpenChange={(v) => !v && setOpen(null)} eyebrow={open ? `${open.subject} · Question ${open.number}` : ''} title={open ? (open.is_correct ? 'Correct' : open.your_answer ? 'Wrong answer' : 'Not attempted') : ''}>
        {open && (
          <div className="max-h-[65vh] space-y-4 overflow-y-auto">
            <MathText className="text-[15px] leading-relaxed">{open.text}</MathText>
            {open.image_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={open.image_url} alt="Diagram for this question" className="max-h-60 max-w-full rounded-lg border border-line" />
            )}
            {open.qtype === 'mcq' ? (
              <ul className="space-y-2">
                {open.options.map((o, i) => {
                  const right = o.id === open.correct_answer;
                  const mine = o.id === open.your_answer;
                  return (
                    <li
                      key={o.id}
                      className={cn('flex items-center gap-3 rounded-xl border px-3 py-2.5 text-[14px]', right ? 'border-ok bg-ok/10' : mine ? 'border-bad bg-bad/10' : 'border-line')}
                    >
                      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-line text-[11px] font-semibold">{String.fromCharCode(65 + i)}</span>
                      <MathText inline>{o.text}</MathText>
                      <span className="ml-auto text-[12px] font-semibold">{right ? 'Correct answer' : mine ? 'Your answer' : ''}</span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm">
                Your answer: <b>{open.your_answer || '—'}</b> · Correct answer: <b className="text-ok">{open.correct_answer}</b>
              </p>
            )}
            {open.solution && (
              <div className="rounded-xl bg-paper p-4">
                <p className="text-[13px] font-semibold">Solution</p>
                <MathText className="mt-1.5 text-[14px] leading-relaxed">{open.solution}</MathText>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
