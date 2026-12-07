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
import { AdminQuestion } from '@/components/pa/QuestionEditor';
import { MathText } from '@/components/pa/MathText';
import { Spinner } from '@/components/pa/Section';

/** Whether this live test is the one in the home page's Next live test card, and the switch to pin it. */
function HomePin({ exam, status, busy, onToggle }: { exam: ApiExam; status: string; busy: boolean; onToggle: (on: boolean) => void }) {
  const pinned = !!exam.featured_on_home;
  const ended = status === 'closed' || status === 'published';
  const text = pinned
    ? ended
      ? 'This test has closed, so the home page has gone back to showing the soonest live test.'
      : 'Students see this test in the Next live test card on the home page until it closes.'
    : exam.status === 'draft'
      ? 'Schedule this exam first. Then you can pin it to the home page.'
      : ended
        ? 'This test has closed, so it can no longer be pinned.'
        : 'The home page shows the live test that opens soonest. Pin this one to show it instead.';
  return (
    <section className={pinned && !ended ? 'pa-card border-mustard bg-mustard-soft/40 p-5' : 'pa-card p-5'}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-[17px] font-semibold">{pinned && !ended ? 'Pinned to the home page' : 'Home page'}</h2>
          <p className="mt-0.5 max-w-[60ch] text-sm text-slate">{text}</p>
        </div>
        {(pinned || (exam.status !== 'draft' && !ended)) && (
          <button onClick={() => onToggle(!pinned)} disabled={busy} className={pinned ? 'btn btn-ghost shrink-0' : 'btn btn-teal shrink-0'}>
            {busy ? 'Saving…' : pinned ? 'Unpin' : 'Pin to home page'}
          </button>
        )}
      </div>
      {!pinned && !ended && exam.status !== 'draft' && <p className="mt-2 text-[12px] text-slate">If another test is pinned, this one replaces it.</p>}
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

  if (error) return <p className="px-8 py-16 text-center text-slate">Couldn&apos;t load this exam. It may have been deleted.</p>;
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

  const feature = (on: boolean) =>
    run('feature', async () => {
      const { data } = await apiClient.post(`/admin/exams/${exam.id}/feature`, { on });
      setExam(data);
      toast.success(on ? 'Pinned to the home page' : 'Unpinned. The home page shows the soonest live test.');
    });

  const type = EXAM_TYPES.find((t) => t.value === exam.exam_type)?.label || exam.exam_type;
  const start = exam.opens_at ? new Date(exam.opens_at) : null;
  const end = exam.closes_at ? new Date(exam.closes_at) : null;
  const marks = qs.reduce((s, q) => s + q.marks, 0);

  return (
    <>
      <AdminHeader title={exam.title} back={{ href: '/admin/examinations', label: 'Examinations' }} sub={<ExamStatusPill exam={{ status, category: exam.category }} />}>
        {exam.status === 'draft' && (
          <button onClick={schedule} disabled={!!busy} className="btn btn-ghost">
            {busy === 'schedule' ? 'Scheduling…' : live ? 'Schedule exam' : 'Open to students'}
          </button>
        )}
        {live && status === 'closed' && (
          <button onClick={publish} disabled={!!busy} className="btn btn-ghost">
            {busy === 'publish' ? 'Publishing…' : 'Publish results'}
          </button>
        )}
        {(status === 'closed' || status === 'published' || !live) && exam.status !== 'draft' && (
          <Link href={`/admin/results?exam=${exam.id}`} className="btn btn-ghost">
            Results
          </Link>
        )}
        <Link href={`/admin/examinations/${exam.id}/edit`} className="btn btn-teal">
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
            <div key={k} className="pa-card p-4">
              <dt className="text-[12px] text-slate">{k}</dt>
              <dd className="font-semibold">{v}</dd>
            </div>
          ))}
        </dl>

        {live && <HomePin exam={exam} status={status} busy={busy === 'feature'} onToggle={feature} />}

        {mon && (
          <section className="pa-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-[17px] font-semibold">{live && status === 'live' ? 'Live now' : 'Attempts'}</h2>
              {live && (status === 'live' || status === 'scheduled') && (
                <div className="flex items-center gap-2 text-[13px]">
                  <label htmlFor="ext">Extend window by</label>
                  <select id="ext" className="field h-9 w-24 py-0" value={extend} onChange={(e) => setExtend(e.target.value)}>
                    {['5', '10', '15', '30', '60'].map((m) => (
                      <option key={m} value={m}>
                        {m} min
                      </option>
                    ))}
                  </select>
                  <button className="btn btn-ghost btn-sm" disabled={!!busy} onClick={extendWindow}>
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
                <div key={k as string} className="rounded-lg bg-paper p-3">
                  <dt className="text-[12px] text-slate">{k}</dt>
                  <dd className="num font-display text-[22px] font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
            {live && status === 'live' && <p className="mt-2 text-[12px] text-slate">Updates every 10 seconds.</p>}
          </section>
        )}

        <section className="pa-card p-5">
          <h2 className="font-display text-[17px] font-semibold">Instructions</h2>
          <div className="mt-2 max-w-[70ch] text-sm leading-relaxed text-slate">{exam.instructions ? <MathText>{exam.instructions}</MathText> : 'No instructions added.'}</div>
        </section>

        <section className="pa-card p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[17px] font-semibold">Questions ({qs.length})</h2>
            <Link href={`/admin/examinations/${exam.id}/edit#questions`} className="text-[13px] font-semibold text-teal">
              {exam.status === 'draft' ? 'Add or edit' : 'Open editor'}
            </Link>
          </div>
          {qs.length ? (
            <ol className="mt-3 divide-y divide-line text-sm">
              {qs.map((q) => (
                <li key={q.id} className="py-3">
                  <p className="text-[12px] font-semibold text-slate">
                    Q{q.number} · {q.subject}
                    {q.topic && ` · ${q.topic}`} · +{q.marks}/−{q.negative_marks}
                  </p>
                  <MathText className="mt-0.5">{q.text}</MathText>
                  <p className="mt-1 text-[12px] text-ok">
                    Answer:{' '}
                    {q.qtype === 'mcq'
                      ? `${(q.correct_option || '').toUpperCase()} – ${q.options.find((o) => o.id === q.correct_option)?.text || ''}`
                      : `${Number(q.numeric_answer)}${Number(q.tolerance) ? ` (± ${Number(q.tolerance)})` : ''}`}
                  </p>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-2 text-sm text-slate">No questions yet. A paper needs at least one question with an answer before it can be scheduled.</p>
          )}
        </section>
        {exam.status === 'draft' && (
          <button onClick={() => setDel(true)} className="text-sm font-semibold text-live">
            Delete this draft
          </button>
        )}
      </AdminBody>
      <ConfirmDelete
        open={del}
        onOpenChange={setDel}
        title="Delete this draft?"
        body={<><b className="text-ink">{exam.title}</b> and its questions will be deleted.</>}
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
