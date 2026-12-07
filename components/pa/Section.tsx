import { cn } from '@/lib/utils';
import { errorMessage } from '@/lib/apiClient';

/** Small rounded label used above section headings in the design. */
export function Kicker({ children, tone = 'teal', className }: { children: React.ReactNode; tone?: 'teal' | 'mustard' | 'onDark'; className?: string }) {
  const cls = {
    teal: 'bg-teal-soft text-teal',
    mustard: 'bg-mustard-soft text-mustard-dark',
    onDark: 'bg-white/10 text-brand-light-2',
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

/** True when the server couldn't be reached or failed, as opposed to answering "not found". */
export const isUnreachable = (err: any) => !err?.response || err.response.status >= 500;

/** Full-page message when a single item couldn't be loaded because the server is unreachable. */
export function Unreachable({ what }: { what: string }) {
  return (
    <div className="container py-20 text-center">
      <h1 className="font-display text-2xl font-bold">We couldn&apos;t load {what}</h1>
      <p className="mt-2 text-slate">Check your internet connection and try again.</p>
      <button type="button" onClick={() => window.location.reload()} className="btn btn-teal mt-5">
        Try again
      </button>
    </div>
  );
}

/** Shown in place of a list when it couldn't be loaded. */
export function LoadError({ error, what, onRetry }: { error: any; what: string; onRetry: () => void }) {
  if (!error) return null;
  return (
    <div className="pa-card px-6 py-10 text-center">
      <p className="font-display text-lg font-semibold">We couldn&apos;t load {what}</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-slate">
        {isUnreachable(error) ? 'Check your internet connection and try again.' : errorMessage(error, 'Try again in a moment.')}
      </p>
      <button type="button" onClick={onRetry} className="btn btn-teal mt-4">
        Try again
      </button>
    </div>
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
