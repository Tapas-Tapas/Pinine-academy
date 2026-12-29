'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import apiClient from '@/lib/apiClient';
import { useMyOrders } from '@/lib/data';
import { DashBody, DashHeader, Panel } from '@/components/pa/dash';
import { Order } from '@/components/pa/orders';
import { OrderView } from '@/components/pa/OrderView';
import { Spinner } from '@/components/pa/Section';

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [o, setO] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const { items: all } = useMyOrders();

  useEffect(() => {
    apiClient
      .get(`/orders/${encodeURIComponent(id)}`)
      .then((r) => setO(r.data))
      .catch(() => setO(null))
      .finally(() => setLoading(false));
  }, [id]);

  return (
    <>
      <DashHeader title="My orders" sub="See where your book sets are, and what to pay." />
      <DashBody>
        {loading ? (
          <div className="grid place-items-center py-16">
            <Spinner />
          </div>
        ) : o ? (
          <OrderView order={o} others={all.filter((x) => x.order_number !== o.order_number)} onChange={setO} />
        ) : (
          <Panel>
            <div className="py-6 text-center">
              <p className="font-head text-[22px] font-bold">We couldn&apos;t find that order</p>
              <Link href="/dashboard/orders" className="h5-btn h5-btn-green mt-4">
                All my orders
              </Link>
            </div>
          </Panel>
        )}
      </DashBody>
    </>
  );
}
