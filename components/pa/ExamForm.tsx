'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import apiClient from '@/lib/apiClient';
import { errorMessage } from '@/lib/data';
import { ApiExam, EXAM_TYPES, ExamCategory } from '@/lib/pinene';
import { AdminBody, AdminHeader, Check, ExamStatusPill, Field, FormCard, MobileActions } from './admin';
import { QuestionEditor } from './QuestionEditor';

const CATEGORIES: { value: ExamCategory; label: string; hint: string }[] = [
  { value: 'live', label: 'Live mock test', hint: 'Students register, then take it in a fixed window. Results and ranks after you publish.' },
  { value: 'pyq', label: 'Previous-year paper', hint: 'Open any time after you open it to students.' },
  { value: 'practice', label: 'Practice / chapter test', hint: 'Open any time. Can allow more than one attempt.' },
];

const pad = (n: number) => String(n).padStart(2, '0');
const localDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const localTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const toIso = (date: string, time: string) => (date && time ? new Date(`${date}T${time}`).toISOString() : null);

export function ExamForm({ exam }: { exam?: ApiExam }) {
  const router = useRouter();
  const editing = !!exam;
  const draft = !exam || exam.status === 'draft';
  const [busy, setBusy] = useState<'' | 'save' | 'schedule'>('');
  const [current, setCurrent] = useState<ApiExam | undefined>(exam);

  const opens = exam?.opens_at ? new Date(exam.opens_at) : new Date(Date.now() + 7 * 864e5);
  if (!exam?.opens_at) opens.setHours(10, 0, 0, 0);
  const closes = exam?.closes_at ? new Date(exam.closes_at) : new Date(opens.getTime() + 4 * 36e5);

  const [f, setF] = useState({
    title: exam?.title || '',
    exam_type: exam?.exam_type || 'jee_main',
    category: (exam?.category || 'live') as ExamCategory,
    difficulty: exam?.difficulty || 'Moderate',
    duration_minutes: String(exam?.duration_minutes || 180),
    default_marks: String(exam?.default_marks ?? 4),
    default_negative: String(exam?.default_negative ?? 1),
    instructions:
      exam?.instructions ??
      'Each MCQ has one correct answer: +4 for correct, −1 for wrong. Numerical answers have no negative marking.\nYour answers save automatically. If the internet drops, keep going; they sync when you are back online.',
    opens_date: localDate(opens),
    opens_time: localTime(opens),
    closes_date: localDate(closes),
    closes_time: localTime(closes),
    max_attempts: String(exam?.max_attempts || 1),
  });
  const [rules, setRules] = useState({
    shuffle_questions: exam?.shuffle_questions ?? true,
    shuffle_options: exam?.shuffle_options ?? false,
    immediate: exam?.result_mode === 'immediate',
  });

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const live = f.category === 'live';
  const type = EXAM_TYPES.find((t) => t.value === f.exam_type) || EXAM_TYPES[0];

  const payload = () => {
    const base: Record<string, unknown> = {
      title: f.title.trim(),
      difficulty: f.difficulty,
      instructions: f.instructions.trim(),
      shuffle_questions: rules.shuffle_questions,
      shuffle_options: rules.shuffle_options,
      default_marks: Number(f.default_marks) || 0,
      default_negative: Number(f.default_negative) || 0,
    };
    if (!draft) return base; // timing, type and category are locked after scheduling
    return {
      ...base,
      exam_type: f.exam_type,
      category: f.category,
      duration_minutes: Number(f.duration_minutes),
      opens_at: live ? toIso(f.opens_date, f.opens_time) : null,
      closes_at: live ? toIso(f.closes_date, f.closes_time) : null,
      max_attempts: live ? 1 : Math.max(1, Number(f.max_attempts) || 1),
      result_mode: live || !rules.immediate ? 'after_publish' : 'immediate',
    };
  };

  const save = async (): Promise<ApiExam | null> => {
    if (!f.title.trim()) return toast.error('Add an exam title.'), null;
    const dur = Number(f.duration_minutes);
    if (!dur || dur > 600) return toast.error('Duration must be between 1 and 600 minutes.'), null;
    if (live && draft) {
      const o = toIso(f.opens_date, f.opens_time);
      const c = toIso(f.closes_date, f.closes_time);
      if (!o || !c || +new Date(c) <= +new Date(o)) return toast.error('The window must close after it opens.'), null;
      if ((+new Date(c) - +new Date(o)) / 6e4 < dur) return toast.error('The window is shorter than the exam duration.'), null;
    }
    try {
      const { data } = current ? await apiClient.patch(`/admin/exams/${current.id}`, payload()) : await apiClient.post('/admin/exams', payload());
      setCurrent(data);
      return data;
    } catch (e) {
      toast.error(errorMessage(e, 'Could not save the exam.'));
      return null;
    }
  };

  const onSave = async () => {
    setBusy('save');
    const saved = await save();
    setBusy('');
    if (!saved) return;
    if (!editing) {
      toast.success('Draft created. Now add the questions.');
      router.replace(`/admin/examinations/${saved.id}/edit#questions`);
    } else toast.success('Changes saved');
  };

  const onSchedule = async () => {
    setBusy('schedule');
    const saved = await save();
    if (!saved) return setBusy('');
    try {
      await apiClient.post(`/admin/exams/${saved.id}/schedule`);
      toast.success(live ? 'Exam scheduled. Students can register until it opens.' : 'Paper is open to students.');
      router.push(`/admin/examinations/${saved.id}`);
    } catch (e) {
      toast.error(errorMessage(e, 'Could not schedule the exam.'));
    } finally {
      setBusy('');
    }
  };

  const actions = (
    <>
      <button onClick={onSave} disabled={!!busy} className="btn btn-ghost">
        {busy === 'save' ? 'Saving…' : editing ? 'Save changes' : 'Save draft and add questions'}
      </button>
      {editing && draft && (
        <button onClick={onSchedule} disabled={!!busy} className="btn btn-teal">
          {busy === 'schedule' ? 'Scheduling…' : live ? 'Schedule exam' : 'Open to students'}
        </button>
      )}
    </>
  );

  return (
    <>
      <AdminHeader
        title={editing ? exam!.title : 'Create exam'}
        back={editing ? { href: `/admin/examinations/${exam!.id}`, label: 'Exam overview' } : { href: '/admin/examinations', label: 'Examinations' }}
        sub={current ? <ExamStatusPill exam={{ status: current.effective_status || current.status, category: current.category }} /> : 'Save a draft first, then add questions and schedule it.'}
      >
        <div className="hidden gap-2 md:flex">{actions}</div>
      </AdminHeader>
      <AdminBody className="space-y-4 pb-24">
        <FormCard title="Exam details">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Exam title" className="sm:col-span-3">
              <input className="field" value={f.title} onChange={set('title')} placeholder="JEE Main Full Mock Test – 05" maxLength={200} />
            </Field>
            <Field label="Exam type">
              <select className="field" value={f.exam_type} onChange={set('exam_type')} disabled={!draft}>
                {EXAM_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Category" hint={CATEGORIES.find((c) => c.value === f.category)?.hint} className="sm:col-span-2">
              <select className="field" value={f.category} onChange={set('category')} disabled={!draft}>
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Difficulty">
              <select className="field" value={f.difficulty} onChange={set('difficulty')}>
                {['Easy', 'Moderate', 'Hard'].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </Field>
            <Field label="Duration (minutes)">
              <input className="field" inputMode="numeric" value={f.duration_minutes} onChange={(e) => setF({ ...f, duration_minutes: e.target.value.replace(/\D/g, '') })} disabled={!draft} />
            </Field>
            {!live && (
              <Field label="Attempts allowed">
                <input className="field" inputMode="numeric" value={f.max_attempts} onChange={(e) => setF({ ...f, max_attempts: e.target.value.replace(/\D/g, '') })} disabled={!draft} />
              </Field>
            )}
            <Field label="Default marks for correct" hint="Used for new questions">
              <input className="field" inputMode="numeric" value={f.default_marks} onChange={(e) => setF({ ...f, default_marks: e.target.value.replace(/\D/g, '') })} />
            </Field>
            <Field label="Default negative marks">
              <input className="field" inputMode="numeric" value={f.default_negative} onChange={(e) => setF({ ...f, default_negative: e.target.value.replace(/\D/g, '') })} />
            </Field>
            <Field label="Instructions for students" hint="Shown before the test starts" className="sm:col-span-3">
              <textarea className="field min-h-[96px]" value={f.instructions} onChange={set('instructions')} />
            </Field>
          </div>
        </FormCard>

        <FormCard title={live ? 'Window and rules' : 'Rules'}>
          {live && (
            <>
              <div className="grid gap-4 sm:grid-cols-4">
                <Field label="Opens on">
                  <input type="date" className="field" value={f.opens_date} onChange={set('opens_date')} disabled={!draft} />
                </Field>
                <Field label="at">
                  <input type="time" className="field" value={f.opens_time} onChange={set('opens_time')} disabled={!draft} />
                </Field>
                <Field label="Closes on">
                  <input type="date" className="field" value={f.closes_date} onChange={set('closes_date')} disabled={!draft} />
                </Field>
                <Field label="at">
                  <input type="time" className="field" value={f.closes_time} onChange={set('closes_time')} disabled={!draft} />
                </Field>
              </div>
              <p className="mt-2 text-[12px] text-slate">
                Students can start any time in the window; each gets the full {f.duration_minutes || '—'} minutes, cut off when the window closes. Registration closes when the window opens.
                {!draft && ' Timing is locked once scheduled; use “Extend window” on the exam overview.'}
              </p>
            </>
          )}
          <div className="mt-3">
            <Check label="Shuffle question order for each student" checked={rules.shuffle_questions} onChange={(v) => setRules({ ...rules, shuffle_questions: v })} />
            <Check label="Shuffle option order" checked={rules.shuffle_options} onChange={(v) => setRules({ ...rules, shuffle_options: v })} />
            {!live && draft && <Check label="Show the score right after submitting (no rank)" checked={rules.immediate} onChange={(v) => setRules({ ...rules, immediate: v })} />}
            {live && <p className="mt-1 text-[12px] text-slate">Live tests allow one attempt. Results appear when you publish them.</p>}
          </div>
        </FormCard>

        {current ? (
          <div id="questions">
            <QuestionEditor exam={current} subjects={[...type.subjects]} onCountChange={(n) => setCurrent((c) => (c ? { ...c, question_count: n } : c))} />
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-line p-5 text-sm text-slate">Questions are added after you save the draft: one at a time, or from an Excel sheet.</p>
        )}
      </AdminBody>
      <MobileActions>{actions}</MobileActions>
    </>
  );
}
