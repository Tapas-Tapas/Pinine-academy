'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Plus, Upload, X } from 'lucide-react';
import apiClient, { apiError } from '@/lib/apiClient';
import { errorMessage, useList } from '@/lib/data';
import { uploadImage } from '@/lib/upload';
import { CROP, useImageCropper } from '@/components/pa/ImageCropper';
import { AdminBody, AdminHeader } from '@/components/pa/admin';
import { ConfirmDelete } from '@/components/pa/ConfirmDelete';
import { Modal } from '@/components/pa/Modal';
import { Spinner } from '@/components/pa/Section';
import { PLACE, STREAMS, Stream, TopperAvatar, shortDate, sundayLabel } from '@/components/pa/toppers';
import { cn } from '@/lib/utils';

interface Row {
  stream: Stream;
  place: number;
  student_name: string;
  photo_public_id: string;
  photo_url: string;
}

interface Week {
  id: number;
  test_date: string;
  status: 'draft' | 'published';
  permission_confirmed: boolean;
  updated_at: string;
  toppers: Row[];
}

type Slot = { student_name: string; photo_public_id: string; photo_url: string };
type Slots = Record<Stream, Slot[]>;

const blank = (): Slot => ({ student_name: '', photo_public_id: '', photo_url: '' });

const toSlots = (w: Week): Slots => {
  const s: Slots = { jee: [blank(), blank(), blank()], neet: [blank(), blank(), blank()] };
  w.toppers.forEach((t) => (s[t.stream][t.place - 1] = { student_name: t.student_name, photo_public_id: t.photo_public_id, photo_url: t.photo_url }));
  return s;
};

const toRows = (s: Slots): Row[] =>
  (['jee', 'neet'] as Stream[]).flatMap((stream) =>
    s[stream].flatMap((x, i) => (x.student_name.trim() ? [{ stream, place: i + 1, ...x, student_name: x.student_name.trim() }] : [])),
  );

/** The most recent Sunday (today, if today is Sunday), as YYYY-MM-DD in local time. */
const lastSunday = () => {
  const d = new Date();
  d.setDate(d.getDate() - d.getDay());
  return d.toLocaleDateString('en-CA');
};

export default function WeeklyToppersAdminPage() {
  const { items: weeks, setItems: setWeeks, loading, error, reload } = useList<Week>('/admin/weekly-toppers');
  const [selected, setSelected] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (selected === null && weeks.length) setSelected(weeks[0].id);
    if (selected !== null && !loading && !weeks.some((w) => w.id === selected)) setSelected(weeks[0]?.id ?? null);
  }, [weeks, selected, loading]);

  const week = weeks.find((w) => w.id === selected) || null;
  const replace = (w: Week) => setWeeks((list) => list.map((x) => (x.id === w.id ? w : x)));

  return (
    <>
      <AdminHeader title="Weekly toppers" sub="The top 3 in JEE and NEET from each Sunday test. The home page shows the two 1st places.">
        <button className="btn btn-teal" onClick={() => setAdding(true)}>
          <Plus className="h-4 w-4" /> Add a Sunday
        </button>
      </AdminHeader>
      <AdminBody className="pb-24 md:pb-10">
        {error ? (
          <div className="pa-card p-5 text-sm">
            <p className="font-semibold">Could not load the weekly toppers.</p>
            <p className="mt-1 text-slate">Check that the backend is running, then try again.</p>
            <button className="btn btn-outline btn-sm mt-3" onClick={reload}>
              Try again
            </button>
          </div>
        ) : loading ? (
          <div className="grid place-items-center py-16">
            <Spinner />
          </div>
        ) : weeks.length ? (
          <div className="grid gap-4 lg:grid-cols-[230px_minmax(0,1fr)]">
            <nav aria-label="Sundays" className="pa-card self-start p-2">
              <ul className="flex gap-1 overflow-x-auto lg:flex-col">
                {weeks.map((w) => (
                  <li key={w.id} className="shrink-0">
                    <button
                      onClick={() => setSelected(w.id)}
                      aria-current={w.id === selected ? 'true' : undefined}
                      className={cn(
                        'flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-[14px] hover:bg-paper',
                        w.id === selected && 'bg-teal-soft font-semibold text-teal',
                      )}
                    >
                      <span className="whitespace-nowrap">{shortDate(w.test_date)}</span>
                      <span className={cn('h-2 w-2 shrink-0 rounded-full', w.status === 'published' ? 'bg-teal' : 'bg-line')} />
                      <span className="sr-only">{w.status === 'published' ? 'on the site' : 'draft'}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
            {week && (
              <WeekEditor
                key={week.id + week.updated_at}
                week={week}
                onSaved={replace}
                onDeleted={() => setWeeks((list) => list.filter((x) => x.id !== week.id))}
                onConflict={reload}
              />
            )}
          </div>
        ) : (
          <div className="pa-card px-6 py-12 text-center">
            <p className="font-display text-lg font-semibold">No Sundays yet</p>
            <p className="mx-auto mt-1 max-w-[46ch] text-sm text-slate">
              After each Sunday test, add the top 3 students for JEE and NEET. Until a week is published, the home page leaves the toppers card out.
            </p>
            <button className="btn btn-teal mt-5" onClick={() => setAdding(true)}>
              <Plus className="h-4 w-4" /> Add last Sunday
            </button>
          </div>
        )}
      </AdminBody>

      {adding && (
        <AddWeek
          onClose={() => setAdding(false)}
          onAdded={(w) => {
            setWeeks((list) => [w, ...list].sort((a, b) => b.test_date.localeCompare(a.test_date)));
            setSelected(w.id);
            setAdding(false);
          }}
        />
      )}
    </>
  );
}

function AddWeek({ onClose, onAdded }: { onClose: () => void; onAdded: (w: Week) => void }) {
  const [date, setDate] = useState(lastSunday());
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const isSunday = new Date(`${date}T00:00:00`).getDay() === 0;

  const add = async () => {
    setBusy(true);
    try {
      const { data } = await apiClient.post('/admin/weekly-toppers', { test_date: date });
      toast.success(`${shortDate(date)} added. Now type the top 3 names.`);
      onAdded(data);
    } catch (e) {
      const f = apiError(e)?.fields?.test_date;
      setErr(f ? String(Array.isArray(f) ? f[0] : f) : errorMessage(e, 'Could not add the Sunday.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onOpenChange={(v) => !v && onClose()} title="Add a Sunday test">
      <label className="block">
        <span className="field-label">Test date</span>
        <input
          type="date"
          className={cn('field', err && 'border-live')}
          value={date}
          max={lastSunday()}
          step={7}
          onChange={(e) => {
            setDate(e.target.value);
            setErr('');
          }}
        />
        <span className={cn('field-hint', (err || !isSunday) && 'text-live')}>
          {err || (isSunday ? sundayLabel(date) : 'Choose a Sunday, the day the weekly test is held.')}
        </span>
      </label>
      <div className="mt-6 grid grid-cols-2 gap-3">
        <button className="btn btn-ghost btn-lg" onClick={onClose}>
          Cancel
        </button>
        <button className="btn btn-teal btn-lg" disabled={busy || !isSunday} onClick={add}>
          {busy ? 'Adding…' : 'Add'}
        </button>
      </div>
    </Modal>
  );
}

function WeekEditor({
  week,
  onSaved,
  onDeleted,
  onConflict,
}: {
  week: Week;
  onSaved: (w: Week) => void;
  onDeleted: () => void;
  onConflict: () => void;
}) {
  const [slots, setSlots] = useState<Slots>(() => toSlots(week));
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  const { crop, dialog: cropDialog } = useImageCropper();
  const [publishing, setPublishing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const published = week.status === 'published';

  const dirty = useMemo(() => JSON.stringify(toRows(slots)) !== JSON.stringify(toRows(toSlots(week))), [slots, week]);
  const filled = toRows(slots).length;

  const update = (stream: Stream, i: number, patch: Partial<Slot>) =>
    setSlots((s) => ({ ...s, [stream]: s[stream].map((x, j) => (j === i ? { ...x, ...patch } : x)) }));

  const handle = (e: unknown, fallback: string) => {
    const code = apiError(e)?.code;
    toast.error(errorMessage(e, fallback));
    if (code === 'stale_edit' || code === 'not_found') onConflict();
  };

  const save = async () => {
    setSaving(true);
    try {
      const { data } = await apiClient.patch(`/admin/weekly-toppers/${week.id}`, { toppers: toRows(slots), updated_at: week.updated_at });
      onSaved(data);
      toast.success(published ? 'Saved. The site shows the change now.' : 'Saved as a draft');
    } catch (e) {
      handle(e, 'Could not save the toppers.');
    } finally {
      setSaving(false);
    }
  };

  const unpublish = async () => {
    try {
      const { data } = await apiClient.post(`/admin/weekly-toppers/${week.id}/unpublish`);
      onSaved(data);
      toast.success('Taken off the site');
    } catch (e) {
      handle(e, 'Could not unpublish.');
    }
  };

  const remove = async () => {
    try {
      await apiClient.delete(`/admin/weekly-toppers/${week.id}`);
      toast.success(`${shortDate(week.test_date)} deleted, photos included`);
      setDeleting(false);
      onDeleted();
    } catch (e) {
      handle(e, 'Could not delete the week.');
    }
  };

  return (
    <section className="pa-card p-5 md:p-6" aria-labelledby="week-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="week-title" className="font-display text-[20px] font-bold">
            {sundayLabel(week.test_date)}
          </h2>
          <p className="text-[13px] text-slate">
            {published ? 'On the site. Changes show as soon as you save.' : 'Draft. Visitors can’t see it until you publish.'}
          </p>
        </div>
        <span className={cn('tag', published ? 'bg-teal-soft text-teal' : 'bg-paper-2 text-ink')}>{published ? 'On the site' : 'Draft'}</span>
      </div>

      <div className="mt-5 grid gap-5 md:grid-cols-2">
        {STREAMS.map((st) => (
          <fieldset key={st.key} className="rounded-2xl border border-line p-4">
            <legend className={cn('rounded-md px-2 py-0.5 text-[13px] font-bold', st.soft)}>{st.label}</legend>
            <ol className="mt-1 space-y-3">
              {slots[st.key].map((x, i) => (
                <SlotRow
                  key={i}
                  place={i + 1}
                  stream={st}
                  slot={x}
                  uploading={uploading === `${st.key}${i}`}
                  onChange={(p) => update(st.key, i, p)}
                  onUpload={async (picked) => {
                    const file = await crop(picked, CROP.topper);
                    if (!file) return;
                    setUploading(`${st.key}${i}`);
                    try {
                      const { url, public_id } = await uploadImage(file, 'topper', `${st.key} place ${i + 1}`);
                      update(st.key, i, { photo_url: url, photo_public_id: public_id });
                    } catch (e) {
                      toast.error(e instanceof Error && !('response' in e) ? e.message : errorMessage(e, 'Could not upload the photo.'));
                    } finally {
                      setUploading(null);
                    }
                  }}
                />
              ))}
            </ol>
          </fieldset>
        ))}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-line pt-5">
        <button className="btn btn-teal" disabled={!dirty || saving || !!uploading} onClick={save}>
          {saving ? 'Saving…' : 'Save changes'}
        </button>
        {published ? (
          <button className="btn btn-ghost" onClick={unpublish}>
            Unpublish
          </button>
        ) : (
          <button
            className="btn btn-teal"
            disabled={dirty || !filled}
            title={dirty ? 'Save your changes first' : !filled ? 'Add at least one student' : undefined}
            onClick={() => setPublishing(true)}
          >
            Publish
          </button>
        )}
        <span className="flex-1" />
        <button className="btn btn-ghost text-live" onClick={() => setDeleting(true)}>
          Delete this Sunday
        </button>
      </div>
      {!published && dirty && <p className="mt-2 text-[12px] text-slate">Save your changes, then publish.</p>}

      {publishing && (
        <PublishModal
          week={week}
          onClose={() => setPublishing(false)}
          onPublished={(w) => {
            onSaved(w);
            setPublishing(false);
          }}
          onError={(e) => handle(e, 'Could not publish.')}
        />
      )}
      <ConfirmDelete
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete ${shortDate(week.test_date)}?`}
        body="This removes this Sunday's toppers and their photos for good. To hide them for now, use Unpublish instead."
        onConfirm={remove}
      />
      {cropDialog}
    </section>
  );
}

function SlotRow({
  place,
  stream,
  slot,
  uploading,
  onChange,
  onUpload,
}: {
  place: number;
  stream: (typeof STREAMS)[number];
  slot: Slot;
  uploading: boolean;
  onChange: (p: Partial<Slot>) => void;
  onUpload: (f: File) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const id = `${stream.key}-${place}`;
  return (
    <li className="flex items-center gap-3">
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        disabled={uploading}
        className="group relative rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
        aria-label={`${slot.photo_url ? 'Change' : 'Upload'} photo for ${PLACE[place - 1]} place ${stream.label}`}
      >
        <TopperAvatar
          name={slot.student_name || String(place)}
          photo={slot.photo_url}
          size={48}
          className={cn(stream.soft, 'ring-2', place === 1 ? 'ring-mustard' : 'ring-transparent')}
        />
        <span className="absolute inset-0 grid place-items-center rounded-full bg-ink/55 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          {uploading ? <Spinner /> : <Upload className="h-4 w-4" />}
        </span>
      </button>
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => (e.target.files?.[0] && onUpload(e.target.files[0]), (e.target.value = ''))} />
      <div className="min-w-0 flex-1">
        <label htmlFor={id} className="mb-1 block text-[12px] font-semibold text-slate">
          {PLACE[place - 1]} place
        </label>
        <input id={id} className="field" maxLength={60} value={slot.student_name} placeholder="Student name" onChange={(e) => onChange({ student_name: e.target.value })} />
      </div>
      {(slot.student_name || slot.photo_url) && (
        <button
          type="button"
          className="mt-5 grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate hover:bg-paper"
          aria-label={`Clear ${PLACE[place - 1]} place ${stream.label}`}
          onClick={() => onChange(blank())}
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </li>
  );
}

function PublishModal({
  week,
  onClose,
  onPublished,
  onError,
}: {
  week: Week;
  onClose: () => void;
  onPublished: (w: Week) => void;
  onError: (e: unknown) => void;
}) {
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const publish = async () => {
    setBusy(true);
    try {
      const { data } = await apiClient.post(`/admin/weekly-toppers/${week.id}/publish`, { permission_confirmed: true });
      toast.success(`${shortDate(week.test_date)} is on the site now`);
      onPublished(data);
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onOpenChange={(v) => !v && onClose()} title={`Publish ${shortDate(week.test_date)}?`}>
      <p className="text-sm text-slate">The top 3 go on the toppers page, and the two 1st places on the home page.</p>
      <label className="mt-4 flex items-start gap-2.5 rounded-xl bg-paper p-3 text-[14px]">
        <input type="checkbox" className="check mt-0.5" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        <span>These students agreed to have their name and photo shown, through a parent or guardian for anyone under 18.</span>
      </label>
      <div className="mt-6 grid grid-cols-2 gap-3">
        <button className="btn btn-ghost btn-lg" onClick={onClose}>
          Cancel
        </button>
        <button className="btn btn-teal btn-lg" disabled={!agreed || busy} onClick={publish}>
          {busy ? 'Publishing…' : 'Publish'}
        </button>
      </div>
    </Modal>
  );
}
