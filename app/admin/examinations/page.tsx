'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { toast } from 'sonner';
import apiClient from '@/lib/apiClient';
import { errorMessage, useList } from '@/lib/data';
import { ApiExam, Exam, examMeta, fmtDuration, fmtTime, fromApiExam, homeTest } from '@/lib/pinene';
import { AdminBody, AdminHeader, ExamStatusPill, Table, Td } from '@/components/pa/admin';
import { ConfirmDelete } from '@/components/pa/ConfirmDelete';
import { Spinner } from '@/components/pa/Section';

const TABS = ['All', 'Drafts', 'Scheduled', 'Live', 'Results due', 'Results out', 'Practice & PYQ'] as const;

export default function AdminExamsPage() {
  const { items, setItems, loading, error, reload } = useList<Exam, ApiExam>('/admin/exams?page_size=100', fromApiExam);
  const [tab, setTab] = useState<(typeof TABS)[number]>('All');
  const [q, setQ] = useState('');
  const [deleting, setDeleting] = useState<Exam | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  const list = useMemo(
    () =>
      items.filter((e) => {
        const live = e.category === 'live';
        if (tab === 'Drafts' && e.status !== 'draft') return false;
        if (tab === 'Scheduled' && !(live && e.status === 'scheduled')) return false;
        if (tab === 'Live' && !(live && e.status === 'live')) return false;
        if (tab === 'Results due' && !(live && e.status === 'closed')) return false;
        if (tab === 'Results out' && !(live && e.status === 'published')) return false;
        if (tab === 'Practice & PYQ' && live) return false;
        return !q || e.title.toLowerCase().includes(q.toLowerCase());
      }),
    [items, tab, q]
  );

  const home = useMemo(() => homeTest(items), [items]);

  const schedule = async (e: Exam) => {
    setBusy(e.id);
    try {
      const { data } = await apiClient.post(`/admin/exams/${e.id}/schedule`);
      setItems(items.map((x) => (x.id === e.id ? fromApiExam(data) : x)));
      toast.success(e.category === 'live' ? 'Exam scheduled. Students can now register.' : 'Paper is now open to students.');
    } catch (err) {
      toast.error(errorMessage(err, 'Could not schedule the exam.'));
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!deleting) return;
    try {
      await apiClient.delete(`/admin/exams/${deleting.id}`);
      setItems(items.filter((x) => x.id !== deleting.id));
      toast.success(`Deleted ${deleting.title}`);
      setDeleting(null);
    } catch (err) {
      toast.error(errorMessage(err, 'Could not delete the exam.'));
    }
  };

  return (
    <>
      <AdminHeader title="Examinations" sub="Build papers as drafts, then schedule live tests or open practice papers.">
        <Link href="/admin/examinations/create" className="btn btn-teal">
          Create exam
        </Link>
      </AdminHeader>
      <AdminBody>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="seg max-w-full self-start overflow-x-auto">
            {TABS.map((t) => (
              <button key={t} data-active={tab === t} onClick={() => setTab(t)} className="whitespace-nowrap">
                {t}
              </button>
            ))}
          </div>
          <label className="relative">
            <span className="sr-only">Search exams</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate" />
            <input className="field w-full pl-9 lg:w-64" placeholder="Search exams" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
        {error && (
          <p className="rounded-lg bg-live-soft px-3 py-2 text-sm text-live">
            {errorMessage(error, 'Could not load exams.')}{' '}
            <button className="font-semibold underline" onClick={reload}>
              Try again
            </button>
          </p>
        )}
        {!loading && !error && (
          <p className="text-[13px] text-slate">
            {home ? (
              <>
                Home page shows{' '}
                <Link href={`/admin/examinations/${home.exam.id}`} className="font-semibold text-ink hover:text-teal">
                  {home.exam.title}
                </Link>{' '}
                {home.pinned ? 'because you pinned it.' : 'because it opens soonest. Open any scheduled live test to pin a different one.'}
              </>
            ) : (
              'The home page shows no live test until one is scheduled.'
            )}
          </p>
        )}
        {loading ? (
          <div className="grid place-items-center py-16">
            <Spinner />
          </div>
        ) : (
          <Table head={['Examination', 'Type', 'Opens', 'Duration', 'Questions', 'Status', { label: '', className: 'text-right' }]}>
            {list.map((e) => {
              const d = new Date(e.start_datetime);
              const draft = e.status === 'draft';
              return (
                <tr key={e.id}>
                  <Td className="font-semibold">
                    <Link href={`/admin/examinations/${e.id}`} className="hover:text-teal">
                      {e.title}
                    </Link>
                    {home?.exam.id === e.id && <span className="tag ml-2 bg-mustard-soft align-middle text-mustard-dark">On home page</span>}
                  </Td>
                  <Td>{examMeta(e).type}</Td>
                  <Td className="whitespace-nowrap">{e.kind ? 'Any time' : `${d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })} · ${fmtTime(d)}`}</Td>
                  <Td className="whitespace-nowrap">{fmtDuration(e.duration_minutes)}</Td>
                  <Td className="num">{e.question_count ?? 0}</Td>
                  <Td>
                    <ExamStatusPill exam={e} />
                  </Td>
                  <Td className="whitespace-nowrap text-right text-[13px] font-semibold">
                    {draft && (
                      <button disabled={busy === e.id} onClick={() => schedule(e)} className="mr-3 text-ink hover:text-teal disabled:opacity-50">
                        {e.category === 'live' ? 'Schedule' : 'Open to students'}
                      </button>
                    )}
                    <Link href={`/admin/examinations/${e.id}/edit`} className="mr-3 text-teal">
                      {draft ? 'Edit' : 'Questions'}
                    </Link>
                    {draft ? (
                      <button onClick={() => setDeleting(e)} className="text-live">
                        Delete
                      </button>
                    ) : (
                      <Link href={`/admin/examinations/${e.id}`} className="text-ink hover:text-teal">
                        Manage
                      </Link>
                    )}
                  </Td>
                </tr>
              );
            })}
            {!list.length && (
              <tr>
                <Td className="py-10 text-center text-slate">
                  <span className="block">{items.length ? 'No exams match this filter.' : 'No exams yet. Create one to start adding questions.'}</span>
                </Td>
              </tr>
            )}
          </Table>
        )}
      </AdminBody>
      <ConfirmDelete
        open={!!deleting}
        onOpenChange={(v) => !v && setDeleting(null)}
        title="Delete this draft?"
        body={
          <>
            <b className="text-ink">{deleting?.title}</b> and its questions will be deleted. Only drafts can be deleted.
          </>
        }
        confirmLabel="Delete exam"
        onConfirm={remove}
      />
    </>
  );
}
