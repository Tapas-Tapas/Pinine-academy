'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ChevronLeft, Copy, ExternalLink, Truck } from 'lucide-react';
import { toast } from 'sonner';
import apiClient from '@/lib/apiClient';
import { errorMessage } from '@/lib/data';
import { inr, whatsappLink } from '@/lib/pinene';
import { Panel } from '@/components/pa/dash';
import { Order, OrderProgress, OrderStatusPill, OrderTimeline, lineTotal, studentCanCancel } from '@/components/pa/orders';
import { Modal } from '@/components/pa/Modal';
import { Spinner } from '@/components/pa/Section';

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [o, setO] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiClient
      .get(`/orders/${encodeURIComponent(id)}`)
      .then((r) => setO(r.data))
      .catch(() => setO(null))
      .finally(() => setLoading(false));
  }, [id]);

  const cancel = async () => {
    if (!o) return;
    setBusy(true);
    try {
      const r = await apiClient.post(`/orders/${encodeURIComponent(o.order_number)}/cancel`);
      setO(r.data);
      toast.success(`Order ${o.order_number} cancelled`);
      setConfirm(false);
    } catch (e) {
      toast.error(errorMessage(e, 'This order can no longer be cancelled.'));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <div className="grid place-items-center py-24"><Spinner /></div>;
  if (!o)
    return (
      <div className="px-4 py-16 text-center md:px-8">
        <p className="font-display text-xl font-semibold">We couldn&apos;t find that order</p>
        <Link href="/dashboard/orders" className="btn btn-teal mt-4">All orders</Link>
      </div>
    );

  const cancellable = studentCanCancel(o.status);

  return (
    <div className="space-y-4 px-4 pt-6 md:px-8 md:pt-8">
      <Link href="/dashboard/orders" className="inline-flex items-center gap-1 text-sm font-semibold text-slate hover:text-ink">
        <ChevronLeft className="h-4 w-4" /> Book orders
      </Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-[26px] font-bold">{o.order_number}</h1>
        <OrderStatusPill status={o.status} />
      </div>
      <Panel>
        <OrderProgress status={o.status} />
        {(o.courier || o.tracking_number || o.tracking_url) && o.status !== 'cancelled' && (
          <div className="mt-5 flex gap-3 rounded-xl bg-teal-soft p-4">
            <Truck className="mt-0.5 h-5 w-5 shrink-0 text-teal" aria-hidden />
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-semibold">{o.courier ? `Sent with ${o.courier}` : 'Sent by courier'}</p>
              {o.tracking_number && (
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-slate">
                  Tracking number
                  <span className="num break-all font-semibold text-ink">{o.tracking_number}</span>
                  <button
                    onClick={() => navigator.clipboard?.writeText(o.tracking_number).then(() => toast.success('Tracking number copied'))}
                    className="rounded p-1 text-teal hover:bg-white"
                    aria-label="Copy tracking number"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </p>
              )}
              {o.tracking_url && (
                <a href={o.tracking_url} target="_blank" rel="noreferrer noopener" className="btn btn-teal btn-sm mt-3">
                  Track parcel <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                </a>
              )}
            </div>
          </div>
        )}
        <div className="mt-5 border-t border-line pt-4">
          <OrderTimeline order={o} />
        </div>
      </Panel>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Panel title="Books">
          <ul className="divide-y divide-line text-sm">
            {o.items.map((i) => (
              <li key={i.book_id} className="flex justify-between py-3">
                <span>
                  <b>{i.title}</b> × {i.quantity}
                  <span className="block text-[12px] text-slate">{inr(i.unit_price)} each</span>
                </span>
                <span className="num">{inr(lineTotal(i))}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-2 space-y-1.5 border-t border-line pt-3 text-sm">
            <div className="flex justify-between"><dt className="text-slate">Books</dt><dd className="num">{inr(o.subtotal)}</dd></div>
            <div className="flex justify-between"><dt className="text-slate">Delivery</dt><dd>{Number(o.shipping_fee) ? inr(o.shipping_fee) : 'Free'}</dd></div>
            <div className="flex justify-between text-base font-semibold"><dt>Total</dt><dd className="num">{inr(o.total)}</dd></div>
          </dl>
        </Panel>
        <Panel title="Delivery to">
          <p className="text-sm leading-relaxed">
            <b>{o.name}</b>
            <br />
            {o.address}
            <br />
            {o.city}
            {o.state && `, ${o.state}`} – {o.pin_code}
            <br />
            {o.whatsapp}
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <a href={whatsappLink(`Hi, I have a question about order ${o.order_number}.`)} target="_blank" rel="noreferrer" className="btn btn-wa btn-sm">
              Ask on WhatsApp
            </a>
            {cancellable && (
              <button onClick={() => setConfirm(true)} className="btn btn-ghost btn-sm text-live">
                Cancel order
              </button>
            )}
          </div>
        </Panel>
      </div>
      <Modal open={confirm} onOpenChange={setConfirm} title={`Cancel ${o.order_number}?`}>
        <p className="text-sm text-slate">We won&apos;t ship this order. You can&apos;t undo this.</p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button onClick={() => setConfirm(false)} className="btn btn-ghost btn-lg">Keep order</button>
          <button onClick={cancel} disabled={busy} className="btn btn-danger btn-lg">{busy ? 'Cancelling…' : 'Cancel order'}</button>
        </div>
      </Modal>
    </div>
  );
}
