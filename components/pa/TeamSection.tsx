'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { Clock, MapPin, Phone } from 'lucide-react';
import { useList } from '@/lib/data';
import { SITE, telHref } from '@/lib/pinene';
import { cn } from '@/lib/utils';

export interface TeamMember {
  id: number;
  name: string;
  designation: string;
  photo_url: string;
}

const initials = (name: string) =>
  name
    .replace(/^(dr|mr|mrs|ms|prof)\.?\s+/i, '')
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

/** "Sector 26, Noida, New Delhi" → "Noida": the city is the second part of the address. */
const city = (address: string) => {
  const parts = address.split(',').map((p) => p.trim());
  return parts.length > 1 ? parts[parts.length - 2] : address;
};

/** Whether the section should show its content. The server page sends it visible, so the names are
 *  readable without JavaScript; in the browser, a section still below the screen is hidden and
 *  animates in once it scrolls into view. */
function useInView<T extends Element>() {
  const ref = useRef<T>(null);
  const [state, setState] = useState<'shown' | 'waiting'>('shown');
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    if (el.getBoundingClientRect().top < window.innerHeight) return; // already on screen: leave it be
    setState('waiting');
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setState('shown');
          io.disconnect();
        }
      },
      { threshold: 0.12 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, state === 'shown'] as const;
}

/** Entrance: rise, sharpen and settle. Skipped when the visitor's device asks for less motion. */
const reveal = (shown: boolean) =>
  cn(
    'motion-safe:transition-[opacity,transform,filter] motion-safe:duration-700 motion-safe:ease-out-soft',
    shown ? 'opacity-100' : 'motion-safe:translate-y-8 motion-safe:scale-[.96] motion-safe:opacity-0 motion-safe:blur-[2px]'
  );

function LeaderCard({ m, index, shown }: { m: TeamMember; index: number; shown: boolean }) {
  return (
    <li className={reveal(shown)} style={{ transitionDelay: shown ? `${200 + Math.min(index, 8) * 90}ms` : undefined }}>
      <figure className="group relative aspect-[4/5] overflow-hidden rounded-3xl bg-white/5 ring-1 ring-white/10 transition duration-300 ease-out hover:-translate-y-1.5 hover:shadow-pop hover:ring-h5-yellow/60 motion-reduce:hover:translate-y-0">
        {m.photo_url ? (
          <Image
            src={m.photo_url}
            alt={`${m.name}, ${m.designation} at Pinene Academy`}
            fill
            sizes="(min-width: 1024px) 240px, (min-width: 640px) 33vw, 50vw"
            className="object-cover transition-transform duration-700 ease-out group-hover:scale-105 motion-reduce:group-hover:scale-100"
          />
        ) : (
          <span aria-hidden className="absolute inset-0 grid place-items-center bg-gradient-to-br from-h5-green to-h5-blue pb-16 font-head text-[44px] font-bold text-white/90">
            {initials(m.name)}
          </span>
        )}
        <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-h5-navy via-h5-navy/80 to-transparent px-4 pb-4 pt-16">
          <p className="font-head text-[18px] font-bold leading-snug text-white">{m.name}</p>
          <p className="mt-0.5 text-[14px] leading-snug text-white/80">{m.designation}</p>
          <span aria-hidden className="mt-3 block h-[3px] w-8 rounded-full bg-h5-yellow transition-all duration-500 ease-out group-hover:w-16" />
        </figcaption>
      </figure>
    </li>
  );
}

const PROMISES = [
  {
    icon: MapPin,
    title: 'Offices you can visit',
    text: SITE.offices.map((o) => `${city(o.address)} (${o.label.toLowerCase()})`).join(' and '),
  },
  { icon: Phone, title: 'A phone that gets answered', text: `${SITE.phone}, ${SITE.hours}`, href: telHref(SITE.phone) },
  { icon: Clock, title: 'Replies you can count on', text: `Every message is answered ${SITE.replyTime}.` },
];

const GRID =
  'grid gap-4 sm:gap-5 [grid-template-columns:repeat(2,minmax(0,1fr))] sm:[grid-template-columns:repeat(auto-fit,minmax(190px,240px))] sm:justify-center';

/** "The people who run Pinene Academy": the leadership an admin keeps under Admin → About page team.
 *  Hidden until someone is added. */
export function TeamSection({ initial }: { initial?: TeamMember[] | null }) {
  // The page loads the team on the server (so it is in the HTML); the browser then fetches a fresh copy.
  const { items: fresh, loading: fetching, error } = useList<TeamMember>('/team', undefined, { keep: true });
  const [ref, inView] = useInView<HTMLElement>();
  const items = fetching || error ? initial ?? [] : fresh;
  const loading = fetching && !initial;

  if (!loading && items.length === 0) return null;

  return (
    <section ref={ref} aria-labelledby="team-title" className="relative overflow-clip bg-h5-navy text-white">
      <div aria-hidden className="pointer-events-none absolute -right-40 -top-40 h-[420px] w-[420px] rounded-full bg-h5-green/25 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-48 -left-32 h-[380px] w-[380px] rounded-full bg-h5-blue/40 blur-3xl" />

      <div className="mx-auto w-full max-w-[1440px] px-4 md:px-[26px] xl:px-[34px] relative py-16 md:py-24">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-end">
          <div className={reveal(inView)}>
            <h2 id="team-title" className="font-head text-[30px] font-bold leading-[1.1] text-white md:text-[42px]">
              The people who run Pinene Academy
            </h2>
            <p className="mt-4 max-w-[540px] text-[16px] leading-relaxed text-white/75 md:text-base">
              Behind every book we print and every mock test we publish are the people below. They decide what goes into our books,
              sign off each test before students see it, and answer for both. If something isn&apos;t right with an order or a result,
              this is the team that puts it right.
            </p>
          </div>
          <ul className={cn('grid gap-3', reveal(inView))} style={{ transitionDelay: inView ? '120ms' : undefined }}>
            {PROMISES.map(({ icon: Icon, title, text, href }) => (
              <li key={title} className="flex items-start gap-3 rounded-2xl bg-white/[.06] p-4 ring-1 ring-white/10">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-h5-yellow/15 text-h5-yellow">
                  <Icon className="h-[18px] w-[18px]" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-[16px] font-semibold text-white">{title}</span>
                  {href ? (
                    <a href={href} className="text-[15px] text-white/75 underline-offset-2 hover:text-white hover:underline">
                      {text}
                    </a>
                  ) : (
                    <span className="text-[15px] text-white/75">{text}</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>

        {loading ? (
          <ul className={cn(GRID, 'mt-12')} aria-label="Loading the team">
            {[0, 1, 2, 3].map((i) => (
              <li key={i} aria-hidden className="aspect-[4/5] rounded-3xl bg-white/[.06] motion-safe:animate-pulse" />
            ))}
          </ul>
        ) : (
          <ul className={cn(GRID, 'mt-12 md:mt-14')}>
            {items.map((m, i) => (
              <LeaderCard key={m.id} m={m} index={i} shown={inView} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
