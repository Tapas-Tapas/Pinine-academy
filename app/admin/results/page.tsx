'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import apiClient from '@/lib/apiClient';
import { errorMessage, useList } from '@/lib/data';
import { ApiExam, fmtDay } from '@/lib/pinene';
import { AdminBody, AdminHeader, ExamStatusPill, Table, Td } from '@/components/pa/admin';
import { Spinner } from '@/components/pa/Section';

interface Row {
  attempt_id: number;
  student: string;
  name: string;
  reg_code: string;
  score: number;
  max_score: number;
  correct: number;
  wrong: number;
  accuracy: number;
  rank: number | null;
  percentile: number | null;
  time_used_seconds: number;
  tab_switches: number;
}

const mins = (s: number) => `${Math.floor(s / 60)}m ${s % 60}s`;

function ExamResults({ exam, onPublished }: { exam: ApiExam; onPublished: () => void }) {
  const [data, setData] = useState<{ counts: Record<string, number>; results: Row[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const status = exam.effective_status || exam.status;

  useEffect(() => {
    setData(null);
    apiClient
      .get(`/admin/exams/${exam.id}/results`)
      .then((r) => setData(r.data))
      .catch((e) => toast.error(errorMessage(e, 'Could not load results.')));
  }, [exam.id, exam.status]);

  const csv = async () => {
    try {
      const r = await apiClient.get(`/admin/exams/${exam.id}/results?export=csv`, { responseType: 'blob' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(r.data);
      a.download = `results-${exam.title.replace(/\W+/g, '-').toLowerCase()}.csv`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) {
      toast.error(errorMessage(e, 'Could not download the CSV.'));
    }
  };

  const publish = async () => {
    setBusy(true);
    try {
      await apiClient.post(`/admin/exams/${exam.id}/publish-results`);
      toast.success('Results published. Students have been notified.');
      onPublished();
    } catch (e) {
      toast.error(errorMessage(e, 'Could not publish results.'));
    } finally {
      setBusy(false);
    }
  };

  const rows = data?.results || [];
  const avg = rows.length ? Math.round(rows.reduce((s, r) => s + r.score, 0) / rows.length) : null;
  const pending = (data?.counts.in_progress || 0) + (data?.counts.submitted || 0);

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-[19px] font-semibold">{exam.title}</h2>
          <p className="text-[13px] text-slate">
            {rows.length} graded{pending ? `, ${pending} still writing or being checked` : ''}
            {avg !== null && rows[0] ? ` · average ${avg} / ${rows[0].max_score}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-ghost btn-sm" onClick={csv} disabled={!rows.length}>
            Download CSV
          </button>
          {exam.category === 'live' && status === 'closed' && (
            <button className="btn btn-teal btn-sm" onClick={publish} disabled={busy || pending > 0}>
              {busy ? 'Publishing…' : 'Publish results'}
            </button>
          )}
          {status === 'published' && (
            <Link href={`/admin/notices/create?exam=${exam.id}&type=result`} className="btn btn-ghost btn-sm">
              Post a result notice
            </Link>
          )}
        </div>
      </div>
      {pending > 0 && status === 'closed' && <p className="rounded-lg bg-mustard-soft px-3 py-2 text-[13px] text-mustard-dark">Publishing unlocks once every attempt is graded. Grading runs every minute.</p>}
      {!data ? (
        <div className="grid place-items-center py-10">
          <Spinner />
        </div>
      ) : (
        <Table head={['Rank', 'Student', 'Reg. code', 'Score', 'Correct / wrong', 'Accuracy', 'Time', 'Tab switches']}>
          {rows.map((r) => (
            <tr key={r.attempt_id}>
              <Td className="num font-semibold">{r.rank ?? '—'}</Td>
              <Td>
                <span className="block font-semibold">{r.name}</span>
                <span className="text-[12px] text-slate">{r.student}</span>
              </Td>
              <Td className="font-mono text-[12px]">{r.reg_code || '—'}</Td>
              <Td className="num whitespace-nowrap">
                {r.score} / {r.max_score}
              </Td>
              <Td className="num">
                {r.correct} / {r.wrong}
              </Td>
              <Td className="num">{Math.round(r.accuracy)}%</Td>
              <Td className="num whitespace-nowrap">{mins(r.time_used_seconds)}</Td>
              <Td className={r.tab_switches > 5 ? 'num font-semibold text-live' : 'num'}>{r.tab_switches}</Td>
            </tr>
          ))}
          {!rows.length && (
            <tr>
              <Td className="py-8 text-center text-slate">No graded attempts yet.</Td>
            </tr>
          )}
        </Table>
      )}
    </section>
  );
}

function ResultsInner() {
  const params = useSearchParams();
  const router = useRouter();
  const { items, loading, reload } = useList<ApiExam>('/admin/exams?page_size=100', null);
  const exams = items.filter((e) => e.status !== 'draft');
  const selected = params.get('exam');
  const exam = exams.find((e) => String(e.id) === selected);

  return (
    <>
      <AdminHeader title="Results" sub="Scores and ranks for each exam. Live-test results reach students when you publish them." />
      <AdminBody>
        {loading ? (
          <div className="grid place-items-center py-16">
            <Spinner />
          </div>
        ) : (
          <Table head={['Exam', 'Closed', 'Attempts', 'Status', { label: '', className: 'text-right' }]}>
            {exams.map((e) => (
              <tr key={e.id} className={String(e.id) === selected ? 'bg-teal-soft/40' : ''}>
                <Td className="font-semibold">{e.title}</Td>
                <Td className="whitespace-nowrap">{e.closes_at ? fmtDay(new Date(e.closes_at)) : 'Any time'}</Td>
                <Td className="num">{e.registration_count ?? '—'} registered</Td>
                <Td>
                  <ExamStatusPill exam={{ status: e.effective_status || e.status, category: e.category }} />
                </Td>
                <Td className="text-right text-[13px] font-semibold">
                  <button className="text-teal" onClick={() => router.replace(`/admin/results?exam=${e.id}`, { scroll: false })}>
                    View
                  </button>
                </Td>
              </tr>
            ))}
            {!exams.length && (
              <tr>
                <Td className="py-8 text-center text-slate">Results appear once an exam is scheduled and students take it.</Td>
              </tr>
            )}
          </Table>
        )}
        {exam && <ExamResults exam={exam} onPublished={reload} />}
      </AdminBody>
    </>
  );
}

export default function AdminResultsPage() {
  return (
    <Suspense>
      <ResultsInner />
    </Suspense>
  );
}
