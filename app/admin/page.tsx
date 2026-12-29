'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowRight, BarChart3, CalendarClock, ChevronRight, Mail, MailCheck, Package, PenLine, Plus, Search, Users } from 'lucide-react';
import apiClient, { listOf } from '@/lib/apiClient';
import { ApiExam, EXAM_TYPES } from '@/lib/pinene';
import { activityText, AdminBody, AdminHeader, shortAgo } from '@/components/pa/admin';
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
  contact_unhandled: number;
  emails_failed: number;
  recent_activity: { action: string; target_type: string; target_id: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null; created_at: string }[];
}

const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const ATTN = { r: 'bg-[#FFDADA] text-[#9E0808]', y: 'bg-[#FFE7A6] text-[#6B4400]', g: 'bg-[#CDF3D0] text-[#0A5A1B]' } as const;

/** Short name for a chart bar: "Mock 04" from "JEE Main Full Mock Test 04", else the exam type and a number. */
function shortName(e: ApiExam) {
  const m = e.title.match(/(mock|test|paper)\D*(\d+)/i);
  if (m) return `${m[1][0].toUpperCase()}${m[1].slice(1).toLowerCase()} ${m[2]}`;
  return `${EXAM_TYPES.find((t) => t.value === e.exam_type)?.short || 'Exam'} ${e.id}`;
}

export default function AdminDashboard() {
  const router = useRouter();
  const [d, setD] = useState<Dashboard | null>(null);
  const [exams, setExams] = useState<ApiExam[]>([]);
  const [error, setError] = useState(false);
  const [q, setQ] = useState('');

  useEffect(() => {
    apiClient
      .get('/admin/dashboard')
      .then((r) => setD(r.data))
      .catch(() => setError(true));
    apiClient
      .get('/admin/exams?category=live&page_size=12')
      .then((r) => setExams(listOf<ApiExam>(r.data)))
      .catch(() => {});
  }, []);

  const live = exams.find((e) => (e.effective_status || e.status) === 'live');
  const chart = exams
    .filter((e) => e.status !== 'draft')
    .slice(0, 6)
    .reverse();
  const top = Math.max(1, ...chart.map((e) => e.registration_count || 0));
  const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  const attention: { k: keyof typeof ATTN; icon: typeof Package; title: string; sub: string; href: string }[] = d
    ? [
        {
          k: d.orders_pending_over_24h ? 'r' : d.orders_pending ? 'y' : 'g',
          icon: Package,
          title: d.orders_pending_over_24h ? `${plural(d.orders_pending_over_24h, 'order')} waiting over a day` : `${plural(d.orders_pending, 'order')} to handle`,
          sub: d.orders_pending ? 'Contact these students first' : 'All orders are handled',
          href: '/admin/orders?status=pending',
        },
        { k: d.results_waiting ? 'y' : 'g', icon: BarChart3, title: `${plural(d.results_waiting, 'result')} to publish`, sub: d.results_waiting ? 'The exam window has closed' : 'All results are out', href: '/admin/results' },
        { k: d.contact_unhandled ? 'y' : 'g', icon: Mail, title: `${plural(d.contact_unhandled, 'message')} to reply`, sub: d.contact_unhandled ? 'From the contact form' : 'Inbox is clear', href: '/admin/messages' },
        { k: d.emails_failed ? 'r' : 'g', icon: d.emails_failed ? AlertCircle : MailCheck, title: `${plural(d.emails_failed, 'failed email')}`, sub: d.emails_failed ? 'Open the log to send again' : 'Email is working', href: '/admin/notifications' },
      ]
    : [];

  return (
    <>
      <AdminHeader title="Dashboard" sub={today}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (q.trim()) router.push(`/admin/students?search=${encodeURIComponent(q.trim())}`);
          }}
          className="relative max-md:!basis-full"
          role="search"
        >
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#3B4675]" aria-hidden />
          <input className="h5-input !pl-11 md:w-60" placeholder="Search students" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search students" />
        </form>
        <Link href="/admin/notices/create" className="h5-btn h5-btn-white border-[1.5px] border-[#8E9CC8] !shadow-none">
          New notice
        </Link>
        <Link href="/admin/examinations/create" className="h5-btn h5-btn-green">
          <Plus className="h-5 w-5" aria-hidden /> Create exam
        </Link>
      </AdminHeader>

      <AdminBody>
        {error && <p className="rounded-xl bg-[#FFDADA] px-4 py-3 font-semibold text-[#9E0808]">Could not load the dashboard. Check that the backend is running.</p>}
        <div className="grid grid-cols-2 gap-3 md:gap-3.5 xl:grid-cols-4 xl:gap-[22px]">
          <StatTile icon={Users} tone="blue" value={d ? d.students.toLocaleString('en-IN') : '—'} label={d ? `Students, ${d.students_this_week} new this week` : 'Students'} />
          <StatTile icon={PenLine} tone="red" value={d?.live_attempts ?? '—'} label="Writing an exam now" />
          <StatTile icon={CalendarClock} tone="rose" value={d?.exams_upcoming ?? '—'} label="Exams scheduled" />
          <StatTile icon={Package} tone="mustard" value={d?.orders_pending ?? '—'} label="Orders to handle" />
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-[18px] md:gap-[22px] xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="flex flex-col gap-[18px] md:gap-[22px]">
            {live && (
              <section className="h5-card h5-navy flex flex-wrap items-center gap-[18px]">
                <span className="inline-flex items-center gap-[7px] whitespace-nowrap rounded-full bg-[#D90A0A] px-3 py-[5px] font-bold">
                  <i className="h-[9px] w-[9px] rounded-full bg-white motion-safe:animate-pulse" aria-hidden />
                  Live now
                </span>
                <div className="min-w-[220px] flex-1">
                  <h2 className="font-head text-[23px] font-bold leading-[1.2] md:text-[25px]">{live.title}</h2>
                  <p>
                    {d ? `${d.live_attempts} writing now. ` : ''}
                    {live.closes_at && `Closes at ${new Date(live.closes_at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}.`}
                  </p>
                </div>
                <Link href={`/admin/examinations/${live.id}`} className="h5-btn h5-btn-yellow max-md:w-full">
                  Watch live <ArrowRight className="h-[18px] w-[18px]" aria-hidden />
                </Link>
              </section>
            )}

            <section className="h5-card">
              <h2 className="font-head text-[23px] font-bold leading-[1.2] [font-stretch:90%] md:text-[25px]">Registrations per exam</h2>
              <p className="mb-3.5 text-[15px] text-[#3B4675]">Last {chart.length || 'six'} live exams</p>
              {chart.length ? (
                <div
                  className="grid items-end gap-[7px] text-center text-[12.5px] md:gap-3.5 md:text-[15px]"
                  style={{ gridTemplateColumns: `repeat(${chart.length},minmax(0,1fr))` }}
                  role="img"
                  aria-label={chart.map((e) => `${e.title} ${e.registration_count || 0}`).join(', ')}
                >
                  {chart.map((e, i) => (
                    <Link key={e.id} href={`/admin/examinations/${e.id}`} className="group flex flex-col justify-end" title={e.title} tabIndex={-1}>
                      <strong className="num">{e.registration_count || 0}</strong>
                      <i
                        className={cn('mx-auto mb-1.5 mt-1 block w-full max-w-16 rounded-t-lg group-hover:brightness-110', i === chart.length - 1 ? 'bg-h5-green' : 'bg-[#0B49D8]')}
                        style={{ height: Math.max(6, Math.round(((e.registration_count || 0) / top) * 166)) }}
                      />
                      <span className="truncate">{shortName(e)}</span>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="text-[#3B4675]">{exams.length ? 'Scheduled exams appear here once students register.' : 'No live exams yet.'}</p>
              )}
            </section>

            <section className="h5-card">
              <div className="mb-2 flex items-center justify-between gap-3">
                <h2 className="font-head text-[23px] font-bold leading-[1.2] [font-stretch:90%] md:text-[25px]">Recent activity</h2>
                <Link href="/admin/notifications" className="h5-link">
                  Full log
                </Link>
              </div>
              <ul className="divide-y divide-[#E3EAFA]">
                {(d?.recent_activity || []).slice(0, 6).map((a, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 py-3">
                    <strong className="min-w-0">{activityText(a)}</strong>
                    <span className="whitespace-nowrap text-[15px] text-[#3B4675]">{shortAgo(a.created_at)} ago</span>
                  </li>
                ))}
                {d && !d.recent_activity.length && <li className="py-3 text-[#3B4675]">Changes made in the admin appear here.</li>}
              </ul>
            </section>
          </div>

          <aside className="h5-card">
            <h2 className="mb-3.5 font-head text-[23px] font-bold leading-[1.2] [font-stretch:90%] md:text-[25px]">Needs your attention</h2>
            {d ? (
              <ul className="divide-y divide-[#E3EAFA]">
                {attention.map((a) => (
                  <li key={a.href}>
                    <Link href={a.href} className="flex items-center gap-3 py-3 hover:text-[#0A3FB0]">
                      <span className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-xl', ATTN[a.k])}>
                        <a.icon className="h-5 w-5" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <strong>{a.title}</strong>
                        <span className="block text-[15px] text-[#3B4675]">{a.sub}</span>
                      </span>
                      <ChevronRight className="h-5 w-5 shrink-0" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[#3B4675]">Loading…</p>
            )}
          </aside>
        </div>
      </AdminBody>
    </>
  );
}
