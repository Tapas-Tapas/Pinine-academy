'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Search } from 'lucide-react';
import { toast } from 'sonner';
import apiClient, { listOf } from '@/lib/apiClient';
import { STUDENT_CLASSES, TARGET_EXAMS, classLabel, targetLabel } from '@/lib/AuthContext';
import { errorMessage, qs } from '@/lib/data';
import { AdminBody, AdminHeader, Table, Td } from '@/components/pa/admin';
import { Spinner } from '@/components/pa/Section';
import { Modal } from '@/components/pa/Modal';
import { ACCESS_LABEL, AccessKind, fmtAccessDate, todayIST } from '@/lib/access';
import { initials } from '@/components/pa/SiteHeader';
import { cn } from '@/lib/utils';

interface Student {
  id: number;
  email: string;
  full_name: string;
  whatsapp: string;
  student_class: string;
  target_exam: string;
  email_verified: boolean;
  is_active: boolean;
  date_joined: string;
  last_login: string | null;
  tests_taken: number;
  order_count: number;
  live_access_until: string | null;
  practice_access_until: string | null;
}

const KINDS: AccessKind[] = ['live', 'practice'];
const field = (k: AccessKind): 'live_access_until' | 'practice_access_until' => (k === 'live' ? 'live_access_until' : 'practice_access_until');

/** YYYY-MM-DD, `months` after today in India. */
function monthsFromToday(months: number) {
  const [y, m, d] = todayIST().split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + months, d));
  if (t.getUTCDate() !== d) t.setUTCDate(0); // 31 Jan + 1 month -> 28/29 Feb
  return t.toISOString().slice(0, 10);
}

function AccessCell({ until }: { until: string | null }) {
  if (!until) return <span className="text-h5-muted">—</span>;
  const on = until >= todayIST();
  return <span className={on ? 'text-h5-green' : 'text-h5-muted'}>{on ? `until ${fmtAccessDate(until)}` : `ended ${fmtAccessDate(until)}`}</span>;
}

/** Set exam access for one student (shows their dates) or many (each kind starts as "leave as is"). */
function AccessDialog({ students, onClose, onSaved }: { students: Student[]; onClose: () => void; onSaved: () => void }) {
  const one = students.length === 1 ? students[0] : null;
  const [val, setVal] = useState<Record<AccessKind, string | undefined>>({ live: undefined, practice: undefined });
  const [busy, setBusy] = useState(false);
  const shown = (k: AccessKind) => (val[k] !== undefined ? val[k] : one?.[field(k)] || '');
  const changed = KINDS.filter((k) => val[k] !== undefined && val[k] !== (one?.[field(k)] || (one ? '' : undefined)));

  const save = async () => {
    if (!changed.length) return onClose();
    setBusy(true);
    try {
      if (one) {
        await apiClient.patch(`/admin/students/${one.id}`, Object.fromEntries(changed.map((k) => [field(k), val[k] || null])));
      } else {
        for (const k of changed) await apiClient.post('/admin/students/grant-access', { ids: students.map((s) => s.id), kind: k, until: val[k] || null });
      }
      toast.success(one ? 'Exam access saved' : `Exam access saved for ${students.length} students`);
      onSaved();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e, 'Could not save exam access.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onOpenChange={(o) => !o && onClose()} eyebrow={one ? one.full_name || one.email : `${students.length} students`} title="Exam access">
      <div className="space-y-5">
        {KINDS.map((k) => (
          <fieldset key={k}>
            <legend className="text-[15px] font-semibold">{ACCESS_LABEL[k]}</legend>
            <p className="text-[13px] text-h5-muted">
              {k === 'live' ? 'Live mock tests, such as the Saturday and Sunday tests.' : 'Previous year papers and chapter-wise practice tests.'}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {[
                ['1 month', 1],
                ['3 months', 3],
                ['1 year', 12],
              ].map(([label, n]) => (
                <button key={label} type="button" className="h5-btn h5-btn-sm h5-btn-line" onClick={() => setVal({ ...val, [k]: monthsFromToday(n as number) })}>
                  {label}
                </button>
              ))}
              <button type="button" className="h5-btn h5-btn-sm h5-btn-line text-h5-red" onClick={() => setVal({ ...val, [k]: '' })}>
                Remove
              </button>
            </div>
            <label className="mt-2 block">
              <span className="text-[13px] text-h5-muted">Until (the last day they can take tests)</span>
              <input
                type="date"
                className="h5-input mt-1"
                min={todayIST()}
                value={shown(k)}
                onChange={(e) => setVal({ ...val, [k]: e.target.value })}
                aria-label={`${ACCESS_LABEL[k]}: last day`}
              />
            </label>
            <p className="mt-1 text-[13px] text-h5-muted">
              {val[k] === undefined ? (one ? (one[field(k)] ? 'No change' : 'No access now') : 'Leave as it is for each student') : val[k] ? `Access until ${fmtAccessDate(val[k]!)}` : 'Access will be removed'}
            </p>
          </fieldset>
        ))}
        <div className="flex justify-end gap-2">
          <button type="button" className="h5-btn h5-btn-line" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="h5-btn h5-btn-green" onClick={save} disabled={busy || !changed.length}>
            {busy ? 'Saving…' : 'Save access'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function Students() {
  const params = useSearchParams();
  const [students, setStudents] = useState<Student[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<any>(null);
  const [filters, setFilters] = useState({ student_class: '', target_exam: '', access: '' });
  const [q, setQ] = useState(params.get('search') || '');
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [editing, setEditing] = useState<Student[] | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => {
      setLoading(true);
      apiClient
        .get(`/admin/students${qs({ ...filters, search: q.trim(), page_size: 100 })}`)
        .then((r) => {
          setStudents(listOf<Student>(r.data));
          setCount(r.data?.count ?? 0);
          setError(null);
        })
        .catch(setError)
        .finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(t);
  }, [filters, q, reload]);

  useEffect(() => setSelected(new Set()), [filters, q]);
  const pick = (id: number) => setSelected((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });
  const allPicked = students.length > 0 && students.every((s) => selected.has(s.id));

  const today = todayIST();
  const canTakeTests = (s: Student) => [s.live_access_until, s.practice_access_until].some((d) => !!d && d >= today);
  const change = async (s: Student, patch: Partial<Student>, done: string) => {
    try {
      const { data } = await apiClient.patch(`/admin/students/${s.id}`, patch);
      setStudents(students.map((x) => (x.id === s.id ? { ...x, ...data } : x)));
      toast.success(done);
    } catch (e) {
      toast.error(errorMessage(e, 'Could not change this student.'));
    }
  };
  /** Stop tests only: the student keeps signing in, reading notices, ordering books and seeing results. */
  const stopExams = (s: Student) => {
    const who = s.full_name || s.email;
    if (!confirm(`Stop exams for ${who}? They can still sign in, read notices, order books and see their results, but can't take any test until you give access again.`)) return;
    change(s, { live_access_until: null, practice_access_until: null }, `Exams stopped for ${who}. They can still sign in.`);
  };
  // Accounts switched off before this change can't sign in; let the admin restore them.
  const turnOn = (s: Student) => change(s, { is_active: true }, `${s.full_name || s.email} can sign in again.`);

  const setF = (k: keyof typeof filters) => (e: React.ChangeEvent<HTMLSelectElement>) => setFilters({ ...filters, [k]: e.target.value });

  return (
    <>
      <AdminHeader title="Students" sub={count ? `${count.toLocaleString('en-IN')} student accounts` : 'Student accounts'} />
      <AdminBody>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <select className="h5-input sm:w-36" value={filters.student_class} onChange={setF('student_class')} aria-label="Class">
              <option value="">All classes</option>
              {STUDENT_CLASSES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
            <select className="h5-input sm:w-36" value={filters.target_exam} onChange={setF('target_exam')} aria-label="Preparing for">
              <option value="">Any target</option>
              {TARGET_EXAMS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.short}
                </option>
              ))}
            </select>
            <select className="h5-input sm:w-40" value={filters.access} onChange={setF('access')} aria-label="Exam access">
              <option value="">Any exam access</option>
              <option value="live">Weekend tests</option>
              <option value="practice">PYQ and chapter</option>
              <option value="none">No access</option>
            </select>
          </div>
          <label className="relative">
            <span className="sr-only">Search students</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-h5-muted" />
            <input className="h5-input w-full pl-9 lg:w-72" placeholder="Name, email or WhatsApp" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
        {selected.size > 0 && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-h5-green-soft px-4 py-2.5 text-[15px]">
            <span className="font-semibold text-h5-green">{selected.size} selected</span>
            <button className="h5-btn h5-btn-sm h5-btn-green" onClick={() => setEditing(students.filter((s) => selected.has(s.id)))}>
              Set exam access
            </button>
            <button className="text-[14px] font-semibold text-h5-muted" onClick={() => setSelected(new Set())}>
              Clear
            </button>
          </div>
        )}
        {error && <p className="rounded-lg bg-h5-red-soft px-3 py-2 text-[15px] text-h5-red">{errorMessage(error, 'Could not load students.')}</p>}
        {loading ? (
          <div className="grid place-items-center py-16">
            <Spinner />
          </div>
        ) : (
          <Table
            head={[
              { label: '', className: 'w-10' },
              'Student',
              'Class',
              'Exam access',
              'WhatsApp',
              'Tests',
              'Orders',
              'Joined',
              { label: '', className: 'text-right' },
            ]}
          >
            {students.length > 0 && (
              <tr className="bg-h5-soft/40">
                <Td>
                  <input
                    type="checkbox"
                    className="h5-check"
                    aria-label="Select all students shown"
                    checked={allPicked}
                    onChange={() => setSelected(allPicked ? new Set() : new Set(students.map((s) => s.id)))}
                  />
                </Td>
                <Td className="text-[13px] text-h5-muted">Select all {students.length} shown</Td>
              </tr>
            )}
            {students.map((s) => (
              <tr key={s.id} className={cn(!s.is_active && 'opacity-60')}>
                <Td>
                  <input type="checkbox" className="h5-check" aria-label={`Select ${s.full_name || s.email}`} checked={selected.has(s.id)} onChange={() => pick(s.id)} />
                </Td>
                <Td>
                  <span className="flex items-center gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-h5-green-soft text-[13px] font-semibold text-h5-green">{initials(s.full_name || s.email)}</span>
                    <span className="min-w-0">
                      <span className="block font-semibold">{s.full_name || '—'}</span>
                      <span className="block truncate text-[13px] text-h5-muted">
                        {s.email}
                        {!s.email_verified && <span className="ml-1 text-h5-yellow-ink">· not verified</span>}
                        {!s.is_active && <span className="ml-1 text-h5-red">· can&apos;t sign in</span>}
                      </span>
                    </span>
                  </span>
                </Td>
                <Td className="whitespace-nowrap">{[classLabel(s.student_class), targetLabel(s.target_exam)].filter(Boolean).join(' · ') || '—'}</Td>
                <Td className="whitespace-nowrap text-[13px]">
                  <button className="text-left" onClick={() => setEditing([s])} aria-label={`Exam access for ${s.full_name || s.email}`}>
                    <span className="block">
                      <span className="text-h5-muted">Weekend:</span> <AccessCell until={s.live_access_until} />
                    </span>
                    <span className="block">
                      <span className="text-h5-muted">PYQ/chapter:</span> <AccessCell until={s.practice_access_until} />
                    </span>
                  </button>
                </Td>
                <Td className="whitespace-nowrap">{s.whatsapp || '—'}</Td>
                <Td className="num">{s.tests_taken}</Td>
                <Td className="num">{s.order_count}</Td>
                <Td className="whitespace-nowrap">{new Date(s.date_joined).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</Td>
                <Td className="whitespace-nowrap text-right text-[14px] font-semibold">
                  {!s.is_active && (
                    <button onClick={() => turnOn(s)} className="mr-4 text-h5-blue font-bold">
                      Allow sign-in
                    </button>
                  )}
                  <button onClick={() => setEditing([s])} className="text-h5-blue font-bold">
                    {canTakeTests(s) ? 'Access' : 'Give access'}
                  </button>
                  {canTakeTests(s) && (
                    <button onClick={() => stopExams(s)} className="ml-4 text-h5-red">
                      Stop exams
                    </button>
                  )}
                </Td>
              </tr>
            ))}
            {!students.length && (
              <tr>
                <Td className="py-10 text-center text-h5-muted">{q || Object.values(filters).some(Boolean) ? 'No students match.' : 'No students yet. They appear here when they sign up.'}</Td>
              </tr>
            )}
          </Table>
        )}
        {count > students.length && <p className="text-[13px] text-h5-muted">Showing the newest {students.length} of {count}. Search or filter to find others.</p>}
        {editing && <AccessDialog students={editing} onClose={() => setEditing(null)} onSaved={() => { setSelected(new Set()); setReload((n) => n + 1); }} />}
      </AdminBody>
    </>
  );
}

export default function StudentsPage() {
  return (
    <Suspense>
      <Students />
    </Suspense>
  );
}
