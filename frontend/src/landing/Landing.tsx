import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Eye, EyeOff, X } from 'lucide-react';
import FloatingDock from './FloatingDock';
import { isDemoSignedIn, signInDemo } from '../lib/demoAuth';
import { authEnabled, storeToken, supabase } from '../lib/supabase';
import './landing.css';

const NAV = [
  { href: '#top', label: 'Overview' },
  { href: '#how', label: 'How it works' },
  { href: '#privacy', label: 'Privacy' },
];

const FEATURES = [
  {
    title: 'Grounded',
    body: 'Every draft cites the documents it used.',
  },
  {
    title: 'Reviewed',
    body: 'You approve, edit or reject each reply.',
  },
];

const STEPS = [
  {
    n: '01',
    title: 'Email arrives',
    body: 'Connect Gmail and Mailroom reads new messages.',
  },
  {
    n: '02',
    title: 'A draft is written',
    body: 'It searches your documents and writes a reply with sources.',
  },
  {
    n: '03',
    title: 'You decide',
    body: 'Approve, edit or reject.',
  },
];

const PRIVACY = ['Mailroom never sends email.'];

function LoginDialog({ onClose }: { onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  const isSignin = mode === 'signin';

  const submit = async (event: FormEvent<HTMLFormElement>) => {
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
      window.location.assign('/app');
    } catch {
      setError('Wrong email or password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="lp-dialog lp-auth-dialog"
      aria-labelledby="lp-auth-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <button className="lp-dialog-close" type="button" aria-label="Close" onClick={onClose}>
        <X size={16} strokeWidth={1.5} />
      </button>

      <h2 id="lp-auth-title">{isSignin ? 'Log in' : 'Create account'}</h2>

      <form className="lp-auth-form" onSubmit={submit}>
        <label className="lp-auth-field">
          <span>Email</span>
          <input
            type="email"
            name="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            autoFocus
          />
        </label>

        <label className="lp-auth-field">
          <span>Password</span>
          <span className="lp-auth-password">
            <input
              type={showPassword ? 'text' : 'password'}
              name="password"
              autoComplete={isSignin ? 'current-password' : 'new-password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
            <button
              className="lp-auth-eye"
              type="button"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword((value) => !value)}
            >
              {showPassword ? (
                <EyeOff size={16} strokeWidth={1.5} />
              ) : (
                <Eye size={16} strokeWidth={1.5} />
              )}
            </button>
          </span>
        </label>

        {error && (
          <p className="lp-auth-error" role="alert">
            {error}
          </p>
        )}

        <button className="lp-btn lp-btn-solid lp-auth-submit" type="submit" disabled={busy}>
          {busy ? 'Working…' : isSignin ? 'Log in' : 'Create account'}
        </button>
      </form>

      <p className="lp-auth-switch">
        {isSignin ? 'No account?' : 'Have an account?'}{' '}
        <button
          type="button"
          onClick={() => {
            setMode(isSignin ? 'signup' : 'signin');
            setError(null);
          }}
        >
          {isSignin ? 'Create one' : 'Log in'}
        </button>
      </p>

      {!authEnabled && <p className="lp-auth-demo">Demo mode.</p>}
    </dialog>
  );
}

export default function Landing() {
  const [active, setActive] = useState('#top');
  const [loginOpen, setLoginOpen] = useState(false);
  const [signedIn] = useState(
    () => isDemoSignedIn() || Boolean(localStorage.getItem('mailroom_token')),
  );

  useEffect(() => {
    const sections = NAV.map((item) => ({
      href: item.href,
      node: document.querySelector<HTMLElement>(item.href),
    }));
    const onScroll = () => {
      const line = window.scrollY + window.innerHeight * 0.38;
      let next = '#top';
      for (const section of sections) {
        if (section.node && section.node.offsetTop <= line) next = section.href;
      }
      setActive(next);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const openWorkspace = () => {
    if (signedIn) window.location.assign('/app');
    else setLoginOpen(true);
  };

  return (
    <div className="lp">
      <FloatingDock
        items={NAV}
        active={active}
        onNavigate={setActive}
        actions={
          signedIn ? (
            <a className="lp-head-action" href="/app">
              Open workspace
            </a>
          ) : (
            <button className="lp-head-action" type="button" onClick={() => setLoginOpen(true)}>
              Sign in
            </button>
          )
        }
      />

      <section className="lp-hero" id="top">
        <div className="lp-hero-inner">
          <h1 className="lp-h1">Your inbox, handled.</h1>
          <p className="lp-hero-sub">
            Drafts support replies from your own documents. You review every one. Nothing is sent
            for you.
          </p>
          <div className="lp-hero-actions">
            <button className="lp-btn lp-btn-solid lp-btn-lg" type="button" onClick={openWorkspace}>
              Open workspace
            </button>
            <a className="lp-btn lp-btn-card lp-btn-lg" href="#how">
              How it works
            </a>
          </div>
        </div>
      </section>

      <main className="lp-main">
        <section className="lp-section" aria-label="Why Mailroom">
          <div className="lp-wrap lp-features">
            {FEATURES.map((feature) => (
              <article className="lp-feature" key={feature.title}>
                <h2>{feature.title}</h2>
                <p>{feature.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="lp-section" id="how">
          <div className="lp-wrap">
            <h2 className="lp-section-title">How it works</h2>
            <ol className="lp-steps">
              {STEPS.map((step) => (
                <li className="lp-step" key={step.n}>
                  <span className="lp-step-num">{step.n}</span>
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="lp-section" id="privacy">
          <div className="lp-wrap">
            <h2 className="lp-section-title">Privacy</h2>
            <ul className="lp-privacy">
              {PRIVACY.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-footer-inner">
          <span>© 2026 Mailroom</span>
          <a href="#privacy">Privacy</a>
        </div>
      </footer>

      {loginOpen && <LoginDialog onClose={() => setLoginOpen(false)} />}
    </div>
  );
}
