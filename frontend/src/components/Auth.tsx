import { useState, type FormEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { signInDemo } from '../lib/demoAuth';
import { authEnabled, storeToken, supabase } from '../lib/supabase';
import { Button } from './ui';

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
      } else {
        signInDemo();
      }
      onSignedIn();
    } catch {
      setError('Wrong email or password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-ink">
      <header className="flex items-center justify-between gap-4 px-6 py-6">
        <a href="/" aria-label="Mailroom home" className="inline-flex items-center">
          <img src="/mailroom-logo.svg" alt="Mailroom" className="h-[18px] w-auto" />
        </a>
        <a
          href="/"
          className="inline-flex min-h-8 items-center text-[14px] text-muted transition-colors hover:text-ink"
        >
          Back to Mailroom
        </a>
      </header>

      <main className="flex flex-1 items-center justify-center px-6 pb-16">
        <form className="w-full max-w-[360px]" onSubmit={submit}>
          <h1 className="text-[20px] leading-tight font-semibold tracking-[-0.02em] text-ink">
            {isSignin ? 'Log in' : 'Create account'}
          </h1>

          <div className="mt-6 space-y-4">
            <label className="block">
              <span className="mb-2 block text-[12px] text-muted">Email</span>
              <input
                type="email"
                name="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                required
                autoFocus
                className="h-10 w-full rounded-lg border border-border bg-transparent px-3 text-[14px] text-ink transition-colors placeholder:text-muted hover:border-border-strong focus:border-white/40 focus:ring-2 focus:ring-white/10 focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-[12px] text-muted">Password</span>
              <span className="relative block">
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete={isSignin ? 'current-password' : 'new-password'}
                  required
                  className="h-10 w-full rounded-lg border border-border bg-transparent pr-10 pl-3 text-[14px] text-ink transition-colors placeholder:text-muted hover:border-border-strong focus:border-white/40 focus:ring-2 focus:ring-white/10 focus:outline-none"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((value) => !value)}
                  className="absolute top-1/2 right-1 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-muted transition-colors hover:bg-white/[0.06] hover:text-ink focus-visible:ring-2 focus-visible:ring-white/25 focus-visible:outline-none"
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
            <p role="alert" className="mt-4 text-[14px] text-ink">
              {error}
            </p>
          )}

          <Button
            type="submit"
            variant="primary"
            loading={busy}
            className="mt-6 w-full"
          >
            {isSignin ? 'Log in' : 'Create account'}
          </Button>

          <p className="mt-6 text-[14px] text-muted">
            {isSignin ? 'No account?' : 'Have an account?'}{' '}
            <button
              type="button"
              onClick={() => {
                setMode(isSignin ? 'signup' : 'signin');
                setError(null);
              }}
              className="inline-flex min-h-8 cursor-pointer items-center text-ink underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-white/25 focus-visible:outline-none"
            >
              {isSignin ? 'Create one' : 'Log in'}
            </button>
          </p>

          {!authEnabled && <p className="mt-6 text-[12px] text-muted">Demo mode.</p>}
        </form>
      </main>
    </div>
  );
}
