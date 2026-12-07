import Image from 'next/image';
import { cn } from '@/lib/utils';

export type Stream = 'jee' | 'neet';

export interface PublicTopper {
  place: number;
  name: string;
  photo_url: string;
}

export interface PublicWeek {
  test_date: string;
  jee: PublicTopper[];
  neet: PublicTopper[];
}

export interface WeeklyToppers {
  latest: PublicWeek | null;
  previous: PublicWeek[];
}

export const STREAMS: { key: Stream; label: string; tone: string; soft: string; ring: string }[] = [
  { key: 'jee', label: 'JEE', tone: 'bg-brand-blue text-white', soft: 'bg-brand-blue-soft text-brand-blue', ring: 'ring-brand-blue/25' },
  { key: 'neet', label: 'NEET', tone: 'bg-teal text-white', soft: 'bg-teal-soft text-teal', ring: 'ring-teal/25' },
];

export const PLACE = ['1st', '2nd', '3rd'];

/** "Sunday, 7 December 2026" from an ISO date, without timezone drift. */
export const sundayLabel = (iso: string, withYear = true) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', ...(withYear ? { year: 'numeric' } : {}) });

export const shortDate = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('') || '?';

/** Round photo, or the student's initials when there is no photo. */
export function TopperAvatar({ name, photo, size = 40, className }: { name: string; photo?: string; size?: number; className?: string }) {
  return (
    <span
      className={cn('relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-white/10 font-semibold', className)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.34) }}
    >
      {photo ? <Image src={photo} alt="" fill sizes={`${size * 2}px`} className="object-cover" /> : <span aria-hidden>{initials(name)}</span>}
    </span>
  );
}

/**
 * Three students on a podium: 2nd, 1st, 3rd from left to right, as on a real one.
 * The list order (1st, 2nd, 3rd) is what screen readers hear.
 */
export function Podium({ stream, toppers }: { stream: (typeof STREAMS)[number]; toppers: PublicTopper[] }) {
  const at = (p: number) => toppers.find((t) => t.place === p);
  const step: Record<number, { order: string; photo: number; block: string }> = {
    1: { order: 'order-2', photo: 112, block: 'h-20 md:h-24' },
    2: { order: 'order-1', photo: 80, block: 'h-12 md:h-14' },
    3: { order: 'order-3', photo: 80, block: 'h-8 md:h-10' },
  };
  return (
    <section aria-labelledby={`podium-${stream.key}`} className="pa-card overflow-hidden">
      <div className="px-5 pt-5">
        <h2 id={`podium-${stream.key}`} className="font-display text-[22px] font-bold">
          {stream.label}
        </h2>
      </div>
      <ol className="mt-6 grid grid-cols-3 items-end gap-2 px-3 sm:gap-3 sm:px-5">
        {[1, 2, 3].map((p) => {
          const t = at(p);
          const s = step[p];
          return (
            <li key={p} className={cn('flex min-w-0 flex-col items-center', s.order)}>
              {t ? (
                <>
                  <TopperAvatar
                    name={t.name}
                    photo={t.photo_url}
                    size={s.photo}
                    className={cn(stream.soft, 'ring-4', p === 1 ? 'ring-mustard' : stream.ring)}
                  />
                  <p className={cn('mt-3 w-full break-words text-center font-semibold leading-tight', p === 1 ? 'text-[16px]' : 'text-[14px]')}>{t.name}</p>
                </>
              ) : (
                <p className="pb-2 text-center text-[13px] text-slate">No {PLACE[p - 1]} place</p>
              )}
              <span className="sr-only">{PLACE[p - 1]} place</span>
              <div className={cn('mt-3 grid w-full place-items-center rounded-t-xl font-display text-[22px] font-bold', s.block, stream.tone)} aria-hidden>
                {p}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
