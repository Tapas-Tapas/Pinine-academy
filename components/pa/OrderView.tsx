'use client';

import { useState } from 'react';
import Link from 'next/link';
import { BookOpen, CircleCheck, Copy, ExternalLink, MessageCircle, Truck } from 'lucide-react';
import { toast } from 'sonner';
import apiClient from '@/lib/apiClient';
import { errorMessage } from '@/lib/data';
import { inr, whatsappLink } from '@/lib/pinene';
import { SET_LOOK } from '@/lib/sets';
import { Panel } from '@/components/pa/dash';
import { Modal } from '@/components/pa/Modal';
import { Order, OrderStatusPill, OrderSteps, OrderTimeline, advanceText, lineTotal, studentCanCancel } from '@/components/pa/orders';

const longDay = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

/** The colour of the set's cover, guessed from the line's title ("NEET Set, Class 12"). */
function toneFor(title: string, isSet: boolean) {
  if (!isSet) return '#4A5786';
  if (/neet/i.test(title)) return SET_LOOK.neet.tone;
  if (/foundation/i.test(title)) return SET_LOOK.foundation.tone;
  return SET_LOOK.jee.tone;
}

/** One order in full: progress, what was ordered, payment, address and help. `others` are listed under it. */
export function OrderView({ order, others = [], onChange }: { order: Order; others?: Order[]; onChange: (o: Order) => void }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const o = order;
  const cancellable = studentCanCancel(o.status);
  const advance = advanceText(o);
  const tracking = (o.courier || o.tracking_number || o.tracking_url) && o.status !== 'cancelled';

  const cancel = async () => {
    setBusy(true);
    try {
      const r = await apiClient.post(`/orders/${encodeURIComponent(o.order_number)}/cancel`);
      onChange(r.data);
      toast.success(`Order ${o.order_number} cancelled`);
      setConfirm(false);
    } catch (e) {
      toast.error(errorMessage(e, 'This order can no longer be cancelled.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-[18px] md:gap-[22px] xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex flex-col gap-[18px] md:gap-[22px]">
        <section className="h5-card flex flex-col gap-[18px] md:gap-[22px]">
          <div className="flex flex-wrap items-center justify-between gap-3.5">
            <div>
              <h2 className="font-head text-[26px] font-bold leading-[1.2] md:text-[29px]">Order {o.order_number}</h2>
              <p className="text-[#3B4675]">Placed on {longDay(o.created_at)}</p>
            </div>
            <OrderStatusPill status={o.status} />
          </div>
          <OrderSteps order={o} />
          {tracking && (
            <div className="flex gap-3 rounded-xl bg-[#E9EFFD] p-4">
              <Truck className="mt-0.5 h-5 w-5 shrink-0 text-h5-navy" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{o.courier ? `Sent with ${o.courier}` : 'Sent by courier'}</p>
                {o.tracking_number && (
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[#3B4675]">
                    Tracking number
                    <span className="num break-all font-semibold text-h5-text">{o.tracking_number}</span>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard?.writeText(o.tracking_number).then(() => toast.success('Tracking number copied'))}
                      className="grid h-11 w-11 place-items-center rounded-lg text-[#0A3FB0] hover:bg-white"
                      aria-label="Copy tracking number"
                    >
                      <Copy className="h-4 w-4" />
                    </button>
                  </p>
                )}
                {o.tracking_url && (
                  <a href={o.tracking_url} target="_blank" rel="noreferrer noopener" className="h5-btn h5-btn-green mt-3">
                    Track parcel <ExternalLink className="h-4 w-4" aria-hidden />
                  </a>
                )}
              </div>
            </div>
          )}
          {o.events.length > 1 && (
            <details className="border-t border-[#DDE5F8] pt-4">
              <summary className="h5-link cursor-pointer">Every update on this order</summary>
              <div className="mt-3">
                <OrderTimeline order={o} />
              </div>
            </details>
          )}
        </section>

        <Panel title="Books">
          <ul className="divide-y divide-[#DDE5F8]">
            {o.items.map((i) => (
              <li key={i.book_set_id ? `s${i.book_set_id}` : `b${i.book_id}`} className="flex items-center gap-3.5 py-3.5 first:pt-0 last:pb-0">
                <span className="grid h-[62px] w-12 shrink-0 place-items-center rounded-md text-white shadow-[inset_-4px_0_0_rgba(0,0,0,.18)]" style={{ background: toneFor(i.title, !!i.book_set_id) }}>
                  <BookOpen className="h-5 w-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <strong className="text-[17px]">{i.title}</strong>
                  <span className="block text-[15px] text-[#3B4675]">
                    {i.quantity} {i.book_set_id ? (i.quantity === 1 ? 'set' : 'sets') : i.quantity === 1 ? 'book' : 'books'}, {inr(i.unit_price)} each
                  </span>
                </span>
                <strong className="num">{inr(lineTotal(i))}</strong>
              </li>
            ))}
          </ul>
        </Panel>

        {others.length > 0 && (
          <Panel title="Other orders">
            <ul className="divide-y divide-[#DDE5F8]">
              {others.map((x) => (
                <li key={x.order_number} className="py-3.5 first:pt-0 last:pb-0">
                  <Link href={`/dashboard/orders/${x.order_number}`} className="group flex flex-wrap items-center gap-3.5">
                    <span className="min-w-[180px] flex-1">
                      <strong className="group-hover:underline">{x.order_number}</strong>
                      <span className="block text-[15px] text-[#3B4675]">
                        {x.items.map((i) => i.title).join(', ')}, {new Date(x.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}
                      </span>
                    </span>
                    <strong className="num">{inr(x.total)}</strong>
                    <OrderStatusPill status={x.status} />
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>

      <aside className="flex flex-col gap-[18px] md:gap-[22px]">
        <Panel title="Payment" className="flex flex-col gap-3">
          <div className="flex justify-between gap-3">
            <span>Books</span>
            <strong className="num">{inr(o.subtotal)}</strong>
          </div>
          <div className="flex justify-between gap-3">
            <span>Delivery</span>
            <strong>{Number(o.shipping_fee) ? inr(o.shipping_fee) : 'Free'}</strong>
          </div>
          <div className="flex items-baseline justify-between gap-3 border-t-2 border-[#CBD9F6] pt-3">
            <strong>Total</strong>
            <span className="num font-head text-[26px] font-bold">{inr(o.total)}</span>
          </div>
          {o.payment_status === 'paid' ? (
            <p className="flex items-center gap-2 rounded-xl bg-[#CDF3D0] px-3.5 py-2.5 font-semibold text-[#0A5A1B]">
              <CircleCheck className="h-5 w-5 shrink-0" aria-hidden /> Paid{/upi/i.test(o.payment_method) ? ' by UPI' : /cash/i.test(o.payment_method) ? ' in cash' : ''}
            </p>
          ) : o.payment_status === 'refunded' ? (
            <p className="rounded-xl bg-[#E7EBF7] px-3.5 py-2.5 font-semibold">Refunded</p>
          ) : (
            advance &&
            o.status !== 'cancelled' && (
              <p className="rounded-xl bg-[#FFF4D1] px-3.5 py-2.5 text-[15px]">
                <strong>To pay after we call you:</strong> {advance}
              </p>
            )
          )}
        </Panel>

        <Panel title="Delivery address">
          <p className="leading-relaxed">
            {o.name}
            <br />
            {o.address}
            <br />
            {o.city}
            {o.state && `, ${o.state}`} {o.pin_code}
            <br />
            {o.whatsapp}
          </p>
        </Panel>

        <Panel title="Need help?" className="flex flex-col gap-3">
          <p className="text-[#3B4675]">
            {cancellable ? 'You can cancel this order here until we confirm it. After that, message us.' : 'Message us about this order on WhatsApp.'}
          </p>
          <a href={whatsappLink(`Hi, I have a question about order ${o.order_number}.`)} target="_blank" rel="noreferrer" className="h5-btn h5-btn-green">
            <MessageCircle className="h-5 w-5" aria-hidden /> Ask on WhatsApp
          </a>
          {cancellable && (
            <button type="button" onClick={() => setConfirm(true)} className="h5-btn h5-btn-white border-[1.5px] border-[#8E9CC8] !text-[#9E0808] !shadow-none">
              Cancel order
            </button>
          )}
        </Panel>
      </aside>

      <Modal open={confirm} onOpenChange={setConfirm} title={`Cancel ${o.order_number}?`}>
        <p className="text-[15px] text-h5-muted">We won&apos;t send this order. You can&apos;t undo this.</p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button autoFocus onClick={() => setConfirm(false)} className="h5-btn h5-btn-line h5-btn-lg">
            Keep order
          </button>
          <button onClick={cancel} disabled={busy} className="h5-btn h5-btn-red h5-btn-lg">
            {busy ? 'Cancelling…' : 'Cancel order'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
