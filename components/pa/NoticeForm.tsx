'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ImagePlus, Paperclip, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import apiClient, { listOf } from '@/lib/apiClient';
import { errorMessage } from '@/lib/data';
import { AdminNotice, ApiExam, NOTICE_AUDIENCES, dayMonth, fromApiNotice, noticeType } from '@/lib/pinene';
import { uploadImage } from '@/lib/upload';
import { CROP, useImageCropper } from './ImageCropper';
import { AdminBody, AdminHeader, Check, Field, FormCard, MobileActions } from './admin';
import { MathText } from './MathText';
import { cn } from '@/lib/utils';

const TYPES = [
  { value: 'exam', label: 'Exam', hint: 'Schedules, changes' },
  { value: 'result', label: 'Result', hint: 'Results are out' },
  { value: 'books', label: 'Books', hint: 'New titles, stock' },
  { value: 'general', label: 'General', hint: 'Anything else' },
];

function localInput(iso?: string | null) {
  const d = iso ? new Date(iso) : new Date(Date.now() + 36e5);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset(), 0, 0);
  return d.toISOString().slice(0, 16);
}

export function NoticeForm({ notice }: { notice?: AdminNotice }) {
  const router = useRouter();
  const editing = !!notice;
  const published = notice?.status === 'published';
  const [busy, setBusy] = useState<'' | 'draft' | 'publish'>('');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const posterRef = useRef<HTMLInputElement>(null);
  const [posterBusy, setPosterBusy] = useState(false);
  const [f, setF] = useState({
    type: notice?.type || 'general',
    title: notice?.title || '',
    summary: notice?.summary || '',
    body: notice?.body || '',
    audience: notice?.audience || 'public',
    audience_value: notice?.audience_value || '',
    linked_exam: notice?.linked_exam ? String(notice.linked_exam) : '',
    attachment_url: notice?.attachment_url || '',
    image_url: notice?.image_url || '',
    cta_label: notice?.cta_label || '',
    cta_link: notice?.cta_link || '',
    when: notice?.status === 'scheduled' ? 'later' : 'now',
    publish_at: localInput(notice?.publish_at),
  });
  const [opts, setOpts] = useState({
    pinned: !!notice?.pinned,
    publish_results: !!notice?.publish_results,
    notify_in_app: notice?.notify_in_app ?? true,
    notify_email: !!notice?.notify_email,
    show_on_home: !!notice?.show_on_home,
  });
  const [exams, setExams] = useState<ApiExam[]>([]);
  const [preview, setPreview] = useState(false);

  useEffect(() => {
    apiClient
      .get('/admin/exams?page_size=100')
      .then((r) => setExams(listOf<ApiExam>(r.data).filter((e) => e.status !== 'draft')))
      .catch(() => {});
    // Coming from Results → "Post a result notice"
    if (!notice) {
      const p = new URLSearchParams(location.search);
      if (p.get('exam')) setF((x) => ({ ...x, linked_exam: p.get('exam')!, type: p.get('type') || x.type }));
    }
  }, [notice]);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const exam = exams.find((e) => String(e.id) === f.linked_exam);
  const examStatus = exam ? exam.effective_status || exam.status : '';

  const attach = async (file: File) => {
    setUploading(true);
    try {
      const { url } = await uploadImage(file, 'notice', `${f.title} attachment`);
      setF((x) => ({ ...x, attachment_url: url }));
      toast.success('File attached');
    } catch (e) {
      toast.error(e instanceof Error && !('response' in e) ? e.message : errorMessage(e, 'Could not upload the file.'), { description: 'You can paste a link instead.' });
    } finally {
      setUploading(false);
    }
  };

  const { crop, dialog: cropDialog } = useImageCropper();

  const addPoster = async (picked: File) => {
    if (!picked.type.startsWith('image/')) return toast.error('Choose a JPG, PNG or WebP image.');
    const file = await crop(picked, CROP.poster);
    if (!file) return;
    setPosterBusy(true);
    try {
      const { url } = await uploadImage(file, 'notice', `${f.title} poster`);
      setF((x) => ({ ...x, image_url: url }));
    } catch (e) {
      toast.error(e instanceof Error && !('response' in e) ? e.message : errorMessage(e, 'Could not upload the poster.'));
    } finally {
      setPosterBusy(false);
    }
  };

  const save = async (publish: boolean) => {
    if (!f.title.trim()) return toast.error('Add a title.');
    if (!f.summary.trim()) return toast.error('Add a short summary.');
    if (!f.body.trim()) return toast.error('Write the full notice.');
    if ((f.audience === 'registrants' || opts.publish_results) && !f.linked_exam) return toast.error('Choose the linked exam.');
    if ((f.audience === 'class' || f.audience === 'target') && !f.audience_value) return toast.error('Choose which students should see it.');
    if (publish && f.when === 'later' && +new Date(f.publish_at) <= Date.now()) return toast.error('Pick a publish time in the future.');
    if (opts.publish_results && publish && f.when === 'now' && examStatus !== 'closed' && examStatus !== 'published')
      return toast.error('Results can be published only after the exam window closes.');
    setBusy(publish ? 'publish' : 'draft');
    const payload = {
      type: f.type,
      title: f.title.trim(),
      summary: f.summary.trim(),
      body: f.body.trim(),
      audience: f.audience,
      audience_value: f.audience === 'class' || f.audience === 'target' ? f.audience_value : '',
      linked_exam: f.linked_exam ? Number(f.linked_exam) : null,
      attachment_url: f.attachment_url.trim(),
      image_url: f.image_url,
      cta_label: f.cta_label.trim(),
      cta_link: f.cta_link.trim(),
      ...opts,
      show_on_home: opts.show_on_home && !!f.image_url,
      publish_results: opts.publish_results && !!f.linked_exam,
    };
    try {
      let { data } = editing ? await apiClient.patch(`/admin/notices/${notice!.id}`, payload) : await apiClient.post('/admin/notices', payload);
      if (publish && data.status !== 'published') {
        ({ data } = await apiClient.post(`/admin/notices/${data.id}/publish`, { at: f.when === 'later' ? new Date(f.publish_at).toISOString() : null }));
      }
      toast.success(!publish ? 'Saved' : data.status === 'scheduled' ? 'Notice scheduled' : 'Notice published');
      router.push(`/admin/notices/${data.id}`);
    } catch (e) {
      toast.error(errorMessage(e, 'Could not save the notice.'));
    } finally {
      setBusy('');
    }
  };

  const shown = fromApiNotice({ id: 0, type: f.type, title: f.title, summary: f.summary, body: f.body, attachment_url: '', cta_label: '', cta_link: '', pinned: opts.pinned, published_at: null });
  const t = noticeType(shown.category);
  const { day, month } = dayMonth(f.when === 'later' ? new Date(f.publish_at).toISOString() : new Date().toISOString());

  const actions = published ? (
    <button onClick={() => save(false)} disabled={!!busy || uploading || posterBusy} className="h5-btn h5-btn-green">
      {busy ? 'Saving…' : 'Save changes'}
    </button>
  ) : (
    <>
      <button onClick={() => save(false)} disabled={!!busy || uploading || posterBusy} className="h5-btn h5-btn-line">
        {busy === 'draft' ? 'Saving…' : 'Save as draft'}
      </button>
      <button onClick={() => save(true)} disabled={!!busy || uploading || posterBusy} className="h5-btn h5-btn-green">
        {busy === 'publish' ? 'Publishing…' : f.when === 'later' ? 'Schedule notice' : 'Publish now'}
      </button>
    </>
  );

  return (
    <>
      <AdminHeader title={editing ? 'Edit notice' : 'New notice'} back={{ href: editing ? `/admin/notices/${notice!.id}` : '/admin/notices', label: editing ? 'Notice' : 'Notices' }}>
        <div className="hidden gap-2 md:flex">{actions}</div>
      </AdminHeader>
      <AdminBody className="grid grid-cols-[minmax(0,1fr)] gap-4 space-y-0 pb-24 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0 space-y-4">
          <FormCard title="Notice">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Notice type">
              {TYPES.map((n) => (
                <button
                  key={n.value}
                  type="button"
                  role="radio"
                  aria-checked={f.type === n.value}
                  onClick={() => setF({ ...f, type: n.value })}
                  className={cn('rounded-xl border p-3 text-left', f.type === n.value ? 'border-h5-green bg-h5-green-soft' : 'border-h5-edge bg-white hover:border-h5-muted')}
                >
                  <span className="block text-[15px] font-semibold">{n.label}</span>
                  <span className="text-[13px] text-h5-muted">{n.hint}</span>
                </button>
              ))}
            </div>
            <div className="mt-4 space-y-4">
              <Field label="Title">
                <input className="h5-input" value={f.title} onChange={set('title')} maxLength={200} placeholder="Results out: JEE Main Mock Test 03" />
              </Field>
              <Field label="Short summary" hint={`Shown in the list and in the notification. ${300 - f.summary.length} characters left.`}>
                <input className="h5-input" value={f.summary} onChange={set('summary')} maxLength={300} placeholder="Scores, ranks and topic analysis are on your dashboard." />
              </Field>
              <Field label="Full notice" hint="Plain text with **bold**, lists and $...$ equations.">
                <textarea className="h5-input min-h-[140px]" value={f.body} onChange={set('body')} />
              </Field>
              {preview && f.body && (
                <div className="rounded-lg border border-h5-edge bg-h5-soft p-4 text-[15px]">
                  <MathText>{f.body}</MathText>
                </div>
              )}
              <button type="button" className="text-[14px] font-bold text-h5-blue" onClick={() => setPreview((p) => !p)}>
                {preview ? 'Hide preview' : 'Preview the full notice'}
              </button>
            </div>
          </FormCard>

          <FormCard title="Poster image">
            <input
              ref={posterRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) addPoster(file);
              }}
            />
            {f.image_url ? (
              <div className="grid gap-4 sm:grid-cols-[220px_1fr] sm:items-start">
                <div className="overflow-hidden rounded-xl border border-h5-edge bg-h5-ice">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.image_url} alt="Poster preview" className="aspect-[16/9] w-full object-contain" />
                </div>
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="h5-btn h5-btn-line" disabled={posterBusy} onClick={() => posterRef.current?.click()}>
                      <ImagePlus className="h-4 w-4" /> {posterBusy ? 'Uploading…' : 'Replace'}
                    </button>
                    <button
                      type="button"
                      className="h5-btn h5-btn-line text-h5-red"
                      onClick={() => {
                        setF((x) => ({ ...x, image_url: '' }));
                        setOpts((o) => ({ ...o, show_on_home: false }));
                      }}
                    >
                      <Trash2 className="h-4 w-4" /> Remove
                    </button>
                  </div>
                  <Check label="Show this poster on the home page" checked={opts.show_on_home} onChange={(v) => setOpts({ ...opts, show_on_home: v })} />
                  <p className="ml-7 text-[13px] text-h5-muted">
                    {opts.show_on_home
                      ? f.audience === 'public'
                        ? 'It appears under the next live test once published. If several notices have this ticked, the newest one shows.'
                        : 'Only students in this notice’s audience will see it on the home page. Choose “Everyone” for all visitors.'
                      : 'Without this, the poster shows only at the top of the notice.'}
                  </p>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={posterBusy}
                onClick={() => posterRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const file = e.dataTransfer.files?.[0];
                  if (file) addPoster(file);
                }}
                className="flex w-full flex-col items-center gap-1.5 rounded-xl border-2 border-dashed border-h5-edge bg-h5-soft px-4 py-7 text-center hover:border-h5-green"
              >
                <ImagePlus className="h-6 w-6 text-h5-green" />
                <span className="text-[15px] font-semibold">{posterBusy ? 'Uploading…' : 'Add a poster (optional)'}</span>
                <span className="text-[13px] text-h5-muted">JPG, PNG or WebP. After choosing, you crop it: wide fits the home page best.</span>
              </button>
            )}
          </FormCard>

          <FormCard title="Exam, file and button">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Linked exam (optional)">
                <select className="h5-input" value={f.linked_exam} onChange={set('linked_exam')}>
                  <option value="">None</option>
                  {exams.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.title}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Attachment (PDF or image)">
                <div className="flex gap-2">
                  <input className="h5-input" type="url" placeholder="https://…" value={f.attachment_url} onChange={set('attachment_url')} />
                  <input
                    ref={fileRef}
                    type="file"
                    accept="application/pdf,image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) attach(file);
                    }}
                  />
                  <button type="button" className="h5-btn h5-btn-line shrink-0" disabled={uploading} onClick={() => fileRef.current?.click()}>
                    <Paperclip className="h-4 w-4" /> {uploading ? 'Uploading…' : 'Upload'}
                  </button>
                </div>
              </Field>
              <Field label="Button text (optional)">
                <input className="h5-input" value={f.cta_label} onChange={set('cta_label')} maxLength={40} placeholder="Register now" />
              </Field>
              <Field label="Button link">
                <input className="h5-input" value={f.cta_link} onChange={set('cta_link')} maxLength={200} placeholder={exam ? `/examinations/${exam.id}` : '/examinations'} />
              </Field>
            </div>
            {f.linked_exam && exam?.category === 'live' && (
              <div className="mt-3">
                <Check
                  label="Publish this exam's results when the notice goes live"
                  checked={opts.publish_results}
                  onChange={(v) => setOpts({ ...opts, publish_results: v })}
                />
                {opts.publish_results && examStatus !== 'closed' && examStatus !== 'published' && (
                  <p className="ml-7 text-[13px] text-h5-yellow-ink">This exam hasn&apos;t closed yet. Schedule the notice for after it closes.</p>
                )}
                {examStatus === 'published' && <p className="ml-7 text-[13px] text-h5-muted">Results for this exam are already published.</p>}
              </div>
            )}
          </FormCard>

          <FormCard title="Who sees it and when">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Audience">
                <select className="h5-input" value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value as AdminNotice['audience'], audience_value: '' })}>
                  {NOTICE_AUDIENCES.map((a) => (
                    <option key={a.value} value={a.value}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </Field>
              {f.audience === 'class' && (
                <Field label="Class">
                  <select className="h5-input" value={f.audience_value} onChange={set('audience_value')}>
                    <option value="">Choose</option>
                    {[
                      ['9', 'Class 9'],
                      ['10', 'Class 10'],
                      ['11', 'Class 11'],
                      ['12', 'Class 12'],
                      ['dropper', 'Dropper'],
                    ].map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              {f.audience === 'target' && (
                <Field label="Preparing for">
                  <select className="h5-input" value={f.audience_value} onChange={set('audience_value')}>
                    <option value="">Choose</option>
                    <option value="jee">JEE</option>
                    <option value="neet">NEET</option>
                    <option value="boards">Boards</option>
                  </select>
                </Field>
              )}
              {!published && (
                <>
                  <Field label="Publish">
                    <select className="h5-input" value={f.when} onChange={set('when')}>
                      <option value="now">Now</option>
                      <option value="later">At a set time</option>
                    </select>
                  </Field>
                  {f.when === 'later' && (
                    <Field label="Publish at">
                      <input type="datetime-local" className="h5-input" value={f.publish_at} onChange={set('publish_at')} />
                    </Field>
                  )}
                </>
              )}
            </div>
            <div className="mt-3">
              <Check label="Pin to the top of the notice board" checked={opts.pinned} onChange={(v) => setOpts({ ...opts, pinned: v })} />
              <Check label="Send an in-app notification to the audience" checked={opts.notify_in_app} onChange={(v) => setOpts({ ...opts, notify_in_app: v })} />
              <Check label="Also send it by email" checked={opts.notify_email} onChange={(v) => setOpts({ ...opts, notify_email: v })} />
              {f.audience === 'public' && (opts.notify_in_app || opts.notify_email) && <p className="ml-7 text-[13px] text-h5-muted">“Everyone” notifies every student account.</p>}
            </div>
          </FormCard>
        </div>

        <aside className="lg:sticky lg:top-6 lg:self-start">
          <section className="h5-box p-4">
            <h2 className="mb-3 font-head text-[16px] font-semibold">Preview on the notice board</h2>
            <div className="flex gap-3 rounded-xl bg-h5-soft p-3">
              <span className="w-8 text-center leading-none">
                <span className="block font-head text-lg font-semibold">{day}</span>
                <span className="text-[11px] font-semibold text-h5-muted">{month}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn('h5-k mb-1', t.cls)}>{t.label}</span>
                <span className="block text-[15px] font-semibold leading-snug">{f.title || 'Notice title'}</span>
                <span className="block text-[13px] text-h5-muted">{f.summary || 'Short summary'}</span>
              </span>
            </div>
            {opts.notify_in_app && (
              <p className="mt-3 text-[13px] text-h5-muted">
                Students also get a notification: <b className="text-h5-text">{f.title || 'Notice title'}</b>
              </p>
            )}
          </section>
        </aside>
      </AdminBody>
      <MobileActions>{actions}</MobileActions>
      {cropDialog}
    </>
  );
}
