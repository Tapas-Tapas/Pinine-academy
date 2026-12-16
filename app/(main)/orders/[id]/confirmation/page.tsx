'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { CheckCircle2, MessageCircle } from 'lucide-react';
import apiClient from '@/lib/apiClient';
import { Spinner } from '@/components/pa/Section';
import { SITE, inr, whatsappLink } from '@/lib/pinene';
import { Order, lineTotal } from '@/components/pa/orders';

export default function OrderConfirmationPage() {
  const { id } = useParams<{ id: string }>();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [waUrl, setWaUrl] = useState('');
  // Set when the browser blocked the WhatsApp tab, so sending is the first thing to do here.
  const [mustSend, setMustSend] = useState(false);

  useEffect(() => {
    try {
      setWaUrl(sessionStorage.getItem(`pa_wa_${id}`) || '');
    } catch {}
    setMustSend(new URLSearchParams(window.location.search).get('send') === '1');
    apiClient
      .get(`/orders/${encodeURIComponent(id)}`)
      .then((r) => setOrder(r.data))
      .catch(() => setOrder(null))
      .finally(() => setLoading(false));
  }, [id]);

  // A client page has no metadata of its own: name the tab after the order.
  useEffect(() => {
    document.title = `Order ${id} saved · Pinene Academy`;
  }, [id]);

  if (loading)
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <Spinner />
      </div>
    );

  // The full order message from checkout when we have it (same browser tab session); otherwise a short note with the number.
  const sendHref = waUrl || (order ? whatsappLink(`Hi, I placed order ${order.order_number} on the website.`) : '');

  return (
    <div className="container max-w-xl py-10 md:py-14">
      <div className="pa-card overflow-hidden">
        <div className="p-6 text-center md:p-7">
          <CheckCircle2 className="mx-auto h-12 w-12 text-ok" aria-hidden />
          <h1 className="mt-3 font-display text-2xl font-bold">{order ? `Order ${order.order_number} saved` : 'Order saved'}</h1>
          <p className="mx-auto mt-2 max-w-sm text-sm text-slate">
            {mustSend
              ? 'One more step: send it to us on WhatsApp. We confirm payment and delivery there.'
              : 'Didn’t send it on WhatsApp, or closed the chat before sending? Send it from here.'}
          </p>
        </div>

        {/* Sending on WhatsApp is what confirms the order, so it is the one main action. */}
        {sendHref && (
          <div className="border-y border-line bg-wa-soft/40 px-6 py-5 md:px-7">
            <a href={sendHref} target="_blank" rel="noreferrer" className="btn btn-wa btn-lg w-full justify-center gap-2">
              <MessageCircle className="h-5 w-5" aria-hidden />
              {waUrl ? 'Send order on WhatsApp' : 'Message us on WhatsApp'}
            </a>
            <p className="mt-2 text-center text-[13px] text-slate">
              To Pinene Academy, <span className="num whitespace-nowrap">{SITE.phone}</span>
              {waUrl ? ', with your order already typed.' : '.'}
            </p>
          </div>
        )}

        <div className="p-6 md:p-7">
          {order ? (
            <ul className="divide-y divide-line text-sm">
              {order.items.map((i) => (
                <li key={i.book_id} className="flex justify-between gap-3 py-2.5">
                  <span>
                    {i.title} × {i.quantity}
                  </span>
                  <span className="num">{inr(lineTotal(i))}</span>
                </li>
              ))}
              <li className="flex justify-between py-2.5">
                <span className="text-slate">Delivery</span>
                <span>{Number(order.shipping_fee) ? inr(order.shipping_fee) : 'Free'}</span>
              </li>
              <li className="flex justify-between py-2.5 font-semibold">
                <span>Total</span>
                <span className="num">{inr(order.total)}</span>
              </li>
            </ul>
          ) : (
            <p className="text-sm text-slate">Sign in to see the order details. Your orders are also listed on your dashboard.</p>
          )}

          <h2 className="mt-6 font-display text-[16px] font-semibold">What happens next</h2>
          <ol className="mt-3 space-y-3 text-sm">
            {[
              'You send the order on WhatsApp.',
              `We call or message you to confirm payment and delivery (${SITE.hours}).`,
              'We ship it, and you follow every step in your orders.',
            ].map((step, n) => (
              <li key={n} className="flex gap-3">
                <span className="num grid h-6 w-6 shrink-0 place-items-center rounded-full bg-teal-soft text-[12px] font-semibold text-teal">{n + 1}</span>
                <span className="pt-0.5">{step}</span>
              </li>
            ))}
          </ol>

          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
            <Link href="/dashboard/orders" className="btn btn-ghost">
              Track your order
            </Link>
            <Link href="/books" className="text-sm font-semibold text-teal hover:underline">
              Keep browsing books
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
