'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import apiClient from '@/lib/apiClient';
import { Spinner, Unreachable, isUnreachable } from '@/components/pa/Section';
import { ApiNotice, Notice, fromApiNotice, noticeType } from '@/lib/pinene';
import { MathText } from '@/components/pa/MathText';
import { cn } from '@/lib/utils';

export default function NoticeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [n, setN] = useState<Notice | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    apiClient
      .get<ApiNotice>(`/notices/${id}`)
      .then((r) => setN(fromApiNotice(r.data)))
      .catch((err) => {
        setN(null);
        setFailed(isUnreachable(err));
      })
      .finally(() => setLoading(false));
  }, [id]);

  if (loading)
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <Spinner />
      </div>
    );

  if (failed) return <Unreachable what="this notice" />;

  return (
    <div className="container max-w-[720px] pb-24 pt-8 md:pt-12">
      <Link href="/notices" className="inline-flex items-center gap-1 text-sm font-semibold text-slate hover:text-ink">
        <ChevronLeft className="h-4 w-4" /> Notice board
      </Link>
      {n ? (
        <article className="pa-card mt-4 overflow-hidden">
          {n.image_url && (
            <a href={n.image_url} target="_blank" rel="noreferrer" className="block border-b border-line bg-paper-2" aria-label="Open the full poster">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={n.image_url} alt="" className="max-h-[70vh] w-full object-contain" />
            </a>
          )}
          <div className="p-6 md:p-8">
          <div className="flex items-center gap-3 text-[13px] text-slate">
            <span className={cn('tag', noticeType(n.category).cls)}>{noticeType(n.category).label}</span>
            {new Date(n.publish_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
          </div>
          <h1 className="mt-3 font-display text-[28px] font-bold leading-tight">{n.title}</h1>
          {n.short_description && <p className="mt-2 text-[16px] text-slate">{n.short_description}</p>}
          <MathText className="mt-6 max-w-[62ch] border-t border-line pt-6 leading-relaxed">{n.content}</MathText>
          {(n.attachment_url || n.cta_link) && (
            <div className="mt-6 flex flex-wrap gap-3">
              {n.cta_link && (
                <Link href={n.cta_link} className="btn btn-teal">
                  {n.cta_label || 'Open'}
                </Link>
              )}
              {n.attachment_url && (
                <a href={n.attachment_url} target="_blank" rel="noreferrer" className="btn btn-ghost">
                  Open attachment
                </a>
              )}
            </div>
          )}
          </div>
        </article>
      ) : (
        <div className="pa-card mt-4 p-10 text-center">
          <h1 className="font-display text-xl font-bold">This notice is no longer posted</h1>
          <p className="mt-1 text-sm text-slate">It may have expired. The notice board has the current announcements.</p>
        </div>
      )}
    </div>
  );
}
