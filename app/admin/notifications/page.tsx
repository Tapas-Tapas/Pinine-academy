'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import apiClient from '@/lib/apiClient';
import { activityText, AdminBody, AdminHeader, Table, Td } from '@/components/pa/admin';
import { StatTile } from '@/components/pa/dash';
import { Spinner } from '@/components/pa/Section';

interface Entry {
  actor: string | null;
  action: string;
  target_type: string;
  target_id: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  created_at: string;
}

const TYPES = ['', 'exam', 'question', 'notice', 'book', 'order', 'user', 'attempt'];

export default function EmailActivityPage() {
  const [health, setHealth] = useState<Record<string, number> | null>(null);
  const [log, setLog] = useState<Entry[] | null>(null);
  const [type, setType] = useState('');
  const [error, setError] = useState(false);

  useEffect(() => {
    apiClient
      .get('/admin/email-health')
      .then((r) => setHealth(r.data))
      .catch(() => setError(true));
  }, []);

  useEffect(() => {
    setLog(null);
    apiClient
      .get(`/admin/audit-log${type ? `?target_type=${type}` : ''}`)
      .then((r) => setLog(r.data))
      .catch(() => {
        setLog([]);
        setError(true);
      });
  }, [type]);

  const n = (k: string) => health?.[k] ?? 0;

  return (
    <>
      <AdminHeader title="Email & activity" sub="Whether notification emails are going out, and every change made in the admin.">
        <Link href="/admin/notices/create" className="btn btn-teal">
          Send a notice
        </Link>
      </AdminHeader>
      <AdminBody>
        {error && <p className="rounded-lg bg-live-soft px-3 py-2 text-sm text-live">Could not load everything. Check that the backend is running.</p>}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label="Emails sent" value={health ? n('sent') : '—'} />
          <StatTile label="Waiting to send" value={health ? n('pending') : '—'} sub={n('pending') ? 'Sent by the background job' : undefined} subTone="slate" />
          <StatTile label="Failed" value={health ? n('failed') : '—'} sub={n('failed') ? 'Check the email settings on the server' : undefined} subTone="mustard" />
          <StatTile label="In-app only" value={health ? n('skip') : '—'} subTone="slate" />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-[17px] font-semibold">Admin activity</h2>
          <select className="field w-44" value={type} onChange={(e) => setType(e.target.value)} aria-label="Filter by kind">
            {TYPES.map((t) => (
              <option key={t} value={t}>
                {t ? t[0].toUpperCase() + t.slice(1) + 's' : 'Everything'}
              </option>
            ))}
          </select>
        </div>
        {!log ? (
          <div className="grid place-items-center py-12">
            <Spinner />
          </div>
        ) : (
          <Table head={['What', 'Who', 'When']}>
            {log.map((e, i) => (
              <tr key={i}>
                <Td>
                  <span className="font-semibold">{activityText(e)}</span>
                  {e.after && Object.keys(e.after).length <= 4 && (
                    <span className="block max-w-[60ch] truncate text-[12px] text-slate">
                      {Object.entries(e.after)
                        .map(([k, v]) => `${k.replace(/_/g, ' ')}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
                        .join(' · ')}
                    </span>
                  )}
                </Td>
                <Td className="whitespace-nowrap">{e.actor || 'System'}</Td>
                <Td className="whitespace-nowrap">{new Date(e.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</Td>
              </tr>
            ))}
            {!log.length && (
              <tr>
                <Td className="py-8 text-center text-slate">No changes recorded yet.</Td>
              </tr>
            )}
          </Table>
        )}
      </AdminBody>
    </>
  );
}
