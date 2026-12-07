import { cn } from '@/lib/utils';

export interface HomeStatItem {
  key: string;
  value: string;
  label: string;
}

const COLS: Record<number, string> = { 1: 'md:grid-cols-1', 2: 'md:grid-cols-2', 3: 'md:grid-cols-3', 4: 'md:grid-cols-4' };

/**
 * The dark band of numbers under the home page hero. Used by the home page and
 * by the admin preview, so the preview is exactly what visitors see.
 * `loading` keeps the band's height so the page doesn't jump when numbers arrive.
 */
export function StatsBand({ items, loading, className }: { items: HomeStatItem[]; loading?: boolean; className?: string }) {
  if (!loading && !items.length) return null;
  const n = loading ? 4 : items.length;
  return (
    <section className={cn('bg-ink text-white', className)} aria-busy={loading || undefined}>
      <dl className={cn('container grid grid-cols-2 gap-y-6 py-7', COLS[Math.min(n, 4)])}>
        {loading
          ? [0, 1, 2, 3].map((i) => (
              <div key={i} aria-hidden>
                <div className="h-[26px] w-20 animate-pulse rounded bg-white/10 motion-reduce:animate-none" />
                <div className="mt-1.5 h-[13px] w-28 rounded bg-white/5" />
              </div>
            ))
          : items.map((s) => (
              <div key={s.key} className="flex flex-col-reverse justify-end">
                <dt className="mt-1.5 text-[13px] text-white/60">{s.label}</dt>
                <dd className="font-display text-[26px] font-semibold leading-none tabular-nums">{s.value}</dd>
              </div>
            ))}
      </dl>
    </section>
  );
}
