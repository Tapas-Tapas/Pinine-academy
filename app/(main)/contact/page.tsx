'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Check, Copy, Mail, MapPin, MessageCircle, Minus, Phone, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { SITE, inr, mapsHref, telHref, whatsappLink } from '@/lib/pinene';
import apiClient from '@/lib/apiClient';
import { errorMessage } from '@/lib/data';
import { useAuth } from '@/lib/AuthContext';
import { displayName } from '@/components/pa/SiteHeader';

// Values match backend/core/models.py ContactMessage.TOPICS and ROLES.
/** Copies a phone number or email: on a computer, tel: and mailto: links often do nothing. */
function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setDone(true);
      setTimeout(() => setDone(false), 1800);
    } catch {
      toast.error('Copy is blocked in this browser. Select the text instead.');
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={done ? `${label} copied` : `Copy ${label}`}
      className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[13px] font-semibold text-teal hover:bg-teal-soft focus-visible:bg-teal-soft"
    >
      {done ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
      <span aria-live="polite">{done ? 'Copied' : 'Copy'}</span>
    </button>
  );
}

const TOPIC_OPTIONS = [
  { value: 'order', label: 'Book order or delivery' },
  { value: 'exam', label: 'Mock test or result' },
  { value: 'bulk', label: 'Bulk order for school or coaching' },
  { value: 'account', label: 'Account and login' },
  { value: 'other', label: 'Something else' },
];
const TOPICS = TOPIC_OPTIONS.map((t) => t.label);
const ROLES = [
  { value: 'student', label: 'Student' },
  { value: 'parent', label: 'Parent' },
  { value: 'teacher', label: 'Teacher or school' },
];

const FAQ = [
  {
    id: 'shipping',
    q: 'How long does delivery take?',
    a: `Orders ship within 24 hours and usually arrive in 3–5 working days. Delivery is free on orders above ${inr(SITE.freeDeliveryAbove)}. You can track your order from your dashboard.`,
  },
  { q: 'Are the mock tests free?', a: 'Live mock tests are free for registered students. Create an account, register for the test, and it opens in your dashboard when the window starts.' },
  { q: 'Can I attempt a mock test after the scheduled time?', a: 'Live tests can be attempted only during their window, once. After the window closes the paper moves to PYQ papers, where you can practise it any time without a rank.' },
  { q: 'When are results published?', a: 'Results are usually published within 24 hours of the window closing. You get a notification and the result appears under Results & history.' },
  { id: 'refunds', q: 'How do I return a damaged book?', a: 'Message us on WhatsApp within 7 days of delivery with your order ID and a photo of the damage. We send a replacement at no cost.' },
  { id: 'privacy', q: 'What do you do with my details?', a: 'We use your details to run your account and tests, deliver your orders and send the notices you ask for. We never sell them, and share them only with services that do this work for us, such as couriers. Our privacy policy (link at the bottom of the page) has the full details.' },
];

function Contact() {
  const params = useSearchParams();
  const { user } = useAuth();
  const [open, setOpen] = useState(0);
  const [f, setF] = useState({ name: '', phone: '', email: '', topic: TOPICS[0], order: '', role: 'student', message: '', website: '' });
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    const t = params.get('topic');
    if (t) setF((s) => ({ ...s, topic: TOPICS.includes(t) ? t : 'Something else', message: TOPICS.includes(t) ? s.message : t }));
    if (user) setF((s) => ({ ...s, name: s.name || displayName(user), email: s.email || user.email || '', phone: s.phone || user.whatsapp || '' }));
    const hash = window.location.hash.slice(1);
    const idx = FAQ.findIndex((x) => x.id === hash);
    if (idx >= 0) {
      setOpen(idx);
      document.getElementById('faq')?.scrollIntoView();
    }
  }, [params, user]);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.name.trim() || !f.message.trim()) return toast.error('Add your name and a message.');
    if (!f.phone.trim() && !f.email.trim()) return toast.error('Give a mobile number or an email so we can reply.');
    setBusy(true);
    try {
      await apiClient.post('/contact', {
        name: f.name.trim(),
        phone: f.phone.trim(),
        email: f.email.trim(),
        topic: TOPIC_OPTIONS.find((t) => t.label === f.topic)?.value || 'other',
        sender_role: f.role,
        order_number: f.order.trim(),
        message: f.message.trim(),
        website: f.website, // hidden spam trap; people leave it empty
      });
      setSent(true);
      setF((s) => ({ ...s, message: '', order: '' }));
      toast.success('Message sent', { description: `We reply ${SITE.replyTime} (${SITE.hours}).` });
    } catch (err) {
      toast.error(errorMessage(err, 'Could not send your message. Try WhatsApp instead.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container pb-24 pt-8 md:pb-20 md:pt-14">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 md:grid-cols-[1fr_1.25fr] md:gap-8">
        <div>
          <h1 className="font-display text-[32px] font-bold leading-tight md:text-[42px]">Get in touch</h1>
          <p className="mt-3 max-w-[360px] text-[15px] leading-relaxed text-slate">
            Questions about an order, a mock test or a bulk order for your school. We reply {SITE.replyTime}.
          </p>
          {/* The quickest way to reach us, so it leads, with the number on show. */}
          <a
            href={whatsappLink('Hi Pinene Academy, I have a question.')}
            target="_blank"
            rel="noreferrer"
            className="group mt-6 flex items-center gap-4 rounded-2xl bg-wa p-5 text-white transition-colors hover:bg-wa-dark"
          >
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/15">
              <MessageCircle className="h-5 w-5" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-display text-[19px] font-semibold leading-tight">Chat on WhatsApp</span>
              <span className="num mt-0.5 block text-[15px] text-white/90">{SITE.phone}</span>
              <span className="mt-1 block text-[13px] text-white/80">Fastest for orders and test questions</span>
            </span>
          </a>

          <section aria-labelledby="call-email" className="pa-card mt-4">
            <h2 id="call-email" className="px-5 pt-4 font-display text-[16px] font-semibold">
              Call or email
            </h2>
            <ul className="divide-y divide-line">
              <li className="flex items-start gap-3 px-5 py-4">
                <Phone className="mt-1 h-4 w-4 shrink-0 text-slate" aria-hidden />
                <span className="min-w-0 flex-1">
                  <a href={telHref(SITE.phone)} className="num block whitespace-nowrap font-semibold hover:text-teal">
                    {SITE.phone}
                  </a>
                  <span className="block text-[13px] text-slate">{SITE.hours}</span>
                </span>
                <CopyButton value={SITE.phone} label="phone number" />
              </li>
              <li className="flex items-start gap-3 px-5 py-4">
                <Mail className="mt-1 h-4 w-4 shrink-0 text-slate" aria-hidden />
                <span className="min-w-0 flex-1">
                  <a href={`mailto:${SITE.email}`} className="block font-semibold hover:text-teal">
                    {SITE.email.split('@')[0]}
                    <wbr />@{SITE.email.split('@')[1]}
                  </a>
                  <span className="block text-[13px] text-slate">We reply {SITE.replyTime}</span>
                </span>
                <CopyButton value={SITE.email} label="email address" />
              </li>
            </ul>
          </section>

          <section aria-labelledby="offices" className="pa-card mt-4">
            <h2 id="offices" className="px-5 pt-4 font-display text-[16px] font-semibold">
              Visit us
            </h2>
            <ul className="grid divide-y divide-line sm:grid-cols-2 sm:divide-x sm:divide-y-0">
              {SITE.offices.map((o) => (
                <li key={o.label} className="flex flex-col px-5 py-4">
                  <span className="flex items-center gap-1.5 text-[13px] text-slate">
                    <MapPin className="h-3.5 w-3.5" aria-hidden /> {o.label}
                  </span>
                  <address className="mt-1 not-italic font-semibold leading-snug">{o.address}</address>
                  <a
                    href={mapsHref(o.address)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-auto pt-3 text-[13px] font-semibold text-teal hover:underline"
                  >
                    Get directions
                    <span className="sr-only"> to the {o.label.toLowerCase()} (opens Google Maps)</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <form onSubmit={submit} className="pa-card relative self-start p-5 md:p-7">
          <h2 className="font-display text-xl font-bold">Send us a message</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label>
              <span className="field-label">Your name</span>
              <input className="field" placeholder="Full name" value={f.name} onChange={set('name')} autoComplete="name" />
            </label>
            <label>
              <span className="field-label">Mobile number</span>
              <input className="field" placeholder="+91" inputMode="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" />
            </label>
            <label>
              <span className="field-label">Email</span>
              <input className="field" type="email" placeholder="you@example.com" value={f.email} onChange={set('email')} autoComplete="email" />
            </label>
            <label>
              <span className="field-label">Topic</span>
              <select className="field" value={f.topic} onChange={set('topic')}>
                {TOPICS.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="field-label">Order ID (if any)</span>
              <input className="field" placeholder="PA-XXXXXX" value={f.order} onChange={set('order')} />
            </label>
            <label>
              <span className="field-label">I am a</span>
              <select className="field" value={f.role} onChange={set('role')}>
                {ROLES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="sm:col-span-2">
              <span className="field-label">Message</span>
              <textarea className="field min-h-[110px]" placeholder="Tell us what you need help with" value={f.message} onChange={set('message')} />
            </label>
          </div>
          {/* Hidden from people; bots fill it in and their message is dropped. */}
          <input type="text" name="website" value={f.website} onChange={set('website')} tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0 opacity-0" />
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button disabled={busy} className="btn btn-teal btn-lg">
              {busy ? 'Sending…' : 'Send message'}
            </button>
            <span className="text-[12px] text-slate">{sent ? 'Sent. We will reply by phone or email.' : `We reply ${SITE.replyTime}.`}</span>
          </div>
        </form>
      </div>

      <section id="faq" className="mx-auto mt-16 max-w-[640px] scroll-mt-24">
        <h2 className="font-display text-2xl font-bold">Common questions</h2>
        <ul className="pa-card mt-4 divide-y divide-line">
          {FAQ.map((x, i) => (
            <li key={x.q} id={x.id}>
              <button onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i} className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-[15px] font-semibold">
                {x.q}
                {open === i ? <Minus className="h-4 w-4 shrink-0 text-slate" /> : <Plus className="h-4 w-4 shrink-0 text-slate" />}
              </button>
              {open === i && <p className="max-w-[60ch] px-5 pb-5 text-sm leading-relaxed text-slate">{x.a}</p>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export default function ContactPage() {
  return (
    <Suspense fallback={null}>
      <Contact />
    </Suspense>
  );
}
