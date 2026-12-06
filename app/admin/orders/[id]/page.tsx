'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { toast } from 'sonner';
import apiClient from '@/lib/apiClient';
import { errorMessage } from '@/lib/data';
import { inr } from '@/lib/pinene';
import { AdminBody, AdminHeader, Field, FormCard } from '@/components/pa/admin';
import { ORDER_NEXT, ORDER_STATUS_LABEL, Order, OrderProgress, OrderStatus, OrderStatusPill, lineTotal } from '@/components/pa/orders';
import { Spinner } from '@/components/pa/Section';
import { cn } from '@/lib/utils';

const toWa = (p: string) => {
  const d = p.replace(/\D/g, '');
  return d.length === 10 ? `91${d}` : d;
};

const ACTION_LABEL: Record<OrderStatus, string> = {
  pending: 'Back to new',
  contacted: 'Mark contacted',
  confirmed: 'Confirm order',
  packed: 'Mark packed',
  shipped: 'Mark shipped',
  delivered: 'Mark delivered',
  cancelled: 'Cancel order',
};

const ACTION_HINT: Partial<Record<OrderStatus, string>> = {
  contacted: 'You have messaged the student about payment and delivery.',
  confirmed: 'Payment agreed. Stock is reserved now.',
  cancelled: 'Stock reserved for this order goes back to the store.',
};

export default function AdminOrderDetail() {
  const { id } = useParams<{ id: string }>();
  const [o, setO] = useState<Order | null>(null);
  const [error, setError] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');

  useEffect(() => {
    apiClient
      .get(`/admin/orders/${id}`)
      .then((r) => setO(r.data))
      .catch(() => setError(true));
  }, [id]);

  if (error) return <p className="px-8 py-16 text-center text-slate">Couldn&apos;t load this order.</p>;
  if (!o) return <div className="grid place-items-center py-24"><Spinner /></div>;

  const move = async (to: OrderStatus) => {
    if (to === 'cancelled' && !confirm(`Cancel order ${o.order_number}?`)) return;
    setBusy(to);
    try {
      const { data } = await apiClient.post(`/admin/orders/${o.id}/transition`, { to_status: to, note: note.trim() });
      setO(data);
      setNote('');
      toast.success(`Order ${ORDER_STATUS_LABEL[to].toLowerCase()}`);
    } catch (e) {
      toast.error(errorMessage(e, 'Could not update the order.'));
    } finally {
      setBusy('');
    }
  };

  const markPaid = async () => {
    setBusy('paid');
    try {
      const { data } = await apiClient.post(`/admin/orders/${o.id}/mark-paid`, { method: 'upi_manual' });
      setO(data);
      toast.success('Marked as paid');
    } catch (e) {
      toast.error(errorMessage(e, 'Could not mark it paid.'));
    } finally {
      setBusy('');
    }
  };

  const next = ORDER_NEXT[o.status] || [];
  const msg = `Hi ${o.name}, this is Pinene Academy about your order ${o.order_number} (${o.items.map((i) => `${i.title} × ${i.quantity}`).join(', ')}). Total: ${inr(Number(o.total))}.`;

  return (
    <>
      <AdminHeader title={o.order_number} back={{ href: '/admin/orders', label: 'Orders' }} sub={<OrderStatusPill status={o.status} />}>
        <a href={`https://wa.me/${toWa(o.whatsapp)}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer" className="btn btn-wa">
          Message on WhatsApp
        </a>
      </AdminHeader>
      <AdminBody className="grid grid-cols-[minmax(0,1fr)] gap-4 space-y-0 lg:grid-cols-[1.4fr_1fr]">
        <div className="min-w-0 space-y-4">
          {o.status !== 'cancelled' && (
            <FormCard title="Progress">
              <OrderProgress status={o.status} />
            </FormCard>
          )}
          <FormCard title="Books">
            <ul className="divide-y divide-line text-sm">
              {o.items.map((i) => (
                <li key={i.book_id} className="flex justify-between gap-3 py-2.5">
                  <span>
                    <b>{i.title}</b> × {i.quantity}
                  </span>
                  <span className="num">{inr(lineTotal(i))}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-2 space-y-1 border-t border-line pt-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate">Books</dt>
                <dd className="num">{inr(Number(o.subtotal))}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate">Delivery</dt>
                <dd>{Number(o.shipping_fee) ? inr(Number(o.shipping_fee)) : 'Free'}</dd>
              </div>
              <div className="flex justify-between font-semibold">
                <dt>Total</dt>
                <dd className="num">{inr(Number(o.total))}</dd>
              </div>
              <div className="flex items-center justify-between pt-1">
                <dt className="text-slate">Payment</dt>
                <dd className={cn('font-semibold', o.payment_status === 'paid' ? 'text-ok' : 'text-mustard-dark')}>
                  {o.payment_status === 'paid' ? `Paid${o.payment_method ? ` · ${o.payment_method.replace('_', ' ')}` : ''}` : o.payment_status === 'refunded' ? 'Refunded' : 'Not paid yet'}
                  {o.payment_status === 'unpaid' && o.status !== 'cancelled' && (
                    <button onClick={markPaid} disabled={!!busy} className="ml-3 text-[13px] text-teal underline">
                      Mark paid
                    </button>
                  )}
                </dd>
              </div>
            </dl>
          </FormCard>
          <FormCard title="History">
            <ol className="space-y-2 text-sm">
              {[...o.events].reverse().map((e, i) => (
                <li key={i} className="flex gap-3">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-teal" />
                  <span className="flex-1">
                    <b>{ORDER_STATUS_LABEL[e.to_status] || e.to_status}</b>
                    {e.note && <span className="text-slate"> – {e.note}</span>}
                    <span className="block text-[12px] text-slate">{new Date(e.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                  </span>
                </li>
              ))}
              {!o.events.some((e) => !e.from_status) && <li className="flex gap-3">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-line" />
                <span>
                  <b>Placed</b>
                  <span className="block text-[12px] text-slate">{new Date(o.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                </span>
              </li>}
            </ol>
          </FormCard>
        </div>
        <div className="space-y-4">
          <FormCard title="Next step">
            {next.length ? (
              <div className="space-y-3">
                <Field label="Note for the history (optional)">
                  <input className="field" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Paid by UPI, courier AWB 1234…" />
                </Field>
                {next.map((s) => (
                  <div key={s}>
                    <button onClick={() => move(s)} disabled={!!busy} className={cn('btn w-full', s === 'cancelled' ? 'btn-ghost text-live' : 'btn-teal')}>
                      {busy === s ? 'Saving…' : ACTION_LABEL[s]}
                    </button>
                    {ACTION_HINT[s] && <p className="mt-1 text-[12px] text-slate">{ACTION_HINT[s]}</p>}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate">{o.status === 'delivered' ? 'This order is complete.' : 'This order was cancelled.'}</p>
            )}
          </FormCard>
          <FormCard title="Deliver to">
            <p className="text-sm leading-relaxed">
              <b>{o.name}</b>
              <br />
              WhatsApp {o.whatsapp}
              {o.student && (
                <>
                  <br />
                  {o.student}
                </>
              )}
              <br />
              {o.address}
              <br />
              {o.city}
              {o.state && `, ${o.state}`} – {o.pin_code}
            </p>
            {o.note && <p className="mt-3 rounded-lg bg-paper p-3 text-[13px]">Note from student: {o.note}</p>}
          </FormCard>
        </div>
      </AdminBody>
    </>
  );
}
