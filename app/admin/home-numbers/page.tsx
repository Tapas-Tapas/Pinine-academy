'use client';

import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import apiClient from '@/lib/apiClient';
import { errorMessage } from '@/lib/data';
import { AdminBody, AdminHeader, MobileActions } from '@/components/pa/admin';
import { Spinner } from '@/components/pa/Section';
import { HomeStatItem, StatsBand } from '@/components/pa/StatsBand';
import { cn } from '@/lib/utils';

type Mode = 'auto' | 'custom' | 'hidden';

interface Stat {
  key: string;
  mode: Mode;
  custom_value: string;
  label: string;
  show_from: number;
  count: number;
  auto_value: string;
  updated_at: string;
}

/** What each automatic count is made of, in the admin's words. */
const COUNTS: Record<string, { title: string; counts: string; example: string }> = {
  students: { title: 'Students', counts: 'Students with a verified email whose account is active.', example: '5,000+' },
  tests_taken: { title: 'Mock tests taken', counts: 'Mock tests and papers students have finished and submitted.', example: '20,000+' },
  books: { title: 'Books', counts: 'Books listed in the store (not hidden).', example: '40+' },
  papers: { title: 'Previous-year papers', counts: 'Previous-year papers published on the site.', example: '2015–2026' },
};

const MODES: [Mode, string][] = [
  ['auto', 'Automatic'],
  ['custom', 'My number'],
  ['hidden', 'Hide'],
];

const fmt = (n: number) => n.toLocaleString('en-IN');
const editable = (s: Stat) => ({ mode: s.mode, custom_value: s.custom_value.trim(), label: s.label.trim(), show_from: s.show_from });

/** The value the band will show for this stat, or null when it stays hidden. */
function shownValue(s: Stat): string | null {
  if (s.mode === 'hidden') return null;
  if (s.mode === 'custom') return s.custom_value.trim() || null;
  return s.count >= Math.max(s.show_from, 1) ? s.auto_value : null;
}

export default function HomeNumbersPage() {
  const [saved, setSaved] = useState<Stat[] | null>(null);
  const [draft, setDraft] = useState<Stat[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, Record<string, string>>>({});

  const load = () => {
    setLoadError(false);
    apiClient
      .get('/admin/home-stats')
      .then(({ data }) => {
        setSaved(data.items);
        setDraft(data.items);
      })
      .catch(() => setLoadError(true));
  };
  useEffect(load, []);

  const dirty = useMemo(
    () => !!saved && draft.some((d, i) => JSON.stringify(editable(d)) !== JSON.stringify(editable(saved[i]))),
    [draft, saved],
  );

  const preview: HomeStatItem[] = draft.flatMap((s) => {
    const v = shownValue(s);
    return v ? [{ key: s.key, value: v, label: s.label.trim() || COUNTS[s.key]?.title.toLowerCase() || s.key }] : [];
  });

  const update = (key: string, patch: Partial<Stat>) => {
    setDraft((d) => d.map((s) => (s.key === key ? { ...s, ...patch } : s)));
    setErrors((e) => ({ ...e, [key]: {} }));
  };

  const save = async () => {
    const local: Record<string, Record<string, string>> = {};
    draft.forEach((s) => {
      const e: Record<string, string> = {};
      if (!s.label.trim()) e.label = 'Write what the number counts, for example "students registered".';
      if (s.mode === 'custom' && !s.custom_value.trim()) e.custom_value = 'Type the number to show, or switch back to Automatic.';
      if (Object.keys(e).length) local[s.key] = e;
    });
    setErrors(local);
    if (Object.keys(local).length) {
      toast.error('Some numbers need fixing before you can save.');
      return;
    }
    setSaving(true);
    try {
      const { data } = await apiClient.put('/admin/home-stats', { items: draft.map((s) => ({ key: s.key, ...editable(s) })) });
      setSaved(data.items);
      setDraft(data.items);
      toast.success('Saved. The home page shows the new numbers now.');
    } catch (e) {
      toast.error(errorMessage(e, 'Could not save the numbers.'));
    } finally {
      setSaving(false);
    }
  };

  const actions = (
    <>
      <button className="btn btn-ghost" disabled={!dirty || saving} onClick={() => saved && (setDraft(saved), setErrors({}))}>
        Undo changes
      </button>
      <button className="btn btn-teal" disabled={!dirty || saving} onClick={save}>
        {saving ? 'Saving…' : 'Save changes'}
      </button>
    </>
  );

  return (
    <>
      <AdminHeader title="Home page numbers" sub="The dark band under the home page headline. Counts update on their own every few minutes.">
        <div className="hidden gap-2 md:flex">{actions}</div>
      </AdminHeader>
      <AdminBody className="pb-28 md:pb-10">
        {loadError ? (
          <div className="pa-card p-6 text-sm">
            <p className="font-semibold">Could not load the numbers.</p>
            <p className="mt-1 text-slate">Check that the backend is running, then try again.</p>
            <button className="btn btn-outline btn-sm mt-3" onClick={load}>
              Try again
            </button>
          </div>
        ) : !saved ? (
          <div className="grid place-items-center py-16">
            <Spinner />
          </div>
        ) : (
          <>
            <section aria-labelledby="preview-title">
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <h2 id="preview-title" className="text-[13px] font-semibold">
                  Preview
                </h2>
                <p className="text-[12px] text-slate">{dirty ? 'Unsaved changes' : 'Same as the live home page'}</p>
              </div>
              <div className="overflow-hidden rounded-xl ring-1 ring-line [&_.container]:px-5">
                {preview.length ? (
                  <StatsBand items={preview} />
                ) : (
                  <p className="bg-paper-2 px-5 py-7 text-sm text-slate">Every number is hidden, so the home page skips the band.</p>
                )}
              </div>
            </section>

            <ul className="grid gap-3 lg:grid-cols-2">
              {draft.map((s) => (
                <StatRow key={s.key} stat={s} errors={errors[s.key] || {}} onChange={(p) => update(s.key, p)} />
              ))}
            </ul>
          </>
        )}
      </AdminBody>
      {saved && <MobileActions>{actions}</MobileActions>}
    </>
  );
}

function StatRow({ stat: s, errors, onChange }: { stat: Stat; errors: Record<string, string>; onChange: (p: Partial<Stat>) => void }) {
  const info = COUNTS[s.key] || { title: s.key, counts: '', example: '' };
  const id = `stat-${s.key}`;
  const shown = shownValue(s);
  const waiting = s.mode === 'auto' && !shown;

  return (
    <li className="pa-card flex flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-[17px] font-semibold">{info.title}</h3>
          <p className="mt-0.5 text-[13px] text-slate">{info.counts}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-display text-[22px] font-semibold leading-none tabular-nums">{fmt(s.count)}</p>
          <p className="mt-1 text-[11px] text-slate">counted now</p>
        </div>
      </div>

      <div className="seg mt-4 self-start" role="radiogroup" aria-label={`${info.title}: what to show`}>
        {MODES.map(([m, l]) => (
          <button key={m} type="button" role="radio" aria-checked={s.mode === m} data-active={s.mode === m} onClick={() => onChange({ mode: m })}>
            {l}
          </button>
        ))}
      </div>

      {s.mode !== 'hidden' && (
        <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          {s.mode === 'custom' ? (
            <div>
              <label htmlFor={`${id}-value`} className="field-label">
                Number to show
              </label>
              <input
                id={`${id}-value`}
                className={cn('field', errors.custom_value && 'border-live')}
                maxLength={24}
                value={s.custom_value}
                placeholder={info.example}
                aria-invalid={!!errors.custom_value || undefined}
                aria-describedby={`${id}-value-hint`}
                onChange={(e) => onChange({ custom_value: e.target.value })}
              />
              <p id={`${id}-value-hint`} className={cn('field-hint', errors.custom_value && 'text-live')}>
                {errors.custom_value || 'Shown exactly as typed. Use it to include offline students, or a year range.'}
              </p>
            </div>
          ) : (
            <div>
              <label htmlFor={`${id}-from`} className="field-label">
                Show once it reaches
              </label>
              <input
                id={`${id}-from`}
                className="field tabular-nums"
                type="number"
                inputMode="numeric"
                min={0}
                value={s.show_from}
                aria-describedby={`${id}-from-hint`}
                onChange={(e) => onChange({ show_from: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
              />
              <p id={`${id}-from-hint`} className="field-hint">
                {waiting
                  ? `Hidden for now: ${fmt(Math.max(s.show_from, 1) - s.count)} to go.`
                  : s.count >= 100
                    ? `Shows as ${s.auto_value}, rounded down so it stays true.`
                    : `Shows as ${s.auto_value}.`}
              </p>
            </div>
          )}
          <div>
            <label htmlFor={`${id}-label`} className="field-label">
              Words under the number
            </label>
            <input
              id={`${id}-label`}
              className={cn('field', errors.label && 'border-live')}
              maxLength={40}
              value={s.label}
              aria-invalid={!!errors.label || undefined}
              aria-describedby={errors.label ? `${id}-label-err` : undefined}
              onChange={(e) => onChange({ label: e.target.value })}
            />
            {errors.label && (
              <p id={`${id}-label-err`} className="field-hint text-live">
                {errors.label}
              </p>
            )}
          </div>
        </div>
      )}

      {s.mode === 'hidden' && <p className="mt-4 text-[13px] text-slate">Not shown on the home page.</p>}
    </li>
  );
}
