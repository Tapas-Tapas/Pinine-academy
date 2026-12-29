'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import apiClient from '@/lib/apiClient';
import { AdminNotice } from '@/lib/pinene';
import { NoticeForm } from '@/components/pa/NoticeForm';
import { Spinner } from '@/components/pa/Section';

export default function EditNoticePage() {
  const { id } = useParams<{ id: string }>();
  const [notice, setNotice] = useState<AdminNotice | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    apiClient
      .get(`/admin/notices/${id}`)
      .then((r) => setNotice(r.data))
      .catch(() => setError(true));
  }, [id]);

  if (error) return <p className="px-8 py-16 text-center text-h5-muted">Couldn&apos;t load this notice.</p>;
  if (!notice) return <div className="grid place-items-center py-24"><Spinner /></div>;
  return <NoticeForm notice={notice} />;
}
