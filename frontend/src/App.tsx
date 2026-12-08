import { useEffect, useState } from 'react';
import { api } from './lib/api';
import { Sidebar, MobileTabs } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { Dashboard } from './views/Dashboard';
import { Review } from './views/Review';
import { KnowledgeBase } from './views/KnowledgeBase';
import { Activity } from './views/Activity';
import { Settings } from './views/Settings';
import { Auth } from './components/Auth';
import { isDemoSignedIn, signOutDemo } from './lib/demoAuth';
import { storeToken, supabase } from './lib/supabase';

export type View = 'dashboard' | 'review' | 'knowledge' | 'activity' | 'settings';

function initialView(): View {
  // The Composio callback returns to /app?view=settings; open Settings there
  // instead of dropping the user on the overview.
  const requested = new URLSearchParams(window.location.search).get('view');
  return requested === 'settings' ||
    requested === 'knowledge' ||
    requested === 'activity' ||
    requested === 'review' ||
    requested === 'dashboard'
    ? requested
    : 'dashboard';
}

export default function App() {
  const [view, setView] = useState<View>(initialView);
  // The localStorage demo session is a local-dev convenience only. A
  // production build must never treat it as authentication.
  const demoAllowed = import.meta.env.DEV && !supabase;
  const [signedIn, setSignedIn] = useState(() => demoAllowed && isDemoSignedIn());
  const [authChecked, setAuthChecked] = useState(() => !supabase || (demoAllowed && isDemoSignedIn()));
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      storeToken(session?.access_token ?? null);
      setSignedIn(Boolean(session));
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => {
      storeToken(data.session?.access_token ?? null);
      setSignedIn(Boolean(data.session));
      setAuthChecked(true);
    });
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    api
      .me()
      .then((profile) => setEmail(profile.email))
      .catch(() => setEmail(null));
  }, [signedIn]);

  const signOut = async () => {
    signOutDemo();
    if (supabase) await supabase.auth.signOut();
    storeToken(null);
    window.location.assign('/');
  };

  if (!authChecked) return <div className="h-full bg-canvas" />;
  if (!signedIn) return <Auth onSignedIn={() => setSignedIn(true)} />;

  return (
    <div className="flex h-full flex-col bg-canvas">
      <TopBar email={email} onNavigate={setView} onSignOut={() => void signOut()} />

      <div className="flex min-h-0 flex-1">
        <Sidebar view={view} onNavigate={setView} />

        <main className="flex min-w-0 flex-1 flex-col">
          <MobileTabs view={view} onNavigate={setView} />

          <div className="min-h-0 flex-1 overflow-hidden">
            {view === 'review' ? (
              <Review />
            ) : (
              <div className="h-full overflow-y-auto bg-canvas">
                {view === 'dashboard' && <Dashboard email={email} onNavigate={setView} />}
                {view === 'knowledge' && <KnowledgeBase />}
                {view === 'activity' && <Activity onOpenReview={() => setView('review')} />}
                {view === 'settings' && <Settings onSignOut={signOut} />}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
