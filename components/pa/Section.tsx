import { cn } from '@/lib/utils';

/** Small rounded label used above section headings in the design. */
export function Kicker({ children, tone = 'teal', className }: { children: React.ReactNode; tone?: 'teal' | 'mustard' | 'onDark'; className?: string }) {
  const cls = {
    teal: 'bg-teal-soft text-teal',
    mustard: 'bg-mustard-soft text-mustard-dark',
    onDark: 'bg-white/10 text-[#7FE0D0]',
  }[tone];
  return <span className={cn('inline-block rounded-md px-2 py-1 text-[10.5px] font-bold uppercase tracking-[0.06em]', cls, className)}>{children}</span>;
}

export function PageTitle({ title, lead, children, className }: { title: string; lead?: React.ReactNode; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-4 md:flex-row md:items-end md:justify-between', className)}>
      <div>
        <h1 className="font-display text-[34px] font-bold leading-[1.08] md:text-[44px]">{title}</h1>
        {lead && <p className="mt-3 max-w-[560px] text-[15px] leading-relaxed text-slate">{lead}</p>}
      </div>
      {children}
    </div>
  );
}

export function SampleNote({ show, children }: { show: boolean; children?: React.ReactNode }) {
  if (!show) return null;
  return (
    <p className="rounded-lg border border-dashed border-mustard/60 bg-mustard-soft/60 px-3 py-2 text-[12px] text-mustard-dark">
      {children || 'Showing sample data – the server returned nothing for this list.'}
    </p>
  );
}

export function Empty({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="pa-card px-6 py-12 text-center">
      <p className="font-display text-lg font-semibold">{title}</p>
      {body && <p className="mx-auto mt-1 max-w-sm text-sm text-slate">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <span className={cn('inline-block h-5 w-5 animate-spin rounded-full border-2 border-teal border-t-transparent', className)} aria-label="Loading" />;
}
