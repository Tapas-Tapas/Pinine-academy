'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import apiClient, { listOf } from '@/lib/apiClient';
import { ApiExam, Exam, examMeta, fmtDuration, fmtTime, fromApiExam } from '@/lib/pinene';
import { activityText, AdminBody, AdminHeader, ExamStatusPill, shortAgo, Table, Td } from '@/components/pa/admin';
import { StatTile } from '@/components/pa/dash';
import { cn } from '@/lib/utils';

interface Dashboard {
  students: number;
  students_this_week: number;
  exams: number;
  exams_upcoming: number;
  live_attempts: number;
  results_waiting: number;
  orders_pending: number;
  orders_pending_over_24h: number;
  books_low_stock: number;
  contact_unhandled: number;
  emails_failed: number;
  recent_activity: { action: string; target_type: string; target_id: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null; created_at: string }[];
}

const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;

export default function AdminDashboard() {
  const router = useRouter();
  const [d, setD] = useState<Dashboard | null>(null);
  const [exams, setExams] = useState<Exam[]>([]);
  const [error, setError] = useState(false);
  const [q, setQ] = useState('');

  useEffect(() => {
    apiClient
      .get('/admin/dashboard')
      .then((r) => setD(r.data))
      .catch(() => setError(true));
    apiClient
      .get('/admin/exams?page_size=5')
      .then((r) => setExams(listOf<ApiExam>(r.data).map(fromApiExam)))
      .catch(() => {});
  }, []);

  const attention = d
    ? ([
        d.orders_pending_over_24h > 0 && { tone: 'bg-live', text: `${plural(d.orders_pending_over_24h, 'order')} waiting more than 24 hours`, href: '/admin/orders?status=pending' },
        d.results_waiting > 0 && { tone: 'bg-mustard', text: `${plural(d.results_waiting, 'exam')} closed, results not published`, href: '/admin/results' },
        d.emails_failed > 0 && { tone: 'bg-live', text: `${plural(d.emails_failed, 'email')} failed to send`, href: '/admin/notifications' },
        d.books_low_stock > 0 && { tone: 'bg-mustard', text: `${plural(d.books_low_stock, 'book')} with fewer than 10 copies`, href: '/admin/books' },
        d.contact_unhandled > 0 && { tone: 'bg-brand-blue', text: `${plural(d.contact_unhandled, 'message')} to answer`, href: '/admin/messages' },
      ].filter(Boolean) as { tone: string; text: string; href: string }[])
    : [];

  return (
    <>
      <AdminHeader title="Dashboard" sub="Overview of students, exams, books and orders">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (q.trim()) router.push(`/admin/students?search=${encodeURIComponent(q.trim())}`);
          }}
          className="relative max-sm:flex-1"
        >
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate" />
          <input className="field w-full pl-9 sm:w-56" placeholder="Search students" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search students" />
        </form>
        <Link href="/admin/examinations/create" className="btn btn-teal">
          Create exam
        </Link>
      </AdminHeader>

      <AdminBody>
        {error && <p className="rounded-lg bg-live-soft px-3 py-2 text-sm text-live">Could not load the dashboard. Check that the backend is running.</p>}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          <StatTile label="Registered students" value={d ? d.students.toLocaleString('en-IN') : '—'} sub={d ? `+${d.students_this_week} this week` : undefined} />
          <StatTile label="Examinations" value={d?.exams ?? '—'} sub={d ? `${d.exams_upcoming} scheduled` : undefined} subTone="slate" />
          <StatTile label="Taking a test now" value={d?.live_attempts ?? '—'} sub={d ? (d.live_attempts ? 'attempts in progress' : 'nobody right now') : undefined} subTone="slate" />
          <StatTile label="Orders to handle" value={d?.orders_pending ?? '—'} sub={d ? 'new or contacted' : undefined} subTone="mustard" />
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[1.4fr_1fr]">
          <section className="pa-card p-5">
            <h2 className="font-display text-[17px] font-semibold">Needs attention</h2>
            {attention.length ? (
              <ul className="mt-3 divide-y divide-line">
                {attention.map((a) => (
                  <li key={a.text}>
                    <Link href={a.href} className="flex items-center gap-3 py-3 text-[14px] hover:text-teal">
                      <span className={cn('h-2 w-2 shrink-0 rounded-full', a.tone)} />
                      <span className="flex-1 font-medium">{a.text}</span>
                      <span className="text-[13px] font-semibold text-teal">Open</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-slate">{d ? 'Nothing waiting. Orders, results, stock and email are up to date.' : 'Loading…'}</p>
            )}
          </section>
          <section className="pa-card p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[17px] font-semibold">Recent admin activity</h2>
              <Link href="/admin/notifications" className="text-[13px] font-semibold text-teal">
                All
              </Link>
            </div>
            <ul className="mt-3 divide-y divide-line">
              {(d?.recent_activity || []).slice(0, 6).map((a, i) => (
                <li key={i} className="flex items-center gap-3 py-2.5 text-[13px]">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-teal" />
                  <span className="flex-1">{activityText(a)}</span>
                  <span className="text-slate">{shortAgo(a.created_at)}</span>
                </li>
              ))}
              {d && !d.recent_activity.length && <li className="py-3 text-sm text-slate">Changes made in the admin appear here.</li>}
            </ul>
          </section>
        </div>

        <div>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-[17px] font-semibold">Latest examinations</h2>
            <Link href="/admin/examinations" className="text-[13px] font-semibold text-teal">
              See all
            </Link>
          </div>
          <Table head={['Examination', 'Type', 'Opens', 'Duration', 'Status', { label: '', className: 'text-right' }]}>
            {exams.map((e) => {
              const at = new Date(e.start_datetime);
              return (
                <tr key={e.id}>
                  <Td className="font-semibold">
                    <Link href={`/admin/examinations/${e.id}`} className="hover:text-teal">
                      {e.title}
                    </Link>
                  </Td>
                  <Td>{examMeta(e).type}</Td>
                  <Td>{e.kind ? 'Any time' : `${at.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })} · ${fmtTime(at)}`}</Td>
                  <Td>{fmtDuration(e.duration_minutes)}</Td>
                  <Td>
                    <ExamStatusPill exam={e} />
                  </Td>
                  <Td className="text-right text-[13px] font-semibold">
                    <Link href={`/admin/examinations/${e.id}`} className="text-teal">
                      Open
                    </Link>
                  </Td>
                </tr>
              );
            })}
            {!exams.length && (
              <tr>
                <Td className="text-slate">
                  No exams yet.{' '}
                  <Link href="/admin/examinations/create" className="font-semibold text-teal">
                    Create the first one
                  </Link>
                </Td>
              </tr>
            )}
          </Table>
        </div>
      </AdminBody>
    </>
  );
}
