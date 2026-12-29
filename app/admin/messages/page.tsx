'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import apiClient from '@/lib/apiClient';
import { errorMessage, useList } from '@/lib/data';
import { AdminBody, AdminHeader } from '@/components/pa/admin';
import { Spinner } from '@/components/pa/Section';
import { cn } from '@/lib/utils';

interface Message {
  id: number;
  name: string;
  phone: string;
  email: string;
  topic: string;
  sender_role: string;
  order_number: string;
  message: string;
  handled: boolean;
  created_at: string;
}

const TOPIC: Record<string, string> = {
  order: 'Book order',
  exam: 'Mock test or result',
  bulk: 'Bulk order',
  account: 'Account',
  other: 'Other',
};
const ROLE: Record<string, string> = { student: 'Student', parent: 'Parent', teacher: 'Teacher / school' };

const toWa = (p: string) => {
  const d = p.replace(/\D/g, '');
  return d.length === 10 ? `91${d}` : d;
};

export default function MessagesPage() {
  const [show, setShow] = useState<'false' | 'true' | ''>('false');
  const { items, setItems, loading, error } = useList<Message>(`/admin/contact-messages?page_size=100${show ? `&handled=${show}` : ''}`);

  const mark = async (m: Message, handled: boolean) => {
    try {
      await apiClient.patch(`/admin/contact-messages/${m.id}`, { handled });
      setItems(show ? items.filter((x) => x.id !== m.id) : items.map((x) => (x.id === m.id ? { ...x, handled } : x)));
      toast.success(handled ? 'Marked answered' : 'Moved back to open');
    } catch (e) {
      toast.error(errorMessage(e, 'Could not update the message.'));
    }
  };

  return (
    <>
      <AdminHeader title="Messages" sub="Sent from the contact page. Reply by WhatsApp, phone or email, then mark answered." />
      <AdminBody>
        <div className="h5-tabs self-start">
          {(
            [
              ['false', 'Open'],
              ['true', 'Answered'],
              ['', 'All'],
            ] as const
          ).map(([v, l]) => (
            <button key={l} data-active={show === v} onClick={() => setShow(v)}>
              {l}
            </button>
          ))}
        </div>
        {error && <p className="rounded-lg bg-h5-red-soft px-3 py-2 text-[15px] text-h5-red">Could not load messages. Check that the backend is running.</p>}
        {loading ? (
          <div className="grid place-items-center py-16">
            <Spinner />
          </div>
        ) : items.length ? (
          <ul className="space-y-3">
            {items.map((m) => (
              <li key={m.id} className={cn('h5-box p-5', m.handled && 'opacity-70')}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">
                      {m.name} <span className="font-normal text-h5-muted">· {ROLE[m.sender_role] || m.sender_role}</span>
                    </p>
                    <p className="text-[14px] text-h5-muted">
                      {TOPIC[m.topic] || m.topic}
                      {m.order_number && ` · order ${m.order_number}`} · {new Date(m.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {m.phone && (
                      <a className="h5-btn h5-btn-wa h5-btn-sm" target="_blank" rel="noreferrer" href={`https://wa.me/${toWa(m.phone)}?text=${encodeURIComponent(`Hi ${m.name}, this is Pinene Academy replying to your message.`)}`}>
                        WhatsApp
                      </a>
                    )}
                    {m.email && (
                      <a className="h5-btn h5-btn-line h5-btn-sm" href={`mailto:${m.email}?subject=${encodeURIComponent('Re: your message to Pinene Academy')}`}>
                        Email
                      </a>
                    )}
                    <button className="h5-btn h5-btn-line h5-btn-sm" onClick={() => mark(m, !m.handled)}>
                      {m.handled ? 'Reopen' : 'Mark answered'}
                    </button>
                  </div>
                </div>
                <p className="mt-3 max-w-[75ch] whitespace-pre-line text-[15px] leading-relaxed">{m.message}</p>
                <p className="mt-2 text-[13px] text-h5-muted">{[m.phone, m.email].filter(Boolean).join(' · ')}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-10 text-center text-[15px] text-h5-muted">{show === 'false' ? 'No open messages. Everything is answered.' : 'No messages yet.'}</p>
        )}
      </AdminBody>
    </>
  );
}
