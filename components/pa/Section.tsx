import { cn } from '@/lib/utils';
import { errorMessage } from '@/lib/apiClient';

/** True when the server couldn't be reached or failed, as opposed to answering "not found". */
export const isUnreachable = (err: any) => !err?.response || err.response.status >= 500;

/** Full-page message when a single item couldn't be loaded because the server is unreachable. */
export function Unreachable({ what }: { what: string }) {
  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 md:px-[26px] xl:px-[34px] py-20 text-center">
      <h1 className="font-head text-2xl font-bold">We couldn&apos;t load {what}</h1>
      <p className="mt-2 text-h5-muted">Check your internet connection and try again.</p>
      <button type="button" onClick={() => window.location.reload()} className="h5-btn h5-btn-green mt-5">
        Try again
      </button>
    </div>
  );
}

/** Shown in place of a list when it couldn't be loaded. */
export function LoadError({ error, what, onRetry }: { error: any; what: string; onRetry: () => void }) {
  if (!error) return null;
  return (
    <div className="h5-box px-6 py-10 text-center">
      <p className="font-head text-lg font-semibold">We couldn&apos;t load {what}</p>
      <p className="mx-auto mt-1 max-w-sm text-[15px] text-h5-muted">
        {isUnreachable(error) ? 'Check your internet connection and try again.' : errorMessage(error, 'Try again in a moment.')}
      </p>
      <button type="button" onClick={onRetry} className="h5-btn h5-btn-green mt-4">
        Try again
      </button>
    </div>
  );
}

export function Empty({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="h5-box px-6 py-12 text-center">
      <p className="font-head text-lg font-semibold">{title}</p>
      {body && <p className="mx-auto mt-1 max-w-sm text-[15px] text-h5-muted">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <span className={cn('inline-block h-5 w-5 animate-spin rounded-full border-2 border-h5-green border-t-transparent', className)} aria-label="Loading" />;
}
