'use client';

import { Lock } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { ACCESS_LABEL, ACCESS_PHRASE, AccessKind, accessUntil, fmtAccessDate, hasAccess, todayIST } from '@/lib/access';
import { cn } from '@/lib/utils';
import { Panel } from './dash';

/** The action label for a test the signed-in student can't take. */
export const NEEDS_ACCESS = 'Needs access';

/** Shown in place of the test button: a status, not something to press. */
export function NeedsAccess({ className, size = 'md' }: { className?: string; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span
      className={cn(
        'inline-flex cursor-not-allowed select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-paper font-semibold text-slate',
        size === 'sm' ? 'h-8 px-3 text-[13px]' : size === 'lg' ? 'h-12 px-5 text-[15px]' : 'h-10 px-4 text-[14px]',
        className
      )}
    >
      <Lock className="h-3.5 w-3.5" aria-hidden />
      {NEEDS_ACCESS}
    </span>
  );
}

/** Dashboard panel: which tests the student may take, and until when. */
export function ExamAccessPanel() {
  const { user } = useAuth();
  if (!user || user.role === 'admin') return null;
  const kinds: AccessKind[] = ['live', 'practice'];
  return (
    <Panel title="Your exam access">
      <ul className="grid gap-2 sm:grid-cols-2">
        {kinds.map((k) => {
          const until = accessUntil(user, k);
          const on = hasAccess(user, k);
          return (
            <li key={k} className="flex items-center justify-between gap-3 rounded-xl bg-paper px-3.5 py-3">
              <span className="text-[14px] font-semibold">{ACCESS_LABEL[k]}</span>
              <span className={cn('tag whitespace-nowrap', on ? 'bg-teal-soft text-teal' : 'bg-paper-2 text-slate')}>
                {on ? `Until ${fmtAccessDate(until!)}` : until && until < todayIST() ? `Ended ${fmtAccessDate(until)}` : NEEDS_ACCESS}
              </span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/** Shown on a test page when the signed-in student can't take it. */
export function LockedTestNote({ kind }: { kind: AccessKind }) {
  const { user } = useAuth();
  const what = ACCESS_PHRASE[kind];
  const until = accessUntil(user, kind);
  return (
    <div className="mt-6 flex gap-3 rounded-xl border border-line bg-paper p-4 text-[14px]">
      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate" aria-hidden />
      <p>
        <span className="font-semibold">{until ? `Your access to ${what} ended on ${fmtAccessDate(until)}.` : `Your account needs access to take ${what}.`}</span>{' '}
        <span className="text-slate">You can still read about this test.</span>
      </p>
    </div>
  );
}
