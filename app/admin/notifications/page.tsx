'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Mail } from 'lucide-react';
import { toast } from 'sonner';
import apiClient, { errorMessage } from '@/lib/apiClient';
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

interface Setup {
  from: string;
  sending: 'smtp' | 'console' | 'not_set';
  host: string;
}

/** Where emails come from, and a way to check the settings work before a notice goes out. */
function SendingFrom() {
  const [setup, setSetup] = useState<Setup | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    apiClient.get('/admin/email-test').then((r) => setSetup(r.data)).catch(() => {});
  }, []);
  const test = async () => {
    setBusy(true);
    try {
      const { data } = await apiClient.post('/admin/email-test');
      toast.success('Test email sent', {
        description: data.sending === 'console' ? 'Email is in test mode: it was printed in the backend terminal, not delivered.' : `Check the inbox of ${data.to}.`,
      });
    } catch (e) {
      toast.error(errorMessage(e, 'The test email could not be sent.'));
    } finally {
      setBusy(false);
    }
  };
  if (!setup) return null;
  const note =
    setup.sending === 'smtp'
      ? `Sent through ${setup.host}. Gmail allows about 500 emails a day; the rest go out the next day.`
      : setup.sending === 'console'
        ? 'Test mode: emails are printed in the backend terminal and not delivered. Set the EMAIL_* settings in backend/.env to send them.'
        : 'Email is not set up. Add the EMAIL_* settings to backend/.env.';
  return (
    <section className="h5-box flex flex-wrap items-center gap-4 p-4">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-h5-green-soft text-h5-green">
        <Mail className="h-5 w-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[14px] text-h5-muted">Emails are sent from</p>
        <p className="break-all font-semibold">{setup.from}</p>
        <p className={setup.sending === 'smtp' ? 'mt-0.5 text-[13px] text-h5-muted' : 'mt-0.5 text-[13px] font-semibold text-h5-yellow-ink'}>{note}</p>
      </div>
      <button onClick={test} disabled={busy || setup.sending === 'not_set'} className="h5-btn h5-btn-line shrink-0">
        {busy ? 'Sending…' : 'Send me a test email'}
      </button>
    </section>
  );
}

const TYPES: [string, string][] = [
  ['', 'Everything'],
  ['exam', 'Exams'],
  ['question', 'Questions'],
  ['notice', 'Notices'],
  ['book', 'Books'],
  ['order', 'Orders'],
  ['user', 'Students'],
  ['attempt', 'Test attempts'],
];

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
        <Link href="/admin/notices/create" className="h5-btn h5-btn-green">
          Send a notice
        </Link>
      </AdminHeader>
      <AdminBody>
        {error && <p className="rounded-lg bg-h5-red-soft px-3 py-2 text-[15px] text-h5-red">Could not load everything. Check that the backend is running.</p>}
        <SendingFrom />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile tone="teal" label="Emails sent" value={health ? n('sent') : '—'} />
          <StatTile tone="mustard" label="Waiting to send" value={health ? n('pending') : '—'} sub={n('pending') ? 'Sent by the background job' : undefined} subTone="slate" />
          <StatTile tone="rose" label="Failed" value={health ? n('failed') : '—'} sub={n('failed') ? 'Check the email settings on the server' : undefined} subTone="mustard" />
          <StatTile tone="plain" label="In-app only" value={health ? n('skip') : '—'} subTone="slate" />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-head text-[18px] font-semibold">Admin activity</h2>
          <select className="h5-input w-44" value={type} onChange={(e) => setType(e.target.value)} aria-label="Filter by kind">
            {TYPES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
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
                    <span className="block max-w-[60ch] truncate text-[13px] text-h5-muted">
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
                <Td className="py-8 text-center text-h5-muted">No changes recorded yet.</Td>
              </tr>
            )}
          </Table>
        )}
      </AdminBody>
    </>
  );
}
