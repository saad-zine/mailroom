import { useEffect, useState, type FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { api } from '../lib/api';
import { signInDemo } from '../lib/demoAuth';
import { authEnabled, storeToken, supabase } from '../lib/supabase';
import { GoogleGlyph } from './GoogleGlyph';
import { Logo } from './Logo';

function authMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  const code = (error as { code?: string } | null)?.code ?? '';
  if (/invalid login credentials/i.test(message)) return 'Wrong email or password.';
  if (/email not confirmed/i.test(message)) return 'Confirm your email first — check your inbox.';
  if (/already registered/i.test(message)) return 'That email already has an account. Log in instead.';
  if (code === 'over_email_send_rate_limit' || /rate limit/i.test(message)) {
    return 'Email sending is rate-limited right now. Use Continue with Google, or try again later.';
  }
  if (/error sending confirmation email|unexpected_failure/i.test(message)) {
    return 'The confirmation email could not be sent. Use Continue with Google for now.';
  }
  return message || "Couldn't sign in. Try again.";
}

export function Auth({ onSignedIn }: { onSignedIn: () => void }) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isSignin = mode === 'signin';
  const localMode = !authEnabled && import.meta.env.DEV;
  const [backendAuth, setBackendAuth] = useState<boolean | null>(null);

  useEffect(() => {
    api
      .health()
      .then((health) => setBackendAuth(Boolean(health.auth)))
      .catch(() => setBackendAuth(null));
  }, []);

  // The frontend has a Supabase project but the backend cannot verify its
  // tokens: signing in would land in the shared local workspace. Block it
  // and say why instead.
  const mismatched = authEnabled && backendAuth === false;

  const signInWithGoogle = async () => {
    if (!supabase) return;
    setError(null);
    setBusy(true);
    try {
      // Google has already verified the address, so this skips the
      // confirmation email entirely. The provider itself is free; the
      // Google client lives in Supabase (Authentication -> Providers).
      // Supabase returns the token in the URL fragment; the auth listener
      // stores it and flips the app to signed-in. Nothing else to do here.
      const { error: authError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/app` },
      });
      if (authError) throw authError;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't reach Google. Try again.");
      setBusy(false);
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (!authEnabled || !supabase) {
        setError('Sign-in is not configured on this deployment.');
        return;
      }
      if (isSignin) {
        const { data, error: authError } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (authError) throw authError;
        // The auth listener stores the token too, but it runs on the next
        // tick; store it now so /api/me never races an empty localStorage.
        if (data.session) storeToken(data.session.access_token);
      } else {
        const { data, error: authError } = await supabase.auth.signUp({ email, password });
        if (authError) throw authError;
        if (!data.session) {
          setError('Check your email to confirm the account.');
          return;
        }
        storeToken(data.session.access_token);
      }
      onSignedIn();
    } catch (err) {
      setError(authMessage(err));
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
          <Logo className="h-6 w-auto text-[#0a0a0a]" />
        </a>

        <div className="flex flex-1 items-center py-10">
          {mismatched ? (
            <div className="w-full max-w-[360px]">
              <h1 className="text-[20px] leading-tight font-semibold tracking-[-0.01em]">
                Authentication is misconfigured
              </h1>
              <p className="mt-4 text-[14px] leading-relaxed text-[#5c5c5c]">
                The frontend has a Supabase project, but the backend does not. Set
                SUPABASE_URL on the backend so tokens can be verified, then reload.
              </p>
            </div>
          ) : !authEnabled ? (
            <div className="w-full max-w-[360px]">
              <h1 className="text-[20px] leading-tight font-semibold tracking-[-0.01em]">
                {localMode ? 'Local workspace' : 'Sign-in is not configured'}
              </h1>
              <p className="mt-4 text-[14px] leading-relaxed text-[#5c5c5c]">
                {localMode
                  ? 'This build has no Supabase project, so it opens a single local workspace. No account is created.'
                  : 'This deployment has no authentication configured. Set the Supabase environment variables before inviting users.'}
              </p>
              {localMode ? (
                <button
                  type="button"
                  onClick={() => {
                    signInDemo();
                    onSignedIn();
                  }}
                  className="mt-6 h-11 w-full cursor-pointer rounded-[10px] bg-[#0a0a0a] text-[14px] font-medium text-white transition-colors duration-150 hover:bg-[#2a2a2a] focus-visible:ring-2 focus-visible:ring-black/30 focus-visible:ring-offset-2 focus-visible:ring-offset-white focus-visible:outline-none"
                >
                  Open local workspace
                </button>
              ) : (
                <a
                  href="/"
                  className="mt-6 inline-flex min-h-8 items-center text-[14px] text-[#0a0a0a] underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-black/30 focus-visible:outline-none"
                >
                  Back to home
                </a>
              )}
            </div>
          ) : (
            <form className="w-full max-w-[360px]" onSubmit={submit} noValidate>
              <h1 className="text-[20px] leading-tight font-semibold tracking-[-0.01em]">
                {isSignin ? 'Log in' : 'Create account'}
              </h1>

              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                disabled={busy}
                className="mt-6 flex h-11 w-full cursor-pointer items-center justify-center gap-3 rounded-[10px] border border-[#e2e2e2] bg-white text-[14px] font-medium text-[#0a0a0a] transition-colors duration-150 hover:border-[#c4c4c4] hover:bg-[#f5f5f5] focus-visible:ring-2 focus-visible:ring-black/30 focus-visible:ring-offset-2 focus-visible:ring-offset-white focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40"
              >
                <GoogleGlyph />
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

              {!isSignin && (
                <p className="mt-3 text-[12px] leading-relaxed text-[#5c5c5c]">
                  Google sign-up needs no confirmation email. Email sign-up sends one.
                </p>
              )}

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
            </form>
          )}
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
