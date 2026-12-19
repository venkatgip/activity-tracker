'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { Button, ErrorNote, Field, Input, Spinner } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { useAuthOptions, useMe } from '@/lib/hooks';

const ERRORS: Record<string, string> = {
  not_allowed: 'This Google account is not allowed to use the tracker. Ask an admin to add you.',
  cancelled: 'Sign-in was cancelled.',
  state: 'Sign-in expired. Please try again.',
  failed: 'Sign-in failed. Please try again.',
};

function LoginForm() {
  const router = useRouter();
  const qc = useQueryClient();
  const params = useSearchParams();
  const { data: options, isLoading } = useAuthOptions();
  const me = useMe();
  const [email, setEmail] = useState('');
  const [error, setError] = useState(ERRORS[params.get('error') ?? ''] ?? '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (me.data) router.replace('/my-work');
  }, [me.data, router]);

  const devLogin = async (value: string) => {
    setBusy(true);
    setError('');
    try {
      await api.post('/auth/dev-login', { email: value });
      await qc.invalidateQueries({ queryKey: ['me'] });
      router.replace('/my-work');
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <main className="safe-top flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-lg ring-1 ring-slate-200">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-900 text-2xl text-white">✓</div>
          <h1 className="text-xl font-semibold text-slate-900">Activity Tracker</h1>
          <p className="mt-1 text-sm text-slate-500">Sign in to see the status of your work</p>
        </div>

        {isLoading ? (
          <Spinner />
        ) : (
          <div className="space-y-4">
            {error && <ErrorNote message={error} />}
            {options?.google && (
              <a
                href="/api/v1/auth/google"
                className="flex w-full items-center justify-center gap-3 rounded-lg bg-white px-4 py-2.5 text-sm font-medium text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50"
              >
                <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                  <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.5 17.7 9.5 24 9.5z" />
                  <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" />
                  <path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z" />
                  <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
                </svg>
                Sign in with Google
              </a>
            )}
            {!options?.google && !options?.devLogin && <ErrorNote message="Sign-in is not configured. Ask the administrator to set up Google sign-in." />}

            {options?.devLogin && (
              <div className="space-y-3 rounded-xl bg-amber-50 p-4 ring-1 ring-amber-200">
                <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">Development sign-in</p>
                <Field label="Email">
                  <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="asha@example.com" onKeyDown={(e) => e.key === 'Enter' && email && devLogin(email)} />
                </Field>
                <Button className="w-full" disabled={!email || busy} onClick={() => devLogin(email)}>Sign in</Button>
                <div className="flex flex-wrap gap-1.5">
                  {['boss@example.com', 'asha@example.com', 'ravi@example.com', 'meera@example.com'].map((e) => (
                    <button key={e} onClick={() => devLogin(e)} className="rounded-full bg-white px-2.5 py-1 text-xs text-slate-700 ring-1 ring-amber-200 hover:bg-amber-100">
                      {e.split('@')[0]}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <LoginForm />
    </Suspense>
  );
}
