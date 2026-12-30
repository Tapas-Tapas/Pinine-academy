'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowRight, Check, ChevronLeft, CloudOff, EyeOff, ShieldAlert } from 'lucide-react';
import apiClient from '@/lib/apiClient';
import { useAuth } from '@/lib/AuthContext';
import { PaperQuestion, QState, qState, useExamSession } from '@/lib/attempt';
import { ApiExam, Exam, examMeta, fmtDay, fmtDuration, fmtTime, fromApiExam } from '@/lib/pinene';
import { Modal } from '@/components/pa/Modal';
import { MathText } from '@/components/pa/MathText';
import { ZoomImage } from '@/components/pa/ZoomImage';
import { Spinner } from '@/components/pa/Section';
import { displayName } from '@/components/pa/SiteHeader';
import { cn } from '@/lib/utils';

const STATE_CLS: Record<QState, string> = {
  answered: 'bg-[#0A7016] text-white',
  notAnswered: 'bg-[#C70A0A] text-white',
  notVisited: 'bg-[#DDE3F3] text-h5-text',
  marked: 'bg-[#5A2DB5] text-white',
  markedAnswered: 'bg-[#5A2DB5] text-white ring-[3px] ring-[#0A7016] ring-inset',
};

const STATE_WORD: Record<QState, string> = {
  answered: 'answered',
  notAnswered: 'not answered',
  notVisited: 'not visited',
  marked: 'marked for review',
  markedAnswered: 'answered and marked for review',
};

function fmtClock(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':');
}

export default function TestPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user, isAuthenticated, isLoadingAuth } = useAuth();
  const [exam, setExam] = useState<Exam | null>(null);
  const [loadError, setLoadError] = useState('');
  const [resuming, setResuming] = useState(false);
  const [doneId, setDoneId] = useState<number | null>(null); // already taken: one sitting per test
  const s = useExamSession(id);

  useEffect(() => {
    if (!isLoadingAuth && !isAuthenticated) router.replace(`/sign-in?next=/test/${id}`);
  }, [isLoadingAuth, isAuthenticated, id, router]);

  useEffect(() => {
    apiClient
      .get<ApiExam>(`/exams/${id}`)
      .then((r) => setExam(fromApiExam(r.data)))
      .catch(() => setLoadError('We could not find this test.'));
  }, [id]);

  // Already started (another tab, a reload, a dropped connection)? Offer to continue.
  useEffect(() => {
    if (!isAuthenticated) return;
    apiClient
      .get('/me/attempts')
      .then((r) => {
        const mine = (r.data || []).filter((a: any) => String(a.exam_id) === id);
        setResuming(mine.some((a: any) => a.status === 'in_progress'));
        setDoneId(mine.find((a: any) => a.status !== 'in_progress')?.attempt_id ?? null);
      })
      .catch(() => {});
  }, [isAuthenticated, id]);

  useEffect(() => {
    if (s.phase !== 'submitted') return;
    const ended = s.endReason ? `?ended=${s.endReason}` : '';
    router.replace(s.attemptId ? `/results/${s.attemptId}${ended}` : '/dashboard/results');
  }, [s.phase, s.attemptId, s.endReason, router]);

  // Warn before leaving mid-test.
  useEffect(() => {
    if (s.phase !== 'running') return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [s.phase]);

  if (loadError)
    return (
      <Shell>
        <div className="h5-card mx-auto max-w-md text-center">
          <p className="font-head text-[22px] font-bold">{loadError}</p>
          <Link href="/examinations" className="h5-btn h5-btn-green mt-4">
            All mock tests
          </Link>
        </div>
      </Shell>
    );

  if (!exam || isLoadingAuth || !isAuthenticated || s.phase === 'submitted')
    return (
      <div className="grid min-h-screen place-items-center bg-[#F3F6FD]">
        <Spinner />
      </div>
    );

  if (s.phase === 'idle' || s.phase === 'starting' || s.phase === 'error')
    return <Intro exam={exam} resuming={resuming} doneId={doneId} starting={s.phase === 'starting'} error={s.error} onStart={s.start} />;

  return <Runner exam={exam} s={s} candidate={displayName(user) || 'Student'} mark={user?.email || ''} />;
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#F3F6FD] font-tight text-h5-text">
      <header className="bg-h5-navy text-white">
        <div className="flex min-h-16 items-center gap-3 px-4 md:px-[26px]">
          <Link href="/examinations" aria-label="Back to mock tests" className="grid h-11 w-11 place-items-center rounded-lg hover:bg-white/10">
            <ChevronLeft className="h-6 w-6" />
          </Link>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/pinene-mark.png" alt="" width={40} height={40} className="h-10 w-10 rounded-full bg-white p-[3px]" />
          <span className="font-head text-[19px] font-bold">Pinene Academy</span>
        </div>
      </header>
      <main className="px-4 py-6 md:py-10">{children}</main>
    </div>
  );
}

/* ---------------- before the test ---------------- */

function Intro({
  exam,
  resuming,
  doneId,
  starting,
  error,
  onStart,
}: {
  exam: Exam;
  resuming: boolean;
  doneId: number | null;
  starting: boolean;
  error: string;
  onStart: () => void;
}) {
  const m = examMeta(exam);
  const live = !exam.kind;
  // Live tests: a random 0–10 s wait before Start, so hundreds of students don't all hit the server in the same second.
  const [wait, setWait] = useState(() => (live && !resuming ? Math.floor(Math.random() * 11) : 0));
  useEffect(() => {
    if (wait <= 0) return;
    const t = window.setTimeout(() => setWait((w) => w - 1), 1000);
    return () => window.clearTimeout(t);
  }, [wait]);
  const start = new Date(exam.start_datetime);
  const end = new Date(exam.end_datetime);
  const notOpen = live && exam.current_status === 'UPCOMING';
  const closed = live && exam.current_status === 'COMPLETED';

  return (
    <Shell>
      <div className="h5-card mx-auto max-w-[760px] md:!p-8">
        <span className="h5-k" data-k="g">{m.type}</span>
        <h1 className="mt-2 font-head text-[29px] font-bold leading-[1.15] md:text-[34px]">{exam.title}</h1>
        <dl className="mt-5 grid grid-cols-3 gap-3 rounded-xl bg-[#E9EFFD] p-4">
          <div>
            <dt className="text-[15px] text-[#3B4675]">Questions</dt>
            <dd className="num text-[18px] font-bold">{m.questions || '—'}</dd>
          </div>
          <div>
            <dt className="text-[15px] text-[#3B4675]">Marks</dt>
            <dd className="num text-[18px] font-bold">{m.marks || '—'}</dd>
          </div>
          <div>
            <dt className="text-[15px] text-[#3B4675]">Time</dt>
            <dd className="text-[18px] font-bold">{fmtDuration(exam.duration_minutes)}</dd>
          </div>
        </dl>
        {live && (
          <p className="mt-3 text-[15px] text-[#3B4675]">
            Window: {fmtDay(start)}, {fmtTime(start)}–{fmtTime(end)}. The timer runs from when you start, and stops at the window&apos;s close.
          </p>
        )}
        <div className="mt-5">
          <h2 className="font-head text-[21px] font-bold">Instructions</h2>
          {exam.description ? (
            <MathText className="mt-2 text-[16px] leading-relaxed">{exam.description}</MathText>
          ) : (
            <p className="mt-2 text-[16px]">Answer in any order. Use Mark for review to come back to a question.</p>
          )}
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[16px]">
            <li>Answers save automatically. If your connection drops, keep going: they sync when you are back online.</li>
            <li>Opening this test on another device moves it there; this device will stop.</li>
            <li>When the time runs out, the test submits itself.</li>
          </ul>
          <div className="mt-4 rounded-xl border border-[#F2A8A8] bg-[#FFF1F1] p-4">
            <h3 className="flex items-center gap-2 text-[17px] font-bold text-[#9E0808]">
              <ShieldAlert className="h-5 w-5" aria-hidden /> Exam rules
            </h3>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[16px]">
              <li>Stay on this screen. Leaving it (another tab, app or window) gives a warning.</li>
              <li>Screenshots are not allowed. Trying one gives a warning.</li>
              <li>After 2 warnings of either kind, the next one submits your test at once.</li>
              <li>Copy and paste are turned off. You can take this test only once.</li>
            </ul>
          </div>
        </div>
        {error && (
          <p role="alert" className="mt-5 rounded-xl bg-[#FFDADA] px-3.5 py-3 text-[16px] font-medium text-[#9E0808]">
            {error}
          </p>
        )}
        {doneId != null && !resuming ? (
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link href={`/results/${doneId}`} className="h5-btn h5-btn-green min-h-14 min-w-[200px] text-[18px]">
              View result
            </Link>
            <span className="text-[16px] text-[#3B4675]">You have taken this test. Each test can be taken once.</span>
          </div>
        ) : (
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button onClick={onStart} disabled={starting || wait > 0 || notOpen || closed} className="h5-btn h5-btn-green min-h-14 min-w-[200px] text-[18px]">
              {starting ? 'Opening…' : wait > 0 ? `Start in ${wait}s` : resuming ? 'Continue test' : 'Start test'}
            </button>
            {notOpen && <span className="text-[16px] text-[#3B4675]">Opens {fmtDay(start)}, {fmtTime(start)}</span>}
            {closed && <span className="text-[16px] text-[#3B4675]">This test window has closed.</span>}
          </div>
        )}
      </div>
    </Shell>
  );
}

/* ---------------- the test ---------------- */

const RULE_WORD: Record<string, string> = { tab_switches: 'You left the exam screen', screenshot_attempts: 'Screenshots are not allowed' };

/** The student's email, repeated faintly over the paper, so a photo of the screen shows whose it is. */
function Watermark({ text }: { text: string }) {
  if (!text) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 select-none overflow-hidden">
      <div className="absolute -inset-1/2 flex rotate-[-24deg] flex-wrap content-start gap-x-16 gap-y-14 p-8 text-[14px] font-semibold text-h5-text/[0.07]">
        {Array.from({ length: 80 }, (_, i) => (
          <span key={i}>{text}</span>
        ))}
      </div>
    </div>
  );
}

function Runner({ exam, s, candidate, mark }: { exam: Exam; s: ReturnType<typeof useExamSession>; candidate: string; mark: string }) {
  const { questions, answers } = s;
  const [current, setCurrent] = useState<number>(questions[0]?.id);
  const [now, setNow] = useState(Date.now());
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [numDraft, setNumDraft] = useState('');
  const autoSubmitted = useRef(false);

  const subjects = useMemo(() => Array.from(new Set(questions.map((q) => q.subject))), [questions]);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  // Opening a question marks it visited.
  useEffect(() => {
    if (current && !answers[current]?.visited) s.update(current, { visited: true });
    setNumDraft(answers[current]?.response || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  const leftSec = Math.ceil(s.remainingMs(now) / 1000);
  useEffect(() => {
    if (leftSec <= 0 && s.phase === 'running' && !autoSubmitted.current) {
      autoSubmitted.current = true;
      s.submit();
    }
  }, [leftSec, s]);

  const q = questions.find((x) => x.id === current) || questions[0];
  if (!q)
    return (
      <div className="grid min-h-screen place-items-center bg-h5-soft p-6 text-center">
        <p className="text-h5-muted">This test has no questions yet.</p>
      </div>
    );
  const idx = questions.indexOf(q);
  const subject = q.subject;
  const subjectQs = questions.filter((x) => x.subject === subject);
  const numInSubject = subjectQs.indexOf(q) + 1;
  const a = answers[q.id];
  const response = a?.response || '';

  const counts = questions.reduce(
    (c, x) => {
      const st = qState(answers[x.id]);
      if (st === 'answered') c.answered++;
      else if (st === 'notAnswered') c.notAnswered++;
      else if (st === 'notVisited') c.notVisited++;
      else c.marked++;
      if (answers[x.id]?.response) c.withAnswer++;
      return c;
    },
    { answered: 0, notAnswered: 0, notVisited: 0, marked: 0, withAnswer: 0 },
  );

  const saveNumeric = () => {
    const v = numDraft.trim();
    if (q.qtype === 'numerical' && v !== response) s.update(q.id, { response: v });
  };
  const goTo = (qid: number) => {
    saveNumeric();
    setCurrent(qid);
  };
  const choose = (opt: string) => s.update(q.id, { response: opt });
  const commitAndNext = (mark: boolean) => {
    saveNumeric();
    s.update(q.id, { marked_review: mark });
    const nextQ = questions[idx + 1];
    if (nextQ) setCurrent(nextQ.id);
  };
  const clear = () => {
    setNumDraft('');
    s.update(q.id, { response: '', marked_review: false });
  };
  const prev = () => idx > 0 && goTo(questions[idx - 1].id);

  const syncLabel = !s.online
    ? `Offline · ${s.pendingCount} change${s.pendingCount === 1 ? '' : 's'} saved on this device`
    : s.pendingCount
      ? 'Saving…'
      : 'All answers saved';

  const palette = (
    <>
      <div className="grid grid-cols-2 gap-2.5 text-[15px] font-medium">
        {(
          [
            ['answered', 'Answered', counts.answered],
            ['notAnswered', 'Not answered', counts.notAnswered],
            ['marked', 'Marked for review', counts.marked],
            ['notVisited', 'Not visited', counts.notVisited],
          ] as const
        ).map(([st, l, n]) => (
          <span key={st} className="flex items-center gap-[9px]">
            <i className={cn('num grid h-8 min-w-[34px] place-items-center rounded-lg text-[15px] font-bold not-italic', STATE_CLS[st])}>{n}</i> {l}
          </span>
        ))}
      </div>
      <h3 className="mt-4 font-head text-[18px] font-bold">{subject} questions</h3>
      <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(46px,1fr))] gap-[9px]">
        {subjectQs.map((x, i) => {
          const st = qState(answers[x.id]);
          return (
            <button
              key={x.id}
              type="button"
              onClick={() => {
                goTo(x.id);
                setPaletteOpen(false);
              }}
              aria-label={`Question ${i + 1}, ${STATE_WORD[st]}`}
              aria-current={x.id === q.id ? 'true' : undefined}
              className={cn('num h-11 w-full rounded-lg text-[15px] font-bold', STATE_CLS[st], x.id === q.id && 'outline outline-[3px] outline-offset-2 outline-[#FFB400]')}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
    </>
  );
  const outline = 'h5-btn h5-btn-white border-[1.5px] border-[#8E9CC8] !shadow-none';

  return (
    <div className="flex min-h-screen select-none flex-col bg-white font-tight text-h5-text print:hidden">
      {/* Top bar */}
      <header className="flex items-center gap-2.5 bg-h5-navy px-4 py-[9px] text-white md:gap-3.5 md:px-[26px] md:py-[11px] xl:px-7">
        <Link href="/examinations" aria-label="Leave test (your answers stay saved)" className="shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/pinene-mark.png" alt="" width={46} height={46} className="h-10 w-10 rounded-full bg-white p-[3px] md:h-[46px] md:w-[46px]" />
        </Link>
        <div className="min-w-0 flex-1">
          <strong className="block text-[16px] leading-[1.25] md:text-[18px]">{exam.title}</strong>
          <span className="block text-[15px] text-[#D5E0FF] max-md:hidden">{candidate}</span>
          <span className="block text-[14px] text-[#D5E0FF] md:hidden">
            Question {idx + 1} of {questions.length}
          </span>
        </div>
        <div
          role="timer"
          aria-live="off"
          className={cn('flex shrink-0 items-center gap-3 rounded-xl px-[11px] py-[7px] font-semibold md:px-4 md:py-2', leftSec < 300 ? 'bg-[#D90A0A] text-white' : 'bg-h5-yellow text-h5-text')}
        >
          <span className="max-md:hidden">Time left</span>
          <strong className="num text-[19px] md:text-[23px]">{fmtClock(Math.max(0, leftSec))}</strong>
        </div>
      </header>

      {/* Section tabs; on tablets and phones the question grid opens from here */}
      <nav className="flex items-center gap-1 overflow-x-auto border-b border-[#CBD9F6] bg-[#E9EFFD] px-2 md:px-[26px] xl:px-7" aria-label="Sections">
        {subjects.map((sub) => (
          <button
            key={sub}
            type="button"
            onClick={() => goTo(questions.find((x) => x.subject === sub)!.id)}
            aria-current={sub === subject ? 'true' : undefined}
            className={cn(
              'min-h-[54px] shrink-0 border-b-4 px-[9px] text-[15.5px] md:px-5 md:text-[17px]',
              sub === subject ? 'border-h5-navy bg-white font-bold' : 'border-transparent font-semibold',
            )}
          >
            {sub}
          </button>
        ))}
        <button type="button" onClick={() => setPaletteOpen(true)} className="ml-auto min-h-[54px] shrink-0 px-1.5 font-bold text-[#0A3FB0] xl:hidden">
          Questions
        </button>
      </nav>

      <div className="grid flex-1 grid-cols-[minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_350px]">
        {/* Question */}
        <main className="relative flex flex-col gap-4 overflow-hidden px-4 py-[18px] md:gap-5 md:px-[26px] md:py-6 xl:px-7 xl:py-[26px]" aria-labelledby="qhead">
          <Watermark text={mark} />
          {s.away && (
            <div className="absolute inset-0 z-10 grid place-items-center bg-white/95 p-6 text-center">
              <p className="flex items-center gap-2 text-[16px] font-semibold text-[#3B4675]">
                <EyeOff className="h-5 w-5" aria-hidden /> The paper is hidden while you are away from this screen.
              </p>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3.5 border-b border-[#CBD9F6] pb-3">
            <h1 id="qhead" className="font-head text-[24px] font-bold">
              Question {numInSubject}
            </h1>
            <span className="flex flex-wrap gap-2">
              <span className="h5-k">{q.qtype === 'mcq' ? 'Single correct' : 'Numerical'}</span>
              <span className="h5-k" data-k="g">
                +{q.marks}
              </span>
              {q.negative_marks > 0 && (
                <span className="h5-k" data-k="r">
                  −{q.negative_marks}
                </span>
              )}
            </span>
          </div>
          <div className="relative">
            <MathText className="max-w-[760px] text-[17px] leading-[1.6] md:text-[19px]">{q.text}</MathText>
            {q.image_url && (
              <div className="mt-4">
                <ZoomImage src={q.image_url} alt="Diagram for this question" className="max-h-72" />
              </div>
            )}
          </div>
          {q.qtype === 'mcq' ? (
            <Options q={q} selected={response} onChoose={choose} />
          ) : (
            <label className="relative flex max-w-[280px] flex-col gap-1.5 text-[15.5px] font-semibold">
              Your answer
              <input
                className="h5-input num !text-[19px]"
                inputMode="decimal"
                placeholder="Enter a number"
                value={numDraft}
                onChange={(e) => setNumDraft(e.target.value.replace(/[^0-9.\-eE]/g, '').slice(0, 20))}
                onBlur={saveNumeric}
              />
            </label>
          )}
          <p role="status" className={cn('relative flex items-center gap-2 text-[15px] font-semibold', s.online ? 'text-[#0A5A1B]' : 'text-[#8F3700]')}>
            {s.online ? <Check className="h-5 w-5" strokeWidth={3} aria-hidden /> : <CloudOff className="h-5 w-5" aria-hidden />}
            {s.online && !s.pendingCount ? 'Answers are saved as you go' : syncLabel}
          </p>
        </main>

        {/* Question grid (laptops) */}
        <aside className="hidden flex-col gap-4 border-l border-[#CBD9F6] bg-[#F3F6FD] p-[22px] xl:flex">
          {palette}
          <button type="button" onClick={() => setConfirm(true)} className="h5-btn h5-btn-green mt-auto w-full">
            Submit test
          </button>
        </aside>
      </div>

      {/* Actions */}
      <footer className="sticky bottom-0 z-[5] grid grid-cols-2 gap-2.5 border-t border-[#CBD9F6] bg-white px-4 py-3 md:flex md:gap-3 md:px-[26px] md:py-3.5 xl:px-7">
        <button type="button" onClick={() => commitAndNext(false)} className="h5-btn col-span-2 bg-h5-navy max-md:order-first md:order-4">
          Save and next <ArrowRight className="h-[18px] w-[18px]" aria-hidden />
        </button>
        <button type="button" onClick={prev} disabled={idx === 0} className={cn(outline, 'px-2 md:order-1')}>
          Previous
        </button>
        <button type="button" onClick={clear} className={cn(outline, 'px-2 md:order-2')}>
          Clear
        </button>
        <button type="button" onClick={() => commitAndNext(true)} className="h5-btn h5-btn-violet px-2 md:order-3 md:ml-auto">
          Mark for review
        </button>
        <button type="button" onClick={() => setConfirm(true)} className="h5-btn h5-btn-green px-2 md:order-5 xl:hidden">
          Submit
        </button>
      </footer>

      <Modal open={paletteOpen} onOpenChange={setPaletteOpen} title="Questions">
        {palette}
        <button
          type="button"
          onClick={() => {
            setPaletteOpen(false);
            setConfirm(true);
          }}
          className="h5-btn h5-btn-green mt-6 w-full"
        >
          Submit test
        </button>
      </Modal>

      <Modal open={confirm} onOpenChange={setConfirm} eyebrow={exam.title} title="Submit your test?">
        <p className="text-[17px]">
          You have answered <b>{counts.withAnswer}</b> of {questions.length} questions, with <b>{fmtClock(Math.max(0, leftSec))}</b> left. You cannot change answers after you submit.
        </p>
        {!s.online && (
          <p className="mt-3 rounded-lg bg-[#FFE0C7] px-3 py-2 text-[15px] text-[#8F3700]">You are offline. Your answers are safe on this device; submitting needs a connection.</p>
        )}
        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            onClick={async () => {
              saveNumeric();
              const ok = await s.submit();
              if (!ok) setConfirm(false);
            }}
            disabled={s.phase === 'submitting'}
            className="h5-btn h5-btn-green w-full"
          >
            {s.phase === 'submitting' ? 'Submitting…' : 'Submit test'}
          </button>
          <button type="button" autoFocus onClick={() => setConfirm(false)} className={cn(outline, 'w-full')}>
            Keep writing
          </button>
        </div>
      </Modal>

      {/* Another device took over */}
      <Modal open={s.phase === 'other_device'} onOpenChange={() => {}} title="This test is open on another device">
        <p className="text-[16px] text-[#3B4675]">
          Continue on the other device, or press Start again here. Starting here stops the other device. Your saved answers move with you.
        </p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <Link href="/dashboard/exams" className="h5-btn h5-btn-white border-[1.5px] border-[#8E9CC8] !shadow-none">
            Leave
          </Link>
          <button onClick={s.start} className="h5-btn h5-btn-green">
            Start again here
          </button>
        </div>
      </Modal>

      {/* Proctoring warning */}
      <Modal
        open={!!s.warning}
        onOpenChange={(v) => !v && s.dismissWarning()}
        eyebrow={s.warning ? `Warning ${s.warning.count} of ${s.warning.limit}` : undefined}
        title={s.warning ? RULE_WORD[s.warning.kind] : ''}
      >
        {s.warning && (
          <>
            <p className="text-[16px] text-[#3B4675]">
              {s.warning.count < s.warning.limit
                ? `This is recorded. After ${s.warning.limit} warnings, the next one submits your test.`
                : 'This is your final warning. If it happens again, your test is submitted at once with the answers you have saved.'}
            </p>
            <p className="mt-3 rounded-lg bg-[#FFDADA] px-3 py-2 text-[15px] font-semibold text-[#9E0808]">
              {s.warning.limit - s.warning.count === 0 ? 'No warnings left.' : `${s.warning.limit - s.warning.count} warning left.`}
            </p>
            <button onClick={s.dismissWarning} className="h5-btn h5-btn-green mt-6 w-full">
              Back to my test
            </button>
          </>
        )}
      </Modal>

      {/* Errors that need attention (e.g. a refused submit) */}
      <Modal open={!!s.error && s.phase === 'running' && !s.warning} onOpenChange={(v) => !v && s.clearError()} title="Something needs your attention">
        <p className="text-[16px] text-[#3B4675]">{s.error}</p>
        <button onClick={s.clearError} className="h5-btn h5-btn-green mt-6 w-full">
          OK
        </button>
      </Modal>
    </div>
  );
}

function Options({ q, selected, onChoose }: { q: PaperQuestion; selected: string; onChoose: (id: string) => void }) {
  return (
    <div className="relative flex max-w-[760px] flex-col gap-3" role="radiogroup" aria-label="Options">
      {q.options.map((o, i) => {
        const on = selected === o.id;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChoose(o.id)}
            className={cn(
              'flex min-h-14 w-full items-center gap-4 rounded-[14px] border-2 px-3.5 py-2 text-left text-[17px] transition-colors md:min-h-[62px] md:text-[19px]',
              on ? 'border-h5-navy bg-[#E6EFFF] font-bold' : 'border-[#C3CFEE] bg-white font-medium hover:border-[#0B49D8]',
            )}
          >
            <b className={cn('grid h-[38px] w-[38px] shrink-0 place-items-center rounded-full border-2 text-[17px]', on ? 'border-h5-navy bg-h5-navy text-white' : 'border-[#8E9CC8]')}>
              {String.fromCharCode(65 + i)}
            </b>
            <MathText inline>{o.text}</MathText>
          </button>
        );
      })}
    </div>
  );
}
