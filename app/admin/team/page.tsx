'use client';

import { useRef, useState } from 'react';
import Image from 'next/image';
import { ArrowDown, ArrowUp, ImagePlus, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import apiClient from '@/lib/apiClient';
import { errorMessage, useList } from '@/lib/data';
import { uploadImage } from '@/lib/upload';
import { cn } from '@/lib/utils';
import { CROP, useImageCropper } from '@/components/pa/ImageCropper';
import { AdminBody, AdminHeader, Check, Field } from '@/components/pa/admin';
import { ConfirmDelete } from '@/components/pa/ConfirmDelete';
import { Modal } from '@/components/pa/Modal';
import { Spinner } from '@/components/pa/Section';

interface Member {
  id: number;
  name: string;
  designation: string;
  photo_public_id: string;
  photo_url: string;
  sort_order: number;
  is_visible: boolean;
}

type Draft = Omit<Member, 'id' | 'sort_order'> & { id?: number };
const EMPTY: Draft = { name: '', designation: '', photo_public_id: '', photo_url: '', is_visible: true };

function Thumb({ m, className }: { m: { name: string; photo_url: string }; className?: string }) {
  return (
    <div className={cn('relative shrink-0 overflow-hidden rounded-xl bg-h5-green-soft', className)}>
      {m.photo_url ? (
        <Image src={m.photo_url} alt="" fill sizes="120px" className="object-cover" />
      ) : (
        <span className="absolute inset-0 grid place-items-center font-head font-bold text-h5-green">{m.name.trim().slice(0, 1).toUpperCase() || '?'}</span>
      )}
    </div>
  );
}

export default function TeamAdminPage() {
  const { items, setItems, loading, error, reload } = useList<Member>('/admin/team');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [removing, setRemoving] = useState<Member | null>(null);
  const [busy, setBusy] = useState(false);

  const move = async (index: number, by: -1 | 1) => {
    const next = [...items];
    const [m] = next.splice(index, 1);
    next.splice(index + by, 0, m);
    const before = items;
    setItems(next);
    try {
      const { data } = await apiClient.post('/admin/team/reorder', { ids: next.map((x) => x.id) });
      setItems(data);
    } catch (e) {
      setItems(before);
      toast.error(errorMessage(e, 'Could not change the order.'));
      reload();
    }
  };

  const toggle = async (m: Member) => {
    try {
      const { data } = await apiClient.patch(`/admin/team/${m.id}`, { is_visible: !m.is_visible });
      setItems(items.map((x) => (x.id === m.id ? data : x)));
      toast.success(data.is_visible ? `${m.name} is shown on the About page` : `${m.name} is hidden`);
    } catch (e) {
      toast.error(errorMessage(e, 'Could not change this person.'));
    }
  };

  const remove = async () => {
    if (!removing) return;
    try {
      await apiClient.delete(`/admin/team/${removing.id}`);
      setItems(items.filter((x) => x.id !== removing.id));
      toast.success(`${removing.name} removed`);
      setRemoving(null);
    } catch (e) {
      toast.error(errorMessage(e, 'Could not remove this person.'));
    }
  };

  const save = async (d: Draft) => {
    setBusy(true);
    const body = { name: d.name.trim(), designation: d.designation.trim(), photo_public_id: d.photo_public_id, photo_url: d.photo_url, is_visible: d.is_visible };
    try {
      if (d.id) {
        const { data } = await apiClient.patch(`/admin/team/${d.id}`, body);
        setItems(items.map((x) => (x.id === d.id ? data : x)));
        toast.success('Changes saved');
      } else {
        const { data } = await apiClient.post('/admin/team', body);
        setItems([...items, data]);
        toast.success(`${data.name} added`);
      }
      setDraft(null);
    } catch (e) {
      toast.error(errorMessage(e, 'Could not save this person.'));
    } finally {
      setBusy(false);
    }
  };

  const shown = items.filter((m) => m.is_visible).length;

  return (
    <>
      <AdminHeader
        title="About page team"
        sub={items.length ? `${shown} of ${items.length} shown on the About page, in this order.` : 'The people who run Pinene Academy, shown on the About page.'}
      >
        <button onClick={() => setDraft({ ...EMPTY })} className="h5-btn h5-btn-green">
          <Plus className="h-4 w-4" aria-hidden /> Add person
        </button>
      </AdminHeader>
      <AdminBody>
        {loading ? (
          <div className="grid place-items-center py-16"><Spinner /></div>
        ) : error ? (
          <div className="h5-box p-8 text-center">
            <p className="text-[15px] text-h5-muted">Couldn&apos;t load the team.</p>
            <button onClick={reload} className="h5-btn h5-btn-line h5-btn-sm mt-3">Try again</button>
          </div>
        ) : items.length === 0 ? (
          <div className="h5-box p-10 text-center">
            <p className="font-head text-lg font-semibold">Add the people who run Pinene Academy</p>
            <p className="mx-auto mt-1 max-w-[380px] text-[15px] text-h5-muted">
              Founders, directors and heads of department. Each shows on the About page with their photo, name and designation. The section stays hidden until you add someone.
            </p>
            <button onClick={() => setDraft({ ...EMPTY })} className="h5-btn h5-btn-green mt-5">
              <Plus className="h-4 w-4" aria-hidden /> Add person
            </button>
          </div>
        ) : (
          <ol className="h5-box divide-y divide-h5-edge">
            {items.map((m, i) => (
              <li key={m.id} className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 p-3 sm:flex-nowrap sm:gap-4 sm:px-5', !m.is_visible && 'bg-h5-soft/60')}>
                <span className="w-5 text-center text-[14px] font-semibold text-h5-muted">{i + 1}</span>
                <Thumb m={m} className={cn('h-[60px] w-12', !m.is_visible && 'opacity-50')} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{m.name}</p>
                  <p className="truncate text-[14px] text-h5-muted">{m.designation}</p>
                  {!m.is_visible && <span className="h5-k mt-1 bg-h5-ice text-h5-muted">Hidden</span>}
                </div>
                <div className="flex shrink-0 items-center gap-1 max-sm:w-full max-sm:justify-end">
                  <button onClick={() => move(i, -1)} disabled={i === 0} className="grid h-11 w-11 place-items-center rounded-lg text-h5-muted hover:bg-h5-soft disabled:opacity-30" aria-label={`Move ${m.name} up`}>
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button onClick={() => move(i, 1)} disabled={i === items.length - 1} className="grid h-11 w-11 place-items-center rounded-lg text-h5-muted hover:bg-h5-soft disabled:opacity-30" aria-label={`Move ${m.name} down`}>
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <button onClick={() => toggle(m)} className="h5-btn h5-btn-line h5-btn-sm max-sm:mr-auto max-sm:ml-8">{m.is_visible ? 'Hide' : 'Show'}</button>
                  <button onClick={() => setDraft({ ...m })} className="grid h-11 w-11 place-items-center rounded-lg text-h5-green hover:bg-h5-green-soft" aria-label={`Edit ${m.name}`}>
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button onClick={() => setRemoving(m)} className="grid h-11 w-11 place-items-center rounded-lg text-h5-red hover:bg-h5-red-soft" aria-label={`Remove ${m.name}`}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ol>
        )}
      </AdminBody>

      {draft && <MemberForm draft={draft} busy={busy} onCancel={() => setDraft(null)} onSave={save} />}
      <ConfirmDelete
        open={!!removing}
        onOpenChange={(v) => !v && setRemoving(null)}
        title={`Remove ${removing?.name}?`}
        body="They disappear from the About page and their photo is deleted. To take them off for a while instead, use Hide."
        confirmLabel="Remove"
        onConfirm={remove}
      />
    </>
  );
}

function MemberForm({ draft, busy, onCancel, onSave }: { draft: Draft; busy: boolean; onCancel: () => void; onSave: (d: Draft) => void }) {
  const [d, setD] = useState<Draft>(draft);
  const [uploading, setUploading] = useState(false);
  const [tried, setTried] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const { crop, dialog: cropDialog } = useImageCropper();

  const pick = async (picked: File | undefined) => {
    if (fileRef.current) fileRef.current.value = '';
    if (!picked) return;
    const file = await crop(picked, CROP.team);
    if (!file) return;
    setUploading(true);
    try {
      const { url, public_id } = await uploadImage(file, 'team', d.name);
      setD((x) => ({ ...x, photo_url: url, photo_public_id: public_id }));
    } catch (e) {
      toast.error(e instanceof Error && !('response' in e) ? e.message : errorMessage(e, 'Could not upload the photo.'));
    } finally {
      setUploading(false);
    }
  };

  const nameMissing = !d.name.trim();
  const roleMissing = !d.designation.trim();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (nameMissing || roleMissing || uploading) return;
    onSave(d);
  };

  return (
    <Modal open onOpenChange={(v) => !v && !busy && onCancel()} title={draft.id ? `Edit ${draft.name}` : 'Add person'} className="md:max-w-[560px]">
      <form onSubmit={submit} className="grid gap-5 sm:grid-cols-[140px_minmax(0,1fr)]" noValidate>
        <div>
          <Thumb m={d} className="aspect-[4/5] w-full max-sm:w-[120px]" />
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" id="team-photo" onChange={(e) => pick(e.target.files?.[0])} />
          <label htmlFor="team-photo" className={cn('h5-btn h5-btn-line h5-btn-sm mt-2 w-full cursor-pointer max-sm:w-[120px]', uploading && 'pointer-events-none opacity-60')}>
            <ImagePlus className="h-4 w-4" aria-hidden /> {uploading ? 'Uploading…' : d.photo_url ? 'Change photo' : 'Add photo'}
          </label>
          {d.photo_url && !uploading && (
            <button type="button" onClick={() => setD({ ...d, photo_url: '', photo_public_id: '' })} className="mt-1 w-full text-[13px] text-h5-muted underline max-sm:w-[120px]">
              Remove photo
            </button>
          )}
        </div>
        <div className="space-y-4">
          <Field label="Name">
            <input className="h5-input" value={d.name} maxLength={80} autoFocus onChange={(e) => setD({ ...d, name: e.target.value })} placeholder="Dr. Ananya Mishra" aria-invalid={tried && nameMissing} />
            {tried && nameMissing && <p className="mt-1 text-[13px] text-h5-red">Enter the person’s name.</p>}
          </Field>
          <Field label="Designation">
            <input className="h5-input" value={d.designation} maxLength={80} onChange={(e) => setD({ ...d, designation: e.target.value })} placeholder="Founder and Director" aria-invalid={tried && roleMissing} />
            {tried && roleMissing && <p className="mt-1 text-[13px] text-h5-red">Enter their designation.</p>}
          </Field>
          <Check label="Show on the About page" checked={d.is_visible} onChange={(v) => setD({ ...d, is_visible: v })} />
          <p className="text-[13px] text-h5-muted">Photos are cropped to a 4:5 portrait. Without a photo, their initial shows instead.</p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:col-span-2">
          <button type="button" onClick={onCancel} disabled={busy} className="h5-btn h5-btn-line h5-btn-lg">Cancel</button>
          <button type="submit" disabled={busy || uploading} className="h5-btn h5-btn-green h5-btn-lg">{busy ? 'Saving…' : draft.id ? 'Save changes' : 'Add person'}</button>
        </div>
      </form>
      {cropDialog}
    </Modal>
  );
}
