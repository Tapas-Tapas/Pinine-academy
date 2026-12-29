'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import apiClient from '@/lib/apiClient';
import { errorMessage } from '@/lib/data';
import { ApiExam, EXAM_TYPES, fmtDay, fmtDuration, fmtTime } from '@/lib/pinene';
import { AdminBody, AdminHeader, ExamStatusPill } from '@/components/pa/admin';
import { ConfirmDelete } from '@/components/pa/ConfirmDelete';
import { Modal } from '@/components/pa/Modal';
import { AdminQuestion } from '@/components/pa/QuestionEditor';
import { MathText } from '@/components/pa/MathText';
import { Spinner } from '@/components/pa/Section';
import { cn } from '@/lib/utils';

interface ExamStudent {
  student_id: number;
  email: string;
  name: string;
  reg_code: string;
  status: 'not_started' | 'in_progress' | 'time_over' | 'submitted' | 'auto_submitted' | 'graded';
  end_reason?: string;
  score?: number | null;
  max_score?: number | null;
  warnings?: number;
  pass_until?: string;
}

const STANDING: Record<ExamStudent['status'], { label: string; cls: string }> = {
  not_started: { label: 'Did not start', cls: 'bg-h5-ice text-h5-muted' },
  in_progress: { label: 'Writing now', cls: 'bg-h5-green-soft text-h5-green' },
  time_over: { label: 'Time over, not submitted', cls: 'bg-h5-yellow-soft text-h5-yellow-ink' },
  submitted: { label: 'Submitted', cls: 'bg-h5-green-soft text-h5-green' },
  auto_submitted: { label: 'Auto-submitted', cls: 'bg-h5-yellow-soft text-h5-yellow-ink' },
  graded: { label: 'Done', cls: 'bg-h5-green-soft text-h5-green' },
};

/** Let one student sit this exam again (network failure, absence, other trouble). Their old attempt is removed. */
function ResetStudent({ examId, live, closed }: { examId: number; live: boolean; closed: boolean }) {
  const [rows, setRows] = useState<ExamStudent[] | null>(null);
  const [find, setFind] = useState('');
  const [email, setEmail] = useState('');
  const [hours, setHours] = useState('24');
  const [target, setTarget] = useState<string | null>(null); // email being reset (confirm dialog)
  const [busy, setBusy] = useState(false);
  const valid = /^\S+@\S+\.\S+$/.test(email.trim());

  const load = () =>
    apiClient
      .get(`/admin/exams/${examId}/students`)
      .then((r) => setRows(r.data))
      .catch(() => setRows([]));
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [examId]);

  const reset = async () => {
    if (!target) return;
    setBusy(true);
    try {
      const { data } = await apiClient.post(`/admin/exams/${examId}/reset-student`, { email: target, hours: Number(hours) });
      const until = data.pass_until ? ` They can start it until ${fmtDay(new Date(data.pass_until))}, ${fmtTime(new Date(data.pass_until))}.` : '';
      toast.success(`Reset for ${data.student}.${until}`);
      setEmail('');
      setTarget(null);
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const q = find.trim().toLowerCase();
  const shown = (rows || []).filter((r) => !q || `${r.name} ${r.email} ${r.reg_code}`.toLowerCase().includes(q));

  return (
    <section className="h5-box p-5">
      <h2 className="font-head text-[18px] font-semibold">Reset for one student</h2>
      <p className="mt-1 max-w-[65ch] text-[15px] text-h5-muted">
        For a network failure, an absence or another problem. Only the student you pick is reset: their attempt and score are removed and this test opens for them once more,
        even if their exam access is off. No other test opens for them.
        {live && ' After the window has closed, they get a personal window with the full time.'}
      </p>

      {(!live || closed) && (
        <label className="mt-4 block max-w-[220px]">
          <span className="h5-label">After a reset, can start within</span>
          <select className="h5-input" value={hours} onChange={(e) => setHours(e.target.value)}>
            {['2', '6', '24', '48', '72'].map((h) => (
              <option key={h} value={h}>
                {h} hours
              </option>
            ))}
          </select>
        </label>
      )}

      {rows === null ? (
        <div className="py-6">
          <Spinner />
        </div>
      ) : rows.length ? (
        <>
          {rows.length > 8 && (
            <label className="mt-4 block max-w-sm">
              <span className="sr-only">Find a student</span>
              <input className="h5-input" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find by name, email or registration ID" />
            </label>
          )}
          <ul className="mt-4 max-h-[420px] divide-y divide-h5-edge overflow-y-auto rounded-xl border border-h5-edge">
            {shown.map((r) => {
              const st = STANDING[r.status];
              return (
                <li key={r.student_id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{r.name || r.email}</span>
                    <span className="block truncate text-[13px] text-h5-muted">
                      {r.email}
                      {r.reg_code && ` · ${r.reg_code}`}
                    </span>
                  </span>
                  <span className="text-right text-[13px]">
                    <span className={cn('h5-k', st.cls)}>{st.label}</span>
                    <span className="mt-1 block text-h5-muted">
                      {r.score != null && `${r.score} / ${r.max_score}`}
                      {!!r.warnings && ` · ${r.warnings} warning${r.warnings === 1 ? '' : 's'}`}
                      {r.pass_until && `Reset: can start until ${fmtDay(new Date(r.pass_until))}, ${fmtTime(new Date(r.pass_until))}`}
                    </span>
                  </span>
                  <button onClick={() => setTarget(r.email)} className="h5-btn h5-btn-line h5-btn-sm min-h-[44px]" aria-label={`Reset this test for ${r.name || r.email}`}>
                    Reset
                  </button>
                </li>
              );
            })}
            {!shown.length && <li className="px-4 py-6 text-center text-[15px] text-h5-muted">No student matches.</li>}
          </ul>
        </>
      ) : (
        <p className="mt-4 text-[15px] text-h5-muted">No student has {live ? 'registered for or ' : ''}started this test yet.</p>
      )}

      <form
        className="mt-5 flex flex-wrap items-end gap-3 border-t border-h5-edge pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) setTarget(email.trim());
        }}
      >
        <label className="block min-w-[240px] flex-1">
          <span className="h5-label">Student not in the list? Reset by email</span>
          <input className="h5-input" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="student@example.com" />
        </label>
        <button className="h5-btn" disabled={!valid}>
          Reset
        </button>
      </form>

      <Modal open={!!target} onOpenChange={(v) => !v && setTarget(null)} title="Reset this test for one student?">
        <p className="text-[15px] text-h5-muted">
          <b className="text-h5-text">{target}</b> loses their current attempt, answers and score for this test, and can take this test again (only this one). Other students are not affected. This
          can&apos;t be undone; it is recorded in the activity log.
        </p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button onClick={() => setTarget(null)} className="h5-btn h5-btn-line h5-btn-lg">
            Cancel
          </button>
          <button onClick={reset} disabled={busy} className="h5-btn h5-btn-lg">
            {busy ? 'Resetting…' : 'Reset test'}
          </button>
        </div>
      </Modal>
    </section>
  );
}

interface Monitor {
  registered: number;
  in_progress: number;
  submitted: number;
  graded: number;
}

export default function AdminExamDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [exam, setExam] = useState<ApiExam | null>(null);
  const [error, setError] = useState(false);
  const [qs, setQs] = useState<AdminQuestion[]>([]);
  const [mon, setMon] = useState<Monitor | null>(null);
  const [del, setDel] = useState(false);
  const [busy, setBusy] = useState('');
  const [extend, setExtend] = useState('15');

  useEffect(() => {
    apiClient
      .get(`/admin/exams/${id}`)
      .then((r) => setExam(r.data))
      .catch(() => setError(true));
    apiClient
      .get(`/admin/questions?exam=${id}`)
      .then((r) => setQs(r.data))
      .catch(() => {});
  }, [id]);

  const status = exam ? exam.effective_status || exam.status : '';
  const live = exam?.category === 'live';

  // Exam-day monitor: refresh every 10 s while the window is open.
  useEffect(() => {
    if (!exam || exam.status === 'draft') return;
    const get = () => apiClient.get(`/admin/exams/${id}/monitor`).then((r) => setMon(r.data)).catch(() => {});
    get();
    if (!live || status !== 'live') return;
    const t = setInterval(() => document.visibilityState === 'visible' && get(), 10000);
    return () => clearInterval(t);
  }, [exam, id, status, live]);

  if (error) return <p className="px-8 py-16 text-center text-h5-muted">Couldn&apos;t load this exam. It may have been deleted.</p>;
  if (!exam) return <div className="grid place-items-center py-24"><Spinner /></div>;

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy('');
    }
  };

  const schedule = () =>
    run('schedule', async () => {
      const { data } = await apiClient.post(`/admin/exams/${exam.id}/schedule`);
      setExam(data);
      toast.success(live ? 'Exam scheduled. Students can register until it opens.' : 'Paper is open to students.');
    });

  const extendWindow = () =>
    run('extend', async () => {
      const { data } = await apiClient.post(`/admin/exams/${exam.id}/extend-window`, { minutes: Number(extend) });
      setExam(data);
      toast.success(`Window extended by ${extend} minutes`);
    });

  const publish = () =>
    run('publish', async () => {
      await apiClient.post(`/admin/exams/${exam.id}/publish-results`);
      setExam({ ...exam, status: 'published', effective_status: 'published' });
      toast.success('Results published. Students have been notified.');
    });

  const type = EXAM_TYPES.find((t) => t.value === exam.exam_type)?.label || exam.exam_type;
  const start = exam.opens_at ? new Date(exam.opens_at) : null;
  const end = exam.closes_at ? new Date(exam.closes_at) : null;
  const marks = qs.reduce((s, q) => s + q.marks, 0);

  return (
    <>
      <AdminHeader title={exam.title} back={{ href: '/admin/examinations', label: 'Examinations' }} sub={<ExamStatusPill exam={{ status, category: exam.category }} />}>
        {exam.status === 'draft' && (
          <button onClick={schedule} disabled={!!busy} className="h5-btn h5-btn-line">
            {busy === 'schedule' ? 'Scheduling…' : live ? 'Schedule exam' : 'Open to students'}
          </button>
        )}
        {live && status === 'closed' && (
          <button onClick={publish} disabled={!!busy} className="h5-btn h5-btn-line">
            {busy === 'publish' ? 'Publishing…' : 'Publish results'}
          </button>
        )}
        {(status === 'closed' || status === 'published' || !live) && exam.status !== 'draft' && (
          <Link href={`/admin/results?exam=${exam.id}`} className="h5-btn h5-btn-line">
            Results
          </Link>
        )}
        <Link href={`/admin/examinations/${exam.id}/edit`} className="h5-btn h5-btn-green">
          {exam.status === 'draft' ? 'Edit exam and questions' : 'Edit details'}
        </Link>
      </AdminHeader>
      <AdminBody>
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            ['Type', `${type} · ${live ? 'Live' : exam.category === 'pyq' ? 'PYQ' : 'Practice'}`],
            ['Window', start && end ? `${fmtDay(start)}, ${fmtTime(start)} – ${fmtDay(end) === fmtDay(start) ? '' : fmtDay(end) + ', '}${fmtTime(end)}` : 'Any time'],
            ['Duration', fmtDuration(exam.duration_minutes)],
            ['Questions', `${qs.length} · ${marks} marks`],
          ].map(([k, v]) => (
            <div key={k} className="h5-box p-4">
              <dt className="text-[13px] text-h5-muted">{k}</dt>
              <dd className="font-semibold">{v}</dd>
            </div>
          ))}
        </dl>

        {mon && (
          <section className="h5-box p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-head text-[18px] font-semibold">{live && status === 'live' ? 'Live now' : 'Attempts'}</h2>
              {live && (status === 'live' || status === 'scheduled') && (
                <div className="flex items-center gap-2 text-[14px]">
                  <label htmlFor="ext">Extend window by</label>
                  <select id="ext" className="h5-input h-9 w-24 py-0" value={extend} onChange={(e) => setExtend(e.target.value)}>
                    {['5', '10', '15', '30', '60'].map((m) => (
                      <option key={m} value={m}>
                        {m} min
                      </option>
                    ))}
                  </select>
                  <button className="h5-btn h5-btn-line h5-btn-sm" disabled={!!busy} onClick={extendWindow}>
                    {busy === 'extend' ? 'Extending…' : 'Extend'}
                  </button>
                </div>
              )}
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ['Registered', live ? mon.registered : '—'],
                ['Writing now', mon.in_progress],
                ['Submitted, checking', mon.submitted],
                ['Graded', mon.graded],
              ].map(([k, v]) => (
                <div key={k as string} className="rounded-lg bg-h5-soft p-3">
                  <dt className="text-[13px] text-h5-muted">{k}</dt>
                  <dd className="num font-head text-[22px] font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
            {live && status === 'live' && <p className="mt-2 text-[13px] text-h5-muted">Updates every 10 seconds.</p>}
          </section>
        )}

        {exam.status !== 'draft' && !(live && status === 'published') && <ResetStudent examId={exam.id} live={live} closed={status === 'closed'} />}

        <section className="h5-box p-5">
          <h2 className="font-head text-[18px] font-semibold">Instructions</h2>
          <div className="mt-2 max-w-[70ch] text-[15px] leading-relaxed text-h5-muted">{exam.instructions ? <MathText>{exam.instructions}</MathText> : 'No instructions added.'}</div>
        </section>

        <section className="h5-box p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-head text-[18px] font-semibold">Questions ({qs.length})</h2>
            <Link href={`/admin/examinations/${exam.id}/edit#questions`} className="text-[14px] font-bold text-h5-blue">
              {exam.status === 'draft' ? 'Add or edit' : 'Open editor'}
            </Link>
          </div>
          {qs.length ? (
            <ol className="mt-3 divide-y divide-h5-edge text-[15px]">
              {qs.map((q) => (
                <li key={q.id} className="py-3">
                  <p className="text-[13px] font-semibold text-h5-muted">
                    Q{q.number} · {q.subject}
                    {q.topic && ` · ${q.topic}`} · +{q.marks}/−{q.negative_marks}
                  </p>
                  <MathText className="mt-0.5">{q.text}</MathText>
                  <p className="mt-1 text-[13px] text-h5-green">
                    Answer:{' '}
                    {q.qtype === 'mcq'
                      ? `${(q.correct_option || '').toUpperCase()} – ${q.options.find((o) => o.id === q.correct_option)?.text || ''}`
                      : `${Number(q.numeric_answer)}${Number(q.tolerance) ? ` (± ${Number(q.tolerance)})` : ''}`}
                  </p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-2 text-[15px] text-h5-muted">No questions yet. A paper needs at least one question with an answer before it can be scheduled.</p>
          )}
        </section>
        {exam.status === 'draft' && (
          <button onClick={() => setDel(true)} className="text-[15px] font-semibold text-h5-red">
            Delete this draft
          </button>
        )}
      </AdminBody>
      <ConfirmDelete
        open={del}
        onOpenChange={setDel}
        title="Delete this draft?"
        body={<><b className="text-h5-text">{exam.title}</b> and its questions will be deleted.</>}
        confirmLabel="Delete exam"
        onConfirm={async () => {
          try {
            await apiClient.delete(`/admin/exams/${exam.id}`);
            toast.success('Exam deleted');
            router.push('/admin/examinations');
          } catch (e) {
            toast.error(errorMessage(e, 'Could not delete the exam.'));
          }
        }}
      />
    </>
  );
}
