'use client';

import Link from 'next/link';
import { ArrowRight, BookOpen, ClipboardCheck, Percent, Trophy } from 'lucide-react';
import { classLabel, targetLabel, useAuth } from '@/lib/AuthContext';
import { useExams, useMyAttempts, useMyOrders, useNotifications } from '@/lib/data';
import { dayMonth, fmtDuration, fmtTime } from '@/lib/pinene';
import { DashBody, DashHeader, HistoryTable, Panel, StatTile, TrendBars, attemptStats } from '@/components/pa/dash';
import { useExamAction } from '@/components/pa/exam';
import { ExamAccessPanel, NEEDS_ACCESS, NeedsAccess } from '@/components/pa/access';
import { OrderStatusPill } from '@/components/pa/orders';
import { displayName } from '@/components/pa/SiteHeader';
import { cn } from '@/lib/utils';

function ago(iso: string) {
  const d = (Date.now() - +new Date(iso)) / 1000;
  if (d < 3600) return `${Math.max(1, Math.round(d / 60))} min ago`;
  if (d < 86400) return 'Today';
  if (d < 172800) return 'Yesterday';
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

const DOT: Record<string, string> = { exam_reminder: 'bg-[#D90A0A]', order: 'bg-[#0B49D8]', result: 'bg-h5-green', notice: 'bg-[#0B49D8]' };

export default function StudentOverview() {
  const { user, isAuthenticated } = useAuth();
  const first = displayName(user).split(' ')[0] || 'there';
  const { items: exams } = useExams();
  const { items: orders } = useMyOrders(isAuthenticated);
  const { items: attempts } = useMyAttempts(isAuthenticated);
  const notifications = useNotifications(isAuthenticated);
  const st = attemptStats(attempts);
  const action = useExamAction();

  const live = exams.find((e) => e.current_status === 'ONGOING' && action.label(e) === 'Start test');
  const upcoming = exams
    .filter((e) => e.current_status !== 'COMPLETED' && e.id !== live?.id)
    .sort((a, b) => +new Date(a.start_datetime) - +new Date(b.start_datetime))
    .slice(0, 3);
  const latestOrder = orders.find((o) => o.status !== 'cancelled') || orders[0];
  const setCount = orders.filter((o) => o.status !== 'cancelled').reduce((t, o) => t + o.items.reduce((s, i) => s + (i.book_set_id ? i.quantity : 0), 0), 0);

  const notif = [
    ...exams.filter((e) => e.current_status === 'ONGOING' && action.isRegistered(e.id)).map((e) => ({ dot: 'bg-[#D90A0A]', text: `${e.title} is live now`, when: e.start_datetime, link: `/test/${e.id}`, unread: true })),
    ...notifications.items.map((n) => ({ dot: DOT[n.kind] || 'bg-[#0B49D8]', text: n.title, when: n.created_at, link: n.link, unread: !n.read_at })),
  ].slice(0, 5);

  const sub = [classLabel(user?.student_class), user?.target_exam && `preparing for ${targetLabel(user.target_exam)}`].filter(Boolean).join(', ');

  return (
    <>
      <DashHeader title={`Welcome back, ${first}`} sub={sub || 'Your tests, results and book orders'}>
        <Link href="/examinations" className="h5-btn h5-btn-green max-md:w-full">
          Browse tests <ArrowRight className="h-[18px] w-[18px]" aria-hidden />
        </Link>
      </DashHeader>

      <DashBody>
        {live && (
          <section className="h5-card h5-navy flex flex-wrap items-center gap-5">
            <span className="inline-flex items-center gap-[7px] whitespace-nowrap rounded-full bg-[#D90A0A] px-3 py-[5px] font-bold text-white">
              <i className="h-[9px] w-[9px] rounded-full bg-white" />
              Live now
            </span>
            <div className="min-w-[240px] flex-1">
              <h2 className="font-head text-[23px] font-bold leading-[1.2] text-white md:text-[25px]">{live.title}</h2>
              <p className="text-white/90">
                Closes today at {fmtTime(new Date(live.end_datetime))}. {fmtDuration(live.duration_minutes)}.
              </p>
            </div>
            <button type="button" onClick={() => action.go(live)} className="h5-btn h5-btn-yellow max-md:w-full">
              Start Test <ArrowRight className="h-[18px] w-[18px]" aria-hidden />
            </button>
          </section>
        )}

        <div className="grid grid-cols-2 gap-3 md:gap-3.5 xl:grid-cols-4 xl:gap-[22px]">
          <StatTile tone="blue" icon={ClipboardCheck} label="Tests taken" value={st.taken} />
          <StatTile tone="teal" icon={Percent} label="Average marks" value={st.avg != null ? `${st.avg}%` : '—'} />
          <StatTile tone="mustard" icon={Trophy} label="Best rank" value={st.best ?? '—'} />
          <StatTile tone="rose" icon={BookOpen} label="Sets ordered" value={setCount} />
        </div>

        <ExamAccessPanel />

        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-[18px] md:gap-[22px] xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="flex flex-col gap-[18px] md:gap-[22px]">
            <Panel title="My next exams" action={<Link href="/dashboard/exams" className="h5-link">See all</Link>}>
              {upcoming.length ? (
                <ul className="divide-y divide-[#DDE5F8]">
                  {upcoming.map((e) => {
                    const { day, month } = dayMonth(e.start_datetime);
                    const label = action.label(e);
                    return (
                      <li key={e.id} className="flex flex-wrap items-center gap-3.5 py-3.5 first:pt-0 last:pb-0">
                        <span className="h5-dt">
                          <b>{day}</b>
                          {month}
                        </span>
                        <span className="min-w-[190px] flex-1">
                          <strong className="block text-[17.5px] leading-[1.3]">{e.title}</strong>
                          <span className="text-[15px] text-[#3B4675]">
                            {e.current_status === 'ONGOING' ? `Live now, closes ${fmtTime(new Date(e.end_datetime))}` : `${fmtTime(new Date(e.start_datetime))}, ${fmtDuration(e.duration_minutes)}`}
                          </span>
                        </span>
                        {label === NEEDS_ACCESS ? (
                          <NeedsAccess size="sm" />
                        ) : label === 'Registered' ? (
                          <span className="h5-k" data-k="g">
                            Registered
                          </span>
                        ) : (
                          <button type="button" onClick={() => action.go(e)} className={cn('h5-btn', label === 'Start test' ? 'h5-btn-yellow' : 'h5-btn-violet')}>
                            {label === 'Start test' ? 'Start Test' : label}
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="py-4 text-[16px] text-[#3B4675]">
                  No tests coming up yet.{' '}
                  <Link href="/examinations" className="h5-link">
                    See all mock tests
                  </Link>
                </p>
              )}
            </Panel>

            <Panel>
              <h2 className="font-head text-[23px] font-bold leading-[1.2] md:text-[25px]">My marks</h2>
              <p className="mb-2 text-[15px] text-[#3B4675]">Last {Math.max(st.trend.length, 1) === 1 ? 'test' : `${st.trend.length} tests`}, as a percentage of full marks</p>
              <TrendBars values={st.trend} labels={st.trendLabels} />
            </Panel>

            <Panel title="Results" action={<Link href="/dashboard/results" className="h5-link">All results</Link>}>
              <HistoryTable rows={attempts.slice(0, 5)} />
            </Panel>
          </div>

          <aside className="flex flex-col gap-[18px] md:gap-[22px]">
            <Panel
              title="Notifications"
              action={
                notifications.unread > 0 ? (
                  <button type="button" onClick={notifications.markAllRead} className="h5-link">
                    Mark all read
                  </button>
                ) : undefined
              }
            >
              {notif.length ? (
                <ul className="divide-y divide-[#DDE5F8]">
                  {notif.map((n, i) => (
                    <li key={i} className="py-3.5 first:pt-0 last:pb-0">
                      <Link href={n.link || '/dashboard/notices'} className="flex items-start gap-3.5 hover:underline">
                        <i className={cn('mt-[7px] h-[11px] w-[11px] shrink-0 rounded-full', n.unread ? n.dot : 'bg-[#B6C2E4]')} />
                        <span>
                          <strong className={cn(!n.unread && 'font-semibold')}>{n.text}</strong>
                          <span className="block text-[15px] text-[#3B4675]">{ago(n.when)}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[16px] text-[#3B4675]">Exam reminders, results and order updates appear here.</p>
              )}
            </Panel>

            <Panel title="Latest order" className="flex flex-col gap-3">
              {latestOrder ? (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <strong>{latestOrder.order_number}</strong>
                    <OrderStatusPill status={latestOrder.status} />
                  </div>
                  <p className="text-[#3B4675]">{latestOrder.items.map((i) => `${i.title}${i.quantity > 1 ? ` × ${i.quantity}` : ''}`).join(', ')}</p>
                  <Link href={`/dashboard/orders/${latestOrder.order_number}`} className="h5-btn h5-btn-white self-start border-[1.5px] border-[#8E9CC8] !shadow-none">
                    Track order
                  </Link>
                </>
              ) : (
                <>
                  <p className="text-[#3B4675]">You have not ordered a book set yet.</p>
                  <Link href="/books" className="h5-btn h5-btn-white self-start border-[1.5px] border-[#8E9CC8] !shadow-none">
                    See book sets
                  </Link>
                </>
              )}
            </Panel>
          </aside>
        </div>
      </DashBody>
      {action.dialog}
    </>
  );
}
