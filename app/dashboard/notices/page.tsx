'use client';

import Link from 'next/link';
import { useAuth } from '@/lib/AuthContext';
import { useNotices, useNotifications } from '@/lib/data';
import { dayMonth, noticeType } from '@/lib/pinene';
import { DashHeader, Panel } from '@/components/pa/dash';
import { Spinner } from '@/components/pa/Section';
import { cn } from '@/lib/utils';

export default function StudentNoticesPage() {
  const { isAuthenticated } = useAuth();
  const { items, loading } = useNotices();
  const notif = useNotifications(isAuthenticated);
  return (
    <>
      <DashHeader title="Notices" sub="Your reminders and updates, plus the notice board." />
      <div className="space-y-4 px-4 pt-6 md:px-8">
        <Panel
          title="For you"
          action={
            notif.unread > 0 && (
              <button onClick={notif.markAllRead} className="text-sm font-semibold text-teal">
                Mark all as read
              </button>
            )
          }
        >
          {notif.items.length ? (
            <ul className="divide-y divide-line">
              {notif.items.map((n) => (
                <li key={n.id}>
                  <Link href={n.link || '#'} onClick={() => !n.read_at && notif.markRead(n.id)} className="flex items-start gap-3 py-3 hover:text-teal">
                    <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.read_at ? 'bg-line' : 'bg-live')} />
                    <span className="flex-1">
                      <span className={cn('block text-[14px]', n.read_at ? 'font-medium text-slate' : 'font-semibold')}>{n.title}</span>
                      {n.body && <span className="block text-[13px] text-slate">{n.body}</span>}
                    </span>
                    <span className="shrink-0 text-[12px] text-slate">
                      {new Date(n.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-4 text-sm text-slate">Exam reminders, results and order updates for you appear here.</p>
          )}
        </Panel>
        <Panel title="Notice board">
          {loading ? (
            <div className="grid place-items-center py-10"><Spinner /></div>
          ) : (
            <ul className="divide-y divide-line">
              {items.map((n) => {
                const { day, month } = dayMonth(n.publish_date);
                const t = noticeType(n.category);
                return (
                  <li key={n.id}>
                    <Link href={`/notices/${n.id}`} className="flex items-start gap-4 py-3.5 hover:text-teal">
                      <span className="w-9 text-center leading-none">
                        <span className="block font-display text-lg font-semibold">{day}</span>
                        <span className="text-[10px] font-semibold text-slate">{month}</span>
                      </span>
                      <span className="flex-1">
                        <span className="block text-[14px] font-semibold">{n.title}</span>
                        <span className="text-[13px] text-slate">{n.short_description}</span>
                      </span>
                      <span className={cn('tag', t.cls)}>{t.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
