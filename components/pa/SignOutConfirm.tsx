'use client';

import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { Modal } from './Modal';

/** Ask "Sign out?" before signing out, so an accidental tap does nothing.
 * `ask` opens the question; render `dialog` once next to the button. */
export function useSignOutConfirm(onSignOut: () => Promise<void> | void) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const dialog = (
    <Modal open={open} onOpenChange={(v) => !busy && setOpen(v)} title="Sign out?">
      <p className="text-[16px] text-h5-muted">You will need to sign in again to see your tests, results and orders.</p>
      <div className="mt-6 grid grid-cols-2 gap-3">
        {/* Focus starts on "No, stay": pressing Enter by mistake keeps you signed in. */}
        <button autoFocus type="button" onClick={() => setOpen(false)} disabled={busy} className="h5-btn h5-btn-line h5-btn-lg">
          No, stay
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onSignOut();
            } finally {
              setBusy(false);
              setOpen(false);
            }
          }}
          className="h5-btn h5-btn-lg"
        >
          <LogOut className="h-4 w-4" aria-hidden /> {busy ? 'Signing out…' : 'Yes, sign out'}
        </button>
      </div>
    </Modal>
  );

  return { ask: () => setOpen(true), dialog };
}
