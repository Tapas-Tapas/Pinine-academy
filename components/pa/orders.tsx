'use client';

import { cn } from '@/lib/utils';

/** Order as the API sends it (GET /orders, GET /admin/orders). */
export interface OrderItem {
  /** Set by older orders of single books; newer orders hold sets (book_set_id). */
  book_id: number | null;
  book_set_id: number | null;
  title: string;
  unit_price: string;
  quantity: number;
}

/** "Pay ₹X in advance after we confirm" (100%, or 75% for 10 sets or more). Empty for orders without the field. */
export function advanceText(o: Pick<Order, 'total' | 'is_bulk' | 'advance_due'>) {
  if (!o.advance_due) return '';
  const adv = Number(o.advance_due);
  const fmt = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');
  return o.is_bulk ? `${fmt(adv)} (75%) in advance, ${fmt(Number(o.total) - adv)} on delivery` : `${fmt(adv)} in advance (100%)`;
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
  /** Payment policy: true for 10 sets or more (75% in advance, the rest on delivery). */
  is_bulk?: boolean;
  /** What the student pays in advance after we confirm the order. */
  advance_due?: string;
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
  const k: Record<string, string> = { pending: 'y', contacted: 'b', confirmed: 'b', packed: 'b', shipped: 'v', delivered: 'g', cancelled: 'r' };
  return (
    <span className="h5-k" data-k={k[status]}>
      {ORDER_STATUS_LABEL[status as OrderStatus] || status}
    </span>
  );
}

const STEP_STATUS: OrderStatus[] = ['pending', 'contacted', 'confirmed', 'packed', 'shipped', 'delivered'];
const STEP_NAME: Record<string, string> = { pending: 'Placed', contacted: 'Contacted', confirmed: 'Confirmed', packed: 'Packed', shipped: 'Shipped', delivered: 'Delivered' };
const shortDay = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** Placed → Delivered as a ticked list, with the day each step happened. */
export function OrderSteps({ order }: { order: Order }) {
  if (order.status === 'cancelled') return <p className="text-[16px] font-semibold text-[#9E0808]">This order was cancelled.</p>;
  const at: Record<string, string> = { pending: order.created_at };
  order.events.forEach((e) => {
    if (!isUpdate(e)) at[e.to_status] = at[e.to_status] || e.created_at;
  });
  const reached = STEP_STATUS.indexOf(order.status);
  // "Contacted" is left out when an admin confirmed the order without that step.
  const steps = STEP_STATUS.filter((st) => st !== 'contacted' || !!at.contacted || reached < 2);
  const last = steps.indexOf(order.status);
  return (
    <ol aria-label={`Order status: ${STEP_NAME[order.status]}`}>
      {steps.map((st, i) => {
        const done = i <= last;
        const next = i === last + 1;
        return (
          <li key={st} className="relative flex gap-3.5 pb-4 last:pb-0">
            {i < steps.length - 1 && (
              <span aria-hidden className={cn('absolute bottom-0 left-[16px] top-9 w-[3px] rounded', i < last ? 'bg-h5-green' : 'bg-[#DDE5F8]')} />
            )}
            <i
              className={cn(
                'z-[1] grid h-9 w-9 shrink-0 place-items-center rounded-full font-head text-[16px] font-bold not-italic',
                done ? 'bg-h5-green text-white' : 'border-2 border-[#C6D4F4] bg-white text-[#3B4675]',
              )}
            >
              {done ? '✓' : i + 1}
            </i>
            <span className="pt-1 text-[17px] font-semibold">
              {STEP_NAME[st]}
              <span className="block text-[15px] font-medium text-[#3B4675]">
                {done && at[st] ? shortDay(at[st]) : next ? 'Next step' : ''}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function OrderProgress({ status }: { status: OrderStatus }) {
  const step = orderStep(status);
  if (status === 'cancelled') return <p className="text-[15px] font-semibold text-h5-red">This order was cancelled.</p>;
  return (
    <ol className="grid grid-cols-5 gap-1.5" aria-label={`Order status: ${ORDER_STEPS[step - 1]}`}>
      {ORDER_STEPS.map((s, i) => (
        <li key={s}>
          <span className={cn('block h-1.5 rounded-full', i < step ? 'bg-h5-green' : 'bg-h5-ice')} />
          <span className={cn('mt-1.5 block text-[12px]', i < step ? 'font-semibold text-h5-green' : 'text-h5-muted')}>{s}</span>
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
    <ol className="relative space-y-4 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-h5-edge">
      {events.map((e, i) => {
        const update = isUpdate(e);
        return (
          <li key={i} className="relative flex gap-3">
            <span
              className={cn(
                'relative mt-1 h-[11px] w-[11px] shrink-0 rounded-full ring-4 ring-white',
                i === 0 ? (e.to_status === 'cancelled' ? 'bg-h5-red' : 'bg-h5-green') : update ? 'border-2 border-h5-green bg-white' : 'bg-h5-muted/40',
              )}
            />
            <div className="min-w-0 flex-1">
              <p className="text-[15px]">
                <b className={cn(i === 0 && 'text-h5-text')}>{update ? 'Update' : !e.from_status ? 'Order placed' : ORDER_STATUS_LABEL[e.to_status] || e.to_status}</b>
                <span className="ml-2 text-[13px] text-h5-muted">{when(e.created_at)}</span>
              </p>
              {e.note && !(e.note === 'Placed on website' && !e.from_status) && (
                <p className={cn('mt-0.5 break-words text-[14px]', update ? 'text-h5-text' : 'text-h5-muted')}>{e.note}</p>
              )}
            </div>
          </li>
        );
      })}
      {!hasPlaced && (
        <li className="relative flex gap-3">
          <span className="relative mt-1 h-[11px] w-[11px] shrink-0 rounded-full bg-h5-muted/40 ring-4 ring-white" />
          <p className="text-[15px]">
            <b>Order placed</b>
            <span className="ml-2 text-[13px] text-h5-muted">{when(order.created_at)}</span>
          </p>
        </li>
      )}
    </ol>
  );
}
