'use client';

import { useState } from 'react';
import { Modal } from './Modal';

export function ConfirmDelete({
  open,
  onOpenChange,
  title,
  body,
  confirmLabel = 'Delete',
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  body: React.ReactNode;
  confirmLabel?: string;
  onConfirm: () => Promise<void> | void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal open={open} onOpenChange={onOpenChange} title={title}>
      <p className="text-sm text-slate">{body}</p>
      <div className="mt-6 grid grid-cols-2 gap-3">
        <button onClick={() => onOpenChange(false)} className="btn btn-ghost btn-lg">
          Cancel
        </button>
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await onConfirm();
            setBusy(false);
          }}
          className="btn btn-danger btn-lg"
        >
          {busy ? 'Working…' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
