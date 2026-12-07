import { useEffect, useState, useSyncExternalStore } from 'react';
import FloatingDock from './FloatingDock';
import { isDemoSignedIn } from '../lib/demoAuth';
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

const FEATURES = [
  {
    title: 'Grounded',
    body: 'Product answers are drafted from the documents you upload, and every draft lists the files it used.',
  },
  {
    title: 'Reviewed',
    body: 'A human approves, edits or rejects each reply. No draft leaves the queue on its own.',
  },
  {
    title: 'Private',
    body: 'Each account gets its own workspace. Authentication, row-level security and per-user data keep inboxes apart.',
  },
  {
    title: 'Multilingual',
    body: 'Drafts are written in the customerâ€™s language â€” French, English, Arabic or Moroccan Darija.',
  },
];

const STEPS = [
  {
    n: '01',
    title: 'Mail arrives',
    body: 'Paste a customer message into the queue. It enters the same workflow as any synced email.',
  },
  {
    n: '02',
    title: 'A draft is written',
    body: 'The agent categorizes the message, searches your knowledge base, and writes a reply with sources.',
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
    body: 'Sign in with email or Google. Every email, draft and document is scoped to your account, enforced in the API and by row-level security.',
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
          <h1 className="lp-h1">Your inbox, handled.</h1>
          <p className="lp-hero-sub">
            Drafts support replies from your own documents. You review every one. Nothing is sent
            for you.
          </p>
          <div className="lp-hero-actions">
            <a className="lp-btn lp-btn-solid lp-btn-lg" href="/app">
              Open workspace
            </a>
            <a className="lp-btn lp-btn-card lp-btn-lg" href="#how">
              How it works
            </a>
          </div>
        </div>

        <div className="lp-hero-media">
          {reducedMotion ? (
            <img
              className="lp-hero-poster"
              src="/hero-poster.jpg"
              width={1920}
              height={1200}
              alt=""
            />
          ) : (
            <video
              className="lp-hero-video"
              poster="/hero-poster.jpg"
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
              aria-hidden="true"
              tabIndex={-1}
            >
              <source src="/hero.webm" type="video/webm" />
              <source src="/hero.mp4" type="video/mp4" />
            </video>
          )}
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

        <section className="lp-section" id="principles">
          <div className="lp-wrap">
            <h2 className="lp-section-title">Principles</h2>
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

        <section className="lp-section" aria-label="Why it matters">
          <div className="lp-wrap lp-quote-wrap">
            <blockquote className="lp-quote">
              â€œThe agent does the reading and the first draft. You keep the judgement.â€
            </blockquote>
            <p className="lp-quote-by">The idea behind Mailroom</p>
          </div>
        </section>

        <section className="lp-section lp-cta">
          <div className="lp-wrap lp-cta-inner">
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
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-footer-inner">
          <span>Â© 2026 Mailroom</span>
          <a href="/app">Open workspace</a>
        </div>
      </footer>
    </div>
  );
}

