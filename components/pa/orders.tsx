'use client';

import { cn } from '@/lib/utils';

/** Order as the API sends it (GET /orders, GET /admin/orders). */
export interface OrderItem {
  book_id: number;
  title: string;
  unit_price: string;
  quantity: number;
}

export type OrderStatus = 'pending' | 'contacted' | 'confirmed' | 'packed' | 'shipped' | 'delivered' | 'cancelled';

export interface OrderEvent {
  from_status: string;
  to_status: OrderStatus;
  note: string;
  created_at: string;
}

export interface Order {
  /** Only in admin responses. Students use order_number. */
  id?: number;
  student?: string;
  order_number: string;
  status: OrderStatus;
  subtotal: string;
  shipping_fee: string;
  total: string;
  payment_status: 'unpaid' | 'paid' | 'refunded';
  payment_method: string;
  name: string;
  whatsapp: string;
  address: string;
  pin_code: string;
  city: string;
  state: string;
  note: string;
  courier: string;
  tracking_number: string;
  tracking_url: string;
  items: OrderItem[];
  events: OrderEvent[];
  created_at: string;
  whatsapp_url?: string;
}

export const lineTotal = (i: OrderItem) => Number(i.unit_price) * i.quantity;

export const ORDER_STEPS = ['Placed', 'Confirmed', 'Packed', 'Shipped', 'Delivered'];

export function orderStep(status: OrderStatus) {
  return { pending: 1, contacted: 1, confirmed: 2, packed: 3, shipped: 4, delivered: 5, cancelled: 0 }[status] ?? 1;
}

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending: 'New',
  contacted: 'Contacted',
  confirmed: 'Confirmed',
  packed: 'Packed',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

/** Where an order can go next. Mirrors backend/orders/services.py TRANSITIONS. */
export const ORDER_NEXT: Record<OrderStatus, OrderStatus[]> = {
  pending: ['contacted', 'confirmed', 'cancelled'],
  contacted: ['confirmed', 'cancelled'],
  confirmed: ['packed', 'cancelled'],
  packed: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};

/** A student can cancel online only before the order is confirmed. */
export const studentCanCancel = (s: OrderStatus) => s === 'pending' || s === 'contacted';

export function OrderStatusPill({ status }: { status: string }) {
  const cls: Record<string, string> = {
    pending: 'bg-mustard-soft text-mustard-dark',
    contacted: 'bg-brand-blue-soft text-brand-blue',
    confirmed: 'bg-brand-blue-soft text-brand-blue',
    packed: 'bg-teal-soft text-teal',
    shipped: 'bg-teal-soft text-teal',
    delivered: 'bg-teal-soft text-teal',
    cancelled: 'bg-live-soft text-live',
  };
  return <span className={cn('tag', cls[status] || 'bg-paper-2')}>{ORDER_STATUS_LABEL[status as OrderStatus] || status}</span>;
}

export function OrderProgress({ status }: { status: OrderStatus }) {
  const step = orderStep(status);
  if (status === 'cancelled') return <p className="text-sm font-semibold text-live">This order was cancelled.</p>;
  return (
    <ol className="grid grid-cols-5 gap-1.5" aria-label={`Order status: ${ORDER_STEPS[step - 1]}`}>
      {ORDER_STEPS.map((s, i) => (
        <li key={s}>
          <span className={cn('block h-1.5 rounded-full', i < step ? 'bg-teal' : 'bg-paper-2')} />
          <span className={cn('mt-1.5 block text-[11px]', i < step ? 'font-semibold text-teal' : 'text-slate')}>{s}</span>
        </li>
      ))}
    </ol>
  );
}

/** An event that keeps the status the same is an update the admin posted. */
export const isUpdate = (e: OrderEvent) => !!e.from_status && e.from_status === e.to_status;

const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Everything that happened to the order, newest first. */
export function OrderTimeline({ order }: { order: Order }) {
  const events = [...order.events].reverse();
  const hasPlaced = order.events.some((e) => !e.from_status);
  return (
    <ol className="relative space-y-4 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-line">
      {events.map((e, i) => {
        const update = isUpdate(e);
        return (
          <li key={i} className="relative flex gap-3">
            <span
              className={cn(
                'relative mt-1 h-[11px] w-[11px] shrink-0 rounded-full ring-4 ring-white',
                i === 0 ? (e.to_status === 'cancelled' ? 'bg-live' : 'bg-teal') : update ? 'border-2 border-teal bg-white' : 'bg-slate/40',
              )}
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm">
                <b className={cn(i === 0 && 'text-ink')}>{update ? 'Update' : !e.from_status ? 'Order placed' : ORDER_STATUS_LABEL[e.to_status] || e.to_status}</b>
                <span className="ml-2 text-[12px] text-slate">{when(e.created_at)}</span>
              </p>
              {e.note && !(e.note === 'Placed on website' && !e.from_status) && (
                <p className={cn('mt-0.5 break-words text-[13px]', update ? 'text-ink' : 'text-slate')}>{e.note}</p>
              )}
            </div>
          </li>
        );
      })}
      {!hasPlaced && (
        <li className="relative flex gap-3">
          <span className="relative mt-1 h-[11px] w-[11px] shrink-0 rounded-full bg-slate/40 ring-4 ring-white" />
          <p className="text-sm">
            <b>Order placed</b>
            <span className="ml-2 text-[12px] text-slate">{when(order.created_at)}</span>
          </p>
        </li>
      )}
    </ol>
  );
}
