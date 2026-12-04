import { useState, type FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { signInDemo } from '../lib/demoAuth';
import { authEnabled, storeToken, supabase } from '../lib/supabase';

export function Auth({ onSignedIn }: { onSignedIn: () => void }) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isSignin = mode === 'signin';

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (authEnabled && supabase) {
        if (isSignin) {
          const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
          if (authError) throw authError;
        } else {
          const { data, error: authError } = await supabase.auth.signUp({ email, password });
          if (authError) throw authError;
          if (!data.session) {
            setError('Check your email to confirm the account.');
            return;
          }
          storeToken(data.session.access_token);
        }
      } else if (import.meta.env.DEV) {
        // Local dev only: no Supabase configured, let any credentials in.
        signInDemo();
      } else {
        setError('Authentication is not configured.');
        return;
      }
      onSignedIn();
    } catch {
      setError('Wrong email or password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-dvh grid-rows-1 bg-[#0a0a0a] text-ink lg:grid-cols-2">
      <section
        className="flex min-h-dvh flex-col bg-white px-6 py-6 text-[#0a0a0a] sm:px-12 sm:py-10"
        aria-label="Log in"
      >
        <a
          href="/"
          aria-label="Mailroom home"
          className="inline-flex w-fit items-center rounded-lg focus-visible:ring-2 focus-visible:ring-black/30 focus-visible:ring-offset-2 focus-visible:ring-offset-white focus-visible:outline-none"
        >
          <img src="/mailroom-logo-black.svg" alt="Mailroom" className="h-6 w-auto" />
        </a>

        <div className="flex flex-1 items-center py-10">
          <form className="w-full max-w-[360px]" onSubmit={submit} noValidate>
            <h1 className="text-[20px] leading-tight font-semibold tracking-[-0.01em]">
              {isSignin ? 'Log in' : 'Create account'}
            </h1>

            <button
              type="button"
              onClick={() => setError('Google sign-in is not connected yet.')}
              className="mt-6 flex h-11 w-full cursor-pointer items-center justify-center gap-3 rounded-[10px] border border-[#e2e2e2] bg-white text-[14px] font-medium text-[#0a0a0a] transition-colors duration-150 hover:border-[#c4c4c4] hover:bg-[#f5f5f5] focus-visible:ring-2 focus-visible:ring-black/30 focus-visible:ring-offset-2 focus-visible:ring-offset-white focus-visible:outline-none"
            >
              <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true" className="shrink-0">
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
              </svg>
              Continue with Google
            </button>

            <div className="my-6 flex items-center gap-3 text-[12px] text-[#9a9a9a]" aria-hidden="true">
              <span className="h-px flex-1 bg-[#e2e2e2]" />
              or
              <span className="h-px flex-1 bg-[#e2e2e2]" />
            </div>

            <div className="space-y-4">
              <label className="block">
                <span className="mb-2 block text-[12px] text-[#5c5c5c]">Email</span>
                <input
                  type="email"
                  name="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  required
                  className="h-11 w-full rounded-lg border border-[#e2e2e2] bg-white px-3 text-[14px] text-[#0a0a0a] transition-colors placeholder:text-[#767676] hover:border-[#c4c4c4] focus:border-[#0a0a0a] focus:ring-2 focus:ring-black/10 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-2 block text-[12px] text-[#5c5c5c]">Password</span>
                <span className="relative block">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete={isSignin ? 'current-password' : 'new-password'}
                    required
                    className="h-11 w-full rounded-lg border border-[#e2e2e2] bg-white pr-11 pl-3 text-[14px] text-[#0a0a0a] transition-colors placeholder:text-[#767676] hover:border-[#c4c4c4] focus:border-[#0a0a0a] focus:ring-2 focus:ring-black/10 focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute top-1/2 right-1 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[#5c5c5c] transition-colors hover:bg-black/[0.05] hover:text-[#0a0a0a] focus-visible:ring-2 focus-visible:ring-black/30 focus-visible:outline-none"
                  >
                    {showPassword ? (
                      <EyeOff size={16} strokeWidth={1.5} />
                    ) : (
                      <Eye size={16} strokeWidth={1.5} />
                    )}
                  </button>
                </span>
              </label>
            </div>

            {error && (
              <p role="alert" className="mt-4 text-[14px] text-[#0a0a0a]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="mt-6 h-11 w-full cursor-pointer rounded-[10px] bg-[#0a0a0a] text-[14px] font-medium text-white transition-colors duration-150 hover:bg-[#2a2a2a] focus-visible:ring-2 focus-visible:ring-black/30 focus-visible:ring-offset-2 focus-visible:ring-offset-white focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40"
            >
              {busy ? 'Working…' : isSignin ? 'Log in' : 'Create account'}
            </button>

            <p className="mt-6 text-[14px] text-[#5c5c5c]">
              {isSignin ? 'No account?' : 'Have an account?'}{' '}
              <button
                type="button"
                onClick={() => {
                  setMode(isSignin ? 'signup' : 'signin');
                  setError(null);
                }}
                className="inline-flex min-h-8 cursor-pointer items-center text-[#0a0a0a] underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-black/30 focus-visible:outline-none"
              >
                {isSignin ? 'Create one' : 'Log in'}
              </button>
            </p>

            {!authEnabled && import.meta.env.DEV && <p className="mt-6 text-[12px] text-[#5c5c5c]">Demo mode.</p>}
          </form>
        </div>

        <p className="text-[12px] text-[#5c5c5c]">© 2026 Mailroom</p>
      </section>

      <section className="hidden bg-[#0a0a0a] lg:flex lg:flex-col lg:justify-end lg:p-12" aria-hidden="true">
        <p className="max-w-[420px] text-[20px] leading-snug font-semibold tracking-[-0.01em] text-ink">
          Your inbox, handled.
        </p>
        <p className="mt-3 max-w-[380px] text-[14px] leading-relaxed text-muted">
          Drafts support replies from your own documents. You review every one. Nothing is sent for
          you.
        </p>
      </section>
    </div>
  );
}
