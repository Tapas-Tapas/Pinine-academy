'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { toast } from 'sonner';
import apiClient from '@/lib/apiClient';
import { errorMessage, useList } from '@/lib/data';
import { AdminNotice, fromApiNotice, noticeType } from '@/lib/pinene';
import { AdminBody, AdminHeader, StatusPill, Table, Td } from '@/components/pa/admin';
import { ConfirmDelete } from '@/components/pa/ConfirmDelete';
import { Spinner } from '@/components/pa/Section';
import { cn } from '@/lib/utils';

const TABS = [
  ['All', ''],
  ['Published', 'published'],
  ['Scheduled', 'scheduled'],
  ['Drafts', 'draft'],
] as const;

const when = (n: AdminNotice) => {
  const iso = n.published_at || n.publish_at;
  return iso ? new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—';
};

export default function AdminNoticesPage() {
  const { items, setItems, loading, error } = useList<AdminNotice>('/admin/notices?page_size=100');
  const [tab, setTab] = useState<string>('');
  const [q, setQ] = useState('');
  const [deleting, setDeleting] = useState<AdminNotice | null>(null);

  const list = items.filter((n) => (!tab || n.status === tab) && (!q || n.title.toLowerCase().includes(q.toLowerCase())));

  const remove = async () => {
    if (!deleting) return;
    try {
      await apiClient.delete(`/admin/notices/${deleting.id}`);
      setItems(items.filter((x) => x.id !== deleting.id));
      toast.success('Notice deleted');
      setDeleting(null);
    } catch (e) {
      toast.error(errorMessage(e, 'Could not delete the notice.'));
    }
  };

  return (
    <>
      <AdminHeader title="Notices" sub="Schedules, results and announcements on the notice board.">
        <Link href="/admin/notices/create" className="h5-btn h5-btn-green">
          New notice
        </Link>
      </AdminHeader>
      <AdminBody>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="h5-tabs max-w-full self-start overflow-x-auto">
            {TABS.map(([label, v]) => (
              <button key={label} data-active={tab === v} onClick={() => setTab(v)}>
                {label}
              </button>
            ))}
          </div>
          <label className="relative">
            <span className="sr-only">Search notices</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-h5-muted" />
            <input className="h5-input w-full pl-9 sm:w-64" placeholder="Search notices" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
        {error && <p className="rounded-lg bg-h5-red-soft px-3 py-2 text-[15px] text-h5-red">Could not load notices. Check that the backend is running.</p>}
        {loading ? (
          <div className="grid place-items-center py-16">
            <Spinner />
          </div>
        ) : (
          <Table head={['Notice', 'Type', 'Published / scheduled', 'Status', { label: '', className: 'text-right' }]}>
            {list.map((n) => {
              const t = noticeType(fromApiNotice(n).category);
              return (
                <tr key={n.id}>
                  <Td>
                    <Link href={`/admin/notices/${n.id}`} className="font-bold hover:text-h5-blue">
                      {n.pinned && <span className="mr-1 text-h5-red">Pinned ·</span>}
                      {n.title}
                    </Link>
                    <span className="block max-w-md truncate text-[13px] text-h5-muted">{n.summary}</span>
                  </Td>
                  <Td>
                    <span className={cn('h5-k', t.cls)}>{t.label}</span>
                  </Td>
                  <Td className="whitespace-nowrap">{when(n)}</Td>
                  <Td>
                    <StatusPill status={n.status} />
                    {n.last_error && <span className="mt-1 block text-[12px] text-h5-red">{n.last_error}</span>}
                  </Td>
                  <Td className="whitespace-nowrap text-right text-[14px] font-semibold">
                    <Link href={`/admin/notices/${n.id}/edit`} className="mr-3 text-h5-blue font-bold">
                      Edit
                    </Link>
                    <button onClick={() => setDeleting(n)} className="text-h5-red">
                      Delete
                    </button>
                  </Td>
                </tr>
              );
            })}
            {!list.length && (
              <tr>
                <Td className="py-10 text-center text-h5-muted">{items.length ? 'No notices match this filter.' : 'No notices yet.'}</Td>
              </tr>
            )}
          </Table>
        )}
      </AdminBody>
      <ConfirmDelete
        open={!!deleting}
        onOpenChange={(v) => !v && setDeleting(null)}
        title="Delete this notice?"
        body={
          <>
            <b className="text-h5-text">{deleting?.title}</b> comes off the notice board straight away. Notifications already sent stay with students.
          </>
        }
        confirmLabel="Delete notice"
        onConfirm={remove}
      />
    </>
  );
}
