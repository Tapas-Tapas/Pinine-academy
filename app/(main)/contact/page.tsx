'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Check, CheckCircle2, Copy, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { toast } from 'sonner';
import { SITE, inr, mapsHref, telHref, whatsappLink } from '@/lib/pinene';
import apiClient from '@/lib/apiClient';
import { errorMessage } from '@/lib/data';
import { useAuth } from '@/lib/AuthContext';
import { displayName } from '@/components/pa/SiteHeader';
import { CardTitle, H5_WRAP, PageBand } from '@/components/pa/h5';
import { cn } from '@/lib/utils';

// Values match backend/core/models.py ContactMessage.TOPICS and ROLES.
/** Copies a phone number or email: on a computer, tel: and mailto: links often do nothing. */
function CopyButton({ value, label, dark }: { value: string; label: string; dark?: boolean }) {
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
      className={cn(
        '-ml-2 mt-1 inline-flex min-h-9 shrink-0 items-center gap-1 rounded-md px-2 text-[15px] font-bold transition-colors',
        dark ? 'text-h5-yellow hover:bg-white/10 focus-visible:bg-white/10' : 'text-[#0A3FB0] hover:bg-[#E6EFFF] focus-visible:bg-[#E6EFFF]',
      )}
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
  { id: 'privacy', q: 'What do you do with my details?', a: 'We use your details to manage registrations, process book orders, conduct tests, and share important updates. Your information remains secure and confidential. We never sell or rent your data and share it only with trusted service providers when essential to deliver our services.' },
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

  const label = 'flex min-w-0 flex-col gap-1.5 text-[15.5px] font-semibold';
  return (
    <div className="bg-[#FCFCFF] pb-24 font-tight text-h5-text md:pb-16">
      <PageBand title="Contact us" intro={`Ask about an order, a mock test or a bulk order for your school. We reply ${SITE.replyTime}.`} />

      <div className={cn(H5_WRAP, 'flex flex-col gap-[18px] pt-5 md:gap-[22px] md:pt-[30px]')}>
        {/* Ways to reach us, on one navy desk: WhatsApp leads as a chat bubble, being the quickest */}
        <section aria-label="Ways to reach us" className="pa-rise relative overflow-hidden rounded-2xl bg-[#0A1652] text-white">
          <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-h5-yellow" />
          <div className="grid grid-cols-[minmax(0,1fr)] md:grid-cols-2 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <div className="p-4 pt-6 md:col-span-2 md:p-7 xl:col-span-1 xl:pr-5">
              <a
                href={whatsappLink('Hi Pinene Academy, I have a question.')}
                target="_blank"
                rel="noreferrer"
                className="group relative flex items-start gap-3.5 rounded-[20px_20px_20px_6px] bg-h5-green p-5 text-white shadow-[0_18px_30px_-18px_rgba(0,0,0,.6)] transition-[filter,translate] duration-200 hover:-translate-y-0.5 hover:brightness-110 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-h5-yellow md:p-6"
              >
                <MessageCircle className="mt-1 h-8 w-8 shrink-0" aria-hidden />
                <span className="min-w-0">
                  <strong className="block text-[19px]">Chat on WhatsApp</strong>
                  <span className="num block font-head text-[27px] font-bold leading-[1.15] tracking-[-0.01em] md:text-[31px]">{SITE.phone}</span>
                  <span className="mt-1 block text-white/90">Fastest for orders and test questions</span>
                </span>
                <span aria-hidden className="absolute -bottom-[9px] left-0 h-0 w-0 border-l-[16px] border-t-[12px] border-l-transparent border-t-h5-green [filter:inherit]" />
              </a>
            </div>

            <div className="divide-y divide-white/15 border-t border-white/15 px-4 md:col-span-2 md:grid md:grid-cols-2 md:divide-x md:divide-y-0 md:px-0 xl:col-span-2 xl:border-l xl:border-t-0">
              <div className="flex items-start gap-3.5 py-5 md:px-7 md:py-6">
                <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/10">
                  <Phone className="h-[22px] w-[22px] text-h5-yellow" />
                </span>
                <span className="min-w-0 flex-1">
                  <a href={telHref(SITE.phone)} className="num block whitespace-nowrap font-head text-[21px] font-bold hover:text-h5-yellow">
                    {SITE.phone}
                  </a>
                  <span className="block text-[#C9D6FF]">{SITE.hours}</span>
                  <CopyButton value={SITE.phone} label="phone number" dark />
                </span>
              </div>
              <div className="flex items-start gap-3.5 py-5 md:px-7 md:py-6">
                <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/10">
                  <Mail className="h-[22px] w-[22px] text-h5-yellow" />
                </span>
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  <a href={`mailto:${SITE.email}`} className="block font-head text-[19px] font-bold hover:text-h5-yellow">
                    {SITE.email.split('@')[0]}
                    <wbr />@{SITE.email.split('@')[1]}
                  </a>
                  <span className="block text-[#C9D6FF]">We reply {SITE.replyTime}</span>
                  <CopyButton value={SITE.email} label="email address" dark />
                </span>
              </div>
            </div>

            {/* The three offices share one row on tablets and computers */}
            <ul className="divide-y divide-white/15 border-t border-white/15 px-4 md:col-span-2 md:grid md:grid-cols-3 md:divide-x md:divide-y-0 md:px-0 xl:col-span-3 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_minmax(0,1fr)]">
              {SITE.offices.map((o) => (
                <li key={o.label} className="flex items-start gap-3.5 py-5 md:flex-col md:gap-3 md:px-6 md:py-6 lg:flex-row lg:gap-3.5 lg:px-7">
                  <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-h5-yellow">
                    <MapPin className="h-[22px] w-[22px] text-[#0A1652]" />
                  </span>
                  <span className="min-w-0">
                    <strong className="block text-[18px]">{o.label}</strong>
                    <address className="not-italic text-[#C9D6FF]">{o.address}</address>
                    <a href={mapsHref(o.address)} target="_blank" rel="noopener noreferrer" className="mt-0.5 inline-flex min-h-9 items-center text-[15px] font-bold text-h5-yellow underline-offset-4 hover:underline">
                      Get directions
                      <span className="sr-only"> to the {o.label.toLowerCase()} (opens Google Maps)</span>
                    </a>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-[18px] md:gap-[22px] xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <form onSubmit={submit} className="h5-card relative flex flex-col gap-4 md:p-7">
            <CardTitle>Send us a message</CardTitle>
            {sent && (
              <div className="flex items-center gap-3 rounded-[14px] border border-[#8ED7A5] bg-[#DDF6E0] px-4 py-3.5 font-semibold text-[#07491A]" role="status">
                <CheckCircle2 className="h-6 w-6 shrink-0" aria-hidden /> Message sent. We will reply by phone or email.
              </div>
            )}
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#EEF2FC] p-1" role="group" aria-label="I am a">
              {ROLES.map((r) => (
                <button
                  key={r.value}
                  type="button"
                  data-on={f.role === r.value}
                  aria-pressed={f.role === r.value}
                  onClick={() => setF({ ...f, role: r.value })}
                  className="flex min-h-12 items-center justify-center rounded-[9px] px-2 text-center text-[15.5px] font-semibold leading-tight text-h5-text transition-[background-color,color,box-shadow] duration-200 hover:bg-white/70 data-[on=true]:bg-h5-navy data-[on=true]:text-white data-[on=true]:shadow-[0_6px_14px_-8px_rgba(10,22,82,.8)] md:text-[16px]"
                >
                  {r.label}
                </button>
              ))}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={label}>
                Your name
                <input className="h5-input" placeholder="Full name" value={f.name} onChange={set('name')} autoComplete="name" />
              </label>
              <label className={label}>
                Topic
                <select className="h5-input" value={f.topic} onChange={set('topic')}>
                  {TOPICS.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
              <label className={label}>
                Mobile number
                <input className="h5-input" placeholder="10-digit number" inputMode="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" />
              </label>
              <label className={label}>
                Email
                <input className="h5-input" type="email" placeholder="you@example.com" value={f.email} onChange={set('email')} autoComplete="email" />
                <small className="text-[14px] font-medium text-[#3B4675]">Give a mobile number or an email, so we can reply.</small>
              </label>
            </div>
            <label className={label}>
              Order ID (if any)
              <input className="h5-input" placeholder="PA-XXXXXX" value={f.order} onChange={set('order')} />
            </label>
            <label className={label}>
              Message
              <textarea className="h5-input min-h-[120px] py-3 leading-[1.45]" placeholder="Tell us what you need help with" value={f.message} onChange={set('message')} />
            </label>
            {/* Hidden from people; bots fill it in and their message is dropped. */}
            <input type="text" name="website" value={f.website} onChange={set('website')} tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0 opacity-0" />
            <button type="submit" disabled={busy} className="h5-btn h5-btn-green w-full sm:w-auto sm:self-start">
              {busy ? 'Sending…' : 'Send message'}
            </button>
          </form>

          <section id="faq" className="scroll-mt-[124px] xl:pt-2">
            <CardTitle className="mb-3">Common questions</CardTitle>
            <ul className="border-t-[3px] border-[#0A1652]">
              {FAQ.map((x, i) => {
                const on = open === i;
                return (
                  <li key={x.q} id={x.id} className="border-b-[1.5px] border-[#B9C6EA]">
                    <button
                      type="button"
                      onClick={() => setOpen(on ? -1 : i)}
                      aria-expanded={on}
                      className="flex min-h-[60px] w-full items-center justify-between gap-4 py-2 text-left text-[17px] font-bold focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#0A4DD0]"
                    >
                      {x.q}
                      <span aria-hidden className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-full font-tight text-[24px] font-semibold leading-none transition-colors duration-200', on ? 'bg-h5-navy text-white' : 'bg-[#EEF2FC] text-h5-text')}>
                        {on ? '−' : '+'}
                      </span>
                    </button>
                    <div className={cn('grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none', on ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')} inert={!on}>
                      <p className="overflow-hidden pr-10 font-medium leading-relaxed text-[#3B4675]">
                        <span className="block pb-4">{x.a}</span>
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </div>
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
