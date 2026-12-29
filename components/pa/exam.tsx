'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { Exam, examMeta, fmtDuration } from '@/lib/pinene';
import { canTake } from '@/lib/access';
import { NEEDS_ACCESS } from './access';
import { useAuth } from '@/lib/AuthContext';
import { MyAttempt, useMyAttempts, useMyRegistrations } from '@/lib/data';

/* ---------------- registrations and attempts (from the server) ---------------- */

/** The signed-in student's registrations and attempts, keyed by exam id. */
export function useMyExamState() {
  const { isAuthenticated } = useAuth();
  const regs = useMyRegistrations(isAuthenticated);
  const attempts = useMyAttempts(isAuthenticated);
  const regByExam = new Map(regs.items.map((r) => [r.exam_id, r]));
  // Newest attempt first (the API sorts by start time, newest first).
  const attemptByExam = new Map<number, MyAttempt>();
  attempts.items.forEach((a) => !attemptByExam.has(a.exam_id) && attemptByExam.set(a.exam_id, a));
  return {
    loading: regs.loading || attempts.loading,
    registrations: regs.items,
    attempts: attempts.items,
    registration: (examId: number) => regByExam.get(examId),
    attempt: (examId: number) => attemptByExam.get(examId),
    reload: () => {
      regs.reload();
      attempts.reload();
    },
  };
}

/* ---------------- small labels ---------------- */

export function TypeTag({ type, className }: { type: string; className?: string }) {
  return <span className={cn('h5-k bg-h5-blue-soft uppercase text-h5-blue', className)}>{type}</span>;
}

export function StatusLabel({ exam }: { exam: Exam }) {
  if (exam.kind === 'PYQ') return <span className="text-[13px] font-semibold text-h5-blue">PYQ</span>;
  if (exam.kind === 'PRACTICE') return <span className="text-[13px] font-semibold text-h5-green">Practice</span>;
  if (exam.current_status === 'ONGOING')
    return (
      <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-h5-red">
        <span className="h-1.5 w-1.5 animate-blink rounded-full bg-h5-red" /> Live now
      </span>
    );
  if (exam.current_status === 'UPCOMING') return <span className="text-[13px] font-semibold text-h5-yellow-ink">Upcoming</span>;
  return <span className="text-[13px] font-semibold text-h5-muted">{exam.status === 'published' ? 'Results out' : 'Completed'}</span>;
}

const TONE: Record<string, string> = {
  red: 'bg-h5-red-soft text-h5-red',
  amber: 'bg-h5-yellow-soft text-h5-yellow-ink',
  blue: 'bg-h5-blue-soft text-h5-blue',
  teal: 'bg-h5-green-soft text-h5-green',
};

export function ExamBadge({ exam, className }: { exam: Exam; className?: string }) {
  const m = examMeta(exam);
  return (
    <span className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-xl text-[12px] font-bold', TONE[m.tone], className)}>
      {m.short}
    </span>
  );
}

/* ---------------- action button ---------------- */

export function useExamAction() {
  const router = useRouter();
  const { isAuthenticated, user } = useAuth();
  const st = useMyExamState();

  const needAuth = (next: string) => {
    if (!isAuthenticated) {
      toast.info('Sign in to continue', { description: 'Tests and results are saved to your account.' });
      router.push(`/sign-in?next=${encodeURIComponent(next)}`);
      return true;
    }
    return false;
  };

  /** Signed in, but this test needs access the student doesn't have. Without access no test can be
   * started or continued; results of tests already finished stay open to them. */
  const locked = (exam: Exam) => {
    if (!isAuthenticated || canTake(user, exam)) return false;
    const a = st.attempt(exam.id);
    if (a && a.status !== 'in_progress') return false; // finished: "View result"
    if (!exam.kind && !a && exam.current_status === 'COMPLETED') return false;
    return true;
  };

  const go = (exam: Exam) => {
    if (locked(exam)) {
      router.push(`/examinations/${exam.id}`); // the test page says why it is locked
      return;
    }
    const a = st.attempt(exam.id);
    if (a && a.status !== 'in_progress') {
      router.push(`/results/${a.attempt_id}`);
      return;
    }
    if (exam.kind || exam.current_status === 'ONGOING') {
      const next = `/test/${exam.id}`;
      if (needAuth(next)) return;
      if (exam.current_status === 'ONGOING' && !exam.kind && !st.registration(exam.id) && !a) {
        toast.error('You did not register for this exam', { description: 'Registration closes when a live exam opens.' });
        return;
      }
      router.push(next);
      return;
    }
    if (exam.current_status === 'COMPLETED') {
      if (!needAuth('/dashboard/results')) router.push('/dashboard/results');
      return;
    }
    const reg = `/examinations/${exam.id}/register`;
    if (st.registration(exam.id)) {
      router.push(reg); // shows the ticket again
      return;
    }
    if (needAuth(reg)) return;
    if (!user?.email_verified) {
      toast.info('Verify your email to register', { description: 'We sent a 6-digit code when you signed up.' });
      router.push(`/sign-up?step=verify&next=${encodeURIComponent(reg)}`);
      return;
    }
    router.push(reg);
  };

  const label = (exam: Exam) => {
    if (locked(exam)) return NEEDS_ACCESS;
    const a = st.attempt(exam.id);
    if (exam.kind) return !a ? 'Attempt' : a.status === 'in_progress' ? 'Continue' : 'View result';
    if (a?.status === 'in_progress' && exam.current_status === 'ONGOING') return 'Continue test';
    if (a) return 'View result';
    if (exam.current_status === 'ONGOING') return st.registration(exam.id) || !isAuthenticated ? 'Start test' : 'Registration closed';
    if (exam.current_status === 'COMPLETED') return 'Ended';
    return st.registration(exam.id) ? 'Registered' : 'Register';
  };

  /** Registration is its own page now (/examinations/[id]/register). Kept so pages that render it keep working. */
  const dialog = null;

  return { go, label, locked, dialog, isRegistered: (id: number) => !!st.registration(id), state: st };
}

/* ---------------- countdown ---------------- */

export function useCountdown(target: string | Date) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const diff = Math.max(0, new Date(target).getTime() - (now ?? Date.now()));
  const s = Math.floor(diff / 1000);
  return {
    ready: now !== null,
    days: Math.floor(s / 86400),
    hours: Math.floor((s % 86400) / 3600),
    mins: Math.floor((s % 3600) / 60),
    secs: s % 60,
  };
}

/** look 'home': the home page's ice-blue boxes with larger numbers. */
export function Countdown({ target, compact, look }: { target: string; compact?: boolean; look?: 'home' }) {
  const c = useCountdown(target);
  const cells: [number, string][] = [
    [c.days, 'days'],
    [c.hours, 'hours'],
    [c.mins, 'mins'],
    [c.secs, 'secs'],
  ];
  return (
    <div className={cn('grid grid-cols-4', look === 'home' ? 'gap-2.5' : 'gap-2')} role="timer" aria-label="Time until the test opens">
      {cells.map(([v, l]) => (
        <div key={l} className={cn('text-center', look === 'home' ? 'rounded-[10px] bg-[#E1EDFF] py-[9px]' : 'rounded-xl bg-h5-soft', !look && (compact ? 'py-2' : 'py-3'))}>
          <div key={look === 'home' ? v : undefined} className={cn('num font-semibold', look === 'home' && 'pa-tick', look === 'home' ? 'font-head text-[29px] font-bold leading-[1.15] text-h5-text' : 'font-head text-h5-text', !look && (compact ? 'text-xl' : 'text-[26px] leading-tight'))}>
            {c.ready ? String(v).padStart(2, '0') : '--'}
          </div>
          <div className={cn(look === 'home' ? 'text-[14px] font-semibold capitalize text-h5-text' : 'text-[12px] text-h5-muted')}>{l}</div>
        </div>
      ))}
    </div>
  );
}

export function ExamMetaLine({ exam }: { exam: Exam }) {
  const m = examMeta(exam);
  return (
    <>
      {m.questions} questions · {fmtDuration(exam.duration_minutes)} · {m.marks} marks
    </>
  );
}
