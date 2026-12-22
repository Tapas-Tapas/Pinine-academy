'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { MessageCircle, Minus, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import apiClient from '@/lib/apiClient';
import { useAuth } from '@/lib/AuthContext';
import { useCart } from '@/lib/CartContext';
import { errorMessage } from '@/lib/data';
import { SITE, inr } from '@/lib/pinene';
import { BookCover } from '@/components/pa/BookCover';
import { Logo } from '@/components/pa/Logo';
import { displayName } from '@/components/pa/SiteHeader';
import { ConfirmDelete } from '@/components/pa/ConfirmDelete';
import { cn } from '@/lib/utils';

export default function CheckoutPage() {
  const { user, isAuthenticated } = useAuth();
  const { items, itemCount, subtotal, shippingCharges, grandTotal, updateQuantity, removeFromCart, clearCart } = useCart();
  const router = useRouter();
  const [f, setF] = useState({ name: '', phone: '', address: '', pin: '', city: '', state: '', note: '' });
  const [busy, setBusy] = useState(false);
  const [emptying, setEmptying] = useState(false);
  // One key per checkout: a double tap or a retry returns the same order instead of a second one.
  const idemKey = useRef('');

  useEffect(() => {
    if (user)
      setF((s) => ({
        ...s,
        name: s.name || displayName(user),
        phone: s.phone || user.whatsapp || '',
      }));
  }, [user]);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  const step = !items.length ? 1 : f.name && f.phone && f.address && f.pin && f.city ? 3 : 2;
  const needsVerify = isAuthenticated && !user?.email_verified;

  const message = useMemo(() => {
    const lines = [
      'New book order – Pinene Academy',
      '',
      ...items.map((i) => `• ${i.title}${i.category ? ` (${i.category})` : ''} × ${i.quantity} = ${inr(i.price * i.quantity)}`),
      `Estimated total: ${inr(grandTotal)}`,
      '',
      `Name: ${f.name || '…'}`,
      `WhatsApp: ${f.phone || '…'}`,
      `Address: ${[f.address, f.city, f.state, f.pin].filter(Boolean).join(', ') || '…'}`,
    ];
    if (f.note.trim()) lines.push(`Note: ${f.note.trim()}`);
    return lines.join('\n');
  }, [items, grandTotal, f]);

  const send = async () => {
    if (!isAuthenticated) return router.push('/sign-in?next=/checkout');
    if (needsVerify) return router.push('/sign-up?step=verify&next=/checkout');
    if (!items.length) return toast.error('Add at least one book first.');
    if (!f.name.trim() || !f.phone.trim() || !f.address.trim() || !f.pin.trim() || !f.city.trim())
      return toast.error('Fill in your name, WhatsApp number and full address.');
    if (!/^\+?[0-9 ]{10,16}$/.test(f.phone.trim())) return toast.error('Enter a WhatsApp number with at least 10 digits.');
    if (!/^[1-9]\d{5}$/.test(f.pin.trim())) return toast.error('PIN code should be 6 digits.');

    if (!idemKey.current) idemKey.current = (crypto.randomUUID?.() || `${Date.now()}${Math.random()}`).replace(/[^A-Za-z0-9]/g, '').slice(0, 32);
    // Open the tab now, while the tap still counts as a user action; popup blockers
    // stop windows opened after a network wait.
    const tab = window.open('', '_blank');
    setBusy(true);
    try {
      const res = await apiClient.post('/orders', {
        idempotency_key: idemKey.current,
        items: items.map((i) => ({ book_id: i.book_id, quantity: i.quantity })),
        name: f.name.trim(),
        whatsapp: f.phone.trim(),
        address: f.address.trim(),
        pin_code: f.pin.trim(),
        city: f.city.trim(),
        state: f.state.trim(),
        note: f.note.trim(),
      });
      const order = res.data;
      idemKey.current = '';
      toast.success(`Order ${order.order_number} saved`, { description: 'Tap send in WhatsApp to confirm it with us.' });
      // The confirmation page offers the same prefilled message again, in case
      // WhatsApp didn't open or the student closed it before sending.
      try {
        sessionStorage.setItem(`pa_wa_${order.order_number}`, order.whatsapp_url);
      } catch {}
      if (tab) tab.location.href = order.whatsapp_url;
      // If the tab was blocked, stay on our site: the confirmation page leads with "Send order on WhatsApp".
      router.push(`/orders/${order.order_number}/confirmation${tab ? '' : '?send=1'}`);
      // Clear after leaving, so this page doesn't flash "Your order is empty" first.
      clearCart();
    } catch (err) {
      tab?.close();
      toast.error(errorMessage(err, 'We could not save your order. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const sendLabel = !isAuthenticated ? 'Sign in to place order' : needsVerify ? 'Verify email to order' : 'Send order on WhatsApp';

  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-white">
        <div className="container flex h-16 items-center justify-between gap-4">
          <Logo />
          <ol className="hidden items-center gap-6 text-[13px] font-semibold md:flex" aria-label="Order steps">
            {['Your books', 'Your details', 'Confirm on WhatsApp'].map((s, i) => (
              <li key={s} aria-current={step === i + 1 ? 'step' : undefined} className={cn(step > i ? (step === i + 1 ? 'text-ink' : 'text-teal') : 'text-slate-light')}>
                {i + 1} {s}
              </li>
            ))}
          </ol>
          <Link href="/books" className="text-sm font-semibold text-teal">
            Continue shopping
          </Link>
        </div>
      </header>

      <main className="container grid gap-6 pb-32 pt-8 md:grid-cols-[1fr_340px] md:pb-16 md:pt-10">
        <div className="space-y-5">
          <div>
            <h1 className="font-display text-[30px] font-bold md:text-[38px]">Place your order</h1>
            <p className="mt-2 max-w-[500px] text-[15px] leading-relaxed text-slate">
              Fill in your details and send the order to us on WhatsApp. We will call or message you to confirm the total, delivery and payment.
            </p>
          </div>

          <section className="pa-card p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-lg font-semibold">Your books</h2>
              {items.length > 0 && (
                <button
                  onClick={() => setEmptying(true)}
                  className="-mr-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[13px] font-semibold text-live hover:bg-live-soft"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove all
                </button>
              )}
            </div>
            {items.length ? (
              <ul className="mt-2 divide-y divide-line">
                {items.map((i) => (
                  <li key={i.book_id} className="flex items-center gap-3 py-3.5">
                    <BookCover book={{ id: i.book_id, title: i.title, subject: i.subject || '', image_url: i.image_url }} size="xs" className="h-12 w-9" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{i.title}</p>
                      <p className="text-[12px] text-slate">
                        {i.category} · {inr(i.price)}
                      </p>
                    </div>
                    <div className="flex items-center rounded-lg border border-line">
                      <button onClick={() => updateQuantity(i.book_id, i.quantity - 1)} className="grid h-9 w-9 place-items-center" aria-label={`One fewer ${i.title}`}>
                        {i.quantity === 1 ? <Trash2 className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
                      </button>
                      <span className="num w-6 text-center text-sm font-semibold" aria-live="polite">
                        {i.quantity}
                      </span>
                      <button onClick={() => updateQuantity(i.book_id, i.quantity + 1)} className="grid h-9 w-9 place-items-center" aria-label={`One more ${i.title}`}>
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <span className="num w-16 text-right font-semibold max-sm:hidden">{inr(i.price * i.quantity)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="py-8 text-center">
                <p className="text-sm text-slate">Your order is empty.</p>
                <Link href="/books" className="btn btn-teal mt-3">
                  Browse books
                </Link>
              </div>
            )}
            {items.length > 0 && (
              <p className="flex justify-between border-t border-line pt-3 text-sm md:hidden">
                <span className="text-slate">Delivery</span>
                <span className="font-semibold text-teal">{shippingCharges ? inr(shippingCharges) : 'Free'}</span>
              </p>
            )}
          </section>
          <ConfirmDelete
            open={emptying}
            onOpenChange={setEmptying}
            title="Remove all books from your order?"
            body={
              <>
                All {itemCount} {itemCount === 1 ? 'book' : 'books'} will be taken out of your order. Orders you have already sent to us are not
                affected.
              </>
            }
            confirmLabel="Remove all"
            onConfirm={async () => {
              await clearCart();
              setEmptying(false);
              toast.success('Your order is now empty');
            }}
          />

          <section className="pa-card p-5">
            <h2 className="font-display text-lg font-semibold">Your details</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label>
                <span className="field-label">Full name</span>
                <input className="field" autoComplete="name" value={f.name} onChange={set('name')} />
              </label>
              <label>
                <span className="field-label">WhatsApp number</span>
                <input className="field" inputMode="tel" autoComplete="tel" placeholder="+91" value={f.phone} onChange={set('phone')} />
              </label>
              <label className="sm:col-span-2">
                <span className="field-label">House, street and area</span>
                <input className="field" autoComplete="street-address" value={f.address} onChange={set('address')} />
              </label>
              <label>
                <span className="field-label">PIN code</span>
                <input className="field" inputMode="numeric" maxLength={6} autoComplete="postal-code" value={f.pin} onChange={set('pin')} />
              </label>
              <label>
                <span className="field-label">City</span>
                <input className="field" autoComplete="address-level2" placeholder="Bhubaneswar" value={f.city} onChange={set('city')} />
              </label>
              <label>
                <span className="field-label">State (optional)</span>
                <input className="field" autoComplete="address-level1" placeholder="Odisha" value={f.state} onChange={set('state')} />
              </label>
              <label className="sm:col-span-2">
                <span className="field-label">Note for us (optional)</span>
                <textarea className="field min-h-[72px]" placeholder="Best time to call, school name for bulk orders…" value={f.note} onChange={set('note')} />
              </label>
            </div>
          </section>

          <section className="pa-card p-5">
            <h2 className="font-display text-lg font-semibold">Payment</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border-2 border-wa bg-wa-soft/40 p-3">
                <p className="text-sm font-semibold">Confirm on WhatsApp</p>
                <p className="text-[12px] text-slate">We share payment details after confirming</p>
              </div>
              {['UPI', 'Debit / credit card'].map((p) => (
                <div key={p} aria-disabled className="rounded-xl border border-dashed border-line p-3 text-slate">
                  <p className="text-sm font-semibold">{p}</p>
                  <span className="tag mt-1 bg-paper-2 text-slate">Coming soon</span>
                </div>
              ))}
            </div>
          </section>
        </div>

        <aside className="space-y-4 md:sticky md:top-6 md:self-start">
          <div className="pa-card hidden p-5 md:block">
            <h2 className="font-display text-lg font-semibold">Order summary</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate">Books ({itemCount})</dt>
                <dd className="num">{inr(subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate">Delivery</dt>
                <dd className="font-semibold text-teal">{shippingCharges ? inr(shippingCharges) : 'Free'}</dd>
              </div>
              <div className="flex items-baseline justify-between border-t border-line pt-3">
                <dt className="font-semibold">Estimated total</dt>
                <dd className="num font-display text-[26px] font-semibold">{inr(grandTotal)}</dd>
              </div>
            </dl>
            {subtotal > 0 && subtotal < SITE.freeDeliveryAbove && (
              <p className="mt-2 text-[12px] text-slate">Add {inr(SITE.freeDeliveryAbove - subtotal)} more for free delivery.</p>
            )}
            <button onClick={send} disabled={busy || !items.length} className="btn btn-wa btn-lg mt-4 w-full">
              <MessageCircle className="h-4 w-4" /> {busy ? 'Saving order…' : sendLabel}
            </button>
            <p className="mt-3 text-[12px] leading-relaxed text-slate">
              This opens WhatsApp to Pinene Academy (<span className="num whitespace-nowrap">{SITE.phone}</span>) with your order
              already typed. Tap send, and we reply {SITE.replyTime} ({SITE.hours}).
            </p>
          </div>

          <div className="rounded-2xl bg-[#E6EBE6] p-4">
            <p className="text-[12px] font-semibold text-slate">Message that will be sent to us</p>
            <pre className="mt-2 whitespace-pre-wrap rounded-xl bg-wa-soft p-3.5 font-sans text-[13px] leading-relaxed text-ink">{message}</pre>
          </div>
          {!isAuthenticated && (
            <p className="text-[12px] text-slate">
              <Link href="/sign-in?next=/checkout" className="font-semibold text-teal">
                Sign in
              </Link>{' '}
              or{' '}
              <Link href="/sign-up?next=/checkout" className="font-semibold text-teal">
                create an account
              </Link>{' '}
              to place your order. Your books stay here while you do.
            </p>
          )}
          {needsVerify && (
            <p className="text-[12px] text-slate">
              Verify your email first: we sent a 6-digit code to {user?.email}.{' '}
              <Link href="/sign-up?step=verify&next=/checkout" className="font-semibold text-teal">
                Enter the code
              </Link>
            </p>
          )}
        </aside>
      </main>

      {/* Mobile sticky bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-line bg-white px-4 py-3 pb-[max(12px,env(safe-area-inset-bottom))] md:hidden">
        <div>
          <p className="text-[11px] text-slate">Estimated total</p>
          <p className="num font-display text-xl font-semibold">{inr(grandTotal)}</p>
        </div>
        <button onClick={send} disabled={busy || !items.length} className="btn btn-wa btn-lg">
          <MessageCircle className="h-4 w-4" /> {busy ? 'Saving…' : isAuthenticated && !needsVerify ? 'Send on WhatsApp' : sendLabel}
        </button>
      </div>
    </div>
  );
}
