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
    <div className="mx-auto w-full px-4 md:px-[26px] max-w-[720px] pb-24 pt-8 md:pt-12">
      <Link href="/notices" className="inline-flex items-center gap-1 text-[15px] font-semibold text-h5-muted hover:text-h5-text">
        <ChevronLeft className="h-4 w-4" /> Notice board
      </Link>
      {n ? (
        <article className="h5-box mt-4 overflow-hidden">
          {n.image_url && (
            <a href={n.image_url} target="_blank" rel="noreferrer" className="block border-b border-h5-edge bg-h5-ice" aria-label="Open the full poster">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={n.image_url} alt="" className="max-h-[70vh] w-full object-contain" />
            </a>
          )}
          <div className="p-6 md:p-8">
          <div className="flex items-center gap-3 text-[14px] text-h5-muted">
            <span className={cn('h5-k', noticeType(n.category).cls)}>{noticeType(n.category).label}</span>
            {new Date(n.publish_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
          </div>
          <h1 className="mt-3 font-head text-[28px] font-bold leading-tight">{n.title}</h1>
          {n.short_description && <p className="mt-2 text-[17px] text-h5-muted">{n.short_description}</p>}
          <MathText className="mt-6 max-w-[62ch] border-t border-h5-edge pt-6 leading-relaxed">{n.content}</MathText>
          {(n.attachment_url || n.cta_link) && (
            <div className="mt-6 flex flex-wrap gap-3">
              {n.cta_link && (
                <Link href={n.cta_link} className="h5-btn h5-btn-green">
                  {n.cta_label || 'Open'}
                </Link>
              )}
              {n.attachment_url && (
                <a href={n.attachment_url} target="_blank" rel="noreferrer" className="h5-btn h5-btn-line">
                  Open attachment
                </a>
              )}
            </div>
          )}
          </div>
        </article>
      ) : (
        <div className="h5-box mt-4 p-10 text-center">
          <h1 className="font-head text-xl font-bold">This notice is no longer posted</h1>
          <p className="mt-1 text-[15px] text-h5-muted">It may have expired. The notice board has the current announcements.</p>
        </div>
      )}
    </div>
  );
}
