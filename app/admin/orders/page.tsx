'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Search } from 'lucide-react';
import apiClient, { listOf } from '@/lib/apiClient';
import { errorMessage, qs } from '@/lib/data';
import { inr } from '@/lib/pinene';
import { AdminBody, AdminHeader, Table, Td } from '@/components/pa/admin';
import { Order, OrderStatusPill } from '@/components/pa/orders';
import { Spinner } from '@/components/pa/Section';
import { cn } from '@/lib/utils';

const TABS = [
  ['', 'All'],
  ['pending', 'New'],
  ['contacted', 'Contacted'],
  ['confirmed', 'Confirmed'],
  ['packed', 'Packed'],
  ['shipped', 'Shipped'],
  ['delivered', 'Delivered'],
  ['cancelled', 'Cancelled'],
] as const;

const hoursSince = (iso: string) => (Date.now() - +new Date(iso)) / 36e5;

function OrdersInner() {
  const params = useSearchParams();
  const [orders, setOrders] = useState<Order[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<any>(null);
  const [tab, setTab] = useState<string>(params.get('status') || '');
  const [q, setQ] = useState('');

  useEffect(() => {
    const t = setTimeout(() => {
      setLoading(true);
      apiClient
        .get(`/admin/orders${qs({ status: tab, search: q.trim(), page_size: 100 })}`)
        .then((r) => {
          setOrders(listOf<Order>(r.data));
          setCount(r.data?.count ?? listOf(r.data).length);
          setError(null);
        })
        .catch(setError)
        .finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(t);
  }, [tab, q]);

  return (
    <>
      <AdminHeader title="Orders" sub="Orders come in as New. Message the student on WhatsApp, confirm, then pack and ship." />
      <AdminBody>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="h5-tabs max-w-full self-start overflow-x-auto">
            {TABS.map(([v, l]) => (
              <button key={v} data-active={tab === v} onClick={() => setTab(v)} className="whitespace-nowrap">
                {l}
              </button>
            ))}
          </div>
          <label className="relative">
            <span className="sr-only">Search orders</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-h5-muted" />
            <input className="h5-input w-full pl-9 lg:w-64" placeholder="Order number, name, phone or email" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
        {error && <p className="rounded-lg bg-h5-red-soft px-3 py-2 text-[15px] text-h5-red">{errorMessage(error, 'Could not load orders.')}</p>}
        {loading ? (
          <div className="grid place-items-center py-16">
            <Spinner />
          </div>
        ) : (
          <>
            <Table head={['Order', 'Customer', 'Books', 'Total', 'Placed', 'Status']}>
              {orders.map((o) => {
                const late = o.status === 'pending' && hoursSince(o.created_at) > 24;
                return (
                  <tr key={o.id}>
                    <Td>
                      <Link href={`/admin/orders/${o.id}`} className="font-bold text-h5-blue">
                        {o.order_number}
                      </Link>
                    </Td>
                    <Td>
                      <span className="block font-semibold">{o.name}</span>
                      <span className="text-[13px] text-h5-muted">{o.whatsapp}</span>
                    </Td>
                    <Td className="max-w-[240px] truncate">{o.items.map((i) => `${i.title} × ${i.quantity}`).join(', ')}</Td>
                    <Td className="num whitespace-nowrap">
                      {inr(Number(o.total))}
                      {o.payment_status === 'paid' && <span className="ml-1 text-[12px] font-semibold text-h5-green">Paid</span>}
                    </Td>
                    <Td className={cn('whitespace-nowrap', late && 'font-semibold text-h5-red')}>
                      {new Date(o.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit' })}
                      {late && <span className="block text-[12px]">Waiting over a day</span>}
                    </Td>
                    <Td>
                      <OrderStatusPill status={o.status} />
                    </Td>
                  </tr>
                );
              })}
              {!orders.length && (
                <tr>
                  <Td className="py-10 text-center text-h5-muted">{q || tab ? 'No orders match.' : 'No orders yet. They appear here as soon as a student places one.'}</Td>
                </tr>
              )}
            </Table>
            {count > orders.length && <p className="text-[13px] text-h5-muted">Showing the latest {orders.length} of {count}. Search to find older orders.</p>}
          </>
        )}
      </AdminBody>
    </>
  );
}

export default function AdminOrdersPage() {
  return (
    <Suspense>
      <OrdersInner />
    </Suspense>
  );
}
