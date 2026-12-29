'use client';

import Link from 'next/link';
import { useAuth } from '@/lib/AuthContext';
import { useNotices, useNotifications } from '@/lib/data';
import { dayMonth, noticeType } from '@/lib/pinene';
import { DashBody, DashHeader, Panel } from '@/components/pa/dash';
import { Spinner } from '@/components/pa/Section';
import { cn } from '@/lib/utils';

export default function StudentNoticesPage() {
  const { isAuthenticated } = useAuth();
  const { items, loading } = useNotices();
  const notif = useNotifications(isAuthenticated);
  return (
    <>
      <DashHeader title="Notices" sub="Your reminders and updates, plus the notice board." />
      <DashBody>
        <Panel
          title="For you"
          action={
            notif.unread > 0 && (
              <button onClick={notif.markAllRead} className="h5-link">
                Mark all read
              </button>
            )
          }
        >
          {notif.items.length ? (
            <ul className="divide-y divide-[#DDE5F8]">
              {notif.items.map((n) => (
                <li key={n.id}>
                  <Link href={n.link || '#'} onClick={() => !n.read_at && notif.markRead(n.id)} className="flex items-start gap-3.5 py-3.5 hover:underline">
                    <i className={cn('mt-[7px] h-[11px] w-[11px] shrink-0 rounded-full', n.read_at ? 'bg-[#B6C2E4]' : 'bg-[#D90A0A]')} />
                    <span className="flex-1">
                      <strong className={cn('block', n.read_at && 'font-semibold')}>{n.title}</strong>
                      {n.body && <span className="block text-[15px] text-[#3B4675]">{n.body}</span>}
                    </span>
                    <span className="shrink-0 text-[15px] text-[#3B4675]">
                      {new Date(n.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[16px] text-[#3B4675]">Exam reminders, results and order updates for you appear here.</p>
          )}
        </Panel>
        <Panel title="Notice board">
          {loading ? (
            <div className="grid place-items-center py-10"><Spinner /></div>
          ) : (
            <ul className="divide-y divide-[#DDE5F8]">
              {items.map((n) => {
                const { day, month } = dayMonth(n.publish_date);
                const t = noticeType(n.category);
                return (
                  <li key={n.id}>
                    <Link href={`/notices/${n.id}`} className="group flex flex-wrap items-center gap-3.5 py-3.5">
                      <span className="h5-dt">
                        <b>{day}</b>
                        {month}
                      </span>
                      <span className="min-w-[190px] flex-1">
                        <strong className="block text-[17px] leading-[1.3] group-hover:underline">{n.title}</strong>
                        <span className="text-[15px] text-[#3B4675]">{n.short_description}</span>
                      </span>
                      <span className={cn('h5-k', t.cls)}>{t.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </DashBody>
    </>
  );
}
