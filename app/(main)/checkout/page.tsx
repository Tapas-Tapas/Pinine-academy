'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check } from 'lucide-react';
import { toast } from 'sonner';
import apiClient from '@/lib/apiClient';
import { useAuth } from '@/lib/AuthContext';
import { useCart } from '@/lib/CartContext';
import { errorMessage, useBookSets, useBooks } from '@/lib/data';
import { inr } from '@/lib/pinene';
import { BULK_SETS, SET_LOOK, SetKind, advanceFor, setSubjects, type BookSet } from '@/lib/sets';
import { RealCover, printedBook } from '@/components/pa/covers';
import { H5_WRAP, PageBand } from '@/components/pa/h5';
import { displayName } from '@/components/pa/SiteHeader';
import { cn } from '@/lib/utils';

const STATES = [
  'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir',
  'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya',
  'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];
const KINDS: SetKind[] = ['foundation', 'jee', 'neet'];
const SUFFIX: Record<SetKind, string> = { foundation: '', jee: ' (PCM)', neet: ' (PCB)' };
const HEIGHTS = [86, 96, 78, 91, 82];

type Field = 'org' | 'name' | 'phone' | 'email' | 'addr' | 'pin' | 'city' | 'state' | 'note';
const digits = (p: string) => p.replace(/\D/g, '').replace(/^(0|91)(?=\d{10}$)/, '');

/** What is wrong with each required field, or '' when it is fine. */
function problems(f: Record<Field, string>) {
  const ph = digits(f.phone);
  return {
    name: f.name.trim() ? '' : 'Enter the full name',
    phone: !ph ? 'Enter a WhatsApp number' : /^[6-9]\d{9}$/.test(ph) ? '' : 'Enter a 10-digit mobile number, like 98765 43210',
    email: !f.email.trim() ? 'Enter an e-Mail ID' : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim()) ? '' : 'Enter a valid e-Mail ID, like name@example.com',
    addr: f.addr.trim() ? '' : 'Enter the house, street and area',
    pin: /^[1-9]\d{5}$/.test(f.pin.replace(/ /g, '')) ? '' : 'Enter a 6-digit PIN code, like 751007',
    city: f.city.trim() ? '' : 'Enter the city or town',
  } as Partial<Record<Field, string>>;
}

/**
 * One numbered step on the progress rail: the number square sits on a line that runs down to the next step,
 * and turns green with a tick once the step is complete.
 */
function Step({
  n,
  title,
  sub,
  done,
  last,
  id,
  children,
}: {
  n: number;
  title: string;
  sub: string;
  done: boolean;
  last?: boolean;
  id?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} tabIndex={id ? -1 : undefined} className={cn('relative focus:outline-none max-md:border-t-2 max-md:border-[#0A1652] max-md:pt-7 max-md:first:border-t-0 max-md:first:pt-0 md:pl-[64px]', !last && 'pb-10 md:pb-12')}>
      {!last && (
        <span aria-hidden className={cn('absolute bottom-0 left-[20px] top-[52px] hidden w-[3px] rounded-full transition-colors duration-500 md:block', done ? 'bg-h5-green' : 'bg-[#C9D3EE]')} />
      )}
      <i
        aria-hidden
        className={cn(
          'absolute left-0 top-0 grid h-[37px] w-[37px] place-items-center rounded-lg font-head text-[20px] font-bold not-italic text-white transition-colors duration-500 md:h-11 md:w-11 md:text-[22px]',
          done ? 'bg-h5-green' : 'bg-[#0A1652]',
        )}
      >
        {done ? <Check key="tick" className="pa-pop h-5 w-5 md:h-6 md:w-6" strokeWidth={3.2} /> : n}
      </i>
      <h2 className="pl-[50px] text-[26px] leading-[37px] md:pl-0 md:text-[32px] md:leading-[44px]">{title}</h2>
      <p className="mt-1 text-[16px] font-medium text-h5-muted md:text-[17px]">{sub}</p>
      {children}
    </section>
  );
}

/** The printed covers of a set, fanned out like books laid on a table; the coloured spines when no cover is in the folder. */
function SetFan({ kind, cls, vols, books }: { kind: SetKind; cls: number; vols: number; books: Parameters<typeof printedBook>[0] }) {
  const look = SET_LOOK[kind];
  const covers = setSubjects(kind)
    .map((sub) => printedBook(books, kind, cls, sub))
    .filter((b): b is NonNullable<typeof b> => !!b);
  if (!covers.length)
    return (
      <div aria-hidden className="flex h-14 items-end gap-px border-b-[5px] border-[#0A1652] md:h-[46px]">
        {Array.from({ length: vols }, (_, i) => (
          <i
            key={i}
            className="flex-1 rounded-t-sm shadow-[inset_2px_0_0_rgba(255,255,255,.25)] md:w-3 md:flex-none xl:w-[13px]"
            style={{ height: `${HEIGHTS[(i * 3) % 5]}%`, background: look.tones[(i * 3 + (i >> 2)) % 4] }}
          />
        ))}
      </div>
    );
  const mid = (covers.length - 1) / 2;
  return (
    <div aria-hidden className="group/fan flex h-[92px] items-end pl-1 md:h-[100px]">
      {covers.map((b, i) => (
        <RealCover
          key={b.id}
          book={b}
          className="-ml-5 w-[58px] origin-bottom rounded-[2px_5px_5px_2px] transition-[rotate,translate] duration-300 ease-out first:ml-0 md:-ml-6 md:w-[64px] motion-reduce:transition-none"
          style={{ rotate: `${(i - mid) * 6}deg`, translate: `0 ${Math.abs(i - mid) * 3}px`, zIndex: i } as React.CSSProperties}
        />
      ))}
    </div>
  );
}

export default function CheckoutPage() {
  const { user, isAuthenticated } = useAuth();
  const { items, itemCount, grandTotal, shippingCharges, addSet, updateQuantity } = useCart();
  const { items: sets } = useBookSets();
  const { items: books } = useBooks();
  const [showBar, setShowBar] = useState(false);
  const router = useRouter();
  const [f, setF] = useState<Record<Field, string>>({ org: '', name: '', phone: '', email: '', addr: '', pin: '', city: '', state: 'Odisha', note: '' });
  const [seen, setSeen] = useState<Partial<Record<Field, boolean>>>({});
  const [tried, setTried] = useState(false);
  const [agree, setAgree] = useState(false);
  const [draft, setDraft] = useState<Record<number, string>>({});
  const [undo, setUndo] = useState<{ set: BookSet; qty: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [showMsg, setShowMsg] = useState(false);
  // One key per checkout: a double tap or a retry returns the same order instead of a second one.
  const idemKey = useRef('');

  useEffect(() => {
    if (user) setF((s) => ({ ...s, name: s.name || displayName(user), phone: s.phone || user.whatsapp || '', email: s.email || user.email || '' }));
  }, [user]);

  const bulk = itemCount >= BULK_SETS;
  const now = advanceFor(grandTotal, itemCount);
  const later = grandTotal - now;
  const empty = !items.length;
  const err = problems(f);
  const bad = (k: Field) => !!err[k] && (tried || !!seen[k]);
  const detailsDone = (['name', 'phone', 'email', 'addr', 'pin', 'city'] as Field[]).every((k) => !err[k]);
  const qtyOf = (id: number) => items.find((i) => i.set_id === id)?.quantity || 0;

  // Change a quantity; the agreement is about a total, so a new total needs a new tick.
  const setQty = (s: BookSet, q: number) => {
    setUndo(q <= 0 ? { set: s, qty: qtyOf(s.id) } : null);
    setAgree(false);
    if (q <= 0) updateQuantity(s.id, 0);
    else if (qtyOf(s.id)) updateQuantity(s.id, q);
    else addSet(s, q);
  };

  useEffect(() => {
    const check = () => {
      const box = document.getElementById('o-summary');
      setShowBar(!!box && box.getBoundingClientRect().top > window.innerHeight - 40 && window.innerWidth < 1280);
    };
    check();
    window.addEventListener('scroll', check, { passive: true });
    window.addEventListener('resize', check);
    return () => {
      window.removeEventListener('scroll', check);
      window.removeEventListener('resize', check);
    };
  }, []);

  const groups = useMemo(
    () =>
      KINDS.map((kind) => ({ kind, list: sets.filter((s) => s.kind === kind).sort((a, b) => a.class_level - b.class_level) })).filter((g) => g.list.length),
    [sets],
  );

  const errors = [
    ...(empty ? [{ t: 'Add at least one set in step 1', id: 'o-sets' }] : []),
    ...(Object.keys(err) as Field[]).filter((k) => err[k]).map((k) => ({ t: err[k]!, id: `o-${k}` })),
    ...(agree ? [] : [{ t: 'Tick the box to accept the payment policy', id: 'o-agree' }]),
  ];

  const message = useMemo(
    () =>
      [
        'New book order – Pinene Academy',
        '',
        ...items.map((i) => `${i.name}, Class ${i.class_level} × ${i.quantity} = ${inr(i.price * i.quantity)}`),
        `Total: ${inr(grandTotal)}`,
        `Order type: ${bulk ? 'Bulk set' : 'Single or more sets'}`,
        `In advance: ${inr(now)}`,
        ...(later ? [`On delivery: ${inr(later)}`] : []),
        ...(agree ? ['Payment policy accepted'] : []),
        '',
        f.name,
        ...(f.org.trim() ? [`Organization: ${f.org.trim()}`] : []),
        `WhatsApp: ${f.phone}`,
        `e-Mail ID: ${f.email.trim()}`,
        `${f.addr}, ${f.city}, ${f.state} ${f.pin}`,
        ...(f.note.trim() ? [`Note: ${f.note.trim()}`] : []),
      ].join('\n'),
    [items, grandTotal, bulk, now, later, agree, f],
  );

  const send = async () => {
    if (busy) return;
    if (!isAuthenticated) return router.push('/sign-in?next=/checkout');
    if (!user?.email_verified) return router.push('/sign-up?step=verify&next=/checkout');
    if (errors.length) {
      setTried(true);
      setTimeout(() => document.getElementById('o-err')?.focus(), 60);
      return;
    }
    if (!idemKey.current) idemKey.current = (crypto.randomUUID?.() || `${Date.now()}${Math.random()}`).replace(/[^A-Za-z0-9]/g, '').slice(0, 32);
    // Open the tab now, while the tap still counts as a user action; popup blockers stop windows opened after a network wait.
    const tab = window.open('', '_blank');
    setBusy(true);
    try {
      const extra = [f.org.trim() && `Organization: ${f.org.trim()}`, f.email.trim() !== user?.email && `e-Mail ID: ${f.email.trim()}`, f.note.trim()].filter(Boolean).join('\n');
      const { data: order } = await apiClient.post('/orders', {
        idempotency_key: idemKey.current,
        items: items.map((i) => ({ set_id: i.set_id, quantity: i.quantity })),
        name: f.name.trim(),
        whatsapp: digits(f.phone),
        address: f.addr.trim(),
        pin_code: f.pin.replace(/ /g, ''),
        city: f.city.trim(),
        state: f.state,
        note: extra,
      });
      idemKey.current = '';
      toast.success(`Order ${order.order_number} saved`, { description: 'Tap send in WhatsApp to confirm it with us.' });
      // The confirmation page offers the same message again, in case WhatsApp didn't open.
      try {
        sessionStorage.setItem(`pa_wa_${order.order_number}`, order.whatsapp_url);
      } catch {}
      if (tab) tab.location.href = order.whatsapp_url;
      router.push(`/orders/${order.order_number}/confirmation${tab ? '' : '?send=1'}`);
    } catch (e) {
      tab?.close();
      toast.error(errorMessage(e, 'We could not save your order. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const input = (k: Field, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, cls = 'md:col-span-2') => (
    <div className={cn('col-span-full min-w-0', cls)}>
      <label htmlFor={`o-${k}`} className="flex flex-col gap-1.5 text-[16px] font-semibold">
        {label}
        <input
          id={`o-${k}`}
          className="h5-input"
          value={f[k]}
          onChange={(e) => setF({ ...f, [k]: e.target.value })}
          onBlur={() => setSeen({ ...seen, [k]: true })}
          aria-invalid={bad(k) || undefined}
          aria-describedby={err[k] !== undefined ? `e-${k}` : undefined}
          {...props}
        />
      </label>
      {err[k] !== undefined && (
        <p id={`e-${k}`} className="mt-1.5 text-[15px] font-semibold text-[#A30909]">
          {bad(k) && err[k]}
        </p>
      )}
    </div>
  );

  const card = 'rounded-[10px] border-[1.5px] border-[#8E9CC8] bg-white transition-[background-color,border-color,box-shadow] duration-200 hover:border-h5-navy data-[on=true]:border-h5-navy data-[on=true]:bg-[#FFF3CC] data-[on=true]:shadow-[inset_0_0_0_1px_#0B1F6B]';

  return (
    <>
      <PageBand title="Place your order" intro="Three short steps, then send it on WhatsApp. We call you before you pay." />
      <div className={cn(H5_WRAP, 'grid grid-cols-[minmax(0,1fr)] items-start gap-9 pb-10 pt-6 md:gap-11 md:pt-8 xl:grid-cols-[minmax(0,1fr)_420px] xl:gap-14 xl:pb-16 xl:pt-10')}>
        <div>
          {/* Step 1: sets */}
          <Step id="o-sets" n={1} title="Choose your sets" sub="One set is for one student in one class." done={!empty}>
            {groups.map(({ kind, list }) => {
              const look = SET_LOOK[kind];
              const vols = list[0].volumes;
              return (
                <div key={kind} role="group" aria-label={list[0].name + SUFFIX[kind]} className="grid grid-cols-2 items-end gap-3 border-b border-[#DCE3F5] pb-6 pt-6 last-of-type:border-b-0 md:grid-cols-[216px_minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[236px_minmax(0,1fr)_minmax(0,1fr)] xl:gap-3.5 xl:pt-[22px]">
                  <div className="col-span-full md:col-span-1">
                    <SetFan kind={kind} cls={list[0].class_level} vols={vols} books={books} />
                    <span aria-hidden className="block h-[5px] rounded-full" style={{ background: look.tone }} />
                    <strong className="mt-[9px] block font-head text-[22px] font-bold leading-[1.2] [font-stretch:90%]">{list[0].name + SUFFIX[kind]}</strong>
                    <span className="block text-[15px] text-h5-muted">{vols} volumes per class</span>
                  </div>
                  {list.map((s) => {
                    const q = qtyOf(s.id);
                    const nm = `${s.name}, Class ${s.class_level}`;
                    const shown = draft[s.id] ?? String(q);
                    return (
                      <div key={s.id} data-on={q > 0} className={cn(card, 'flex min-h-[82px] flex-col items-stretch gap-2.5 p-3 md:flex-row md:items-center md:justify-between md:py-2.5 md:pl-3.5 md:pr-3 xl:pl-4')}>
                        <div className="flex items-baseline justify-between md:block">
                          <strong className="block text-[18px]">Class {s.class_level}</strong>
                          <span className="num text-[16px] font-medium">{inr(Number(s.price))}</span>
                        </div>
                        {q === 0 ? (
                          <button type="button" onClick={() => setQty(s, 1)} aria-label={`Add ${nm}`} className="h5-btn min-h-[46px] border-2 border-h5-navy bg-white text-h5-text shadow-none hover:bg-[#E6EFFF] hover:brightness-100 max-md:w-full">
                            Add
                          </button>
                        ) : (
                          <div className="flex flex-none">
                            {[
                              { l: '−', a: q > 1 ? `One less ${nm}` : `Remove ${nm}`, v: q - 1, r: 'rounded-l-[9px]' },
                              { l: '+', a: `One more ${nm}`, v: q + 1, r: 'order-3 rounded-r-[9px]' },
                            ].map((b) => (
                              <button
                                key={b.l}
                                type="button"
                                aria-label={b.a}
                                onClick={() => setQty(s, b.v)}
                                className={cn('h-[46px] w-[46px] flex-[0_0_46px] border-[1.5px] border-h5-navy bg-white text-[23px] font-bold hover:bg-[#E6EFFF]', b.r)}
                              >
                                {b.l}
                              </button>
                            ))}
                            <input
                              inputMode="numeric"
                              aria-label={`Number of sets, ${nm}`}
                              className="num order-2 h-[46px] w-[50px] min-w-0 border-y-[1.5px] border-h5-navy bg-white text-center text-[18px] font-bold max-md:w-0 max-md:flex-1"
                              value={shown}
                              onChange={(e) => {
                                const v = e.target.value.replace(/\D/g, '').slice(0, 3);
                                setDraft({ ...draft, [s.id]: v });
                                if (Number(v) > 0) setQty(s, Number(v));
                              }}
                              onBlur={() => {
                                if (!Number(draft[s.id] ?? q)) setQty(s, 0);
                                setDraft(({ [s.id]: _, ...rest }) => rest);
                              }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
            <div role="status">
              {undo && (
                <div className="mt-4 flex items-center justify-between gap-3.5 rounded-lg bg-[#0A1652] py-2 pl-4 pr-2 font-semibold text-white">
                  <span>
                    {undo.set.name}, Class {undo.set.class_level} removed
                  </span>
                  <button type="button" onClick={() => (addSet(undo.set, undo.qty), setUndo(null))} className="min-h-11 flex-none rounded-[7px] border-2 border-current px-4 font-bold">
                    Undo
                  </button>
                </div>
              )}
              {bulk && (
                <div className="mt-4 flex min-h-14 items-center rounded-lg bg-[#DDF6E0] px-4 py-2 font-semibold text-[#07491A]">
                  {itemCount} sets: this is now a bulk order. Pay {inr(now)} in advance and {inr(later)} on delivery.
                </div>
              )}
            </div>
          </Step>

          {/* Step 2: payment policy */}
          <Step n={2} title="Payment Policy" sub="This changes by itself when you add sets." done={!empty}>
            <div role="list" className="mt-[22px] grid gap-3 md:grid-cols-2 md:gap-4">
              {[
                { on: !bulk, t: 'Single or more sets', d: '1 to 9 sets. Pay the full amount in advance.', bars: [[100, '100% advance']] },
                { on: bulk, t: 'Bulk set', d: '10 sets or more. Pay 75% in advance and 25% at the time of books are delivered.', bars: [[75, '75% advance'], [25, '25%']] },
              ].map((o) => (
                <div key={o.t} role="listitem" data-on={o.on} className={cn(card, 'grid grid-cols-[26px_minmax(0,1fr)] content-start gap-x-3 gap-y-1 p-[18px]')}>
                  <span aria-hidden className={cn('grid h-[26px] w-[26px] place-items-center rounded-full border-2', o.on ? 'border-h5-navy bg-h5-navy text-white' : 'border-[#8E9CC8] bg-white text-transparent')}>
                    <Check className="h-4 w-4" strokeWidth={3} />
                  </span>
                  <strong className="flex flex-wrap justify-between gap-x-2.5 gap-y-1 text-[19px] leading-[1.35]">
                    {o.t}
                    {o.on && !empty && (
                      <span className="h5-k" data-k="g">
                        Your order
                      </span>
                    )}
                  </strong>
                  <span className="col-start-2 font-medium">{o.d}</span>
                  <div className="col-span-full mt-2.5 flex h-[38px] overflow-hidden rounded-[5px] text-[15.5px] font-bold">
                    {o.bars.map(([w, l], i) => (
                      <b key={i} style={{ width: `${w}%` }} className={cn('grid place-items-center whitespace-nowrap', i ? 'bg-white text-h5-text shadow-[inset_0_0_0_1.5px_#0B1F6B]' : 'bg-h5-navy text-white')}>
                        {l}
                      </b>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-3.5 font-medium text-h5-muted">
              {!bulk && !empty && `Add ${BULK_SETS - itemCount} more ${BULK_SETS - itemCount === 1 ? 'set' : 'sets'} to get bulk payment. `}
              You pay only after we confirm the order.
            </p>
          </Step>

          {/* Step 3: delivery details */}
          <Step n={3} title="Delivery Information" sub="Please provide your contact and delivery address details." done={detailsDone} last>
            <div className="mt-[22px] grid grid-cols-2 gap-x-4 gap-y-[18px] md:grid-cols-6">
              {input('org', 'Organization Name (Optional)', { placeholder: 'School, coaching or company', autoComplete: 'organization' }, 'md:col-span-6')}
              {input('name', 'Full Name', { autoComplete: 'name' })}
              {input('phone', 'WhatsApp Number', { type: 'tel', inputMode: 'tel', autoComplete: 'tel' })}
              {input('email', 'e-Mail ID', { type: 'email', inputMode: 'email', autoComplete: 'email' })}
              {input('addr', 'House, Street and Area', { autoComplete: 'street-address' }, 'md:col-span-6')}
              {input('pin', 'PIN Code', { inputMode: 'numeric', autoComplete: 'postal-code' }, 'col-span-1 md:col-span-2')}
              {input('city', 'City or Town', { autoComplete: 'address-level2' }, 'col-span-1 md:col-span-2')}
              <label className="col-span-full flex min-w-0 flex-col gap-1.5 text-[16px] font-semibold md:col-span-2">
                State
                <select id="o-state" className="h5-input" value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })} autoComplete="address-level1">
                  {STATES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label className="col-span-full flex flex-col gap-1.5 text-[16px] font-semibold">
                Note (Optional)
                <textarea id="o-note" rows={2} className="h5-input resize-y" placeholder="For example, the best time to call" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
              </label>
            </div>
          </Step>
        </div>

        {/* Summary */}
        <aside id="o-summary" className="scroll-mt-[110px] xl:sticky xl:top-[124px] xl:self-start">
          <div className="overflow-hidden rounded-xl border-[1.5px] border-[#0A1652] bg-white shadow-[0_22px_40px_-28px_rgba(10,22,82,.55)]">
            <h2 className="relative bg-[#0A1652] px-4 py-3.5 text-[25px] text-white after:absolute after:inset-x-0 after:bottom-0 after:h-1 after:bg-h5-yellow xl:px-[22px] xl:py-[15px]">Your order</h2>
            <div className="px-4 pb-5 pt-[18px] md:grid md:grid-cols-2 md:gap-x-[34px] xl:block xl:px-[22px] xl:pb-6 xl:pt-5">
              <div>
                {empty && <p className="font-medium">No sets yet. Tap Add next to a class in step 1.</p>}
                {items.map((i) => (
                  <div key={i.set_id} className="flex justify-between gap-3.5 py-[5px]">
                    <span>
                      {i.name + SUFFIX[i.kind]}
                      <small className="block text-[15px] text-h5-muted">
                        Class {i.class_level}, {i.quantity} {i.quantity === 1 ? 'set' : 'sets'}
                      </small>
                    </span>
                    <strong className="num whitespace-nowrap">{inr(i.price * i.quantity)}</strong>
                  </div>
                ))}
                <div className="flex justify-between gap-3.5 py-[5px]">
                  <span>Delivery</span>
                  <strong>{shippingCharges ? inr(shippingCharges) : 'Free'}</strong>
                </div>
                <div className="mb-3.5 mt-2.5 flex items-baseline justify-between gap-3.5 border-t-2 border-dashed border-[#0A1652] pt-3 text-[18px] font-bold">
                  <span>Total</span>
                  <strong className="num font-head text-[40px] leading-none [font-stretch:88%]">{inr(grandTotal)}</strong>
                </div>
                {!empty && (
                  <div role="status" className="-mx-4 mb-[18px] border-l-[5px] border-h5-yellow bg-[#FFF3CC] px-4 py-3 md:mx-0 md:rounded-lg md:px-3.5 xl:-mx-[22px] xl:rounded-none xl:px-[22px]">
                    <div className="flex justify-between gap-3.5 py-[5px]">
                      <span>Pay in advance</span>
                      <strong className="num text-[18px]">{inr(now)}</strong>
                    </div>
                    {later > 0 && (
                      <div className="flex justify-between gap-3.5 py-[5px]">
                        <span>Pay on delivery</span>
                        <strong className="num text-[18px]">{inr(later)}</strong>
                      </div>
                    )}
                  </div>
                )}
              </div>
              <div>
                <label className={cn('flex cursor-pointer items-start gap-3 rounded-[10px] border-[1.5px] px-3.5 py-3 font-semibold leading-[1.4]', tried && !agree ? 'border-2 border-[#C00B0B] bg-[#FFF1F1]' : 'border-[#8E9CC8]')}>
                  <input id="o-agree" type="checkbox" className="m-0 h-6 w-6 flex-shrink-0 accent-h5-green" checked={agree} onChange={() => setAgree(!agree)} />
                  <span>{empty ? 'I accept the payment policy' : later ? `I agree to pay ${inr(now)} in advance and ${inr(later)} on delivery` : `I agree to pay ${inr(now)} in advance`}</span>
                </label>
                {tried && errors.length > 0 && (
                  <div id="o-err" tabIndex={-1} role="alert" className="mt-3.5 rounded-[10px] border-2 border-[#C00B0B] bg-[#FFF6F6] px-4 pb-2 pt-3 text-[#8A0707]">
                    <strong className="block text-[17px]">{errors.length === 1 ? 'Fix this to send your order' : `Fix these ${errors.length} things to send your order`}</strong>
                    {errors.map((e) => (
                      <button key={e.id} type="button" onClick={() => document.getElementById(e.id)?.focus()} className="flex min-h-11 w-full items-center text-left font-semibold leading-[1.3] underline underline-offset-[3px]">
                        {e.t}
                      </button>
                    ))}
                  </div>
                )}
                <button type="button" onClick={send} aria-busy={busy} className={cn('h5-btn h5-btn-green mt-3.5 min-h-[58px] w-full text-[18px]', busy && 'bg-[#3E6B42]')}>
                  {busy ? 'Opening WhatsApp…' : !isAuthenticated ? 'Sign in to place order' : !user?.email_verified ? 'Verify email to order' : 'Send order on WhatsApp'}
                </button>
                <p className="mt-2 text-[15px] text-h5-muted">WhatsApp opens with your order typed. Tap send there.</p>
                <button type="button" className="h5-link" aria-expanded={showMsg} onClick={() => setShowMsg(!showMsg)}>
                  {showMsg ? 'Hide the message' : 'Read the message first'}
                </button>
                {showMsg && <p className="whitespace-pre-line rounded-[4px_14px_14px_14px] bg-[#E3F7E5] px-4 py-3.5 text-[15.5px] [overflow-wrap:anywhere]">{message}</p>}
              </div>
            </div>
          </div>
          <div className="mt-[26px]">
            <h3 className="text-[21px]">After you send it</h3>
            <ol className="mt-2.5 list-decimal pl-[22px] font-medium">
              <li className="py-1 pl-1.5">We contact you to confirm your order.</li>
              <li className="py-1 pl-1.5">Pay the advance amount through UPI or Bank Transfer using the payment details shared with you via WhatsApp.</li>
              <li className="py-1 pl-1.5">We deliver your order book set to the provided address.</li>
            </ol>
            <Link href="/books" className="h5-link mt-2">
              Back to the books
            </Link>
          </div>
        </aside>
      </div>

      {/* Phones and tablets: the total stays in view while the form is filled in; tapping it opens the order. */}
      {!empty && (
        <a
          href="#o-summary"
          aria-hidden={!showBar}
          tabIndex={showBar ? 0 : -1}
          className={cn(
            'fixed inset-x-3 bottom-[calc(62px+env(safe-area-inset-bottom))] z-30 flex min-h-[56px] items-center justify-between gap-4 rounded-xl bg-[#0A1652] px-4 text-white shadow-[0_14px_30px_-12px_rgba(10,22,82,.7)] transition-[opacity,translate] duration-300 md:inset-x-auto md:bottom-5 md:right-6 md:min-w-[340px] xl:hidden',
            showBar ? 'opacity-100' : 'pointer-events-none translate-y-4 opacity-0',
          )}
        >
          <span className="font-head text-[19px] font-bold">Your order</span>
          <span className="flex items-baseline gap-2.5">
            <span className="text-[15px] font-semibold text-[#DCE6FF]">Total</span>
            <strong className="num font-head text-[24px] leading-none">{inr(grandTotal)}</strong>
          </span>
        </a>
      )}
    </>
  );
}
