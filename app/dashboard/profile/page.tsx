'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { toast } from 'sonner';
import { STUDENT_CLASSES, TARGET_EXAMS, User, useAuth } from '@/lib/AuthContext';
import { DashBody, DashHeader, Panel } from '@/components/pa/dash';
import { initials } from '@/components/pa/SiteHeader';
import { useSignOutConfirm } from '@/components/pa/SignOutConfirm';

export default function ProfilePage() {
  const { user, updateProfile, requestOtp, resetPassword, logout } = useAuth();
  const router = useRouter();
  const { ask: askSignOut, dialog: signOutDialog } = useSignOutConfirm(async () => {
    await logout();
    router.push('/');
  });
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

  const lbl = 'flex flex-col gap-1.5 text-[16px] font-semibold';
  const name = user?.full_name || user?.email || '';
  const outline = 'h5-btn h5-btn-white self-start border-[1.5px] border-[#8E9CC8] !shadow-none';

  return (
    <>
      <DashHeader title="Profile" sub="Your details, password and sign out." />
      <DashBody>
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-[18px] md:gap-[22px] xl:grid-cols-[minmax(0,1fr)_380px]">
          <section className="h5-card flex flex-col gap-[18px]">
            <div className="flex items-center gap-3.5">
              <span className="grid h-[76px] w-[76px] shrink-0 place-items-center rounded-full bg-h5-navy font-head text-[28px] font-bold text-[#FFD21A]">{initials(name)}</span>
              <div className="min-w-0">
                <h2 className="font-head text-[23px] font-bold leading-[1.2] md:text-[25px]">{name}</h2>
                <p className="text-[#3B4675] [overflow-wrap:anywhere]">{user?.email}</p>
                {user?.email_verified ? (
                  <span className="h5-k mt-1" data-k="g">
                    Email verified
                  </span>
                ) : (
                  <p className="mt-1 text-[15px]">
                    <span className="h5-k" data-k="y">
                      Not verified
                    </span>{' '}
                    <Link href="/sign-up?step=verify" className="h5-link">
                      Verify now
                    </Link>
                  </p>
                )}
              </div>
            </div>
            {!user?.email_verified && <p className="text-[15px] text-[#3B4675]">You need a verified email to register for tests and order books.</p>}
            <form onSubmit={save} className="flex flex-col gap-[18px]">
              <div className="grid gap-4 md:grid-cols-2">
                <label className={lbl}>
                  Full name
                  <input className="h5-input" autoComplete="name" value={f.full_name} onChange={set('full_name')} />
                </label>
                <label className={lbl}>
                  WhatsApp number
                  <input className="h5-input" inputMode="tel" autoComplete="tel" placeholder="98XXXXXXXX" value={f.whatsapp} onChange={set('whatsapp')} />
                </label>
                <label className={lbl}>
                  Class
                  <select className="h5-input" value={f.student_class} onChange={set('student_class')}>
                    <option value="">Choose</option>
                    {STUDENT_CLASSES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={lbl}>
                  Preparing for
                  <select className="h5-input" value={f.target_exam} onChange={set('target_exam')}>
                    <option value="">Choose</option>
                    {TARGET_EXAMS.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={lbl}>
                  Medium
                  <select className="h5-input" value={f.medium} onChange={set('medium')}>
                    {['English', 'Hindi', 'Odia'].map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </label>
              </div>
              <p className="-mt-2 text-[15px] text-[#3B4675]">Your name is printed on your results.</p>
              <button disabled={saving} className="h5-btn h5-btn-green max-md:w-full md:self-start">
                {saving ? 'Saving…' : 'Save changes'}
              </button>
            </form>
          </section>

          <aside className="flex flex-col gap-[18px] md:gap-[22px]">
            <Panel title="Password" className="flex flex-col gap-3">
              {!pw.sent ? (
                <>
                  <p className="text-[#3B4675]">We email you a code, then you choose a new password.</p>
                  <button type="button" onClick={sendCode} disabled={savingPw} className={outline}>
                    {savingPw ? 'Sending…' : 'Change password'}
                  </button>
                </>
              ) : (
                <form onSubmit={savePw} className="flex flex-col gap-4">
                  <p className="text-[#3B4675]">We sent a 6-digit code to {user?.email}.</p>
                  <label className={lbl}>
                    6-digit code
                    <input
                      className="h5-input num tracking-[0.3em]"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={pw.code}
                      onChange={(e) => setPw({ ...pw, code: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                    />
                  </label>
                  <label className={lbl}>
                    New password
                    <input className="h5-input" type="password" autoComplete="new-password" placeholder="At least 8 characters" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
                  </label>
                  <button disabled={savingPw} className="h5-btn h5-btn-green self-start">
                    {savingPw ? 'Changing…' : 'Save new password'}
                  </button>
                </form>
              )}
            </Panel>
            <Panel title="Sign out" className="flex flex-col gap-3">
              <p className="text-[#3B4675]">Your tests and orders stay saved.</p>
              <button type="button" onClick={askSignOut} className={outline}>
                <LogOut className="h-5 w-5" aria-hidden /> Sign out
              </button>
            </Panel>
          </aside>
        </div>
      </DashBody>
      {signOutDialog}
    </>
  );
}
