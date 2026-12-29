'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import apiClient from '@/lib/apiClient';
import { errorMessage } from '@/lib/data';
import { AdminNotice, NOTICE_AUDIENCES, fromApiNotice, noticeType } from '@/lib/pinene';
import { AdminBody, AdminHeader, StatusPill } from '@/components/pa/admin';
import { ConfirmDelete } from '@/components/pa/ConfirmDelete';
import { MathText } from '@/components/pa/MathText';
import { Spinner } from '@/components/pa/Section';
import { cn } from '@/lib/utils';

const fmt = (iso: string) => new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

export default function AdminNoticeDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [n, setN] = useState<AdminNotice | null>(null);
  const [error, setError] = useState(false);
  const [del, setDel] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiClient
      .get(`/admin/notices/${id}`)
      .then((r) => setN(r.data))
      .catch(() => setError(true));
  }, [id]);

  if (error) return <p className="px-8 py-16 text-center text-h5-muted">Couldn&apos;t load this notice.</p>;
  if (!n) return <div className="grid place-items-center py-24"><Spinner /></div>;
  const t = noticeType(fromApiNotice(n).category);

  const publishNow = async () => {
    setBusy(true);
    try {
      const { data } = await apiClient.post(`/admin/notices/${n.id}/publish`, { at: null });
      setN(data);
      toast.success(n.publish_results ? 'Notice and results published' : 'Notice published');
    } catch (e) {
      toast.error(errorMessage(e, 'Could not publish the notice.'));
    } finally {
      setBusy(false);
    }
  };

  const audience = NOTICE_AUDIENCES.find((a) => a.value === n.audience)?.label || n.audience;

  return (
    <>
      <AdminHeader
        title={n.title}
        back={{ href: '/admin/notices', label: 'Notices' }}
        sub={
          <span className="flex flex-wrap gap-2">
            <span className={cn('h5-k', t.cls)}>{t.label}</span>
            <StatusPill status={n.status} />
            {n.pinned && <span className="h5-k bg-h5-red-soft text-h5-red">Pinned</span>}
            {n.show_on_home && <span className="h5-k bg-h5-yellow-soft text-h5-yellow-ink">On the home page</span>}
          </span>
        }
      >
        {n.status !== 'published' && (
          <button onClick={publishNow} disabled={busy} className="h5-btn h5-btn-line">
            {busy ? 'Publishing…' : 'Publish now'}
          </button>
        )}
        <Link href={`/admin/notices/${n.id}/edit`} className="h5-btn h5-btn-green">
          Edit notice
        </Link>
      </AdminHeader>
      <AdminBody>
        {n.last_error && <p className="rounded-lg bg-h5-red-soft px-3 py-2 text-[15px] text-h5-red">Last publish attempt failed: {n.last_error}</p>}
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            ['Status', n.status === 'published' && n.published_at ? `Published ${fmt(n.published_at)}` : n.status === 'scheduled' && n.publish_at ? `Goes out ${fmt(n.publish_at)}` : 'Draft'],
            ['Audience', audience + (n.audience_value ? ` · ${n.audience_value}` : '')],
            ['Delivery', [n.notify_in_app && 'In-app', n.notify_email && 'Email'].filter(Boolean).join(' + ') || 'Board only'],
            ['Linked exam', n.linked_exam ? `#${n.linked_exam}${n.publish_results ? ' · publishes results' : ''}` : 'None'],
          ].map(([k, v]) => (
            <div key={k} className="h5-box p-4">
              <dt className="text-[13px] text-h5-muted">{k}</dt>
              <dd className="font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
        <article className="h5-box overflow-hidden">
          {n.image_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={n.image_url} alt="Poster" className="max-h-[360px] w-full border-b border-h5-edge bg-h5-ice object-contain" />
          )}
          <div className="p-6">
          <p className="font-semibold">{n.summary}</p>
          <div className="mt-3 max-w-[70ch] leading-relaxed">
            <MathText>{n.body}</MathText>
          </div>
          {(n.attachment_url || n.cta_label) && (
            <div className="mt-4 flex flex-wrap gap-2">
              {n.attachment_url && (
                <a href={n.attachment_url} target="_blank" rel="noreferrer" className="h5-btn h5-btn-line h5-btn-sm">
                  Open attachment
                </a>
              )}
              {n.cta_label && <span className="h5-btn h5-btn-green h5-btn-sm pointer-events-none">{n.cta_label}</span>}
            </div>
          )}
          </div>
        </article>
        <button onClick={() => setDel(true)} className="text-[15px] font-semibold text-h5-red">
          Delete this notice
        </button>
      </AdminBody>
      <ConfirmDelete
        open={del}
        onOpenChange={setDel}
        title="Delete this notice?"
        body={<>It comes off the notice board straight away.</>}
        confirmLabel="Delete notice"
        onConfirm={async () => {
          try {
            await apiClient.delete(`/admin/notices/${n.id}`);
            toast.success('Notice deleted');
            router.push('/admin/notices');
          } catch (e) {
            toast.error(errorMessage(e, 'Could not delete the notice.'));
          }
        }}
      />
    </>
  );
}
