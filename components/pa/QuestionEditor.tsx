'use client';

import { useEffect, useRef, useState } from 'react';
import { FileSpreadsheet, ImagePlus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import apiClient from '@/lib/apiClient';
import { errorMessage } from '@/lib/data';
import { ApiExam } from '@/lib/pinene';
import { uploadError, uploadImage } from '@/lib/upload';
import { Field, FormCard } from './admin';
import { CROP, useImageCropper } from './ImageCropper';
import { MathText } from './MathText';
import { cn } from '@/lib/utils';

export interface AdminQuestion {
  id: number;
  exam: number;
  number: number;
  subject: string;
  topic: string;
  chapter: string;
  qtype: 'mcq' | 'numerical';
  text: string;
  image_url: string;
  options: { id: string; text: string }[];
  marks: number;
  negative_marks: number;
  correct_option?: string;
  numeric_answer?: string | null;
  tolerance?: string;
  solution?: string;
}

const LETTERS = ['a', 'b', 'c', 'd'];
const IMPORT_COLUMNS = 'number, subject, topic, type (mcq / numerical), question, option_a … option_d, correct (a–d), numeric_answer, tolerance, marks, negative_marks, solution, image_url';

const blank = (exam: ApiExam, subject: string) => ({
  id: 0,
  subject,
  topic: '',
  chapter: '',
  qtype: 'mcq' as 'mcq' | 'numerical',
  text: '',
  image_url: '',
  options: ['', '', '', ''],
  correct_option: 'a',
  numeric_answer: '',
  tolerance: '0',
  marks: String(exam.default_marks ?? 4),
  negative_marks: String(exam.default_negative ?? 1),
  solution: '',
});

type Draft = ReturnType<typeof blank>;

export function QuestionEditor({ exam, subjects, onCountChange }: { exam: ApiExam; subjects: string[]; onCountChange?: (n: number) => void }) {
  const [items, setItems] = useState<AdminQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState<Draft>(() => blank(exam, subjects[0]));
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState('All');
  const [preview, setPreview] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState<{ file: File; rows: number; errors: { row: number; error: string }[] } | null>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const diagramRef = useRef<HTMLInputElement>(null);
  const [diagramBusy, setDiagramBusy] = useState(false);
  const { crop, dialog: cropDialog } = useImageCropper();

  const addDiagram = async (picked: File) => {
    if (!picked.type.startsWith('image/')) return toast.error('Choose a JPG, PNG or WebP image.');
    const file = await crop(picked, CROP.diagram);
    if (!file) return;
    setDiagramBusy(true);
    try {
      const { url } = await uploadImage(file, 'question', `${exam.title} ${q.subject} diagram`);
      setQ((x) => ({ ...x, image_url: url }));
    } catch (e) {
      toast.error(uploadError(e, 'Could not upload the diagram.'));
    } finally {
      setDiagramBusy(false);
    }
  };

  const load = () =>
    apiClient
      .get(`/admin/questions?exam=${exam.id}`)
      .then((r) => setItems(r.data))
      .catch((e) => toast.error(errorMessage(e, 'Could not load questions.')))
      .finally(() => setLoading(false));

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exam.id]);
  useEffect(() => onCountChange?.(items.length), [items.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const edit = (x: AdminQuestion) => {
    setQ({
      id: x.id,
      subject: x.subject,
      topic: x.topic,
      chapter: x.chapter,
      qtype: x.qtype,
      text: x.text,
      image_url: x.image_url,
      options: LETTERS.map((l) => x.options.find((o) => o.id === l)?.text || ''),
      correct_option: x.correct_option || 'a',
      numeric_answer: x.numeric_answer == null ? '' : String(Number(x.numeric_answer)),
      tolerance: x.tolerance ?? '0',
      marks: String(x.marks),
      negative_marks: String(x.negative_marks),
      solution: x.solution || '',
    });
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const save = async () => {
    if (!q.text.trim()) return toast.error('Type the question first.');
    const options = q.options.map((t, i) => ({ id: LETTERS[i], text: t.trim() })).filter((o) => o.text);
    if (q.qtype === 'mcq') {
      if (options.length < 2) return toast.error('Give at least two options.');
      if (!options.some((o) => o.id === q.correct_option)) return toast.error('The correct option is empty.');
    } else if (q.numeric_answer === '' || isNaN(Number(q.numeric_answer))) return toast.error('Enter the numeric answer.');
    const body: Record<string, unknown> = {
      exam: exam.id,
      subject: q.subject,
      topic: q.topic.trim(),
      chapter: q.chapter.trim(),
      qtype: q.qtype,
      text: q.text.trim(),
      image_url: q.image_url.trim(),
      options: q.qtype === 'mcq' ? options : [],
      marks: Number(q.marks) || 0,
      negative_marks: Number(q.negative_marks) || 0,
      solution: q.solution.trim(),
      ...(q.qtype === 'mcq' ? { correct_option: q.correct_option, numeric_answer: null } : { correct_option: '', numeric_answer: q.numeric_answer, tolerance: q.tolerance || '0' }),
    };
    setSaving(true);
    try {
      if (q.id) {
        const { data } = await apiClient.patch(`/admin/questions/${q.id}`, body);
        setItems(items.map((x) => (x.id === q.id ? data : x)));
        toast.success(`Question ${data.number} updated`);
      } else {
        body.number = items.reduce((m, x) => Math.max(m, x.number), 0) + 1;
        const { data } = await apiClient.post('/admin/questions', body);
        setItems([...items, data]);
        toast.success(`Question ${data.number} added to ${data.subject}`);
      }
      setQ({ ...blank(exam, q.subject), topic: q.topic, chapter: q.chapter, qtype: q.qtype, marks: q.marks, negative_marks: q.negative_marks });
      setPreview(false);
    } catch (e) {
      toast.error(errorMessage(e, 'Could not save the question.'));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (x: AdminQuestion) => {
    if (!confirm(`Delete question ${x.number}?`)) return;
    try {
      await apiClient.delete(`/admin/questions/${x.id}`);
      setItems(items.filter((i) => i.id !== x.id));
      if (q.id === x.id) setQ(blank(exam, q.subject));
      toast.success('Question deleted');
    } catch (e) {
      toast.error(errorMessage(e, 'Could not delete the question.'));
    }
  };

  const upload = async (file: File, dry: boolean) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('dry_run', dry ? 'true' : 'false');
    try {
      const { data } = await apiClient.post(`/admin/exams/${exam.id}/import-questions`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      if (dry) setImporting({ file, rows: data.rows, errors: data.errors });
      else {
        toast.success(`Imported ${data.imported} questions`);
        setImporting(null);
        load();
      }
    } catch (e: any) {
      const d = e?.response?.data;
      if (d?.errors) setImporting({ file, rows: d.rows, errors: d.errors });
      else toast.error(errorMessage(e, 'Could not read the file.'));
    }
  };

  const shown = filter === 'All' ? items : items.filter((x) => x.subject === filter);
  const totalMarks = items.reduce((s, x) => s + x.marks, 0);
  const allSubjects = Array.from(new Set([...subjects, ...items.map((x) => x.subject)]));

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[1fr_320px]">
      <div ref={formRef} className="min-w-0 scroll-mt-6">
        <FormCard
          title={q.id ? 'Edit question' : `Add question ${items.reduce((m, x) => Math.max(m, x.number), 0) + 1}`}
          action={
            <>
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) upload(file, true);
                }}
              />
              <button type="button" onClick={() => fileRef.current?.click()} className="h5-btn h5-btn-line h5-btn-sm">
                <FileSpreadsheet className="h-4 w-4" /> Import from Excel
              </button>
            </>
          }
        >
          {importing && (
            <div className={cn('mb-4 rounded-lg border p-4 text-[15px]', importing.errors.length ? 'border-h5-red/40 bg-h5-red-soft' : 'border-h5-green/40 bg-h5-green-soft')}>
              <p className="font-semibold">
                {importing.file.name}: {importing.rows} question{importing.rows === 1 ? '' : 's'} read
                {importing.errors.length ? `, ${importing.errors.length} row${importing.errors.length === 1 ? '' : 's'} with problems` : ', no problems'}
              </p>
              {importing.errors.length > 0 && (
                <ul className="mt-2 max-h-40 list-inside list-disc overflow-auto text-[14px]">
                  {importing.errors.map((er) => (
                    <li key={er.row}>
                      Row {er.row}: {er.error}
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-[14px]">{importing.errors.length ? 'Fix these rows in the sheet and choose the file again.' : 'Importing replaces all questions currently in this exam.'}</p>
              <div className="mt-3 flex gap-2">
                {!importing.errors.length && (
                  <button className="h5-btn h5-btn-green h5-btn-sm" onClick={() => upload(importing.file, false)}>
                    Replace with {importing.rows} questions
                  </button>
                )}
                <button className="h5-btn h5-btn-line h5-btn-sm" onClick={() => setImporting(null)}>
                  Cancel
                </button>
              </div>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-4">
            <Field label="Subject">
              <select className="h5-input" value={q.subject} onChange={(e) => setQ({ ...q, subject: e.target.value })}>
                {allSubjects.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Field>
            <Field label="Topic">
              <input className="h5-input" value={q.topic} onChange={(e) => setQ({ ...q, topic: e.target.value })} placeholder="Rotational motion" />
            </Field>
            <Field label="Chapter">
              <input className="h5-input" value={q.chapter} onChange={(e) => setQ({ ...q, chapter: e.target.value })} />
            </Field>
            <Field label="Type">
              <select className="h5-input" value={q.qtype} onChange={(e) => setQ({ ...q, qtype: e.target.value as Draft['qtype'] })}>
                <option value="mcq">MCQ (one correct)</option>
                <option value="numerical">Numerical value</option>
              </select>
            </Field>
            <Field label="Question" hint="Use $...$ for equations, e.g. $\frac{1}{2}mv^2$" className="sm:col-span-4">
              <textarea className="h5-input min-h-[96px]" value={q.text} onChange={(e) => setQ({ ...q, text: e.target.value })} />
            </Field>
            <div className="sm:col-span-4">
              <span className="h5-label">Diagram (optional)</span>
              <input
                ref={diagramRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) addDiagram(file);
                }}
              />
              {q.image_url ? (
                <div className="grid gap-4 sm:grid-cols-[220px_1fr] sm:items-start">
                  <div className="overflow-hidden rounded-xl border border-h5-edge bg-white">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={q.image_url} alt="Diagram preview" className="max-h-48 w-full object-contain" />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="h5-btn h5-btn-line" disabled={diagramBusy} onClick={() => diagramRef.current?.click()}>
                      <ImagePlus className="h-4 w-4" /> {diagramBusy ? 'Uploading…' : 'Replace'}
                    </button>
                    <button type="button" className="h5-btn h5-btn-line text-h5-red" disabled={diagramBusy} onClick={() => setQ((x) => ({ ...x, image_url: '' }))}>
                      <Trash2 className="h-4 w-4" /> Remove
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={diagramBusy}
                  onClick={() => diagramRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const file = e.dataTransfer.files?.[0];
                    if (file) addDiagram(file);
                  }}
                  className="flex w-full flex-col items-center gap-1.5 rounded-xl border-2 border-dashed border-h5-edge bg-h5-soft px-4 py-6 text-center hover:border-h5-green"
                >
                  <ImagePlus className="h-6 w-6 text-h5-green" />
                  <span className="text-[15px] font-semibold">{diagramBusy ? 'Uploading…' : 'Upload a diagram from your computer'}</span>
                  <span className="text-[13px] text-h5-muted">JPG, PNG or WebP, up to 5 MB. After choosing, you can crop it. Students can tap it to see it bigger.</span>
                </button>
              )}
              <details className="mt-2 text-[14px]">
                <summary className="cursor-pointer text-h5-muted">Or paste an image link</summary>
                <input className="h5-input mt-2" type="url" value={q.image_url} onChange={(e) => setQ({ ...q, image_url: e.target.value })} placeholder="https://res.cloudinary.com/…" aria-label="Diagram image link" />
              </details>
            </div>
          </div>

          {q.qtype === 'mcq' ? (
            <fieldset className="mt-4">
              <legend className="h5-label">Options (select the correct one)</legend>
              <div className="space-y-2">
                {q.options.map((o, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setQ({ ...q, correct_option: LETTERS[i] })}
                      aria-pressed={q.correct_option === LETTERS[i]}
                      aria-label={`Mark option ${'ABCD'[i]} correct`}
                      className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-lg border text-[15px] font-semibold', q.correct_option === LETTERS[i] ? 'border-h5-green bg-h5-green text-white' : 'border-h5-edge bg-white')}
                    >
                      {'ABCD'[i]}
                    </button>
                    <input className="h5-input" value={o} aria-label={`Option ${'ABCD'[i]}`} onChange={(e) => setQ({ ...q, options: q.options.map((x, j) => (j === i ? e.target.value : x)) })} />
                  </div>
                ))}
              </div>
            </fieldset>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Correct answer">
                <input className="h5-input" inputMode="decimal" value={q.numeric_answer} onChange={(e) => setQ({ ...q, numeric_answer: e.target.value })} />
              </Field>
              <Field label="Accept within ±" hint="0 means exact">
                <input className="h5-input" inputMode="decimal" value={q.tolerance} onChange={(e) => setQ({ ...q, tolerance: e.target.value })} />
              </Field>
            </div>
          )}

          <div className="mt-4 grid gap-4 sm:grid-cols-[110px_110px_1fr]">
            <Field label="Marks">
              <input className="h5-input" inputMode="numeric" value={q.marks} onChange={(e) => setQ({ ...q, marks: e.target.value.replace(/\D/g, '') })} />
            </Field>
            <Field label="Negative">
              <input className="h5-input" inputMode="numeric" value={q.negative_marks} onChange={(e) => setQ({ ...q, negative_marks: e.target.value.replace(/\D/g, '') })} />
            </Field>
            <Field label="Solution (shown after results)">
              <input className="h5-input" value={q.solution} onChange={(e) => setQ({ ...q, solution: e.target.value })} />
            </Field>
          </div>

          {preview && q.text && (
            <div className="mt-4 rounded-lg border border-h5-edge bg-h5-soft p-4 text-[15px]">
              <MathText>{q.text}</MathText>
              {q.qtype === 'mcq' && (
                <ol className="mt-2 space-y-1">
                  {q.options.map((o, i) =>
                    o ? (
                      <li key={i} className="flex gap-2">
                        <b>{'ABCD'[i]}.</b> <MathText inline>{o}</MathText>
                      </li>
                    ) : null
                  )}
                </ol>
              )}
            </div>
          )}

          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" onClick={save} disabled={saving || diagramBusy} className="h5-btn">
              {saving ? 'Saving…' : q.id ? 'Save question' : 'Add question to exam'}
            </button>
            <button type="button" onClick={() => setPreview((p) => !p)} className="h5-btn h5-btn-line">
              {preview ? 'Hide preview' : 'Preview'}
            </button>
            {q.id > 0 && (
              <button type="button" onClick={() => setQ(blank(exam, q.subject))} className="h5-btn h5-btn-line">
                Cancel edit
              </button>
            )}
          </div>
          <p className="mt-4 text-[13px] text-h5-muted">Excel columns: {IMPORT_COLUMNS}. First row is the header; up to 500 rows.</p>
        </FormCard>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        <section className="h5-box p-5">
          <h2 className="font-head text-[17px] font-semibold">
            {items.length} question{items.length === 1 ? '' : 's'} · {totalMarks} marks
          </h2>
          {allSubjects.map((s) => (
            <p key={s} className="mt-2 flex justify-between text-[14px]">
              <span>{s}</span>
              <span className="num font-semibold">{items.filter((x) => x.subject === s).length}</span>
            </p>
          ))}
        </section>
        <section className="h5-box p-5">
          <div className="h5-tabs max-w-full overflow-x-auto">
            {['All', ...allSubjects].map((s) => (
              <button key={s} data-active={filter === s} onClick={() => setFilter(s)} className="whitespace-nowrap">
                {s}
              </button>
            ))}
          </div>
          {loading ? (
            <p className="mt-3 text-[14px] text-h5-muted">Loading…</p>
          ) : shown.length ? (
            <ul className="mt-2 max-h-[60vh] divide-y divide-h5-edge overflow-auto">
              {shown.map((x) => (
                <li key={x.id} className={cn('py-2.5 text-[14px]', q.id === x.id && 'bg-h5-green-soft/50')}>
                  <p className="flex items-center justify-between gap-2 font-semibold">
                    <span>
                      Q{x.number} · {x.subject}
                      {x.qtype === 'numerical' && ' · Numerical'}
                    </span>
                    <span className="flex gap-3">
                      <button className="text-h5-blue font-bold" onClick={() => edit(x)}>
                        Edit
                      </button>
                      <button className="text-h5-red" onClick={() => remove(x)}>
                        Delete
                      </button>
                    </span>
                  </p>
                  <MathText className="line-clamp-2 text-h5-muted">{x.text}</MathText>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-[14px] text-h5-muted">No questions yet. Add the first one, or import an Excel sheet.</p>
          )}
        </section>
      </aside>
      {cropDialog}
    </div>
  );
}
