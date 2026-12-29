'use client';

import Link from 'next/link';
import { useMyOrders } from '@/lib/data';
import { DashBody, DashHeader, Panel } from '@/components/pa/dash';
import { OrderView } from '@/components/pa/OrderView';
import { LoadError, Spinner } from '@/components/pa/Section';

export default function MyOrdersPage() {
  const { items: orders, setItems, loading, error, reload } = useMyOrders();
  const [latest, ...older] = orders;

  return (
    <>
      <DashHeader title="My orders" sub="See where your book sets are, and what to pay." />
      <DashBody>
        {loading ? (
          <div className="grid place-items-center py-16">
            <Spinner />
          </div>
        ) : error ? (
          <LoadError error={error} what="your orders" onRetry={reload} />
        ) : latest ? (
          <OrderView order={latest} others={older} onChange={(o) => setItems((xs) => xs.map((x) => (x.order_number === o.order_number ? o : x)))} />
        ) : (
          <Panel>
            <p className="py-6 text-center text-[16px] text-[#3B4675]">
              You have not ordered a book set yet.{' '}
              <Link href="/books" className="h5-link">
                See book sets
              </Link>
            </p>
          </Panel>
        )}
      </DashBody>
    </>
  );
}
