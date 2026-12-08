import { useEffect, useState, type FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { api } from '../lib/api';
import { signInDemo } from '../lib/demoAuth';
import { authEnabled, storeToken, supabase } from '../lib/supabase';
import { GoogleGlyph } from './GoogleGlyph';
import { LogoLockup } from './Logo';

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
    <div className="grid min-h-dvh grid-rows-1 bg-white lg:grid-cols-[1.02fr_0.98fr]">
      <section
        className="flex min-h-dvh flex-col bg-white px-6 py-6 text-ink sm:px-12 sm:py-9"
        aria-label="Log in"
      >
        <a
          href="/"
          aria-label="Mailroom home"
          className="inline-flex w-fit items-center rounded-lg focus-visible:ring-2 focus-visible:ring-azure/40 focus-visible:ring-offset-2 focus-visible:ring-offset-white focus-visible:outline-none"
        >
          <LogoLockup />
        </a>

        <div className="flex flex-1 items-center justify-center py-10">
          {mismatched ? (
            <div className="w-full max-w-[380px]">
              <h1 className="text-[24px] leading-8 font-medium tracking-[-0.02em] text-ink">
                Authentication is misconfigured
              </h1>
              <p className="mt-3 text-[14px] leading-6 text-muted">
                The frontend has a Supabase project, but the backend does not. Set
                SUPABASE_URL on the backend so tokens can be verified, then reload.
              </p>
            </div>
          ) : !authEnabled ? (
            <div className="w-full max-w-[380px]">
              <h1 className="text-[24px] leading-8 font-medium tracking-[-0.02em] text-ink">
                {localMode ? 'Local workspace' : 'Sign-in is not configured'}
              </h1>
              <p className="mt-3 text-[14px] leading-6 text-muted">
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
                  className="mt-6 h-11 w-full cursor-pointer rounded-[10px] border border-[#2f9bf0] bg-azure text-[14px] font-medium text-[#06131f] transition-colors duration-150 hover:bg-[#5cb6ff] focus-visible:ring-2 focus-visible:ring-azure/40 focus-visible:ring-offset-2 focus-visible:ring-offset-white focus-visible:outline-none"
                >
                  Open local workspace
                </button>
              ) : (
                <a
                  href="/"
                  className="mt-6 inline-flex min-h-8 items-center text-[14px] text-ink underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-azure/40 focus-visible:outline-none"
                >
                  Back to home
                </a>
              )}
            </div>
          ) : (
            <form className="w-full max-w-[380px]" onSubmit={submit} noValidate>
              <h1 className="text-[24px] leading-8 font-medium tracking-[-0.02em] text-ink">
                {isSignin ? 'Log in' : 'Create account'}
              </h1>
              <p className="mt-1.5 text-[14px] leading-6 text-muted">
                {isSignin
                  ? 'Pick up where your review queue left off.'
                  : 'One workspace for your inbox, drafts and documents.'}
              </p>

              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                disabled={busy}
                className="mt-7 flex h-11 w-full cursor-pointer items-center justify-center gap-3 rounded-[10px] border border-[#e2e2e2] bg-white text-[14px] font-medium text-ink transition-colors duration-150 hover:border-[#c4c4c4] hover:bg-[#f7f7f7] focus-visible:ring-2 focus-visible:ring-azure/35 focus-visible:ring-offset-2 focus-visible:ring-offset-white focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40"
              >
                <GoogleGlyph />
                Continue with Google
              </button>

              <div
                className="my-6 flex items-center gap-3 text-[12px] text-faint"
                aria-hidden="true"
              >
                <span className="h-px flex-1 bg-[#e8e8e8]" />
                or
                <span className="h-px flex-1 bg-[#e8e8e8]" />
              </div>

              <div className="space-y-4">
                <label className="block">
                  <span className="mb-1.5 block text-[12px] font-medium text-muted">Email</span>
                  <input
                    type="email"
                    name="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    autoComplete="email"
                    required
                    className="h-11 w-full rounded-lg border border-[#e2e2e2] bg-white px-3 text-[14px] text-ink transition-colors placeholder:text-[#9a9a9a] hover:border-[#c4c4c4] focus:border-azure/60 focus:ring-2 focus:ring-azure/20 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-[12px] font-medium text-muted">Password</span>
                  <span className="relative block">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      name="password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      autoComplete={isSignin ? 'current-password' : 'new-password'}
                      required
                      className="h-11 w-full rounded-lg border border-[#e2e2e2] bg-white pr-11 pl-3 text-[14px] text-ink transition-colors placeholder:text-[#9a9a9a] hover:border-[#c4c4c4] focus:border-azure/60 focus:ring-2 focus:ring-azure/20 focus:outline-none"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showPassword}
                      onClick={() => setShowPassword((value) => !value)}
                      className="absolute top-1/2 right-1 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-muted transition-colors hover:bg-hover hover:text-ink focus-visible:ring-2 focus-visible:ring-azure/40 focus-visible:outline-none"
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
                <p
                  role="alert"
                  className="mt-4 rounded-md border border-bad/20 bg-bad/[0.04] px-3 py-2 text-[13px] leading-5 text-ink"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="mt-6 h-11 w-full cursor-pointer rounded-[10px] border border-[#2f9bf0] bg-azure text-[14px] font-medium text-[#06131f] transition-colors duration-150 hover:bg-[#5cb6ff] focus-visible:ring-2 focus-visible:ring-azure/40 focus-visible:ring-offset-2 focus-visible:ring-offset-white focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40"
              >
                {busy ? 'Working…' : isSignin ? 'Log in' : 'Create account'}
              </button>

              {!isSignin && (
                <p className="mt-3 text-[12px] leading-5 text-muted">
                  Google sign-up needs no confirmation email. Email sign-up sends one.
                </p>
              )}

              <p className="mt-6 text-[13px] text-muted">
                {isSignin ? 'No account?' : 'Have an account?'}{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode(isSignin ? 'signup' : 'signin');
                    setError(null);
                  }}
                  className="inline-flex min-h-8 cursor-pointer items-center font-medium text-azure-ink underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-azure/40 focus-visible:outline-none"
                >
                  {isSignin ? 'Create one' : 'Log in'}
                </button>
              </p>
            </form>
          )}
        </div>

        <p className="text-[12px] text-faint">© 2026 Mailroom · Human approval on every draft.</p>
      </section>

      <section
        className="dot-field relative hidden flex-col justify-between overflow-hidden border-l border-subtle bg-[#f7fbff] p-12 lg:flex"
        aria-hidden="true"
      >
        <div className="mx-auto flex w-full max-w-[400px] items-center gap-2 text-[12px] text-muted">
          <span className="h-1.5 w-1.5 rounded-full bg-azure" />
          A draft never leaves without a decision
        </div>

        <div className="mx-auto w-full max-w-[400px]">
          <div className="overflow-hidden rounded-xl border border-[#e2e2e2] bg-white shadow-[0_24px_64px_-40px_rgba(15,60,90,0.35)]">
            <div className="flex items-center justify-between gap-3 border-b border-subtle bg-wash/70 px-4 py-2.5">
              <span className="text-[11px] font-medium tracking-[0.06em] text-muted uppercase">
                Review queue
              </span>
              <span className="rounded border border-azure-line bg-azure-soft px-1.5 py-0.5 text-[10px] font-medium text-azure-ink">
                Human approval
              </span>
            </div>
            <div className="divide-y divide-subtle">
              {[
                ['Draft ready', 'Sources attached'],
                ['Edited by you', 'Tone and details'],
                ['Decision recorded', 'Nothing sent'],
              ].map(([title, detail]) => (
                <div key={title} className="flex items-center gap-3 px-4 py-3.5">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-subtle bg-wash">
                    <span className="h-2 w-2 rounded-full bg-azure" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-medium text-ink">{title}</span>
                    <span className="block text-[12px] text-muted">{detail}</span>
                  </span>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-2 border-t border-subtle bg-wash/50 px-4 py-3">
              <span className="inline-flex h-8 items-center rounded-md border border-[#2f9bf0] bg-azure px-3 text-[12px] font-medium text-[#06131f]">
                Approve
              </span>
              <span className="inline-flex h-8 items-center rounded-md border border-subtle bg-white px-3 text-[12px] font-medium text-muted">
                Reject
              </span>
              <span className="ml-auto text-[11px] text-faint">You decide</span>
            </div>
          </div>

          <blockquote className="mt-10 max-w-[34ch] font-serif text-[26px] leading-[1.25] tracking-[-0.02em] text-ink italic">
            “The agent does the reading and the first draft. You keep the judgement.”
          </blockquote>
          <p className="mt-4 text-[12px] text-muted">The idea behind Mailroom</p>
        </div>

        <p className="max-w-[38ch] text-[12px] leading-5 text-faint">
          Sign in with Google or email. Every email, draft and document stays inside your own
          workspace.
        </p>
      </section>
    </div>
  );
}
