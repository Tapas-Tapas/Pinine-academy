'use client';

import Link from 'next/link';
import { useMyOrders } from '@/lib/data';
import { inr } from '@/lib/pinene';
import { DashHeader, Panel } from '@/components/pa/dash';
import { OrderProgress, OrderStatusPill } from '@/components/pa/orders';
import { Spinner } from '@/components/pa/Section';

export default function MyOrdersPage() {
  const { items: orders, loading } = useMyOrders();

  return (
    <>
      <DashHeader title="Book orders" sub="Track delivery for every order you placed.">
        <Link href="/books" className="btn btn-teal">Browse books</Link>
      </DashHeader>
      <div className="space-y-4 px-4 pt-6 md:px-8">
        {loading ? (
          <div className="grid place-items-center py-16"><Spinner /></div>
        ) : orders.length ? (
          orders.map((o) => (
            <Panel key={o.order_number}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="flex items-center gap-2 font-semibold">
                    {o.order_number} <OrderStatusPill status={o.status} />
                  </p>
                  <p className="mt-0.5 text-[13px] text-slate">
                    Placed {new Date(o.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} · {o.items.map((i) => `${i.title} × ${i.quantity}`).join(', ')}
                  </p>
                </div>
                <p className="num font-display text-xl font-semibold">{inr(o.total)}</p>
              </div>
              <div className="mt-4 max-w-lg">
                <OrderProgress status={o.status} />
              </div>
              <Link href={`/dashboard/orders/${o.order_number}`} className="mt-4 inline-block text-sm font-semibold text-teal">
                Order details
              </Link>
            </Panel>
          ))
        ) : (
          <Panel>
            <p className="py-8 text-center text-sm text-slate">
              You haven&apos;t ordered any books yet.{' '}
              <Link href="/books" className="font-semibold text-teal">Browse books</Link>
            </p>
          </Panel>
        )}
      </div>
    </>
  );
}
