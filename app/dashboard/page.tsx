'use client';

import Link from 'next/link';
import { Bell } from 'lucide-react';
import { classLabel, targetLabel, useAuth } from '@/lib/AuthContext';
import { useExams, useMyAttempts, useMyOrders, useNotifications } from '@/lib/data';
import { dayMonth, fmtDuration, fmtTime, inr } from '@/lib/pinene';
import { DashHeader, HistoryTable, Panel, StatTile, TrendBars, attemptStats } from '@/components/pa/dash';
import { useExamAction } from '@/components/pa/exam';
import { ExamAccessPanel, NEEDS_ACCESS, NeedsAccess } from '@/components/pa/access';
import { OrderProgress, OrderStatusPill } from '@/components/pa/orders';
import { displayName, initials } from '@/components/pa/SiteHeader';
import { cn } from '@/lib/utils';

function ago(iso: string) {
  const d = (Date.now() - +new Date(iso)) / 1000;
  if (d < 3600) return `${Math.max(1, Math.round(d / 60))} min ago`;
  if (d < 86400) return `${Math.round(d / 3600)} hr ago`;
  if (d < 172800) return 'Yesterday';
  if (d < 7 * 86400) return `${Math.round(d / 86400)} days ago`;
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export default function StudentOverview() {
  const { user, isAuthenticated } = useAuth();
  const name = displayName(user);
  const first = name.split(' ')[0] || 'there';
  const { items: exams } = useExams();
  const { items: orders } = useMyOrders(isAuthenticated);
  const { items: attempts } = useMyAttempts(isAuthenticated);
  const notifications = useNotifications(isAuthenticated);
  const st = attemptStats(attempts);
  const action = useExamAction();

  const upcoming = exams.filter((e) => e.current_status !== 'COMPLETED').sort((a, b) => +new Date(a.start_datetime) - +new Date(b.start_datetime)).slice(0, 3);
  const latestOrder = orders[0];
  const bookCount = orders.reduce((t, o) => t + o.items.reduce((s, i) => s + i.quantity, 0), 0);

  const DOT: Record<string, string> = { result: 'bg-teal', exam_reminder: 'bg-live', order: 'bg-mustard', notice: 'bg-slate-light' };
  const notif = [
    ...exams.filter((e) => e.current_status === 'ONGOING' && action.isRegistered(e.id)).map((e) => ({ dot: 'bg-live', text: `${e.title} is live now`, when: e.start_datetime, link: `/test/${e.id}`, unread: true })),
    ...notifications.items.map((n) => ({ dot: DOT[n.kind] || 'bg-slate-light', text: n.title, when: n.created_at, link: n.link, unread: !n.read_at })),
  ].slice(0, 5);

  return (
    <>
      <DashHeader
        title={`Welcome back, ${first}`}
        sub={[classLabel(user?.student_class), user?.target_exam && `${targetLabel(user.target_exam)} aspirant`].filter(Boolean).join(' · ') || 'Your tests, results and book orders'}
      >
        <Link href="/dashboard/notices" className="relative grid h-10 w-10 place-items-center rounded-lg border border-line bg-white" aria-label={`Notifications${notifications.unread ? `, ${notifications.unread} unread` : ''}`}>
          <Bell className="h-4 w-4" />
          {notifications.unread > 0 && <span className="absolute right-2.5 top-2.5 h-1.5 w-1.5 rounded-full bg-live" />}
        </Link>
        <Link href="/examinations" className="btn btn-teal">
          Browse tests
        </Link>
      </DashHeader>

      <div className="space-y-4 px-4 pt-6 md:px-8">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          <StatTile label="Tests attempted" value={st.taken} />
          <StatTile label="Average score" value={st.avg != null ? `${st.avg}%` : '—'} />
          <StatTile label="Best rank" value={st.best != null ? `#${st.best}` : '—'} />
          <StatTile label="Books ordered" value={bookCount} />
        </div>

        <ExamAccessPanel />

        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[1.5fr_1fr]">
          <Panel title="Upcoming & available exams" action={<Link href="/dashboard/exams" className="text-sm font-semibold text-teal">See all</Link>}>
            <ul className="divide-y divide-line">
              {upcoming.map((e) => {
                const { day, month } = dayMonth(e.start_datetime);
                const label = action.label(e);
                const live = e.current_status === 'ONGOING';
                return (
                  <li key={e.id} className="flex items-center gap-3 py-3.5">
                    <span className={cn('w-12 shrink-0 rounded-lg py-1.5 text-center leading-none', live ? 'bg-live-soft text-live' : 'bg-paper')}>
                      <span className="block font-display text-lg font-semibold">{day}</span>
                      <span className="text-[10px] font-semibold">{month}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold">{e.title}</span>
                      <span className="block text-[12px] text-slate">
                        {live ? `Live now · closes ${fmtTime(new Date(e.end_datetime))}` : `${fmtTime(new Date(e.start_datetime))} · ${fmtDuration(e.duration_minutes)}${action.isRegistered(e.id) ? ' · registered' : ''}`}
                      </span>
                    </span>
                    {label === NEEDS_ACCESS ? (
                      <NeedsAccess size="sm" />
                    ) : (
                      <button
                        onClick={() => action.go(e)}
                        disabled={label === 'Registered'}
                        className={cn('btn btn-sm', label === 'Start test' ? 'btn-teal' : label === 'Registered' ? 'btn-soft disabled:opacity-100' : 'btn-ghost')}
                      >
                        {label === 'Start test' ? 'Start' : label}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </Panel>

          <Panel title="Notifications">
            <ul className="divide-y divide-line">
              {notif.map((n, i) => (
                <li key={i}>
                  <Link href={n.link || '/dashboard/notices'} className="flex gap-3 py-3">
                    <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.unread ? n.dot : 'bg-line')} />
                    <span>
                      <span className={cn('block text-[13px]', n.unread ? 'font-semibold' : 'font-medium text-slate')}>{n.text}</span>
                      <span className="text-[12px] text-slate">{ago(n.when)}</span>
                    </span>
                  </Link>
                </li>
              ))}
              {!notif.length && <li className="py-6 text-center text-sm text-slate">Exam reminders, results and order updates appear here.</li>}
            </ul>
          </Panel>
        </div>

        <Panel title="Results & exam history" action={<Link href="/dashboard/results" className="text-sm font-semibold text-teal">All results</Link>}>
          <TrendBars values={st.trend} labels={st.trendLabels} />
          <div className="mt-4">
            <HistoryTable rows={attempts.slice(0, 5)} />
          </div>
        </Panel>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
          <Panel title="Book orders" action={<Link href="/dashboard/orders" className="text-sm font-semibold text-teal">Order history</Link>}>
            {latestOrder ? (
              <>
                <div className="rounded-xl bg-paper p-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-[14px]">
                      <b>{latestOrder.order_number}</b> · {latestOrder.items.map((i) => i.title).join(', ')}
                    </p>
                    <p className="num font-semibold">{inr(latestOrder.total)}</p>
                  </div>
                  <div className="mt-3">
                    <OrderProgress status={latestOrder.status} />
                  </div>
                </div>
                {orders.slice(1, 3).map((o) => (
                  <Link key={o.order_number} href={`/dashboard/orders/${o.order_number}`} className="mt-3 flex items-center justify-between text-[13px]">
                    <span>
                      <b>{o.order_number}</b> · {o.items.map((i) => i.title).join(', ')}
                    </span>
                    <OrderStatusPill status={o.status} />
                  </Link>
                ))}
              </>
            ) : (
              <p className="py-6 text-center text-sm text-slate">
                No orders yet.{' '}
                <Link href="/books" className="font-semibold text-teal">
                  Browse books
                </Link>
              </p>
            )}
          </Panel>

          <Panel>
            <div className="flex items-center gap-4">
              <span className="grid h-14 w-14 place-items-center rounded-full bg-teal-soft font-display text-lg font-bold text-teal">{initials(name)}</span>
              <div>
                <p className="font-display text-lg font-semibold">{name}</p>
                <p className="text-[12px] text-slate">Student ID PA-{new Date(user?.date_joined || Date.now()).getFullYear()}-{String(user?.id || 0).padStart(4, '0')}</p>
              </div>
            </div>
            <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 text-[13px]">
              {[
                ['Email', user?.email],
                ['WhatsApp', user?.whatsapp],
                ['Class', classLabel(user?.student_class)],
                ['Target exam', targetLabel(user?.target_exam)],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-slate">{k}</dt>
                  <dd className="truncate font-semibold">{v || '—'}</dd>
                </div>
              ))}
            </dl>
            <Link href="/dashboard/profile" className="btn btn-ghost mt-5 w-full">
              Edit profile
            </Link>
          </Panel>
        </div>
      </div>
      {action.dialog}
    </>
  );
}
