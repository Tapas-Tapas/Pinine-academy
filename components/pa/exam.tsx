'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { Exam, examMeta, examWhen, fmtDay, fmtDuration, fmtTime } from '@/lib/pinene';
import { accessKind, hasAccess } from '@/lib/access';
import { NEEDS_ACCESS, NeedsAccess } from './access';
import { STUDENT_CLASSES, useAuth } from '@/lib/AuthContext';
import apiClient from '@/lib/apiClient';
import { MyAttempt, MyRegistration, errorMessage, useMyAttempts, useMyRegistrations } from '@/lib/data';
import { Modal } from './Modal';
import { displayName } from './SiteHeader';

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

/** Kept for older imports: registered exam ids. */
export function useRegistrations() {
  const st = useMyExamState();
  return { ids: st.registrations.map((r) => r.exam_id), has: (id: number) => !!st.registration(id) };
}

/* ---------------- small labels ---------------- */

export function TypeTag({ type, className }: { type: string; className?: string }) {
  return <span className={cn('tag bg-brand-blue-soft uppercase text-brand-blue', className)}>{type}</span>;
}

export function StatusLabel({ exam }: { exam: Exam }) {
  if (exam.kind === 'PYQ') return <span className="text-[12px] font-semibold text-brand-blue">PYQ</span>;
  if (exam.kind === 'PRACTICE') return <span className="text-[12px] font-semibold text-teal">Practice</span>;
  if (exam.current_status === 'ONGOING')
    return (
      <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-live">
        <span className="h-1.5 w-1.5 animate-blink rounded-full bg-live" /> Live now
      </span>
    );
  if (exam.current_status === 'UPCOMING') return <span className="text-[12px] font-semibold text-mustard-dark">Upcoming</span>;
  return <span className="text-[12px] font-semibold text-slate">{exam.status === 'published' ? 'Results out' : 'Completed'}</span>;
}

const TONE: Record<string, string> = {
  red: 'bg-live-soft text-live',
  amber: 'bg-mustard-soft text-mustard-dark',
  blue: 'bg-brand-blue-soft text-brand-blue',
  teal: 'bg-teal-soft text-teal',
};

export function ExamBadge({ exam, className }: { exam: Exam; className?: string }) {
  const m = examMeta(exam);
  return (
    <span className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-xl text-[11px] font-bold', TONE[m.tone], className)}>
      {m.short}
    </span>
  );
}

/* ---------------- action button ---------------- */

export function useExamAction() {
  const router = useRouter();
  const { isAuthenticated, user } = useAuth();
  const st = useMyExamState();
  const [registering, setRegistering] = useState<Exam | null>(null);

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
    if (!isAuthenticated || hasAccess(user, accessKind(exam))) return false;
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
    if (st.registration(exam.id)) {
      setRegistering(exam); // shows the ticket again
      return;
    }
    if (needAuth('/examinations')) return;
    if (!user?.email_verified) {
      toast.info('Verify your email to register', { description: 'We sent a 6-digit code when you signed up.' });
      router.push('/sign-up?step=verify&next=/examinations');
      return;
    }
    setRegistering(exam);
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

  const dialog = (
    <RegisterExamDialog
      exam={registering}
      existing={registering ? st.registration(registering.id) : undefined}
      onClose={() => setRegistering(null)}
      onDone={() => st.reload()}
    />
  );

  return { go, label, locked, dialog, isRegistered: (id: number) => !!st.registration(id), state: st };
}

/* ---------------- register dialog ---------------- */

export function RegisterExamDialog({
  exam,
  existing,
  onClose,
  onDone,
}: {
  exam: Exam | null;
  existing?: MyRegistration;
  onClose: () => void;
  onDone: (reg: MyRegistration) => void;
}) {
  const { user } = useAuth();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [klass, setKlass] = useState('12');
  const [medium, setMedium] = useState('English');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ticket, setTicket] = useState<MyRegistration | null>(null);

  useEffect(() => {
    if (exam) {
      setName(displayName(user) || '');
      setPhone(user?.whatsapp || '');
      setKlass(user?.student_class || '12');
      setMedium(user?.medium || 'English');
      setAgree(false);
      setTicket(existing || null);
    }
  }, [exam, user, existing]);

  if (!exam) return null;
  const m = examMeta(exam);
  const start = new Date(exam.start_datetime);
  const end = new Date(exam.end_datetime);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return toast.error('Enter the name to print on your result.');
    if (!agree) return toast.error('Confirm that you will take the test in one sitting.');
    setBusy(true);
    try {
      const r = await apiClient.post(`/exams/${exam.id}/register`, {
        name_on_result: name.trim(), whatsapp: phone.trim(), student_class: klass, medium,
      });
      setTicket(r.data);
      onDone(r.data);
      toast.success('Registration confirmed', { description: `${exam.title} · ${fmtDay(start)}, ${fmtTime(start)}` });
    } catch (err) {
      toast.error(errorMessage(err, 'Could not register. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const details = (
    <dl className="grid grid-cols-3 gap-3 rounded-xl bg-paper p-3.5 text-[13px]">
      <div>
        <dt className="text-xs text-slate">Date</dt>
        <dd className="font-semibold">{fmtDay(start)}</dd>
      </div>
      <div>
        <dt className="text-xs text-slate">Window</dt>
        <dd className="font-semibold">
          {fmtTime(start)}–{fmtTime(end)}
        </dd>
      </div>
      <div>
        <dt className="text-xs text-slate">Format</dt>
        <dd className="font-semibold">
          {m.questions} Qs · {m.marks}
        </dd>
      </div>
    </dl>
  );

  if (ticket)
    return (
      <Modal open={!!exam} onOpenChange={(v) => !v && onClose()} eyebrow="You're registered" title={exam.title}>
        <div className="space-y-4">
          <div className="rounded-2xl border-2 border-dashed border-teal-mid bg-teal-soft/50 p-5 text-center">
            <p className="text-xs font-semibold text-teal">Registration ID</p>
            <p className="num mt-1 font-display text-[28px] font-bold tracking-wide text-ink">{ticket.reg_code}</p>
            <p className="mt-1 text-[13px] text-slate">{ticket.name_on_result} · {ticket.medium}</p>
          </div>
          {details}
          <p className="text-[13px] leading-relaxed text-slate">
            The test opens at {fmtTime(start)} on {fmtDay(start)}. We remind you 24 hours and 1 hour before. Start from the Mock Tests page or your dashboard.
          </p>
          <button type="button" onClick={onClose} className="btn btn-teal btn-lg w-full">
            Done
          </button>
        </div>
      </Modal>
    );

  return (
    <Modal open={!!exam} onOpenChange={(v) => !v && onClose()} eyebrow="Register for exam" title={exam.title}>
      <form onSubmit={submit} className="space-y-4">
        {details}
        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            <span className="field-label">Name on result</span>
            <input className="field" value={name} onChange={(e) => setName(e.target.value)} required />
          </label>
          <label>
            <span className="field-label">WhatsApp for reminders</span>
            <input className="field" inputMode="tel" placeholder="+91" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <label>
            <span className="field-label">Class</span>
            <select className="field" value={klass} onChange={(e) => setKlass(e.target.value)}>
              {STUDENT_CLASSES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="field-label">Medium</span>
            <select className="field" value={medium} onChange={(e) => setMedium(e.target.value)}>
              <option>English</option>
              <option>Hindi</option>
              <option>Odia</option>
            </select>
          </label>
        </div>
        <label className="flex items-start gap-2.5 text-[13px] text-slate">
          <input type="checkbox" className="check mt-0.5" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          I will take the test in one sitting. The test opens only during the window and can be attempted once.
        </label>
        <div className="grid grid-cols-[1fr_1.6fr] gap-3 pt-1">
          <button type="button" onClick={onClose} className="btn btn-ghost btn-lg">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="btn btn-teal btn-lg">
            {busy ? 'Registering…' : 'Confirm registration'}
          </button>
        </div>
      </form>
    </Modal>
  );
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

export function Countdown({ target, compact }: { target: string; compact?: boolean }) {
  const c = useCountdown(target);
  const cells: [number, string][] = [
    [c.days, 'days'],
    [c.hours, 'hours'],
    [c.mins, 'mins'],
    [c.secs, 'secs'],
  ];
  return (
    <div className="grid grid-cols-4 gap-2" role="timer" aria-label="Time until the test opens">
      {cells.map(([v, l]) => (
        <div key={l} className={cn('rounded-xl bg-paper text-center', compact ? 'py-2' : 'py-3')}>
          <div className={cn('num font-display font-semibold text-ink', compact ? 'text-xl' : 'text-[26px] leading-tight')}>
            {c.ready ? String(v).padStart(2, '0') : '--'}
          </div>
          <div className="text-[11px] text-slate">{l}</div>
        </div>
      ))}
    </div>
  );
}

/* ---------------- card used on home ---------------- */

export function ExamCard({ exam, onAction, actionLabel }: { exam: Exam; onAction: () => void; actionLabel: string }) {
  const m = examMeta(exam);
  return (
    <article className="pa-card flex flex-col p-5">
      <div className="flex items-center justify-between">
        <TypeTag type={m.type} />
        <StatusLabel exam={exam} />
      </div>
      <h3 className="mt-3 font-display text-[17px] font-semibold leading-snug">{exam.title}</h3>
      <p className="mt-2 flex gap-4 text-[13px] text-slate">
        <span>{m.questions} questions</span>
        <span>{fmtDuration(exam.duration_minutes)}</span>
        <span>{m.marks} marks</span>
      </p>
      <div className="mt-4 flex items-center justify-between border-t border-line pt-3.5 text-[13px]">
        <span className="text-slate">{examWhen(exam)}</span>
        {actionLabel === NEEDS_ACCESS ? (
          <NeedsAccess size="sm" />
        ) : (
          <button onClick={onAction} className="font-semibold text-teal hover:underline">
            {actionLabel} →
          </button>
        )}
      </div>
    </article>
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

export function SignInToSee({ what }: { what: string }) {
  return (
    <div className="pa-card p-8 text-center">
      <p className="font-display text-lg font-semibold">Sign in to see {what}</p>
      <p className="mt-1 text-sm text-slate">Your attempts, scores and ranks are saved to your account.</p>
      <Link href="/sign-in" className="btn btn-teal mt-4">
        Sign in
      </Link>
    </div>
  );
}
