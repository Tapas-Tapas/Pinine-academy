'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { toast } from 'sonner';
import { STUDENT_CLASSES, TARGET_EXAMS, User, useAuth } from '@/lib/AuthContext';
import { DashHeader, Panel } from '@/components/pa/dash';

export default function ProfilePage() {
  const { user, updateProfile, requestOtp, resetPassword, logout } = useAuth();
  const router = useRouter();
  const [f, setF] = useState({ full_name: '', whatsapp: '', student_class: '', target_exam: '', medium: 'English' });
  const [pw, setPw] = useState({ sent: false, code: '', next: '' });
  const [saving, setSaving] = useState(false);
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    if (user)
      setF({
        full_name: user.full_name || '',
        whatsapp: user.whatsapp || '',
        student_class: user.student_class || '',
        target_exam: user.target_exam || '',
        medium: user.medium || 'English',
      });
  }, [user]);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.full_name.trim()) return toast.error('Enter your full name.');
    setSaving(true);
    const r = await updateProfile({ ...f, full_name: f.full_name.trim(), whatsapp: f.whatsapp.trim() } as Partial<User>);
    setSaving(false);
    r.success ? toast.success('Profile saved') : toast.error(r.message);
  };

  const sendCode = async () => {
    if (!user) return;
    setSavingPw(true);
    const r = await requestOtp(user.email, 'reset');
    setSavingPw(false);
    if (!r.success) return toast.error(r.message);
    setPw({ ...pw, sent: true });
    toast.success('Code sent', { description: `Check ${user.email}.` });
  };

  const savePw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!/^\d{6}$/.test(pw.code.trim())) return toast.error('Enter the 6-digit code from the email.');
    if (pw.next.length < 8) return toast.error('Use at least 8 characters for the new password.');
    setSavingPw(true);
    const r = await resetPassword(user.email, pw.code, pw.next);
    setSavingPw(false);
    if (!r.success) return toast.error(r.message);
    toast.success('Password changed');
    setPw({ sent: false, code: '', next: '' });
  };

  return (
    <>
      <DashHeader title="Profile" sub={user?.email} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 px-4 pt-6 md:px-8 lg:grid-cols-[1.5fr_1fr]">
        <Panel title="Your details">
          <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            <label className="sm:col-span-2">
              <span className="field-label">Full name</span>
              <input className="field" autoComplete="name" value={f.full_name} onChange={set('full_name')} />
              <span className="field-hint">Printed on your results and exam tickets.</span>
            </label>
            <label>
              <span className="field-label">WhatsApp number</span>
              <input className="field" inputMode="tel" autoComplete="tel" placeholder="98XXXXXXXX" value={f.whatsapp} onChange={set('whatsapp')} />
            </label>
            <label>
              <span className="field-label">Medium</span>
              <select className="field" value={f.medium} onChange={set('medium')}>
                {['English', 'Hindi', 'Odia'].map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="field-label">Class</span>
              <select className="field" value={f.student_class} onChange={set('student_class')}>
                <option value="">Choose</option>
                {STUDENT_CLASSES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="field-label">Preparing for</span>
              <select className="field" value={f.target_exam} onChange={set('target_exam')}>
                <option value="">Choose</option>
                {TARGET_EXAMS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="sm:col-span-2">
              <button disabled={saving} className="btn btn-teal">
                {saving ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </form>
        </Panel>

        <div className="space-y-4 self-start">
          <Panel title="Email">
            <p className="text-sm">{user?.email}</p>
            {user?.email_verified ? (
              <p className="mt-1.5 text-[13px] font-semibold text-teal">Verified</p>
            ) : (
              <p className="mt-1.5 text-[13px] text-slate">
                Not verified yet. You need a verified email to register for exams and order books.{' '}
                <Link href="/sign-up?step=verify" className="font-semibold text-teal">
                  Verify now
                </Link>
              </p>
            )}
          </Panel>

          <Panel title="Change password">
            {!pw.sent ? (
              <>
                <p className="text-[13px] text-slate">We email you a 6-digit code to confirm it is you.</p>
                <button onClick={sendCode} disabled={savingPw} className="btn btn-ink mt-3">
                  {savingPw ? 'Sending…' : 'Email me a code'}
                </button>
              </>
            ) : (
              <form onSubmit={savePw} className="space-y-4">
                <label className="block">
                  <span className="field-label">6-digit code</span>
                  <input
                    className="field num tracking-[0.3em]"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={pw.code}
                    onChange={(e) => setPw({ ...pw, code: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                  />
                </label>
                <label className="block">
                  <span className="field-label">New password</span>
                  <input className="field" type="password" autoComplete="new-password" placeholder="At least 8 characters" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
                </label>
                <button disabled={savingPw} className="btn btn-ink">
                  {savingPw ? 'Changing…' : 'Change password'}
                </button>
              </form>
            )}
          </Panel>
          {/* On phones the sidebar is hidden; give Log out a clear, labelled place. */}
          <button
            onClick={() => {
              logout();
              router.push('/');
            }}
            className="btn btn-ghost w-full text-live md:hidden"
          >
            <LogOut className="h-4 w-4" aria-hidden /> Log out
          </button>
        </div>
      </div>
    </>
  );
}
