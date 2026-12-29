'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import apiClient from '@/lib/apiClient';
import { errorMessage, useList } from '@/lib/data';
import { inr } from '@/lib/pinene';
import type { BookSet } from '@/lib/sets';
import { Spinner } from './Section';

type AdminSet = BookSet & { is_active: boolean };

/** Admin: the price of each book set (per student), and whether it is on sale. */
export function SetPrices() {
  const { items, setItems, loading } = useList<AdminSet>('/admin/book-sets');
  const [draft, setDraft] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<number | null>(null);

  const save = async (s: AdminSet, body: Partial<AdminSet>) => {
    setBusy(s.id);
    try {
      const r = await apiClient.patch(`/admin/book-sets/${s.id}`, body);
      setItems((all) => all.map((x) => (x.id === s.id ? r.data : x)));
      setDraft(({ [s.id]: _, ...rest }) => rest);
      toast.success(`Saved the ${s.name}, Class ${s.class_level}`);
    } catch (e) {
      toast.error(errorMessage(e, 'Could not save the set.'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="h5-box p-5">
      <h2 className="font-head text-lg font-semibold">Book sets</h2>
      <p className="mt-0.5 text-[14px] text-h5-muted">Books are sold only as these sets. Prices are per student; orders already placed keep their price.</p>
      {loading ? (
        <Spinner />
      ) : (
        <ul className="mt-3 divide-y divide-h5-edge">
          {items.map((s) => {
            const v = draft[s.id] ?? String(Number(s.price));
            const changed = v !== String(Number(s.price));
            return (
              <li key={s.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-[180px] flex-1">
                  <p className="font-semibold">
                    {s.name}, Class {s.class_level}
                  </p>
                  <p className="text-[13px] text-h5-muted">
                    {s.volumes} volumes · {s.subjects}
                  </p>
                </div>
                <label className="flex items-center gap-2 text-[14px]">
                  <span className="text-h5-muted">₹</span>
                  <input
                    className="h5-input num w-28"
                    inputMode="numeric"
                    aria-label={`Price of the ${s.name}, Class ${s.class_level}`}
                    value={v}
                    onChange={(e) => setDraft((d) => ({ ...d, [s.id]: e.target.value.replace(/[^\d]/g, '') }))}
                  />
                </label>
                <button
                  className="h5-btn h5-btn-green h5-btn-sm"
                  disabled={!changed || !Number(v) || busy === s.id}
                  onClick={() => save(s, { price: v })}
                  aria-label={`Save price ${inr(Number(v))} for the ${s.name}, Class ${s.class_level}`}
                >
                  Save
                </button>
                <label className="flex items-center gap-2 text-[14px]">
                  <input type="checkbox" checked={s.is_active} disabled={busy === s.id} onChange={(e) => save(s, { is_active: e.target.checked })} />
                  On sale
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
