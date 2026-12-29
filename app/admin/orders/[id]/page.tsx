'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { toast } from 'sonner';
import apiClient from '@/lib/apiClient';
import { errorMessage } from '@/lib/data';
import { inr } from '@/lib/pinene';
import { AdminBody, AdminHeader, Field, FormCard } from '@/components/pa/admin';
import { ORDER_NEXT, ORDER_STATUS_LABEL, Order, OrderProgress, OrderStatus, OrderStatusPill, OrderTimeline, advanceText, lineTotal } from '@/components/pa/orders';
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
  const [update, setUpdate] = useState('');
  const [courier, setCourier] = useState({ courier: '', tracking_number: '', tracking_url: '' });

  /** Courier fields are reset only on first load and after saving them, so typing there is never lost. */
  const load = (data: Order, resetCourier = false) => {
    setO(data);
    if (resetCourier) setCourier({ courier: data.courier || '', tracking_number: data.tracking_number || '', tracking_url: data.tracking_url || '' });
  };

  useEffect(() => {
    apiClient
      .get(`/admin/orders/${id}`)
      .then((r) => load(r.data, true))
      .catch(() => setError(true));
  }, [id]);

  if (error) return <p className="px-8 py-16 text-center text-h5-muted">Couldn&apos;t load this order.</p>;
  if (!o) return <div className="grid place-items-center py-24"><Spinner /></div>;

  const move = async (to: OrderStatus) => {
    if (to === 'cancelled' && !confirm(`Cancel order ${o.order_number}?`)) return;
    setBusy(to);
    try {
      const { data } = await apiClient.post(`/admin/orders/${o.id}/transition`, { to_status: to, note: note.trim() });
      load(data);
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
      load(data);
      toast.success('Marked as paid');
    } catch (e) {
      toast.error(errorMessage(e, 'Could not mark it paid.'));
    } finally {
      setBusy('');
    }
  };

  const postUpdate = async (kind: 'note' | 'courier') => {
    setBusy(kind);
    try {
      const body = kind === 'note' ? { note: update.trim() } : courier;
      const { data } = await apiClient.post(`/admin/orders/${o.id}/update`, body);
      load(data, kind === 'courier');
      if (kind === 'note') setUpdate('');
      toast.success(kind === 'note' ? 'Update sent to the student' : 'Courier details saved');
    } catch (e) {
      toast.error(errorMessage(e, 'Could not save the update.'));
    } finally {
      setBusy('');
    }
  };

  const courierChanged =
    courier.courier.trim() !== (o.courier || '') ||
    courier.tracking_number.trim() !== (o.tracking_number || '') ||
    courier.tracking_url.trim() !== (o.tracking_url || '');
  const next = ORDER_NEXT[o.status] || [];
  const msg = `Hi ${o.name}, this is Pinene Academy about your order ${o.order_number} (${o.items.map((i) => `${i.title} × ${i.quantity}`).join(', ')}). Total: ${inr(Number(o.total))}.`;

  return (
    <>
      <AdminHeader title={o.order_number} back={{ href: '/admin/orders', label: 'Orders' }} sub={<OrderStatusPill status={o.status} />}>
        <a href={`https://wa.me/${toWa(o.whatsapp)}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer" className="h5-btn h5-btn-wa">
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
            <ul className="divide-y divide-h5-edge text-[15px]">
              {o.items.map((i) => (
                <li key={i.book_set_id ? `s${i.book_set_id}` : `b${i.book_id}`} className="flex justify-between gap-3 py-2.5">
                  <span>
                    <b>{i.title}</b> × {i.quantity}
                  </span>
                  <span className="num">{inr(lineTotal(i))}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-2 space-y-1 border-t border-h5-edge pt-3 text-[15px]">
              <div className="flex justify-between">
                <dt className="text-h5-muted">Books</dt>
                <dd className="num">{inr(Number(o.subtotal))}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-h5-muted">Delivery</dt>
                <dd>{Number(o.shipping_fee) ? inr(Number(o.shipping_fee)) : 'Free'}</dd>
              </div>
              <div className="flex justify-between font-semibold">
                <dt>Total</dt>
                <dd className="num">{inr(Number(o.total))}</dd>
              </div>
              {advanceText(o) && (
                <div className="flex justify-between gap-3">
                  <dt className="text-h5-muted">Advance</dt>
                  <dd className="num text-right">{advanceText(o)}</dd>
                </div>
              )}
              <div className="flex items-center justify-between pt-1">
                <dt className="text-h5-muted">Payment</dt>
                <dd className={cn('font-semibold', o.payment_status === 'paid' ? 'text-h5-green' : 'text-h5-yellow-ink')}>
                  {o.payment_status === 'paid' ? `Paid${o.payment_method ? ` · ${o.payment_method.replace('_', ' ')}` : ''}` : o.payment_status === 'refunded' ? 'Refunded' : 'Not paid yet'}
                  {o.payment_status === 'unpaid' && o.status !== 'cancelled' && (
                    <button onClick={markPaid} disabled={!!busy} className="ml-3 text-[14px] text-h5-blue underline font-bold">
                      Mark paid
                    </button>
                  )}
                </dd>
              </div>
            </dl>
          </FormCard>
          <FormCard title="History" hint="The student sees this list on their order page.">
            <OrderTimeline order={o} />
          </FormCard>
        </div>
        <div className="space-y-4">
          <FormCard title="Next step">
            {next.length ? (
              <div className="space-y-3">
                <Field label="Note for the history (optional)">
                  <input className="h5-input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Paid by UPI, courier AWB 1234…" />
                </Field>
                {next.map((s) => (
                  <div key={s}>
                    <button onClick={() => move(s)} disabled={!!busy} className={cn('h5-btn w-full', s === 'cancelled' ? 'h5-btn-line text-h5-red' : 'h5-btn-green')}>
                      {busy === s ? 'Saving…' : ACTION_LABEL[s]}
                    </button>
                    {ACTION_HINT[s] && <p className="mt-1 text-[13px] text-h5-muted">{ACTION_HINT[s]}</p>}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[15px] text-h5-muted">{o.status === 'delivered' ? 'This order is complete.' : 'This order was cancelled.'}</p>
            )}
          </FormCard>
          {o.status !== 'cancelled' && (
            <FormCard title="Post an update" hint="For news that isn't a status change. The student gets a notification.">
              <div className="space-y-3">
                <textarea
                  className="h5-input min-h-[84px]"
                  value={update}
                  onChange={(e) => setUpdate(e.target.value)}
                  maxLength={300}
                  placeholder="Book 3 is reprinting, so the set ships on Monday."
                  aria-label="Update for the student"
                />
                <button onClick={() => postUpdate('note')} disabled={!!busy || !update.trim()} className="h5-btn h5-btn-green w-full">
                  {busy === 'note' ? 'Sending…' : 'Send update'}
                </button>
              </div>
            </FormCard>
          )}
          {o.status !== 'cancelled' && (
            <FormCard title="Courier details" hint="Shown to the student with a Track parcel button. Saving them the first time also emails the student.">
              <div className="space-y-3">
                <Field label="Courier">
                  <input className="h5-input" value={courier.courier} maxLength={60} placeholder="India Post, DTDC…" onChange={(e) => setCourier({ ...courier, courier: e.target.value })} />
                </Field>
                <Field label="Tracking number">
                  <input className="h5-input" value={courier.tracking_number} maxLength={60} onChange={(e) => setCourier({ ...courier, tracking_number: e.target.value })} />
                </Field>
                <Field label="Tracking link (optional)">
                  <input className="h5-input" type="url" inputMode="url" value={courier.tracking_url} maxLength={300} placeholder="https://" onChange={(e) => setCourier({ ...courier, tracking_url: e.target.value })} />
                </Field>
                <button onClick={() => postUpdate('courier')} disabled={!!busy || !courierChanged} className="h5-btn h5-btn-line w-full">
                  {busy === 'courier' ? 'Saving…' : 'Save courier details'}
                </button>
              </div>
            </FormCard>
          )}
          <FormCard title="Deliver to">
            <p className="text-[15px] leading-relaxed">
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
            {o.note && <p className="mt-3 rounded-lg bg-h5-soft p-3 text-[14px]">Note from student: {o.note}</p>}
          </FormCard>
        </div>
      </AdminBody>
    </>
  );
}
