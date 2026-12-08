import { useEffect, useState, useSyncExternalStore } from 'react';
import FloatingDock from './FloatingDock';
import { isDemoSignedIn } from '../lib/demoAuth';
import { Avatar } from '../components/Avatar';
import './landing.css';

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

const subscribeReducedMotion = (onChange: () => void) => {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};

const getReducedMotion = () => window.matchMedia(REDUCED_MOTION).matches;

const NAV = [
  { href: '#top', label: 'Overview' },
  { href: '#how', label: 'How it works' },
  { href: '#principles', label: 'Principles' },
];

const STEPS = [
  {
    n: '01',
    title: 'Mail arrives',
    body: 'Paste a customer message into the queue, or connect Gmail. Every message enters the same workflow.',
  },
  {
    n: '02',
    title: 'A draft is written',
    body: 'The agent categorizes the message, searches your knowledge base, and writes a reply with its sources.',
  },
  {
    n: '03',
    title: 'You decide',
    body: 'Approve, edit or reject. The decision is recorded, and a rejected draft can never be approved.',
  },
];

const PRINCIPLES = [
  {
    n: '01',
    title: 'Nothing is sent for you.',
    body: 'The product has no auto-send. Approving a draft with Gmail connected creates a Gmail draft, not an outgoing message.',
  },
  {
    n: '02',
    title: 'No invented grounding.',
    body: 'A product answer only cites documents that were actually retrieved. Without a source, the draft says so instead of pretending.',
  },
  {
    n: '03',
    title: 'Your workspace stays yours.',
    body: 'Sign in with Google or email. Every email, draft and document is scoped to your account, enforced in the API and by row-level security.',
  },
  {
    n: '04',
    title: 'Plain text in, plain text out.',
    body: 'The knowledge base is .txt and .md. Customer messages are pasted or forwarded. Nothing proprietary to learn or migrate away from.',
  },
];

export default function Landing() {
  const [active, setActive] = useState('#top');
  const [scrolled, setScrolled] = useState(false);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotion,
    () => false,
  );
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
      setScrolled(window.scrollY > 8);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div className="lp">
      <div className={`lp-scroll-bar${scrolled ? ' is-visible' : ''}`} aria-hidden="true" />
      <FloatingDock
        items={NAV}
        active={active}
        onNavigate={setActive}
        scrolled={scrolled}
        actions={
          <a className="lp-head-action" href="/app">
            {signedIn ? 'Open workspace' : 'Sign in'}
          </a>
        }
      />

      <section className="lp-hero" id="top">
        <div className="lp-hero-inner">
          <div className="lp-hero-copy">
            <p className="lp-eyebrow">Support email, drafted</p>
            <h1 className="lp-h1">
              Your inbox,
              <span>handled.</span>
            </h1>
          </div>
          <div className="lp-hero-aside">
            <p className="lp-hero-sub">
              Mailroom drafts support replies from your own documents. You approve, edit or
              reject every one. Nothing is sent for you.
            </p>
            <div className="lp-hero-actions">
              <a className="lp-btn lp-btn-solid lp-btn-lg" href="/app">
                Open workspace
              </a>
              <a className="lp-btn lp-btn-card lp-btn-lg" href="#how">
                How it works
              </a>
            </div>
            <p className="lp-hero-note">Google sign-in · Human approval on every draft</p>
          </div>
        </div>

        <div className="lp-hero-frame" aria-hidden="true">
          <div className="lp-frame-bar">
            <span className="lp-frame-dots">
              <i />
              <i />
              <i />
            </span>
            <span className="lp-frame-title">Review — draft reply</span>
          </div>
          <div className="lp-frame-body">
            <div className="lp-frame-rail">
              <span className="lp-frame-mark" />
              <span />
              <span />
              <span />
            </div>
            <div className="lp-frame-content">
              <div className="lp-frame-head">
                <span className="lp-skel lp-skel-title" />
                <span className="lp-frame-chip">Needs review</span>
              </div>
              <div className="lp-frame-message">
                <span className="lp-skel" style={{ width: '86%' }} />
                <span className="lp-skel" style={{ width: '72%' }} />
                <span className="lp-skel" style={{ width: '58%' }} />
              </div>
              <div className="lp-frame-draft">
                <span className="lp-frame-label">Draft reply</span>
                <span className="lp-skel" style={{ width: '92%' }} />
                <span className="lp-skel" style={{ width: '88%' }} />
                <span className="lp-skel" style={{ width: '64%' }} />
                <div className="lp-frame-actions">
                  <span className="lp-frame-primary">Approve</span>
                  <span className="lp-frame-secondary">Reject</span>
                </div>
              </div>
            </div>
            <div className="lp-frame-side">
              <span className="lp-frame-label">Sources</span>
              <span className="lp-source-pill" />
              <span className="lp-source-pill short" />
              <span className="lp-frame-label spaced">Decision</span>
              <span className="lp-skel" style={{ width: '100%' }} />
              <span className="lp-skel" style={{ width: '70%' }} />
            </div>
          </div>
        </div>
        {reducedMotion && <span className="lp-sr-only">Product preview</span>}
      </section>

      <main className="lp-main">
        <section className="lp-section" aria-label="What it does">
          <div className="lp-wrap">
            <div className="lp-section-head">
              <h2 className="lp-section-title">Built around the approval.</h2>
              <p className="lp-section-sub">
                Every part of the product exists to make one decision easier: is this reply good
                enough to send?
              </p>
            </div>

            <div className="lp-bento">
              <article className="lp-cell lp-cell-wide">
                <div className="lp-cell-copy">
                  <h3>Drafts from your documents</h3>
                  <p>
                    Upload policies, FAQs or product guides. Every reply lists the files it used,
                    so you can check the answer before a customer sees it.
                  </p>
                </div>
                <div className="lp-mini lp-mini-lines" aria-hidden="true">
                  <span className="lp-skel" style={{ width: '72%' }} />
                  <span className="lp-skel" style={{ width: '90%' }} />
                  <span className="lp-skel" style={{ width: '54%' }} />
                  <div className="lp-mini-pills">
                    <span>returns.md</span>
                    <span>shipping.txt</span>
                  </div>
                </div>
              </article>

              <article className="lp-cell">
                <div className="lp-cell-copy">
                  <h3>A human decides</h3>
                  <p>
                    Approve, edit or reject. A rejected draft can never be approved later, and
                    nothing leaves the queue on its own.
                  </p>
                </div>
                <div className="lp-mini lp-mini-actions" aria-hidden="true">
                  <span className="lp-frame-primary">Approve</span>
                  <span className="lp-frame-secondary">Reject</span>
                </div>
              </article>

              <article className="lp-cell">
                <div className="lp-cell-copy">
                  <h3>Your workspace stays yours</h3>
                  <p>
                    Google or email sign-in, one workspace per account, and row-level security on
                    every table. No shared inbox.
                  </p>
                </div>
                <div className="lp-mini lp-mini-avatars" aria-hidden="true">
                  <Avatar seed="workspace-one" className="h-8 w-8 rounded-[6px]" />
                  <Avatar seed="workspace-two" className="h-8 w-8 rounded-[6px]" />
                  <Avatar seed="workspace-three" className="h-8 w-8 rounded-[6px]" />
                  <span className="lp-mini-avatar-note">Separate by design</span>
                </div>
              </article>

              <article className="lp-cell lp-cell-wide">
                <div className="lp-cell-copy">
                  <h3>Written in their language</h3>
                  <p>
                    A customer writing in French, English, Arabic or Moroccan Darija gets a reply
                    in the same language, with the same sources behind it.
                  </p>
                </div>
                <div className="lp-mini lp-mini-langs" aria-hidden="true">
                  <span className="is-current">FR</span>
                  <span>EN</span>
                  <span>AR</span>
                  <span>Darija</span>
                </div>
              </article>
            </div>
          </div>
        </section>

        <section className="lp-section lp-section-wash" id="how">
          <div className="lp-wrap">
            <div className="lp-section-head">
              <h2 className="lp-section-title">How it works</h2>
              <p className="lp-section-sub">
                One message, three steps, one decision that belongs to you.
              </p>
            </div>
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

        <section className="lp-section" id="principles">
          <div className="lp-wrap">
            <div className="lp-section-head">
              <h2 className="lp-section-title">Principles</h2>
              <p className="lp-section-sub">
                The limits are the product. They are listed here so they can be checked.
              </p>
            </div>
            <ul className="lp-principles">
              {PRINCIPLES.map((item) => (
                <li key={item.n}>
                  <span className="lp-num">{item.n}</span>
                  <div>
                    <h3>{item.title}</h3>
                    <p>{item.body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="lp-section lp-section-wash" aria-label="Why it matters">
          <div className="lp-wrap lp-quote-wrap">
            <blockquote className="lp-quote">
              “The agent does the reading and the first draft. You keep the judgement.”
            </blockquote>
            <p className="lp-quote-by">The idea behind Mailroom</p>
          </div>
        </section>

        <section className="lp-section lp-cta">
          <div className="lp-wrap">
            <div className="lp-cta-panel">
              <div>
                <h2>Open the queue.</h2>
                <p>
                  Paste one customer email and see the draft it produces. You choose what is worth
                  sending.
                </p>
              </div>
              <div className="lp-cta-actions">
                <a className="lp-btn lp-btn-solid lp-btn-lg" href="/app">
                  Open workspace
                </a>
                <a className="lp-btn lp-btn-card lp-btn-lg" href="#how">
                  Read the steps
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-footer-inner">
          <span>© 2026 Mailroom</span>
          <span>Human approval on every draft.</span>
          <a href="/app">Open workspace</a>
        </div>
      </footer>
    </div>
  );
}
