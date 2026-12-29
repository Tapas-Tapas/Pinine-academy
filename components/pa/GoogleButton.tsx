'use client';

import { useEffect, useRef, useState } from 'react';

/** Public OAuth client ID (Google Cloud Console → Credentials). Without it the button is not shown. */
export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';

/** On your own computer the button area is shown even without a client ID, with a note on how to set it up. */
export const SHOW_GOOGLE = !!GOOGLE_CLIENT_ID || process.env.NODE_ENV !== 'production';

const SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
let scriptPromise: Promise<void> | null = null;

declare global {
  interface Window {
    google?: any;
  }
}

/** Load Google's sign-in script once per page. */
function loadGoogleScript(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = SCRIPT_SRC;
      s.async = true;
      s.defer = true;
      s.onload = () => resolve();
      s.onerror = () => {
        scriptPromise = null;
        reject(new Error('Google sign-in could not load.'));
      };
      document.head.appendChild(s);
    });
  }
  return scriptPromise;
}

const LABELS = {
  continue_with: 'Continue with Google',
  signin_with: 'Sign in with Google',
  signup_with: 'Sign up with Google',
} as const;

/** Google's four-colour "G", for the placeholder shown while Google's own button loads. */
export function GoogleMark({ className = 'h-[18px] w-[18px]' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/**
 * Google's own "Continue with Google" button. On success Google gives us an ID token
 * (`credential`), which the backend checks with Google before signing the student in.
 * Until Google's button has drawn, a same-sized placeholder holds its place so the form doesn't jump.
 */
export function GoogleButton({
  text = 'continue_with',
  onCredential,
  onError,
}: {
  text?: keyof typeof LABELS;
  onCredential: (credential: string) => void;
  onError?: (message: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  // Keep the latest callback without re-rendering Google's button on every keystroke.
  const cb = useRef(onCredential);
  cb.current = onCredential;

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    let alive = true;
    let drawnWidth = 0;
    let observer: ResizeObserver | undefined;

    // Google's button has a fixed width, so draw it again when the form gets narrower or wider.
    const draw = () => {
      const el = box.current;
      if (!alive || !el) return;
      const width = Math.round(Math.min(400, Math.max(200, el.offsetWidth)));
      if (Math.abs(width - drawnWidth) < 8) return;
      drawnWidth = width;
      el.innerHTML = '';
      window.google.accounts.id.renderButton(el, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        shape: 'rectangular',
        text,
        logo_alignment: 'center',
        width,
      });
      setState('ready');
    };

    loadGoogleScript()
      .then(() => {
        if (!alive || !box.current) return;
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (res: { credential?: string }) => res.credential && cb.current(res.credential),
          ux_mode: 'popup',
          context: text === 'signup_with' ? 'signup' : 'signin',
        });
        draw();
        observer = new ResizeObserver(draw);
        observer.observe(box.current);
      })
      .catch((e) => {
        if (!alive) return;
        setState('failed');
        onError?.(e.message);
      });
    return () => {
      alive = false;
      observer?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  if (!SHOW_GOOGLE) return null;

  if (!GOOGLE_CLIENT_ID) {
    // Only reached on your own computer (npm run dev).
    return (
      <div>
        <Placeholder label={LABELS[text]} />
        <p className="mt-2 text-[13px] text-h5-muted">
          Google sign-in isn&apos;t set up yet. Add <code className="font-semibold text-h5-text">NEXT_PUBLIC_GOOGLE_CLIENT_ID</code> to{' '}
          <code className="font-semibold text-h5-text">.env.local</code> and restart <code className="font-semibold text-h5-text">npm run dev</code>.
          This note is not shown on the live site.
        </p>
      </div>
    );
  }

  if (state === 'failed') {
    return (
      <p className="rounded-lg border border-h5-edge bg-white px-3 py-2.5 text-center text-[14px] text-h5-muted">
        Google sign-in couldn&apos;t load. Check your connection, or use your email below.
      </p>
    );
  }

  return (
    <div className="relative min-h-[44px]">
      {state === 'loading' && <Placeholder label={LABELS[text]} loading />}
      <div ref={box} className={`flex w-full justify-center ${state === 'loading' ? 'absolute inset-0 opacity-0' : ''}`} />
    </div>
  );
}

function Placeholder({ label, loading }: { label: string; loading?: boolean }) {
  return (
    <div
      aria-hidden={loading}
      className={`flex h-[44px] w-full items-center justify-center gap-3 rounded-lg border border-h5-edge bg-white text-[15px] font-medium text-h5-text${
        loading ? 'animate-pulse' : 'cursor-not-allowed opacity-60'
      }`}
    >
      <GoogleMark />
      {label}
    </div>
  );
}
