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
}

function Students() {
  const params = useSearchParams();
  const [students, setStudents] = useState<Student[]>([]);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<any>(null);
  const [filters, setFilters] = useState({ is_active: '', student_class: '', target_exam: '' });
  const [q, setQ] = useState(params.get('search') || '');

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
  }, [filters, q]);

  const toggle = async (s: Student) => {
    if (s.is_active && !confirm(`Turn off ${s.full_name || s.email}'s account? They will be signed out and can't sign in until you turn it back on.`)) return;
    try {
      const { data } = await apiClient.patch(`/admin/students/${s.id}`, { is_active: !s.is_active });
      setStudents(students.map((x) => (x.id === s.id ? { ...x, ...data } : x)));
      toast.success(s.is_active ? 'Account turned off' : 'Account turned on');
    } catch (e) {
      toast.error(errorMessage(e, 'Could not change the account.'));
    }
  };

  const setF = (k: keyof typeof filters) => (e: React.ChangeEvent<HTMLSelectElement>) => setFilters({ ...filters, [k]: e.target.value });

  return (
    <>
      <AdminHeader title="Students" sub={count ? `${count.toLocaleString('en-IN')} student accounts` : 'Student accounts'} />
      <AdminBody>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="grid grid-cols-3 gap-2 sm:flex">
            <select className="field sm:w-36" value={filters.student_class} onChange={setF('student_class')} aria-label="Class">
              <option value="">All classes</option>
              {STUDENT_CLASSES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
            <select className="field sm:w-36" value={filters.target_exam} onChange={setF('target_exam')} aria-label="Preparing for">
              <option value="">Any target</option>
              {TARGET_EXAMS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.short}
                </option>
              ))}
            </select>
            <select className="field sm:w-36" value={filters.is_active} onChange={setF('is_active')} aria-label="Account status">
              <option value="">Any status</option>
              <option value="true">Active</option>
              <option value="false">Turned off</option>
            </select>
          </div>
          <label className="relative">
            <span className="sr-only">Search students</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate" />
            <input className="field w-full pl-9 lg:w-72" placeholder="Name, email or WhatsApp" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
        {error && <p className="rounded-lg bg-live-soft px-3 py-2 text-sm text-live">{errorMessage(error, 'Could not load students.')}</p>}
        {loading ? (
          <div className="grid place-items-center py-16">
            <Spinner />
          </div>
        ) : (
          <Table head={['Student', 'Class', 'WhatsApp', 'Tests', 'Orders', 'Joined', 'Status', { label: '', className: 'text-right' }]}>
            {students.map((s) => (
              <tr key={s.id} className={cn(!s.is_active && 'opacity-60')}>
                <Td>
                  <span className="flex items-center gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-teal-soft text-[12px] font-semibold text-teal">{initials(s.full_name || s.email)}</span>
                    <span className="min-w-0">
                      <span className="block font-semibold">{s.full_name || '—'}</span>
                      <span className="block truncate text-[12px] text-slate">
                        {s.email}
                        {!s.email_verified && <span className="ml-1 text-mustard-dark">· not verified</span>}
                      </span>
                    </span>
                  </span>
                </Td>
                <Td className="whitespace-nowrap">{[classLabel(s.student_class), targetLabel(s.target_exam)].filter(Boolean).join(' · ') || '—'}</Td>
                <Td className="whitespace-nowrap">{s.whatsapp || '—'}</Td>
                <Td className="num">{s.tests_taken}</Td>
                <Td className="num">{s.order_count}</Td>
                <Td className="whitespace-nowrap">{new Date(s.date_joined).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</Td>
                <Td>{s.is_active ? <span className="tag bg-teal-soft text-teal">Active</span> : <span className="tag bg-paper-2 text-slate">Turned off</span>}</Td>
                <Td className="whitespace-nowrap text-right text-[13px] font-semibold">
                  <button onClick={() => toggle(s)} className={s.is_active ? 'text-live' : 'text-teal'}>
                    {s.is_active ? 'Turn off' : 'Turn on'}
                  </button>
                </Td>
              </tr>
            ))}
            {!students.length && (
              <tr>
                <Td className="py-10 text-center text-slate">{q || Object.values(filters).some(Boolean) ? 'No students match.' : 'No students yet. They appear here when they sign up.'}</Td>
              </tr>
            )}
          </Table>
        )}
        {count > students.length && <p className="text-[12px] text-slate">Showing the newest {students.length} of {count}. Search or filter to find others.</p>}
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
