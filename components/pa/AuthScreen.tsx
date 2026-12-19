'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import { STUDENT_CLASSES, TARGET_EXAMS, useAuth } from '@/lib/AuthContext';
import { BookCover } from './BookCover';
import { GOOGLE_CLIENT_ID, GoogleButton, SHOW_GOOGLE } from './GoogleButton';
import { Logo } from './Logo';
import { isAdminUser } from './SiteHeader';
import { safeNext } from '@/lib/safeNext';
import { SIGNED_OUT_REASON } from '@/lib/apiClient';

type Step = 'form' | 'otp-login' | 'otp-login-code' | 'reset' | 'reset-code' | 'verify' | 'google-details';

export function AuthScreen({ mode }: { mode: 'sign-in' | 'sign-up' }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get('next')); // only a path on this site (see lib/safeNext.ts)
  const { user, login, register, googleSignIn, requestOtp, verifyOtp, resetPassword } = useAuth();
  const [step, setStep] = useState<Step>(params.get('step') === 'verify' ? 'verify' : 'form');
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [f, setF] = useState({
    email: '', password: '', name: '', whatsapp: '', student_class: '12', target_exam: 'jee', consent: false, code: '', newPassword: '',
  });
  // A new Google user: the ID token is kept for one more try once they've added their class and exam.
  const [google, setGoogle] = useState<{ credential: string; email: string; name: string } | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF({ ...f, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value });

  // Signed out because the account signed in on another device: say so here.
  useEffect(() => {
    try {
      const why = sessionStorage.getItem(SIGNED_OUT_REASON);
      if (why) {
        sessionStorage.removeItem(SIGNED_OUT_REASON);
        setError(why);
      }
    } catch {}
  }, []);

  // Opening /sign-up?step=verify while signed in: verify that account's email.
  useEffect(() => {
    if (step === 'verify' && user && !f.email) setF((s) => ({ ...s, email: user.email }));
  }, [step, user, f.email]);

  const goAfter = (u: any) => router.push(next || (isAdminUser(u) ? '/admin' : '/dashboard'));
  const go = (s: Step) => {
    setError('');
    setF((x) => ({ ...x, code: '' }));
    setStep(s);
  };
  const run = async (fn: () => Promise<void>) => {
    setError('');
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const onSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.email.trim() || !f.password) return setError('Enter your email and your password.');
    run(async () => {
      const r = await login(f.email, f.password);
      if (r.code === 'email_not_verified') {
        toast.message('Verify your email to sign in', { description: `We sent a 6-digit code to ${f.email.trim()}.` });
        return go('verify');
      }
      if (!r.success) return setError(r.message);
      toast.success('Signed in');
      goAfter(r.user);
    });
  };

  const onSignUp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.name.trim()) return setError('Enter your full name.');
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) return setError('Enter a valid email. We send your sign-in codes there.');
    if (f.password.length < 8) return setError('Use at least 8 characters for your password.');
    if (!f.consent) return setError('Tick the box to accept the privacy policy.');
    run(async () => {
      const r = await register({
        email: f.email, password: f.password, full_name: f.name.trim(), student_class: f.student_class,
        target_exam: f.target_exam, whatsapp: f.whatsapp.trim(), consent: f.consent,
      });
      if (!r.success) return setError(r.message);
      toast.success('Account created', {
        description:
          r.next === 'resend_code'
            ? 'Tap "Send a new code" to get your 6-digit code.'
            : `We sent a 6-digit code to ${f.email.trim()}.`,
      });
      go('verify');
    });
  };

  const onGoogle = (credential: string) =>
    run(async () => {
      const r = await googleSignIn(credential);
      if (r.success) {
        toast.success('Signed in');
        return goAfter(r.user);
      }
      if (r.code === 'google_details_needed') {
        setGoogle({ credential, email: r.email || '', name: r.name || '' });
        setF((x) => ({ ...x, consent: false }));
        return go('google-details');
      }
      setError(r.message);
    });

  const onGoogleDetails = (e: React.FormEvent) => {
    e.preventDefault();
    if (!google) return go('form');
    if (!f.consent) return setError('Tick the box to accept the privacy policy.');
    run(async () => {
      const r = await googleSignIn(google.credential, { student_class: f.student_class, target_exam: f.target_exam, consent: true });
      if (r.success) {
        toast.success('Account created');
        return goAfter(r.user);
      }
      if (r.code === 'google_invalid') {
        // Google's sign-in token lasts about an hour.
        setGoogle(null);
        go('form');
        return setError('Your Google sign-in expired. Press "Continue with Google" again.');
      }
      setError(r.message);
    });
  };

  const sendCode = (purpose: 'login' | 'reset' | 'verify', then?: Step) =>
    run(async () => {
      if (!f.email.trim()) return setError('Enter your email.');
      const r = await requestOtp(f.email, purpose);
      if (!r.success) return setError(r.message);
      toast.success('Code sent', { description: `If ${f.email.trim()} has an account, a 6-digit code is on its way.` });
      if (then) go(then);
    });

  const onCode = (purpose: 'login' | 'verify') => (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(f.code.trim())) return setError('Enter the 6-digit code from the email.');
    run(async () => {
      const r = await verifyOtp(f.email, purpose, f.code);
      if (!r.success) return setError(r.message);
      toast.success(purpose === 'verify' ? 'Email verified' : 'Signed in');
      goAfter(r.user);
    });
  };

  const onReset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(f.code.trim())) return setError('Enter the 6-digit code from the email.');
    if (f.newPassword.length < 8) return setError('Use at least 8 characters for the new password.');
    run(async () => {
      const r = await resetPassword(f.email, f.code, f.newPassword);
      if (!r.success) return setError(r.message);
      toast.success('Password changed', { description: 'Sign in with your new password.' });
      setF((x) => ({ ...x, password: '', newPassword: '', code: '' }));
      go('form');
    });
  };

  const qs = next ? `?next=${encodeURIComponent(next)}` : '';
  const heading: Record<Step, string> = {
    form: mode === 'sign-in' ? 'Welcome back' : 'Create your account',
    'otp-login': 'Sign in with a code',
    'otp-login-code': 'Enter your code',
    reset: 'Reset your password',
    'reset-code': 'Choose a new password',
    verify: 'Verify your email',
    'google-details': 'Finish creating your account',
  };

  const emailField = (
    <label className="block">
      <span className="field-label">Email</span>
      <input className="field" type="email" autoComplete="email" placeholder="you@example.com" value={f.email} onChange={set('email')} />
    </label>
  );
  const codeField = (
    <label className="block">
      <span className="field-label">6-digit code</span>
      <input
        className="field num text-center text-lg tracking-[0.4em]"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        value={f.code}
        onChange={(e) => setF({ ...f, code: e.target.value.replace(/\D/g, '').slice(0, 6) })}
        autoFocus
      />
      <span className="field-hint">Sent to {f.email.trim() || 'your email'}. It expires in 10 minutes.</span>
    </label>
  );
  const classFields = (
    <div className="grid grid-cols-2 gap-3">
      <label className="block">
        <span className="field-label">Class</span>
        <select className="field" value={f.student_class} onChange={set('student_class')}>
          {STUDENT_CLASSES.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="field-label">Preparing for</span>
        <select className="field" value={f.target_exam} onChange={set('target_exam')}>
          {TARGET_EXAMS.map((c) => (
            <option key={c.value} value={c.value}>
              {c.short}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
  const consentField = (
    <label className="flex items-start gap-2.5 text-[13px] text-slate">
      <input type="checkbox" className="check mt-0.5" checked={f.consent} onChange={set('consent')} />
      <span>
        I accept the <Link href="/privacy" className="underline">privacy policy</Link> and <Link href="/terms" className="underline">terms</Link>. If I am under 18, a parent or guardian agrees too.
      </span>
    </label>
  );
  const googleBlock = SHOW_GOOGLE ? (
    <div className="mb-5 space-y-4">
      <div>
        <GoogleButton text={mode === 'sign-up' ? 'signup_with' : 'continue_with'} onCredential={onGoogle} onError={setError} />
        {mode === 'sign-up' && GOOGLE_CLIENT_ID && (
          <p className="mt-2 text-center text-xs text-slate">Quickest way in: no password to remember and no email code.</p>
        )}
      </div>
      <div className="flex items-center gap-3 text-[12px] text-slate">
        <span className="h-px flex-1 bg-line" />
        or use your email
        <span className="h-px flex-1 bg-line" />
      </div>
    </div>
  ) : null;
  const back = (to: Step, label = 'Back') => (
    <button type="button" onClick={() => go(to)} className="text-[13px] font-semibold text-teal">
      {label}
    </button>
  );

  return (
    <div className="grid min-h-screen md:grid-cols-2">
      {/* Brand panel */}
      <aside className="relative flex flex-col bg-ink px-6 pb-8 pt-6 text-white md:px-10 md:py-9">
        <Logo onDark />
        <div className="my-auto py-8 md:py-0">
          <h1 className="max-w-[420px] font-display text-[28px] font-bold leading-[1.1] text-white md:text-[40px]">
            One account for your books, tests and results.
          </h1>
          <ul className="mt-5 hidden space-y-2 text-[15px] text-white/75 md:block">
            <li>Take live mock tests and PYQ papers</li>
            <li>See your rank and weak topics after every test</li>
            <li>Track your book orders</li>
          </ul>
          <div className="mt-10 hidden items-end gap-3 md:flex" aria-hidden>
            <BookCover book={{ id: 0, title: 'Ace Biology', subject: '' }} tone="teal" label="" className="h-[150px] w-[105px]" size="sm" />
            <BookCover book={{ id: 0, title: 'Organic Chemistry', subject: '' }} tone="mustard" label="" className="h-[175px] w-[122px]" size="sm" />
            <BookCover book={{ id: 0, title: 'JEE Maths', subject: '' }} tone="beige" label="" className="h-[150px] w-[105px]" size="sm" />
          </div>
        </div>
      </aside>

      {/* Form */}
      <main className="flex items-start justify-center bg-paper px-5 py-8 md:items-center md:px-10">
        <div className="w-full max-w-[380px]">
          {step === 'form' && (
            <div className="seg grid w-full grid-cols-2">
              <Link href={`/sign-in${qs}`} data-active={mode === 'sign-in'} className="text-center">
                Sign in
              </Link>
              <Link href={`/sign-up${qs}`} data-active={mode === 'sign-up'} className="text-center">
                Create account
              </Link>
            </div>
          )}

          <h2 className="mt-7 font-display text-2xl font-bold">{heading[step]}</h2>
          {step === 'verify' && (
            <p className="mt-1.5 text-sm text-slate">
              Enter the code we emailed you. You can sign in once your email is verified.
            </p>
          )}

          {error && (
            <p role="alert" className="mb-1 mt-4 rounded-lg bg-live-soft px-3 py-2.5 text-sm text-live">
              {error}
            </p>
          )}

          <div className="mt-5">
            {step === 'form' && googleBlock}

            {step === 'form' && mode === 'sign-in' && (
              <form onSubmit={onSignIn} className="space-y-4" noValidate>
                {emailField}
                <PasswordField value={f.password} onChange={set('password')} show={show} setShow={setShow} autoComplete="current-password" />
                <div className="flex items-center justify-between text-[13px] font-semibold text-teal">
                  <button type="button" onClick={() => go('otp-login')}>
                    Sign in with a code instead
                  </button>
                  <button type="button" onClick={() => go('reset')}>
                    Forgot password?
                  </button>
                </div>
                <button disabled={busy} className="btn btn-teal btn-lg w-full">
                  {busy ? 'Signing in…' : 'Sign in'}
                </button>
              </form>
            )}

            {step === 'form' && mode === 'sign-up' && (
              <form onSubmit={onSignUp} className="space-y-4" noValidate>
                <label className="block">
                  <span className="field-label">Full name</span>
                  <input className="field" autoComplete="name" value={f.name} onChange={set('name')} />
                </label>
                {emailField}
                <label className="block">
                  <span className="field-label">WhatsApp number (optional)</span>
                  <input className="field" inputMode="tel" autoComplete="tel" placeholder="98XXXXXXXX" value={f.whatsapp} onChange={set('whatsapp')} />
                  <span className="field-hint">For order updates and exam reminders.</span>
                </label>
                {classFields}
                <PasswordField value={f.password} onChange={set('password')} show={show} setShow={setShow} autoComplete="new-password" />
                {consentField}
                <button disabled={busy} className="btn btn-teal btn-lg w-full">
                  {busy ? 'Creating account…' : 'Create account'}
                </button>
              </form>
            )}

            {step === 'otp-login' && (
              <form onSubmit={(e) => (e.preventDefault(), sendCode('login', 'otp-login-code'))} className="space-y-4" noValidate>
                {emailField}
                <button disabled={busy} className="btn btn-teal btn-lg w-full">
                  {busy ? 'Sending…' : 'Email me a code'}
                </button>
                {back('form', 'Use my password instead')}
              </form>
            )}

            {step === 'otp-login-code' && (
              <form onSubmit={onCode('login')} className="space-y-4" noValidate>
                {codeField}
                <button disabled={busy} className="btn btn-teal btn-lg w-full">
                  {busy ? 'Checking…' : 'Sign in'}
                </button>
                <div className="flex justify-between">
                  {back('otp-login', 'Change email')}
                  <button type="button" disabled={busy} onClick={() => sendCode('login')} className="text-[13px] font-semibold text-teal">
                    Send a new code
                  </button>
                </div>
              </form>
            )}

            {step === 'reset' && (
              <form onSubmit={(e) => (e.preventDefault(), sendCode('reset', 'reset-code'))} className="space-y-4" noValidate>
                {emailField}
                <button disabled={busy} className="btn btn-teal btn-lg w-full">
                  {busy ? 'Sending…' : 'Email me a code'}
                </button>
                {back('form', 'Back to sign in')}
              </form>
            )}

            {step === 'reset-code' && (
              <form onSubmit={onReset} className="space-y-4" noValidate>
                {codeField}
                <label className="block">
                  <span className="field-label">New password</span>
                  <input className="field" type="password" autoComplete="new-password" placeholder="At least 8 characters" value={f.newPassword} onChange={set('newPassword')} />
                </label>
                <button disabled={busy} className="btn btn-teal btn-lg w-full">
                  {busy ? 'Saving…' : 'Change password'}
                </button>
                <div className="flex justify-between">
                  {back('reset', 'Change email')}
                  <button type="button" disabled={busy} onClick={() => sendCode('reset')} className="text-[13px] font-semibold text-teal">
                    Send a new code
                  </button>
                </div>
              </form>
            )}

            {step === 'google-details' && google && (
              <form onSubmit={onGoogleDetails} className="space-y-4" noValidate>
                <p className="text-sm text-slate">
                  Signing up with Google as <b className="text-ink">{google.email}</b>. Two more things and you&apos;re in.
                </p>
                {classFields}
                {consentField}
                <button disabled={busy} className="btn btn-teal btn-lg w-full">
                  {busy ? 'Creating account…' : 'Create account'}
                </button>
                {back('form', 'Use a different account')}
              </form>
            )}

            {step === 'verify' && (
              <form onSubmit={onCode('verify')} className="space-y-4" noValidate>
                {codeField}
                <button disabled={busy} className="btn btn-teal btn-lg w-full">
                  {busy ? 'Checking…' : 'Verify email'}
                </button>
                <div className="flex justify-between">
                  {user ? (
                    <button type="button" onClick={() => goAfter(user)} className="text-[13px] font-semibold text-slate">
                      Do this later
                    </button>
                  ) : (
                    back('form', mode === 'sign-up' ? 'Back' : 'Back to sign in')
                  )}
                  <button type="button" disabled={busy} onClick={() => sendCode('verify')} className="text-[13px] font-semibold text-teal">
                    Send a new code
                  </button>
                </div>
              </form>
            )}
          </div>
          <p className="mt-8 text-center text-sm text-slate">
            <Link href="/" className="font-semibold text-ink hover:text-teal">
              Back to the website
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}

function PasswordField({ value, onChange, show, setShow, autoComplete }: any) {
  return (
    <label className="block">
      <span className="field-label">Password</span>
      <span className="relative block">
        <input className="field pr-10" type={show ? 'text' : 'password'} autoComplete={autoComplete} placeholder="At least 8 characters" value={value} onChange={onChange} />
        <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center text-slate">
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </span>
    </label>
  );
}
