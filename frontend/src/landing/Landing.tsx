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
    </div>
  );
}
