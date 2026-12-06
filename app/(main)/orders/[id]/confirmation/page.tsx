'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { CheckCircle2 } from 'lucide-react';
import apiClient from '@/lib/apiClient';
import { Spinner } from '@/components/pa/Section';
import { inr, whatsappLink } from '@/lib/pinene';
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

  if (loading)
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <Spinner />
      </div>
    );

  // The full order message from checkout when we have it (same browser tab session); otherwise a short note with the number.
  const sendHref = waUrl || (order ? whatsappLink(`Hi, I placed order ${order.order_number} on the website.`) : '');

  return (
    <div className="container max-w-xl py-14">
      <div className="pa-card p-7 text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-ok" />
        <h1 className="mt-3 font-display text-2xl font-bold">{order ? `Order ${order.order_number} saved` : 'Order saved'}</h1>
        <p className="mt-2 text-sm text-slate">
          {mustSend
            ? 'One more step: send the order to us on WhatsApp so we can confirm payment and delivery.'
            : 'If WhatsApp didn’t open, or you closed it before sending, send the order from here.'}
        </p>
        {order && (
          <ul className="mt-6 divide-y divide-line text-left text-sm">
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
        )}
        {!order && <p className="mt-4 text-sm text-slate">Sign in to see the order details. Your orders are also listed on your dashboard.</p>}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {sendHref && (
            <a href={sendHref} target="_blank" rel="noreferrer" className="btn btn-wa">
              {waUrl ? 'Send order on WhatsApp' : 'Message us on WhatsApp'}
            </a>
          )}
          <Link href="/dashboard/orders" className="btn btn-teal">
            Track your order
          </Link>
          <Link href="/books" className="btn btn-ghost">
            Keep browsing
          </Link>
        </div>
      </div>
    </div>
  );
}
